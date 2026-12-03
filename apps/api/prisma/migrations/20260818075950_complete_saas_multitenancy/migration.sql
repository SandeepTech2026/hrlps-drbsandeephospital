-- AlterTable
ALTER TABLE "Consultation" ADD COLUMN     "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "LabBill" ADD COLUMN     "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "LabOrder" ADD COLUMN     "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "MedicineBill" ADD COLUMN     "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "OpVisit" ADD COLUMN     "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Prescription" ADD COLUMN     "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "QueueEntry" ADD COLUMN     "hospitalId" TEXT;

-- AddForeignKey
ALTER TABLE "OpVisit" ADD CONSTRAINT "OpVisit_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueueEntry" ADD CONSTRAINT "QueueEntry_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicineBill" ADD CONSTRAINT "MedicineBill_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabBill" ADD CONSTRAINT "LabBill_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;
