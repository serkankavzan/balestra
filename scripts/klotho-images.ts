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
  "Şort": "KB6542-1_e859572b-b9c4-4f49-8b05-c52e99018888.jpg?crop=region&crop_left=544&crop_top=2890&crop_width=2210&crop_height=2210",
  "Seremoni Beyaz T-shirt": "w5.jpg",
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
  "Komple Kılıç": "Komple-Kilic-1.png",
  "Kılıç Tas": "Adsiz_Tasarim_28.png",
  "Kılıç Pad": "AdsizTasarim_46.png",
  "Kılıç Çektirme": "AdsizTasarim_50.png",
  "Kılıç Sleeve": "AdsizTasarim_38.png",
  "Kılıç Socket": "AdsizTasarim_57.png",
};

export const klothoUrl = (file: string) => `${CDN}${file}${file.includes("?") ? "&" : "?"}width=1000`;
