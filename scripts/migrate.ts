import { migrate } from '../server/db/migrations.ts';
import { openDatabase } from './db.ts';

const { db, label } = await openDatabase();
try {
  console.log(`Migrating ${label}`);
  const applied = await migrate(db, (m) => console.log(`  ${m}`));
  console.log(applied.length ? `Applied ${applied.length} migration(s).` : 'Already up to date.');
} finally {
  await db.close();
}
