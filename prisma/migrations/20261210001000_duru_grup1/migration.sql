-- Duru Kavzan İstanbul GRUP-1'e taşınır, aidatı 0 (ödeme alınmaz); boş kalan eski gruplar silinir (Serkan, 2026-12-09).
UPDATE "Member" m SET "groupId" = g.id, "monthlyFee" = 0, "trainingDays" = ARRAY[2,3,5,6,7]::int[]
FROM "TrainingGroup" g
WHERE g.name = 'GRUP-1 İST' AND g."clubId" = m."clubId" AND m."firstName" = 'DURU' AND m."lastName" = 'KAVZAN';
DELETE FROM "TrainingGroup" g
WHERE NOT EXISTS (SELECT 1 FROM "Member" m WHERE m."groupId" = g.id)
  AND g.name NOT IN (
    SELECT 'GRUP-' || k || ' ' || s FROM unnest(ARRAY['1','2','3','4','M','N','Y']) k, unnest(ARRAY['ANK','İST','İZM']) s);
