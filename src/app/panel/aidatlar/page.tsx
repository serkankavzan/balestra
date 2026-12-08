import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { fromKurus, overdueCutoff, periodOf, startOfDayUTC, sumKurus } from "@/lib/billing";
import { fmtDate, InvoiceStatusBadge, money } from "@/components/format";
import { markInvoicesPaid } from "../actions";
import { GenerateDuesForm } from "./generate-form";
import type { Prisma } from "@/generated/prisma/client";

export const metadata: Metadata = { title: "Aidat ve Ödemeler" };

const tabs = [
  { key: "acik", label: "Açık" },
  { key: "gecikmis", label: "Gecikmiş" },
  { key: "odendi", label: "Ödendi" },
  { key: "tumu", label: "Tümü" },
] as const;

export default async function DuesPage({ searchParams }: PageProps<"/panel/aidatlar">) {
  const user = await requireUser(STAFF_ROLES);
  const sp = await searchParams;
  const tab = tabs.find((t) => t.key === sp.durum)?.key ?? "acik";
  const today = startOfDayUTC(new Date());

  const where: Prisma.InvoiceWhereInput = { clubId: user.clubId };
  if (tab === "acik") where.status = "OPEN";
  if (tab === "gecikmis") Object.assign(where, { status: "OPEN", dueDate: { lt: overdueCutoff(today) } });
  if (tab === "odendi") where.status = "PAID";

  const invoices = await db.invoice.findMany({
    where,
    include: { member: { include: { branch: true } }, payment: true },
    orderBy: tab === "odendi" ? { paidAt: "desc" } : { dueDate: "asc" },
    take: 300,
  });
  const total = fromKurus(sumKurus(invoices.map((i) => i.amount)));

  return (
    <div className="space-y-6">
      <div id="aidat-olustur" className="flex scroll-mt-24 flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-bold">Aidat ve Ödemeler</h1>
        <GenerateDuesForm defaultPeriod={periodOf(today)} />
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        {tabs.map((t) => (
          <Link key={t.key} href={`/panel/aidatlar?durum=${t.key}`}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === t.key ? "border-brand-600 font-semibold text-brand-600" : "border-transparent text-slate-500"}`}>
            {t.label}
          </Link>
        ))}
        <span className="ml-auto self-center text-sm text-slate-500">{invoices.length} kayıt · {money(total)}</span>
      </div>

      <form action={markInvoicesPaid} className="card overflow-x-auto p-0">
        <input type="hidden" name="back" value="/panel/aidatlar" />
        <table className="table">
          <thead><tr><th></th><th>Üye</th><th>Şube</th><th>Tür</th><th>Açıklama</th><th>Tutar</th><th>Son gün</th><th>Durum</th><th>Ödeme</th></tr></thead>
          <tbody>
            {invoices.map((i) => (
              <tr key={i.id}>
                <td>{i.status === "OPEN" && <input type="checkbox" name="invoiceId" value={i.id} aria-label="Seç" />}</td>
                <td><Link href={`/panel/uyeler/${i.memberId}`} className="text-brand-600">{i.member.firstName} {i.member.lastName}</Link></td>
                <td>{i.member.branch.name}</td>
                <td>{i.type}</td>
                <td className="max-w-56 truncate">{i.description ?? "-"}</td>
                <td className="font-medium">{money(i.amount)}</td>
                <td>{fmtDate(i.dueDate)}</td>
                <td><InvoiceStatusBadge invoice={i} /></td>
                <td className="text-xs text-slate-500">
                  {i.status === "PAID" && i.payment ? `${fmtDate(i.paidAt)} · ${i.payment.method === "CARD" ? "Online kart" : i.payment.method === "CASH" ? "Nakit" : "Havale"}` : ""}
                </td>
              </tr>
            ))}
            {invoices.length === 0 && <tr><td colSpan={9} className="py-6 text-center text-slate-500">Kayıt yok.</td></tr>}
          </tbody>
        </table>
        {(tab === "acik" || tab === "gecikmis") && invoices.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 p-3">
            <span className="text-sm text-slate-600">Seçilenleri ödendi işaretle:</span>
            <button name="method" value="CASH" className="btn-secondary">Nakit</button>
            <button name="method" value="TRANSFER" className="btn-secondary">Havale/EFT</button>
          </div>
        )}
      </form>
    </div>
  );
}
