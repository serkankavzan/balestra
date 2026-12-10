export const EVENT_KINDS = [
  { key: "ANTRENMAN", label: "Antrenman", color: "bg-brand-600" },
  { key: "MUSABAKA", label: "Müsabaka", color: "bg-amber-500" },
  { key: "OZEL_DERS", label: "Özel Ders", color: "bg-violet-600" },
  { key: "TATIL", label: "Tatil / İzin", color: "bg-emerald-600" },
  { key: "DIGER", label: "Diğer", color: "bg-slate-700" },
] as const;

export const kindOf = (k: string) => EVENT_KINDS.find((e) => e.key === k) ?? EVENT_KINDS[4];

const TZ = "Europe/Istanbul";
export const fmtDay = (d: Date) =>
  d.toLocaleDateString("tr-TR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
export const fmtTime = (d: Date) => {
  const t = d.toLocaleTimeString("tr-TR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  return t === "00:00" ? "" : t;
};
export const dayKey = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ });
export const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000);

/** Müsabaka serileri ve takvimdeki renkleri */
export const SERIES = [
  { key: "TEF", label: "TEF", long: "Türkiye Eskrim Federasyonu", color: "bg-red-600", dot: "bg-red-600" },
  { key: "CIRCUIT", label: "Sabre Circuit", long: "U14 & U17 Sabre Circuit", color: "bg-pink-500", dot: "bg-pink-500" },
  { key: "EFC", label: "EFC", long: "Avrupa Eskrim Konfederasyonu", color: "bg-emerald-600", dot: "bg-emerald-600" },
  { key: "FIE", label: "FIE", long: "Uluslararası Eskrim Federasyonu", color: "bg-amber-500", dot: "bg-amber-500" },
] as const;
export const seriesOf = (k: string | null) => SERIES.find((s) => s.key === k);

/** Takvimdeki diğer renkler */
export const CAL_COLORS = {
  ANTRENMAN: "bg-sky-600",
  OZEL_DERS: "bg-violet-600",
  KULUP: "bg-slate-600",
  MUSABAKA: "bg-amber-800",
} as const;

/** "2|18:00|19:30" → { day: 2, start: "18:00", end: "19:30" } */
export function parseSchedule(list: string[]) {
  return list
    .map((s) => {
      const [d, start, end] = s.split("|");
      return { day: Number(d), start: start ?? "", end: end ?? "" };
    })
    .filter((x) => x.day >= 1 && x.day <= 7)
    .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
}

/** Ders programında her grup mavinin bir tonu: GRUP-1 en koyu (lacivert) → GRUP-Y en açık. */
const GROUP_SHADES = ["bg-blue-950", "bg-blue-900", "bg-blue-800", "bg-blue-700", "bg-blue-600", "bg-blue-500", "bg-blue-400"] as const;
const GROUP_ORDER = "1234MNY";
export function groupShade(name: string | null | undefined): string {
  const m = (name ?? "").toLocaleUpperCase("tr").match(/GRUP-?\s*([0-9A-ZİÇŞĞÜÖ])/);
  const i = m ? GROUP_ORDER.indexOf(m[1]) : -1;
  return i >= 0 ? GROUP_SHADES[i] : CAL_COLORS.ANTRENMAN;
}
