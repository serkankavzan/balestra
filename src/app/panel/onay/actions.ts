"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { approvePayment, rejectPayment } from "@/lib/payments/service";
import { queuePaymentReceipt } from "@/lib/whatsapp";

const done = () => { revalidatePath("/panel/onay"); revalidatePath("/panel"); revalidatePath("/panel/tahsilat"); };

export async function approvePaymentAction(paymentId: string) {
  const user = await requireUser(STAFF_ROLES);
  // WhatsApp "ödemeniz alındı" mesajı yalnız kuyruğa eklenir; yönetici WhatsApp ekranından onaylayınca gider
  if (await approvePayment(user.clubId, paymentId)) await queuePaymentReceipt(user.clubId, paymentId);
  done();
}

export async function rejectPaymentAction(paymentId: string, formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  await rejectPayment(user.clubId, paymentId, String(formData.get("reason") ?? "").trim().slice(0, 200));
  done();
}

/** Ödemesi yapılmamış veli siparişini onaylar: cariye borç olarak girer, faturası Kesilecek'e düşer. */
export async function approveOrder(invoiceId: string) {
  const user = await requireUser(STAFF_ROLES);
  await db.invoice.updateMany({ where: { id: invoiceId, clubId: user.clubId, status: "PENDING", OR: [{ paymentId: null }, { payment: { status: { notIn: ["REVIEW", "PENDING"] } } }] }, data: { status: "OPEN", paymentId: null, lucaStatus: "CUT" } });
  done();
}

export async function rejectOrder(invoiceId: string) {
  const user = await requireUser(STAFF_ROLES);
  await db.invoice.updateMany({ where: { id: invoiceId, clubId: user.clubId, status: "PENDING" }, data: { status: "CANCELLED", paymentId: null } });
  done();
}
