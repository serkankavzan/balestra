import { daysOverdue, formatTRY, isOverdue } from "@/lib/billing";

export const fmtDate = (d: Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("tr-TR", { timeZone: "UTC" }).format(d) : "-";

export const money = formatTRY;

export function InvoiceStatusBadge({ invoice }: { invoice: { status: "OPEN" | "PAID" | "CANCELLED" | "PENDING"; dueDate: Date; paidPart?: { toString(): string } | null } }) {
  const today = new Date();
  if (invoice.status === "PAID") return <span className="badge bg-emerald-100 text-emerald-800">✓ Tamamlandı</span>;
  if (invoice.status === "CANCELLED") return <span className="badge bg-slate-100 text-slate-600">İptal</span>;
  if (invoice.status === "PENDING") return <span className="badge bg-violet-100 text-violet-800">⏳ Yönetici onayı bekliyor</span>;
  if (invoice.paidPart && Number(invoice.paidPart.toString()) > 0)
    return <span className="badge bg-orange-100 text-orange-800">Kısmi ödendi · tamamlanmadı</span>;
  if (isOverdue(invoice, today))
    return <span className="badge bg-red-100 text-red-800">Gecikmiş · {daysOverdue(invoice, today)} gün</span>;
  return <span className="badge bg-amber-100 text-amber-800">Bekliyor</span>;
}

/** Borç tutarı: kısmi ödenmişse kalan büyük, altında ödenen / toplam. */
export function InvoiceAmount({ invoice }: { invoice: { status: string; amount: { toString(): string }; paidPart?: { toString(): string } | null } }) {
  const part = invoice.paidPart ? Number(invoice.paidPart.toString()) : 0;
  const total = Number(invoice.amount.toString());
  if (invoice.status !== "OPEN" || part <= 0) return <>{formatTRY(total)}</>;
  return (
    <span className="leading-tight">
      <span className="block">{formatTRY(total - part)} <span className="text-xs font-normal text-slate-500">kalan</span></span>
      <span className="block text-xs font-normal text-orange-700">{formatTRY(part)} ödendi / {formatTRY(total)}</span>
    </span>
  );
}
