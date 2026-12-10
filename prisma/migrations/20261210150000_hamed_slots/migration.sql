-- Serkan 2026-12-10: Hamed hoca için 4 haftalık boş özel ders saatleri (30 dk), 11.12.2026 – 07.01.2027.
-- Hafta içi 17:00–20:00, hafta sonu 15:00–17:00 (İstanbul saati).
INSERT INTO "CoachSlot" (id, "coachId", "startsAt", "durationMin", status, "createdAt")
SELECT 'c' || substr(md5(random()::text || clock_timestamp()::text || c.id || t::text), 1, 24),
       c.id, ((t AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'UTC'), 30, 'OPEN', now()
FROM "Coach" c
CROSS JOIN generate_series(TIMESTAMP '2026-12-11 00:00', TIMESTAMP '2027-01-07 23:30', INTERVAL '30 minutes') AS t
WHERE c.name ILIKE 'Hamed%'
  AND (
    (EXTRACT(ISODOW FROM t) BETWEEN 1 AND 5 AND t::time >= TIME '17:00' AND t::time < TIME '20:00')
    OR (EXTRACT(ISODOW FROM t) IN (6, 7) AND t::time >= TIME '15:00' AND t::time < TIME '17:00')
  )
ON CONFLICT ("coachId", "startsAt") DO NOTHING;
