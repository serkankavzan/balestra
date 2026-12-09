"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { PaymentError, startParentCheckout } from "@/lib/payments/service";
import { db } from "@/lib/db";
import { fromKurus, startOfDayUTC, toKurus } from "@/lib/billing";
import { categoryOf, chargeDescription, MARKET_CATEGORIES, type CategoryKey } from "@/lib/catalog";
import { createLessonPackage } from "@/lib/lessons";
import { lessonsRequestable } from "@/lib/private-lessons";

export type PayState = { error?: string };

export async function startPayment(_prev: PayState, formData: FormData): Promise<PayState> {
  const user = await requireUser(["PARENT"]);
  const invoiceIds = formData.getAll("invoiceId").map(String).filter(Boolean);
  if (invoiceIds.length === 0) return { error: "Lütfen ödemek istediğiniz borçları seçin." };
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "127.0.0.1";
  let url: string;
  try {
    url = await startParentCheckout({ parentId: user.id, invoiceIds, ip });
  } catch (err) {
    if (err instanceof PaymentError) return { error: err.message };
    throw err;
  }
  redirect(url);
}

export type BuyState = { error?: string };

/** Market: veli seçtiği ürünü sporcusu adına sipariş eder ve doğrudan ödemeye geçer. */
export async function buyItem(_prev: BuyState, formData: FormData): Promise<BuyState> {
  const user = await requireUser(["PARENT"]);
  const itemId = String(formData.get("itemId") ?? "");
  const memberId = String(formData.get("memberId") ?? "");
  const quantity = Math.min(20, Math.max(1, Number(formData.get("quantity") ?? 1) | 0));
  const note = String(formData.get("note") ?? "").trim().slice(0, 100);

  const item = await db.chargeItem.findFirst({ where: { id: itemId, clubId: user.clubId, active: true } });
  if (!item || !item.price || !MARKET_CATEGORIES.includes(item.category as CategoryKey)) {
    return { error: "Bu ürün şu an satın alınamıyor." };
  }
  const member = await db.member.findFirst({
    where: { id: memberId, clubId: user.clubId, status: "ACTIVE", guardians: { some: { userId: user.id } } },
  });
  if (!member) return { error: "Lütfen sporcuyu seçin." };

  const cat = categoryOf(item.category)!;
  const desc = chargeDescription({ category: cat.key, item: item.name, quantity }) + (note ? ` (${note})` : "") + " · Market";
  const invoice = await db.invoice.create({
    data: {
      clubId: user.clubId,
      memberId: member.id,
      type: cat.type,
      description: desc,
      amount: fromKurus(toKurus(item.price.toString()) * quantity),
      dueDate: startOfDayUTC(new Date()),
    },
  });

  if (cat.key === "OZEL_DERS") {
    await createLessonPackage({ clubId: user.clubId, memberId: member.id, itemName: item.name, quantity, invoiceId: invoice.id });
  }

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "127.0.0.1";
  let url: string;
  try {
    url = await startParentCheckout({ parentId: user.id, invoiceIds: [invoice.id], ip });
  } catch (err) {
    if (err instanceof PaymentError) return { error: err.message };
    throw err;
  }
  redirect(url);
}

export type ProfileState = { error?: string; ok?: string };

export async function changePassword(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const user = await requireUser(["PARENT"]);
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const again = String(formData.get("again") ?? "");
  const row = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!row?.passwordHash || !(await verifyPassword(current, row.passwordHash))) return { error: "Mevcut şifre yanlış." };
  if (next.length < 8) return { error: "Yeni şifre en az 8 karakter olmalı." };
  if (next !== again) return { error: "Yeni şifreler birbirini tutmuyor." };
  if (next === current) return { error: "Yeni şifre eskisiyle aynı olamaz." };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
  return { ok: "Şifreniz değiştirildi." };
}

export async function updatePhone(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const user = await requireUser(["PARENT"]);
  const phone = String(formData.get("phone") ?? "").trim();
  if (phone && !/^[+0-9 ()-]{10,20}$/.test(phone)) return { error: "Telefon numarası geçersiz." };
  await db.user.update({ where: { id: user.id }, data: { phone: phone || null } });
  return { ok: "Telefon kaydedildi." };
}

async function myActiveChild(userId: string, memberId: string) {
  return db.member.findFirst({ where: { id: memberId, status: "ACTIVE", guardians: { some: { userId } } } });
}

/** Müsabakaya "Gideceğim" / "Vazgeç". */
export async function toggleGoing(eventId: string, memberId: string) {
  const user = await requireUser(["PARENT"]);
  const child = await myActiveChild(user.id, memberId);
  const event = await db.event.findFirst({ where: { id: eventId, clubId: user.clubId, kind: "MUSABAKA" } });
  if (!child || !event) return;
  const existing = await db.eventRegistration.findUnique({ where: { eventId_memberId: { eventId, memberId } } });
  if (existing) await db.eventRegistration.delete({ where: { id: existing.id } });
  else await db.eventRegistration.create({ data: { eventId, memberId } });
  revalidatePath("/veli/takvim");
}

/** Hocanın boş saatini sporcu için kapatır. Pakette kalan ders yoksa izin vermez. */
/** Veli boş saate ders talebi gönderir; hoca veya yönetici onaylayınca paketten düşer. */
export async function bookSlot(slotId: string, memberId: string) {
  const user = await requireUser(["PARENT"]);
  const child = await myActiveChild(user.id, memberId);
  if (!child) redirect("/veli/dersler");
  if ((await lessonsRequestable(memberId)) <= 0) redirect(`/veli/dersler?sporcu=${memberId}&hata=paket`);
  const r = await db.coachSlot.updateMany({
    where: {
      id: slotId, status: "OPEN", memberId: null, startsAt: { gt: new Date() },
      coach: { clubId: user.clubId, active: true, OR: [{ branchId: null }, { branchId: child.branchId }] },
    },
    data: { memberId, status: "REQUESTED", requestedAt: new Date(), bookedAt: new Date() },
  });
  redirect(`/veli/dersler?sporcu=${memberId}&` + (r.count ? "ayrildi=1" : "hata=dolu"));
}

/**
 * Onay bekleyen talep her zaman geri çekilebilir.
 * Onaylı ders en az 24 saat önce iptal edilirse pakete geri döner; daha geç iptal edilemez, yapılmış sayılır.
 */
export async function cancelBooking(slotId: string) {
  const user = await requireUser(["PARENT"]);
  const slot = await db.coachSlot.findFirst({
    where: { id: slotId, startsAt: { gt: new Date() }, member: { guardians: { some: { userId: user.id } } } },
  });
  const base = `/veli/dersler?sporcu=${slot?.memberId ?? ""}&`;
  if (!slot) redirect(base + "hata=gec");
  if (slot.status === "CONFIRMED" && slot.startsAt.getTime() - Date.now() < 24 * 3600_000) redirect(base + "hata=gec");
  await db.$transaction(async (tx) => {
    await tx.coachSlot.update({ where: { id: slot.id }, data: { status: "OPEN", memberId: null, bookedAt: null, requestedAt: null, lessonUseId: null } });
    if (slot.lessonUseId) await tx.lessonUse.deleteMany({ where: { id: slot.lessonUseId } });
  });
  redirect(base + "iptal=1");
}
