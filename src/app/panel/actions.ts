"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { generateTempPassword, hashPassword, PANEL_ROLES, requireUser, STAFF_ROLES, trainerScope } from "@/lib/auth";
import { fromKurus, parseAmount, periodLabel, planMonthlyDues, toKurus } from "@/lib/billing";
import { categoryOf, chargeDescription, OTHER_ITEM } from "@/lib/catalog";
import { recordManualPayment } from "@/lib/payments/service";
import { queuePaymentReceipt } from "@/lib/whatsapp";
import { sendMail, welcomeMail } from "@/lib/mail";
import { memberBalances } from "@/lib/balance";
import { applyStock, restoreStock, WAREHOUSES, warehouseLabel } from "@/lib/stock";
import { DOC_KINDS, DOC_TYPES, MAX_DOC_BYTES, docKindLabel, parseDateInput } from "@/lib/profile";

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

export type NewMemberState = {
  error?: string;
  done?: {
    memberId: string;
    memberName: string;
    fee: string | null;
    parent?: { name: string; email: string; password?: string };
    mail?: { sent: boolean; reason?: string };
  };
};

const newParentSchema = z.object({
  parentName: z.string().trim().optional(),
  parentEmail: z.union([z.literal(""), z.string().trim().toLowerCase().email("Veli e-postası geçerli değil")]).optional(),
  parentPhone: z.string().trim().optional(),
  monthlyFee: z.string().trim().optional(),
  nationalId: z.string().trim().optional(),
});

/** Yeni üye + (e-posta yazıldıysa) veli hesabı geçici şifreyle açılır; şifre ekranda gösterilir (Serkan 2026-12-10). */
export async function createMember(_prev: NewMemberState, formData: FormData): Promise<NewMemberState> {
  const user = await requireUser(STAFF_ROLES);
  const raw = Object.fromEntries(formData);
  const parsed = memberSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const extra = newParentSchema.safeParse(raw);
  if (!extra.success) return { error: extra.error.issues[0]?.message };
  const data = parsed.data;
  const { parentEmail, parentPhone, monthlyFee } = extra.data;
  const tc = (extra.data.nationalId ?? "").replace(/\D/g, "");
  if (tc && tc.length !== 11) return { error: "TC kimlik no 11 haneli olmalı" };
  const parentName = extra.data.parentName || "";
  let feeKurus: number | null = null;
  if (monthlyFee && user.role === "ADMIN") {
    feeKurus = parseAmount(monthlyFee);
    if (feeKurus == null) return { error: "Aidat tutarı geçerli değil (ör. 3.500)" };
  }
  if (parentEmail && parentName.length < 2) return { error: "Veli adı soyadı gerekli" };
  const branch = await db.branch.findFirst({ where: { id: data.branchId, clubId: user.clubId } });
  if (!branch) return { error: "Şube seçin" };
  const group = data.groupId ? await db.trainingGroup.findFirst({ where: { id: data.groupId, branchId: branch.id } }) : null;
  if (parentEmail) {
    const existing = await db.user.findUnique({ where: { email: parentEmail } });
    if (existing && (existing.clubId !== user.clubId || existing.role !== "PARENT")) return { error: "Bu e-posta başka bir hesapta (yönetici/antrenör) kullanılıyor" };
  }

  const password = generateTempPassword();
  const passwordHash = await hashPassword(password);
  const result = await db.$transaction(async (tx) => {
    const member = await tx.member.create({
      data: {
        clubId: user.clubId,
        branchId: branch.id,
        groupId: group?.id ?? null,
        firstName: data.firstName,
        lastName: data.lastName,
        birthDate: data.birthDate,
        phone: data.phone || null,
        nationalId: tc || null,
        startDate: new Date(`${data.startDate}T00:00:00Z`),
        monthlyFee: feeKurus != null ? fromKurus(feeKurus) : null,
      },
    });
    let parent: NonNullable<NewMemberState["done"]>["parent"];
    if (parentEmail) {
      const existing = await tx.user.findUnique({ where: { email: parentEmail } });
      const p = existing ?? await tx.user.create({
        data: { clubId: user.clubId, email: parentEmail, name: parentName, phone: parentPhone || null, role: "PARENT", passwordHash, mustChangePassword: true },
      });
      await tx.guardian.create({ data: { userId: p.id, memberId: member.id, relation: "Veli" } });
      parent = { name: p.name, email: p.email, ...(existing ? {} : { password }) };
    }
    return { member, parent };
  });
  revalidatePath("/panel/uyeler");
  const memberName = `${result.member.firstName} ${result.member.lastName}`;
  let mail: NonNullable<NewMemberState["done"]>["mail"];
  if (result.parent) {
    const m = welcomeMail(result.parent, memberName);
    const r = await sendMail(result.parent.email, m.subject, m.text);
    mail = r.sent ? { sent: true } : { sent: false, reason: r.reason };
  }
  const feeShown = user.role !== "ADMIN" ? null : feeKurus != null ? fromKurus(feeKurus) : group ? group.monthlyFee.toString() : null;
  return { done: { memberId: result.member.id, memberName, fee: feeShown, parent: result.parent, mail } };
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
        mustChangePassword: true,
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
      lucaStatus: "CUT", // yöneticinin yazdığı borç doğrudan Fatura Kes › Kesilecek'e düşer (Serkan 2026-12-12)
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
  // Kısmi ödenmiş borç iptal edilirse ödenen kısım tahsilata geri döner (alacak olur)
  await db.$transaction([
    db.invoicePart.deleteMany({ where: { invoiceId: inv.id } }),
    db.invoice.updateMany({ where: { id: inv.id, status: "OPEN" }, data: { status: "CANCELLED", paidPart: 0 } }),
  ]);
  revalidatePath(`/panel/uyeler/${inv.memberId}`);
  revalidatePath("/panel/aidatlar");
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
    db.user.update({ where: { id: parent.id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } }),
    db.session.deleteMany({ where: { userId: parent.id } }),
  ]);
  return { password, email: parent.email };
}

export async function setMemberFee(formData: FormData) {
  const user = await requireUser(["ADMIN"]); // anlaşılan ücreti yalnızca yönetici görür/değiştirir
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
  category: z.enum(["AIDAT", "HARCIRAH", "OZEL_DERS", "KIYAFET", "EKIPMAN", "GECMIS"]),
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

  // Kıyafet/Ekipman ürünü stok takibi için siparişe bağlanır; ödeme alınınca stoktan düşer
  const stockItem =
    (d.category === "KIYAFET" || d.category === "EKIPMAN") && d.item && d.item !== OTHER_ITEM
      ? await db.chargeItem.findFirst({ where: { clubId: user.clubId, category: d.category, name: d.item } })
      : null;
  await db.invoice.create({
    data: {
      clubId: user.clubId,
      memberId: member.id,
      type: cat.type,
      lucaStatus: "CUT", // Serkan 2026-12-12: yönetici borç yazınca otomatik Kesilecek
      itemId: stockItem?.id ?? null,
      quantity: stockItem ? (d.quantity ?? 1) : null,
      period: d.category === "AIDAT" ? d.period : null,
      description:
        d.category === "AIDAT"
          ? `${periodLabel(d.period!)} aidatı`
          : chargeDescription({ category: d.category, item: d.item, text: d.text, quantity: d.quantity }),
      amount: fromKurus(kurus),
      dueDate: new Date(`${d.dueDate}T00:00:00Z`),
    },
  });
  // Özel ders paketi otomatik açılmaz: ödeme alınınca yönetici açar (Serkan 2026-12-10).
  revalidatePath(`/panel/uyeler/${member.id}`);
  revalidatePath("/panel/borc-ekle");
  revalidatePath("/panel");
  return { ok: d.category === "GECMIS" ? "Geçmişe Ait Borç eklendi." : `${cat.label} borcu eklendi.` };
}

export async function saveCatalogPrices(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const items = await db.chargeItem.findMany({ where: { clubId: user.clubId } });
  for (const it of items) {
    const raw = formData.get(`price_${it.id}`);
    if (raw === null) continue;
    const v = String(raw).trim();
    // Sayfa açıldığından beri bu kutu değişmediyse dokunma (eski sekmeden kaydetme başka değişiklikleri silmesin)
    if (v === String(formData.get(`orig_${it.id}`) ?? "").trim()) continue;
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
  await db.$transaction([
    // Takvimden yazılmış dersse saat de boşalır
    db.coachSlot.updateMany({ where: { lessonUseId: use.id }, data: { status: "OPEN", memberId: null, bookedAt: null, requestedAt: null, lessonUseId: null } }),
    db.lessonUse.delete({ where: { id: use.id } }),
  ]);
  revalidatePath(`/panel/uyeler/${use.package.memberId}`);
}

// ---- Takvim ----

const eventSchema = z.object({
  kind: z.enum(["ANTRENMAN", "MUSABAKA", "OZEL_DERS", "TATIL", "DIGER"]),
  title: z.string().trim().min(2).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
  scope: z.enum(["ULUSAL", "ULUSLARARASI"]).optional().or(z.literal("")),
  series: z.enum(["TEF", "EFC", "FIE", "CIRCUIT"]).optional().or(z.literal("")),
  ageGroup: z.string().trim().max(60).optional(),
  branchId: z.string().optional(),
  memberId: z.string().optional(),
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
  const member = d.kind === "OZEL_DERS" && d.memberId
    ? await db.member.findFirst({ where: { id: d.memberId, clubId: user.clubId } })
    : null;
  if (d.kind === "OZEL_DERS" && !member) return { error: "Özel ders için sporcu seçin." };
  if (d.kind === "MUSABAKA" && !d.scope) return { error: "Müsabaka ulusal mı uluslararası mı, seçin." };
  if (d.endDate && d.endDate < d.date) return { error: "Bitiş günü başlangıçtan önce olamaz." };
  // Türkiye saati (UTC+3) olarak kaydedilir
  const startsAt = new Date(`${d.date}T${d.time || "00:00"}:00+03:00`);
  await db.event.create({
    data: {
      clubId: user.clubId,
      // Müsabakalar tüm velilere görünür; özel ders sporcunun şubesine bağlanır
      branchId: d.kind === "MUSABAKA" ? null : member ? member.branchId : branch?.id ?? null,
      kind: d.kind,
      title: d.title,
      startsAt,
      endDate: d.kind === "MUSABAKA" && d.endDate ? new Date(`${d.endDate}T00:00:00Z`) : null,
      scope: d.kind === "MUSABAKA" ? d.scope || null : null,
      series: d.kind === "MUSABAKA" ? d.series || null : null,
      ageGroup: d.kind === "MUSABAKA" ? d.ageGroup || null : null,
      memberId: member?.id ?? null,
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

export async function removeRegistration(regId: string) {
  const user = await requireUser(STAFF_ROLES);
  await db.eventRegistration.deleteMany({ where: { id: regId, event: { clubId: user.clubId } } });
  revalidatePath("/panel/takvim");
}

// ---- Sporcu profili ----

const opt = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, 200) : null;
};

export async function updateMemberProfile(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const memberId = String(formData.get("memberId") ?? "");
  const member = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId } });
  if (!member) return;
  const groupId = String(formData.get("groupId") ?? "");
  const group = groupId ? await db.trainingGroup.findFirst({ where: { id: groupId, clubId: user.clubId } }) : null;
  const days = [...new Set(formData.getAll("day").map(Number).filter((n) => n >= 1 && n <= 7))].sort();
  const startDate = parseDateInput(formData.get("startDate"));
  await db.member.update({
    where: { id: member.id },
    data: {
      ...(startDate ? { startDate } : {}),
      ...(opt(formData.get("firstName")) ? { firstName: opt(formData.get("firstName"))! } : {}),
      ...(opt(formData.get("lastName")) ? { lastName: opt(formData.get("lastName"))! } : {}),
      groupId: group?.id ?? null,
      trainingDays: days,
      licenseNo: opt(formData.get("licenseNo")),
      nationalId: (() => { const t = String(formData.get("nationalId") ?? "").replace(/\D/g, ""); return t.length === 11 ? t : null; })(),
      licenseValidUntil: parseDateInput(formData.get("licenseValidUntil")),
      birthDate: parseDateInput(formData.get("birthDate")),
      memberGroup: opt(formData.get("memberGroup")),
      school: opt(formData.get("school")),
      phone: opt(formData.get("phone")),
      email: opt(formData.get("email")),
      address: opt(formData.get("address")),
      workAddress: opt(formData.get("workAddress")),
      motherName: opt(formData.get("motherName")),
      motherPhone: opt(formData.get("motherPhone")),
      fatherName: opt(formData.get("fatherName")),
      fatherPhone: opt(formData.get("fatherPhone")),
      emergencyName: opt(formData.get("emergencyName")),
      emergencyPhone: opt(formData.get("emergencyPhone")),
      emergencyRelation: opt(formData.get("emergencyRelation")),
    },
  });
  revalidatePath(`/panel/uyeler/${member.id}`);
  redirect(`/panel/uyeler/${member.id}?kaydedildi=1#bilgiler`);
}

export type DocState = { error?: string; ok?: string };

export async function uploadDocument(_prev: DocState, formData: FormData): Promise<DocState> {
  const user = await requireUser(STAFF_ROLES);
  const memberId = String(formData.get("memberId") ?? "");
  const member = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId } });
  if (!member) return { error: "Sporcu bulunamadı." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Dosya seçin." };
  if (file.size > MAX_DOC_BYTES) return { error: "Dosya en fazla 4 MB olabilir." };
  if (!DOC_TYPES.includes(file.type)) return { error: "Yalnızca PDF, JPG veya PNG yüklenebilir." };
  const kind = DOC_KINDS.some((k) => k.key === formData.get("kind")) ? String(formData.get("kind")) : "DIGER";
  const title = opt(formData.get("title")) ?? docKindLabel(kind);
  await db.memberDocument.create({
    data: {
      clubId: user.clubId,
      memberId: member.id,
      kind,
      title,
      fileName: file.name.slice(0, 150),
      mimeType: file.type,
      size: file.size,
      data: new Uint8Array(await file.arrayBuffer()),
    },
  });
  revalidatePath(`/panel/uyeler/${member.id}`);
  return { ok: "Belge yüklendi; veli portalında da görünür." };
}

export async function deleteDocument(docId: string) {
  const user = await requireUser(STAFF_ROLES);
  const doc = await db.memberDocument.findFirst({ where: { id: docId, clubId: user.clubId }, select: { id: true, memberId: true } });
  if (!doc) return;
  await db.memberDocument.delete({ where: { id: doc.id } });
  revalidatePath(`/panel/uyeler/${doc.memberId}`);
}

// ---- Yoklama ----

export async function saveAttendance(formData: FormData) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const date = parseDateInput(formData.get("date"));
  const back = String(formData.get("back") ?? "/panel/yoklama");
  if (!date) redirect(back);
  const listed = formData.getAll("memberId").map(String);
  const present = new Set(formData.getAll("present").map(String));
  const members = await db.member.findMany({
    where: { id: { in: listed }, clubId: user.clubId, ...(scope?.branchId ? { branchId: scope.branchId } : {}) },
    select: { id: true },
  });
  // Eklemeli kayıt: seçilenler "geldi" olur; seçilmeyenlerin daha önceki kaydı bozulmaz (yoksa "gelmedi" yazılır).
  await db.$transaction(
    members.map((m) =>
      db.attendance.upsert({
        where: { memberId_date: { memberId: m.id, date } },
        update: present.has(m.id) ? { present: true } : {},
        create: { clubId: user.clubId, memberId: m.id, date, present: present.has(m.id) },
      }),
    ),
  );
  const url = new URL(back, "http://x");
  url.searchParams.set("kaydedildi", String(members.filter((m) => present.has(m.id)).length));
  redirect(url.pathname + url.search);
}

/** Yoklamada tek sporcuyu geldi/gelmedi yapar (yanlış işaretlemeyi düzeltmek için). */
export async function setAttendance(memberId: string, ymd: string, isPresent: boolean, back: string) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const date = parseDateInput(ymd);
  const member = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId, ...(scope?.branchId ? { branchId: scope.branchId } : {}) } });
  if (!date || !member) redirect(back);
  await db.attendance.upsert({
    where: { memberId_date: { memberId: member.id, date } },
    update: { present: isPresent },
    create: { clubId: user.clubId, memberId: member.id, date, present: isPresent },
  });
  redirect(back.startsWith("/panel/yoklama") ? back : "/panel/yoklama");
}

/** Yoklamaya misafir ekler: başka gruptan sporcu (geldi işaretlenir) ya da kulüp dışından biri (ad + kulüp). */
export async function addAttendanceGuest(formData: FormData) {
  const user = await requireUser(PANEL_ROLES);
  const date = parseDateInput(formData.get("date"));
  const back = String(formData.get("back") ?? "/panel/yoklama");
  const lesson = String(formData.get("lesson") ?? "").split(",").filter(Boolean).sort().join(",");
  const memberId = String(formData.get("memberId") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const fromClub = String(formData.get("fromClub") ?? "").trim().slice(0, 80);
  if (!date || !lesson) redirect(back);
  if (memberId) {
    // Antrenörler tüm sporcuları görebildiği için misafir sporcu her şubeden seçilebilir
    const member = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId } });
    if (member) {
      const exists = await db.attendanceGuest.findFirst({ where: { clubId: user.clubId, date, lesson, memberId: member.id } });
      if (!exists) await db.attendanceGuest.create({ data: { clubId: user.clubId, date, lesson, memberId: member.id } });
      await db.attendance.upsert({
        where: { memberId_date: { memberId: member.id, date } },
        update: { present: true },
        create: { clubId: user.clubId, memberId: member.id, date, present: true },
      });
    }
  } else if (name && !(await db.attendanceGuest.findFirst({ where: { clubId: user.clubId, date, lesson, name } }))) {
    await db.attendanceGuest.create({ data: { clubId: user.clubId, date, lesson, name, fromClub: fromClub || null } });
  }
  redirect(back.startsWith("/panel/yoklama") ? back : "/panel/yoklama");
}

export async function removeAttendanceGuest(guestId: string, back: string) {
  const user = await requireUser(PANEL_ROLES);
  const g = await db.attendanceGuest.findFirst({ where: { id: guestId, clubId: user.clubId } });
  if (g) {
    await db.attendanceGuest.delete({ where: { id: g.id } });
    if (g.memberId) await db.attendance.deleteMany({ where: { memberId: g.memberId, date: g.date } });
  }
  redirect(back.startsWith("/panel/yoklama") ? back : "/panel/yoklama");
}

// ---- Özel ders hocaları ----

export async function setCoachActive(coachId: string, active: boolean) {
  const user = await requireUser(STAFF_ROLES);
  await db.coach.updateMany({ where: { id: coachId, clubId: user.clubId }, data: { active } });
  if (!active) {
    // Pasif hocanın antrenör hesabının açık oturumları hemen kapanır.
    const coach = await db.coach.findFirst({ where: { id: coachId, clubId: user.clubId }, select: { userId: true } });
    if (coach?.userId) await db.session.deleteMany({ where: { userId: coach.userId } });
  }
  revalidatePath("/panel/hocalar");
}

// ---- Ürün görselleri ----

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type ImageState = { error?: string; ok?: string };

export async function uploadItemImage(itemId: string, _prev: ImageState, formData: FormData): Promise<ImageState> {
  const user = await requireUser(STAFF_ROLES);
  const item = await db.chargeItem.findFirst({ where: { id: itemId, clubId: user.clubId } });
  if (!item) return { error: "Ürün bulunamadı." };
  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "Görsel seçin." };
  if (!IMAGE_TYPES.includes(file.type)) return { error: "JPG, PNG veya WEBP yükleyin." };
  if (file.size > 3 * 1024 * 1024) return { error: "Görsel en fazla 3 MB olabilir." };
  const data = new Uint8Array(await file.arrayBuffer());
  await db.$transaction([
    db.chargeItemImage.upsert({ where: { itemId: item.id }, update: { data, mimeType: file.type }, create: { itemId: item.id, data, mimeType: file.type } }),
    db.chargeItem.update({ where: { id: item.id }, data: { imageVersion: (item.imageVersion ?? 0) + 1 } }),
  ]);
  revalidatePath("/panel/fiyatlar");
  revalidatePath(`/panel/fiyatlar/${item.id}`);
  return { ok: "Görsel yüklendi; velilere Market'te görünüyor." };
}

export async function removeItemImage(itemId: string) {
  const user = await requireUser(STAFF_ROLES);
  const item = await db.chargeItem.findFirst({ where: { id: itemId, clubId: user.clubId } });
  if (!item) return;
  await db.$transaction([
    db.chargeItemImage.deleteMany({ where: { itemId: item.id } }),
    db.chargeItem.update({ where: { id: item.id }, data: { imageVersion: null } }),
  ]);
  revalidatePath(`/panel/fiyatlar/${item.id}`);
}

/** Grubun haftalık ders programı: her gün için başlangıç–bitiş saati */
export async function saveGroupSchedule(groupId: string, formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const group = await db.trainingGroup.findFirst({ where: { id: groupId, clubId: user.clubId } });
  if (!group) return;
  const time = (v: FormDataEntryValue | null) => (/^\d{2}:\d{2}$/.test(String(v ?? "")) ? String(v) : "");
  const schedule: string[] = [];
  for (let d = 1; d <= 7; d++) {
    if (formData.get(`on_${d}`) !== "on") continue;
    const start = time(formData.get(`start_${d}`));
    const end = time(formData.get(`end_${d}`));
    schedule.push(`${d}|${start}|${end && end > start ? end : ""}`);
  }
  await db.$transaction([
    db.trainingGroup.update({ where: { id: group.id }, data: { schedule } }),
    // Sporcuların antrenman günleri grubun programıyla aynı olsun
    db.member.updateMany({ where: { groupId: group.id }, data: { trainingDays: schedule.map((s) => Number(s.split("|")[0])) } }),
  ]);
  revalidatePath("/panel/gruplar");
  redirect(`/panel/gruplar?kaydedildi=${group.id}`);
}

// ---- Toplu borç (Aidat ve Ödemeler) ----

const bulkSchema = z.object({
  category: z.enum(["AIDAT", "HARCIRAH"]),
  period: z.string().regex(/^\d{4}-\d{2}$/).optional().or(z.literal("")),
  description: z.string().trim().max(120).optional(),
  amount: z.string().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  target: z.string().regex(/^(all|branch:.+|group:.+|selected)$/),
  memberIds: z.string().optional(),
  step: z.enum(["preview", "confirm"]),
});

export type BulkState = { error?: string; ok?: string; preview?: { count: number; total: number; skipped: number; label: string; noFee: number } };

/**
 * Toplu Aidat (seçilen ay, her sporcuya kendi sözleşme ücreti) veya Toplu Harcırah (aynı tutar ve açıklama).
 * Kime: herkese, şubeye, gruba ya da listeden seçilen sporculara. Önce önizleme, sonra onay.
 * Aynı ayın aidatı ya da aynı açıklamalı harcırah zaten yazılmış sporcu atlanır.
 */
export async function bulkCharge(_prev: BulkState, formData: FormData): Promise<BulkState> {
  const user = await requireUser(STAFF_ROLES);
  const parsed = bulkSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Bilgileri kontrol edin." };
  const d = parsed.data;
  const selected = String(formData.get("memberIds") ?? "").split(",").filter(Boolean);
  const [kind, id] = d.target.split(":");
  if (kind === "selected" && selected.length === 0) return { error: "Listeden en az bir sporcu seçin." };
  const where = {
    clubId: user.clubId,
    status: "ACTIVE" as const,
    ...(kind === "branch" ? { branchId: id } : kind === "group" ? { groupId: id } : kind === "selected" ? { id: { in: selected } } : {}),
  };
  const members = await db.member.findMany({ where, include: { group: true } });

  let label = "tüm aktif sporculara";
  if (kind === "branch") label = `${(await db.branch.findFirst({ where: { id, clubId: user.clubId } }))?.name ?? "şube"} şubesindeki sporculara`;
  if (kind === "group") label = `${(await db.trainingGroup.findFirst({ where: { id, clubId: user.clubId } }))?.name ?? "grup"} grubundaki sporculara`;
  if (kind === "selected") label = "seçilen sporculara";

  let rows: { memberId: string; amount: string; description: string; period: string | null; type: string; dueDate: Date }[] = [];
  let skipped = 0;
  let noFee = 0;
  const dueDate = d.dueDate ? new Date(`${d.dueDate}T00:00:00Z`) : new Date();

  if (d.category === "AIDAT") {
    if (!d.period) return { error: "Ayı seçin." };
    const billed = await db.invoice.findMany({
      where: { clubId: user.clubId, period: d.period, memberId: { in: members.map((m) => m.id) }, status: { not: "CANCELLED" } },
      select: { memberId: true },
    });
    const billedSet = new Set(billed.map((b) => b.memberId));
    skipped = billedSet.size;
    const plan = planMonthlyDues(
      members.map((m) => ({
        memberId: m.id, status: m.status, startDate: m.startDate, endDate: m.endDate,
        group: m.group ? { name: m.group.name, monthlyFee: m.group.monthlyFee } : null, monthlyFee: m.monthlyFee,
      })),
      d.period,
      billedSet,
    );
    const feeless = new Set(members.filter((m) => m.monthlyFee == null).map((m) => m.id));
    noFee = plan.filter((p) => feeless.has(p.memberId)).length;
    rows = plan.map((p) => ({ memberId: p.memberId, amount: p.amount, description: p.description, period: p.period, type: "AİDAT", dueDate: p.dueDate }));
  } else {
    const description = (d.description ?? "").trim();
    if (description.length < 2) return { error: "Harcırahın ne için olduğunu yazın (örn. İzmir Harcırahı)." };
    const kurus = parseAmount(d.amount ?? "");
    if (!kurus) return { error: "Tutarı doğru girin (örn. 3.500 veya 3500,00)." };
    const type = categoryOf("HARCIRAH")!.type;
    const already = await db.invoice.findMany({
      where: { clubId: user.clubId, memberId: { in: members.map((m) => m.id) }, type, description, status: { not: "CANCELLED" } },
      select: { memberId: true },
    });
    const skip = new Set(already.map((a) => a.memberId));
    skipped = skip.size;
    rows = members.filter((m) => !skip.has(m.id)).map((m) => ({ memberId: m.id, amount: fromKurus(kurus), description, period: null, type, dueDate }));
  }

  if (d.step === "preview") {
    if (rows.length === 0) return { error: skipped ? "Seçilen sporcuların hepsine bu borç zaten yazılmış." : "Seçimde borç yazılacak aktif sporcu yok." };
    return { preview: { count: rows.length, total: rows.reduce((t, r) => t + toKurus(r.amount), 0), skipped, label, noFee } };
  }
  const res = await db.invoice.createMany({
    data: rows.map((r) => ({ clubId: user.clubId, memberId: r.memberId, type: r.type, period: r.period, description: r.description, amount: r.amount, dueDate: r.dueDate, lucaStatus: "CUT" })),
    skipDuplicates: true,
  });
  revalidatePath("/panel/aidatlar");
  revalidatePath("/panel");
  return { ok: `${res.count} sporcuya borç yazıldı.` };
}

// ---- Tahsilat (elle ödeme girişi) ----

const receiptSchema = z.object({
  memberId: z.string().min(1),
  amount: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  method: z.enum(["TRANSFER", "CASH", "CARD"]),
  payerName: z.string().trim().max(120).optional(),
  note: z.string().trim().max(300).optional(),
  invoiceIds: z.string().optional(),
  back: z.string().optional(),
});

export type ReceiptState = { error?: string; ok?: string };

/**
 * Bankadan / elden gelen parayı işler: ödeme sporcuya bağlanır, seçilen borçlar kapatılır.
 * Tutar seçilen borçlardan az ya da fazlaysa fark sporcunun bakiyesine eksi / artı olarak yazılır.
 * Kardeşlerin (aynı veliye bağlı) borçları da aynı ödemeyle kapatılabilir.
 */
export async function recordReceipt(_prev: ReceiptState, formData: FormData): Promise<ReceiptState> {
  const user = await requireUser(STAFF_ROLES);
  const parsed = receiptSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Tutar, tarih ve ödeme şeklini kontrol edin." };
  const d = parsed.data;
  const member = await db.member.findFirst({ where: { id: d.memberId, clubId: user.clubId }, include: { guardians: true } });
  if (!member) return { error: "Sporcu bulunamadı." };
  const ids = (d.invoiceIds ?? "").split(",").filter(Boolean);
  // "Alacaktan düş": para gelmedi, sporcunun artı bakiyesi seçilen borçlara kullanılır (0 TL'lik kayıt)
  const fromBalance = formData.get("fromBalance") === "1";
  const kurus = fromBalance ? 0 : parseAmount(d.amount);
  if (kurus === null) return { error: "Tutarı doğru girin (örn. 13.500 veya 13500,00)." };
  if (fromBalance && ids.length === 0) return { error: "Alacaktan düşülecek borçları seçin." };
  const family = await db.member.findMany({
    where: { clubId: user.clubId, OR: [{ id: member.id }, { guardians: { some: { userId: { in: member.guardians.map((g) => g.userId) } } } }] },
    select: { id: true },
  });
  const invoices = ids.length
    ? await db.invoice.findMany({ where: { id: { in: ids }, clubId: user.clubId, status: "OPEN", memberId: { in: family.map((f) => f.id) } } })
    : [];
  if (invoices.length !== ids.length) return { error: "Seçilen borçlardan biri artık açık değil; sayfayı yenileyin." };
  const paidAt = new Date(`${d.date}T12:00:00Z`);
  // Para seçilen borçlara son ödeme gününe göre sırayla dağıtılır: yeten borç kapanır,
  // yetmeyen borca kısmi ödeme yazılır (borç açık kalır), artan para alacak olur.
  const ordered = [...invoices].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  const closeIds: string[] = [];
  const parts: { invoiceId: string; kurus: number }[] = [];
  if (fromBalance) closeIds.push(...ordered.map((i) => i.id));
  else {
    let left = kurus;
    for (const inv of ordered) {
      const rem = toKurus(inv.amount) - toKurus(inv.paidPart);
      if (left >= rem) { closeIds.push(inv.id); left -= rem; }
      else if (left > 0) { parts.push({ invoiceId: inv.id, kurus: left }); left = 0; }
    }
  }
  const paymentId = await db.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        clubId: user.clubId,
        memberId: member.id,
        amount: fromKurus(kurus),
        method: d.method,
        status: "SUCCEEDED",
        provider: "manual",
        paidById: user.id,
        payerName: d.payerName || null,
        note: fromBalance ? [d.note, "Alacaktan düşüldü"].filter(Boolean).join(" · ") : d.note || null,
        completedAt: paidAt,
      },
    });
    if (closeIds.length) {
      await tx.invoice.updateMany({
        where: { id: { in: closeIds }, status: "OPEN" },
        data: { status: "PAID", paidAt, paymentId: payment.id },
      });
      await applyStock(tx, { paymentId: payment.id });
    }
    for (const pt of parts) {
      await tx.invoicePart.create({ data: { invoiceId: pt.invoiceId, paymentId: payment.id, amount: fromKurus(pt.kurus) } });
      await tx.invoice.update({ where: { id: pt.invoiceId }, data: { paidPart: { increment: fromKurus(pt.kurus) } } });
    }
    return payment.id;
  });
  // WhatsApp "ödemeniz alındı" yalnız kuyruğa (yönetici onaylayınca gider); alacaktan düşmede para gelmediği için yok
  if (!fromBalance) await queuePaymentReceipt(user.clubId, paymentId);
  const covered = invoices.filter((i) => closeIds.includes(i.id)).reduce((t, i) => t + toKurus(i.amount) - toKurus(i.paidPart), 0)
    + parts.reduce((t, p) => t + p.kurus, 0);
  const diff = kurus - covered;
  revalidatePath("/panel/tahsilat");
  revalidatePath("/panel/aidatlar");
  revalidatePath(`/panel/uyeler/${member.id}`);
  const famBal = [...(await memberBalances(user.clubId, family.map((f) => f.id))).values()].reduce((t, b) => t + b.balance, 0);
  const balInfo = ` ${family.length > 1 ? "Aile bakiyesi (kardeşlerle)" : "Güncel bakiye"}: ${famBal < 0 ? "−" : famBal > 0 ? "+" : ""}${new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Math.abs(famBal) / 100)}.`;
  const tl = (k: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Math.abs(k) / 100);
  const partInfo = parts.length ? ` ${parts.length} borca kısmi ödeme yazıldı (${tl(parts[0].kurus)}), kalanı açık.` : "";
  return {
    ok: fromBalance ? `${member.firstName} ${member.lastName}: ${invoices.length} borç alacaktan düşüldü (${tl(covered)}).${balInfo}` : `${member.firstName} ${member.lastName}: ${tl(kurus)} tahsilat işlendi` +
      (closeIds.length ? `, ${closeIds.length} borç tamamen kapandı` : "") + "." + partInfo +
      (diff > 0 ? ` ${tl(diff)} fazla ödeme, bakiyeye alacak (+) yazıldı.` : "") + balInfo,
  };
}

/** Elle girilen tahsilatı geri alır: kapattığı borçlar tekrar açılır. */
export async function deleteReceipt(paymentId: string) {
  const user = await requireUser(STAFF_ROLES);
  const p = await db.payment.findFirst({ where: { id: paymentId, clubId: user.clubId, provider: "manual" } });
  if (!p) return;
  await db.$transaction(async (tx) => {
    await restoreStock(tx, { paymentId: p.id });
    for (const pt of await tx.invoicePart.findMany({ where: { paymentId: p.id } })) {
      await tx.invoice.update({ where: { id: pt.invoiceId }, data: { paidPart: { decrement: pt.amount } } });
    }
    await tx.invoicePart.deleteMany({ where: { paymentId: p.id } });
    await tx.invoice.updateMany({ where: { paymentId: p.id }, data: { status: "OPEN", paidAt: null, paymentId: null } });
    await tx.payment.delete({ where: { id: p.id } });
    await tx.whatsappMessage.updateMany({ where: { paymentId: p.id, status: "BEKLIYOR" }, data: { status: "IPTAL", error: "Tahsilat geri alındı" } });
  });
  revalidatePath("/panel/tahsilat");
  revalidatePath("/panel/aidatlar");
  if (p.memberId) revalidatePath(`/panel/uyeler/${p.memberId}`);
}

// ---- Sporcu fotoğrafı ----

export async function uploadMemberPhoto(memberId: string, _prev: ImageState, formData: FormData): Promise<ImageState> {
  const user = await requireUser(STAFF_ROLES);
  const member = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId } });
  if (!member) return { error: "Sporcu bulunamadı." };
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "Fotoğraf seçin." };
  if (!IMAGE_TYPES.includes(file.type)) return { error: "JPG, PNG veya WEBP yükleyin." };
  if (file.size > 3 * 1024 * 1024) return { error: "Fotoğraf en fazla 3 MB olabilir." };
  const data = new Uint8Array(await file.arrayBuffer());
  await db.$transaction([
    db.memberPhoto.upsert({ where: { memberId: member.id }, update: { data, mimeType: file.type }, create: { memberId: member.id, data, mimeType: file.type } }),
    db.member.update({ where: { id: member.id }, data: { photoVersion: member.photoVersion + 1 } }),
  ]);
  revalidatePath(`/panel/uyeler/${member.id}`);
  return { ok: "Fotoğraf yüklendi; veli de görüyor." };
}

export async function removeMemberPhoto(memberId: string) {
  const user = await requireUser(STAFF_ROLES);
  const member = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId } });
  if (!member) return;
  await db.$transaction([
    db.memberPhoto.deleteMany({ where: { memberId: member.id } }),
    db.member.update({ where: { id: member.id }, data: { photoVersion: 0 } }),
  ]);
  revalidatePath(`/panel/uyeler/${member.id}`);
}

// ---- Market stok (depo bazında; depo ayrımını yalnız yönetici görür) ----

export async function saveStock(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const items = await db.chargeItem.findMany({ where: { clubId: user.clubId, category: { in: ["KIYAFET", "EKIPMAN"] } } });
  for (const it of items) {
    for (const w of WAREHOUSES) {
      const raw = formData.get(`stock_${it.id}_${w.key}`);
      if (raw === null) continue;
      const v = String(raw).trim();
      // Sayfa açıldıktan sonra değişmeyen kutuya dokunma (arada yapılan satışlar silinmesin)
      if (v === String(formData.get(`orig_${it.id}_${w.key}`) ?? "").trim()) continue;
      if (v === "") {
        await db.itemStock.deleteMany({ where: { itemId: it.id, warehouse: w.key } });
        continue;
      }
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 100000) continue;
      await db.itemStock.upsert({
        where: { itemId_warehouse: { itemId: it.id, warehouse: w.key } },
        update: { quantity: n },
        create: { itemId: it.id, warehouse: w.key, quantity: n },
      });
    }
  }
  revalidatePath("/panel/stok");
  revalidatePath("/panel/fiyatlar");
  revalidatePath("/veli/market", "layout");
  redirect("/panel/stok?kaydedildi=1");
}

/** Yeni gelen malı seçilen depoya ekler (aynı ürün farklı depolara ayrı ayrı girilebilir). */
export async function addStockEntry(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const itemId = String(formData.get("itemId") ?? "");
  const warehouse = String(formData.get("warehouse") ?? "");
  const qty = Number(formData.get("quantity"));
  const item = await db.chargeItem.findFirst({ where: { id: itemId, clubId: user.clubId } });
  if (!item || !WAREHOUSES.some((w) => w.key === warehouse) || !Number.isInteger(qty) || qty === 0 || Math.abs(qty) > 100000) {
    redirect("/panel/stok?hata=1");
  }
  const cur = await db.itemStock.findUnique({ where: { itemId_warehouse: { itemId, warehouse } } });
  await db.itemStock.upsert({
    where: { itemId_warehouse: { itemId, warehouse } },
    update: { quantity: Math.max(0, (cur?.quantity ?? 0) + qty) },
    create: { itemId, warehouse, quantity: Math.max(0, qty) },
  });
  revalidatePath("/panel/stok");
  revalidatePath("/panel/fiyatlar");
  revalidatePath("/veli/market", "layout");
  redirect(`/panel/stok?eklendi=${encodeURIComponent(`${item.name} · ${warehouseLabel(warehouse)} ${qty > 0 ? "+" : ""}${qty}`)}`);
}

// ---- Bildirimler (yönetici) ----

export async function markNotificationRead(id: string) {
  const user = await requireUser(STAFF_ROLES);
  await db.notification.updateMany({ where: { id, clubId: user.clubId, readAt: null }, data: { readAt: new Date(), readById: user.id } });
  revalidatePath("/panel/bildirimler");
  revalidatePath("/panel");
}

export async function markAllNotificationsRead() {
  const user = await requireUser(STAFF_ROLES);
  await db.notification.updateMany({ where: { clubId: user.clubId, readAt: null }, data: { readAt: new Date(), readById: user.id } });
  revalidatePath("/panel/bildirimler");
  revalidatePath("/panel");
}

export type GuardianEditState = { error?: string; ok?: string };

/** Veli hesabını düzeltir: ad, e-posta, telefon, yakınlık (Serkan 2026-12-11). */
export async function updateGuardian(_prev: GuardianEditState, formData: FormData): Promise<GuardianEditState> {
  const user = await requireUser(STAFF_ROLES);
  const parsed = guardianSchema.extend({ parentId: z.string().min(1) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const d = parsed.data;
  const parent = await db.user.findFirst({ where: { id: d.parentId, clubId: user.clubId, role: "PARENT" } });
  if (!parent) return { error: "Veli bulunamadı" };
  if (d.email !== parent.email) {
    const other = await db.user.findUnique({ where: { email: d.email } });
    if (other) return { error: "Bu e-posta başka bir hesapta kullanılıyor" };
  }
  await db.$transaction([
    db.user.update({ where: { id: parent.id }, data: { name: d.name, email: d.email, phone: d.phone || null } }),
    db.guardian.updateMany({ where: { userId: parent.id, memberId: d.memberId }, data: { relation: d.relation || "Veli" } }),
  ]);
  revalidatePath(`/panel/uyeler/${d.memberId}`);
  return { ok: "Kaydedildi" };
}

/** Veli hesabının bu sporcuyla bağını kaldırır (hesap silinmez). */
export async function unlinkGuardian(parentId: string, memberId: string) {
  const user = await requireUser(STAFF_ROLES);
  const member = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId } });
  if (!member) return;
  await db.guardian.deleteMany({ where: { userId: parentId, memberId } });
  revalidatePath(`/panel/uyeler/${memberId}`);
}

const CONTACT_FIELDS: Record<string, string[]> = {
  sporcu: ["phone", "email"],
  anne: ["motherName", "motherPhone"],
  baba: ["fatherName", "fatherPhone"],
  acil: ["emergencyName", "emergencyPhone", "emergencyRelation"],
  ev: ["address"],
  is: ["workAddress"],
};

/** İletişim satırını siler (Serkan 2026-12-11); düğme önce onay sorar. */
export async function clearMemberContact(memberId: string, kind: string) {
  const user = await requireUser(STAFF_ROLES);
  const fields = CONTACT_FIELDS[kind];
  if (!fields) return;
  await db.member.updateMany({ where: { id: memberId, clubId: user.clubId }, data: Object.fromEntries(fields.map((f) => [f, null])) });
  revalidatePath(`/panel/uyeler/${memberId}`);
}
