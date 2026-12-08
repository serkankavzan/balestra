-- Serkan: beyaz Balestra tişörtü "Seremoni Beyaz T-shirt" ürününe ait; BF Beyaz ve BF Lacivert görselleri kaldırılır.
INSERT INTO "ChargeItemImage" ("itemId", "mimeType", "data", "updatedAt")
SELECT s."id", img."mimeType", img."data", NOW()
FROM "ChargeItem" b
JOIN "ChargeItemImage" img ON img."itemId" = b."id"
JOIN "ChargeItem" s ON s."clubId" = b."clubId" AND s."category" = 'KIYAFET' AND s."name" = 'Seremoni Beyaz T-shirt'
WHERE b."category" = 'KIYAFET' AND b."name" = 'BF Beyaz T-shirt' AND s."imageVersion" IS NULL
ON CONFLICT ("itemId") DO NOTHING;

UPDATE "ChargeItem" SET "imageVersion" = 1
WHERE "category" = 'KIYAFET' AND "name" = 'Seremoni Beyaz T-shirt' AND "imageVersion" IS NULL
  AND "id" IN (SELECT "itemId" FROM "ChargeItemImage");

DELETE FROM "ChargeItemImage" WHERE "itemId" IN (
  SELECT "id" FROM "ChargeItem" WHERE "category" = 'KIYAFET' AND "name" IN ('BF Beyaz T-shirt', 'BF Lacivert T-shirt'));
UPDATE "ChargeItem" SET "imageVersion" = NULL
WHERE "category" = 'KIYAFET' AND "name" IN ('BF Beyaz T-shirt', 'BF Lacivert T-shirt');
