import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { money } from "@/components/format";
import { ConfirmButton } from "../faturalar/confirm-button";
import { approveOrder, approvePaymentAction, rejectOrder, rejectPaymentAction } from "./actions";

export const metadata: Metadata = { title: "Onay Bekleyenler" };
const time = (d: Date | null) => (d ? d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "short", timeStyle: "short" }) : "");

/** Veliden gelen her işlem önce burada onaylanır, sonra cariye işlenir (Serkan 2026-12-12). */
export default async function ApprovalPage() {
  const user = await requireUser(STAFF_ROLES);
  const payments = await db.payment.findMany({
    where: { clubId: user.clubId, status: "REVIEW" },
    include: { paidBy: true, invoices: { include: { member: true } } },
    orderBy: { completedAt: "asc" },
  });
  const orders = await db.invoice.findMany({
    where: { clubId: user.clubId, status: "PENDING", OR: [{ paymentId: null }, { payment: { status: { notIn: ["REVIEW"] } } }] },
    include: { member: { include: { guardians: { include: { user: true } } } }, payment: true },
    orderBy: { createdAt: "asc" },
  });
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">✅ Onay Bekleyenler</h1>
        <p className="text-sm text-white/80">Veliden gelen kart ödemeleri ve Market siparişleri siz onaylayınca cariye, stoka ve Fatura Kes › Kesilecek&apos;e işlenir. Veli o zamana kadar &quot;kontrol edilip size dönülecek&quot; mesajını görür.</p>
      </div>

      <section className="card !p-0 overflow-hidden">
        <h2 className="bg-violet-600 px-4 py-2 font-bold text-white">💳 Kart ödemeleri ({payments.length})</h2>
        {payments.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">Onay bekleyen kart ödemesi yok.</p>}
        <ul className="divide-y divide-slate-100">
          {payments.map((p) => (
            <li key={p.id} className="space-y-2 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-base">{money(p.amount)}</b>
                <span className="text-slate-700">· {p.paidBy?.name ?? "Veli"} · {time(p.completedAt)}</span>
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">Bankadan geçti</span>
              </div>
              <ul className="space-y-0.5 pl-3 text-slate-800">
                {p.invoices.map((i) => (
                  <li key={i.id}>• <Link href={`/panel/uyeler/${i.member.id}`} className="font-semibold hover:underline">{i.member.firstName} {i.member.lastName}</Link>: {i.description ?? i.type} · {money(i.amount)}{i.status === "PENDING" && <span className="ml-1 text-xs text-violet-700">(Market siparişi)</span>}</li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-2">
                <form action={approvePaymentAction.bind(null, p.id)}>
                  <ConfirmButton confirm="Bu kart ödemesi onaylansın mı? Borçlar kapanır, stok düşer, fatura Kesilecek'e geçer." className="h-9 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white">✓ Onayla</ConfirmButton>
                </form>
                <form action={rejectPaymentAction.bind(null, p.id)} className="flex flex-wrap items-center gap-2">
                  <input name="reason" placeholder="Red nedeni (isteğe bağlı)" className="input h-9 w-56 text-sm" />
                  <ConfirmButton confirm="Reddedilsin mi? Cariye işlenmez; karttan çekilen tutarı POS'tan iade etmeniz gerekir." className="h-9 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white">✕ Reddet</ConfirmButton>
                </form>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card !p-0 overflow-hidden">
        <h2 className="bg-amber-500 px-4 py-2 font-bold text-white">🛒 Ödemesi yapılmamış Market siparişleri ({orders.length})</h2>
        {orders.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">Bekleyen sipariş yok.</p>}
        <ul className="divide-y divide-slate-100">
          {orders.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <Link href={`/panel/uyeler/${i.member.id}`} className="font-semibold hover:underline">{i.member.firstName} {i.member.lastName}</Link>: {i.description ?? i.type} · <b>{money(i.amount)}</b>
                <span className="block text-xs text-slate-600">{time(i.createdAt)} · veli {i.member.guardians.map((g) => g.user.name).join(", ") || "—"}{i.payment ? ` · kart ödemesi ${i.payment.status === "PENDING" ? "yarım kaldı" : "başarısız"}` : ""}</span>
              </span>
              <form action={approveOrder.bind(null, i.id)}>
                <ConfirmButton confirm="Sipariş onaylansın mı? Cariye borç olarak yazılır." className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white">✓ Onayla (borç yaz)</ConfirmButton>
              </form>
              <form action={rejectOrder.bind(null, i.id)}>
                <ConfirmButton confirm="Sipariş iptal edilsin mi?" className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white">✕ İptal</ConfirmButton>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
