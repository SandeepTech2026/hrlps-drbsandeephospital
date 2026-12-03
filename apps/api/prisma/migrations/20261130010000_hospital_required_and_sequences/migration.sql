-- Every outpatient record now belongs to a hospital, and document numbers
-- come from a per-hospital counter.
--
-- Safe on existing data: rows that have no hospital are first given the
-- hospital of this database. When the database holds more than one hospital
-- and some rows have none, the migration stops with a clear message and
-- changes nothing, because it must not guess which hospital owns them.

DO $$
DECLARE
  hospitals INTEGER;
  only_hospital TEXT;
  t TEXT;
  missing BIGINT;
  has_rows BOOLEAN;
BEGIN
  SELECT count(*) INTO hospitals FROM "Hospital";

  -- A database that was filled before the hospital record existed.
  IF hospitals = 0 THEN
    SELECT EXISTS (SELECT 1 FROM "User") INTO has_rows;
    IF has_rows THEN
      INSERT INTO "Hospital" ("id", "name", "code") VALUES (gen_random_uuid()::text, 'My Hospital', 'HOSP-001');
      hospitals := 1;
    END IF;
  END IF;

  IF hospitals = 1 THEN
    SELECT "id" INTO only_hospital FROM "Hospital";
    FOREACH t IN ARRAY ARRAY['User', 'Branch', 'Department', 'Appointment', 'LabTest', 'Patient', 'OpVisit', 'QueueEntry', 'Consultation', 'Prescription', 'Medicine', 'MedicineBill', 'Service', 'LabOrder', 'LabBill', 'Supplier'] LOOP
      EXECUTE format('UPDATE %I SET "hospitalId" = $1 WHERE "hospitalId" IS NULL', t) USING only_hospital;
    END LOOP;
    -- Tables that keep an optional hospital link are filled in as well.
    FOREACH t IN ARRAY ARRAY['AuditLog', 'Room', 'Bed', 'Transaction'] LOOP
      EXECUTE format('UPDATE %I SET "hospitalId" = $1 WHERE "hospitalId" IS NULL', t) USING only_hospital;
    END LOOP;
  END IF;

  FOREACH t IN ARRAY ARRAY['User', 'Branch', 'Department', 'Appointment', 'LabTest', 'Patient', 'OpVisit', 'QueueEntry', 'Consultation', 'Prescription', 'Medicine', 'MedicineBill', 'Service', 'LabOrder', 'LabBill', 'Supplier'] LOOP
    EXECUTE format('SELECT count(*) FROM %I WHERE "hospitalId" IS NULL', t) INTO missing;
    IF missing > 0 THEN
      RAISE EXCEPTION 'Table "%" has % row(s) without a hospital and this database has % hospitals. Set "hospitalId" on those rows, then run the migration again.', t, missing, hospitals;
    END IF;
  END LOOP;
END $$;

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "Branch" DROP CONSTRAINT "Branch_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "Department" DROP CONSTRAINT "Department_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "Appointment" DROP CONSTRAINT "Appointment_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "LabTest" DROP CONSTRAINT "LabTest_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "Patient" DROP CONSTRAINT "Patient_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "OpVisit" DROP CONSTRAINT "OpVisit_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "QueueEntry" DROP CONSTRAINT "QueueEntry_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "Consultation" DROP CONSTRAINT "Consultation_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "Prescription" DROP CONSTRAINT "Prescription_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "Medicine" DROP CONSTRAINT "Medicine_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "MedicineBill" DROP CONSTRAINT "MedicineBill_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "Service" DROP CONSTRAINT "Service_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "LabOrder" DROP CONSTRAINT "LabOrder_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "LabBill" DROP CONSTRAINT "LabBill_hospitalId_fkey";

-- DropForeignKey
ALTER TABLE "Supplier" DROP CONSTRAINT "Supplier_hospitalId_fkey";

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Branch" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Department" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Appointment" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "LabTest" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Patient" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "OpVisit" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "QueueEntry" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Consultation" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Prescription" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Medicine" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "MedicineBill" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Service" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "LabOrder" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "LabBill" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "Supplier" ALTER COLUMN "hospitalId" SET NOT NULL;

-- CreateTable
CREATE TABLE "DocumentSequence" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "lastValue" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentSequence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DocumentSequence_hospitalId_key_period_key" ON "DocumentSequence"("hospitalId", "key", "period");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabTest" ADD CONSTRAINT "LabTest_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpVisit" ADD CONSTRAINT "OpVisit_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueueEntry" ADD CONSTRAINT "QueueEntry_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Medicine" ADD CONSTRAINT "Medicine_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicineBill" ADD CONSTRAINT "MedicineBill_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Service" ADD CONSTRAINT "Service_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabBill" ADD CONSTRAINT "LabBill_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentSequence" ADD CONSTRAINT "DocumentSequence_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
