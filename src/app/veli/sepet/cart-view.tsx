"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { checkoutCart, type BuyState } from "../actions";
import { fmtKurus, onCartChange, readCart, writeCart, type CartLine } from "@/lib/cart";

export function CartView() {
  const [lines, setLines] = useState<CartLine[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [state, action, pending] = useActionState<BuyState, FormData>(checkoutCart, {});

  useEffect(() => {
    const load = () => setLines(readCart());
    load();
    return onCartChange(load);
  }, []);

  if (lines === null) return <p className="card text-center text-sm text-slate-500">Yükleniyor…</p>;

  const total = lines.reduce((s, l) => s + l.unitKurus * l.quantity, 0);
  const update = (key: string, q: number) => writeCart(lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(20, Math.max(1, q)) } : l)));
  const remove = (key: string) => writeCart(lines.filter((l) => l.key !== key));

  if (lines.length === 0) {
    return (
      <div className="card mt-4 space-y-3 text-center">
        <p className="text-4xl">🛒</p>
        <p className="text-lg font-bold">Sepetiniz boş</p>
        <Link href="/veli/market" className="btn-primary h-12 w-full rounded-2xl">Market&apos;e Git</Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{confirm ? "Siparişi Onayla" : "Sepetim"}</h1>
        {!confirm && <Link href="/veli/market" className="text-sm font-semibold text-brand-600">+ Ürün ekle</Link>}
      </div>

      <div className="card divide-y divide-slate-100 p-0">
        {lines.map((l) => (
          <div key={l.key} className="flex items-start gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight">{l.name}</p>
              <p className="text-xs text-slate-500">{l.category} · {l.memberName}{l.note && ` · ${l.note}`}</p>
              <p className="mt-1 text-sm font-semibold text-emerald-700">{fmtKurus(l.unitKurus * l.quantity)}</p>
            </div>
            {confirm ? (
              <span className="text-sm text-slate-600">{l.multi ? `${l.quantity} adet` : ""}</span>
            ) : (
              <div className="flex flex-col items-end gap-2">
                {l.multi && (
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => update(l.key, l.quantity - 1)} className="btn-secondary h-9 w-9 text-lg">−</button>
                    <span className="w-5 text-center font-bold">{l.quantity}</span>
                    <button type="button" onClick={() => update(l.key, l.quantity + 1)} className="btn-secondary h-9 w-9 text-lg">+</button>
                  </div>
                )}
                <button type="button" onClick={() => remove(l.key)} className="text-xs text-red-600 underline">Kaldır</button>
              </div>
            )}
          </div>
        ))}
        <div className="flex items-center justify-between p-4 text-lg font-bold">
          <span>Toplam</span>
          <span>{fmtKurus(total)}</span>
        </div>
      </div>

      {!confirm ? (
        <button type="button" onClick={() => setConfirm(true)} className="btn-primary h-14 w-full rounded-2xl text-lg">Sepeti Onayla</button>
      ) : (
        <form action={action} className="space-y-3">
          <input type="hidden" name="cart" value={JSON.stringify(lines.map((l) => ({ itemId: l.itemId, memberId: l.memberId, quantity: l.quantity, note: l.note })))} />
          {state.error && <p className="text-sm font-medium text-accent-500">{state.error}</p>}
          <button disabled={pending} className="btn-primary h-14 w-full rounded-2xl text-lg">
            {pending ? "Ödemeye yönlendiriliyor…" : `Ödemeye Geç · ${fmtKurus(total)}`}
          </button>
          <button type="button" onClick={() => setConfirm(false)} className="btn-secondary h-12 w-full rounded-2xl">Sepete Dön</button>
          <p className="text-center text-xs text-slate-500">Onayladığınızda tutar borçlarınıza eklenir. Ödemeyi şimdi tamamlamazsanız &quot;Ödeme Yap&quot; bölümünden daha sonra ödeyebilirsiniz.</p>
        </form>
      )}
    </div>
  );
}
