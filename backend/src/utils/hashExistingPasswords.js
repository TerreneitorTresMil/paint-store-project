import 'dotenv/config';
import prisma from '../config/prisma.js';
import { hashPassword, isBcryptHash } from './password.js';

const migrateExistingPasswords = async () => {
  const users = await prisma.users.findMany({
    select: {
      id: true,
      email: true,
      password: true,
    },
    orderBy: { id: 'asc' },
  });

  let migrated = 0;
  let alreadyHashed = 0;

  for (const user of users) {
    if (isBcryptHash(user.password)) {
      alreadyHashed += 1;
      continue;
    }

    const hashedPassword = await hashPassword(user.password);
    await prisma.users.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        updated_at: new Date(),
      },
    });
    migrated += 1;
  }

  console.log(
    JSON.stringify({
      status: 'completed',
      totalUsers: users.length,
      migrated,
      alreadyHashed,
    })
  );
};

migrateExistingPasswords()
  .catch((error) => {
    console.error('Failed to migrate existing passwords:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
