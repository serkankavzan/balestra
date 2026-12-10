"use client";

import { useRouter } from "next/navigation";

/** Excel indirme formu: dosya indikten sonra liste yenilenir (aktarılanlar listeden düşer). */
export function RefreshForm({ children, className, warn }: { children: React.ReactNode; className?: string; warn?: string }) {
  const router = useRouter();
  return (
    <form method="post" action="/panel/faturalar/excel" className={className}
      onSubmit={(e) => {
        if (warn && !window.confirm(warn)) { e.preventDefault(); return; }
        setTimeout(() => router.refresh(), 2500); setTimeout(() => router.refresh(), 6000); }}>
      {children}
    </form>
  );
}
