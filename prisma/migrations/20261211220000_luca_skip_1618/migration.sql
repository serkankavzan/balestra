-- Serkan 2026-12-11 21:16: BLS2026000001618 Luca'da zaten var; son Excel 1619'dan başlamalı.
-- 1618 ve sonrası numaralı gönderilmiş faturalar bir kaydırılır (sondan başa, çakışma olmasın). Yedek: arsiv11_invoice_luca.
CREATE TABLE IF NOT EXISTS arsiv11_invoice_luca AS
SELECT id, "lucaNo", "lucaExportedAt" FROM "Invoice" WHERE "lucaNo" >= 'BLS2026000001618' AND "lucaNo" LIKE 'BLS2026%';

UPDATE "Invoice" SET "lucaNo" = 'TMP-' || "lucaNo" WHERE "lucaNo" >= 'BLS2026000001618' AND "lucaNo" LIKE 'BLS2026%';
UPDATE "Invoice" SET "lucaNo" = 'BLS2026' || lpad((substring("lucaNo" FROM 12)::int + 1)::text, 9, '0') WHERE "lucaNo" LIKE 'TMP-BLS2026%';
