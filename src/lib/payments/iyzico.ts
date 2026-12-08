import { createHmac, randomBytes } from "node:crypto";
import type { PaymentProvider } from "./types";

/**
 * iyzico Ortak Ödeme Sayfası (Checkout Form) entegrasyonu.
 * Kimlik doğrulama: IYZWSv2 (HMAC-SHA256), bkz. docs.iyzico.com
 */
export type IyzicoConfig = { apiKey: string; secretKey: string; baseUrl: string };

export function iyzicoAuthHeader(cfg: IyzicoConfig, path: string, body: string, randomKey: string) {
  const signature = createHmac("sha256", cfg.secretKey).update(randomKey + path + body).digest("hex");
  const auth = `apiKey:${cfg.apiKey}&randomKey:${randomKey}&signature:${signature}`;
  return `IYZWSv2 ${Buffer.from(auth, "utf8").toString("base64")}`;
}

async function call<T>(cfg: IyzicoConfig, path: string, payload: unknown): Promise<T> {
  const body = JSON.stringify(payload);
  const randomKey = `${Date.now()}${randomBytes(4).toString("hex")}`;
  const res = await fetch(cfg.baseUrl + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "x-iyzi-rnd": randomKey,
      Authorization: iyzicoAuthHeader(cfg, path, body, randomKey),
    },
    body,
    cache: "no-store",
  });
  return (await res.json()) as T;
}

type InitResponse = {
  status: "success" | "failure";
  errorMessage?: string;
  token?: string;
  paymentPageUrl?: string;
};

type DetailResponse = {
  status: "success" | "failure";
  errorMessage?: string;
  paymentStatus?: string;
  paymentId?: string;
  paidPrice?: number;
  basketId?: string;
  conversationId?: string;
};

export function createIyzicoProvider(cfg: IyzicoConfig): PaymentProvider {
  return {
    name: "iyzico",
    async createCheckout(input) {
      const contactName = `${input.buyer.name} ${input.buyer.surname}`;
      const address = { contactName, city: "Ankara", country: "Turkey", address: "Balestra Spor Kulübü" };
      const res = await call<InitResponse>(cfg, "/payment/iyzipos/checkoutform/initialize/auth/ecom", {
        locale: "tr",
        conversationId: input.paymentId,
        price: input.amount,
        paidPrice: input.amount,
        currency: input.currency,
        basketId: input.paymentId,
        paymentGroup: "SUBSCRIPTION",
        callbackUrl: input.callbackUrl,
        enabledInstallments: [1],
        buyer: {
          id: input.buyer.id,
          name: input.buyer.name,
          surname: input.buyer.surname,
          email: input.buyer.email,
          gsmNumber: input.buyer.phone ?? undefined,
          // iyzico T.C. kimlik no ister; veliden toplamıyoruz, iyzico'nun kabul ettiği varsayılan değer.
          identityNumber: "11111111111",
          registrationAddress: address.address,
          city: address.city,
          country: address.country,
          ip: input.buyer.ip,
        },
        billingAddress: address,
        basketItems: input.items.map((i) => ({
          id: i.id,
          name: i.name,
          price: i.price,
          category1: "Aidat",
          itemType: "VIRTUAL",
        })),
      });
      if (res.status !== "success" || !res.token || !res.paymentPageUrl) {
        throw new Error(res.errorMessage ?? "iyzico ödeme sayfası açılamadı");
      }
      return { redirectUrl: res.paymentPageUrl, token: res.token };
    },
    async retrieve(token, paymentId) {
      const res = await call<DetailResponse>(cfg, "/payment/iyzipos/checkoutform/auth/ecom/detail", {
        locale: "tr",
        conversationId: paymentId,
        token,
      });
      if (res.status === "success" && res.paymentStatus === "SUCCESS" && res.basketId === paymentId) {
        return { status: "SUCCEEDED", providerRef: res.paymentId ?? token, paidAmount: String(res.paidPrice ?? "0") };
      }
      return { status: "FAILED", reason: res.errorMessage ?? `Ödeme tamamlanmadı (${res.paymentStatus ?? "bilinmiyor"})` };
    },
  };
}
