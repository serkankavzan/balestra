"use server";

import { canCancelLesson } from "@/lib/private-lessons";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { generateTempPassword, hashPassword, PANEL_ROLES, requireUser, STAFF_ROLES, trainerScope } from "@/lib/auth";
import { parseDateInput } from "@/lib/profile";
import { consumeLesson, SLOT_MIN } from "@/lib/private-lessons";
import { COACH_COLORS } from "@/lib/coach-color";
import { fromKurus, parseAmount } from "@/lib/billing";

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
  for (const k of ["ok", "hata", "eklendi", "n", "dolu", "eksik", "slot"]) url.searchParams.delete(k);
  for (const [k, v] of Object.entries(extra ?? {})) url.searchParams.set(k, v);
  return url.pathname + url.search + url.hash;
}

/** Boş özel ders saatleri açar: başlangıç–bitiş arası 30'ar dakikalık dilimler (antrenör yalnızca kendine). */
export async function openSlots(formData: FormData) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const coachId = scope ? scope.coachId : String(formData.get("coachId") ?? "");
  const coach = await db.coach.findFirst({ where: { id: coachId, clubId: user.clubId } });
  const date = parseDateInput(formData.get("date"));
  const toMin = (v: FormDataEntryValue | null) => {
    const m = String(v ?? "").match(/^(\d{2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  };
  const start = toMin(formData.get("start"));
  const end = toMin(formData.get("end"));
  const weeks = Math.min(12, Math.max(1, Number(formData.get("weeks") ?? 1) || 1));
  if (!coach || !date || !(end > start)) redirect(back(formData, { hata: "saat" }));
  const ymd = date.toISOString().slice(0, 10);
  const base = new Date(`${ymd}T00:00:00+03:00`).getTime();
  const data = [];
  for (let w = 0; w < weeks; w++) {
    for (let m = start; m + SLOT_MIN <= end; m += SLOT_MIN) {
      data.push({ coachId: coach.id, startsAt: new Date(base + (w * 7 * 1440 + m) * 60_000), durationMin: SLOT_MIN });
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

/**
 * Boş saate sporcu yazar (onaylı, paketten düşer). "weeks" > 1 ise sonraki haftaların aynı gün ve saatine de yazar;
 * o haftada saat açık değilse açar, doluysa atlar, paket biterse durur.
 */
export async function assignSlot(slotId: string, formData: FormData) {
  const { user, slot } = await slotFor(slotId);
  const memberId = String(formData.get("memberId") ?? "");
  const weeks = Math.min(12, Math.max(1, Number(formData.get("weeks") ?? 1) || 1));
  const member = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId, status: "ACTIVE" } });
  if (!slot || slot.status !== "OPEN" || !member) redirect(back(formData, { hata: "yok" }));
  let written = 0, busy = 0, noPackage = 0;
  for (let w = 0; w < weeks; w++) {
    const startsAt = new Date(slot.startsAt.getTime() + w * 7 * 86_400_000);
    const r = await db.$transaction(async (tx) => {
      const target =
        w === 0
          ? await tx.coachSlot.findUnique({ where: { id: slot.id } })
          : await tx.coachSlot.upsert({
              where: { coachId_startsAt: { coachId: slot.coachId, startsAt } },
              update: {},
              create: { coachId: slot.coachId, startsAt, durationMin: slot.durationMin },
            });
      if (!target || target.status !== "OPEN") return "busy";
      const use = await consumeLesson(tx, member.id, startsAt, "Özel ders (takvim)");
      if (!use) return "nopkg";
      const u = await tx.coachSlot.updateMany({
        where: { id: target.id, status: "OPEN" },
        data: { status: "CONFIRMED", memberId: member.id, bookedAt: new Date(), lessonUseId: use.id },
      });
      if (u.count === 0) throw new Error("dolu");
      return "ok";
    }).catch(() => "busy");
    if (r === "ok") written++;
    else if (r === "busy") busy++;
    else { noPackage = weeks - w; break; }
  }
  if (written === 0) redirect(back(formData, { hata: noPackage ? "paket" : "yok" }));
  redirect(back(formData, { ok: "atandi", n: String(written), dolu: String(busy), eksik: String(noPackage) }));
}

/** Onaylı dersi iptal eder (kulüp tarafı): ders pakete geri döner, saat boşalır. */
export async function cancelLesson(slotId: string, formData: FormData) {
  const { user, slot } = await slotFor(slotId);
  if (slot && slot.status === "CONFIRMED" && !canCancelLesson(user.role, slot.startsAt)) {
    redirect(back(formData, { hata: "gec" }));
  }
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

/**
 * Yönetici özel ders paketi açar (Serkan 2026-12-11), iki yol:
 *  - mode=odendi: "Ödeme alındı, paketi aç" → paket tutarında borç + aynı tutarda tahsilat (Havale/Nakit) yazılır, borç ödenmiş olur.
 *  - mode=borc:   "Ödeme almadan paketi aç" → paket tutarı sporcunun carisine açık borç olarak yazılır.
 * Her iki durumda borç Fatura Kes'e de düşer. invoiceId verilirse (ödenmiş eski özel ders borcu) yalnız paket açılır.
 */
export async function openLessonPackage(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const memberId = String(formData.get("memberId") ?? "");
  const size = Math.round(Number(formData.get("size") ?? 0));
  const invoiceId = String(formData.get("invoiceId") ?? "") || null;
  const mode = String(formData.get("mode") ?? "");
  const member = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId } });
  if (!member || !(size > 0 && size <= 100)) redirect(back(formData, { hata: "paketac" }));
  const name = `${size} Derslik Özel Ders Paketi`;
  if (invoiceId) {
    // Ödemesi alınmış özel ders borcuna bağlı: borç bu sporcunun olmalı ve daha önce paket açılmamış olmalı
    const invoice = await db.invoice.findFirst({ where: { id: invoiceId, memberId: member.id, type: "ÖZEL DERS", status: "PAID" } });
    if (!invoice || (await db.lessonPackage.count({ where: { invoiceId } })) > 0) redirect(back(formData, { hata: "paketac" }));
    await db.lessonPackage.create({ data: { clubId: user.clubId, memberId: member.id, name, total: size, invoiceId: invoice.id } });
    revalidatePath(`/panel/uyeler/${member.id}`);
    redirect(back(formData, { ok: "paket" }));
  }
  if (mode !== "odendi" && mode !== "borc") redirect(back(formData, { hata: "paketac" }));
  const kurus = parseAmount(String(formData.get(`amount${size}`) ?? formData.get("amount") ?? ""));
  if (!kurus) redirect(back(formData, { hata: "pakettutar" }));
  const method = formData.get("method") === "CASH" ? "CASH" : "TRANSFER";
  const now = new Date();
  const today = new Date(`${new Date(now.getTime() + 3 * 3600_000).toISOString().slice(0, 10)}T00:00:00Z`);
  await db.$transaction(async (tx) => {
    const payment = mode === "odendi"
      ? await tx.payment.create({ data: { clubId: user.clubId, memberId: member.id, amount: fromKurus(kurus), method, status: "SUCCEEDED", provider: "manual", paidById: user.id, note: `Özel ders paketi (${size} ders)`, completedAt: now } })
      : null;
    const inv = await tx.invoice.create({
      data: {
        clubId: user.clubId, memberId: member.id, type: "ÖZEL DERS", description: `Özel Ders · ${size === 20 ? "20'li" : size === 10 ? "10'lu" : `${size}'lu`} Paket`,
        amount: fromKurus(kurus), dueDate: today, lucaStatus: "CUT",
        ...(payment ? { status: "PAID" as const, paidAt: now, paymentId: payment.id } : {}),
      },
    });
    await tx.lessonPackage.create({ data: { clubId: user.clubId, memberId: member.id, name, total: size, invoiceId: inv.id } });
  });
  revalidatePath(`/panel/uyeler/${member.id}`);
  revalidatePath("/panel/tahsilat");
  redirect(back(formData, { ok: mode === "odendi" ? "paketodendi" : "paketborc" }));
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
      db.user.update({ where: { id: coach.user.id }, data: { passwordHash, mustChangePassword: true } }),
      db.session.deleteMany({ where: { userId: coach.user.id } }),
    ]);
    return { password, email: coach.user.email };
  }
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Geçerli bir e-posta yazın" };
  const taken = await db.user.findUnique({ where: { email } });
  if (taken) return { error: "Bu e-posta başka bir hesapta kullanılıyor" };
  await db.$transaction(async (tx) => {
    const u = await tx.user.create({ data: { clubId: user.clubId, email, name: coach.name, phone: coach.phone, role: "TRAINER", passwordHash, mustChangePassword: true } });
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

export async function setCoachColor(coachId: string, color: string) {
  const user = await requireUser(STAFF_ROLES);
  if (!COACH_COLORS.some((c) => c.key === color)) return;
  await db.coach.updateMany({ where: { id: coachId, clubId: user.clubId }, data: { color } });
  revalidatePath(`/panel/hocalar/${coachId}`);
  revalidatePath("/panel/hocalar");
}

export type PhotoState = { error?: string; ok?: string };

/** Hoca profil fotoğrafı (tarayıcıda küçültülüp gelir). */
export async function uploadCoachPhoto(coachId: string, _prev: PhotoState, formData: FormData): Promise<PhotoState> {
  const user = await requireUser(STAFF_ROLES);
  const coach = await db.coach.findFirst({ where: { id: coachId, clubId: user.clubId } });
  if (!coach) return { error: "Hoca bulunamadı." };
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "Fotoğraf seçin." };
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return { error: "JPG, PNG veya WEBP yükleyin." };
  if (file.size > 3 * 1024 * 1024) return { error: "Fotoğraf en fazla 3 MB olabilir." };
  const data = new Uint8Array(await file.arrayBuffer());
  await db.$transaction([
    db.coachPhoto.upsert({ where: { coachId: coach.id }, update: { data, mimeType: file.type }, create: { coachId: coach.id, data, mimeType: file.type } }),
    db.coach.update({ where: { id: coach.id }, data: { photoVersion: coach.photoVersion + 1 } }),
  ]);
  revalidatePath(`/panel/hocalar/${coach.id}`);
  revalidatePath("/panel/hocalar");
  return { ok: "Fotoğraf yüklendi; veliler, yöneticiler ve hoca görüyor." };
}

export async function removeCoachPhoto(coachId: string) {
  const user = await requireUser(STAFF_ROLES);
  const coach = await db.coach.findFirst({ where: { id: coachId, clubId: user.clubId } });
  if (!coach) return;
  await db.$transaction([
    db.coachPhoto.deleteMany({ where: { coachId: coach.id } }),
    db.coach.update({ where: { id: coach.id }, data: { photoVersion: 0 } }),
  ]);
  revalidatePath(`/panel/hocalar/${coach.id}`);
}

/** "Ders Hakkında": hoca (ya da yönetici) dersin notunu yazar; veli hesabında o dersin altında görünür. */
export async function saveLessonNote(slotId: string, formData: FormData) {
  const { slot } = await slotFor(slotId);
  if (!slot || !slot.memberId || slot.status !== "CONFIRMED" || slot.startsAt > new Date()) redirect(back(formData, { hata: "not", ...(slot ? { slot: slot.id } : {}) }));
  const note = String(formData.get("lessonNote") ?? "").trim().slice(0, 2000);
  await db.coachSlot.update({
    where: { id: slot.id },
    data: {
      lessonNote: note || null,
      lessonNoteAt: note ? new Date() : null,
      completedAt: slot.completedAt ?? new Date(),
      // Not değiştiyse veliye yeniden "yeni not" olarak gösterilir
      ...(note !== (slot.lessonNote ?? "") ? { noteReadAt: null } : {}),
    },
  });
  revalidatePath("/veli/dersler");
  redirect(back(formData, { ok: "not" }));
}

/** Ders saati başladıktan sonra hoca "Ders Tamamlandı" der; ardından "Ders Hakkında" notu açılır. */
export async function completeLesson(slotId: string, formData: FormData) {
  const { slot } = await slotFor(slotId);
  if (!slot || !slot.memberId || slot.status !== "CONFIRMED" || slot.startsAt > new Date()) redirect(back(formData, { hata: "tamam" }));
  if (!slot.completedAt) await db.coachSlot.update({ where: { id: slot.id }, data: { completedAt: new Date() } });
  revalidatePath("/veli/dersler");
  redirect(back(formData, { ok: "tamam", slot: slot.id }));
}

/**
 * Yönetici, takvime girilmeden yapılmış geçmiş bir dersi sonradan ekler (Serkan 2026-12-10):
 * ders onaylı + "yapıldı" olur, paketten 1 ders düşer; not yazılmadığı için hocanın listesine düşer.
 */
export async function addPastLesson(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const coach = await db.coach.findFirst({ where: { id: String(formData.get("coachId") ?? ""), clubId: user.clubId } });
  const member = await db.member.findFirst({ where: { id: String(formData.get("memberId") ?? ""), clubId: user.clubId, status: "ACTIVE" } });
  const date = parseDateInput(formData.get("date"));
  const time = String(formData.get("time") ?? "");
  if (!coach || !member || !date || !/^\d{2}:\d{2}$/.test(time)) redirect(back(formData, { hata: "gecmis" }));
  const ymd = date.toISOString().slice(0, 10);
  const startsAt = new Date(`${ymd}T${time}:00+03:00`);
  if (startsAt.getTime() > Date.now()) redirect(back(formData, { hata: "gecmis" }));
  const r = await db.$transaction(async (tx) => {
    const existing = await tx.coachSlot.findUnique({ where: { coachId_startsAt: { coachId: coach.id, startsAt } } });
    if (existing && existing.status !== "OPEN") return "busy";
    const use = await consumeLesson(tx, member.id, startsAt, "Sonradan eklenen ders (yönetici)");
    if (!use) return "nopkg";
    const data = { status: "CONFIRMED", memberId: member.id, bookedAt: new Date(), lessonUseId: use.id, completedAt: new Date() };
    const slot = existing
      ? await tx.coachSlot.update({ where: { id: existing.id }, data })
      : await tx.coachSlot.create({ data: { coachId: coach.id, startsAt, durationMin: SLOT_MIN, ...data } });
    return slot.id;
  });
  if (r === "busy") redirect(back(formData, { hata: "gecmis" }));
  if (r === "nopkg") redirect(back(formData, { hata: "paket" }));
  revalidatePath("/panel/ozel-ders");
  revalidatePath("/veli/dersler");
  redirect(back(formData, { ok: "gecmis", hafta: ymd, slot: r, hoca: coach.id }));
}
