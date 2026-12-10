export const DAYS = [
  { n: 1, short: "Pzt", long: "Pazartesi" },
  { n: 2, short: "Sal", long: "Salı" },
  { n: 3, short: "Çar", long: "Çarşamba" },
  { n: 4, short: "Per", long: "Perşembe" },
  { n: 5, short: "Cum", long: "Cuma" },
  { n: 6, short: "Cmt", long: "Cumartesi" },
  { n: 7, short: "Paz", long: "Pazar" },
] as const;

export const DOC_KINDS = [
  { key: "SOZLESME", label: "Sözleşme" },
  { key: "VELI_KIMLIK", label: "Veli kimliği" },
  { key: "SPORCU_KIMLIK", label: "Sporcu kimliği" },
  { key: "LISANS", label: "Sporcu lisansı" },
  { key: "ARAC", label: "Maça gidilen araç" },
  { key: "RUHSAT", label: "Araç ruhsatı" },
  { key: "FOTO", label: "Sporcu fotoğrafı" },
  { key: "SAGLIK", label: "Sağlık raporu" },
  { key: "DIGER", label: "Diğer" },
] as const;

/** Velinin Profil'den yüklemesi istenen belgeler (Serkan 2026-12-10); kimlik ve lisansın ön yüzü yeterli. */
export const PARENT_DOCS = [
  { key: "VELI_KIMLIK", label: "Veli kimliği", hint: "Ön yüzünün fotoğrafı" },
  { key: "SPORCU_KIMLIK", label: "Sporcu kimliği", hint: "Ön yüzünün fotoğrafı" },
  { key: "LISANS", label: "Sporcu lisansı", hint: "Ön yüzünün fotoğrafı" },
  { key: "ARAC", label: "Maça gidilen araç", hint: "Aracın fotoğrafı" },
  { key: "RUHSAT", label: "Araç ruhsatı", hint: "Ruhsatın fotoğrafı" },
  { key: "FOTO", label: "Sporcu fotoğrafı", hint: "Yüzü net görünen bir fotoğraf" },
  { key: "SAGLIK", label: "Sağlık raporu", hint: "Fotoğraf veya PDF" },
] as const;
export const docKindLabel = (k: string) => DOC_KINDS.find((d) => d.key === k)?.label ?? "Belge";

export const MAX_DOC_BYTES = 4 * 1024 * 1024;
export const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

/** Türkiye saatine göre bugünün tarihi, DB'deki @db.Date ile karşılaştırılabilir (UTC gece yarısı). */
export function todayTR(now = new Date()): Date {
  return new Date(now.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }) + "T00:00:00Z");
}

/** 1=Pazartesi … 7=Pazar */
export const isoDay = (d: Date) => ((d.getUTCDay() + 6) % 7) + 1;

/** Verilen günün haftasının pazartesisi (UTC gece yarısı). */
export function weekStart(d: Date): Date {
  return new Date(d.getTime() - (isoDay(d) - 1) * 86_400_000);
}

export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

export const daysLabel = (days: number[]) =>
  days.length ? DAYS.filter((d) => days.includes(d.n)).map((d) => d.long).join(", ") : "Belirtilmemiş";

export function parseDateInput(v: FormDataEntryValue | null): Date | null {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + "T00:00:00Z") : null;
}
