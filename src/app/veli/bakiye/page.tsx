import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { isOverdue, toKurus } from "@/lib/billing";
import { memberBalances } from "@/lib/balance";
import { fmtDate } from "@/components/format";
import { MemberAvatar } from "@/components/member-avatar";

export const metadata: Metadata = { title: "Bakiye Durumu" };

const tl = (k: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Math.abs(k) / 100);

export default async function BalancePage() {
  const user = await requireUser(["PARENT"]);
  const today = new Date();
  const monthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: { group: true, branch: true, invoices: { where: { status: "OPEN" }, orderBy: { dueDate: "asc" } } },
    orderBy: { firstName: "asc" },
  });
  const balances = await memberBalances(user.clubId, children.map((c) => c.id));
  const all = children.flatMap((c) => c.invoices.map((i) => ({ ...i, child: c.firstName })));
  const overdue = all.filter((i) => isOverdue(i, today));
  const dueNow = all.filter((i) => !isOverdue(i, today) && i.dueDate <= monthEnd);
  const later = all.filter((i) => i.dueDate > monthEnd);
  const sum = (l: typeof all) => l.reduce((t, i) => t + toKurus(i.amount) - toKurus(i.paidPart), 0);
  const credit = children.reduce((t, c) => t + Math.max(0, balances.get(c.id)?.diff ?? 0), 0);
  const multi = children.length > 1;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Bakiye Durumu</h1>

      {/* Genel bakiye: tüm açık borçlar ile fazla ödemenin farkı (+ alacak / − borç) */}
      {(() => {
        const net = credit - sum(all);
        return (
          <section className={`rounded-2xl p-4 text-white shadow ${net < 0 ? "bg-linear-to-br from-rose-500 to-rose-700" : "bg-linear-to-br from-emerald-500 to-emerald-700"}`}>
            <p className="text-sm font-semibold text-white/85">{multi ? "Ailenin toplam bakiyesi" : "Genel bakiyeniz"}</p>
            <p className="text-4xl font-black tabular-nums">{net < 0 ? "−" : net > 0 ? "+" : ""}{tl(Math.abs(net))}</p>
            <p className="mt-1 text-xs text-white/85">
              Toplam açık borç {tl(sum(all))}{credit > 0 ? ` · Fazla ödeme +${tl(credit)}` : ""}
              {net < 0 ? " · eksik ödeme" : net > 0 ? " · alacaklısınız" : " · borcunuz yok"}
            </p>
          </section>
        );
      })()}

      {/* Kardeşler tek hesapta olsa da her çocuğun borcu/bakiyesi ayrı görünür (Serkan 2026-12-10) */}
      {multi && (
        <section className="space-y-2">
          <h2 className="px-1 text-sm font-semibold text-white/90">Çocuklara göre bakiye</h2>
          {children.map((c) => {
            const open = c.invoices.reduce((t, i) => t + toKurus(i.amount) - toKurus(i.paidPart), 0);
            const cr = Math.max(0, balances.get(c.id)?.diff ?? 0);
            const net = cr - open;
            const late = c.invoices.filter((i) => isOverdue(i, today)).length;
            return (
              <div key={c.id} className="card flex items-center gap-3">
                <MemberAvatar member={c} size={48} branch={c.branch.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{c.firstName} {c.lastName}</p>
                  <p className="text-xs text-slate-500">
                    {c.group?.name ?? c.branch.name} · {c.invoices.length ? `${c.invoices.length} açık borç` : "açık borç yok"}
                    {late > 0 && <b className="text-red-700"> · {late} gecikmiş</b>}
                  </p>
                </div>
                <b className={`whitespace-nowrap text-lg tabular-nums ${net < 0 ? "text-rose-700" : net > 0 ? "text-emerald-700" : "text-slate-600"}`}>
                  {net < 0 ? "−" : net > 0 ? "+" : ""}{tl(net)}
                </b>
              </div>
            );
          })}
        </section>
      )}

      {overdue.length > 0 ? (
        <section className="space-y-2 rounded-2xl border-2 border-red-500 bg-red-50 p-4 text-red-900">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-red-600 text-3xl font-black text-white">!</span>
            <div>
              <p className="text-sm font-semibold">Geciken ödeme</p>
              <p className="text-3xl font-black">{tl(sum(overdue))}</p>
            </div>
          </div>
          <InvoiceList items={overdue} multi={multi} />
        </section>
      ) : (
        <section className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-900">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-2xl text-white">✓</span>
          <p className="font-semibold">Geciken ödemeniz yok.</p>
        </section>
      )}

      {dueNow.length > 0 && (
        <section className="card space-y-1">
          <div className="flex items-baseline justify-between"><h2 className="font-semibold">Bu ay ödenecek</h2><b className="text-lg">{tl(sum(dueNow))}</b></div>
          <InvoiceList items={dueNow} multi={multi} />
        </section>
      )}

      {credit > 0 && (
        <section className="card flex items-center justify-between">
          <span className="font-semibold">Alacağınız (fazla ödeme)</span>
          <b className="text-lg text-emerald-700">+{tl(credit)}</b>
        </section>
      )}

      {later.length > 0 && <p className="text-center text-xs text-slate-500">İleri tarihli {later.length} ödeme var ({tl(sum(later))}); vadesi geldiği ay burada görünecek.</p>}

      {overdue.length + dueNow.length > 0 && (
        <Link href="/veli/odemeler" className="flex h-16 items-center justify-center rounded-2xl bg-emerald-600 text-xl font-bold text-white shadow">💳 Ödeme Yap</Link>
      )}
      <Link href="/veli/gecmis" className="block rounded-xl border border-slate-200 bg-white p-4 text-center font-medium text-brand-700">Ödeme geçmişi ›</Link>
    </div>
  );
}

type Row = { id: string; child: string; description: string | null; type: string; amount: Parameters<typeof toKurus>[0]; paidPart: Parameters<typeof toKurus>[0]; dueDate: Date };

function InvoiceList({ items, multi }: { items: Row[]; multi: boolean }) {
  return (
    <ul className="divide-y divide-black/5 text-sm">
      {items.map((i) => (
        <li key={i.id} className="flex justify-between gap-3 py-2">
          <span>{multi && <b>{i.child} · </b>}{i.description ?? i.type}<span className="block text-xs opacity-70">Son ödeme {fmtDate(i.dueDate)}</span></span>
          <span className="text-right">
            <b className="block whitespace-nowrap">{tl(toKurus(i.amount) - toKurus(i.paidPart))}</b>
            {toKurus(i.paidPart) > 0 && <span className="block whitespace-nowrap text-xs text-orange-700">Kısmi ödendi: {tl(toKurus(i.paidPart))} / {tl(toKurus(i.amount))}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
