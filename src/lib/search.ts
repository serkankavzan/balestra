import { nameKey } from "@/lib/tc";

/**
 * Ad arama (Serkan 2026-12-11): Türkçe harf/büyük-küçük farkı yok sayılır (ı/i/İ, ş/s, ğ/g, ü/u, ö/o, ç/c);
 * yazılan her kelime, sırası fark etmeksizin metnin içinde geçmeli ("rüzgar ayaz" = "ayaz rüz").
 */
export function matchesQuery(text: string, query: string) {
  const hay = nameKey(text);
  const words = nameKey(query).split(" ").filter(Boolean);
  return words.every((w) => hay.includes(w));
}
