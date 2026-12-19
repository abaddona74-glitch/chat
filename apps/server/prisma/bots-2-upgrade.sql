-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "replyMarkup" JSONB;

-- AlterTable
ALTER TABLE "Bot" ADD COLUMN     "allowedUpdates" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "commands" JSONB,
ADD COLUMN     "webhookError" TEXT,
ADD COLUMN     "webhookErrorAt" TIMESTAMP(3),
ADD COLUMN     "webhookSecret" TEXT,
ADD COLUMN     "webhookUrl" TEXT;

-- AlterTable
ALTER TABLE "BotChat" ADD COLUMN     "keyboard" JSONB;

-- AlterTable
ALTER TABLE "BotUpdate" ADD COLUMN     "data" TEXT,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'message';

