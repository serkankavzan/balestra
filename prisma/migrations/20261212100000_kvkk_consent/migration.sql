CREATE TABLE "KvkkConsent" (
  "id" TEXT NOT NULL,
  "clubId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "parentName" TEXT NOT NULL,
  "memberName" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "ip" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "KvkkConsent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "KvkkConsent_memberId_userId_version_key" ON "KvkkConsent"("memberId", "userId", "version");
CREATE INDEX "KvkkConsent_clubId_createdAt_idx" ON "KvkkConsent"("clubId", "createdAt");
