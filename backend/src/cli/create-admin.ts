/**
 * Crea (o restablece) el primer Super Usuario sin dejar contrasenas en el codigo.
 *
 *   ADMIN_DUI=01234567-8 ADMIN_NAME="Nombre" ADMIN_PASSWORD='...' node dist/cli/create-admin.js
 *
 * Variables opcionales: ADMIN_EMAIL, ADMIN_PHONE.
 */
import { PrismaClient, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { PASSWORD_MESSAGE, PASSWORD_PATTERN } from '../common/utils/validation';

async function main(): Promise<void> {
  const dui = process.env.ADMIN_DUI?.trim() ?? '';
  const name = process.env.ADMIN_NAME?.trim() ?? '';
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (!/^\d{8}-\d$/.test(dui)) throw new Error('ADMIN_DUI es obligatorio con formato 00000000-0.');
  if (name.length < 2) throw new Error('ADMIN_NAME es obligatorio.');
  if (!PASSWORD_PATTERN.test(password)) throw new Error(`ADMIN_PASSWORD: ${PASSWORD_MESSAGE}`);

  const prisma = new PrismaClient();
  try {
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() || null;
    const user = await prisma.user.upsert({
      where: { dui },
      update: { name, passwordHash, role: UserRole.SUPER_USUARIO, active: true, failedLoginAttempts: 0, lockedUntil: null },
      create: { name, dui, email, phone: process.env.ADMIN_PHONE?.trim() ?? '', role: UserRole.SUPER_USUARIO, hiredAt: new Date(new Date().toISOString().slice(0, 10)), passwordHash },
    });
    await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
    await prisma.auditLog.create({ data: { actorId: user.id, action: 'SUPER_USUARIO_CLI', entity: 'User', entityId: user.id } });
    console.log(`Super Usuario listo: ${user.name} (${user.dui}).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
