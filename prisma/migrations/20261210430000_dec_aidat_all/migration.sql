-- Serkan 2026-12-10: Aralık 2026 aidatı tüm aktif sporculara yazılır (İzmir'e zaten yazıldı). Tutar: sözleşme ücreti, yoksa grup ücreti; 0 TL olanlara yazılmaz.
INSERT INTO "Invoice" (id, "clubId", "memberId", type, description, amount, "dueDate", period, status)
SELECT 'dec1226' || substr(md5(m.id), 1, 18), m."clubId", m.id, 'AİDAT',
       'Aralık 2026 aidatı' || COALESCE(' · ' || g.name, ''),
       COALESCE(m."monthlyFee", g."monthlyFee"), DATE '2026-12-05', '2026-12', 'OPEN'
FROM "Member" m LEFT JOIN "TrainingGroup" g ON g.id = m."groupId"
WHERE m.status = 'ACTIVE'
  AND COALESCE(m."monthlyFee", g."monthlyFee") > 0
  AND m."startDate" < DATE '2027-01-01'
  AND (m."endDate" IS NULL OR m."endDate" >= DATE '2026-12-01')
  AND NOT EXISTS (SELECT 1 FROM "Invoice" x WHERE x."memberId" = m.id AND x.type = 'AİDAT' AND x.period = '2026-12' AND x.status <> 'CANCELLED');
-- Elle "bekleyen"e alınmış olanlar LATER olarak işaretlenir (otomatik "kesilecek" kuralı onlara uygulanmaz).
