import { PrismaClient } from '@prisma/client';
import { signAccessToken } from './src/services/token.service';
const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findUnique({ where: { username: 'admin' } });
  const token = await signAccessToken(user.id, user.role, user.hospitalId!);
  console.log(token);
}

main().catch(console.error).finally(async () => { await prisma.$disconnect(); });
