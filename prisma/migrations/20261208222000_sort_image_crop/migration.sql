-- Şort görseli: sadece şort görünecek şekilde kırpılmış Klotho fotoğrafı yayında yeniden alınır
DELETE FROM "ChargeItemImage" WHERE "itemId" IN (SELECT id FROM "ChargeItem" WHERE category = 'KIYAFET' AND name = 'Şort');
UPDATE "ChargeItem" SET "imageVersion" = NULL WHERE category = 'KIYAFET' AND name = 'Şort';
