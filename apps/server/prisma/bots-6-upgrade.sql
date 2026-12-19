-- Inline mode of bots. Only adds columns.
ALTER TABLE "Bot" ADD COLUMN     "inline" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Message" ADD COLUMN     "viaBot" TEXT;
ALTER TABLE "GroupMessage" ADD COLUMN     "viaBot" TEXT;
