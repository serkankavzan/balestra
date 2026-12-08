-- Tarayıcı önbelleğindeki eski şort görselinin yenilenmesi için sürüm artırılır
UPDATE "ChargeItem" SET "imageVersion" = 2 WHERE category = 'KIYAFET' AND name = 'Şort' AND "imageVersion" = 1;
