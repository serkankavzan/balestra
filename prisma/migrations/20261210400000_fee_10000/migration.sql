-- Serkan 2026-12-10: bu 11 sporcunun sözleşme (aylık aidat) fiyatı 10.000 TL. Açık ve faturası kesilmemiş Aralık 2026 aidatları da 10.000'e çekilir.
CREATE TEMP TABLE fee_list (name TEXT);
INSERT INTO fee_list VALUES ('ADAM YILMAZ'),('BURAK ÖZGER'),('DENİZ SAHRA YEŞİLDAL'),('ELİF NİL TORUN'),('LEYLİ KILAF'),('OĞUZ KALENDER'),
  ('SERRA MEMİŞ'),('KAYRA ŞAHAN'),('ALİN GÜVEN'),('FATİH YAVUZ'),('DEFNE BARUTÇU');
CREATE TEMP TABLE fee_members AS
SELECT m.id FROM "Member" m JOIN fee_list f
  ON upper(translate(regexp_replace(trim(m."firstName" || ' ' || m."lastName"), '\s+', ' ', 'g'), 'çğıiöşüÇĞİIÖŞÜ', 'cgiiosuCGIIOSU'))
   = upper(translate(f.name, 'çğıiöşüÇĞİIÖŞÜ', 'cgiiosuCGIIOSU'));
UPDATE "Member" SET "monthlyFee" = 10000 WHERE id IN (SELECT id FROM fee_members);
UPDATE "Invoice" SET amount = 10000
WHERE "memberId" IN (SELECT id FROM fee_members) AND type = 'AİDAT' AND period = '2026-12' AND status = 'OPEN' AND "lucaExportedAt" IS NULL AND "paidPart" = 0;
DROP TABLE fee_members; DROP TABLE fee_list;
