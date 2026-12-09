-- Kartal Demirçapar İstanbul Grup M'ye taşınır (Serkan, 2026-12-09).
UPDATE "Member" m SET "groupId" = gm.id, "trainingDays" = ARRAY[6,7]::int[]
FROM "TrainingGroup" gm
WHERE gm.name = 'GRUP-M İST' AND gm."clubId" = m."clubId"
  AND m."firstName" = 'KARTAL' AND m."lastName" = 'DEMİRÇAPAR';
