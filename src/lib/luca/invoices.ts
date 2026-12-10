import { db } from "@/lib/db";

export const LUCA_TYPES = ["AİDAT", "ÖZEL DERS", "KIYAFET", "EKİPMAN", "HARCIRAH"] as const;
export type LucaView = "bekleyen" | "kesilmeyecek" | "aktarilan";

const monthRange = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return { gte: new Date(Date.UTC(y, m - 1, 1) - 3 * 3600_000), lt: new Date(Date.UTC(y, m, 1) - 3 * 3600_000) };
};

/**
 * Faturalanacak borçlar (ödenmiş ya da açık).
 * bekleyen: seçilen ayda yazılıp henüz işlem görmemişler + önceki aylardan "sonra kesilecek" bırakılanlar.
 */
export async function lucaList(clubId: string, ym: string, view: LucaView, onlyType?: string) {
  const range = monthRange(ym);
  // Borç yazılan herkes listede (Serkan 2026-12-10): ödenmiş olması beklenmez; ay = borcun yazıldığı ay
  const base = { clubId, status: { in: ["OPEN" as const, "PAID" as const] }, type: { in: onlyType ? [onlyType] : [...LUCA_TYPES] } };
  const where =
    view === "bekleyen"
      ? { ...base, lucaExportedAt: null, OR: [{ lucaStatus: null, createdAt: range }, { lucaStatus: "LATER", createdAt: { lt: range.lt } }] }
      : view === "kesilmeyecek"
        ? { ...base, lucaExportedAt: null, lucaStatus: "SKIP", createdAt: range }
        : { ...base, lucaExportedAt: { not: null }, createdAt: range };
  return db.invoice.findMany({
    where,
    include: { member: { include: { branch: true } } },
    orderBy: [{ createdAt: "asc" }],
  });
}

/** Fatura sporcuya kesilir (Serkan 2026-12-10): sporcunun adı ve TC'si; TC yoksa 11111111111. */
export function buyerOf(inv: Awaited<ReturnType<typeof lucaList>>[number]) {
  const tc = (inv.member.nationalId ?? "").replace(/\D/g, "");
  return { name: `${inv.member.firstName} ${inv.member.lastName}`.toLocaleUpperCase("tr-TR"), tckn: tc.length === 11 ? tc : "11111111111", hasTc: tc.length === 11 };
}
