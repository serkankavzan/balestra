/**
 * Aidat ve borç hesaplamaları. Bu dosya veritabanına dokunmaz, böylece test edilebilir.
 * Tutarlar kuruş (tam sayı) olarak hesaplanır, kayan nokta hatası olmaz.
 */

export const DEFAULT_DUE_DAY = 5;

/** "2026-12" biçiminde dönem. */
export function periodOf(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function parsePeriod(period: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) throw new Error(`Geçersiz dönem: ${period}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new Error(`Geçersiz dönem: ${period}`);
  return { year, month };
}

export function periodStart(period: string): Date {
  const { year, month } = parsePeriod(period);
  return new Date(Date.UTC(year, month - 1, 1));
}

export function periodEnd(period: string): Date {
  const { year, month } = parsePeriod(period);
  return new Date(Date.UTC(year, month, 0));
}

export function dueDateFor(period: string, dueDay = DEFAULT_DUE_DAY): Date {
  const { year, month } = parsePeriod(period);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1, Math.min(dueDay, lastDay)));
}

const MONTHS_TR = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

export function periodLabel(period: string): string {
  const { year, month } = parsePeriod(period);
  return `${MONTHS_TR[month - 1]} ${year}`;
}

/** Bugünün tarihini (UTC gün başı) verir. */
export function startOfDayUTC(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export type InvoiceLike = { status: "OPEN" | "PAID" | "CANCELLED" | "PENDING"; dueDate: Date };

/** Aidat her ayın 5'ine kadar ödenir: o tarihten önceki son günler 5'e çekilir. */

export function effectiveDueDate(dueDate: Date): Date {
  const day = Math.max(dueDate.getUTCDate(), DEFAULT_DUE_DAY);
  return new Date(Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth(), day));
}

/**
 * Veritabanı sorguları için: dueDate < overdueCutoff(today) olan açık borçlar gecikmiştir.
 * Ayın 1–5'i arasında o ayın borçları henüz gecikmiş sayılmaz.
 */
export function overdueCutoff(today: Date): Date {
  const t = startOfDayUTC(today);
  if (t.getUTCDate() > DEFAULT_DUE_DAY) return t;
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1));
}

export function isOverdue(invoice: InvoiceLike, today: Date): boolean {
  return invoice.status === "OPEN" && effectiveDueDate(invoice.dueDate) < startOfDayUTC(today);
}

export function daysOverdue(invoice: InvoiceLike, today: Date): number {
  if (!isOverdue(invoice, today)) return 0;
  const ms = startOfDayUTC(today).getTime() - effectiveDueDate(invoice.dueDate).getTime();
  return Math.round(ms / 86_400_000);
}

/** "1.234,50" veya 1234.5 → 123450 kuruş */
export function toKurus(value: string | number | { toString(): string }): number {
  const text = typeof value === "number" ? value.toFixed(2) : value.toString().trim();
  // "1.234,50" → 1234.50 · "9.800" (binlik nokta) → 9800 · "1250.5" → 1250.50
  const normalized = text.includes(",")
    ? text.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(\.\d{3})+$/.test(text) ? text.replace(/\./g, "") : text;
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 0) throw new Error(`Geçersiz tutar: ${text}`);
  return Math.round(n * 100);
}

/** Kullanıcının yazdığı tutar; geçersizse null. */
export function parseAmount(text: string): number | null {
  try {
    const k = toKurus(text.replace(/\s|TL|₺/gi, ""));
    return k > 0 ? k : null;
  } catch {
    return null;
  }
}

export function fromKurus(kurus: number): string {
  return (kurus / 100).toFixed(2);
}

export function sumKurus(values: Array<string | number | { toString(): string }>): number {
  return values.reduce<number>((acc, v) => acc + toKurus(v), 0);
}

export function formatTRY(value: string | number | { toString(): string }): string {
  return new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(
    toKurus(value) / 100,
  );
}

export type DuesCandidate = {
  memberId: string;
  status: "ACTIVE" | "PASSIVE";
  startDate: Date;
  endDate: Date | null;
  group: { name: string; monthlyFee: string | number | { toString(): string } } | null;
  /** Üyeye özel aidat; varsa grubun aidatı yerine kullanılır */
  monthlyFee?: string | number | { toString(): string } | null;
};

export type PlannedDue = {
  memberId: string;
  amount: string;
  period: string;
  dueDate: Date;
  description: string;
};

/**
 * Bir dönem için oluşturulacak aidatları belirler.
 * Pasif üyeler, grubu ve sözleşme ücreti olmayanlar, dönem dışında kalanlar ve zaten aidatı olanlar atlanır.
 */
export function planMonthlyDues(
  members: DuesCandidate[],
  period: string,
  alreadyBilled: Set<string>,
  dueDay = DEFAULT_DUE_DAY,
): PlannedDue[] {
  const start = periodStart(period);
  const end = periodEnd(period);
  const dueDate = dueDateFor(period, dueDay);
  const result: PlannedDue[] = [];
  for (const m of members) {
    if (m.status !== "ACTIVE") continue;
    if (!m.group && m.monthlyFee == null) continue;
    if (alreadyBilled.has(m.memberId)) continue;
    if (m.startDate > end) continue;
    if (m.endDate && m.endDate < start) continue;
    const kurus = toKurus(m.monthlyFee ?? m.group!.monthlyFee);
    if (kurus <= 0) continue;
    result.push({
      memberId: m.memberId,
      amount: fromKurus(kurus),
      period,
      dueDate,
      description: m.group ? `${periodLabel(period)} aidatı · ${m.group.name}` : `${periodLabel(period)} aidatı`,
    });
  }
  return result;
}
