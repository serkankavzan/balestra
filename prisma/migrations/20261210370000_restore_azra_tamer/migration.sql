-- Serkan 2026-12-10: Azra Tamer (İstanbul GRUP-2) yanlışlıkla "Ayrıldı" ile silinmişti; arsiv2 yedeğinden geri alınır, aktif yapılır.
-- Veli hesabı da (başka sporcuya bağlı değilse silinmişti) geri gelir. Borç/ödeme kayıtları geri alınmaz (hepsi sıfırlandı).
CREATE TEMP TABLE r_member AS SELECT * FROM arsiv2_member WHERE "firstName" = 'AZRA' AND "lastName" = 'TAMER';

INSERT INTO "Member" SELECT * FROM r_member WHERE id NOT IN (SELECT id FROM "Member");
UPDATE "Member" m SET
  status = 'ACTIVE', "leftAt" = NULL, "leftNote" = NULL, "endDate" = NULL,
  "branchId" = COALESCE((SELECT b.id FROM "Branch" b WHERE b."clubId" = m."clubId" AND b.name ILIKE 'İstanbul%' LIMIT 1), m."branchId"),
  "groupId" = (SELECT g.id FROM "TrainingGroup" g JOIN "Branch" b ON b.id = g."branchId" WHERE b."clubId" = m."clubId" AND b.name ILIKE 'İstanbul%' AND g.name = 'GRUP-2 İST' LIMIT 1)
WHERE m.id IN (SELECT id FROM r_member);

INSERT INTO "User" SELECT u.* FROM arsiv2_user u
WHERE u.id IN (SELECT g."userId" FROM arsiv2_guardian g WHERE g."memberId" IN (SELECT id FROM r_member))
  AND u.id NOT IN (SELECT id FROM "User")
  AND lower(u.email) NOT IN (SELECT lower(email) FROM "User");

INSERT INTO "Guardian" SELECT g.* FROM arsiv2_guardian g
WHERE g."memberId" IN (SELECT id FROM r_member)
  AND g."userId" IN (SELECT id FROM "User")
  AND NOT EXISTS (SELECT 1 FROM "Guardian" x WHERE x."userId" = g."userId" AND x."memberId" = g."memberId");

INSERT INTO "MemberDocument" SELECT d.* FROM arsiv2_member_document d
WHERE d."memberId" IN (SELECT id FROM r_member) AND d.id NOT IN (SELECT id FROM "MemberDocument");

DROP TABLE r_member;
