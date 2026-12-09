import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { formatTRY, fromKurus, overdueCutoff, periodLabel, periodOf, startOfDayUTC, sumKurus } from "@/lib/billing";
import { previewMonthlyDues } from "@/lib/dues";
import { cityColor } from "@/lib/branch-color";
import { MonthDuesButton } from "./month-button";
import { BulkChargeForm } from "./bulk-form";
import { fmtDate, InvoiceStatusBadge, money } from "@/components/format";
import { markInvoicesPaid } from "../actions";
import { GenerateDuesForm } from "./generate-form";
import type { Prisma } from "@/generated/prisma/client";

/** Balestra'da tahsilat 1 Ocak 2027'de başlar; daha eski ay için aidat tuşu gösterilmez. */
const START_PERIOD = "2027-01";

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

  const thisPeriod = periodOf(today);
  const nextPeriod = periodOf(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)));
  const [pThis, pNext, branches, groups, active] = await Promise.all([
    previewMonthlyDues(user.clubId, thisPeriod),
    previewMonthlyDues(user.clubId, nextPeriod),
    db.branch.findMany({ where: { clubId: user.clubId }, orderBy: { name: "asc" } }),
    db.trainingGroup.findMany({ where: { clubId: user.clubId }, include: { branch: true }, orderBy: [{ branch: { name: "asc" } }, { name: "asc" }] }),
    db.member.findMany({ where: { clubId: user.clubId, status: "ACTIVE" }, include: { branch: true, group: true }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] }),
  ]);
  const noFee = active.filter((m) => m.monthlyFee == null);
  const done = typeof sp.yansitildi === "string" ? sp.yansitildi : "";
  const doneCount = typeof sp.adet === "string" ? sp.adet : "0";
  const dueDefault = new Date(today.getTime() + 14 * 86_400_000).toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Aidat ve Ödemeler</h1>

      <section id="aidat-olustur" className="scroll-mt-24 space-y-3">
        <h2 className="text-lg font-semibold">Aylık Aidat</h2>
        {done && <p className="rounded-xl bg-emerald-50 p-3 font-semibold text-emerald-800">✓ {periodLabel(done)} aidatı {doneCount} sporcuya yazıldı.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {thisPeriod >= START_PERIOD && <MonthDuesButton period={thisPeriod} title={periodLabel(thisPeriod)} count={pThis.count} total={formatTRY(fromKurus(pThis.total))} billedCount={pThis.billedCount} noContractFee={pThis.noContractFee} />}
          <MonthDuesButton period={nextPeriod} title={periodLabel(nextPeriod)} count={pNext.count} total={formatTRY(fromKurus(pNext.total))} billedCount={pNext.billedCount} noContractFee={pNext.noContractFee} />
        </div>
        <p className="text-sm text-slate-500">Her sporcuya sözleşmesinde anlaşılan aylık ücret yazılır (kardeş ve aile indirimleri dahil). Aynı ay iki kez yazılmaz. Aidat ayrıca her ayın 1&apos;inde otomatik de yazılır.</p>
        {noFee.length > 0 && (
          <details className="card">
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
        <details className="text-sm text-slate-500">
          <summary className="cursor-pointer">Başka bir ay için aidat yaz</summary>
          <div className="mt-2"><GenerateDuesForm defaultPeriod={thisPeriod} /></div>
        </details>
      </section>

      <section className="card space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Toplu Borç Yaz</h2>
          <p className="text-sm text-slate-500">Tutarı ve açıklamayı yazın, herkese, bir şubeye, bir gruba ya da tek bir sporcuya borç olarak gitsin. Bireysel borçlar sporcunun sayfasından da eklenebilir.</p>
        </div>
        <BulkChargeForm
          branches={branches.map((b) => ({ id: b.id, name: b.name }))}
          groups={groups.map((g) => ({ id: g.id, name: g.name, branch: g.branch.name }))}
          members={active.map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}`, branch: m.branch.name }))}
          defaultDue={dueDefault}
        />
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
