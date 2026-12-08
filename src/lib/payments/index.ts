import "server-only";
import { db } from "@/lib/db";
import { createIyzicoProvider } from "./iyzico";
import { createMockProvider } from "./mock";
import type { PaymentProvider } from "./types";

export function appUrl() {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (process.env.APP_URL ?? (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/$/, "");
}

export function paymentProviderName() {
  return process.env.PAYMENT_PROVIDER === "iyzico" ? "iyzico" : "mock";
}

export function getPaymentProvider(): PaymentProvider {
  if (paymentProviderName() === "iyzico") {
    const apiKey = process.env.IYZICO_API_KEY;
    const secretKey = process.env.IYZICO_SECRET_KEY;
    if (!apiKey || !secretKey) throw new Error("IYZICO_API_KEY ve IYZICO_SECRET_KEY tanımlı değil");
    return createIyzicoProvider({
      apiKey,
      secretKey,
      baseUrl: process.env.IYZICO_BASE_URL ?? "https://sandbox-api.iyzipay.com",
    });
  }
  return createMockProvider(appUrl(), async (id) => {
    const p = await db.payment.findUnique({ where: { id } });
    return p ? { amount: p.amount.toString(), providerRef: p.providerRef } : null;
  });
}
