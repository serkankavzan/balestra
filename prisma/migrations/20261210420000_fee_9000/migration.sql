-- Serkan 2026-12-10: bu 10 sporcunun sözleşme (aylık aidat) fiyatı 9.000 TL. Açık ve faturası kesilmemiş Aralık 2026 aidatları da 9.000.e çekilir.
CREATE TEMP TABLE fee_list (name TEXT);
INSERT INTO fee_list VALUES ('BEGÜM BEYAZAY'),('BURAK BEYAZAY'),('DERİN MİNA ÇELİK'),('EGE GÜNKUT'),('ELİF BEREN MACUN'),('EREN ERGÜVEN'),
  ('KAAN LÜTFİ SATICI'),('NEHİR YALDIZ'),('RÜZGAR DENİZ BAŞIMOĞLU'),('RÜZGAR KÜÇÜK');
CREATE TEMP TABLE fee_members AS
SELECT m.id FROM "Member" m JOIN fee_list f
  ON upper(translate(regexp_replace(trim(m."firstName" || ' ' || m."lastName"), '\s+', ' ', 'g'), 'çğıiöşüÇĞİIÖŞÜ', 'cgiiosuCGIIOSU'))
   = upper(translate(f.name, 'çğıiöşüÇĞİIÖŞÜ', 'cgiiosuCGIIOSU'));
UPDATE "Member" SET "monthlyFee" = 9000 WHERE id IN (SELECT id FROM fee_members);
UPDATE "Invoice" SET amount = 9000
WHERE "memberId" IN (SELECT id FROM fee_members) AND type = 'AİDAT' AND period = '2026-12' AND status = 'OPEN' AND "lucaExportedAt" IS NULL AND "paidPart" = 0;
DROP TABLE fee_members; DROP TABLE fee_list;
