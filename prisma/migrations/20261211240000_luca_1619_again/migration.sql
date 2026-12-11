-- Serkan 2026-12-11 21:55: 1618 Luca'da başka yerde kullanılmış; son dosya (Yusuf Kaba ile başlayan 25 fatura) 1619–1643 olur.
-- Yedek: arsiv13_invoice_luca.
CREATE TABLE IF NOT EXISTS arsiv13_invoice_luca AS
SELECT id, "lucaNo", "lucaExportedAt" FROM "Invoice" WHERE "lucaNo" BETWEEN 'BLS2026000001618' AND 'BLS2026000001642';

UPDATE "Invoice" SET "lucaNo" = 'TMP-' || "lucaNo" WHERE "lucaNo" BETWEEN 'BLS2026000001618' AND 'BLS2026000001642';
UPDATE "Invoice" SET "lucaNo" = 'BLS2026' || lpad((substring("lucaNo" FROM 12)::int + 1)::text, 9, '0') WHERE "lucaNo" LIKE 'TMP-BLS2026%';
