// The Worker behind the site. Pages are static files; only the paths in run_worker_first (wrangler.jsonc)
// run this. Each app brings its own routes, mounted under its own path.
import { Hono } from 'hono';
import albums from './albums';
import type { AppEnv } from './albums/env';

const app = new Hono<AppEnv>()
  .route('/albums', albums)
  .all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
