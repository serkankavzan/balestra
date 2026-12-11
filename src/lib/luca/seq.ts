import { db } from "@/lib/db";

/** Luca'da elle kesilen son fatura numarası (Serkan 2026-12-10: son kesilen BLS2026000001544); numaralar bundan sonra devam eder. */
const SEQ_FLOOR: Record<string, number> = { "2026": 1544 };

export const lucaYear = () => String(new Date(Date.now() + 3 * 3600_000).getUTCFullYear());
export const lucaNo = (year: string, n: number) => `BLS${year}${String(n).padStart(9, "0")}`;

/**
 * Sıradaki fatura numarası. Varsayılan: Luca'ya gönderilmiş en büyük numaradan (ve tekrar kesilenlerin eski numaralarından)
 * boşluksuz devam. Serkan "bu numaradan devam ettir" dediyse (Club.lucaNextNo) o numara kullanılır (Serkan 2026-12-11).
 */
export async function lucaNextSeq(clubId: string, year = lucaYear()) {
  const [club, last, prev] = await Promise.all([
    db.club.findUnique({ where: { id: clubId }, select: { lucaNextNo: true } }),
    db.invoice.findFirst({ where: { clubId, lucaNo: { startsWith: `BLS${year}` }, lucaExportedAt: { not: null } }, orderBy: { lucaNo: "desc" }, select: { lucaNo: true } }),
    db.invoice.findMany({ where: { clubId, lucaPrevNo: { contains: `BLS${year}` } }, select: { lucaPrevNo: true } }),
  ]);
  const lastNo = last?.lucaNo ? Number(last.lucaNo.slice(7)) : 0;
  let auto = Math.max(lastNo, SEQ_FLOOR[year] ?? 0);
  // Tekrar kesilenlerin eski numaraları da kullanılmış sayılır (aynı numara Luca'ya iki kez gitmesin).
  for (const p of prev) for (const no of (p.lucaPrevNo ?? "").split(/,\s*/)) if (no.startsWith(`BLS${year}`)) auto = Math.max(auto, Number(no.slice(7)));
  const manual = club?.lucaNextNo && club.lucaNextNo > lastNo ? club.lucaNextNo : null;
  return { next: manual ?? auto + 1, auto: auto + 1, manual, lastNo };
}
