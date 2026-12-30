# GALSI startup database

Private life sciences startup workspace. Frontend milestone 1 and **backend milestone 1** are implemented. The UI now includes a startup directory with table/card views, live spreadsheet records, search, sector/priority/outreach filters, sorting, pagination, CSV export, and a profile drawer. Refresh/Tools/Sources/Settings pages are not yet built. The DataProvider/domain interfaces remain unchanged.


## Current backend: Google Sheets

Local development now uses the supplied Google spreadsheet through `DATA_PROVIDER=sheets`; live reads were verified with 765 startup records (November 6, 2026). Configure `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_PRIVATE_KEY` server-side and share the sheet with that account as Editor to enable saves. No spreadsheet mutations have been made during setup. See [Sheets setup and limits](web/lib/data/sheets/README.md). `npm run sheets:check --prefix web` performs a read-only connection check. The mock and Supabase providers remain available.

## Run the existing frontend

Node 22.12+ is required (validated with Node 24).

```sh
cd web
npm ci
cp .env.example .env.local
npm run dev
```

Open the localhost URL printed by Next.js. Login is disabled; the directory, details, and CSV export are accessible directly. The example config defaults to `DATA_PROVIDER=mock`, which needs no database or API keys. The current local config uses `sheets`. Mock edits are process-local and reset on restart.

## Backend milestone 1

- Supabase/Postgres migrations mirror the domain types in snake_case, with foreign keys, enums, constraints, domain uniqueness, generated full-text search vector and GIN index.
- RLS is enabled on all nine tables with no public policies. Anonymous/authenticated grants and RPC execution privileges are revoked. Only server-side service-role access is supported.
- The seed contains 16 sources, 12 GALSI tools, default scoring settings, and six clearly fictional test startups. These are development records, not discovered companies. Source URLs and scraping permissions are pending the milestone 2 source report.
- `SupabaseDataProvider` implements filtering, stable sorting/pagination, detail projections, CSV export, edits/locks, tool management, source health, settings/rescoring, and run persistence.
- Shared `web/lib/scoring.ts` supplies scoring for provider mutations and seed generation. Settings and calculated scores commit together with revision checks; concurrent edits retry rather than silently overwriting newer data.
- The mock provider remains the milestone 1 empty skeleton; its existing contract tests still pass.

## Local Supabase setup

Install a Docker-compatible runtime. This workspace was tested with a dedicated Colima profile; Docker Desktop also works.

```sh
# macOS alternative to Docker Desktop
brew install colima docker
colima start --profile galsi --cpu 2 --memory 4 --disk 30

# From repository root; CLI is installed by npm ci in web
python3 scripts/local-supabase.py start
```

The helper detects the dedicated Colima socket when present, otherwise uses your configured Docker runtime. It starts only the database, API gateway, REST API, and auth dependencies. It suppresses local credentials in its output. No Supabase account or cloud project is needed. CLI config lives in `supabase/config.toml`.

The following command **recreates the isolated local database**, applying migrations and fictional seed from scratch. Do not run it against data you want to retain. It explicitly uses `--local`, never a linked/cloud database.

```sh
python3 scripts/local-supabase.py reset
```

To opt into Supabase for local development, obtain the local URL/service-role key privately from `web/node_modules/.bin/supabase status` and put them in ignored `web/.env.local`:

```dotenv
DATA_PROVIDER=supabase
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_SERVICE_ROLE_KEY=<local service-role key>
```

Restart Next.js after changing provider configuration. No UI component imports a provider implementation. The directory shows live records and labels the active provider in its header and footer. The default remains mock until explicitly switched.

## Verification

```sh
npm test --prefix web
npm run typecheck --prefix web
npm run test:supabase --prefix web
python3 scripts/local-supabase.py test
python3 scripts/local-supabase.py lint
npm run build --prefix web -- --webpack
```

Validated: 24 unit/mock tests, 23 Supabase contract/integration tests, 12 SQL schema/security checks, strict TypeScript, clean SQL lint, and production Webpack build. Normal unit tests intentionally skip local database integration; `test:supabase` runs it separately against the real local Supabase stack. The runner obtains credentials from CLI status in memory and refuses non-local URLs. Tests mutate the local fictional dataset, restore modified sample fields/settings, and must not target production.

Webpack is used because the execution sandbox blocks Turbopack's helper port. No cloud deployment was performed. The visual directory was checked over HTTP against the live sheet: all four startup names rendered, filtering returned HTTP 200, and CSV export returned HTTP 200. Browser interaction has not been automated.

## Seeds and contracts

```sh
npm run seed:generate --prefix web
```

The generator uses `web/lib/data/seed/*.json`, runtime domain validators, and the shared TypeScript scorer to produce `supabase/seed.sql`. The scoring seed reference date is fixed at 2026-10-21 for reproducibility. The catalog is confidential: keep the repository private. Keep this repository private.

See [provider contract and implementation notes](web/lib/data/README.md). `web/lib/data/provider.contract.ts` exports the reusable suite; `provider.contract.test.ts` runs it against the mock, and `supabase/provider.integration.test.ts` runs that same suite against Supabase plus populated-data/security tests.

The SQL ingestion RPC `galsi_ingest_startup` applies only unlocked scraped fields and serializes against edits. Pipeline ingestion must use it rather than writing full startup rows. The public TypeScript interface and camelCase lock keys are unchanged.

## Pipeline boundaries and next milestones

Workflow dispatch is injected behind the provider's run interface. Contract tests use a local stub, not GitHub. Production dispatch is deliberately unconfigured until backend milestone 6: calling `triggerPipelineRun` without it throws before inserting an orphaned run. A configured dispatcher failure records a failed run with a sanitized explanation. No scraping, LLM calls, or GitHub workflow is executed in milestone 1.

For scoring parity, the planned approach is **(b), a Python port tested against shared JSON vectors**. `shared/scoring-vectors.json` is already consumed by the TypeScript tests. Python parity will be added with pipeline scoring in milestone 5. This keeps the long-running workflow self-contained without adding a privileged HTTP rescoring endpoint. Settings edits already rescore synchronously using the TypeScript module.

Login has been removed for now. `APP_PASSWORD`, `SESSION_SECRET`, and `AUTH_SECRET` are no longer required. The legacy `/login` URL redirects to the directory.

Remaining backend milestones:

1. **Next:** inspect all 16 source sites, robots.txt and terms; present `pipeline/SOURCES_REPORT.md` before implementing adapters, then JHU/Harvard/ATDC discovery, dedupe and upsert.
2. Remaining adapters or explicit seed CSVs.
3. Enrichment, filtering, classification, geocoding and cost logging.
4. Matching and Python scoring parity.
5. GitHub Actions dispatch and run progression.
6. Vercel/Supabase deployment and first-run checklist.

Environment templates at root and `web/.env.example` include `DATA_PROVIDER`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `GITHUB_TOKEN`, `GITHUB_REPO`, `GITHUB_WORKFLOW_REF`, and `SCRAPER_CONTACT_EMAIL`. Select an Anthropic model when implementing enrichment. The GitHub token must be restricted to Actions write permission on this private repository. Pipeline secrets will live in GitHub Actions; the service-role key is never public or browser-side. Do not put actual secrets in tracked files.

No deployment has been made. When that milestone arrives, Vercel's project root is `web`; configure server-side data-provider secrets there. Scraping/Playwright always runs in GitHub Actions, never Vercel.

To stop the local backend on this setup:

```sh
web/node_modules/.bin/supabase stop
colima stop --profile galsi
```

### Local outreach CSV

From the repository root, run `cd web` and then
`OUTREACH_CSV="../outputs/outreach-1230/GALSI Contacts.csv" npm run dev -- --hostname 127.0.0.1 --port 3012`.
The dashboard reads the local file on page load. Search and filters apply to CSV exports. The Excel copy is a separate snapshot. Omit OUTREACH_CSV to return to the configured provider.

Production uses a snapshot of the cleaned CSV stored in the server-side
`OUTREACH_CSV_GZIP` variable (gzip followed by base64). The directory and
full CSV export are public. Only use data approved for public release.
Local `OUTREACH_CSV` takes precedence. When both variables are absent,
the dashboard uses the configured data provider.
