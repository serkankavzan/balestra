-- Serkan 2026-12-10: özel dersler (alınan paketler, yapılan/istenen dersler, ders notları) ve tüm yoklamalar sıfırlanır.
-- Yedek: arsiv4_lesson_package / arsiv4_lesson_use / arsiv4_coach_slot / arsiv4_attendance. Gelecekteki boş (OPEN) hoca saatleri kalır.
CREATE TABLE IF NOT EXISTS arsiv4_lesson_package AS SELECT * FROM "LessonPackage";
CREATE TABLE IF NOT EXISTS arsiv4_lesson_use AS SELECT * FROM "LessonUse";
CREATE TABLE IF NOT EXISTS arsiv4_coach_slot AS SELECT * FROM "CoachSlot";
CREATE TABLE IF NOT EXISTS arsiv4_attendance AS SELECT * FROM "Attendance";

DELETE FROM "CoachSlot" WHERE "memberId" IS NOT NULL OR "status" <> 'OPEN' OR "lessonUseId" IS NOT NULL OR "startsAt" < now();
DELETE FROM "LessonUse";
DELETE FROM "LessonPackage";
DELETE FROM "Attendance";
