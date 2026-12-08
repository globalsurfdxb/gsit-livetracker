# GS IT Website Go-Live Tracker

Internal portal for managing the go-live of the new **gs-it.ae** website. Every page in the website menu (153 pages from the
“Final Menu” workbook) moves through a fixed chain of approval stages. Each stage has an owner and a checklist; a
stage can be approved only when every checklist item is ticked, and the next mandatory stage opens only after the
previous one is approved.

| Order | Key     | Stage          | Owner          | Optional |
|-------|---------|----------------|---------------|----------|
| 1     | `mkt` | Marketing      | see staff file | No |
| 2     | `content` | Content writing | see staff file | No |
| 3     | `seo` | SEO            | see staff file | No |
| 4     | `tech` | Technical      | see staff file | No |
| 5     | `qa` | QA             | see staff file | No |
| 6     | `afsal` | Review         | see staff file | No |
| 7     | `ads` | Ads            | see staff file | **Yes** |
| 8     | `gm` | Final approval | see staff file | No |

Stages, owners and checklists are editable in **Admin → Stages & checklists**.

## Stack

Next.js 15 (App Router, TypeScript, route handlers) · PostgreSQL 16 · Prisma 6 · Auth.js v5 (credentials) ·
Tailwind CSS 4 + shadcn/ui · Recharts · TanStack Table · Zod · ExcelJS · Vitest · Playwright.

## Setup

Requirements: Node.js 20.12+ and either Docker or nothing else (an embedded PostgreSQL is included for machines
without Docker).

```bash
npm install
cp .env.example .env          # then set AUTH_SECRET (npx auth secret) and the seed passwords
```

Start PostgreSQL — **one** of:

```bash
npm run db:up                 # Docker Compose: postgres:16-alpine on localhost:5432
npm run db:embedded           # no Docker: embedded PostgreSQL 16, data in ./.pgdata (keep this terminal open)
```

Create the schema, seed stages/users and import the menu. The menu workbook (`GS_IT_Final_Menu.xlsx`) is internal
and not in the repository — place it in the project root first (any `*.xlsx` there is git-ignored):

```bash
npm run db:deploy             # apply migrations (use npm run db:migrate while developing the schema)
npm run db:seed               # admin, stage owners, viewer, 8 stages, draft checklists
npm run import:menu -- ./GS_IT_Final_Menu.xlsx
# or all three at once:  npm run setup
```

Run:

```bash
npm run dev                   # http://localhost:3000
npm run build && npm start    # production
```

### Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `AUTH_SECRET` | Secret for signing session tokens — generate with `npx auth secret` |
| `AUTH_TRUST_HOST` | `true` when running behind a proxy or with `next start` outside Vercel |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | First admin account created by the seed (required, no defaults) |
| `SEED_DEFAULT_PASSWORD` | Initial password for the seeded stage owners and viewer (required) |
| `DIRECT_URL` | Non-pooled connection for `prisma migrate` (Neon: host without `-pooler`; locally same as `DATABASE_URL`) |

### Staff accounts

Staff names and emails are **not stored in the repository**. The seed reads them from
`prisma/staff.local.json` (git-ignored); without it, the placeholder `prisma/staff.example.json` is used.

```bash
cp prisma/staff.example.json prisma/staff.local.json   # then fill in real names and emails
```

The file maps each stage key (`mkt`, `content`, `seo`, `tech`, `qa`, `afsal`, `ads`, `gm`) to its owner (`name`, `email`,
`team` label shown on the stage) and optionally defines a read-only `viewer`. The admin account comes from
`SEED_ADMIN_EMAIL`. Seeded users start with `SEED_DEFAULT_PASSWORD` (admin: `SEED_ADMIN_PASSWORD`); the seed refuses
to run if either is missing. Accounts can also be created and assigned in **Admin → Users** at any time.

### Passwords

- **Every user** can change their own password under **My account** (`/account`, click your name in the header).
  The current password is required; new passwords need at least 10 characters.
- **Admins** can reset anyone's password in **Admin → Users → Edit**, then share it with the user.
- **Admins** can also change a user's name and sign-in email there. The password stays the same and the user signs in
  with the new email; emails must be unique.
- There is no emailed reset link yet; the login page tells users to ask an admin.

## Excel import

`npm run import:menu -- <file.xlsx> [--dry-run]` and **Admin → Import** share one parser
(`src/lib/import/menu.ts`):

- reads the sheet `"Final Menu "` (trailing space; a trimmed match is also accepted), finds the header row by
  `No.`, trims and collapses whitespace in every cell;
- numbered rows are level-1 pages (code `10`); a row with an empty `No.` continues the last numbered row — the
  level-2 column adds a child of the last level-1 page (`10.4`), the level-3 column a child of the last level-2
  page (`10.4.1`);
- upserts categories, sections and pages keyed on code, so re-running is safe and never touches progress;
- pages that disappear from the file are reported as “missing” and left in place — nothing is deleted by an import.

The current workbook yields **153 pages: 83 level-1, 59 level-2, 11 level-3**.

Pages added manually (Pages → *Add page*, any admin or member) get a `C` code segment (`C1`, `10.C1`) so they can never
collide with codes from a later import. Only these custom pages can be deleted, and only by an admin.

## Workflow rules

All rules live in `src/lib/workflow/rules.ts` (pure functions, unit-tested) and are applied by
`src/lib/workflow/service.ts`, which wraps every action in one database transaction: lock the page row → check
permission and version → validate → write change + ActivityLog entry → re-normalise statuses.

1. **Current stage** = first active mandatory stage (by order) that is not approved.
2. A mandatory stage is actionable only when it is the current stage; later stages are `LOCKED`.
3. **Optional stages never block.** They open once every earlier mandatory stage is approved, can be approved any
   time after that (also after the page is live-ready) and are not required for *Live-ready*.
4. **Approve** requires every active checklist item to be ticked; records approver and time.
5. **Request changes** requires a comment; the stage becomes `CHANGES_REQUESTED` and the page stays there.
   When the changes are made, the stage owner (or an admin) clicks **Mark changes done** (comment optional): the stage
   goes back to review with its ticks kept and still has to be approved.
6. **Send back** from stage N to an earlier mandatory stage K (comment required): K → `CHANGES_REQUESTED` with ticks
   cleared, K+1 … N reset with ticks cleared (any later stage that was already approved — e.g. Ads — is reset too).
7. **Page status**: `LIVE_READY` (all mandatory approved) · `CHANGES_REQUESTED` (current stage has changes) ·
   `NOT_STARTED` (at stage 1, nothing ticked) · `IN_PROGRESS` (anything else).
8. Only users assigned to a stage, or admins, can tick and act on it. Viewers are read-only. Enforced on the
   server for every endpoint.
9. **Structural changes** (add, reorder, activate, make mandatory) never corrupt progress. A page that has already
   passed the position of a new/moved mandatory stage either has it auto-approved (logged as a *System* approval)
   or, if the admin ticks *Require for existing pages*, must go through it next. Gaps deliberately left open by an
   earlier “require” decision are not auto-approved by later changes.
10. **Optimistic concurrency**: approve / request changes / send back carry the stage’s `updatedAt`; ticking an
    item bumps it, so an approval based on a stale checklist returns **409**. Link edits carry the page’s
    `updatedAt` the same way.

Admins can also **reopen** an approved stage (comment required); later stages with progress are reset.
Admins can **delete comments** (a stage’s latest comment or a comment in the activity timeline). Only the text is
removed; the activity entry, approvals and stage statuses are unchanged.

Stored statuses are kept equal to the effective ones after every write, and each page stores its derived
`status` and `currentStageId`. The dashboard therefore reads aggregates with a single SQL statement
(`GROUP BY` over `PageStage` and `Page`, joined with `UNION ALL`) — no per-page queries.

## Screens

- **Dashboard** `/` — pipeline strip (pages waiting per stage, % cleared, optional stage dashed, Live-ready tile;
  each tile opens the filtered page list), KPI cards, progress by category, *Needs attention*, stage completion
  chart, *My queue*.
- **Pages** `/pages` — tree grouped by category → section with level-2/3 indentation, stage dots and status;
  filters (search, category, waiting at stage, status) kept in the URL; CSV / Excel export of the filtered list;
  *Add page* for admins and members.
- **Page detail** `/pages/[id]` — breadcrumb, status, staging/live/old URLs with *Open*, one card per stage with
  checklist and actions (Approve / Request changes / Send back to …), sub pages, activity timeline.
- **Admin → Stages & checklists**, **Admin → Users**, **Admin → Import** (upload, preview new / changed / missing,
  confirm).

Responsive down to phone width; light/dark mode toggle in the header (follows the system by default).

## API

All handlers validate input with Zod and check permissions on the server. Errors return
`{ "error": "…" }` with 400 (validation), 401, 403, 404, 409 (stale version) or 422 (workflow rule).

| Method & path | Body |
|---|---|
| `GET /api/dashboard` | — |
| `GET /api/pages?category=&stage=&status=&q=` | — |
| `GET /api/pages/:id` · `PATCH /api/pages/:id` | `{ stagingUrl?, liveUrl?, oldUrl?, notes?, version? }` |
| `POST /api/pages` (admin or member) · `DELETE /api/pages/:id` (admin, custom pages) | `{ title, parentId?, categoryId, sectionId? }` |
| `POST /api/pages/:id/stages/:stageKey/check` | `{ itemId, checked }` |
| `POST /api/pages/:id/stages/:stageKey/approve` | `{ comment?, version? }` |
| `POST /api/pages/:id/stages/:stageKey/request-changes` | `{ comment, version? }` |
| `POST /api/pages/:id/stages/:stageKey/resolve-changes` | `{ comment?, version? }` |
| `POST /api/pages/:id/stages/:stageKey/send-back` | `{ toStageKey, comment, version? }` |
| `POST /api/pages/:id/stages/:stageKey/reopen` (admin) | `{ comment }` |
| `DELETE /api/pages/:id/stages/:stageKey/comment` (admin) · `DELETE /api/activity/:id/comment` (admin) | — clears the comment text; the activity entry and approvals stay |
| `GET /api/export.csv` · `GET /api/export.xlsx` | same filters as `/api/pages` |
| `POST /api/import[?dryRun=1]` (admin) | multipart `file` (.xlsx) |
| `GET/POST /api/admin/stages` · `PATCH /api/admin/stages/:id` · `POST /api/admin/stages/reorder` | see `src/lib/validation.ts` |
| `POST /api/admin/stages/:id/items` · `POST /api/admin/stages/:id/items/reorder` · `PATCH /api/admin/items/:id` | |
| `GET/POST /api/admin/users` · `PATCH /api/admin/users/:id` | |

## Tests

```bash
npm test                              # Vitest: workflow rules 1–7, optional stage, send back, reopen, rule 9
npm run test:e2e                      # Playwright happy path (needs a seeded + imported DB; logs in as the Marketing owner)
PW_CHANNEL=chrome npm run test:e2e    # use installed Google Chrome instead of `npx playwright install chromium`
```

The e2e test approves Marketing on one not-started page, so run it against a development database.

## Project layout

```
prisma/schema.prisma, migrations/, seed.ts
scripts/import-menu.ts, dev-db.ts
src/lib/workflow/rules.ts        pure workflow rules (+ rules.test.ts)
src/lib/workflow/service.ts      transactional actions, recompute, structural reconcile
src/lib/import/menu.ts           Excel parser, diff, idempotent upsert
src/lib/queries/                 dashboard and page read models
src/app/api/…                    route handlers
src/app/(app)/…                  dashboard, pages, page detail, admin screens
e2e/approval-flow.spec.ts        Playwright happy path
```

## Not yet included

- Microsoft Entra ID sign-in (placeholder env vars in `.env.example`; add the provider in `src/auth.ts`).
- Email / Teams notification to the next stage’s assignees on hand-over.
- Emailed password-reset links (needs an SMTP / Microsoft Graph sender).
