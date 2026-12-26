import { migrate } from '../server/db/migrations.ts';
import { seedDemoData } from '../server/seed/demo.ts';
import { isProductionTarget, openDatabase } from './db.ts';

if (isProductionTarget()) {
  console.error('Refusing to load demo data into a production environment.');
  process.exit(1);
}

const { db, label } = await openDatabase();
try {
  console.log(`Seeding ${label}`);
  await migrate(db, (m) => console.log(`  ${m}`));
  const result = await seedDemoData(db, { password: process.env.DEMO_PASSWORD, log: (m) => console.log(`  ${m}`) });
  if (result.seeded) {
    console.log(`\nDemo accounts (password: ${result.password}):`);
    for (const a of result.accounts ?? []) console.log(`  ${a.role.padEnd(9)} ${a.email}`);
  }
} finally {
  await db.close();
}
