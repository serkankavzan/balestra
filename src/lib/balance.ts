import { db } from "@/lib/db";

/**
 * Sporcu bakiyesi (kuruş). Eksi = borçlu, artı = alacaklı (fazla ödeme).
 *   bakiye = −(açık borçların kalanı) + Σ(elle tahsilat − o tahsilatla kapatılan borçların kalanı − kısmi uygulamaları)
 * Tam ödenen borç bakiyeyi etkilemez; eksik/fazla ödeme farkı ödemeyi yapan sporcuya işler.
 */
export async function memberBalances(clubId: string, memberIds?: string[]): Promise<Map<string, { open: number; diff: number; balance: number }>> {
  // Kısmi ödemeler (InvoicePart): açık borçtan düşülür, o tahsilatın farkından da düşülür.
  const rows = await db.$queryRaw<{ id: string; open: bigint | null; diff: bigint | null }[]>`
    SELECT m.id,
      (SELECT COALESCE(SUM(ROUND((i.amount - i."paidPart") * 100)), 0) FROM "Invoice" i WHERE i."memberId" = m.id AND i.status = 'OPEN')::bigint AS open,
      (SELECT COALESCE(SUM(ROUND(p.amount * 100)
          - COALESCE((SELECT SUM(ROUND((x.amount - x."paidPart") * 100)) FROM "Invoice" x WHERE x."paymentId" = p.id), 0)
          - COALESCE((SELECT SUM(ROUND(ip.amount * 100)) FROM "InvoicePart" ip WHERE ip."paymentId" = p.id), 0)), 0)
         FROM "Payment" p WHERE p."memberId" = m.id AND p.status = 'SUCCEEDED')::bigint AS diff
    FROM "Member" m
    WHERE m."clubId" = ${clubId}`;
  const map = new Map<string, { open: number; diff: number; balance: number }>();
  for (const r of rows) {
    if (memberIds && !memberIds.includes(r.id)) continue;
    const open = Number(r.open ?? 0);
    const diff = Number(r.diff ?? 0);
    map.set(r.id, { open, diff, balance: diff - open });
  }
  return map;
}
