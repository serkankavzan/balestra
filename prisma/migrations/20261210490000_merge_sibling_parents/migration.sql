-- Serkan 2026-12-10 22:43: kardeşler tek veli hesabıyla girsin. Diğer kardeş aileleri zaten tek hesaptaydı;
-- ayrı kalan iki aile birleştirilir (fazla veli hesabının sporcuları tutulan hesaba taşınır, fazla hesap silinir).
--   Beyazay (Begüm + Burak): gbeyazay@gmail.com tutulur, bbeyazay@gmail.com silinir.
--   Kılaf (Layla + Leyli): ersin.kilaf@horoz.com.tr tutulur (Serkan), ersinkilaf@hotmail.com silinir.
-- Yedek: arsiv7_user, arsiv7_guardian.
CREATE TEMP TABLE merge_pair (keep_email TEXT, drop_email TEXT);
INSERT INTO merge_pair VALUES
  ('gbeyazay@gmail.com', 'bbeyazay@gmail.com'),
  ('ersin.kilaf@horoz.com.tr', 'ersinkilaf@hotmail.com');

CREATE TEMP TABLE merge_map AS
SELECT k.id AS keep_id, d.id AS drop_id
FROM merge_pair p
JOIN "User" k ON lower(k.email) = lower(p.keep_email) AND k.role = 'PARENT'
JOIN "User" d ON lower(d.email) = lower(p.drop_email) AND d.role = 'PARENT'
WHERE k.id <> d.id;

CREATE TABLE IF NOT EXISTS arsiv7_user AS SELECT * FROM "User" WHERE id IN (SELECT drop_id FROM merge_map UNION SELECT keep_id FROM merge_map);
CREATE TABLE IF NOT EXISTS arsiv7_guardian AS SELECT * FROM "Guardian" WHERE "userId" IN (SELECT drop_id FROM merge_map UNION SELECT keep_id FROM merge_map);

INSERT INTO "Guardian" ("userId", "memberId", "relation")
SELECT mm.keep_id, g."memberId", g."relation"
FROM "Guardian" g JOIN merge_map mm ON mm.drop_id = g."userId"
ON CONFLICT ("userId", "memberId") DO NOTHING;

UPDATE "Payment" p SET "paidById" = mm.keep_id FROM merge_map mm WHERE p."paidById" = mm.drop_id;
DELETE FROM "User" WHERE id IN (SELECT drop_id FROM merge_map);

DROP TABLE merge_map;
DROP TABLE merge_pair;
