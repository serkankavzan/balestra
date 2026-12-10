-- Serkan 2026-12-10: "ARALIK 2026 AİDAT" borçları yanlışlıkla HARCIRAH türüyle yazılmıştı; AİDAT yapılır (Luca BLS2026000001535-543).
UPDATE "Invoice" i SET
  type = 'AİDAT',
  description = 'Aralık 2026 aidatı',
  period = CASE WHEN EXISTS (SELECT 1 FROM "Invoice" x WHERE x."memberId" = i."memberId" AND x.period = '2026-12' AND x.id <> i.id) THEN i.period ELSE '2026-12' END
WHERE i.type = 'HARCIRAH' AND (i.description ILIKE '%AİDAT%' OR i.description ILIKE '%AIDAT%');
