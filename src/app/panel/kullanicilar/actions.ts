"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { generateTempPassword, hashPassword, requireUser } from "@/lib/auth";
import { COACH_COLORS } from "@/lib/coach-color";
import { fromKurus, parseAmount } from "@/lib/billing";

export type StaffState = { error?: string; email?: string; password?: string; name?: string };

const schema = z.object({
  kind: z.enum(["ADMIN", "TRAINER", "PARENT"]),
  name: z.string().trim().min(3, "Ad soyad yazın."),
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta yazın."),
  phone: z.string().trim().optional(),
  branchId: z.string().optional(),
  memberIds: z.string().optional(),
  newMembers: z.string().optional(),
});

const newMemberSchema = z.array(z.object({
  firstName: z.string().trim().min(1, "Yeni sporcunun adını yazın."),
  lastName: z.string().trim().min(1, "Yeni sporcunun soyadını yazın."),
  branchId: z.string().min(1, "Yeni sporcunun şubesini seçin."),
  groupId: z.string().optional(),
  fee: z.string().optional(),
  birthDate: z.string().optional(),
  startDate: z.string().optional(),
})).max(6);

/** Yönetici; yönetici, antrenör veya veli hesabı açar. Geçici şifre bir kez gösterilir, ilk girişte değiştirilir. */
export async function addAccount(_prev: StaffState, formData: FormData): Promise<StaffState> {
  const me = await requireUser(["ADMIN"]);
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const phone = d.phone || null;
  if (phone && !/^[+0-9 ()-]{10,20}$/.test(phone)) return { error: "Telefon numarası geçersiz." };
  if (await db.user.findUnique({ where: { email: d.email } })) {
    return { error: "Bu e-posta ile zaten bir hesap var. Veliyse sporcu sayfasından o veliye sporcu bağlayabilirsiniz." };
  }
  const memberIds = (d.memberIds ?? "").split(",").filter(Boolean);
  const members = memberIds.length
    ? await db.member.findMany({ where: { id: { in: memberIds }, clubId: me.clubId }, select: { id: true } })
    : [];
  let fresh: z.infer<typeof newMemberSchema> = [];
  if (d.kind === "PARENT" && d.newMembers) {
    const nm = newMemberSchema.safeParse(JSON.parse(d.newMembers || "[]"));
    if (!nm.success) return { error: nm.error.issues[0].message };
    fresh = nm.data;
  }
  const clubBranches = await db.branch.findMany({ where: { clubId: me.clubId }, include: { groups: { select: { id: true } } } });
  for (const f of fresh) {
    const b = clubBranches.find((x) => x.id === f.branchId);
    if (!b) return { error: "Yeni sporcunun şubesini seçin." };
    if (f.groupId && !b.groups.some((g) => g.id === f.groupId)) return { error: "Seçilen grup o şubede değil." };
    if (f.fee && parseAmount(f.fee) === null && f.fee.trim() !== "0") return { error: `${f.firstName} için aylık aidatı doğru yazın (örn. 13.500).` };
  }
  if (d.kind === "PARENT" && members.length === 0 && fresh.length === 0) return { error: "Velinin sporcusunu seçin ya da yeni sporcu ekleyin." };
  const branch = d.kind === "TRAINER" && d.branchId ? await db.branch.findFirst({ where: { id: d.branchId, clubId: me.clubId } }) : null;
  if (d.kind === "TRAINER" && !branch) return { error: "Antrenörün şubesini seçin." };

  const password = generateTempPassword();
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: { clubId: me.clubId, email: d.email, name: d.name, phone, role: d.kind, passwordHash, mustChangePassword: true },
    });
    if (d.kind === "TRAINER") {
      // Daha önce girişsiz eklenmiş aynı adlı hoca varsa ona bağla (saatleri ve dersleri korunur)
      let existing = await tx.coach.findFirst({ where: { clubId: me.clubId, userId: null, name: { equals: d.name, mode: "insensitive" } } });
      if (!existing) {
        // Ad farklı yazıldıysa: aynı şubede, girişi olmayan ve adı aynı başlayan tek hoca
        const first = d.name.trim().split(/\s+/)[0];
        const cands = await tx.coach.findMany({ where: { clubId: me.clubId, userId: null, branchId: branch!.id, name: { startsWith: first, mode: "insensitive" } } });
        if (cands.length === 1) existing = cands[0];
      }
      if (existing) {
        await tx.coach.update({ where: { id: existing.id }, data: { userId: u.id, branchId: branch!.id, phone: phone ?? existing.phone } });
        return;
      }
      const used = new Set((await tx.coach.findMany({ where: { clubId: me.clubId }, select: { color: true } })).map((c) => c.color));
      const color = COACH_COLORS.find((c) => !used.has(c.key))?.key ?? null;
      await tx.coach.create({ data: { clubId: me.clubId, name: d.name, phone, branchId: branch!.id, color, userId: u.id } });
    }
    if (d.kind === "PARENT") {
      const today = new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }) + "T00:00:00Z");
      for (const f of fresh) {
        const k = f.fee ? parseAmount(f.fee) : null;
        const m = await tx.member.create({
          data: {
            clubId: me.clubId,
            branchId: f.branchId,
            groupId: f.groupId || null,
            firstName: f.firstName.toLocaleUpperCase("tr-TR"),
            lastName: f.lastName.toLocaleUpperCase("tr-TR"),
            birthDate: f.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(f.birthDate) ? new Date(`${f.birthDate}T00:00:00Z`) : null,
            startDate: f.startDate && /^\d{4}-\d{2}-\d{2}$/.test(f.startDate) ? new Date(`${f.startDate}T00:00:00Z`) : today,
            monthlyFee: f.fee?.trim() === "0" ? 0 : k ? fromKurus(k) : null,
          },
        });
        members.push({ id: m.id });
      }
      await tx.guardian.createMany({ data: members.map((m) => ({ userId: u.id, memberId: m.id, relation: "Veli" })), skipDuplicates: true });
    }
  });
  revalidatePath("/panel/kullanicilar");
  revalidatePath("/panel/hocalar");
  revalidatePath("/panel/uyeler");
  return { email: d.email, password, name: d.name };
}

export async function resetStaffPassword(userId: string): Promise<StaffState> {
  const me = await requireUser(["ADMIN"]);
  const u = await db.user.findFirst({ where: { id: userId, clubId: me.clubId } });
  if (!u) return { error: "Kullanıcı bulunamadı." };
  const password = generateTempPassword();
  await db.$transaction([
    db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } }),
    db.session.deleteMany({ where: { userId: u.id } }),
  ]);
  return { email: u.email, password, name: u.name };
}

/** Girişi kapatır. Kişi kendi hesabını kapatamaz. Velinin sporcu bağlantısı ve antrenörün hoca kaydı kalır. */
export async function removeStaff(userId: string) {
  const me = await requireUser(["ADMIN"]);
  if (userId === me.id) return;
  const u = await db.user.findFirst({ where: { id: userId, clubId: me.clubId } });
  if (!u) return;
  await db.session.deleteMany({ where: { userId: u.id } });
  if (u.role === "PARENT") {
    await db.user.update({ where: { id: u.id }, data: { passwordHash: null, mustChangePassword: false } });
  } else {
    try {
      await db.user.delete({ where: { id: u.id } });
    } catch {
      await db.user.update({ where: { id: u.id }, data: { passwordHash: null, email: `kapali-${u.id}@balestra.invalid` } });
    }
  }
  revalidatePath("/panel/kullanicilar");
}
