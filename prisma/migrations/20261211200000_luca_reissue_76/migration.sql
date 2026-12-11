-- Serkan 2026-12-11: Luca 101'lik partiden yalnızca ilk 25'i (BLS2026000001546–1570) kesti.
-- Kesilmeyen 76 fatura (eski no 1571–1646) tekrar "Kesilecek"e döner ve BLS2026000001588'den başlayarak
-- aynı sırayla yeniden numaralanır (Serkan onayı: "BLS2026000001588 ile başla"). Yedek: arsiv9_invoice_luca.
CREATE TABLE IF NOT EXISTS arsiv9_invoice_luca AS
SELECT id, "lucaNo", "lucaExportedAt", "lucaStatus", "lucaPrevNo" FROM "Invoice"
WHERE "lucaNo" BETWEEN 'BLS2026000001571' AND 'BLS2026000001646';

CREATE TEMP TABLE reissue AS
SELECT id, "lucaNo" AS old_no,
  'BLS2026' || lpad((1587 + row_number() OVER (ORDER BY "lucaNo"))::text, 9, '0') AS new_no
FROM "Invoice"
WHERE "lucaNo" BETWEEN 'BLS2026000001571' AND 'BLS2026000001646';

UPDATE "Invoice" SET "lucaNo" = 'TMP-' || id WHERE id IN (SELECT id FROM reissue);
UPDATE "Invoice" i SET "lucaNo" = r.new_no, "lucaExportedAt" = NULL, "lucaStatus" = 'CUT'
FROM reissue r WHERE i.id = r.id;

DROP TABLE reissue;
