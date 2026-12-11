CREATE TABLE "ClubDocument" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClubDocument_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ClubDocument_clubId_kind_key" ON "ClubDocument"("clubId", "kind");
