-- Pasif sporcular ve yalnızca pasif sporcusu olan veliler silinir (Serkan, 2026-12-09).
-- Önce yedek: silinecek satırlar "arsiv_*" tablolarına kopyalanır (geri dönüş için).

CREATE TABLE "arsiv_member" AS SELECT * FROM "Member" WHERE status = 'PASSIVE';
CREATE TABLE "arsiv_invoice" AS SELECT * FROM "Invoice" WHERE "memberId" IN (SELECT id FROM "arsiv_member");
CREATE TABLE "arsiv_payment" AS SELECT * FROM "Payment" p
  WHERE EXISTS (SELECT 1 FROM "arsiv_invoice" i WHERE i."paymentId" = p.id)
    AND NOT EXISTS (SELECT 1 FROM "Invoice" i WHERE i."paymentId" = p.id AND i."memberId" NOT IN (SELECT id FROM "arsiv_member"));
CREATE TABLE "arsiv_guardian" AS SELECT * FROM "Guardian" WHERE "memberId" IN (SELECT id FROM "arsiv_member");
CREATE TABLE "arsiv_user" AS SELECT * FROM "User" u
  WHERE u.role = 'PARENT'
    AND EXISTS (SELECT 1 FROM "arsiv_guardian" g WHERE g."userId" = u.id)
    AND NOT EXISTS (SELECT 1 FROM "Guardian" g JOIN "Member" m ON m.id = g."memberId" WHERE g."userId" = u.id AND m.status <> 'PASSIVE');
CREATE TABLE "arsiv_lesson_package" AS SELECT * FROM "LessonPackage" WHERE "memberId" IN (SELECT id FROM "arsiv_member");
CREATE TABLE "arsiv_member_document" AS SELECT * FROM "MemberDocument" WHERE "memberId" IN (SELECT id FROM "arsiv_member");

-- Silme
DELETE FROM "Invoice" WHERE "memberId" IN (SELECT id FROM "arsiv_member");
DELETE FROM "Payment" WHERE id IN (SELECT id FROM "arsiv_payment");
DELETE FROM "Member" WHERE id IN (SELECT id FROM "arsiv_member");
DELETE FROM "User" WHERE id IN (SELECT id FROM "arsiv_user");
