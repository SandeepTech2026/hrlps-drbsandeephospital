
-- CreateEnum
CREATE TYPE "ConsultationStatus" AS ENUM ('DRAFT', 'COMPLETED');

-- CreateEnum
CREATE TYPE "LabOrderPriority" AS ENUM ('ROUTINE', 'URGENT');

-- AlterTable
ALTER TABLE "Consultation" ADD COLUMN     "advice" TEXT,
ADD COLUMN     "bpDiastolic" INTEGER,
ADD COLUMN     "bpSystolic" INTEGER,
ADD COLUMN     "chiefComplaint" TEXT,
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "diagnosisIcdCode" TEXT,
ADD COLUMN     "examination" TEXT,
ADD COLUMN     "followUpAppointmentId" TEXT,
ADD COLUMN     "heightCm" DOUBLE PRECISION,
ADD COLUMN     "historyOfPresentIllness" TEXT,
ADD COLUMN     "pastMedicalHistory" TEXT,
ADD COLUMN     "pulse" INTEGER,
ADD COLUMN     "queueEntryId" TEXT,
ADD COLUMN     "referralNotes" TEXT,
ADD COLUMN     "referredDoctorId" TEXT,
ADD COLUMN     "spo2" INTEGER,
ADD COLUMN     "status" "ConsultationStatus" NOT NULL DEFAULT 'COMPLETED',
ADD COLUMN     "sugar" DOUBLE PRECISION,
ADD COLUMN     "temperature" DOUBLE PRECISION,
ADD COLUMN     "weightKg" DOUBLE PRECISION,
ALTER COLUMN "diagnosis" SET DEFAULT '';

-- AlterTable
ALTER TABLE "LabOrder" ADD COLUMN     "instructions" TEXT,
ADD COLUMN     "priority" "LabOrderPriority" NOT NULL DEFAULT 'ROUTINE';

-- AlterTable
ALTER TABLE "PrescriptionItem" ADD COLUMN     "afternoonDose" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "instructions" TEXT,
ADD COLUMN     "medicineId" TEXT,
ADD COLUMN     "morningDose" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "nightDose" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "quantity" INTEGER,
ADD COLUMN     "strength" TEXT;

-- CreateTable
CREATE TABLE "ReferralOut" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ReferralOut_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Consultation_queueEntryId_key" ON "Consultation"("queueEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "Consultation_followUpAppointmentId_key" ON "Consultation"("followUpAppointmentId");

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_followUpAppointmentId_fkey" FOREIGN KEY ("followUpAppointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralOut" ADD CONSTRAINT "ReferralOut_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralOut" ADD CONSTRAINT "ReferralOut_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrescriptionItem" ADD CONSTRAINT "PrescriptionItem_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Medicine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

