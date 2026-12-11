import { db } from "@/lib/db";

/** "10'lu Paket" → 10. Paket adında sayı yoksa null. */
export function lessonCount(name: string): number | null {
  const m = name.match(/(\d+)/);
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) && n > 0 && n <= 200 ? n : null;
}

/** Özel ders borcu oluşturulunca ders paketini de açar. */
export async function createLessonPackage(opts: { clubId: string; memberId: string; itemName: string; quantity?: number; invoiceId: string }) {
  const per = lessonCount(opts.itemName);
  if (!per) return null;
  return db.lessonPackage.create({
    data: {
      clubId: opts.clubId,
      memberId: opts.memberId,
      name: opts.itemName,
      total: per * (opts.quantity ?? 1),
      invoiceId: opts.invoiceId,
    },
  });
}

export function remaining(p: { total: number; uses: unknown[] }) {
  return Math.max(0, p.total - p.uses.length);
}

/** Fiyat Listesi'ndeki özel ders paket fiyatları: { 10: "15000", 20: "28000" } (boşsa yok). */
export async function lessonPackagePrices(clubId: string) {
  const items = await db.chargeItem.findMany({ where: { clubId, category: "OZEL_DERS", active: true }, select: { name: true, price: true } });
  const out: Record<number, string> = {};
  for (const it of items) { const n = lessonCount(it.name); if (n && it.price != null && !(n in out)) out[n] = it.price.toString().replace(/\.00$/, ""); }
  return out;
}
