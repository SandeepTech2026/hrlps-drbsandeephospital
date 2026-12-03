-- Catch-up migration.
-- schema.prisma already declares these two columns, but no earlier migration
-- creates them, so a database built only from the migration history (a new
-- production server, for example) was missing them and the API failed on
-- every User and Consultation query.
--
-- IF NOT EXISTS makes this safe on databases where the columns were added by
-- hand or with `prisma db push`: there it changes nothing.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "registrationNumber" TEXT;

ALTER TABLE "Consultation" ADD COLUMN IF NOT EXISTS "draftPayload" JSONB;
