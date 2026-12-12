-- WhatsApp gelen mesajlar ve sohbet (Serkan 2026-12-12)
ALTER TABLE "WhatsappMessage" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "WhatsappMessage" ADD COLUMN IF NOT EXISTS "direction" TEXT NOT NULL DEFAULT 'OUT';
ALTER TABLE "WhatsappMessage" ADD COLUMN IF NOT EXISTS "contactName" TEXT;
ALTER TABLE "WhatsappMessage" ADD COLUMN IF NOT EXISTS "readAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "WhatsappMessage_clubId_to_createdAt_idx" ON "WhatsappMessage"("clubId", "to", "createdAt");
