import { Prisma } from '@prisma/client';

/**
 * Money is stored as an exact decimal (two places) in the database. In code
 * it is worked with as an ordinary number and rounded to paise with
 * roundMoney() before it is stored, which is exact for any amount a hospital
 * bills. This turns a stored amount into that number; empty reads as zero.
 */
export function num(value: Prisma.Decimal | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return typeof value === 'number' ? value : value.toNumber();
}
