import { defineConfig } from 'drizzle-kit';

// `npm run db:generate` writes SQL migrations to ./migrations/albums, which wrangler applies to D1.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/albums/schema.ts',
  out: './migrations/albums',
});
