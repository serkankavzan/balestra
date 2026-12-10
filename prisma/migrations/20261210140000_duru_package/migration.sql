-- Serkan 2026-12-10: Duru Kavzan için ödenmiş sayılan 10'lu özel ders paketi (veli tarafı testi). Borç yazılmaz.
INSERT INTO "LessonPackage" (id, "clubId", "memberId", name, total, "createdAt")
SELECT 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 24), m."clubId", m.id, '10 Derslik Özel Ders Paketi', 10, now()
FROM "Member" m
WHERE upper(m."firstName") = 'DURU' AND upper(m."lastName") = 'KAVZAN'
  AND NOT EXISTS (SELECT 1 FROM "LessonPackage" p WHERE p."memberId" = m.id);
