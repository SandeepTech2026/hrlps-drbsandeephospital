UPDATE "User" SET "hospitalId" = (SELECT id FROM "Hospital" LIMIT 1) WHERE "hospitalId" IS NULL;
UPDATE "Patient" SET "hospitalId" = (SELECT id FROM "Hospital" LIMIT 1) WHERE "hospitalId" IS NULL;
UPDATE "LabOrder" SET "hospitalId" = (SELECT id FROM "Hospital" LIMIT 1) WHERE "hospitalId" IS NULL;
UPDATE "Consultation" SET "hospitalId" = (SELECT id FROM "Hospital" LIMIT 1) WHERE "hospitalId" IS NULL;
UPDATE "OpVisit" SET "hospitalId" = (SELECT id FROM "Hospital" LIMIT 1) WHERE "hospitalId" IS NULL;
UPDATE "QueueEntry" SET "hospitalId" = (SELECT id FROM "Hospital" LIMIT 1) WHERE "hospitalId" IS NULL;
