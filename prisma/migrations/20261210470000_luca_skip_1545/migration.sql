-- Serkan 2026-12-10: Luca BLS2026000001545 numarasını kabul etmiyor. 1545 ve sonrası numaralar bir kaydırılır (1545→1546 ...).
UPDATE "Invoice" SET "lucaNo" = 'TMP' || "lucaNo" WHERE "lucaNo" >= 'BLS2026000001545' AND "lucaNo" LIKE 'BLS2026%';
UPDATE "Invoice" SET "lucaNo" = 'BLS2026' || lpad((substr("lucaNo", 11)::bigint + 1)::text, 9, '0')
WHERE "lucaNo" LIKE 'TMPBLS2026%';
