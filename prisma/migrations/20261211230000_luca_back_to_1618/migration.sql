-- Serkan 2026-12-11 21:35: 1618 boşmuş; son dosya 1618 Yusuf Kaba ile başlar. 1619–1643 bir geri kaydırılır (1618–1642).
-- Yedek: arsiv12_invoice_luca.
CREATE TABLE IF NOT EXISTS arsiv12_invoice_luca AS
SELECT id, "lucaNo", "lucaExportedAt" FROM "Invoice" WHERE "lucaNo" BETWEEN 'BLS2026000001619' AND 'BLS2026000001643';

UPDATE "Invoice" SET "lucaNo" = 'TMP-' || "lucaNo" WHERE "lucaNo" BETWEEN 'BLS2026000001619' AND 'BLS2026000001643';
UPDATE "Invoice" SET "lucaNo" = 'BLS2026' || lpad((substring("lucaNo" FROM 12)::int - 1)::text, 9, '0') WHERE "lucaNo" LIKE 'TMP-BLS2026%';
