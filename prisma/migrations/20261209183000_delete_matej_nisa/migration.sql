-- Bırakan sporcular Matej Alper Hacıoğlu ve Nisa Tüylüoğlu borçlarıyla silinir (Serkan, 2026-12-09); önce arsiv_* tablolarına kopyalanır.
CREATE TEMP TABLE t_del AS SELECT id FROM "Member"
  WHERE ("firstName" = 'MATEJ ALPER' AND "lastName" = 'HACIOĞLU') OR ("firstName" = 'NİSA' AND "lastName" = 'TÜYLÜOĞLU');
CREATE TEMP TABLE t_del_user AS SELECT DISTINCT g."userId" AS id FROM "Guardian" g WHERE g."memberId" IN (SELECT id FROM t_del)
  AND NOT EXISTS (SELECT 1 FROM "Guardian" g2 WHERE g2."userId" = g."userId" AND g2."memberId" NOT IN (SELECT id FROM t_del));
CREATE TEMP TABLE t_del_pay AS SELECT p.id FROM "Payment" p
  WHERE EXISTS (SELECT 1 FROM "Invoice" i WHERE i."paymentId" = p.id AND i."memberId" IN (SELECT id FROM t_del))
    AND NOT EXISTS (SELECT 1 FROM "Invoice" i WHERE i."paymentId" = p.id AND i."memberId" NOT IN (SELECT id FROM t_del));

INSERT INTO "arsiv_member" SELECT * FROM "Member" WHERE id IN (SELECT id FROM t_del);
INSERT INTO "arsiv_invoice" SELECT * FROM "Invoice" WHERE "memberId" IN (SELECT id FROM t_del);
INSERT INTO "arsiv_payment" SELECT * FROM "Payment" WHERE id IN (SELECT id FROM t_del_pay);
INSERT INTO "arsiv_guardian" SELECT * FROM "Guardian" WHERE "memberId" IN (SELECT id FROM t_del);
INSERT INTO "arsiv_user" SELECT * FROM "User" WHERE role = 'PARENT' AND id IN (SELECT id FROM t_del_user);
INSERT INTO "arsiv_lesson_package" SELECT * FROM "LessonPackage" WHERE "memberId" IN (SELECT id FROM t_del);
INSERT INTO "arsiv_member_document" SELECT * FROM "MemberDocument" WHERE "memberId" IN (SELECT id FROM t_del);

DELETE FROM "Invoice" WHERE "memberId" IN (SELECT id FROM t_del);
DELETE FROM "Payment" WHERE id IN (SELECT id FROM t_del_pay);
DELETE FROM "Member" WHERE id IN (SELECT id FROM t_del);
DELETE FROM "User" WHERE role = 'PARENT' AND id IN (SELECT id FROM t_del_user);
