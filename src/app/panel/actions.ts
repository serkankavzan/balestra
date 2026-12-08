"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { generateTempPassword, hashPassword, requireUser, STAFF_ROLES } from "@/lib/auth";
import { fromKurus, parseAmount, periodLabel, periodOf, toKurus } from "@/lib/billing";
import { categoryOf, chargeDescription, OTHER_ITEM } from "@/lib/catalog";
import { createLessonPackage } from "@/lib/lessons";
import { recordManualPayment } from "@/lib/payments/service";
import { createMonthlyDues } from "@/lib/dues";

const optionalDate = z
  .string()
  .optional()
  .transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null));

const memberSchema = z.object({
  firstName: z.string().trim().min(1, "Ad gerekli"),
  lastName: z.string().trim().min(1, "Soyad gerekli"),
  birthDate: optionalDate,
  phone: z.string().trim().optional(),
  branchId: z.string().min(1, "Şube seçin"),
  groupId: z.string().optional(),
  startDate: z.string().min(1, "Başlangıç tarihi gerekli"),
});

export async function createMember(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const data = memberSchema.parse(Object.fromEntries(formData));
  const branch = await db.branch.findFirstOrThrow({ where: { id: data.branchId, clubId: user.clubId } });
  const member = await db.member.create({
    data: {
      clubId: user.clubId,
      branchId: branch.id,
      groupId: data.groupId || null,
      firstName: data.firstName.toLocaleUpperCase("tr-TR"),
      lastName: data.lastName.toLocaleUpperCase("tr-TR"),
      birthDate: data.birthDate,
      phone: data.phone || null,
      startDate: new Date(`${data.startDate}T00:00:00Z`),
    },
  });
  redirect(`/panel/uyeler/${member.id}`);
}

export async function setMemberStatus(memberId: string, status: "ACTIVE" | "PASSIVE") {
  const user = await requireUser(STAFF_ROLES);
  await db.member.updateMany({ where: { id: memberId, clubId: user.clubId }, data: { status } });
  revalidatePath(`/panel/uyeler/${memberId}`);
}

export type GuardianState = { error?: string; created?: { email: string; password: string }; linked?: string };

const guardianSchema = z.object({
  memberId: z.string().min(1),
  name: z.string().trim().min(2, "Veli adı gerekli"),
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta girin"),
  phone: z.string().trim().optional(),
  relation: z.string().trim().default("Veli"),
});

export async function addGuardian(_prev: GuardianState, formData: FormData): Promise<GuardianState> {
  const user = await requireUser(STAFF_ROLES);
  const parsed = guardianSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const d = parsed.data;
  const member = await db.member.findFirst({ where: { id: d.memberId, clubId: user.clubId } });
  if (!member) return { error: "Üye bulunamadı" };

  const existing = await db.user.findUnique({ where: { email: d.email } });
  if (existing && (existing.clubId !== user.clubId || existing.role !== "PARENT")) {
    return { error: "Bu e-posta başka bir hesapta kullanılıyor" };
  }
  let created: GuardianState["created"];
  let parentId = existing?.id;
  if (!parentId) {
    const password = generateTempPassword();
    const parent = await db.user.create({
      data: {
        clubId: user.clubId,
        email: d.email,
        name: d.name,
        phone: d.phone || null,
        role: "PARENT",
        passwordHash: await hashPassword(password),
      },
    });
    parentId = parent.id;
    created = { email: d.email, password };
  }
  await db.guardian.upsert({
    where: { userId_memberId: { userId: parentId, memberId: member.id } },
    create: { userId: parentId, memberId: member.id, relation: d.relation || "Veli" },
    update: { relation: d.relation || "Veli" },
  });
  revalidatePath(`/panel/uyeler/${member.id}`);
  return created ? { created } : { linked: d.email };
}

const invoiceSchema = z.object({
  memberId: z.string().min(1),
  type: z.string().trim().min(1),
  description: z.string().trim().optional(),
  amount: z.string().min(1),
  dueDate: z.string().min(1),
});

export async function createInvoice(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const d = invoiceSchema.parse(Object.fromEntries(formData));
  const member = await db.member.findFirstOrThrow({ where: { id: d.memberId, clubId: user.clubId } });
  await db.invoice.create({
    data: {
      clubId: user.clubId,
      memberId: member.id,
      type: d.type.toLocaleUpperCase("tr-TR"),
      description: d.description || null,
      amount: fromKurus(toKurus(d.amount)),
      dueDate: new Date(`${d.dueDate}T00:00:00Z`),
    },
  });
  revalidatePath(`/panel/uyeler/${member.id}`);
}

export async function markInvoicesPaid(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const ids = formData.getAll("invoiceId").map(String).filter(Boolean);
  const method = formData.get("method") === "TRANSFER" ? "TRANSFER" : "CASH";
  if (ids.length) await recordManualPayment({ clubId: user.clubId, invoiceIds: ids, method, recordedById: user.id });
  const back = String(formData.get("back") ?? "/panel/aidatlar");
  revalidatePath(back);
}

export async function cancelInvoice(invoiceId: string) {
  const user = await requireUser(STAFF_ROLES);
  const inv = await db.invoice.findFirstOrThrow({ where: { id: invoiceId, clubId: user.clubId } });
  await db.invoice.updateMany({ where: { id: inv.id, status: "OPEN" }, data: { status: "CANCELLED" } });
  revalidatePath(`/panel/uyeler/${inv.memberId}`);
  revalidatePath("/panel/aidatlar");
}

export type DuesState = { message?: string; error?: string };

export async function generateDues(_prev: DuesState, formData: FormData): Promise<DuesState> {
  const user = await requireUser(STAFF_ROLES);
  const period = String(formData.get("period") || periodOf(new Date()));
  if (!/^\d{4}-\d{2}$/.test(period)) return { error: "Dönem YYYY-AA biçiminde olmalı" };
  const count = await createMonthlyDues(user.clubId, period);
  revalidatePath("/panel/aidatlar");
  revalidatePath("/panel");
  return { message: `${period} dönemi için ${count} aidat oluşturuldu.` };
}

export type ResetState = { error?: string; password?: string; email?: string };

/** Veliye yeni geçici şifre verir; şifre yalnızca bir kez gösterilir. */
export async function resetParentPassword(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const user = await requireUser(STAFF_ROLES);
  const parentId = String(formData.get("parentId") ?? "");
  const parent = await db.user.findFirst({ where: { id: parentId, clubId: user.clubId, role: "PARENT" } });
  if (!parent) return { error: "Veli bulunamadı" };
  const password = generateTempPassword();
  await db.$transaction([
    db.user.update({ where: { id: parent.id }, data: { passwordHash: await hashPassword(password) } }),
    db.session.deleteMany({ where: { userId: parent.id } }),
  ]);
  return { password, email: parent.email };
}

export async function setMemberFee(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const memberId = String(formData.get("memberId") ?? "");
  const raw = String(formData.get("monthlyFee") ?? "").trim();
  await db.member.updateMany({
    where: { id: memberId, clubId: user.clubId },
    data: { monthlyFee: raw ? fromKurus(toKurus(raw)) : null },
  });
  revalidatePath(`/panel/uyeler/${memberId}`);
}

const leftSchema = z.object({
  memberId: z.string().min(1),
  leftAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  leftNote: z.string().trim().max(500).optional(),
});

/**
 * Sporcu kulüpten ayrıldı: pasife alınır, ayrılış ayından sonraki açık borçları iptal edilir,
 * veli portalından çıkar. Başka aktif sporcusu olmayan velilerin oturumları kapatılır.
 */
export async function markMemberLeft(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const d = leftSchema.parse(Object.fromEntries(formData));
  const leftAt = new Date(`${d.leftAt}T00:00:00Z`);
  const monthEnd = new Date(Date.UTC(leftAt.getUTCFullYear(), leftAt.getUTCMonth() + 1, 0));

  const member = await db.member.findFirst({
    where: { id: d.memberId, clubId: user.clubId },
    include: { guardians: true },
  });
  if (!member) return;

  await db.$transaction([
    db.member.update({
      where: { id: member.id },
      data: { status: "PASSIVE", leftAt, endDate: leftAt, leftNote: d.leftNote || null },
    }),
    db.invoice.updateMany({
      where: { memberId: member.id, status: "OPEN", dueDate: { gt: monthEnd } },
      data: { status: "CANCELLED" },
    }),
  ]);

  for (const g of member.guardians) {
    const stillActive = await db.member.count({ where: { status: "ACTIVE", guardians: { some: { userId: g.userId } } } });
    if (stillActive === 0) await db.session.deleteMany({ where: { userId: g.userId } });
  }
  revalidatePath(`/panel/uyeler/${member.id}`);
  revalidatePath("/panel");
}

/** Yanlışlıkla "ayrıldı" işaretlendiyse geri alır (iptal edilen borçlar iptal kalır). */
export async function undoMemberLeft(memberId: string) {
  const user = await requireUser(STAFF_ROLES);
  await db.member.updateMany({
    where: { id: memberId, clubId: user.clubId },
    data: { status: "ACTIVE", leftAt: null, endDate: null, leftNote: null },
  });
  revalidatePath(`/panel/uyeler/${memberId}`);
  revalidatePath("/panel");
}

// ---- Tahsilat kalemleri (Aidat, Harcırah, Özel Ders, Kıyafet, Ekipman) ----

const chargeSchema = z.object({
  memberId: z.string().min(1),
  category: z.enum(["AIDAT", "HARCIRAH", "OZEL_DERS", "KIYAFET", "EKIPMAN"]),
  item: z.string().trim().optional(),
  text: z.string().trim().max(200).optional(),
  quantity: z.coerce.number().int().min(1).max(50).default(1),
  amount: z.string().min(1),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period: z.string().regex(/^\d{4}-\d{2}$/).optional().or(z.literal("")),
});

export type ChargeState = { error?: string; ok?: string };

export async function addCharge(_prev: ChargeState, formData: FormData): Promise<ChargeState> {
  const user = await requireUser(STAFF_ROLES);
  const parsed = chargeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Bilgileri kontrol edin." };
  const d = parsed.data;
  const member = await db.member.findFirst({ where: { id: d.memberId, clubId: user.clubId } });
  if (!member) return { error: "Sporcu bulunamadı." };
  const cat = categoryOf(d.category)!;
  if (d.category === "HARCIRAH" && !d.text) return { error: "Müsabaka adını yazın." };
  if (d.item === OTHER_ITEM && !d.text) return { error: "Ürün adını yazın." };
  if (d.category === "AIDAT" && !d.period) return { error: "Ayı seçin." };
  const kurus = parseAmount(d.amount);
  if (!kurus) return { error: "Tutarı doğru girin (örn. 3.500 veya 3500,00)." };

  if (d.category === "AIDAT") {
    const exists = await db.invoice.findFirst({
      where: { memberId: member.id, period: d.period!, status: { not: "CANCELLED" } },
    });
    if (exists) return { error: `${periodLabel(d.period!)} aidatı bu sporcu için zaten var.` };
  }

  const invoice = await db.invoice.create({
    data: {
      clubId: user.clubId,
      memberId: member.id,
      type: cat.type,
      period: d.category === "AIDAT" ? d.period : null,
      description:
        d.category === "AIDAT"
          ? `${periodLabel(d.period!)} aidatı`
          : chargeDescription({ category: d.category, item: d.item, text: d.text, quantity: d.quantity }),
      amount: fromKurus(kurus),
      dueDate: new Date(`${d.dueDate}T00:00:00Z`),
    },
  });
  if (d.category === "OZEL_DERS" && d.item) {
    await createLessonPackage({ clubId: user.clubId, memberId: member.id, itemName: d.item, quantity: d.quantity, invoiceId: invoice.id });
  }
  revalidatePath(`/panel/uyeler/${member.id}`);
  revalidatePath("/panel");
  return { ok: `${cat.label} borcu eklendi.` };
}

export async function saveCatalogPrices(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const items = await db.chargeItem.findMany({ where: { clubId: user.clubId } });
  for (const it of items) {
    const raw = formData.get(`price_${it.id}`);
    if (raw === null) continue;
    const v = String(raw).trim();
    const k = v ? parseAmount(v) : null;
    const price = k ? fromKurus(k) : null;
    if (String(price ?? "") !== String(it.price ?? "")) {
      await db.chargeItem.update({ where: { id: it.id }, data: { price } });
    }
  }
  revalidatePath("/panel/fiyatlar");
  redirect("/panel/fiyatlar?kaydedildi=1");
}

export async function addCatalogItem(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const category = String(formData.get("category") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!categoryOf(category) || !name) return;
  const price = String(formData.get("price") ?? "").trim();
  await db.chargeItem.upsert({
    where: { clubId_category_name: { clubId: user.clubId, category, name } },
    update: { active: true },
    create: { clubId: user.clubId, category, name, sort: 900, price: parseAmount(price) ? fromKurus(parseAmount(price)!) : null },
  });
  revalidatePath("/panel/fiyatlar");
}

export async function removeCatalogItem(itemId: string) {
  const user = await requireUser(STAFF_ROLES);
  await db.chargeItem.updateMany({ where: { id: itemId, clubId: user.clubId }, data: { active: false } });
  revalidatePath("/panel/fiyatlar");
}

// ---- Özel ders takibi ----

export async function recordLesson(packageId: string, formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const pkg = await db.lessonPackage.findFirst({ where: { id: packageId, clubId: user.clubId }, include: { uses: true } });
  if (!pkg || pkg.uses.length >= pkg.total) return;
  const date = String(formData.get("date") || new Date().toISOString().slice(0, 10));
  const note = String(formData.get("note") ?? "").trim() || null;
  await db.lessonUse.create({ data: { packageId: pkg.id, date: new Date(`${date}T00:00:00Z`), note } });
  revalidatePath(`/panel/uyeler/${pkg.memberId}`);
}

export async function undoLesson(useId: string) {
  const user = await requireUser(STAFF_ROLES);
  const use = await db.lessonUse.findFirst({ where: { id: useId, package: { clubId: user.clubId } }, include: { package: true } });
  if (!use) return;
  await db.lessonUse.delete({ where: { id: use.id } });
  revalidatePath(`/panel/uyeler/${use.package.memberId}`);
}

// ---- Takvim ----

const eventSchema = z.object({
  kind: z.enum(["ANTRENMAN", "MUSABAKA", "OZEL_DERS", "TATIL", "DIGER"]),
  title: z.string().trim().min(2).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
  branchId: z.string().optional(),
  location: z.string().trim().max(120).optional(),
  note: z.string().trim().max(300).optional(),
});

export type EventState = { error?: string; ok?: string };

export async function addEvent(_prev: EventState, formData: FormData): Promise<EventState> {
  const user = await requireUser(STAFF_ROLES);
  const parsed = eventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Başlık ve tarihi girin." };
  const d = parsed.data;
  const branch = d.branchId ? await db.branch.findFirst({ where: { id: d.branchId, clubId: user.clubId } }) : null;
  // Türkiye saati (UTC+3) olarak kaydedilir
  const startsAt = new Date(`${d.date}T${d.time || "00:00"}:00+03:00`);
  await db.event.create({
    data: {
      clubId: user.clubId,
      branchId: branch?.id ?? null,
      kind: d.kind,
      title: d.title,
      startsAt,
      location: d.location || null,
      note: d.note || null,
    },
  });
  revalidatePath("/panel/takvim");
  return { ok: "Takvime eklendi." };
}

export async function deleteEvent(eventId: string) {
  const user = await requireUser(STAFF_ROLES);
  await db.event.deleteMany({ where: { id: eventId, clubId: user.clubId } });
  revalidatePath("/panel/takvim");
}
