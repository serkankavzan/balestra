import { db } from "@/lib/db";

export const LUCA_TYPES = ["AİDAT", "ÖZEL DERS", "KIYAFET", "EKİPMAN"] as const;

/** Seçilen ayda ödenmiş (PAID) borçlar: Luca'ya faturalanacaklar. */
export async function paidForMonth(clubId: string, ym: string, types: string[], onlyNew: boolean) {
  const [y, m] = ym.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1) - 3 * 3600_000);
  const to = new Date(Date.UTC(y, m, 1) - 3 * 3600_000);
  return db.invoice.findMany({
    where: {
      clubId, status: "PAID", paidAt: { gte: from, lt: to }, type: { in: types },
      ...(onlyNew ? { lucaExportedAt: null } : {}),
    },
    include: {
      member: { include: { branch: true } },
    },
    orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }],
  });
}

/** Fatura sporcuya kesilir (Serkan 2026-12-10): sporcunun adı ve TC'si; TC yoksa 11111111111. */
export function buyerOf(inv: Awaited<ReturnType<typeof paidForMonth>>[number]) {
  const tc = (inv.member.nationalId ?? "").replace(/\D/g, "");
  return { name: `${inv.member.firstName} ${inv.member.lastName}`.toLocaleUpperCase("tr-TR"), tckn: tc.length === 11 ? tc : "11111111111", hasTc: tc.length === 11 };
}
