"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { onCartChange, readCart } from "@/lib/cart";

/** Veli üst çubuğu: geri / ileri tuşları ve sepet. */
export function BackForward({ bright = false }: { bright?: boolean }) {
  const router = useRouter();
  const btn = bright
    ? "flex h-10 w-10 items-center justify-center rounded-full bg-white text-2xl font-bold leading-none text-blue-900 shadow-md hover:bg-amber-300 active:scale-95"
    : "flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-xl leading-none hover:bg-white/25";
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" onClick={() => router.back()} className={btn} aria-label="Geri">‹</button>
      <button type="button" onClick={() => router.forward()} className={btn} aria-label="İleri">›</button>
    </div>
  );
}

export function CartButton() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const load = () => setN(readCart().reduce((s, l) => s + l.quantity, 0));
    load();
    return onCartChange(load);
  }, []);
  return (
    <Link href="/veli/sepet" className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25" aria-label="Sepetim">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3h2l2.4 12.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L21 7H6" /><circle cx="10" cy="20" r="1.5" /><circle cx="17" cy="20" r="1.5" /></svg>
      {n > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-xs font-bold text-slate-900">{n}</span>}
    </Link>
  );
}

/** Ödeme sonucuna gelince sepet boşaltılır (borçlar oluşturuldu). */
export function ClearCartOnMount() {
  useEffect(() => {
    import("@/lib/cart").then((m) => m.clearCart());
  }, []);
  return null;
}
