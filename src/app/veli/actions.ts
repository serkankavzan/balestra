"use server";

import { getStock } from "@/lib/stock";
import { notify, tl } from "@/lib/notify";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { DOC_TYPES, MAX_DOC_BYTES, PARENT_DOCS } from "@/lib/profile";
import { PaymentError, startParentCheckout } from "@/lib/payments/service";
import { db } from "@/lib/db";
import { hasKvkk, KVKK_VERSION, kvkkText } from "@/lib/kvkk";
import { fromKurus, startOfDayUTC, toKurus } from "@/lib/billing";
import { categoryOf, chargeDescription, MARKET_CATEGORIES, type CategoryKey } from "@/lib/catalog";
import { canCancelLesson, lessonsRequestable } from "@/lib/private-lessons";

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
  const stock = await getStock(items.map((i) => i.id));
  const wanted = new Map<string, number>();
  const rows = [];
  for (const l of lines) {
    const item = items.find((i) => i.id === l.itemId);
    const member = members.find((m) => m.id === l.memberId);
    if (!item || !item.price || !MARKET_CATEGORIES.includes(item.category as CategoryKey)) return { error: "Sepetteki bir ürün artık satılmıyor. Lütfen sepeti kontrol edin." };
    if (!member) return { error: "Sepetteki bir sporcu bulunamadı." };
    const cat = categoryOf(item.category)!;
    const qty = cat.key === "OZEL_DERS" ? 1 : l.quantity;
    const note = l.note.trim();
    const st = stock.get(item.id);
    if (st && cat.key !== "OZEL_DERS") {
      const total = (wanted.get(item.id) ?? 0) + qty;
      wanted.set(item.id, total);
      if (total > st.available) {
        return { error: st.available > 0 ? `${item.name} için stokta yalnızca ${st.available} adet var. Lütfen sepeti güncelleyin.` : `${item.name} tükendi. Lütfen sepetten çıkarın.` };
      }
    }
    rows.push({
      clubId: user.clubId,
      memberId: member.id,
      type: cat.type,
      description: chargeDescription({ category: cat.key, item: item.name, quantity: qty }) + (note ? ` (${note})` : "") + " · Market",
      amount: fromKurus(toKurus(item.price.toString()) * qty),
      dueDate: startOfDayUTC(new Date()),
      itemId: cat.key === "OZEL_DERS" ? null : item.id,
      quantity: cat.key === "OZEL_DERS" ? null : qty,
      status: "PENDING" as const, // yönetici onaylayınca cariye girer (Serkan 2026-12-12)
    });
  }
  // Özel ders paketi otomatik açılmaz: ödeme alınınca yönetici açar (Serkan 2026-12-10).
  const invoices = await db.$transaction(rows.map((data) => db.invoice.create({ data })));
  await notify({
    clubId: user.clubId,
    kind: "SIPARIS",
    title: `🛒 Market siparişi: ${tl(rows.reduce((t, r) => t + Number(r.amount), 0))}`,
    body: `${user.name} · ` + rows.map((r) => `${members.find((m) => m.id === r.memberId)?.firstName ?? ""}: ${r.description}`).join(", ") + " · onayınızı bekliyor",
    link: "/panel/onay",
  });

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
  if (r.count) {
    const slot = await db.coachSlot.findUnique({ where: { id: slotId }, include: { coach: true } });
    if (slot) {
      const when = slot.startsAt.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", weekday: "long", hour: "2-digit", minute: "2-digit" });
      await notify({
        clubId: user.clubId,
        kind: "DERS",
        title: `🤺 Özel ders talebi: ${child.firstName} ${child.lastName}`,
        body: `${user.name} · ${slot.coach.name} · ${when} · hoca/yönetici onayı bekliyor`,
        link: `/panel/ozel-ders?hafta=${slot.startsAt.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" })}&slot=${slot.id}`,
      });
    }
  }
  redirect(`/veli/dersler?sporcu=${memberId}&` + (r.count ? "ayrildi=1" : "hata=dolu"));
}

/**
 * Onay bekleyen talep her zaman geri çekilebilir.
 * Onaylı ders en az 12 saat önce iptal edilirse pakete geri döner; daha geç iptal edilemez, yapılmış sayılır.
 */
export async function cancelBooking(slotId: string) {
  const user = await requireUser(["PARENT"]);
  const slot = await db.coachSlot.findFirst({
    where: { id: slotId, startsAt: { gt: new Date() }, member: { guardians: { some: { userId: user.id } } } },
  });
  const base = `/veli/dersler?sporcu=${slot?.memberId ?? ""}&`;
  if (!slot) redirect(base + "hata=gec");
  if (slot.status === "CONFIRMED" && !canCancelLesson("PARENT", slot.startsAt)) redirect(base + "hata=gec");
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
  redirect("/veli/dersler/notlar");
}

const CHILD_FIELDS = ["school", "phone", "email", "address", "workAddress", "motherName", "motherPhone", "fatherName", "fatherPhone", "emergencyName", "emergencyRelation", "emergencyPhone"] as const;
const childInfoSchema = z.object(Object.fromEntries(CHILD_FIELDS.map((f) => [f, z.string().trim().max(200).optional()])) as Record<(typeof CHILD_FIELDS)[number], z.ZodOptional<z.ZodString>>);
export type ChildInfoState = { error?: string; ok?: string };

/** Veli, sporcusunun iletişim ve kişisel bilgilerini düzenler (doğum tarihi, grup, lisans kulüpte kalır). */
export async function updateChildInfo(memberId: string, _prev: ChildInfoState, formData: FormData): Promise<ChildInfoState> {
  const user = await requireUser(["PARENT"]);
  const child = await myActiveChild(user.id, memberId);
  if (!child) return { error: "Sporcu bulunamadı." };
  if (!(await hasKvkk(user.id, child.id))) return { error: "Önce KVKK formunu onaylayın." };
  const parsed = childInfoSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Bilgileri kontrol edin (her alan en fazla 200 karakter)." };
  const d = parsed.data;
  if (d.email && !z.string().email().safeParse(d.email).success) return { error: "E-posta adresini kontrol edin." };
  await db.member.update({
    where: { id: child.id },
    data: Object.fromEntries(CHILD_FIELDS.map((f) => [f, d[f] || null])),
  });
  revalidatePath("/veli/profil");
  revalidatePath(`/panel/uyeler/${child.id}`);
  return { ok: "Bilgiler kaydedildi." };
}

export type ParentDocState = { error?: string; ok?: string };

/** Veli, Profil'den istenen belgeyi yükler; aynı türdeki eski belge yenisiyle değişir. Sporcu fotoğrafı profil fotoğrafı da olur. */
export async function uploadParentDoc(memberId: string, kind: string, _prev: ParentDocState, formData: FormData): Promise<ParentDocState> {
  const user = await requireUser(["PARENT"]);
  const child = await myActiveChild(user.id, memberId);
  const def = PARENT_DOCS.find((d) => d.key === kind);
  if (!child || !def) return { error: "Sporcu bulunamadı." };
  if (!(await hasKvkk(user.id, child.id))) return { error: "Önce KVKK formunu onaylayın." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Fotoğraf seçin." };
  if (file.size > MAX_DOC_BYTES) return { error: "Dosya en fazla 4 MB olabilir." };
  if (!DOC_TYPES.includes(file.type)) return { error: "Fotoğraf (JPG, PNG) veya PDF yükleyin." };
  const data = new Uint8Array(await file.arrayBuffer());
  await db.$transaction(async (tx) => {
    await tx.memberDocument.deleteMany({ where: { memberId: child.id, kind } });
    await tx.memberDocument.create({
      data: { clubId: child.clubId, memberId: child.id, kind, title: def.label, fileName: file.name.slice(0, 150), mimeType: file.type, size: file.size, data },
    });
    if (kind === "FOTO" && file.type.startsWith("image/") && file.size <= 3 * 1024 * 1024) {
      await tx.memberPhoto.upsert({ where: { memberId: child.id }, update: { data, mimeType: file.type }, create: { memberId: child.id, data, mimeType: file.type } });
      await tx.member.update({ where: { id: child.id }, data: { photoVersion: { increment: 1 } } });
    }
  });
  revalidatePath("/veli/profil");
  revalidatePath(`/panel/uyeler/${child.id}`);
  return { ok: "Yüklendi" };
}

export type KvkkState = { error?: string };

/** Veli KVKK metnini onaylar (sporcu başına ayrı). Onay olmadan bilgi/belge girişi yapılamaz. */
export async function acceptKvkk(memberId: string, _prev: KvkkState, formData: FormData): Promise<KvkkState> {
  const user = await requireUser(["PARENT"]);
  const child = await myActiveChild(user.id, memberId);
  if (!child) return { error: "Sporcu bulunamadı." };
  if (formData.get("ok") !== "1") return { error: "Devam etmek için \"Okudum, anladım ve onaylıyorum\" kutusunu işaretleyin." };
  const h = await headers();
  const memberName = `${child.firstName} ${child.lastName}`;
  await db.kvkkConsent.upsert({
    where: { memberId_userId_version: { memberId: child.id, userId: user.id, version: KVKK_VERSION } },
    update: {},
    create: {
      clubId: child.clubId, memberId: child.id, userId: user.id, parentName: user.name, memberName, version: KVKK_VERSION,
      text: kvkkText(memberName, user.name),
      ip: (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || null, userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    },
  });
  revalidatePath("/veli/profil");
  revalidatePath("/panel/kvkk");
  return {};
}
