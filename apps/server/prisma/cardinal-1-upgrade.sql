-- Errors gathered by Cardinal. Only adds a type and a table.
-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('OPEN', 'MUTED', 'DONE');

-- CreateTable
CREATE TABLE "Incident" (
    "id" SERIAL NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "version" TEXT,
    "count" INTEGER NOT NULL DEFAULT 1,
    "status" "IncidentStatus" NOT NULL DEFAULT 'OPEN',
    "notice" BOOLEAN NOT NULL DEFAULT true,
    "noticedAt" TIMESTAMP(3),
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Incident_fingerprint_key" ON "Incident"("fingerprint");

-- CreateIndex
CREATE INDEX "Incident_status_lastAt_idx" ON "Incident"("status", "lastAt");

