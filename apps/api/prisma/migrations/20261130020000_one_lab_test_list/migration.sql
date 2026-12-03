-- One lab test list.
--
-- Until now there were two: the owner's "Lab Tests" list (LabTest) and the
-- lab tests inside "Services" (Service of type LAB_TEST). Doctors ordered and
-- the lab billed from the second, so a test added to the first never reached
-- the doctor. From here on every lab test is linked to the service it is
-- billed as, and the Lab Tests list is the only place to manage them.
--
-- Existing data is joined up, never deleted, and no price that is being
-- charged today is changed.

-- AlterTable
ALTER TABLE "LabTest" ADD COLUMN     "serviceId" TEXT;

-- 1. A lab test and a lab service with the same name in the same hospital are
--    the same test. The service price is what patients are billed today, so
--    the test takes the service's price.
WITH pairs AS (
  SELECT DISTINCT ON (s."id") t."id" AS test_id, s."id" AS service_id, s."price" AS service_price
  FROM "LabTest" t
  JOIN "Service" s
    ON s."hospitalId" = t."hospitalId"
   AND s."type" = 'LAB_TEST'
   AND lower(btrim(s."name")) = lower(btrim(t."name"))
  ORDER BY s."id", t."isDeleted", t."createdAt"
), one_per_test AS (
  SELECT DISTINCT ON (test_id) test_id, service_id, service_price FROM pairs ORDER BY test_id, service_id
)
UPDATE "LabTest" t
SET "serviceId" = p.service_id, "price" = p.service_price
FROM one_per_test p
WHERE t."id" = p.test_id;

-- 2. A lab test that had no service could not be ordered. Give it one.
WITH created AS (
  INSERT INTO "Service" ("id", "name", "type", "price", "isActive", "isDeleted", "hospitalId", "createdAt")
  SELECT 'lt-' || t."id", t."name", 'LAB_TEST', t."price", t."isActive", t."isDeleted", t."hospitalId", CURRENT_TIMESTAMP
  FROM "LabTest" t
  WHERE t."serviceId" IS NULL
  RETURNING "id"
)
UPDATE "LabTest" t SET "serviceId" = 'lt-' || t."id" WHERE t."serviceId" IS NULL AND EXISTS (SELECT 1 FROM created c WHERE c."id" = 'lt-' || t."id");

-- 3. A lab service that was not on the Lab Tests list is added to it.
INSERT INTO "LabTest" ("id", "code", "name", "price", "isActive", "isDeleted", "hospitalId", "serviceId", "createdAt")
SELECT gen_random_uuid()::text, 'LT-' || upper(substr(replace(s."id", '-', ''), 1, 8)), s."name", s."price", s."isActive", s."isDeleted", s."hospitalId", s."id", s."createdAt"
FROM "Service" s
WHERE s."type" = 'LAB_TEST'
  AND NOT EXISTS (SELECT 1 FROM "LabTest" t WHERE t."serviceId" = s."id");

-- CreateIndex
CREATE UNIQUE INDEX "LabTest_serviceId_key" ON "LabTest"("serviceId");

-- AddForeignKey
ALTER TABLE "LabTest" ADD CONSTRAINT "LabTest_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;
