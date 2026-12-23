import { setupDatabase } from '../lib/setup.js';

if (!process.env.DATABASE_URL) {
  console.warn('DATABASE_URL is not set: skipping database setup. Connect Neon to the project, then redeploy.');
} else {
  await setupDatabase();
  console.log('Database is ready.');
}
