# Balestra

Balestra Spor Kulübü için yönetim paneli ve veli uygulaması.

- **Yönetim paneli (`/panel`)**: üyeler, veliler, aylık aidat oluşturma, borç ekleme, nakit/havale ile ödendi işaretleme, gecikmiş ödemeler.
- **Veli uygulaması (`/veli`)**: telefona eklenebilen (PWA) mobil ekran. Veli çocuklarının borçlarını görür, seçer ve kartla öder; ödeme geçmişini görür.
- **Online ödeme**: iyzico Ortak Ödeme Sayfası. Geliştirmede `PAYMENT_PROVIDER=mock` ile gerçek kart çekmeyen test sayfası kullanılır.

## Kurulum

Gerekenler: Node.js 22+, PostgreSQL 14+.

```bash
cp .env.example .env        # DATABASE_URL vb. düzenleyin
npm install
npm run db:deploy           # tabloları oluşturur
npm run db:seed             # deneme verisi (gerçek üye verisi yok)
npm run dev                 # http://localhost:3000
```

Deneme hesapları (seed): `yonetici@balestra.test` / `Balestra2026!` ve `veli@balestra.test` / `Veli2026!`.
Canlıya çıkmadan önce bu hesapları silin veya `SEED_ADMIN_PASSWORD` ile farklı şifre verin.

## Komutlar

| Komut | Ne yapar |
| --- | --- |
| `npm run dev` | Geliştirme sunucusu |
| `npm run build && npm start` | Üretim derlemesi |
| `npm test` | Birim testleri (aidat hesapları, iyzico imzası) |
| `npm run typecheck` | TypeScript kontrolü |
| `npm run db:migrate` | Şema değişikliğinden sonra yeni migration |

## iyzico'ya geçiş

1. iyzico üye işyeri başvurusu yapın, sandbox ve canlı API anahtarlarını alın.
2. `.env`: `PAYMENT_PROVIDER=iyzico`, `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL` (sandbox: `https://sandbox-api.iyzipay.com`, canlı: `https://api.iyzipay.com`).
3. `APP_URL` dışarıdan erişilebilir adres olmalı; iyzico dönüşü `APP_URL/api/odeme/donus` adresine gelir.
4. Ödeme sonucu tarayıcıdan gelen bilgiye değil, sunucudan iyzico'ya yapılan sorguya göre kesinleşir.

## Yayına alma (Vercel + Neon)

1. Vercel'de GitHub ile giriş yapın, **Add New → Project** ile bu repoyu içe aktarın.
2. **Environment Variables**: `ADMIN_EMAIL`, `ADMIN_PASSWORD` (en az 10 karakter; ilk yönetici hesabı), `PAYMENT_PROVIDER=mock`.
3. Projede **Storage → Create Database → Neon**, bölge **Frankfurt (aws-eu-central-1)**, projeye bağlayın. `DATABASE_URL` otomatik eklenir.
4. **Deployments → Redeploy**. Derleme sırasında tablolar oluşturulur ve yönetici açılır (`vercel-build`).
5. Yönetici olarak girip **Veri aktarımı** sayfasından ClubON dosyasını yükleyin.

Uygulama `fra1` (Frankfurt) bölgesinde çalışır (`vercel.json`).

## Yapı

```
prisma/schema.prisma        veri modeli (kulüp, şube, grup, üye, veli, borç, ödeme)
src/lib/billing.ts          aidat/gecikme/tutar hesapları (test edilir)
src/lib/payments/           ödeme sağlayıcıları (mock, iyzico) ve ödeme servisi
src/app/panel/              yönetim paneli
src/app/veli/               veli uygulaması
src/app/api/odeme/donus     ödeme sağlayıcı dönüşü
```

## Yol haritası

Sonraki adımlar: ders takvimi ve antrenör yoklaması, özel ders kredileri, evrak takibi, SMS/WhatsApp hatırlatma, raporlar, ClubON'dan Excel ile veri aktarımı, AI asistanı.
