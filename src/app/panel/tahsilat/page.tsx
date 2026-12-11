import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { memberBalances } from "@/lib/balance";
import { overdueCutoff, startOfDayUTC, toKurus } from "@/lib/billing";
import { fmtDate, money } from "@/components/format";
import { deleteReceipt } from "../actions";
import { MemberSearch } from "./member-search";
import { ReceiptForm } from "./receipt-form";

export const metadata: Metadata = { title: "Tahsilat" };

function trToday() {
  return new Date(new Date().getTime() + 3 * 3600_000).toISOString().slice(0, 10);
}

const tl = (k: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Math.abs(k) / 100);
const METHOD: Record<string, string> = { TRANSFER: "Havale/EFT", CASH: "Nakit", CARD: "Kart" };

export default async function ReceiptsPage({ searchParams }: PageProps<"/panel/tahsilat">) {
  const user = await requireUser(STAFF_ROLES);
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const memberId = str("sporcu");
  const prefill = { amount: str("tutar"), date: str("tarih"), payer: str("gonderen") };
  const carry = [prefill.amount && `&tutar=${encodeURIComponent(prefill.amount)}`, prefill.date && `&tarih=${prefill.date}`, prefill.payer && `&gonderen=${encodeURIComponent(prefill.payer)}`].filter(Boolean).join("");

  const [members, balances, recent, overdue] = await Promise.all([
    db.member.findMany({ where: { clubId: user.clubId, status: "ACTIVE" }, include: { branch: true, group: true }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] }),
    memberBalances(user.clubId),
    db.payment.findMany({
      where: { clubId: user.clubId, provider: "manual", memberId: { not: null } },
      include: { member: true, invoices: { select: { amount: true, paidPart: true } }, parts: { select: { amount: true } } },
      orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
      take: 40,
    }),
    db.invoice.findMany({
      where: { clubId: user.clubId, status: "OPEN", dueDate: { lt: overdueCutoff(startOfDayUTC(new Date())) }, member: { status: "ACTIVE" } },
      include: { member: true },
      orderBy: { dueDate: "asc" },
    }),
  ]);
  const bal = (id: string) => balances.get(id)?.balance ?? 0;
  const debtors = members.filter((m) => bal(m.id) < 0);
  const creditors = members.filter((m) => bal(m.id) > 0);
  const totalDebt = debtors.reduce((t, m) => t + bal(m.id), 0);
  const totalCredit = creditors.reduce((t, m) => t + bal(m.id), 0);

  const member = memberId ? members.find((m) => m.id === memberId) : undefined;
  let family: typeof members = [];
  let openInvoices: { id: string; label: string; who: string; amount: number; total: number; paid: number; due: string }[] = [];
  if (member) {
    const guardians = await db.guardian.findMany({ where: { memberId: member.id }, select: { userId: true } });
    family = await db.member.findMany({
      where: { clubId: user.clubId, OR: [{ id: member.id }, { guardians: { some: { userId: { in: guardians.map((g) => g.userId) } } } }] },
      include: { branch: true, group: true },
    });
    const inv = await db.invoice.findMany({
      where: { clubId: user.clubId, status: "OPEN", memberId: { in: family.map((f) => f.id) } },
      include: { member: true },
      orderBy: { dueDate: "asc" },
    });
    openInvoices = inv.map((i) => ({
      id: i.id,
      label: i.description ?? i.type,
      who: `${i.member.firstName} ${i.member.lastName}`,
      amount: toKurus(i.amount) - toKurus(i.paidPart),
      total: toKurus(i.amount),
      paid: toKurus(i.paidPart),
      due: fmtDate(i.dueDate),
    }));
  }
  const today = trToday();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Tahsilat</h1>
          <p className="text-slate-500">Bankadan ya da elden gelen ödemeyi sporcuya işleyin, hangi borca düşeceğini seçin.</p>
        </div>
        <a href={member ? `/panel/borc-ekle?sporcu=${member.id}` : "/panel/borc-ekle"} className="flex h-12 items-center rounded-2xl bg-rose-700 px-5 font-bold text-white shadow-sm">+ Borç Ekle</a>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-rose-600 p-5 text-white">
          <span className="text-white/80">Borçlu bakiye</span>
          <b className="block text-3xl">−{tl(totalDebt)}</b>
          <span className="text-sm text-white/80">{debtors.length} sporcu</span>
        </div>
        <div className="rounded-2xl bg-emerald-600 p-5 text-white">
          <span className="text-white/80">Alacaklı bakiye (fazla ödeme)</span>
          <b className="block text-3xl">+{tl(totalCredit)}</b>
          <span className="text-sm text-white/80">{creditors.length} sporcu</span>
        </div>
      </div>

      <section className="card space-y-4">
        {member ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold">{member.firstName} {member.lastName}</h2>
                <p className="text-sm text-slate-500">
                  {member.group?.name ?? member.branch.name}
                  {family.length > 1 && <> · Kardeş: {family.filter((f) => f.id !== member.id).map((f) => f.firstName).join(", ")}</>}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {family.length > 1 && (() => {
                  const fb = family.reduce((t, f) => t + bal(f.id), 0);
                  return (
                    <span className={`rounded-full px-3 py-1 font-bold ${fb < 0 ? "bg-rose-600 text-white" : fb > 0 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"}`}>
                      Aile bakiyesi {fb < 0 ? "−" : fb > 0 ? "+" : ""}{tl(fb)}
                    </span>
                  );
                })()}
                <span className={`rounded-full px-3 py-1 font-semibold ${bal(member.id) < 0 ? "bg-rose-100 text-rose-800" : bal(member.id) > 0 ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
                  Bakiye {bal(member.id) < 0 ? "−" : bal(member.id) > 0 ? "+" : ""}{tl(bal(member.id))}
                </span>
                <Link href={`/panel/tahsilat${carry ? `?${carry.slice(1)}` : ""}`} className="text-sm text-brand-600">Başka sporcu</Link>
              </div>
            </div>
            <ReceiptForm key={member.id} memberId={member.id} invoices={openInvoices} today={today} prefill={prefill} credit={Math.max(0, balances.get(member.id)?.diff ?? 0)} />
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold">Ödemeyi yapan sporcuyu seçin</h2>
            {prefill.payer && <p className="rounded-xl bg-amber-50 p-3 text-amber-900">Gönderen: <b>{prefill.payer}</b> · {prefill.amount} TL</p>}
            <MemberSearch
              members={members.map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}`, branch: m.branch.name, group: m.group?.name ?? "", balance: bal(m.id) }))}
              initial={prefill.payer?.split(/\s+/).pop()}
              query={carry}
            />
          </>
        )}
      </section>

      {/* Bakiye / son tahsilat / gecikenler: kapalı tek satır, basınca kompakt liste (Serkan 2026-12-11) */}
      {(debtors.length > 0 || creditors.length > 0) && (
        <details className="card !py-3">
          <summary className="flex cursor-pointer items-center justify-between gap-2 font-semibold">
            <span>💰 Bakiyesi olan sporcular ({debtors.length + creditors.length})</span><span className="text-xs text-slate-500">▼</span>
          </summary>
          <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {[...debtors, ...creditors].sort((a, b) => bal(a.id) - bal(b.id)).map((m) => (
              <li key={m.id} className="flex justify-between gap-2">
                <Link href={`/panel/tahsilat?sporcu=${m.id}`} className="truncate text-brand-600 hover:underline">{m.firstName} {m.lastName}</Link>
                <b className={bal(m.id) < 0 ? "text-rose-700" : "text-emerald-700"}>{bal(m.id) < 0 ? "−" : "+"}{tl(bal(m.id))}</b>
              </li>
            ))}
          </ul>
        </details>
      )}

      <details className="card !py-3">
        <summary className="flex cursor-pointer items-center justify-between gap-2 font-semibold">
          <span>🧾 Son tahsilatlar ({recent.length}) · <span className="text-emerald-700">{tl(recent.reduce((t, p) => t + toKurus(p.amount), 0))}</span></span><span className="text-xs text-slate-500">▼</span>
        </summary>
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {recent.map((p) => {
            const partSum = p.parts.reduce((t, x) => t + toKurus(x.amount), 0);
            const covered = p.invoices.reduce((t, i) => t + toKurus(i.amount) - toKurus(i.paidPart), 0) + partSum;
            const diff = toKurus(p.amount) - covered;
            return (
              <li key={p.id} className="grid grid-cols-[5.5rem_minmax(0,1fr)_6rem_auto] items-center gap-x-3 py-1.5 md:grid-cols-[5.5rem_minmax(0,14rem)_minmax(0,1fr)_5rem_7rem_6rem_3rem]">
                <span className="text-slate-600">{fmtDate(p.completedAt)}</span>
                <span className="truncate font-medium">{p.member ? <Link href={`/panel/uyeler/${p.member.id}`} className="text-brand-700 hover:underline">{p.member.firstName} {p.member.lastName}</Link> : "-"}</span>
                <span className="hidden truncate text-xs text-slate-600 md:block" title={p.note ?? ""}>{p.payerName ?? ""}{p.note && ` · ${p.note}`}</span>
                <span className="hidden text-xs text-slate-600 md:block">{METHOD[p.method]}</span>
                <b className="text-right">{money(p.amount)}</b>
                <span className={`hidden text-right text-xs md:block ${diff < 0 ? "text-rose-700" : diff > 0 ? "text-emerald-700" : "text-slate-400"}`}>{diff === 0 ? "tam" : `fark ${diff < 0 ? "−" : "+"}${tl(diff)}`}</span>
                <form action={deleteReceipt.bind(null, p.id)} className="text-right"><button className="text-xs text-slate-400 hover:text-accent-500">Geri al</button></form>
              </li>
            );
          })}
          {recent.length === 0 && <li className="py-3 text-center text-slate-500">Henüz elle tahsilat girilmedi.</li>}
        </ul>
      </details>

      <details id="gecikenler" className="card !py-3">
        <summary className="flex cursor-pointer items-center justify-between gap-2 font-semibold">
          <span>⏰ Gecikenler ({overdue.length}) · <span className="text-rose-700">{tl(overdue.reduce((t, i) => t + toKurus(i.amount) - toKurus(i.paidPart), 0))}</span></span><span className="text-xs text-slate-500">▼</span>
        </summary>
        {overdue.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Gecikmiş ödeme yok.</p>
        ) : (
          <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {overdue.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2" title={`${i.description ?? i.type} · son gün ${fmtDate(i.dueDate)}`}>
                <Link href={`/panel/tahsilat?sporcu=${i.memberId}`} className="truncate text-brand-600 hover:underline">{i.member.firstName} {i.member.lastName}</Link>
                <span className="flex items-center gap-1.5 whitespace-nowrap"><span className="text-[11px] text-slate-500">{i.type}</span><b className="text-rose-700">{tl(toKurus(i.amount) - toKurus(i.paidPart))}</b></span>
              </li>
            ))}
          </ul>
        )}
      </details>
    </div>
  );
}
