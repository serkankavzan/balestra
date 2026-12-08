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
