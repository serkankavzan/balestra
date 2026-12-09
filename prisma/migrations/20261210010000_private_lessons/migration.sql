-- Özel ders talep/onay akışı ve antrenör hesapları
ALTER TABLE "Coach" ADD COLUMN "userId" TEXT;
ALTER TABLE "CoachSlot" ADD COLUMN "lessonUseId" TEXT,
ADD COLUMN "requestedAt" TIMESTAMP(3),
ADD COLUMN "status" TEXT NOT NULL DEFAULT 'OPEN';
CREATE UNIQUE INDEX "Coach_userId_key" ON "Coach"("userId");
CREATE UNIQUE INDEX "CoachSlot_lessonUseId_key" ON "CoachSlot"("lessonUseId");
ALTER TABLE "Coach" ADD CONSTRAINT "Coach_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CoachSlot" ADD CONSTRAINT "CoachSlot_lessonUseId_fkey" FOREIGN KEY ("lessonUseId") REFERENCES "LessonUse"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- Daha önce alınmış randevular onaylı sayılır
UPDATE "CoachSlot" SET "status" = 'CONFIRMED' WHERE "memberId" IS NOT NULL;
