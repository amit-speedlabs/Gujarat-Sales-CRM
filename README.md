# School Sales CRM

A web-based B2B CRM for institutional school sales: prospects, visits, follow-ups, pipeline and team reporting, with role-based access for everyone from Sales Executives to Founders. Responsive on desktop, tablet and mobile.

**Stack:** Next.js 15 (App Router, server actions) · TypeScript · Prisma · PostgreSQL · Tailwind CSS · Vitest.

**Going live:** see [docs/DEPLOY.md](docs/DEPLOY.md) (Railway, or Vercel + Neon).

## Getting started

You need a PostgreSQL database (local install, Docker `docker run -p 5432:5432 -e POSTGRES_PASSWORD=crm postgres:16`, or a free Neon branch).

```bash
cp .env.example .env          # set DATABASE_URL, DATABASE_URL_UNPOOLED and AUTH_SECRET
npm install
npm run setup                 # runs migrations and seeds master data + demo users
npm run dev                   # http://localhost:3000
```

Demo users (password `Demo@123`, local only; production gets a single admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`):

| Email | Role | Reports to |
|---|---|---|
| admin@crm.local | Super Admin | |
| founder@crm.local | Management / Founder | |
| ops@crm.local | Sales Operations | |
| statehead@crm.local | State Head (Gujarat) | |
| asm.ahd@crm.local, asm.surat@crm.local | Area Sales Manager | State Head |
| exec1@crm.local, exec2@crm.local | Sales Executive | ASM Ahmedabad |
| exec3@crm.local | Sales Executive | ASM Surat |

Other scripts: `npm test` (unit tests), `npm run typecheck`, `npm run build`, `npm run db:migrate` (create a migration after editing the schema), `npm run db:reset` (wipes the local database and reloads demo data).

## Access model

Roles and permissions live in `src/lib/roles.ts`; data scope lives in `src/lib/scope.ts`.

- **Reporting hierarchy:** every user has an optional reporting manager. A user's *team* is themselves plus everyone below them.
- **Visibility:** Super Admin, CRM Admin, Sales Ops and Management see every school. State Heads and RSMs see their team's schools plus every school in the states they cover. ASMs see their team's schools. Sales Executives and BDMs see only schools assigned to them or created by them.
- **Editing:** anyone with edit rights can change schools they can see. Management is read-only.
- **Assignment:** managers assign within their team; organisation-wide roles assign to anyone.
- **Navigation:** the sidebar is built from permissions, so each role only sees the modules it can use.

## Modules

| Module | What it does |
|---|---|
| Dashboard | Three views by role. **Field** (executives, BDMs): today's visits, tasks, meetings this week, own pipeline. **Team** (ASM, RSM, State Head): team activity table, approvals and meetings awaiting review, 14-day visit trend. **Organisation** (Management, Sales Ops, Admin): all of that plus state-wise and channel-wise conversion. Date range filter. |
| My Prospects / All Schools | Search and filter by stage, priority, programme, state, salesperson |
| Add / edit prospect | Full PRD form, auto CRM ID, cascading State → District → City, multi-select programmes and grades as NEP 2020 stages (Pre-Primary, Foundation, Preparatory, Middle, Secondary, Senior Secondary), extra contacts, documents and photos |
| Duplicate detection & merge | Live warning while typing; audited merge that keeps history |
| Sales stages | 13 configurable stages with full status history. Visits, meetings and opportunities move a school **forward** automatically (never backwards, never out of Lost / On Hold / Not Interested) |
| Visits & Meetings | One tab for field visits and meetings (in person, online or phone). Log one as done right away or schedule it and record the outcome later: GPS check-in / check-out, purpose, person met, outcome, notes, next steps, photos (camera or gallery), automatic follow-up, optional status change, reschedule or cancel, manager review. Managers see per-person visits, meetings, coverage and GPS-verified share for any date range |
| Follow-ups & Tasks | Due today / overdue / upcoming / closed, priority, assign within team, reschedule with reason |
| Opportunities | Programme-wise lines (students × price per student, or a lump sum), probability by stage, weighted pipeline, expected close date, academic year, lost reasons. Deals at or above the approval threshold (default ₹5 lakh, set in Settings) need State Head / RSM approval before Verbal Commitment or Won; changing the value re-opens approval |
| Sales Pipeline | Board view of schools by stage |
| Team Management | Users, roles, reporting managers, covered states, activation, 30-day visit counts |
| School profile | Board (CBSE, GSEB, ICSE, IB, Cambridge…), students, teachers, fee range, medium, year established, facilities, current partners; Google Maps link (coordinates read from the link), embedded map and directions; principal, coordinator and any number of faculty contacts with call / WhatsApp / email buttons and a decision-maker flag; profile completeness score |
| Reports & Analytics | Overview (KPIs vs previous period, 6-month trends, weighted forecast by close month), team activity, funnel with step conversion and days in stage, school segments (board, size, fee band, type, medium, NEP stages, district, facilities), opportunities & revenue, visits & follow-up discipline, data quality (completeness, stale schools). All scoped by role |
| Import / Export | CSV exports for schools, opportunities, visits, meetings, follow-ups and team activity (scoped and audited). CSV import of schools with a template, header auto-mapping, preview, duplicate skipping and per-row errors |
| Settings | Stages, lead sources, channels, programmes, approval threshold, audit log |

Uploads (photos, documents) are stored in Postgres; photos are resized in the browser before upload. Every user can change their password under **My account** (click your name in the sidebar); passwords set by an admin must be changed at first sign-in.

Geography for the cascading dropdowns is in `src/lib/geo.ts` (all 33 Gujarat districts plus neighbouring states).
