-- Serkan 2026-12-11 21:05: Luca kendi sırasıyla numara veriyor, bizim atladığımız numaraları (1607, 1623) atlamıyor.
-- 1. dosya (bizde 1588–1613, 1607 yok, 25 fatura) Luca'da 1588–1612 olarak kesildi.
-- 2. dosya (bizde 1614–1639, 1623 yok) Luca'da yalnızca ilk 5'i kesildi: 1613 Eylül Karya Ceylan … 1617 Kaan Önel;
-- 6. satır Kaan Lütfi Satıcı'nın TC'si geçersiz olduğu için Luca orada durdu. Kalan 20 + gönderilmemiş 24 Kesilecek'e döner.
-- Yedek: arsiv10_invoice_luca.
CREATE TABLE IF NOT EXISTS arsiv10_invoice_luca AS
SELECT id, "lucaNo", "lucaExportedAt", "lucaStatus", "lucaPrevNo" FROM "Invoice"
WHERE "lucaNo" BETWEEN 'BLS2026000001588' AND 'BLS2026000001663';

CREATE TEMP TABLE f1 AS
SELECT id, 'BLS2026' || lpad((1587 + row_number() OVER (ORDER BY "lucaNo"))::text, 9, '0') AS new_no
FROM "Invoice" WHERE "lucaExportedAt" IS NOT NULL AND "lucaNo" BETWEEN 'BLS2026000001588' AND 'BLS2026000001613';

CREATE TEMP TABLE f2 AS
SELECT id, row_number() OVER (ORDER BY "lucaNo") AS rn
FROM "Invoice" WHERE "lucaExportedAt" IS NOT NULL AND "lucaNo" BETWEEN 'BLS2026000001614' AND 'BLS2026000001639';

-- Önce tüm etkilenen numaraları geçici değere al (unique çakışması olmasın)
UPDATE "Invoice" SET "lucaNo" = 'TMP-' || id WHERE "lucaNo" BETWEEN 'BLS2026000001588' AND 'BLS2026000001663';

UPDATE "Invoice" i SET "lucaNo" = f1.new_no FROM f1 WHERE i.id = f1.id;
UPDATE "Invoice" i SET "lucaNo" = 'BLS2026' || lpad((1612 + f2.rn)::text, 9, '0') FROM f2 WHERE i.id = f2.id AND f2.rn <= 5;
UPDATE "Invoice" i SET "lucaNo" = NULL, "lucaExportedAt" = NULL, "lucaStatus" = 'CUT' FROM f2 WHERE i.id = f2.id AND f2.rn > 5;
-- Gönderilmemiş (24) ve Kesilmeyecek'teki (Adam / Orhan Yılmaz) ayrılmış numaralar bırakılır
UPDATE "Invoice" SET "lucaNo" = NULL WHERE "lucaNo" LIKE 'TMP-%';

DROP TABLE f1;
DROP TABLE f2;
