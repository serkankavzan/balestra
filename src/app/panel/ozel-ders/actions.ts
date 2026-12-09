"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { generateTempPassword, hashPassword, PANEL_ROLES, requireUser, STAFF_ROLES, trainerScope } from "@/lib/auth";
import { parseDateInput } from "@/lib/profile";
import { consumeLesson } from "@/lib/private-lessons";

const PAGE = "/panel/ozel-ders";

/** Kullanıcının dokunabileceği hoca saatleri: yönetici hepsi, antrenör yalnızca kendi saatleri. */
async function slotFor(slotId: string) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const slot = await db.coachSlot.findFirst({
    where: { id: slotId, coach: { clubId: user.clubId }, ...(scope ? { coachId: scope.coachId } : {}) },
    include: { member: true },
  });
  return { user, slot };
}

function back(formData?: FormData, extra?: Record<string, string>) {
  const raw = String(formData?.get("back") ?? PAGE);
  const url = new URL(raw.startsWith("/panel") ? raw : PAGE, "http://x");
  for (const k of ["ok", "hata", "eklendi"]) url.searchParams.delete(k);
  for (const [k, v] of Object.entries(extra ?? {})) url.searchParams.set(k, v);
  return url.pathname + url.search + url.hash;
}

/** Boş özel ders saatleri açar (antrenör yalnızca kendine). */
export async function openSlots(formData: FormData) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const coachId = scope ? scope.coachId : String(formData.get("coachId") ?? "");
  const coach = await db.coach.findFirst({ where: { id: coachId, clubId: user.clubId } });
  const date = parseDateInput(formData.get("date"));
  const times = formData.getAll("time").map(String).filter((t) => /^\d{2}:\d{2}$/.test(t));
  const weeks = Math.min(12, Math.max(1, Number(formData.get("weeks") ?? 1) || 1));
  const duration = [30, 45, 60, 90].includes(Number(formData.get("duration"))) ? Number(formData.get("duration")) : 60;
  if (!coach || !date || times.length === 0) redirect(back(formData, { hata: "saat" }));
  const ymd = date.toISOString().slice(0, 10);
  const data = [];
  for (let w = 0; w < weeks; w++) {
    for (const t of times) {
      const startsAt = new Date(new Date(`${ymd}T${t}:00+03:00`).getTime() + w * 7 * 86_400_000);
      data.push({ coachId: coach.id, startsAt, durationMin: duration });
    }
  }
  const r = await db.coachSlot.createMany({ data, skipDuplicates: true });
  redirect(back(formData, { eklendi: String(r.count) }));
}

/** Veli talebini onaylar: paketten 1 ders düşer. */
export async function approveRequest(slotId: string, formData: FormData) {
  const { slot } = await slotFor(slotId);
  if (!slot || slot.status !== "REQUESTED" || !slot.memberId) redirect(back(formData, { hata: "yok" }));
  const ok = await db.$transaction(async (tx) => {
    const use = await consumeLesson(tx, slot.memberId!, slot.startsAt, "Özel ders (takvim)");
    if (!use) return false;
    await tx.coachSlot.update({ where: { id: slot.id }, data: { status: "CONFIRMED", lessonUseId: use.id } });
    return true;
  });
  redirect(back(formData, ok ? { ok: "onay" } : { hata: "paket" }));
}

/** Talebi reddeder: saat yeniden boşalır, paketten düşülmez. */
export async function rejectRequest(slotId: string, formData: FormData) {
  const { slot } = await slotFor(slotId);
  if (slot?.status === "REQUESTED") {
    await db.coachSlot.update({ where: { id: slot.id }, data: { status: "OPEN", memberId: null, bookedAt: null, requestedAt: null } });
  }
  redirect(back(formData, { ok: "red" }));
}

/** Boş saate sporcu yazar (onaylı, paketten düşer). */
export async function assignSlot(slotId: string, formData: FormData) {
  const { user, slot } = await slotFor(slotId);
  const memberId = String(formData.get("memberId") ?? "");
  const member = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId, status: "ACTIVE" } });
  if (!slot || slot.status !== "OPEN" || !member) redirect(back(formData, { hata: "yok" }));
  const ok = await db.$transaction(async (tx) => {
    const use = await consumeLesson(tx, member.id, slot.startsAt, "Özel ders (takvim)");
    if (!use) return false;
    const r = await tx.coachSlot.updateMany({
      where: { id: slot.id, status: "OPEN" },
      data: { status: "CONFIRMED", memberId: member.id, bookedAt: new Date(), lessonUseId: use.id },
    });
    if (r.count === 0) throw new Error("dolu");
    return true;
  }).catch(() => false);
  redirect(back(formData, ok ? { ok: "atandi" } : { hata: "paket" }));
}

/** Onaylı dersi iptal eder (kulüp tarafı): ders pakete geri döner, saat boşalır. */
export async function cancelLesson(slotId: string, formData: FormData) {
  const { slot } = await slotFor(slotId);
  if (slot && slot.status === "CONFIRMED") {
    await db.$transaction(async (tx) => {
      await tx.coachSlot.update({ where: { id: slot.id }, data: { status: "OPEN", memberId: null, bookedAt: null, requestedAt: null, lessonUseId: null } });
      if (slot.lessonUseId) await tx.lessonUse.deleteMany({ where: { id: slot.lessonUseId } });
    });
  }
  redirect(back(formData, { ok: "iptal" }));
}

export async function removeSlot(slotId: string, formData: FormData) {
  const { slot } = await slotFor(slotId);
  if (slot?.status === "OPEN") await db.coachSlot.delete({ where: { id: slot.id } });
  redirect(back(formData, { ok: "silindi" }));
}

/** Yönetici, veli ödeme yaptıktan sonra elle özel ders paketi açar (borç yazılmaz). */
export async function openLessonPackage(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const memberId = String(formData.get("memberId") ?? "");
  const size = Math.round(Number(formData.get("size") ?? 0));
  const member = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId } });
  if (!member || !(size > 0 && size <= 100)) redirect(back(formData, { hata: "paketac" }));
  await db.lessonPackage.create({
    data: { clubId: user.clubId, memberId: member.id, name: `${size} Derslik Özel Ders Paketi`, total: size },
  });
  revalidatePath(`/panel/uyeler/${member.id}`);
  redirect(back(formData, { ok: "paket" }));
}

export type TrainerAccountState = { error?: string; password?: string; email?: string };

/** Hocaya antrenör girişi açar veya şifresini yeniler. Şifre yalnızca bir kez gösterilir. */
export async function trainerAccount(_prev: TrainerAccountState, formData: FormData): Promise<TrainerAccountState> {
  const user = await requireUser(STAFF_ROLES);
  const coachId = String(formData.get("coachId") ?? "");
  const coach = await db.coach.findFirst({ where: { id: coachId, clubId: user.clubId }, include: { user: true } });
  if (!coach) return { error: "Hoca bulunamadı" };
  const password = generateTempPassword();
  const passwordHash = await hashPassword(password);
  if (coach.user) {
    await db.$transaction([
      db.user.update({ where: { id: coach.user.id }, data: { passwordHash } }),
      db.session.deleteMany({ where: { userId: coach.user.id } }),
    ]);
    return { password, email: coach.user.email };
  }
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Geçerli bir e-posta yazın" };
  const taken = await db.user.findUnique({ where: { email } });
  if (taken) return { error: "Bu e-posta başka bir hesapta kullanılıyor" };
  await db.$transaction(async (tx) => {
    const u = await tx.user.create({ data: { clubId: user.clubId, email, name: coach.name, phone: coach.phone, role: "TRAINER", passwordHash } });
    await tx.coach.update({ where: { id: coach.id }, data: { userId: u.id } });
  });
  revalidatePath(`/panel/hocalar/${coach.id}`);
  return { password, email };
}

/** Antrenör girişini kapatır (hesap silinir, hoca kaydı ve dersleri kalır). */
export async function removeTrainerAccount(coachId: string) {
  const user = await requireUser(STAFF_ROLES);
  const coach = await db.coach.findFirst({ where: { id: coachId, clubId: user.clubId } });
  if (coach?.userId) {
    const uid = coach.userId;
    await db.$transaction([
      db.coach.update({ where: { id: coach.id }, data: { userId: null } }),
      db.session.deleteMany({ where: { userId: uid } }),
      db.user.deleteMany({ where: { id: uid, role: "TRAINER" } }),
    ]);
  }
  revalidatePath(`/panel/hocalar/${coachId}`);
}
