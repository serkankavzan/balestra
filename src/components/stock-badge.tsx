/** Veli ve antrenöre gösterilen tek toplam stok (depolar ayrı gösterilmez). */
export function StockBadge({ available, className = "" }: { available: number | undefined; className?: string }) {
  if (available === undefined) return null;
  if (available <= 0) return <span className={`rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700 ${className}`}>Tükendi</span>;
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${available <= 3 ? "bg-amber-100 text-amber-800" : "bg-emerald-50 text-emerald-700"} ${className}`}>
      Stokta {available} adet
    </span>
  );
}
