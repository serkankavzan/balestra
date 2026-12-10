"use client";

import { useRouter } from "next/navigation";

/** Excel indirme formu: dosya indikten sonra liste yenilenir (aktarılanlar listeden düşer). */
export function RefreshForm({ children, className, warn }: { children: React.ReactNode; className?: string; warn?: string }) {
  const router = useRouter();
  return (
    <form method="post" action="/panel/faturalar/excel" className={className}
      onSubmit={(e) => {
        if (warn && !window.confirm(warn)) { e.preventDefault(); return; }
        for (const ms of [1500, 3000, 6000, 10000, 16000]) setTimeout(() => router.refresh(), ms); }}>
      {children}
    </form>
  );
}
