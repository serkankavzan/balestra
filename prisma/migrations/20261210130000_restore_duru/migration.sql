-- Serkan 2026-12-10: Duru Kavzan (09.12'de pasif olarak arşive taşınmıştı) geri getirilir, aktif yapılır ve
-- samikosamico@gmail.com veli hesabına bağlanır. Aylık aidat 0 (otomatik aidat yazılmaz).
INSERT INTO "Member" (id,"clubId","branchId","groupId","firstName","lastName","birthDate",phone,status,"startDate","endDate","createdAt",address,email,"emergencyName","emergencyPhone","emergencyRelation","externalId","fatherName","fatherPhone","memberGroup","motherName","motherPhone","nationalId",school,sport,"monthlyFee","leftAt","leftNote","licenseNo","licenseValidUntil","trainingDays")
SELECT id,"clubId",COALESCE((SELECT b.id FROM "Branch" b WHERE b.id = a."branchId"), (SELECT b.id FROM "Branch" b WHERE b.name LIKE 'İstanbul%' LIMIT 1)),(SELECT g.id FROM "TrainingGroup" g WHERE g.id = a."groupId"),"firstName","lastName","birthDate",phone,status,"startDate","endDate","createdAt",address,email,"emergencyName","emergencyPhone","emergencyRelation","externalId","fatherName","fatherPhone","memberGroup","motherName","motherPhone","nationalId",school,sport,"monthlyFee","leftAt","leftNote","licenseNo","licenseValidUntil","trainingDays" FROM arsiv_member a
WHERE upper(a."firstName") = 'DURU' AND upper(a."lastName") = 'KAVZAN'
  AND NOT EXISTS (SELECT 1 FROM "Member" m WHERE m.id = a.id);

UPDATE "Member" SET status = 'ACTIVE', "endDate" = NULL, "leftAt" = NULL, "leftNote" = NULL, "monthlyFee" = 0
WHERE upper("firstName") = 'DURU' AND upper("lastName") = 'KAVZAN';

INSERT INTO "Guardian" ("userId", "memberId", relation)
SELECT u.id, m.id, 'Veli' FROM "User" u, "Member" m
WHERE lower(u.email) = 'samikosamico@gmail.com' AND upper(m."firstName") = 'DURU' AND upper(m."lastName") = 'KAVZAN'
ON CONFLICT DO NOTHING;
