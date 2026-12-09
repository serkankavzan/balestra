-- Serkan'ın istediği renkler: Amin yeşil, Hamed mavi, Kemal mor
UPDATE "Coach" SET "color" = 'yesil' WHERE "name" ILIKE 'Amin%';
UPDATE "Coach" SET "color" = 'mavi' WHERE "name" ILIKE 'Hamed%';
UPDATE "Coach" SET "color" = 'mor' WHERE "name" ILIKE 'Kemal%';
