-- Eski sistemden aktarılan, ödenmemiş Ocak 2027 aidatları kaldırılır; aidat tuşuyla sözleşme ücretinden yeniden yazılacak (Serkan, 2026-12-09).
DELETE FROM "Invoice"
WHERE type = 'AİDAT' AND period = '2027-01' AND "externalId" IS NOT NULL
  AND status IN ('OPEN', 'CANCELLED') AND "paymentId" IS NULL;
