import { NestFactory } from '@nestjs/core';
import * as bcrypt from 'bcryptjs';
import { AppModule } from '../app.module';
import { UsersService } from '../users/users.service';
import { Role } from '../common/role.enum';

// Creates the first ADMIN account (admins cannot self-register).
// Usage: set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env, then run: npm run seed:admin
async function seedAdmin() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) {
      throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env');
    }

    const users = app.get(UsersService);
    if (await users.existsByEmail(email)) {
      console.log(`Admin ${email} already exists - nothing to do`);
      return;
    }

    await users.create({
      email,
      passwordHash: await bcrypt.hash(password, 10),
      firstName: 'System',
      lastName: 'Admin',
      role: Role.ADMIN,
    });
    console.log(`Admin ${email} created`);
  } finally {
    await app.close();
  }
}

seedAdmin().catch((err) => {
  console.error(err);
  process.exit(1);
});
