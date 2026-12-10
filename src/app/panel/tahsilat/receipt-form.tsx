"use client";

import { useActionState, useState } from "react";
import { recordReceipt, type ReceiptState } from "../actions";

type Inv = { id: string; label: string; who: string; amount: number; total: number; paid: number; due: string };

const tl = (k: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(k / 100);
const toKurus = (t: string) => {
  const s = t.replace(/\s|TL|₺/gi, "");
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};

/** Tahsilat formu: tutar, tarih, şekil + kapatılacak borçlar; fark anlık gösterilir. */
export function ReceiptForm({ memberId, invoices, today, prefill, credit }: {
  memberId: string; invoices: Inv[]; today: string; prefill: { amount?: string; date?: string; payer?: string }; credit: number;
}) {
  const [state, action, pending] = useActionState<ReceiptState, FormData>(recordReceipt, {});
  const [amount, setAmount] = useState(prefill.amount ?? "");
  const [date, setDate] = useState(prefill.date ?? today);
  const [method, setMethod] = useState("TRANSFER");
  const [payer, setPayer] = useState(prefill.payer ?? "");
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const paid = toKurus(amount);
  const selected = invoices.filter((i) => picked.has(i.id)).reduce((t, i) => t + i.amount, 0);
  // Sunucuyla aynı dağıtım: seçilenler son ödeme gününe göre sırayla; yetmeyene kısmi ödeme
  const plan = new Map<string, number>();
  {
    let left = paid;
    for (const i of invoices.filter((x) => picked.has(x.id))) {
      const use = Math.min(left, i.amount);
      plan.set(i.id, use);
      left -= use;
    }
  }
  const remainingDebt = selected - Math.min(paid, selected);
  const diff = paid - selected;
  const toggle = (id: string) => { const n = new Set(picked); if (n.has(id)) n.delete(id); else n.add(id); setPicked(n); };

  if (state.ok) {
    return (
      <div className="space-y-3">
        <p className="rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-800">✓ {state.ok}</p>
        <a href="/panel/tahsilat" className="btn-primary flex h-12 items-center justify-center rounded-xl text-base">Yeni tahsilat gir</a>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="memberId" value={memberId} />
      <input type="hidden" name="invoiceIds" value={[...picked].join(",")} />
      <input type="hidden" name="method" value={method} />
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label className="label">Gelen tutar (TL) *</label>
          <input name="amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="Tutarı yazın" className="input h-14 text-xl font-bold" />
        </div>
        <div>
          <label className="label">Ödeme tarihi *</label>
          <input name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="input h-14 text-base" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[["TRANSFER", "Havale / EFT"], ["CASH", "Nakit"], ["CARD", "Kart (POS)"]].map(([k, l]) => (
          <button key={k} type="button" onClick={() => setMethod(k)}
            className={`h-12 rounded-xl border-2 font-semibold ${method === k ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-600"}`}>{l}</button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="payerName" value={payer} onChange={(e) => setPayer(e.target.value)} placeholder="Gönderen (ekstredeki ad)" className="input h-12" />
        <input name="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Not (isteğe bağlı)" className="input h-12" />
      </div>

      <div className="space-y-2">
        <p className="font-semibold">Bu ödeme hangi borçlara düşsün?</p>
        {invoices.length === 0 && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Bu sporcunun şu an açık borcu yok. Yine de tahsilatı işleyebilirsiniz: tutar bakiyeye <b>alacak (+)</b> olarak yazılır, sonra borç eklenince bakiyeden düşülür.</p>}
        {invoices.map((i) => (
          <label key={i.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 bg-white px-3 py-3 ${picked.has(i.id) ? "border-emerald-600 bg-emerald-50" : "border-slate-200"}`}>
            <input type="checkbox" checked={picked.has(i.id)} onChange={() => toggle(i.id)} className="h-6 w-6" />
            <span className="flex-1 leading-tight">
              <b className="block">{i.label}</b>
              <span className="text-xs text-slate-500">{i.who} · son gün {i.due}</span>
              {i.paid > 0 && <span className="block text-xs font-semibold text-amber-700">Daha önce {tl(i.paid)} kısmi ödendi (toplam {tl(i.total)})</span>}
              {picked.has(i.id) && paid > 0 && (() => {
                const use = plan.get(i.id) ?? 0;
                return use >= i.amount
                  ? <span className="mt-1 inline-block rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">✓ Tamamı ödenir</span>
                  : use > 0
                    ? <span className="mt-1 inline-block rounded-full bg-amber-500 px-2 py-0.5 text-xs font-semibold text-white">Kısmi: {tl(use)} ödenir, {tl(i.amount - use)} kalır</span>
                    : <span className="mt-1 inline-block rounded-full bg-rose-500 px-2 py-0.5 text-xs font-semibold text-white">Para yetmiyor, açık kalır</span>;
              })()}
            </span>
            <span className="text-right">
              <b className="block text-lg">{tl(i.amount)}</b>
              {i.paid > 0 && <span className="text-xs text-slate-500">kalan</span>}
            </span>
          </label>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-800 p-4 text-center text-white">
        <div><span className="block text-xs text-white/70">Gelen</span><b className="text-lg">{tl(paid)}</b></div>
        <div><span className="block text-xs text-white/70">Seçilen borçlar</span><b className="text-lg">{tl(selected)}</b></div>
        <div>
          <span className="block text-xs text-white/70">Fark</span>
          <b className={`text-lg ${diff > 0 ? "text-emerald-300" : diff < 0 ? "text-rose-300" : ""}`}>
            {diff > 0 ? "+" : diff < 0 ? "−" : ""}{tl(Math.abs(diff))}
          </b>
          <span className="block text-xs text-white/70">{diff > 0 ? "fazla: alacak yazılır" : diff < 0 ? "eksik: borç kalır" : "tam"}</span>
        </div>
      </div>
      {paid > 0 && picked.size > 0 && (
        <p className={`rounded-xl p-3 text-center font-semibold ${diff > 0 ? "bg-emerald-50 text-emerald-800" : diff < 0 ? "bg-rose-50 text-rose-800" : "bg-slate-100 text-slate-700"}`}>
          {diff > 0
            ? `Seçilen borçların hepsi kapanır, veliye +${tl(diff)} alacak (fazla ödeme) yazılır.`
            : diff < 0
              ? `Kısmi ödeme: ${tl(paid)} borçlara dağıtılır, −${tl(remainingDebt)} borç açık kalır.`
              : "Tam ödeme: seçilen borçların hepsi kapanır."}
        </p>
      )}
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      <button disabled={pending || paid === 0} className="h-14 w-full rounded-xl bg-emerald-600 text-lg font-bold text-white disabled:opacity-50">
        {pending ? "İşleniyor…" : paid === 0 ? "Önce gelen tutarı yazın" : "Tahsilatı İşle"}
      </button>
      {credit > 0 && invoices.length > 0 && (
        <button name="fromBalance" value="1" disabled={pending || selected === 0}
          className="h-12 w-full rounded-xl border-2 border-emerald-600 bg-white font-semibold text-emerald-700 disabled:opacity-50">
          Para gelmedi, seçilen borçları alacaktan düş ({tl(credit)} alacak var)
        </button>
      )}
    </form>
  );
}
