-- Klotho Fencing kılıç parçaları ve fiyatları (TRY, klothofencing.com, 2026-12-08)
INSERT INTO "ChargeItem" ("id", "clubId", "category", "name", "sort", "active", "price")
SELECT 'sp' || v.sort || '_' || c."id", c."id", 'EKIPMAN', v.name, v.sort, true, v.price
FROM "Club" c CROSS JOIN (VALUES
  ('Komple Kılıç', 21, 3887.00),
  ('Kılıç Blade', 22, NULL),
  ('Kılıç Tas', 23, 1037.00),
  ('Kılıç Pad', 24, 156.00),
  ('Kılıç Çektirme', 25, 260.00),
  ('Kılıç Sleeve', 26, 208.00),
  ('Kılıç Socket', 27, 311.00)
) AS v(name, sort, price)
ON CONFLICT ("clubId", "category", "name") DO UPDATE SET "price" = EXCLUDED."price", "active" = true;
