-- Ankara "GRUP-2" sporcuları GRUP-2 ANK'a taşınır, GRUP-2 silinir (Serkan, 2026-12-09).
UPDATE "Member" m SET "groupId" = (SELECT id FROM "TrainingGroup" t WHERE t."clubId" = g."clubId" AND t.name = 'GRUP-2 ANK')
FROM "TrainingGroup" g
WHERE m."groupId" = g.id AND g.name = 'GRUP-2'
  AND EXISTS (SELECT 1 FROM "TrainingGroup" t WHERE t."clubId" = g."clubId" AND t.name = 'GRUP-2 ANK');
DELETE FROM "TrainingGroup" g WHERE g.name = 'GRUP-2' AND NOT EXISTS (SELECT 1 FROM "Member" m WHERE m."groupId" = g.id);
