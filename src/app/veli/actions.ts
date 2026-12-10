"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { PaymentError, startParentCheckout } from "@/lib/payments/service";
import { db } from "@/lib/db";
import { fromKurus, startOfDayUTC, toKurus } from "@/lib/billing";
import { categoryOf, chargeDescription, MARKET_CATEGORIES, type CategoryKey } from "@/lib/catalog";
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

const cartSchema = z.array(z.object({
  itemId: z.string().min(1),
  memberId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(20),
  note: z.string().max(100).optional().default(""),
})).min(1, "Sepetiniz boş.").max(30);

/** Sepeti onaylar: her satır için borç yazar (fiyat sunucudan), hepsini tek ödemede öder. */
export async function checkoutCart(_prev: BuyState, formData: FormData): Promise<BuyState> {
  const user = await requireUser(["PARENT"]);
  let lines: z.infer<typeof cartSchema>;
  try {
    lines = cartSchema.parse(JSON.parse(String(formData.get("cart") ?? "[]")));
  } catch {
    return { error: "Sepet okunamadı, lütfen tekrar deneyin." };
  }
  const items = await db.chargeItem.findMany({ where: { id: { in: lines.map((l) => l.itemId) }, clubId: user.clubId, active: true } });
  const members = await db.member.findMany({
    where: { id: { in: lines.map((l) => l.memberId) }, clubId: user.clubId, status: "ACTIVE", guardians: { some: { userId: user.id } } },
  });
  const rows = [];
  for (const l of lines) {
    const item = items.find((i) => i.id === l.itemId);
    const member = members.find((m) => m.id === l.memberId);
    if (!item || !item.price || !MARKET_CATEGORIES.includes(item.category as CategoryKey)) return { error: "Sepetteki bir ürün artık satılmıyor. Lütfen sepeti kontrol edin." };
    if (!member) return { error: "Sepetteki bir sporcu bulunamadı." };
    const cat = categoryOf(item.category)!;
    const qty = cat.key === "OZEL_DERS" ? 1 : l.quantity;
    const note = l.note.trim();
    rows.push({
      clubId: user.clubId,
      memberId: member.id,
      type: cat.type,
      description: chargeDescription({ category: cat.key, item: item.name, quantity: qty }) + (note ? ` (${note})` : "") + " · Market",
      amount: fromKurus(toKurus(item.price.toString()) * qty),
      dueDate: startOfDayUTC(new Date()),
    });
  }
  // Özel ders paketi otomatik açılmaz: ödeme alınınca yönetici açar (Serkan 2026-12-10).
  const invoices = await db.$transaction(rows.map((data) => db.invoice.create({ data })));

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "127.0.0.1";
  let url: string;
  try {
    url = await startParentCheckout({ parentId: user.id, invoiceIds: invoices.map((i) => i.id), ip });
  } catch (err) {
    if (err instanceof PaymentError) return { error: err.message };
    throw err;
  }
  redirect(url);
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
      coach: { clubId: user.clubId, active: true, userId: { not: null }, OR: [{ branchId: null }, { branchId: child.branchId }] },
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

/** Veli hocanın ders notunu okudu: not "Ders Notları" arşivine geçer. */
export async function markNoteRead(slotId: string) {
  const user = await requireUser(["PARENT"]);
  await db.coachSlot.updateMany({
    where: { id: slotId, lessonNote: { not: null }, noteReadAt: null, member: { guardians: { some: { userId: user.id } } } },
    data: { noteReadAt: new Date() },
  });
  revalidatePath("/veli");
  revalidatePath("/veli/dersler");
  redirect("/veli/dersler#notlar");
}
