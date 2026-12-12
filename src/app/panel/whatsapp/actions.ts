"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { normalizePhone, prepareReminders, queueAnnouncement, queueReminderFor, sendQueued, sendReply, submitTemplates, subscribeApp } from "@/lib/whatsapp";

/** Satırdaki tek buton ("one") yalnız o mesajı, üstteki buton seçilenleri ("id") kapsar. */
const pick = (f: FormData) => (f.get("one") ? [String(f.get("one"))] : f.getAll("id").map(String).filter(Boolean));

const back = (msg: string) => {
  revalidatePath("/panel/whatsapp");
  redirect(`/panel/whatsapp?t=liste&m=${encodeURIComponent(msg)}`);
};

export async function prepareAction() {
  const user = await requireUser(["ADMIN"]);
  const n = await prepareReminders(user.clubId);
  back(n ? `${n} veli için hatırlatma listeye eklendi. Kontrol edip onaylayın.` : "Listeye eklenecek yeni gecikmiş borçlu veli yok.");
}

/** Sporcu seçilir, borcu sistemden gelir; sporcunun velilerine hatırlatma eklenir. */
export async function addMemberReminderAction(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const memberId = String(formData.get("memberId") ?? "");
  const m = await db.member.findFirst({ where: { id: memberId, clubId: user.clubId }, select: { firstName: true, lastName: true, guardians: { where: { user: { role: "PARENT" } }, select: { userId: true } } } });
  if (!m) back("Sporcu seçin.");
  if (!m!.guardians.length) back(`${m!.firstName} ${m!.lastName}: kayıtlı veli yok.`);
  for (const g of m!.guardians) await queueReminderFor(user.clubId, g.userId);
  back(`${m!.firstName} ${m!.lastName} velisine hatırlatma listeye eklendi. Tutar sistemden hesaplandı, aşağıda görebilirsiniz.`);
}

/** Serbest metin (yılbaşı kutlaması vb.): hedefin velilerine listeye eklenir, onaylayınca gider. */
export async function announceAction(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const text = String(formData.get("text") ?? "").trim();
  const target = String(formData.get("target") ?? "");
  if (!text) back("Mesaj metnini yazın.");
  const [kind, id] = target.split(":");
  const memberWhere =
    kind === "all" ? {} : kind === "branch" ? { branchId: id } : kind === "group" ? { groupId: id } : kind === "member" ? { id } : null;
  if (!memberWhere) back("Kime gideceğini seçin.");
  const guardians = await db.guardian.findMany({
    where: { user: { role: "PARENT", clubId: user.clubId, whatsappOptOut: false }, member: { clubId: user.clubId, status: "ACTIVE", ...memberWhere } },
    select: { userId: true },
  });
  const n = await queueAnnouncement(user.clubId, [...new Set(guardians.map((g) => g.userId))], text);
  back(n ? `Mesaj ${n} veli için listeye eklendi. Kontrol edip onaylayın.` : "Bu seçimde mesaj gönderilecek veli yok.");
}

/** Yönetici onayı: seçilen (ya da tek) mesajı gönderir. */
export async function sendAction(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const ids = pick(formData);
  if (!ids.length) back("Gönderilecek mesaj seçilmedi.");
  const r = await sendQueued(user.clubId, ids, user.id);
  back(`${r.sent} mesaj gönderildi.${r.failed ? ` ${r.failed} mesaj Meta'dan döndü, listede bekliyor.` : ""}${r.skipped.length ? ` Gönderilmeyip listeden çıkanlar: ${r.skipped.slice(0, 5).join("; ")}${r.skipped.length > 5 ? ` ve ${r.skipped.length - 5} kişi daha` : ""}.` : ""}`);
}

/** Geri çek: mesaj listeden sessizce silinir (geçmişe düşmez, uyarı yok). */
export async function cancelAction(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const ids = pick(formData);
  await db.whatsappMessage.deleteMany({ where: { clubId: user.clubId, id: { in: ids }, status: { in: ["BEKLIYOR", "HATA"] } } });
  revalidatePath("/panel/whatsapp");
  redirect("/panel/whatsapp");
}

export async function optInAction(userId: string) {
  const user = await requireUser(["ADMIN"]);
  await db.user.updateMany({ where: { id: userId, clubId: user.clubId }, data: { whatsappOptOut: false } });
  back("Veliye tekrar mesaj gönderilebilir.");
}

/** Mesaj şablonlarını Meta'ya onaya gönderir (yalnız eksik olanları). */
export async function submitTemplatesAction() {
  await requireUser(["ADMIN"]);
  const r = await submitTemplates();
  back(r.sent.length ? `${r.sent.join(", ")} Meta'ya onaya gönderildi. Onay genelde birkaç dakika–birkaç saat sürer.${r.errors.length ? " Hata: " + r.errors.join("; ") : ""}` : r.errors.length ? `Gönderilemedi: ${r.errors.join("; ")}` : "Tüm şablonlar zaten Meta'da.");
}

/** Sohbetten cevap: yönetici kendisi yazıp "gönder"e bastığı için onay budur. */
export async function replyAction(phone: string, formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const to = normalizePhone(phone);
  const text = String(formData.get("text") ?? "");
  const go = (m?: string) => {
    revalidatePath("/panel/whatsapp");
    redirect(`/panel/whatsapp?c=${to}${m ? `&m=${encodeURIComponent(m)}` : ""}`);
  };
  if (!to) go("Numara geçersiz.");
  const r = await sendReply(user.clubId, to!, text, user.id);
  if (!r.ok) go(`Gönderilemedi: ${r.error}`);
  go(r.ok && r.template ? "Veli son 24 saatte yazmadığı için mesaj duyuru şablonuyla gitti." : undefined);
}

/** Sohbet aç: veli seçilir, numarasıyla sohbet ekranına gidilir. */
export async function openChatAction(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const p = await db.user.findFirst({ where: { id: String(formData.get("userId") ?? ""), clubId: user.clubId }, select: { phone: true } });
  const to = normalizePhone(p?.phone);
  redirect(to ? `/panel/whatsapp?c=${to}` : `/panel/whatsapp?m=${encodeURIComponent("Bu velinin geçerli telefonu yok.")}`);
}

/** Gelen mesajların panele düşmesi için WhatsApp hesabını uygulamaya abone eder. */
export async function subscribeAction() {
  await requireUser(["ADMIN"]);
  const r = await subscribeApp();
  back(r.ok ? "Gelen mesajlar açıldı." : `Açılamadı: ${r.error}`);
}
