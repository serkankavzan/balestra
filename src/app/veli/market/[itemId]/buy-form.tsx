"use client";

import { useActionState, useState } from "react";
import { buyItem, type BuyState } from "../../actions";

const fmt = (kurus: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(kurus / 100);

export function BuyForm({ itemId, unitKurus, athletes, withQuantity, notePlaceholder }: {
  itemId: string;
  unitKurus: number;
  athletes: { id: string; name: string }[];
  withQuantity: boolean;
  notePlaceholder: string;
}) {
  const [qty, setQty] = useState(1);
  const [memberId, setMemberId] = useState(athletes.length === 1 ? athletes[0].id : "");
  const [state, action, pending] = useActionState<BuyState, FormData>(buyItem, {});

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="itemId" value={itemId} />
      <input type="hidden" name="memberId" value={memberId} />
      <input type="hidden" name="quantity" value={qty} />

      <div className="card space-y-2">
        <p className="text-sm font-semibold">Hangi sporcu için?</p>
        {athletes.map((c) => (
          <button key={c.id} type="button" onClick={() => setMemberId(c.id)}
            className={`w-full rounded-xl border-2 p-3 text-left font-medium ${memberId === c.id ? "border-brand-600 bg-brand-50 text-brand-600" : "border-slate-200"}`}>
            {c.name}
          </button>
        ))}
      </div>

      {withQuantity && (
        <div className="card flex items-center justify-between">
          <p className="text-sm font-semibold">Adet</p>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} className="btn-secondary h-11 w-11 text-xl">−</button>
            <span className="w-6 text-center text-lg font-bold">{qty}</span>
            <button type="button" onClick={() => setQty(Math.min(20, qty + 1))} className="btn-secondary h-11 w-11 text-xl">+</button>
          </div>
        </div>
      )}

      <div className="card">
        <label className="label">Not</label>
        <input name="note" maxLength={100} placeholder={notePlaceholder} className="input h-11" />
      </div>

      {state.error && <p className="text-sm font-medium text-accent-500">{state.error}</p>}
      <button disabled={pending || !memberId} className="btn-primary h-14 w-full rounded-2xl text-lg">
        {pending ? "Yönlendiriliyor…" : `Satın al ve öde · ${fmt(unitKurus * qty)}`}
      </button>
      <p className="text-center text-xs text-slate-500">Ödemeyi şimdi yapmazsanız tutar borçlarınız arasında görünür.</p>
    </form>
  );
}
