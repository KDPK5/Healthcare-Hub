# Healthcare Hub UK — Full-Stack Operations & Compliance Platform

A full-stack Node.js, Express, and PostgreSQL web application built directly from `healthcare-hub-uk-all-screens.html` with its dark cyber-telemetry UI, Schedule 3 person files, onboarding checks, leave/payroll workflows, fleet readiness, incident/governance oversight, CQC Quality Statements, and strict role-based session authentication.

## Architecture

- **Backend (`server/`)**:
  - `server/index.js` & `server/app.js` — Express application factory and HTTP entry point serving `/api/v1/*` and static modular assets from `public/`.
  - `server/db/schema.sql`, `server/db/pool.js`, `server/db/migrate.js`, `server/db/seed.js` — PostgreSQL schema (organisations, locations, users, `auth_sessions`, normalized `app_state_records`, `kv_documents`, `audit_ledger`, `staff_members`, `requirement_forms`, `form_history`, `evidence_files`, `dbs_red_mark_criteria`, `dbs_records`, `dbs_referrals`, `health_questionnaires`, `driving_assessments`, `immunisations`, `leave_types`, `leave_entitlements`, `leave_requests`, `absence_reports`, `working_time_opt_outs`, `staff_payroll_profiles`, `payroll_runs`, `jobs`, `job_escalations`, `fitness_declaration_templates`, `fitness_declarations`, `quality_statements_coverage`, `inspection_engagements`, `survey_*`).
  - `server/middleware/auth.js` — Strict session-cookie/Bearer token verification (`scrypt` password hashing, HMAC-SHA256 session tokens, DB-backed role & permission checks, and four-eyes enforcement; client-side `View as` role switching is disabled).
  - `server/adapters/` — PostgreSQL state synchronization adapter (`stateSync.js`), hash-chained audit ledger (`ledger.js`), and server-side compliance form PDF generator (`pdfGenerator.js`).
  - `server/routes/` — Modular routers (`auth.js`, `state.js`, `staff.js`, `forms.js`, `leavePayroll.js`, `fleetJobs.js`, `compliance.js`, `evidence.js`).
- **Frontend (`public/`)**:
  - `public/index.html` + `public/styles/` (`core-ant.css`, `theme.css`, `person-file.css`, `cyber-telemetry.css`)
  - `public/js/bridge-live.js` — Strict sign-in screen + live HTTP `window.__hhV36` adapter (`viewAs: false`)
  - `public/js/sync-engine.js`, `public/js/extensions.js`, `public/js/person-file.js`, `public/js/app-core.js` — Complete multi-screen SPA wired to `/api/v1/*` and `storage/uploads/`.

## Prerequisites

- **Node.js** `>= 20`
- **PostgreSQL** `>= 14` (external database connection string in `DATABASE_URL`)

## Setup & Running Locally

1. Copy `.env.example` to `.env` and set your PostgreSQL connection string and session secret:
   ```bash
   cp .env.example .env
   ```
   Example `.env`:
   ```env
   PORT=3000
   DATABASE_URL=postgres://postgres:postgres@localhost:5432/healthcare_hub_uk
   SESSION_SECRET=replace-with-a-random-64-char-secret
   UPLOAD_DIR=./storage/uploads
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Apply the PostgreSQL schema and load seed data:
   ```bash
   npm run db:setup
   ```

4. Start the server:
   ```bash
   npm start
   ```
   Open `http://localhost:3000` in your browser and sign in with one of the seeded accounts (default seed password: `HubSecure!2026`, configurable via `SEED_DEFAULT_PASSWORD`).

## Seeded Operational Roles (`npm run db:seed`)

| Role | Email | Default Access |
| --- | --- | --- |
| Registered Manager | `vance@healthcarehub.uk` | Full governance, role approval, payroll authorise, four-eyes sign-off |
| Director (Deputy RM) | `hughes@healthcarehub.uk` | Deputy RM sign-off & second approver |
| HR Lead | `jenkins@healthcarehub.uk` | Onboarding, Schedule 3, leave, pay entry (requires second person to authorise) |
| Fleet Lead | `evans@healthcarehub.uk` | Vehicles, defects, checklists, repair sign-off |
| Governance & IPC Lead | `price@healthcarehub.uk` | Incidents, health reviews, audits, quality statements |
| Dispatcher | `nair@healthcarehub.uk` | Work planner, jobs & readiness status (personal HR details redacted) |
| Crew (Paramedic) | `morgan@healthcarehub.uk` | Own profile (`ST-0042`), daily checks, leave requests, WTD opt-out |
| External Auditor | `whitmore@cqc-audit.uk` | Read-only inspection & audit trail (writes blocked server-side) |

## Automated Tests

Run the full API, RBAC, four-eyes, and syntax test suite (uses an in-memory PostgreSQL test harness; no external database daemon required to run tests):

```bash
npm test
```
