-- Eski sistemden gelen "TEST TEST" deneme kaydı ve hatalı "GRUP-Y İZM" (İstanbul) grubu silinir, İzmir'e GRUP-Y İZM açılır (Serkan, 2026-12-09).
CREATE TEMP TABLE t_test AS
  SELECT m.id FROM "Member" m JOIN "TrainingGroup" g ON g.id = m."groupId" JOIN "Branch" b ON b.id = g."branchId"
  WHERE m."firstName" = 'TEST' AND m."lastName" = 'TEST' AND g.name = 'GRUP-Y İZM' AND b.name LIKE 'İstanbul%';
CREATE TEMP TABLE t_test_user AS
  SELECT g."userId" AS id FROM "Guardian" g WHERE g."memberId" IN (SELECT id FROM t_test)
  AND NOT EXISTS (SELECT 1 FROM "Guardian" g2 WHERE g2."userId" = g."userId" AND g2."memberId" NOT IN (SELECT id FROM t_test));
DELETE FROM "Payment" p WHERE EXISTS (SELECT 1 FROM "Invoice" i WHERE i."paymentId" = p.id AND i."memberId" IN (SELECT id FROM t_test))
  AND NOT EXISTS (SELECT 1 FROM "Invoice" i WHERE i."paymentId" = p.id AND i."memberId" NOT IN (SELECT id FROM t_test));
DELETE FROM "Invoice" WHERE "memberId" IN (SELECT id FROM t_test);
DELETE FROM "Member" WHERE id IN (SELECT id FROM t_test);
DELETE FROM "User" WHERE role = 'PARENT' AND id IN (SELECT id FROM t_test_user);
DELETE FROM "TrainingGroup" g USING "Branch" b
  WHERE b.id = g."branchId" AND g.name = 'GRUP-Y İZM' AND b.name LIKE 'İstanbul%'
  AND NOT EXISTS (SELECT 1 FROM "Member" m WHERE m."groupId" = g.id);
INSERT INTO "TrainingGroup" (id, "clubId", "branchId", name, "monthlyFee")
SELECT 'grp_' || md5(b.id || 'Y'), b."clubId", b.id, 'GRUP-Y İZM',
  COALESCE((SELECT g."monthlyFee" FROM "TrainingGroup" g WHERE g."branchId" = b.id AND g.name = 'GRUP-1 İZM'), 0)
FROM "Branch" b WHERE b.name LIKE 'İzmir%'
ON CONFLICT ("clubId", name) DO NOTHING;
