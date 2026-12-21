-- The queue of the usta. Only adds a type and tables.
-- CreateEnum
CREATE TYPE "FixStatus" AS ENUM ('QUEUED', 'RUNNING', 'READY', 'FAILED', 'REJECTED');

-- CreateTable
CREATE TABLE "FixJob" (
    "id" SERIAL NOT NULL,
    "incidentId" INTEGER,
    "task" TEXT NOT NULL,
    "auto" BOOLEAN NOT NULL DEFAULT false,
    "status" "FixStatus" NOT NULL DEFAULT 'QUEUED',
    "tries" INTEGER NOT NULL DEFAULT 0,
    "summary" TEXT,
    "checks" TEXT,
    "diff" TEXT,
    "branch" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seenAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "FixJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CardinalState" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "autoFix" BOOLEAN NOT NULL DEFAULT true,
    "workerSeenAt" TIMESTAMP(3),
    "workerNote" TEXT,

    CONSTRAINT "CardinalState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FixJob_status_id_idx" ON "FixJob"("status", "id");

