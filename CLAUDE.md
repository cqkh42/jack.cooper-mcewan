# CLAUDE.md

Read `README.md` first. It covers the layout, the commands, adding an app, the albums data model and API, and the weekly sync. This file only adds what to run before a pull request and the rules that are easy to miss.

## Before a pull request

These are the checks CI runs (`.github/workflows/ci.yml`):

```sh
npm run typecheck
npm run lint
npx drizzle-kit check
npm test
npm run build
npx wrangler deploy --dry-run --outdir /tmp/worker-bundle
npm run test:page
ruff check && ruff format --check && pytest   # versions in the README
```

- `npm run test:page` tests the built files in `_site/`, so build first. Don't run it alongside `npm run build` or the wrangler dry run: both rewrite `_site/`, and tests then fail for no real reason.
- The browser tests use a stand-in API (`e2e/api.ts`), so they don't exercise the Worker; `test/` does that.

## Production

- Merging to main deploys the site, and applies any new migration to the live database.
- Don't run `npm run db:migrate:remote` or any wrangler command with `--remote` unless asked. The scripts in `scripts/` write to the live database unless `D1_LOCAL=1` is set.
- Ratings made on the site exist nowhere else, so no sync can restore them. Don't weaken `ON DELETE RESTRICT` on `ratings`, or the rules that stop the sync overwriting a rating made or cleared on the site.

## Easy to miss

- **Database columns:** add a column in one merge and start reading it in a later one. The migration and the Worker deploy at the same moment, in no fixed order.
- **Migrations:** change `src/albums/schema.ts`, then run `npm run db:generate`. Don't edit a migration that has been merged.
- **Content Security Policy:** no inline scripts or styles, including `style="..."` attributes. A new cover image host goes in both `site/public/_headers` and `COVERS` in `site/albums/client/albums.ts`.
- **Worker routes:** only paths in `run_worker_first` in `wrangler.jsonc` are sure to reach the Worker, so a new API or redirect needs adding there.
- **Writes** to the albums API belong under `/albums/api/admin/`, the path Cloudflare Access protects.
- **Python scripts** use the standard library only. Ruff and pytest are for development.
