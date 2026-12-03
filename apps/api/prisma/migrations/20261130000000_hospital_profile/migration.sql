-- Hospital details printed on receipts, prescriptions and bills.
-- Purely additive: every new column is optional and no existing data is
-- changed. A hospital that has not filled these in prints without them.

-- AlterTable
ALTER TABLE "Hospital" ADD COLUMN     "city" TEXT,
ADD COLUMN     "state" TEXT,
ADD COLUMN     "pincode" TEXT,
ADD COLUMN     "registrationNumber" TEXT,
ADD COLUMN     "gstin" TEXT,
ADD COLUMN     "drugLicenceNumber" TEXT,
ADD COLUMN     "receiptNote" TEXT;

-- The first-time setup script used to store a made-up email address for the
-- hospital. Email is now printed on documents, so that placeholder is removed.
-- A real address entered by the owner is never touched.
UPDATE "Hospital" SET "email" = NULL WHERE "email" = 'contact@hosp001.com';
