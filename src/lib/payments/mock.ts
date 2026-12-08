import type { PaymentProvider } from "./types";

/**
 * Geliştirme ve deneme için sahte sağlayıcı: gerçek kart çekmez.
 * Veli, /veli/odeme/test/<id> sayfasında ödemeyi onaylar veya reddeder.
 * Sonuç, ödeme kaydının providerRef alanına "mock:approved" / "mock:declined" olarak yazılır.
 */
export function createMockProvider(appUrl: string, lookup: (paymentId: string) => Promise<{ amount: string; providerRef: string | null } | null>): PaymentProvider {
  return {
    name: "mock",
    async createCheckout(input) {
      return {
        redirectUrl: `${appUrl}/veli/odeme/test/${input.paymentId}`,
        token: `mock_${input.paymentId}`,
      };
    },
    async retrieve(_token, paymentId) {
      const p = await lookup(paymentId);
      if (!p) return { status: "FAILED", reason: "Ödeme bulunamadı" };
      if (p.providerRef === "mock:approved") {
        return { status: "SUCCEEDED", providerRef: `mock-${paymentId}`, paidAmount: p.amount };
      }
      return { status: "FAILED", reason: "Test ödemesi reddedildi" };
    },
  };
}
