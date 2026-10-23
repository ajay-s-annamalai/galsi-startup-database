# Data provider contract

UI pages and server actions import `getDataProvider()` from `lib/data/index.ts`. The module is server-only. UI must never import fixtures or the mock provider. All interface methods are asynchronous; results are detached copies. Timestamps are ISO 8601 UTC strings. Absent optional domain values use null. Unknown IDs return null only from getStartup; updateStartup, unlockField, and getPipelineRun reject. deleteTool is idempotent.

## Startup methods

- `listStartups(q)`: case-insensitive substring search across name, descriptionShort, descriptionLong. Trim search whitespace. Filter groups combine with AND; values within a group combine with OR. Empty filter arrays impose no restriction. Source IDs match any source link. lifeSciencesOnly defaults to true. Sort keys: name, vertical, stage, hqCity, employeeCountMax, priorityScore, outreachStatus, updatedAt. Default sort priorityScore descending. String sorts are case-insensitive; numeric sorts numeric; stage/status sorts lexical. Nulls sort last in either direction. Break ties by ID ascending. Pages are one-based, default 1; pageSize defaults 25 and clamps to 1–100. Out-of-range pages have empty items and retain requested page. total is the filtered count before pagination; totalPages is ceil(total/pageSize), zero for no matches.
- `getStartup(id)`: full startup, source links, contacts, all matches (score descending), and per-factor score breakdown; null for absent ID.
- `updateStartup(id, patch)`: partial update of editable fields only. Every supplied key is added once to lockedFields, including notes and outreachStatus. Preserve other fields, set updatedAt, return full detail. Pipeline ingestion must not overwrite locked fields. Reject invalid values and unknown keys. Recompute derived scores when scoring inputs change.
- `unlockField(id, field)`: removes a field lock, without changing the current value; idempotent for already unlocked fields. Updates updatedAt. Future ingestion may replace that value.
- `exportStartupsCsv(q)`: identical filtering/sorting to listStartups, ignoring page/pageSize. UTF-8 CSV, CRLF rows, one header even when empty. Columns: id,name,vertical,stage,hqCity,hqState,hqCountry,priorityTier,priorityScore,outreachStatus. Quote cells containing comma, quote or newline, double embedded quotes. Prefix spreadsheet formula-leading text (=,+,-,@) with apostrophe.
- `getFilterOptions()`: distinct non-null values from the full dataset, including non-life-sciences records; alphabetical strings/source names, full stage/status enums. Independent of current query.

## Catalog, settings, and runs

- `listTools()`: all tools including inactive; detached copies. `upsertTool(input)`: missing ID creates UUID; supplied ID must exist. Validate nonempty name, enums and arrays. `deleteTool(id)`: hard delete and remove its matches; missing ID is a no-op.
- `listSources()`: all sources with latest health errors, including manual seeds.
- `getScoringSettings()`: detached current settings. `updateScoringSettings(s)`: replace validated settings and synchronously rescore all records. Weights must be finite, nonnegative, with positive total; normalized by their total. Multipliers 0–1; thresholds 0 ≤ medium < high ≤ 100; match blend weights nonnegative and sum to one. Returns saved settings.
- `triggerPipelineRun({mode, sourceIds})`: creates queued run. all selects all sources; sources requires nonempty known IDs; rematch changes only matches/scores. Mock advances to running after 1 second and succeeded after 10 seconds, derived from timestamps during reads so no background timer is required. Milestone 2 adds source counts and deterministic occasional source errors. Partial source errors do not necessarily fail a run.
- `getPipelineRun(id)`: latest run state. `listPipelineRuns(limit=20)`: newest first, at most limit entries; zero/negative returns empty.

## Milestone status

Milestone 1 deliberately has empty startup/source collections. Startup query, editing, CSV row serialization, source counts/errors, matching, and rescoring semantics above are the target contract implemented with fixtures in milestone 2. Current tests cover the empty baseline, catalog/settings operations, and run lifecycle; fixture-dependent contract cases will be added in milestone 2. Do not interpret the skeleton as completed data behavior.

To add Supabase: implement DataProvider server-side, add an explicit DATA_PROVIDER branch, and run the exported providerContract suite with an isolated test database. Expand the same suite for populated records rather than duplicating provider-specific expectations. The singleton mock persists only within one server process; server restarts, hot reloads, and separate workers may reset/isolate state.

## Backend milestone 1 implementation

The semantics above are implemented by `supabase/provider.ts` without changing the domain interface or UI. The mock remains the empty baseline described above. The factory now selects `mock` (default) or `supabase`, maintains separate process-local provider instances, and rejects unknown modes. Set server-side `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for Supabase. A native-fetch PostgREST client validates all responses with Zod and never includes database error details or credentials in thrown errors. Its implementation is marked `server-only`.

Search deliberately uses literal, case-insensitive substring matching to preserve the existing contract, including `%`/`_` as literal characters. The generated Postgres full-text index is present for future uses but is not substituted for those semantics. Filtering and sorting run in SQL before pagination. CSV and filter options use scalar JSON RPCs to avoid PostgREST's row cap silently truncating arrays. CSV export and settings rescore currently materialize the selected/all records on the server; this is appropriate for the expected university startup dataset and should be revisited for very large collections.

The scorer normalizes factor weights to total 100; team size uses the midpoint of a known min/max range, or the one known bound. A known team under two gets 0.2; unknown vertical gets 0.5. Dates use UTC calendar-year boundaries, rounded totals retain two decimal places, and tiers compare that total to thresholds. Funding dates in the future count as recent. Null stage is not allowed: use `unknown`. The shared JSON parity vectors document deterministic samples.

Settings saves and edited startup scores are committed in one SQL transaction. The provider snapshots scoring inputs plus a revision, computes with `lib/scoring.ts`, and calls `galsi_commit`. Triggers bump the revision on startup/contact/match/tool changes. A competing write invalidates a snapshot, causing up to four attempts. If all attempts conflict, the caller receives a retry error. Failed score writes roll back settings/edits. Derived score refreshes update `updatedAt` but never add locks. Incoming patch keys are runtime-validated; locked keys remain camelCase in `locked_fields`.

`unlockField` updates only lock metadata/value timestamps. It is idempotent and does not reset the field's value. Pipeline startup ingestion must call `galsi_ingest_startup`; it checks locks under the same settings-row serialization lock. This helper rejects unrelated/derived fields rather than allowing automatic ingestion to edit outreach status, notes or priority. Direct service-role full-row writes are not a supported pipeline ingestion path.

Tool create/update/deactivate/delete persist through PostgREST. Deletion cascades matches; tool writes then synchronously refresh startup scores against currently active startup-audience matches. Tool matching itself remains a later pipeline milestone. A catalog write and its subsequent score refresh are separate transactions; if refresh fails, the catalog write remains persisted and the error is surfaced. Re-saving scoring settings can retry the full rescore.

`triggerPipelineRun` has an injectable dispatcher to separate persistence from GitHub network behavior. It validates selected source IDs and creates a queued row only when dispatch is configured. Dispatcher failure marks the row failed, records a sanitized error and finished time, and throws with the run ID. The production factory has no dispatcher until milestone 6. Tests inject a no-network stub; their queued runs do not represent real scraping jobs. `getPipelineRun` and `listPipelineRuns` read stored state without simulated advancement. The workflow will own status updates, summary, counts, GitHub URL, token totals and cost.

All nine tables have RLS without public policies. RPCs use security invoker, explicit empty search paths, and service-role-only execution grants. Database tests cover RLS, grants, function permissions, enums, indexes and uniqueness; HTTP integration tests verify anonymous requests are denied.

## Google Sheets provider

`DATA_PROVIDER=sheets` selects `sheets/provider.ts`. Live records are mapped from the supplied two-header-row spreadsheet. Server-only Google credentials enable writes; without them the provider reads public CSV and rejects writes explicitly. See [setup, mapping, and concurrency limits](sheets/README.md). The single-row workbook layout currently represents one founder/source/top match per startup. Pipeline methods report that scraping is unconfigured. UI and domain interfaces remain unchanged.
