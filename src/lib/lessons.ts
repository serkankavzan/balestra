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
