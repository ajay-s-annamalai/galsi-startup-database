# Google Sheets backend

The linked GALSI spreadsheet is the live startup store. Set `DATA_PROVIDER=sheets` and `GOOGLE_SHEET_ID`. This workspace's ignored `web/.env.local` is already configured with the supplied ID. Supabase and mock implementations remain selectable.

## Current connection

Read access was verified against the updated spreadsheet on November 6, 2026: 765 startups. The default life-sciences view includes 627 records; turn off “Life sciences only” to see all 765. No existing spreadsheet cells, tabs, formulas, or sharing permissions were modified during setup. With no service-account credentials, the provider uses the sheet's CSV export for live reads and clearly rejects writes. No local edits are presented as saved.

The sheet's first row groups fields. The provider locates the second row by `Startup Name` and `Website` and maps columns by name in the updated 36-column layout. Blank stage/headcount/HQ values remain unknown/null. Contacts preserve the literal Contact Source value, including correspondence references. Missing priority scores are calculated with the shared scorer; existing numeric priority scores are retained until rescoring. The app derives priority tiers from thresholds. Existing sheet records are real/user-provided, unlike the development fixtures.

`GOOGLE_SHEET_GID` optionally selects a specific worksheet. If omitted, public reads use the export's default first worksheet and authenticated reads use the first non-metadata worksheet. Set the gid if you rearrange workbook tabs.

## Enable writes

1. In a Google Cloud project, enable the **Google Sheets API**, create a service account, and create its JSON key.
2. Share this spreadsheet with that account's `client_email` as **Editor**. The app does not change sharing permissions.
3. Add the following to ignored `web/.env.local` (or server-side hosting secrets):

```dotenv
DATA_PROVIDER=sheets
GOOGLE_SHEET_ID=1bhH0DDdGGldssctCQcMTjwwMMc77bwppqWd1n7pNRRQ
GOOGLE_SERVICE_ACCOUNT_EMAIL=<client_email from the key file>
GOOGLE_PRIVATE_KEY="<private_key from the key file, with literal \\n line separators>"
```

The key can also be a quoted multiline value. When copying JSON's private_key string, use its single escaped `\n` separators. Neither credential has a `NEXT_PUBLIC_` prefix. Do not paste the key into chat, source control, or the spreadsheet. Restart Next.js after changing credentials.

```sh
npm run sheets:check --prefix web
```

The read-only diagnostic reports counts and whether credentials are configured. It never writes or prints contact data/credentials. Public read access is sufficient now; private sheets require the service account even for reads.

On the first authenticated app save, a hidden `_GALSI_App` tab is created for tool catalog, scoring settings, stable identity metadata, coordinates, and manual field locks. The visible startup worksheet keeps its current layout. Date Contacted, Meeting Date, Funding Amount, Added By, University, grouped headings and other unmapped columns remain untouched. Only changed cells and metadata are submitted in one Google Sheets `batchUpdate` request; formatting and untouched formulas are preserved. Changed values are literal strings, never formulas. Notes/outreach/startup changes persist in the visible cells; editing and unlocking fields persists lock metadata.

## Limits and concurrency

This backend is for the stated single-user workflow. Writes are queued within one server process, reread before saving to detect conflicts, and submitted as a single batch. Google Sheets has no database-style compare-and-swap: a human edit between that final read and commit, or a second server worker, can still race. Use the Supabase provider if transactional concurrency is required. Avoid sorting or moving rows while an app save is in progress. Startup identity uses domain (or name when no domain exists); duplicate identities reject with an actionable error instead of merging unrelated records. App edits preserve IDs through metadata, but manually changing a domain directly in Sheets creates a new inferred identity.

A sheet row represents one startup, one primary founder, one accelerator, and one top tool match. The current provider exposes only those relationships; representing multiple founders, sources or matches requires additional workbook tables. A tool removed or deactivated in the app clears its visible match. Settings saves rescore all rows. Missing catalog metadata defaults to the GALSI catalog already in the repository, without importing mock data into UI code.

Metadata is stored as JSON values with a 45,000-character per-entry guard. The current scale fits the linked workbook; this is not a replacement for unlimited relational storage. Pipeline triggering explicitly reports “not configured”; no fabricated scrape runs or results are produced. Scraping/GitHub Actions integration remains unfinished from the earlier backend milestones.

The frontend now displays the live spreadsheet in a searchable, sortable startup table and card grid. Selecting a company opens a profile drawer with contacts, program links, scores, tool matches, and notes. Summary cards and the active provider label use real provider data. Editing remains in the spreadsheet until write credentials and editing UI are available.

## Validation

Unit tests exercise grouped headings, CSV escaping/multiline cells, nullable fields, filtering/pagination, startup edits, locks, metadata persistence, tool removal, rescoring, preservation of unmapped columns, missing credentials, OAuth/batch request construction, and malformed data. Live authenticated writes cannot be verified until Editor credentials are configured; no cloud mutations have been attempted.

Google references: [service-account authorization](https://developers.google.com/identity/protocols/oauth2/service-account) and [Sheets batch updates](https://developers.google.com/workspace/sheets/api/guides/batch).

## Updated campaign sheet

The importer preserves `sent`, `opened`, `clicked`, and `bounced` as distinct outreach statuses. Hybrid `MedTech / Digital Health` and `Therapeutics / MedTech` labels map to Med-Tech / Devices and Therapeutics respectively. Digital Tech and Other (Environmental) remain distinct sectors and default to a zero life-sciences fit multiplier. Where the explicit Is Life Sciences? flag is blank, those two sectors are excluded from the life-sciences view; other blank flags retain the existing inclusion behavior, including unclassified rows. Explicit TRUE/FALSE flags take precedence. Sparse rows with only a startup name and contact email are retained. Existing scoring metadata receives defaults for the new sectors.

The Supabase migration `20261106000100_sheet_categories.sql` keeps its status enum, sector checks, and stored scoring settings compatible; apply it before selecting that provider. It is not needed for the live Sheets provider.
