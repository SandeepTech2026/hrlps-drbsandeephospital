-- Records how each bill was paid and which staff member collected it.
-- Purely additive: every new column is nullable, no existing data is changed.
-- Rows created before this migration keep NULL here and appear in the daily
-- collection report as "not recorded".

-- AlterTable
ALTER TABLE "OpVisit" ADD COLUMN     "collectedById" TEXT,
ADD COLUMN     "paymentMode" TEXT,
ADD COLUMN     "paymentReference" TEXT;

-- AlterTable
ALTER TABLE "MedicineBill" ADD COLUMN     "collectedById" TEXT,
ADD COLUMN     "paymentReference" TEXT;

-- AlterTable
ALTER TABLE "LabBill" ADD COLUMN     "collectedById" TEXT,
ADD COLUMN     "paymentReference" TEXT;

-- CreateIndex
CREATE INDEX "OpVisit_hospitalId_visitDate_idx" ON "OpVisit"("hospitalId", "visitDate");

-- CreateIndex
CREATE INDEX "MedicineBill_hospitalId_createdAt_idx" ON "MedicineBill"("hospitalId", "createdAt");

-- CreateIndex
CREATE INDEX "LabBill_hospitalId_createdAt_idx" ON "LabBill"("hospitalId", "createdAt");

-- AddForeignKey
ALTER TABLE "OpVisit" ADD CONSTRAINT "OpVisit_collectedById_fkey" FOREIGN KEY ("collectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicineBill" ADD CONSTRAINT "MedicineBill_collectedById_fkey" FOREIGN KEY ("collectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabBill" ADD CONSTRAINT "LabBill_collectedById_fkey" FOREIGN KEY ("collectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
