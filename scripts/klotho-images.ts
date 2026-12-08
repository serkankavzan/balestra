/**
 * Market ürün görselleri: Klotho Fencing mağazasından (klothofencing.com, Serkan'ın onayıyla).
 * Ekipman ve genel kıyafet: USA mağazası; BF/Balestra kıyafetleri: Club Partnerships > Balestra Academy.
 */
const CDN = "https://cdn.shopify.com/s/files/1/0738/0674/1700/files/";

export const KLOTHO_IMAGES: Record<string, string> = {
  // Kıyafet (Balestra Academy koleksiyonu)
  "Eşofman Takım": "444_1_d1d368ae-1b32-4420-9a1f-c009cfedf364.jpg",
  "Eşofman Üst": "v_2_9c7853ec-a06c-4a6d-8b04-da65d0e8960d.jpg",
  "Eşofman Alt": "444_1_d1d368ae-1b32-4420-9a1f-c009cfedf364.jpg",
  "Old Style Sweat": "KB651-1_beb3dbba-d6ca-4535-980b-d69623ba5994.jpg",
  "BF Beyaz T-shirt": "w5.jpg",
  "BF Lacivert T-shirt": "mavi_1_5bc7cd56-205a-4ca3-b789-705794c82c2c.jpg",
  // Ekipman (USA mağazası)
  "350 Nw Eskrim Elbisesi Takım": "M2420-350-NEWTON-ESKRIM-red-1tr.jpg",
  "350 Nw Eskrim Ceket": "Adsiztasarim_14.png",
  "350 Nw Eskrim Pantolon": "Adsiztasarim_17.png",
  "350 Nw Eskrim Plastron": "Adsiztasarim_15.png",
  "800 Nw FIE Eskrim Elbisesi Takım": "M2460-800-NEWTON-ESKRIM-1_1.jpg",
  "800 Nw FIE Eskrim Ceket": "Adsiz_A4_1_17886a25-20b9-4cf8-8c88-7a038ac6b5ff.png",
  "800 Nw FIE Eskrim Pantolon": "Adsiz_A4_3_4a96edac-efbf-4720-bd36-be1716c9ed85.png",
  "800 Nw FIE Eskrim Plastron": "Adsiz_A4_2_ccf73e3c-006e-4abd-9d49-0a3d5cef852e.png",
  "Vücut Kordonu": "Adsiz_Tasarim.png",
  "Kafa Kordonu": "Adsiz_Tasarim_67.png",
  "Çorap": "Gemini_Generated_Image_pop6n2pop6n2pop6.jpg",
  "Inox Lame Elektrikli Ceket": "M2625-_KILIC-CEKET-2.jpg",
};

export const klothoUrl = (file: string) => `${CDN}${file}?width=1000`;
