-- Serkan 2026-12-10: Kıyafet ve Ekipman ürünlerinin her birine 10 adet başlangıç stoku (Klotho Depo)
INSERT INTO "ItemStock" ("itemId", "warehouse", "quantity", "updatedAt")
SELECT id, 'KLOTHO', 10, now() FROM "ChargeItem"
WHERE category IN ('KIYAFET', 'EKIPMAN') AND active = true AND name <> 'Diğer (elle yaz)'
ON CONFLICT ("itemId", "warehouse") DO NOTHING;
