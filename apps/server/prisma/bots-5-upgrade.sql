-- Members a bot has stopped from writing. Only adds a column.
ALTER TABLE "GroupMember" ADD COLUMN     "mutedUntil" TIMESTAMP(3);
