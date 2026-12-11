"use client";

import { useState } from "react";
import { openLessonPackage } from "./actions";

/**
 * Özel ders paketi açma (Serkan 2026-12-11): iki büyük düğme.
 * "Ödeme alındı" → borç + tahsilat birlikte yazılır; "Ödeme almadan" → tutar sporcunun carisine borç yazılır.
 */
export function PackageForm({ members, memberId, back, prices }: {
  members?: { id: string; name: string }[];
  memberId?: string;
  back: string;
  prices: Record<number, string>;
}) {
  const [size, setSize] = useState(10);
  const [amount, setAmount] = useState(prices[10] ?? "");
  const [method, setMethod] = useState("TRANSFER");
  const pick = (n: number) => { setSize(n); setAmount(prices[n] ?? ""); };
  const ask = (text: string) => (e: React.MouseEvent) => { if (!window.confirm(text)) e.preventDefault(); };
  return (
    <form action={openLessonPackage} className="space-y-3">
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="size" value={size} />
      <input type="hidden" name="method" value={method} />
      <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
        {members ? (
          <div className="sm:col-span-3">
            <label className="label">Sporcu *</label>
            <select name="memberId" required className="input h-9">
              <option value="">Sporcu seçin</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
        ) : <input type="hidden" name="memberId" value={memberId} />}
        <div>
          <label className="label">Paket</label>
          <div className="grid grid-cols-2 gap-2">
            {[10, 20].map((n) => (
              <button key={n} type="button" onClick={() => pick(n)} className={`h-9 rounded-lg border-2 text-sm font-semibold ${size === n ? "border-violet-600 bg-violet-600 text-white" : "border-slate-200 bg-white"}`}>{n === 20 ? "20'li" : "10'lu"}</button>
            ))}
          </div>
        </div>
        <div>
          <label className="label">Paket tutarı (TL)</label>
          <input name="amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" required placeholder="ör. 15.000" className="input h-9" />
        </div>
        <div>
          <label className="label">Ödeme şekli (ödendiyse)</label>
          <div className="grid grid-cols-2 gap-2">
            {[["TRANSFER", "Havale"], ["CASH", "Nakit"]].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setMethod(k)} className={`h-9 rounded-lg border-2 text-sm font-semibold ${method === k ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white"}`}>{l}</button>
            ))}
          </div>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <button name="mode" value="odendi" onClick={ask(`${size === 20 ? "20'li" : "10'lu"} paket açılsın mı? ${amount} TL ${method === "CASH" ? "nakit" : "havale"} tahsilat olarak işlenir, borç ödenmiş olur.`)}
          className="h-10 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white">💵 Ödeme alındı, paketi aç</button>
        <button name="mode" value="borc" onClick={ask(`${size === 20 ? "20'li" : "10'lu"} paket ödeme alınmadan açılsın mı? ${amount} TL sporcunun carisine borç olarak yazılır.`)}
          className="h-10 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-white">🧾 Ödeme almadan paketi aç (borç yaz)</button>
      </div>
    </form>
  );
}
