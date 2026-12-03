import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

// Prisma 7 dropped the bundled query engine; a driver adapter is required.
// `dotenv/config` above guarantees DATABASE_URL is resolved regardless of the
// import order in index.ts.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

const prisma = new PrismaClient({ adapter });

// Money columns are exact decimals in the database. In API answers and in the
// audit log they are written as plain numbers (300, 72.5), exactly as before
// the columns were changed, so no screen has to treat an amount as text.
(Prisma.Decimal.prototype as unknown as { toJSON: () => number }).toJSON = function (this: Prisma.Decimal) {
  return this.toNumber();
};

export default prisma;
