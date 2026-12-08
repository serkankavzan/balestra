-- Serkan'ın verdiği kıyafet fiyatları (2026-12-08)
INSERT INTO "ChargeItem" ("id", "clubId", "category", "name", "sort", "active")
SELECT 'sort_' || c."id", c."id", 'KIYAFET', 'Şort', 4, true FROM "Club" c
ON CONFLICT ("clubId", "category", "name") DO NOTHING;

UPDATE "ChargeItem" AS i SET "price" = v.price, "active" = true
FROM (VALUES
  ('Old Style Sweat', 600),
  ('Şort', 500),
  ('Eşofman Takım', 2000),
  ('Seremoni Beyaz T-shirt', 500),
  ('Seremoni Mavi T-shirt', 500),
  ('BF Lacivert T-shirt', 750),
  ('BF Beyaz T-shirt', 850),
  ('BF Hoodie', 1250),
  ('BF Şapka', 1000),
  ('BF Kolej Ceketi', 4500)
) AS v(name, price)
WHERE i."category" = 'KIYAFET' AND i."name" = v.name;
