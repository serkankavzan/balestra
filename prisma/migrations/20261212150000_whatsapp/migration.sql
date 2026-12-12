ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "whatsappOptOut" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "WhatsappMessage" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "params" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "paymentId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'BEKLIYOR',
    "to" TEXT,
    "text" TEXT,
    "wamid" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "sentById" TEXT,
    CONSTRAINT "WhatsappMessage_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WhatsappMessage_wamid_key" ON "WhatsappMessage"("wamid");
CREATE INDEX IF NOT EXISTS "WhatsappMessage_clubId_status_createdAt_idx" ON "WhatsappMessage"("clubId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "WhatsappMessage_userId_kind_status_idx" ON "WhatsappMessage"("userId", "kind", "status");
