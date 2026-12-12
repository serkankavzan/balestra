"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Sohbet açıkken yeni gelen mesajlar için sayfayı arada bir tazeler (yazı yazılırken değil). */
export function AutoRefresh({ ms = 15000 }: { ms?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      const a = document.activeElement;
      if (a instanceof HTMLTextAreaElement && a.value) return;
      if (document.visibilityState === "visible") router.refresh();
    }, ms);
    return () => clearInterval(t);
  }, [router, ms]);
  return null;
}

/** Sohbet açılınca en alttaki (son) mesaja kaydırır. */
export function ScrollBottom({ id }: { id: string }) {
  useEffect(() => {
    const el = document.getElementById(id);
    if (el) el.scrollTop = el.scrollHeight;
  });
  return null;
}
