-- İstanbul ders programı (Serkan'ın gönderdiği tablo, 2026-12-09)
UPDATE "TrainingGroup" g SET schedule = ARRAY['2|19:00|20:30','3|19:00|20:30','5|19:00|20:30','6|16:00|17:30','7|16:00|17:30']::text[] FROM "Branch" b WHERE b.id = g."branchId" AND b.name LIKE 'İstanbul%' AND g.name = 'GRUP-1 İST';
UPDATE "Member" m SET "trainingDays" = ARRAY[2,3,5,6,7]::int[] FROM "TrainingGroup" g WHERE g.id = m."groupId" AND g.name = 'GRUP-1 İST';
UPDATE "TrainingGroup" g SET schedule = ARRAY['2|19:00|20:30','3|19:00|20:30','5|17:30|19:00','6|14:30|16:00','7|16:00|17:30']::text[] FROM "Branch" b WHERE b.id = g."branchId" AND b.name LIKE 'İstanbul%' AND g.name = 'GRUP-2 İST';
UPDATE "Member" m SET "trainingDays" = ARRAY[2,3,5,6,7]::int[] FROM "TrainingGroup" g WHERE g.id = m."groupId" AND g.name = 'GRUP-2 İST';
UPDATE "TrainingGroup" g SET schedule = ARRAY['2|17:30|19:00','5|17:30|19:00','6|13:00|14:30','7|14:30|16:00']::text[] FROM "Branch" b WHERE b.id = g."branchId" AND b.name LIKE 'İstanbul%' AND g.name = 'GRUP-3 İST';
UPDATE "Member" m SET "trainingDays" = ARRAY[2,5,6,7]::int[] FROM "TrainingGroup" g WHERE g.id = m."groupId" AND g.name = 'GRUP-3 İST';
UPDATE "TrainingGroup" g SET schedule = ARRAY['2|17:30|19:00','3|17:30|19:00','6|13:00|14:30','7|13:00|14:30']::text[] FROM "Branch" b WHERE b.id = g."branchId" AND b.name LIKE 'İstanbul%' AND g.name = 'GRUP-4 İST';
UPDATE "Member" m SET "trainingDays" = ARRAY[2,3,6,7]::int[] FROM "TrainingGroup" g WHERE g.id = m."groupId" AND g.name = 'GRUP-4 İST';
UPDATE "TrainingGroup" g SET schedule = ARRAY['6|10:00|11:00','7|10:00|11:00']::text[] FROM "Branch" b WHERE b.id = g."branchId" AND b.name LIKE 'İstanbul%' AND g.name = 'GRUP-M İST';
UPDATE "Member" m SET "trainingDays" = ARRAY[6,7]::int[] FROM "TrainingGroup" g WHERE g.id = m."groupId" AND g.name = 'GRUP-M İST';
UPDATE "TrainingGroup" g SET schedule = ARRAY['6|11:00|12:30','7|11:00|12:30']::text[] FROM "Branch" b WHERE b.id = g."branchId" AND b.name LIKE 'İstanbul%' AND g.name = 'GRUP-N İST';
UPDATE "Member" m SET "trainingDays" = ARRAY[6,7]::int[] FROM "TrainingGroup" g WHERE g.id = m."groupId" AND g.name = 'GRUP-N İST';
UPDATE "TrainingGroup" g SET schedule = ARRAY['6|11:00|12:30','7|11:00|12:30']::text[] FROM "Branch" b WHERE b.id = g."branchId" AND b.name LIKE 'İstanbul%' AND g.name = 'GRUP-Y İST';
UPDATE "Member" m SET "trainingDays" = ARRAY[6,7]::int[] FROM "TrainingGroup" g WHERE g.id = m."groupId" AND g.name = 'GRUP-Y İST';
