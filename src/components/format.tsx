import { daysOverdue, formatTRY, isOverdue } from "@/lib/billing";

export const fmtDate = (d: Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("tr-TR", { timeZone: "UTC" }).format(d) : "-";

export const money = formatTRY;

export function InvoiceStatusBadge({ invoice }: { invoice: { status: "OPEN" | "PAID" | "CANCELLED"; dueDate: Date } }) {
  const today = new Date();
  if (invoice.status === "PAID") return <span className="badge bg-emerald-100 text-emerald-800">Ödendi</span>;
  if (invoice.status === "CANCELLED") return <span className="badge bg-slate-100 text-slate-600">İptal</span>;
  if (isOverdue(invoice, today))
    return <span className="badge bg-red-100 text-red-800">Gecikmiş · {daysOverdue(invoice, today)} gün</span>;
  return <span className="badge bg-amber-100 text-amber-800">Bekliyor</span>;
}
