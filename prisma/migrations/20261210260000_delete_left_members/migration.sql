-- "Ayrıldı" işaretli sporcular silinir (Serkan, 2026-12-10). Önce yedek: arsiv2_* tablolarına kopyalanır.
CREATE TABLE "arsiv2_member" AS SELECT * FROM "Member" WHERE "leftAt" IS NOT NULL;
CREATE TABLE "arsiv2_invoice" AS SELECT * FROM "Invoice" WHERE "memberId" IN (SELECT id FROM "arsiv2_member");
CREATE TABLE "arsiv2_payment" AS SELECT * FROM "Payment" p
  WHERE p."memberId" IN (SELECT id FROM "arsiv2_member")
     OR (EXISTS (SELECT 1 FROM "arsiv2_invoice" i WHERE i."paymentId" = p.id)
         AND NOT EXISTS (SELECT 1 FROM "Invoice" i WHERE i."paymentId" = p.id AND i."memberId" NOT IN (SELECT id FROM "arsiv2_member")));
CREATE TABLE "arsiv2_guardian" AS SELECT * FROM "Guardian" WHERE "memberId" IN (SELECT id FROM "arsiv2_member");
-- Yalnızca ayrılan sporcuların velisi olan, ödeme kaydı olmayan veli hesapları
CREATE TABLE "arsiv2_user" AS SELECT * FROM "User" u
  WHERE u.role = 'PARENT'
    AND EXISTS (SELECT 1 FROM "arsiv2_guardian" g WHERE g."userId" = u.id)
    AND NOT EXISTS (SELECT 1 FROM "Guardian" g WHERE g."userId" = u.id AND g."memberId" NOT IN (SELECT id FROM "arsiv2_member"))
    AND NOT EXISTS (SELECT 1 FROM "Payment" p WHERE p."paidById" = u.id AND p.id NOT IN (SELECT id FROM "arsiv2_payment"));
CREATE TABLE "arsiv2_lesson_package" AS SELECT * FROM "LessonPackage" WHERE "memberId" IN (SELECT id FROM "arsiv2_member");
CREATE TABLE "arsiv2_member_document" AS SELECT * FROM "MemberDocument" WHERE "memberId" IN (SELECT id FROM "arsiv2_member");

-- Silme
DELETE FROM "Invoice" WHERE "memberId" IN (SELECT id FROM "arsiv2_member");
DELETE FROM "Payment" WHERE id IN (SELECT id FROM "arsiv2_payment");
DELETE FROM "Member" WHERE id IN (SELECT id FROM "arsiv2_member");
DELETE FROM "User" WHERE id IN (SELECT id FROM "arsiv2_user");
