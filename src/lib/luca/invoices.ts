import { isValidTc } from "@/lib/tc";
import { db } from "@/lib/db";

export const LUCA_TYPES = ["AİDAT", "ÖZEL DERS", "KIYAFET", "EKİPMAN", "HARCIRAH", "GEÇMİŞ BORÇ"] as const;
/** bekleyen (sarı) · kesilecek (yeşil, lucaStatus CUT) · kesilmeyecek (kırmızı, SKIP) · aktarilan (Excel'e alındı) */
export type LucaView = "bekleyen" | "kesilecek" | "kesilmeyecek" | "aktarilan" | "gizli";
// gizli (HIDDEN, Serkan 2026-12-11): Kesilmeyecek'ten "Sil" ile ekrandan kaldırılan, hiç faturası kesilmeyecek kalem. Borç/cari değişmez.

const monthRange = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return { gte: new Date(Date.UTC(y, m - 1, 1) - 3 * 3600_000), lt: new Date(Date.UTC(y, m, 1) - 3 * 3600_000) };
};

/** Borç yazılan herkes (Serkan 2026-12-10): açık ya da ödenmiş; yönetici elle bölümlere ayırır. */
export function lucaWhere(clubId: string, f: { type?: string; q?: string; ym?: string }) {
  const words = (f.q ?? "").trim().split(/\s+/).filter(Boolean);
  return {
    clubId,
    status: { in: ["OPEN" as const, "PAID" as const] },
    amount: { gt: 0 },
    // Tür süzgeci yoksa TÜM borç türleri gelir (Serkan 2026-12-11: "Geçmişe Ait Borç" vb. Fatura Kes'e hiç düşmüyordu)
    ...(f.type ? { type: f.type } : {}),
    ...(f.ym ? { createdAt: monthRange(f.ym) } : {}),
    ...(words.length ? { AND: words.map((w) => ({ member: { OR: [{ firstName: { contains: w, mode: "insensitive" as const } }, { lastName: { contains: w, mode: "insensitive" as const } }] } })) } : {}),
  };
}

/**
 * Ayın 5'i geçen (son ödeme günü geçmiş) aidatlar kendiliğinden "kesilecek" sayılır (Serkan 2026-12-10).
 * Elle "bekleyen"e alınan kalem LATER işaretlenir ve bu kurala girmez.
 */
const autoCut = () => ({ lucaStatus: null, type: "AİDAT", dueDate: { lt: new Date(new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10)) } });

export const viewWhere = (v: LucaView) =>
  v === "aktarilan" ? { lucaExportedAt: { not: null } }
    : v === "kesilecek" ? { lucaExportedAt: null, OR: [{ lucaStatus: "CUT" }, autoCut()] }
      : v === "kesilmeyecek" ? { lucaExportedAt: null, lucaStatus: "SKIP" }
        : v === "gizli" ? { lucaExportedAt: null, lucaStatus: "HIDDEN" }
        : { lucaExportedAt: null, OR: [{ lucaStatus: "LATER" }, { lucaStatus: null, NOT: autoCut() }] };

export async function lucaList(clubId: string, view: LucaView, f: { type?: string; q?: string; ym?: string }) {
  return db.invoice.findMany({
    where: { ...lucaWhere(clubId, f), ...viewWhere(view) },
    include: { member: { include: { branch: true } } },
    orderBy: [{ member: { firstName: "asc" } }, { createdAt: "asc" }],
  });
}

export async function lucaCounts(clubId: string, f: { type?: string; q?: string; ym?: string }) {
  const base = lucaWhere(clubId, f);
  const views: LucaView[] = ["bekleyen", "kesilecek", "kesilmeyecek", "aktarilan", "gizli"];
  const n = await Promise.all(views.map((v) => db.invoice.count({ where: { ...base, ...viewWhere(v) } })));
  return Object.fromEntries(views.map((v, i) => [v, n[i]])) as Record<LucaView, number>;
}

/** Fatura sporcuya kesilir (Serkan 2026-12-10): sporcunun adı ve TC'si; TC yoksa 11111111111. */
export function buyerOf(inv: { member: { firstName: string; lastName: string; nationalId: string | null } }) {
  const tc = (inv.member.nationalId ?? "").replace(/\D/g, "");
  // Geçersiz TC Luca'da yüklemeyi o satırda durduruyor (Serkan 2026-12-11: Kaan Lütfi Satıcı'da kesildi); geçersizse 11111111111 yazılır
  const ok = isValidTc(tc);
  return { name: `${inv.member.firstName} ${inv.member.lastName}`.toLocaleUpperCase("tr-TR"), tckn: ok ? tc : "11111111111", hasTc: ok, badTc: tc.length > 0 && !ok };
}
