-- Bots in groups. Only adds to the schema; numbers existing groups and their messages.
-- AlterTable
ALTER TABLE "Group" ADD COLUMN     "publicId" SERIAL NOT NULL;

-- AlterTable
ALTER TABLE "GroupMessage" ADD COLUMN     "publicId" SERIAL NOT NULL,
ADD COLUMN     "replyMarkup" JSONB;

-- AlterTable
ALTER TABLE "Bot" ADD COLUMN     "readAllSince" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "BotUpdate" ADD COLUMN     "groupMessageId" TEXT,
ADD COLUMN     "payload" JSONB,
ADD COLUMN     "userId" TEXT,
ALTER COLUMN "messageId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Group_publicId_key" ON "Group"("publicId");

-- CreateIndex
CREATE UNIQUE INDEX "GroupMessage_publicId_key" ON "GroupMessage"("publicId");

-- AddForeignKey
ALTER TABLE "BotUpdate" ADD CONSTRAINT "BotUpdate_groupMessageId_fkey" FOREIGN KEY ("groupMessageId") REFERENCES "GroupMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BotUpdate" ADD CONSTRAINT "BotUpdate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

