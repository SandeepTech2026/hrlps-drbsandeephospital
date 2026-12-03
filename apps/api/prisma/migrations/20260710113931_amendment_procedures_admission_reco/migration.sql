-- CreateEnum
CREATE TYPE "AdmissionRecommendationType" AS ENUM ('IP', 'ICU', 'DAY_CARE', 'OBSERVATION', 'EMERGENCY');

-- CreateEnum
CREATE TYPE "AdmissionRecommendationStatus" AS ENUM ('PENDING', 'ADMITTED', 'CANCELLED');

-- AlterTable
ALTER TABLE "Consultation" ADD COLUMN     "currentVersion" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "ProcedureBill" ADD COLUMN     "consultationId" TEXT;

-- CreateTable
CREATE TABLE "ConsultationAmendment" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "amendedBy" TEXT NOT NULL,
    "amendedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ConsultationAmendment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdmissionRecommendation" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "type" "AdmissionRecommendationType" NOT NULL,
    "reason" TEXT NOT NULL,
    "recommendedBy" TEXT NOT NULL,
    "status" "AdmissionRecommendationStatus" NOT NULL DEFAULT 'PENDING',
    "admissionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "AdmissionRecommendation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdmissionRecommendation_admissionId_key" ON "AdmissionRecommendation"("admissionId");

-- AddForeignKey
ALTER TABLE "ConsultationAmendment" ADD CONSTRAINT "ConsultationAmendment_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationAmendment" ADD CONSTRAINT "ConsultationAmendment_amendedBy_fkey" FOREIGN KEY ("amendedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionRecommendation" ADD CONSTRAINT "AdmissionRecommendation_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionRecommendation" ADD CONSTRAINT "AdmissionRecommendation_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionRecommendation" ADD CONSTRAINT "AdmissionRecommendation_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "Admission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcedureBill" ADD CONSTRAINT "ProcedureBill_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

