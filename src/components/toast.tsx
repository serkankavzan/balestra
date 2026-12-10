"use client";

import { useEffect, useState } from "react";

/** Üstte birkaç saniye görünüp kaybolan yeşil bildirim. */
export function Toast({ children, ms = 3500 }: { children: React.ReactNode; ms?: number }) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), ms);
    return () => clearTimeout(t);
  }, [ms]);
  if (!show) return null;
  return (
    <div role="status" onClick={() => setShow(false)} className="fixed inset-x-4 top-20 z-50 mx-auto max-w-md rounded-2xl bg-emerald-600 p-4 text-center text-lg font-bold text-white shadow-2xl">
      {children}
    </div>
  );
}
