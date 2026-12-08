-- Serkan: 10'lu paket 25.000 TL, 20'li paket 45.000 TL
UPDATE "ChargeItem" SET "price" = 25000, "active" = true WHERE "category" = 'OZEL_DERS' AND "name" = '10''lu Paket';
UPDATE "ChargeItem" SET "price" = 45000, "active" = true WHERE "category" = 'OZEL_DERS' AND "name" = '20''li Paket';
