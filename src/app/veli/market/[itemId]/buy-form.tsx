"use client";

import Link from "next/link";
import { useState } from "react";
import { cartQuantityOf } from "@/lib/cart";
import { addToCart, fmtKurus } from "@/lib/cart";

export function BuyForm({ itemId, name, category, unitKurus, athletes, withQuantity, notePlaceholder, maxQty = null }: {
  itemId: string;
  name: string;
  category: string;
  unitKurus: number;
  athletes: { id: string; name: string }[];
  withQuantity: boolean;
  notePlaceholder: string;
  /** Satılabilir stok; null = stok takibi yok */
  maxQty?: number | null;
}) {
  const [qty, setQty] = useState(1);
  const [memberId, setMemberId] = useState(athletes.length === 1 ? athletes[0].id : "");
  const [note, setNote] = useState("");
  const [added, setAdded] = useState(false);
  const [error, setError] = useState("");
  const limit = maxQty === null ? 20 : Math.min(20, Math.max(0, maxQty));
  if (limit <= 0) {
    return (
      <div className="card space-y-3 text-center">
        <p className="text-lg font-bold text-rose-700">Bu ürün şu an stokta yok</p>
        <Link href="/veli/market" className="btn-secondary h-12 w-full rounded-2xl">Market&apos;e Dön</Link>
      </div>
    );
  }

  function add() {
    const m = athletes.find((a) => a.id === memberId);
    if (!m) return;
    // Sepette zaten olan adet de stoktan sayılır
    const inCart = cartQuantityOf(itemId);
    if (maxQty !== null && inCart + qty > maxQty) {
      setError(inCart ? `Stokta ${maxQty} adet var, sepetinizde zaten ${inCart} adet bulunuyor.` : `Stokta yalnızca ${maxQty} adet var.`);
      return;
    }
    addToCart({ itemId, memberId, memberName: m.name, name, category, unitKurus, quantity: qty, note: note.trim().slice(0, 100), multi: withQuantity });
    setAdded(true);
  }

  if (added) {
    return (
      <div className="card space-y-3 text-center">
        <p className="text-4xl text-emerald-600">✓</p>
        <p className="text-lg font-bold">Sepete eklendi</p>
        <p className="text-sm text-slate-500">{name}{withQuantity && qty > 1 ? ` ×${qty}` : ""} · {fmtKurus(unitKurus * qty)}</p>
        <Link href="/veli/sepet" className="btn-primary h-14 w-full rounded-2xl text-lg">Sepete Git</Link>
        <Link href="/veli/market" className="btn-secondary h-12 w-full rounded-2xl">Alışverişe Devam Et</Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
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
            <button type="button" onClick={() => setQty(Math.min(limit, qty + 1))} className="btn-secondary h-11 w-11 text-xl">+</button>
          </div>
        </div>
      )}

      <div className="card">
        <label className="label">Not</label>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={100} placeholder={notePlaceholder} className="input h-11" />
      </div>

      <button type="button" onClick={add} disabled={!memberId} className="btn-primary h-14 w-full rounded-2xl text-lg">
        🛒 Sepete Ekle · {fmtKurus(unitKurus * qty)}
      </button>
      {error && <p className="rounded-xl bg-rose-50 p-3 text-center text-sm font-medium text-rose-700">{error}</p>}
      {!memberId && <p className="text-center text-xs text-slate-500">Önce sporcuyu seçin.</p>}
    </div>
  );
}
