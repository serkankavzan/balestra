/** Hoca takvim renkleri. Yönetici hoca sayfasından seçer; seçilmemişse sırayla atanır. */
export const COACH_COLORS = [
  { key: "mor", label: "Mor", hex: "#7c3aed" },
  { key: "mavi", label: "Mavi", hex: "#2563eb" },
  { key: "yesil", label: "Yeşil", hex: "#059669" },
  { key: "turuncu", label: "Turuncu", hex: "#ea580c" },
  { key: "pembe", label: "Pembe", hex: "#db2777" },
  { key: "turkuaz", label: "Turkuaz", hex: "#0891b2" },
  { key: "kirmizi", label: "Kırmızı", hex: "#dc2626" },
  { key: "sari", label: "Hardal", hex: "#ca8a04" },
  { key: "lacivert", label: "Lacivert", hex: "#1e3a8a" },
  { key: "kahve", label: "Kahve", hex: "#92400e" },
] as const;

export function coachColor(coach: { id: string; color: string | null }): string {
  const picked = COACH_COLORS.find((c) => c.key === coach.color);
  if (picked) return picked.hex;
  let h = 0;
  for (const ch of coach.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COACH_COLORS[h % COACH_COLORS.length].hex;
}

/** Hocanın fotoğraf adresi (yoksa null). */
export const coachPhotoUrl = (c: { id: string; photoVersion: number }) => (c.photoVersion > 0 ? `/api/hoca-foto/${c.id}?v=${c.photoVersion}` : null);

/** "Ahmet Yılmaz" → "AY" */
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toLocaleUpperCase("tr-TR");
