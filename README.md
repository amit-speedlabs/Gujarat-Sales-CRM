# School Sales CRM

A web-based B2B CRM for institutional school sales: prospects, visits, follow-ups, pipeline and team reporting, with role-based access for everyone from Sales Executives to Founders. Responsive on desktop, tablet and mobile.

**Stack:** Next.js 15 (App Router, server actions) · TypeScript · Prisma · SQLite for local development (switch the datasource to PostgreSQL for production) · Tailwind CSS · Vitest.

## Getting started

```bash
cp .env.example .env          # set AUTH_SECRET to a long random string
npm install
npm run setup                 # creates the database and seeds master data + demo users
npm run dev                   # http://localhost:3000
```

Demo users (password `Demo@123`; set `SEED_DEMO=false` to seed master data only):

| Email | Role | Reports to |
|---|---|---|
| admin@crm.local | Super Admin | |
| founder@crm.local | Management / Founder | |
| ops@crm.local | Sales Operations | |
| statehead@crm.local | State Head (Gujarat) | |
| asm.ahd@crm.local, asm.surat@crm.local | Area Sales Manager | State Head |
| exec1@crm.local, exec2@crm.local | Sales Executive | ASM Ahmedabad |
| exec3@crm.local | Sales Executive | ASM Surat |

Other scripts: `npm test` (unit tests), `npm run typecheck`, `npm run build`, `npm run db:reset` (wipes the local database).

## Access model

Roles and permissions live in `src/lib/roles.ts`; data scope lives in `src/lib/scope.ts`.

- **Reporting hierarchy:** every user has an optional reporting manager. A user's *team* is themselves plus everyone below them.
- **Visibility:** Super Admin, CRM Admin, Sales Ops and Management see every school. State Heads and RSMs see their team's schools plus every school in the states they cover. ASMs see their team's schools. Sales Executives and BDMs see only schools assigned to them or created by them.
- **Editing:** anyone with edit rights can change schools they can see. Management is read-only.
- **Assignment:** managers assign within their team; organisation-wide roles assign to anyone.
- **Navigation:** the sidebar is built from permissions, so each role only sees the modules it can use.

## Modules

| Module | Status |
|---|---|
| Dashboard | KPIs, pipeline by stage, upcoming follow-ups, recent changes (scoped by role) |
| My Prospects / All Schools | Search and filter by stage, priority, programme, state, salesperson |
| Add / edit prospect | Full PRD form, auto CRM ID (`GSC-000001`), cascading State → District → City, multi-select programmes and grades, extra contacts |
| Duplicate detection | Live warning while typing; matches name similarity, city, PIN, phone, email, affiliation no. across all teams; explicit override is audited |
| Merge duplicates | Sales Ops / Admins compare side by side; history, visits, follow-ups, contacts and programmes move to the kept record; the merged record stays as a read-only pointer |
| Sales stages | 13 configurable stages; every change records previous status, new status, user, time and mandatory remarks |
| Follow-ups & Tasks | Schedule from a school, open / overdue / completed views |
| Sales Pipeline | Board view by stage with potential totals |
| Team Management | Users, roles, reporting managers, covered states, activation |
| Reports & Analytics | By salesperson, stage, state, city, lead source, channel, programme |
| Import / Export | CSV export (scoped, audited); import pending spec |
| Settings | Master data (stages, lead sources, channels, programmes) and audit log |
| Daily Visits, Meetings, Opportunities | **Preliminary** until the rest of the PRD arrives |

Geography for the cascading dropdowns is in `src/lib/geo.ts` (all 33 Gujarat districts plus neighbouring states).
