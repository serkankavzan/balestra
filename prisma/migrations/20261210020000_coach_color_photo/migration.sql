ALTER TABLE "Coach" ADD COLUMN "color" TEXT, ADD COLUMN "photoVersion" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "CoachPhoto" (
    "coachId" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CoachPhoto_pkey" PRIMARY KEY ("coachId")
);
ALTER TABLE "CoachPhoto" ADD CONSTRAINT "CoachPhoto_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Mevcut hocalara sırayla farklı renk ver
UPDATE "Coach" c SET "color" = (ARRAY['mor','mavi','yesil','turuncu','pembe','turkuaz','kirmizi','sari','lacivert','kahve'])[((r.n - 1) % 10) + 1]
FROM (SELECT id, row_number() OVER (PARTITION BY "clubId" ORDER BY "createdAt", id) AS n FROM "Coach") r
WHERE r.id = c.id AND c."color" IS NULL;
