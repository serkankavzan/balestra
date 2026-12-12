import { db } from "@/lib/db";

/** KVKK aydınlatma ve açık rıza metni (Serkan 2026-12-12). Metin değişirse sürümü artırın; veliler yeniden onaylar. */
export const KVKK_VERSION = "v1-2026-12";

export const KVKK_TITLE = "Kişisel Verilerin Korunması (KVKK) Aydınlatma ve Açık Rıza Metni";

export function kvkkText(member: string, parent: string) {
  return `Veri sorumlusu: Balestra Spor Hizmetleri A.Ş. (Balestra Spor Kulübü)

Ben, ${parent}, velisi olduğum sporcu ${member} adına bu uygulamaya girdiğim; kendi ve sporcunun kimlik bilgileri, kimlik/ehliyet/ruhsat/poliçe görüntüleri, lisans bilgileri, fotoğraf, sağlık raporu, iletişim ve adres bilgileri, seyahat ve bilet bilgileri gibi kişisel verilerin 6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında işlenmesine ilişkin aşağıdaki bilgilendirmeyi okudum.

1. İşleme amacı: Sporcu lisansı ve vize işlemleri, müsabaka kayıtları, kamp ve müsabakalara ulaşım/konaklama, antrenman ve kulüp üyeliği işlemleri, aidat ve fatura işlemleri ile acil durumlarda iletişim.

2. Paylaşılacağı yerler: Bu bilgiler YALNIZCA şu kurumlarla, yukarıdaki amaçlarla sınırlı olarak paylaşılabilir:
• Türkiye Eskrim Federasyonu,
• T.C. Gençlik ve Spor Bakanlığı ve Spor Hizmetleri Genel Müdürlüğü,
• Gençlik ve Spor İl Müdürlükleri (Spor İl Müdürlüğü),
• Belediyeler,
• Müsabaka ve kampların yapıldığı yerlerdeki yetkili devlet kurum ve kuruluşları.
Bu kurumların söz konusu bilgileri talep etme ve alma yetkisi bulunmaktadır. Bilgiler bunlar dışında hiçbir kişi, şirket ya da kurumla paylaşılmaz, satılmaz, reklam amacıyla kullanılmaz.

3. Saklama: Veriler kulüp üyeliği süresince ve ilgili mevzuatın öngördüğü süreler boyunca güvenli ortamda saklanır, süre bitince silinir veya anonim hâle getirilir.

4. Haklarım: KVKK'nın 11. maddesi uyarınca verilerimin işlenip işlenmediğini öğrenme, bilgi talep etme, düzeltilmesini veya silinmesini isteme, işlemeye itiraz etme haklarım olduğunu; bu haklar için kulübe yazılı olarak başvurabileceğimi biliyorum.

Bu metni okudum, anladım. Kendi ve velisi olduğum sporcunun kişisel verilerinin yukarıda belirtilen amaçlarla işlenmesine ve yalnızca belirtilen kurumlarla paylaşılmasına açık rıza veriyorum.`;
}

/** Bu velinin bu sporcu için güncel sürümü onaylayıp onaylamadığı. */
export async function hasKvkk(userId: string, memberId: string) {
  return Boolean(await db.kvkkConsent.findFirst({ where: { userId, memberId, version: KVKK_VERSION }, select: { id: true } }));
}
