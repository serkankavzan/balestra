/**
 * Velilerden tahsil edilebilecek kalemler. Yalnızca bu 5 tür ve açılış için "Geçmişe Ait Borç" kullanılır.
 * Fiyatlar panelde "Fiyat Listesi" sayfasından girilir.
 */
export const CATEGORIES = [
  { key: "AIDAT", type: "AİDAT", label: "Aidat", hint: "Ocak–Aralık, her ay başı otomatik", color: "blue" },
  { key: "HARCIRAH", type: "HARCIRAH", label: "Harcırah", hint: "Gidilecek müsabaka adıyla", color: "amber" },
  { key: "OZEL_DERS", type: "ÖZEL DERS", label: "Özel Ders", hint: "10'lu veya 20'li paket", color: "violet" },
  { key: "KIYAFET", type: "KIYAFET", label: "Kıyafet", hint: "Eşofman, tişört, sweat…", color: "teal" },
  { key: "EKIPMAN", type: "EKİPMAN", label: "Ekipman", hint: "Elbise, maske, kordon…", color: "slate" },
  { key: "GECMIS", type: "GEÇMİŞ BORÇ", label: "Geçmişe Ait Borç", hint: "1 Ocak 2027 öncesi toplam borç", color: "red" },
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]["key"];

export const OTHER_ITEM = "Diğer (elle yaz)";

export const DEFAULT_ITEMS: Record<CategoryKey, string[]> = {
  AIDAT: [],
  HARCIRAH: [],
  OZEL_DERS: ["10'lu Paket", "20'li Paket"],
  KIYAFET: [
    "Eşofman Takım", "Eşofman Alt", "Eşofman Üst", "Old Style Sweat", "Şort",
    "Seremoni Beyaz T-shirt", "Seremoni Mavi T-shirt", "BF Beyaz T-shirt", "BF Lacivert T-shirt",
    "BF Hoodie", "BF Şapka", "BF Kolej Ceketi", OTHER_ITEM,
  ],
  GECMIS: [],
  EKIPMAN: [
    "350 Nw Eskrim Elbisesi Takım", "350 Nw Eskrim Ceket", "350 Nw Eskrim Pantolon", "350 Nw Eskrim Plastron",
    "800 Nw FIE Eskrim Elbisesi Takım", "800 Nw FIE Eskrim Ceket", "800 Nw FIE Eskrim Pantolon", "800 Nw FIE Eskrim Plastron",
    "Vücut Kordonu", "Kafa Kordonu", "Maske FIE", "Eldiven FIE", "Maske 350 Nw", "Eldiven non-FIE",
    "Çorap", "Eskrim Ayakkabısı", "Kılıç Kılıfı", "Tekerlekli Çanta", "Tekerleksiz Çanta", "Inox Lame Elektrikli Ceket",
    "Komple Kılıç", "Kılıç Blade", "Kılıç Tas", "Kılıç Pad", "Kılıç Çektirme", "Kılıç Sleeve", "Kılıç Socket",
  ],
};

export function categoryOf(key: string) {
  return CATEGORIES.find((c) => c.key === key);
}

/** Borç açıklaması: "Kıyafet · BF Hoodie ×2", "Harcırah · Türkiye Şampiyonası" */
export function chargeDescription(opts: { category: CategoryKey; item?: string; text?: string; quantity?: number }) {
  const cat = categoryOf(opts.category)!;
  const name = opts.item === OTHER_ITEM || !opts.item ? opts.text?.trim() : opts.item;
  const qty = opts.quantity && opts.quantity > 1 ? ` ×${opts.quantity}` : "";
  return [cat.label, name ? `${name}${qty}` : null].filter(Boolean).join(" · ");
}

/** Velilerin Market'ten satın alabileceği kategoriler. */
export const MARKET_CATEGORIES: CategoryKey[] = ["KIYAFET", "EKIPMAN", "OZEL_DERS"];

export const CATEGORY_ICON: Record<CategoryKey, "calendar" | "trip" | "lesson" | "shirt" | "sword" | "history"> = {
  AIDAT: "calendar",
  HARCIRAH: "trip",
  OZEL_DERS: "lesson",
  KIYAFET: "shirt",
  EKIPMAN: "sword",
  GECMIS: "history",
};
