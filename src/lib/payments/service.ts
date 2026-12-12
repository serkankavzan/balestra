import { notify, tl } from "@/lib/notify";
import { applyStock } from "@/lib/stock";
import "server-only";
import { db } from "@/lib/db";
import { fromKurus, toKurus } from "@/lib/billing";
import { appUrl, getPaymentProvider } from "./index";

export class PaymentError extends Error {}

/**
 * Velinin seçtiği borçlar için ödeme başlatır. Tutar her zaman sunucuda hesaplanır.
 */
export async function startParentCheckout(opts: {
  parentId: string;
  invoiceIds: string[];
  ip: string;
}) {
  const parent = await db.user.findUniqueOrThrow({ where: { id: opts.parentId } });
  if (opts.invoiceIds.length === 0) throw new PaymentError("Ödenecek borç seçilmedi");

  const invoices = await db.invoice.findMany({
    where: {
      id: { in: opts.invoiceIds },
      clubId: parent.clubId,
      status: { in: ["OPEN", "PENDING"] },
      // Onay bekleyen bir kart ödemesine bağlı borç tekrar ödenemez
      NOT: { payment: { status: "REVIEW" } },
      member: { status: "ACTIVE", guardians: { some: { userId: parent.id } } },
    },
    include: { member: true },
  });
  if (invoices.length !== new Set(opts.invoiceIds).size) {
    throw new PaymentError("Seçilen borçlardan bazıları ödenemez (ödenmiş veya size ait değil)");
  }
  const total = fromKurus(invoices.reduce((t, i) => t + toKurus(i.amount) - toKurus(i.paidPart), 0));
  const provider = getPaymentProvider();
  const payment = await db.payment.create({
    data: {
      clubId: parent.clubId,
      amount: total,
      method: "CARD",
      provider: provider.name,
      paidById: parent.id,
      invoices: { connect: invoices.map((i) => ({ id: i.id })) },
    },
  });

  const [name, ...rest] = parent.name.trim().split(/\s+/);
  try {
    const session = await provider.createCheckout({
      paymentId: payment.id,
      amount: total,
      currency: "TRY",
      callbackUrl: `${appUrl()}/api/odeme/donus?payment=${payment.id}`,
      buyer: {
        id: parent.id,
        name: name ?? parent.name,
        surname: rest.join(" ") || name || parent.name,
        email: parent.email,
        phone: parent.phone,
        ip: opts.ip,
      },
      items: invoices.map((i) => ({
        id: i.id,
        name: `${i.member.firstName} ${i.member.lastName} · ${i.description ?? i.type}`,
        price: fromKurus(toKurus(i.amount) - toKurus(i.paidPart)),
      })),
    });
    await db.payment.update({ where: { id: payment.id }, data: { providerToken: session.token } });
    return session.redirectUrl;
  } catch (err) {
    await failPayment(payment.id, err instanceof Error ? err.message : "Ödeme başlatılamadı");
    throw new PaymentError(err instanceof Error ? err.message : "Ödeme başlatılamadı");
  }
}

async function failPayment(paymentId: string, reason: string) {
  await db.$transaction([
    db.payment.update({ where: { id: paymentId }, data: { status: "FAILED", failureReason: reason, completedAt: new Date() } }),
    db.invoice.updateMany({ where: { paymentId, status: { in: ["OPEN", "PENDING"] } }, data: { paymentId: null } }),
  ]);
}

/**
 * Sağlayıcıdan sonucu doğrular ve borçları kapatır. Birden fazla çağrılsa da güvenlidir.
 */
export async function confirmPayment(paymentId: string, token?: string) {
  const payment = await db.payment.findUnique({ where: { id: paymentId } });
  if (!payment) throw new PaymentError("Ödeme bulunamadı");
  if (payment.status !== "PENDING") return payment.status;
  if (token && payment.providerToken && token !== payment.providerToken) {
    throw new PaymentError("Ödeme bilgisi eşleşmiyor");
  }

  const result = await getPaymentProvider().retrieve(payment.providerToken ?? token ?? "", payment.id);
  if (result.status === "FAILED") {
    await failPayment(payment.id, result.reason);
    return "FAILED" as const;
  }
  if (toKurus(result.paidAmount) < toKurus(payment.amount)) {
    await failPayment(payment.id, `Eksik tutar: ${result.paidAmount}`);
    return "FAILED" as const;
  }

  // Kart bankadan geçti ama cariye ancak yönetici onayından sonra işlenir (Serkan 2026-12-12)
  const updated = await db.payment.updateMany({
    where: { id: payment.id, status: "PENDING" },
    data: { status: "REVIEW", providerRef: result.providerRef, completedAt: new Date() },
  });
  if (updated.count > 0) {
    const p = await db.payment.findUnique({ where: { id: payment.id }, include: { paidBy: true, invoices: { include: { member: true } } } });
    if (p) {
      await notify({
        clubId: p.clubId,
        kind: "ODEME",
        title: `💳 Onay bekleyen kart ödemesi: ${tl(p.amount)}`,
        body: `${p.paidBy?.name ?? "Veli"} · ` + p.invoices.map((i) => `${i.member.firstName} ${i.member.lastName}: ${i.description ?? i.type} (${tl(i.amount)})`).join(", "),
        link: "/panel/onay",
      });
    }
  }
  return "REVIEW" as const;
}

/** Yönetici onayı: kart ödemesi cariye işlenir, borçlar kapanır, stok düşer, faturası Kesilecek'e düşer. */
export async function approvePayment(clubId: string, paymentId: string) {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const u = await tx.payment.updateMany({ where: { id: paymentId, clubId, status: "REVIEW" }, data: { status: "SUCCEEDED" } });
    if (u.count === 0) return false;
    await tx.invoice.updateMany({ where: { paymentId, status: { in: ["OPEN", "PENDING"] }, lucaStatus: null }, data: { lucaStatus: "CUT" } });
    await tx.invoice.updateMany({ where: { paymentId, status: { in: ["OPEN", "PENDING"] } }, data: { status: "PAID", paidAt: now } });
    await applyStock(tx, { paymentId });
    return true;
  });
}

/** Yönetici reddi: cariye hiçbir şey işlenmez; sipariş iptal, borç açık kalır. Karttan çekilen tutar POS'tan iade edilmeli. */
export async function rejectPayment(clubId: string, paymentId: string, reason: string) {
  return db.$transaction(async (tx) => {
    const u = await tx.payment.updateMany({ where: { id: paymentId, clubId, status: "REVIEW" }, data: { status: "REJECTED", failureReason: reason || "Yönetici onaylamadı" } });
    if (u.count === 0) return false;
    await tx.invoice.updateMany({ where: { paymentId, status: "PENDING" }, data: { status: "CANCELLED", paymentId: null } });
    await tx.invoice.updateMany({ where: { paymentId, status: "OPEN" }, data: { paymentId: null } });
    return true;
  });
}

/** Ofiste nakit / havale ile alınan ödemeyi kaydeder. */
export async function recordManualPayment(opts: {
  clubId: string;
  invoiceIds: string[];
  method: "CASH" | "TRANSFER";
  recordedById: string;
}) {
  const invoices = await db.invoice.findMany({
    where: { id: { in: opts.invoiceIds }, clubId: opts.clubId, status: "OPEN" },
  });
  if (invoices.length === 0) throw new PaymentError("Açık borç bulunamadı");
  const now = new Date();
  await db.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        clubId: opts.clubId,
        amount: fromKurus(invoices.reduce((t, i) => t + toKurus(i.amount) - toKurus(i.paidPart), 0)),
        method: opts.method,
        status: "SUCCEEDED",
        provider: "manual",
        paidById: opts.recordedById,
        completedAt: now,
      },
    });
    await tx.invoice.updateMany({
      where: { id: { in: invoices.map((i) => i.id) }, status: "OPEN" },
      data: { status: "PAID", paidAt: now, paymentId: payment.id },
    });
    await applyStock(tx, { paymentId: payment.id });
  });
}
