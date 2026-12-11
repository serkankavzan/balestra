CREATE TABLE "AttendanceGuest" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "lesson" TEXT NOT NULL,
    "memberId" TEXT,
    "name" TEXT,
    "fromClub" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AttendanceGuest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AttendanceGuest_clubId_date_lesson_idx" ON "AttendanceGuest"("clubId", "date", "lesson");
ALTER TABLE "AttendanceGuest" ADD CONSTRAINT "AttendanceGuest_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
