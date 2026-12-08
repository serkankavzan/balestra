import { NextResponse, type NextRequest } from "next/server";
import { confirmPayment, PaymentError } from "@/lib/payments/service";
import { appUrl } from "@/lib/payments";

/**
 * Ödeme sağlayıcısından dönüş. iyzico POST ile `token` gönderir; test modu GET ile gelir.
 * Sonuç her zaman sağlayıcıdan sunucu tarafında yeniden sorgulanır.
 */
async function handle(req: NextRequest, token?: string) {
  const paymentId = req.nextUrl.searchParams.get("payment");
  if (!paymentId) return NextResponse.redirect(`${appUrl()}/veli`, 303);
  try {
    await confirmPayment(paymentId, token);
  } catch (err) {
    if (!(err instanceof PaymentError)) console.error("Ödeme doğrulama hatası", err);
  }
  return NextResponse.redirect(`${appUrl()}/veli/odeme/sonuc?payment=${encodeURIComponent(paymentId)}`, 303);
}

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const token = form?.get("token");
  return handle(req, typeof token === "string" ? token : undefined);
}

export async function GET(req: NextRequest) {
  return handle(req);
}
