-- Money is stored as an exact decimal with two places (rupees and paise)
-- instead of a floating-point number. Existing amounts are kept, rounded to
-- the paisa; an amount such as 300 or 72.5 is unchanged.

-- AlterTable
ALTER TABLE "LabTest" ALTER COLUMN "price" SET DATA TYPE DECIMAL(12,2) USING ROUND("price"::numeric, 2);

-- AlterTable
ALTER TABLE "OpVisit" ALTER COLUMN "amountPaid" SET DATA TYPE DECIMAL(12,2) USING ROUND("amountPaid"::numeric, 2);

-- AlterTable
ALTER TABLE "Medicine" ALTER COLUMN "purchasePrice" SET DATA TYPE DECIMAL(12,2) USING ROUND("purchasePrice"::numeric, 2),
ALTER COLUMN "sellingPrice" SET DATA TYPE DECIMAL(12,2) USING ROUND("sellingPrice"::numeric, 2);

-- AlterTable
ALTER TABLE "MedicineBill" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12,2) USING ROUND("amount"::numeric, 2);

-- AlterTable
ALTER TABLE "MedicineBillItem" ALTER COLUMN "unitPrice" SET DATA TYPE DECIMAL(12,2) USING ROUND("unitPrice"::numeric, 2);

-- AlterTable
ALTER TABLE "Service" ALTER COLUMN "price" SET DATA TYPE DECIMAL(12,2) USING ROUND("price"::numeric, 2);

-- AlterTable
ALTER TABLE "LabBill" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12,2) USING ROUND("amount"::numeric, 2);

-- AlterTable
ALTER TABLE "LabBillItem" ALTER COLUMN "unitPrice" SET DATA TYPE DECIMAL(12,2) USING ROUND("unitPrice"::numeric, 2);

-- AlterTable
ALTER TABLE "Purchase" ALTER COLUMN "totalAmount" SET DATA TYPE DECIMAL(12,2) USING ROUND("totalAmount"::numeric, 2);

-- AlterTable
ALTER TABLE "PurchaseItem" ALTER COLUMN "purchasePrice" SET DATA TYPE DECIMAL(12,2) USING ROUND("purchasePrice"::numeric, 2);

-- AlterTable
ALTER TABLE "Room" ALTER COLUMN "dailyCharge" SET DATA TYPE DECIMAL(12,2) USING ROUND("dailyCharge"::numeric, 2);

-- AlterTable
ALTER TABLE "Bed" ALTER COLUMN "dailyCharge" SET DATA TYPE DECIMAL(12,2) USING ROUND("dailyCharge"::numeric, 2);

-- AlterTable
ALTER TABLE "Surgery" ALTER COLUMN "estimatedCost" SET DATA TYPE DECIMAL(12,2) USING ROUND("estimatedCost"::numeric, 2);

-- AlterTable
ALTER TABLE "ProcedureBill" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12,2) USING ROUND("amount"::numeric, 2);

-- AlterTable
ALTER TABLE "Transaction" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(12,2) USING ROUND("amount"::numeric, 2);

-- AlterTable
ALTER TABLE "DischargeBill" ALTER COLUMN "totalAmount" SET DATA TYPE DECIMAL(12,2) USING ROUND("totalAmount"::numeric, 2);

-- AlterTable
ALTER TABLE "Payroll" ALTER COLUMN "baseSalary" SET DATA TYPE DECIMAL(12,2) USING ROUND("baseSalary"::numeric, 2),
ALTER COLUMN "commissions" SET DATA TYPE DECIMAL(12,2) USING ROUND("commissions"::numeric, 2),
ALTER COLUMN "deductions" SET DATA TYPE DECIMAL(12,2) USING ROUND("deductions"::numeric, 2),
ALTER COLUMN "netPay" SET DATA TYPE DECIMAL(12,2) USING ROUND("netPay"::numeric, 2);

-- AlterTable
ALTER TABLE "InsuranceClaim" ALTER COLUMN "claimAmount" SET DATA TYPE DECIMAL(12,2) USING ROUND("claimAmount"::numeric, 2),
ALTER COLUMN "approvedAmount" SET DATA TYPE DECIMAL(12,2) USING ROUND("approvedAmount"::numeric, 2);
