-- Serkan 2026-12-10: Fenasi Kerim, Sevda Sevda, Aliye Aliye, Deva Su Yılmaz ve deneme antrenörü sistemden tamamen silinir.
-- Önce yedek: arsiv5_* tabloları.
CREATE TEMP TABLE del_names (k TEXT);
INSERT INTO del_names VALUES ('FENASI KERIM'), ('SEVDA SEVDA'), ('ALIYE ALIYE'), ('DEVA SU YILMAZ');

CREATE TEMP TABLE del_member AS
SELECT m.id FROM "Member" m
WHERE upper(translate(regexp_replace(trim(m."firstName" || ' ' || m."lastName"), '\s+', ' ', 'g'), 'çğıiöşüÇĞİIÖŞÜ', 'cgiiosuCGIIOSU')) IN (SELECT k FROM del_names);

-- Silinecek kullanıcılar: deneme antrenörü, bu isimlerdeki hesaplar ve yalnızca bu sporculara bağlı veliler (yönetici hesapları hariç)
CREATE TEMP TABLE del_user AS
SELECT u.id FROM "User" u
WHERE u.role <> 'ADMIN' AND (
  lower(u.email) = 'demo-antrenor@balestra.com.tr'
  OR upper(translate(regexp_replace(trim(coalesce(u.name, '')), '\s+', ' ', 'g'), 'çğıiöşüÇĞİIÖŞÜ', 'cgiiosuCGIIOSU')) IN (SELECT k FROM del_names)
  OR (u.role = 'PARENT'
      AND EXISTS (SELECT 1 FROM "Guardian" g WHERE g."userId" = u.id AND g."memberId" IN (SELECT id FROM del_member))
      AND NOT EXISTS (SELECT 1 FROM "Guardian" g WHERE g."userId" = u.id AND g."memberId" NOT IN (SELECT id FROM del_member)))
);
CREATE TEMP TABLE del_coach AS
SELECT c.id FROM "Coach" c WHERE c."userId" IN (SELECT id FROM del_user) AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u.id = c."userId" AND u.role = 'ADMIN');

CREATE TABLE IF NOT EXISTS arsiv5_member AS SELECT * FROM "Member" WHERE id IN (SELECT id FROM del_member);
CREATE TABLE IF NOT EXISTS arsiv5_user AS SELECT * FROM "User" WHERE id IN (SELECT id FROM del_user);
CREATE TABLE IF NOT EXISTS arsiv5_guardian AS SELECT * FROM "Guardian" WHERE "memberId" IN (SELECT id FROM del_member) OR "userId" IN (SELECT id FROM del_user);
CREATE TABLE IF NOT EXISTS arsiv5_invoice AS SELECT * FROM "Invoice" WHERE "memberId" IN (SELECT id FROM del_member);
CREATE TABLE IF NOT EXISTS arsiv5_payment AS SELECT * FROM "Payment" WHERE "memberId" IN (SELECT id FROM del_member) OR "paidById" IN (SELECT id FROM del_user);
CREATE TABLE IF NOT EXISTS arsiv5_coach AS SELECT * FROM "Coach" WHERE id IN (SELECT id FROM del_coach);
CREATE TABLE IF NOT EXISTS arsiv5_coach_slot AS SELECT * FROM "CoachSlot" WHERE "coachId" IN (SELECT id FROM del_coach) OR "memberId" IN (SELECT id FROM del_member);
CREATE TABLE IF NOT EXISTS arsiv5_attendance AS SELECT * FROM "Attendance" WHERE "memberId" IN (SELECT id FROM del_member);
CREATE TABLE IF NOT EXISTS arsiv5_member_document AS SELECT * FROM "MemberDocument" WHERE "memberId" IN (SELECT id FROM del_member);

-- Silme
UPDATE "Invoice" SET "paymentId" = NULL WHERE "paymentId" IN (SELECT id FROM arsiv5_payment) AND "memberId" NOT IN (SELECT id FROM del_member);
DELETE FROM "Invoice" WHERE "memberId" IN (SELECT id FROM del_member);
DELETE FROM "Payment" WHERE id IN (SELECT id FROM arsiv5_payment);
DELETE FROM "CoachSlot" WHERE "memberId" IN (SELECT id FROM del_member);
DELETE FROM "Coach" WHERE id IN (SELECT id FROM del_coach);
DELETE FROM "Member" WHERE id IN (SELECT id FROM del_member);
DELETE FROM "User" WHERE id IN (SELECT id FROM del_user);

DROP TABLE del_coach; DROP TABLE del_user; DROP TABLE del_member; DROP TABLE del_names;
