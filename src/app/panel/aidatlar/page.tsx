import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { fromKurus, overdueCutoff, periodLabel, periodOf, startOfDayUTC, toKurus } from "@/lib/billing";
import { cityColor } from "@/lib/branch-color";
import { BulkChargeForm } from "./bulk-form";
import { fmtDate, InvoiceAmount, InvoiceStatusBadge, money } from "@/components/format";
import { markInvoicesPaid } from "../actions";
import type { Prisma } from "@/generated/prisma/client";

/** Aidat listesi Aralık 2026dan başlar (Serkan 2026-12-10: Aralık 2026 aidatı da toplu yazılabilsin). */
const START_PERIOD = "2026-12";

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
  const total = fromKurus(invoices.reduce((t, i) => t + toKurus(i.amount) - (i.status === "OPEN" ? toKurus(i.paidPart) : 0), 0));

  const thisPeriod = periodOf(today);
  // Kayan liste: geçen ay + bu ay + önümüzdeki 12 ay (Aralık 2026 öncesi gösterilmez); varsayılan bu ay
  const [ty, tm] = thisPeriod.split("-").map(Number);
  const months = Array.from({ length: 14 }, (_, i) => periodOf(new Date(Date.UTC(ty, tm - 2 + i, 1))))
    .filter((p) => p >= START_PERIOD)
    .map((p) => ({ value: p, label: periodLabel(p) }));
  const defaultMonth = months.find((m) => m.value === thisPeriod)?.value ?? months[0]?.value ?? START_PERIOD;
  const [branches, groups, active] = await Promise.all([
    db.branch.findMany({ where: { clubId: user.clubId }, orderBy: { name: "asc" } }),
    db.trainingGroup.findMany({ where: { clubId: user.clubId }, include: { branch: true }, orderBy: [{ branch: { name: "asc" } }, { name: "asc" }] }),
    db.member.findMany({ where: { clubId: user.clubId, status: "ACTIVE" }, include: { branch: true, group: true }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] }),
  ]);
  const noFee = active.filter((m) => m.monthlyFee == null);
  // Seçilen ayın aidatı zaten yazılmış sporcular (Toplu Borç'ta soluk gösterilir): "fatura" = faturası da kesildi
  const chargedRows = await db.invoice.findMany({
    where: { clubId: user.clubId, type: "AİDAT", period: { in: months.map((m) => m.value) }, status: { not: "CANCELLED" } },
    select: { memberId: true, period: true, lucaExportedAt: true },
  });
  const charged: Record<string, Record<string, "borc" | "fatura">> = {};
  for (const r of chargedRows) (charged[r.period!] ??= {})[r.memberId] = r.lucaExportedAt ? "fatura" : "borc";
  const dueDefault = new Date(today.getTime() + 14 * 86_400_000).toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Aidat ve Ödemeler</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/panel/borc-ekle" className="flex h-14 items-center gap-2 rounded-2xl bg-rose-700 px-6 text-lg font-bold text-white shadow-sm">+ Borç Ekle (tek sporcu)</Link>
          <Link href="/panel/tahsilat" className="flex h-14 items-center gap-2 rounded-2xl bg-emerald-600 px-6 text-lg font-bold text-white shadow-sm">+ Tahsilat Gir (ödeme aldım)</Link>
        </div>
      </div>

      <section id="aidat-olustur" className="card scroll-mt-24 space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Toplu Borç Yaz</h2>
          <p className="text-sm text-slate-500">Aidatı ya da harcırahı herkese, bir şubeye, bir gruba veya listeden seçtiğiniz sporculara tek seferde yazın. Kıyafet, ekipman ve tek sporcuya borç sporcunun sayfasından eklenir.</p>
        </div>
        <BulkChargeForm
          branches={branches.map((b) => ({ id: b.id, name: b.name }))}
          groups={groups.map((g) => ({ id: g.id, name: g.name, branch: g.branch.name }))}
          members={active.map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}`, branch: m.branch.name, group: m.group?.name ?? "" }))}
          months={months}
          defaultMonth={defaultMonth}
          defaultDue={dueDefault}
          charged={charged}
        />
        {noFee.length > 0 && (
          <details className="rounded-xl bg-amber-50 p-3">
            <summary className="cursor-pointer font-semibold text-amber-800">{noFee.length} sporcunun sözleşme ücreti girilmemiş (grup ücreti kullanılıyor)</summary>
            <ul className="mt-3 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {noFee.map((m) => (
                <li key={m.id}>
                  <Link href={`/panel/uyeler/${m.id}#sozlesme`} className="text-brand-600 hover:underline">{m.firstName} {m.lastName}</Link>
                  <span className={`ml-1 text-xs ${cityColor(m.branch.name).text}`}>{m.group?.name ?? m.branch.name}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        <p className="text-xs text-slate-500">Aidat ayrıca her ayın 1&apos;inde otomatik olarak da yazılır; önceden elle yazdıysanız tekrar yazılmaz.</p>
      </section>

      <h2 className="text-lg font-semibold">Borçlar</h2>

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
                <td className="font-medium"><InvoiceAmount invoice={i} /></td>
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
