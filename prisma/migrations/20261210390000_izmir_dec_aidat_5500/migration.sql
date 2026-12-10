-- Serkan 2026-12-10: İzmir şubesinin Aralık 2026 aidatları 5.500 TL.
-- Var olan (faturası kesilmemiş, açık) Aralık aidatları 5.500'e çekilir; aidatı olmayan aktif İzmir sporcularına 5.500 TL Aralık aidatı yazılır.
-- Anlaşılan aidatı 0 olan (burslu) sporculara yazılmaz. Sporcuların aylık aidat tutarı (sonraki aylar) değişmez.
UPDATE "Invoice" i SET amount = 5500
FROM "Member" m JOIN "Branch" b ON b.id = m."branchId"
WHERE i."memberId" = m.id AND b.name ILIKE 'İzmir%' AND i.type = 'AİDAT' AND i.period = '2026-12'
  AND i.status = 'OPEN' AND i."lucaExportedAt" IS NULL;

INSERT INTO "Invoice" (id, "clubId", "memberId", type, description, amount, "dueDate", period, status)
SELECT 'izm1226' || substr(md5(m.id), 1, 18), m."clubId", m.id, 'AİDAT', 'Aralık 2026 aidatı', 5500, DATE '2026-12-05', '2026-12', 'OPEN'
FROM "Member" m JOIN "Branch" b ON b.id = m."branchId"
WHERE b.name ILIKE 'İzmir%' AND m.status = 'ACTIVE' AND (m."monthlyFee" IS NULL OR m."monthlyFee" > 0)
  AND NOT EXISTS (SELECT 1 FROM "Invoice" x WHERE x."memberId" = m.id AND x.type = 'AİDAT' AND x.period = '2026-12' AND x.status <> 'CANCELLED');
