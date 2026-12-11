/**
 * Elle girilen metinler "Her Kelimenin Baş Harfi Büyük" kaydedilir (Serkan 2026-12-11).
 * Türkçe harf kuralı (i→İ, I→ı). Rakam içeren parçalar (No:5, 5/B, D:3) ve bilinen kısaltmalar olduğu gibi kalır.
 */
const KEEP = new Set(["TC", "T.C.", "FIE", "TEF", "EFC", "ODTÜ", "AŞ", "A.Ş.", "SK", "GSK", "PTT", "TOKİ", "İTÜ", "KKTC", "ABD", "USA", "UK", "BLS", "AVM", "MYO", "TED", "ODTU"]);

function word(w: string): string {
  if (!w || /\d/.test(w) || /@|:\/\//.test(w)) return w;
  const bare = w.replace(/^[^\p{L}]+|[^\p{L}.]+$/gu, "");
  if (KEEP.has(bare.toLocaleUpperCase("tr-TR"))) return w.replace(bare, bare.toLocaleUpperCase("tr-TR"));
  return w
    .split("-")
    .map((part) => {
      const lower = part.toLocaleLowerCase("tr-TR");
      const i = lower.search(/\p{L}/u);
      return i < 0 ? lower : lower.slice(0, i) + lower.charAt(i).toLocaleUpperCase("tr-TR") + lower.slice(i + 1);
    })
    .join("-");
}

export function titleTR(s: string): string;
export function titleTR(s: string | null | undefined): string | null | undefined;
export function titleTR(s: string | null | undefined) {
  if (typeof s !== "string") return s;
  return s.replace(/\s+/g, " ").trim().split(" ").map(word).join(" ");
}

/** Hangi tabloda hangi alanlar düzeltilir (e-posta, telefon, TC, kod vb. ASLA). */
export const TITLE_FIELDS = {
  member: ["firstName", "lastName", "school", "address", "workAddress", "motherName", "fatherName", "emergencyName", "emergencyRelation"],
  user: ["name"],
  coach: ["name"],
  payment: ["payerName"],
} as const;

/** create/update verisindeki bu alanları dönüştürür (string ya da { set: string }). */
export function titleData<T>(data: T, fields: readonly string[]): T {
  if (!data || typeof data !== "object") return data;
  const d = { ...(data as Record<string, unknown>) };
  for (const f of fields) {
    const v = d[f];
    if (typeof v === "string") d[f] = titleTR(v);
    else if (v && typeof v === "object" && typeof (v as { set?: unknown }).set === "string") d[f] = { set: titleTR((v as { set: string }).set) };
  }
  return d as T;
}
