# jack.cooper-mcewan

My site, [jack.cooper-mcewan.com](https://jack.cooper-mcewan.com): the home page, my CV and my apps, built by [Astro](https://astro.build) and [Tailwind](https://tailwindcss.com) and deployed as one Cloudflare Worker.

| Path | What | Where |
| --- | --- | --- |
| `/` | Home | `site/pages/index.astro` |
| `/cv` | CV | `site/pages/cv.astro`, from `site/data/cv.yaml` |
| `/albums` | Every cover in the [1001 Albums Generator](https://1001albumsgenerator.com) pool and on every [Mercury Prize](https://www.mercuryprize.com) shortlist, with my ratings | `site/pages/albums.astro`, `site/albums/`, `src/albums/` |

## Layout

- `site/layouts/Base.astro`, `site/components/SiteNav.astro`: the page shell and header every page shares.
- `site/styles/theme.css`: the shared colours (dark and light), fonts and control styles.
- `site/nav.ts`: the site's sections, shown in the header and on the home page.
- `site/albums/`: the albums page's scripts (`client/`), bar and styles.
- `site/public/_headers`: the CSP, for the whole site. It allows no inline script or style.
- `src/index.ts`: the Worker, which mounts each app's API ([Hono](https://hono.dev)) under its path. `src/albums/` is the albums API, on D1.
- `migrations/albums/`: SQL migrations, generated from `src/albums/schema.ts` by drizzle-kit.
- `scripts/`, `tests/`: the weekly albums sync into D1, and its tests.
- `data/mercury.json`: every Mercury Prize shortlisted album. The list itself: edit it to fix a match.
- `test/`: Worker tests (Vitest). `e2e/`: browser tests of the built pages (Playwright).

## Adding an app

1. Add `site/pages/<app>.astro` using `Base`, and a line in `site/nav.ts`.
2. If it needs an API, add `src/<app>/`, mount it in `src/index.ts`, and add `/<app>/api/*` to `run_worker_first` in `wrangler.jsonc`.
3. If it stores data, give it a D1 database of its own, with its migrations in `migrations/<app>/`.

## Moving over from cqkh42/cv and cqkh42/albums

The new Worker uses the same `albums` database as the old one, so both can run side by side.

1. In Cloudflare, create a Worker from this repo named `jack-cooper-mcewan`, and check it on its `workers.dev` address.
2. Add `/albums/login` and `/albums/api/admin/*` on `jack.cooper-mcewan.com` to the Access application. If you make a new application instead, put its AUD tag in `ACCESS_AUD`.
3. Move the `jack.cooper-mcewan.com` custom domain from the old Worker to this one.
4. Copy the sync's secrets and variables to this repo (see "Sync from 1001"), run the sync here once by hand, then disable the sync workflow in `cqkh42/albums`.
5. Redirect `albums.jack.cooper-mcewan.com/*` to `jack.cooper-mcewan.com/albums` with a Cloudflare redirect rule, keeping the query string.
6. Once it's all settled, archive the two old repos and delete their Workers. Keep the `albums` and `albums-preview` databases.

# Albums

## Data model

- `albums`: our own integer id; `spotify_id` is optional and unique. Title, artist, year, genres, styles, and `covers` (image URLs on Spotify's CDN for now).
- `lists`: curated lists: `1001albums` and `mercury`.
- `album_lists`: which albums are on which list, with that list's data (the 1001 id, page URL, votes, average rating, controversy; the Mercury Prize year and `winner`).
- `ratings`: at most one per album. Whole stars 1–5 with `rated_at`, and a `favourite` flag; either can be set without the other, so a row has stars, a favourite, or both. An album with a row here can't be deleted (`ON DELETE RESTRICT`).
- `rating_imports`: albums whose 1001 rating the sync has already copied in (see below).
- `albums.apple_music_url` is retired and always empty; dropping the column would mean rebuilding `albums`.

CHECK constraints and foreign keys in D1 back up the API validation.

## API

Reads are public; writes live under `/albums/api/admin`, which Cloudflare Access protects.

| Method | Path | |
| --- | --- | --- |
| GET | `/albums/api/albums` | Every album on any list, once, with covers, 1001 page `url`, Wikipedia link, running time, rating, favourite, `ratedAt`, and `lists` (`[{"list": "mercury", "year": 2024, "winner": true}, …]`). The edge keeps it for 60 s; a write clears it. |
| GET | `/albums/api/me` | Who is signed in, whether they can rate, and the sign-in link |
| PUT | `/albums/api/admin/ratings/:albumId` | `{"rating"?: 1-5, "favourite"?: bool}`, at least one. Whatever is left out is kept, and an unrated album can be a favourite; `rated_at` moves only when the stars change |
| DELETE | `/albums/api/admin/ratings/:albumId` | Clear the stars (a favourite stays a favourite) |

### Access

The site and its ratings are public; only signed-in users can rate. One Access application (self-hosted) on `jack.cooper-mcewan.com` covers two paths, `/albums/login` and `/albums/api/admin/*`, with an Allow policy for my email. Leave its *Cookie Path Attribute* off, so the sign-in cookie is sent across the whole site and the page can tell I'm signed in.

`/albums/login` just redirects home once Access has signed you in. The Worker verifies the Access JWT itself (RS256, header on protected paths, `CF_Authorization` cookie elsewhere) against `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `wrangler.jsonc`. Until both are set, nobody can rate. Who can sign in is the Access policy's job, so keep it to my email. Every write is logged with the signed-in email.

### Previews and backups

Pull request previews (Workers Builds) bind `DB` to their own database, `albums-preview`, and have the Access vars blanked, so they can't read or write production. They call themselves "Albums PR" (`site/albums/name.ts`), so one added to a home screen is easy to tell apart. The weekly sync applies migrations to it through `wrangler.preview-migrations.jsonc` and loads the same albums, with the 1001 ratings standing in for the site's.

Ratings are backed up by D1 Time Travel, which keeps point-in-time history (30 days on the Workers paid plan, 7 on free): `npx wrangler d1 time-travel restore albums --timestamp=...`. `ON DELETE RESTRICT` on `ratings` stops an album delete or table rebuild from taking ratings with it.

## Sync from 1001

The workflow runs every Monday and can be run by hand from the Actions tab. It applies pending migrations, upserts albums and stats, takes albums that left the pool off the list (keeping them and any rating), copies in 1001 ratings, then fills in missing Wikipedia links and running times. Everything is read from and written to D1 directly (`wrangler d1 execute`), nothing is kept in the repo, and every write goes to `albums-preview` too. It needs the repository secret `CLOUDFLARE_API_TOKEN` (Account > D1 > Edit) and the repository variable `CLOUDFLARE_ACCOUNT_ID`.

`scripts/sync_sql.py` writes the SQL; D1 runs each batch as one transaction, so the script makes sure no statement can fail it:

- **Albums are matched by Spotify id.** When an album's Spotify id changes upstream, 1001 keeps the album's own id (stored as `album_lists.external_id`), so the sync finds the album by that and gives it the new Spotify id. It keeps its own id, and with it its rating, link and running time. If another album already holds the new Spotify id, both are left as they are (nothing is deleted), and the list entry never collides.
- **One bad row can't fail the sync.** An album the database's CHECK constraints would refuse (blank title, year outside 1900–2100, negative votes, an average outside 0–5, a NaN) is skipped with a warning in the run log and stays on the list unchanged. A download of fewer than 1000 albums is refused outright, as a bad one.
- **Each 1001 rating is copied in once.** `rating_imports` records every album whose 1001 rating the sync has seen. A rating is copied in only for an album with no rating and no import record, so a rating made on the site always wins, and a rating cleared on the site stays cleared. A favourite with no stars gets the 1001 stars and stays a favourite.

The API has no Wikipedia link for most albums, so `scripts/fetch_links.py` looks them up into `albums.wikipedia_url` (never replacing one). Every run, for every album still without a link, it first asks Wikidata in bulk (items carrying the album's Spotify ID, P2205), then reads the album's 1001 page, one at a time in a random order for up to 20 minutes, slowing down on 429 and stopping on 403, since the site rate-limits hard. Albums it doesn't reach are tried again next run.

Album running times come from the Spotify Web API: `scripts/fetch_durations.py` sums each album's track lengths into `albums.duration_ms`, again only for albums without one. It uses a Spotify developer app (client-credentials flow) through the repository secret `SPOTIFY_CLIENT_SECRET` and `SPOTIFY_CLIENT_ID` (a repository variable or secret), and does nothing without them. Since February 2026 a development-mode app needs its owner on Spotify Premium and gets one call per album (no batch lookup) and a few hundred calls a day; when Spotify asks for a long pause the script stops and carries on next week.

Both lookup scripts write to D1 as they go and never fail the sync.

## Mercury Prize

The Mercury Prize list lives in the repo, as `data/mercury.json`: one line per shortlisted album since 1992, with its year, whether it won, its artist and title (as Wikipedia writes them), its Spotify id (or `null` where Spotify has none) and its Wikipedia link. To fix a wrong or missing match, edit the line and commit; a push to main that changes the file loads it straight away.

`scripts/sync_mercury.py` runs in the weekly workflow, before the lookups, and makes the `mercury` list match the file. Each entry is keyed `2024-english-teacher-this-could-be-texas`. It goes to the album with its Spotify id (an album already in D1, most often a 1001 album so it keeps one tile and one rating, else a new one with Spotify's covers), or with no id, to an album in D1 with the same title and artist (written as loosely as "Roni Size" for "Roni Size & Reprazent"), else a new album with no cover. An entry whose album changes moves to the new one, keeping a rating where it can; one taken out of the file leaves the list, and an album left on no list, unrated, is deleted. Spotify is asked only for Spotify ids D1 doesn't have yet, so most weeks not at all.

New shortlists are added with `scripts/draft_mercury.py` (or the **Draft Mercury Prize entries** workflow). It reads the shortlists table in Wikipedia's Mercury Prize article, adds the albums the file lacks and takes the article's winners, and gives each new album the Spotify id Wikidata has for its Wikipedia article, else the one Spotify's search finds (editions, and a composer's name before a classical title, set aside), else from the artist's own albums on Spotify. `--retry` searches again for every album still without an id. For each miss it lists what Spotify offered. Check its guesses before committing.

`.github/workflows/watch-mercury.yml` reads the same Wikipedia table on the 1st and 15th of each month and, if it has albums or winners the file lacks, opens an issue naming them (or updates the open one), so a new shortlist or winner is noticed without anyone looking.

Running the workflow by hand from a pull request's branch applies that branch's migrations to `albums-preview` and runs the 1001 and Mercury syncs there only, so the preview can show it. It never touches the live database. Tick **reset_mercury** to clear the preview's Mercury list first (with the albums only it held, none of them rated) and load it again from the file.

## Local development

```sh
npm install
echo "ALLOW_UNAUTHENTICATED_WRITES=true" > .dev.vars
npm run db:migrate:local
D1_LOCAL=1 python3 scripts/sync_sql.py   # fills the local database from the 1001 API
npm run build && npm run dev
npm test           # Worker tests, and the page's sorting and search
npm run test:page  # the built page in Chromium (once: npx playwright install chromium)
npm run typecheck
npm run lint       # Biome, for src/, test/, e2e/ and site/client/
pip install ruff==0.16.9 pytest==9.1.1
pytest && ruff check && ruff format --check   # sync script tests and lint
```

Change the schema in `src/albums/schema.ts`, then `npm run db:generate` to write a migration. Merging it to main applies it to D1. The migration and the new Worker code deploy at the same moment, in no fixed order, so add a column in one merge and start reading it in a later one.
