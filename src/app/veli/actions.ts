"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { PaymentError, startParentCheckout } from "@/lib/payments/service";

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
