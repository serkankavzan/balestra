"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { prepareReminders, queueReminderFor, sendQueued } from "@/lib/whatsapp";

/** Satırdaki tek buton ("one") yalnız o mesajı, üstteki buton seçilenleri ("id") kapsar. */
const pick = (f: FormData) => (f.get("one") ? [String(f.get("one"))] : f.getAll("id").map(String).filter(Boolean));

const back = (msg: string) => {
  revalidatePath("/panel/whatsapp");
  redirect(`/panel/whatsapp?m=${encodeURIComponent(msg)}`);
};

export async function prepareAction() {
  const user = await requireUser(["ADMIN"]);
  const n = await prepareReminders(user.clubId);
  back(n ? `${n} veli için hatırlatma listeye eklendi. Kontrol edip onaylayın.` : "Listeye eklenecek yeni gecikmiş borçlu veli yok.");
}

export async function addParentAction(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const userId = String(formData.get("userId") ?? "");
  const p = await db.user.findFirst({ where: { id: userId, clubId: user.clubId, role: "PARENT" } });
  if (!p) back("Veli seçin.");
  await queueReminderFor(user.clubId, userId);
  back(`${p!.name} listeye eklendi.`);
}

/** Yönetici onayı: seçilen (ya da tek) mesajı gönderir. */
export async function sendAction(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const ids = pick(formData);
  if (!ids.length) back("Gönderilecek mesaj seçilmedi.");
  const r = await sendQueued(user.clubId, ids, user.id);
  back(`${r.sent} mesaj gönderildi${r.failed ? `, ${r.failed} gönderilemedi (aşağıda nedeni yazıyor)` : ""}.`);
}

export async function cancelAction(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const ids = pick(formData);
  const r = await db.whatsappMessage.updateMany({ where: { clubId: user.clubId, id: { in: ids }, status: { in: ["BEKLIYOR", "HATA"] } }, data: { status: "IPTAL", error: "Yönetici gönderme dedi" } });
  back(`${r.count} mesaj listeden çıkarıldı.`);
}

export async function optInAction(userId: string) {
  const user = await requireUser(["ADMIN"]);
  await db.user.updateMany({ where: { id: userId, clubId: user.clubId }, data: { whatsappOptOut: false } });
  back("Veliye tekrar mesaj gönderilebilir.");
}
