export type CheckoutInput = {
  paymentId: string;
  amount: string; // "1500.00"
  currency: string;
  callbackUrl: string;
  buyer: {
    id: string;
    name: string;
    surname: string;
    email: string;
    phone: string | null;
    ip: string;
  };
  items: { id: string; name: string; price: string }[];
};

export type CheckoutSession = {
  /** Kullanıcının yönlendirileceği ödeme sayfası */
  redirectUrl: string;
  /** Sağlayıcıdaki oturum kimliği (sonucu sorgulamak için) */
  token: string;
};

export type PaymentResult =
  | { status: "SUCCEEDED"; providerRef: string; paidAmount: string }
  | { status: "FAILED"; reason: string };

export interface PaymentProvider {
  name: string;
  createCheckout(input: CheckoutInput): Promise<CheckoutSession>;
  /** Sonucu sağlayıcıdan doğrular. Tarayıcıdan gelen bilgiye güvenilmez. */
  retrieve(token: string, paymentId: string): Promise<PaymentResult>;
}
