-- The OP fee and the free follow-up period become owner settings.
-- The defaults are the values that were fixed in the program until now
-- (Rs. 300 and 15 days), so nothing changes until the owner changes them.

-- AlterTable
ALTER TABLE "Hospital" ADD COLUMN     "opFee" DECIMAL(12,2) NOT NULL DEFAULT 300,
ADD COLUMN     "followUpDays" INTEGER NOT NULL DEFAULT 15;
