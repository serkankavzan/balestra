-- Serkan 2026-12-10 22:31: özel ders paketleri, yapılan/istenen özel dersler, özel ders borç/ödemeleri,
-- market siparişleri ve market/kart ödemeleri demoydu, silinir. Sporcu/veli/antrenör/yönetici, grup dersleri,
-- müsabakalar, takvim ve aidatlar KALIR. Luca'ya aktarılmış (faturası kesilmiş) hiçbir kayıt silinmez.
-- Yedek: arsiv6_* tabloları.

CREATE TABLE IF NOT EXISTS arsiv6_lesson_package AS SELECT * FROM "LessonPackage";
CREATE TABLE IF NOT EXISTS arsiv6_lesson_use AS SELECT * FROM "LessonUse";
CREATE TABLE IF NOT EXISTS arsiv6_coach_slot AS SELECT * FROM "CoachSlot";
CREATE TABLE IF NOT EXISTS arsiv6_invoice AS SELECT * FROM "Invoice";
CREATE TABLE IF NOT EXISTS arsiv6_payment AS SELECT * FROM "Payment";
CREATE TABLE IF NOT EXISTS arsiv6_invoice_part AS SELECT * FROM "InvoicePart";
CREATE TABLE IF NOT EXISTS arsiv6_item_stock AS SELECT * FROM "ItemStock";
CREATE TABLE IF NOT EXISTS arsiv6_notification AS SELECT * FROM "Notification";

-- Silinecek borçlar: özel ders + market (kıyafet/ekipman/ürün siparişi), faturası kesilmemiş olanlar
CREATE TEMP TABLE del_inv AS
  SELECT id FROM "Invoice"
  WHERE ("type" IN ('ÖZEL DERS','KIYAFET','EKİPMAN') OR "itemId" IS NOT NULL)
    AND "lucaNo" IS NULL AND "lucaExportedAt" IS NULL;

-- Silinecek ödemeler: tüm kart ödemeleri (deneme/mock ödeme altyapısı) + yalnızca silinen borçlara bağlı ödemeler
CREATE TEMP TABLE del_pay AS
  SELECT p.id FROM "Payment" p
  WHERE p."method" = 'CARD'
     OR (
       (EXISTS (SELECT 1 FROM "Invoice" i WHERE i."paymentId" = p.id AND i.id IN (SELECT id FROM del_inv))
        OR EXISTS (SELECT 1 FROM "InvoicePart" ip WHERE ip."paymentId" = p.id AND ip."invoiceId" IN (SELECT id FROM del_inv)))
       AND NOT EXISTS (SELECT 1 FROM "Invoice" i WHERE i."paymentId" = p.id AND i.id NOT IN (SELECT id FROM del_inv))
       AND NOT EXISTS (SELECT 1 FROM "InvoicePart" ip WHERE ip."paymentId" = p.id AND ip."invoiceId" NOT IN (SELECT id FROM del_inv))
     );

-- Ödenmiş market siparişlerinin düşülen stoğunu depolara geri koy
INSERT INTO "ItemStock" ("itemId","warehouse","quantity","updatedAt")
SELECT i."itemId", split_part(x, ':', 1), SUM(split_part(x, ':', 2)::int), now()
FROM "Invoice" i, regexp_split_to_table(i."stockNote", ',') AS x
WHERE i.id IN (SELECT id FROM del_inv) AND i."stockApplied" AND i."itemId" IS NOT NULL
  AND i."stockNote" IS NOT NULL AND x LIKE '%:%'
GROUP BY i."itemId", split_part(x, ':', 1)
ON CONFLICT ("itemId","warehouse") DO UPDATE SET "quantity" = "ItemStock"."quantity" + EXCLUDED."quantity", "updatedAt" = now();

-- Kalan (aidat vb.) borçlardan silinen kart ödemelerinin izini kaldır: tekrar açık borç olur
UPDATE "Invoice" SET "status" = 'OPEN', "paidAt" = NULL, "paymentId" = NULL
WHERE "paymentId" IN (SELECT id FROM del_pay) AND id NOT IN (SELECT id FROM del_inv);
DELETE FROM "InvoicePart" WHERE "paymentId" IN (SELECT id FROM del_pay) OR "invoiceId" IN (SELECT id FROM del_inv);
UPDATE "Invoice" i SET "paidPart" = COALESCE((SELECT SUM(ip."amount") FROM "InvoicePart" ip WHERE ip."invoiceId" = i.id), 0)
WHERE i.id NOT IN (SELECT id FROM del_inv);

-- Özel ders paketleri, dersler (yapılan, istenen, onaylı, geçmiş) silinir; gelecekteki boş hoca saatleri kalır
DELETE FROM "CoachSlot" WHERE "memberId" IS NOT NULL OR "status" <> 'OPEN' OR "lessonUseId" IS NOT NULL OR "completedAt" IS NOT NULL OR "startsAt" < now();
DELETE FROM "LessonUse";
DELETE FROM "LessonPackage";

DELETE FROM "Invoice" WHERE id IN (SELECT id FROM del_inv);
DELETE FROM "Payment" WHERE id IN (SELECT id FROM del_pay);

-- Demo sipariş / ders talebi / kart ödemesi bildirimleri
DELETE FROM "Notification" WHERE "kind" IN ('ODEME','SIPARIS','DERS');

DROP TABLE del_inv;
DROP TABLE del_pay;
