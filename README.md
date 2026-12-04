# CampusSphere

CampusSphere is a responsive, role-based campus operations SPA. It can use Supabase Auth and PostgreSQL for persistent records, with a browser-local demo mode for quick previews.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. All demo accounts use **Pass@123**.
Run the role/data checks with `npm test`.

## Connect Supabase

1. Create a Supabase project and open **SQL Editor**. For a new database, run `supabase/migrations/20261130000000_create_campus_records.sql`, then `supabase/migrations/20261202000000_enforce_role_boundaries.sql`. If the first migration was already applied, run only the second file; do not rerun an already-applied migration.
2. In **Authentication → Users**, create the demo accounts listed below that you want to test, including the four department HODs. Use `Pass@123` for the demo password and confirm the accounts so they can sign in. The additional `student01`–`student24` accounts are optional unless you need the full seeded demo population.
3. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from **Project Settings → API**. Never put a `service_role` key in a `VITE_` variable or browser code.
4. Add `http://localhost:5173/forgot-password` and your deployed app's `/forgot-password` URL to the Supabase Auth redirect URL allowlist. Restart `npm run dev`, then sign in; if the database is empty, the app seeds its demo records on first sign-in.

The migration seeds role-to-email access mappings for the demo accounts. The first authenticated sign-in seeds the campus records; later seed upgrades are performed by an administrator. In Supabase mode, the People screen provisions login-capable accounts only after the `admin-create-user` Edge Function is deployed; otherwise create new Auth identities in **Authentication → Users** and add their matching directory profile. A password set in People is checked for the 10-character minimum but does not change an existing Supabase Auth password; use the secure password-reset email flow or Supabase Auth to change it. Without both environment values, the app explicitly runs in local demo mode.

To let a Super Admin create login-capable Supabase users from People, install/use the Supabase CLI from the repository root and run `npx supabase login`, then `npx supabase link --project-ref YOUR_PROJECT_REF`, then `npx supabase functions deploy admin-create-user`. In the Supabase Dashboard's Edge Function secrets, set `SUPABASE_SERVICE_ROLE_KEY` to the project's service-role key; it must stay server-side and must never be added to `.env` variables prefixed with `VITE_`. Set `APP_ORIGIN` to your app's origin if you want to restrict browser access to one domain. For a hosted frontend, also set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in its hosting-provider environment settings and redeploy. In-app announcements and notifications do not send email or SMS.

The migrations enable row-level security and role-scoped policies for records, with database-side checks for approvals, event attendance, pass scans, notification ownership, venue maintenance, profile edits, and Super Admin-only directory/settings changes. The current schema models one campus; Campus Administrator access is therefore limited to the single campus represented by this app. Multi-campus isolation requires campus IDs and membership relationships before deploying a multi-campus instance. These policies are designed for the included demo roles and accounts. Review and adapt the migrations before using them with real student data. QR signing is browser-side demo logic, not production-grade cryptography; use a trusted backend signer and verification endpoint before relying on gate-pass QR codes for physical security.

| Role | Demo email |
|---|---|
| Super Admin | `superadmin@campus.edu` |
| Campus Administrator | `admin@campus.edu` |
| HOD — CSE | `hod.cse@campus.edu` |
| HOD — ECE | `hod.ece@campus.edu` |
| HOD — MECH | `hod.mech@campus.edu` |
| HOD — CIVIL | `hod.civil@campus.edu` |
| Faculty/Staff | `faculty@campus.edu` |
| Student | `student@campus.edu` |
| Security Personnel | `security@campus.edu` |
| Maintenance Staff | `maintenance@campus.edu` |
| Event Coordinator | `coordinator@campus.edu` |

Twenty-four additional student accounts (`student01@campus.edu` through `student24@campus.edu`) are seeded with the same password, for 35 demo profiles in total.

## Roles and access

The Overview, theme toggle, and personal notifications are available to all roles. The six operational modules are restricted as follows:

| Module | Super Admin | Campus Admin | HOD | Faculty/Staff | Student | Security | Maintenance | Event Coordinator |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Late arrivals | ✓ | ✓ | ✓ | — | — | — | — | — |
| Classrooms | ✓ | ✓ | ✓ | ✓ | — | — | — | — |
| Hall bookings | ✓ | ✓ | ✓ | ✓ | — | — | — | ✓ |
| Gate passes | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — |
| Events | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | ✓ |
| Complaints | ✓ | ✓ | Read-only | ✓ | ✓ | — | Assigned only | — |

People and department management, global settings, record deletion, and audit-log viewing are Super Admin-only. Campus Administrators handle campus operations and eligible approvals but cannot manage users or global settings. HOD visibility and approvals are department-scoped; HODs can monitor department event attendance, cannot edit complaints, and cannot approve their own gate passes. Faculty/Staff and students see their own passes and complaints; Security can verify approved passes and report incidents but cannot approve passes; Maintenance Staff can update only assigned complaints and attach completion evidence; Event Coordinators manage assigned events and participants. The Communications area supports role-scoped announcements and messaging, leave requests, escalations, incident reports, and operational assignments. Users can update their own phone number; Supabase Auth passwords are changed through Supabase Auth, not the people directory. Directory records do not create Supabase Auth identities unless the Edge Function is deployed and configured.

## Seeded demo data

The demo contains 35 user profiles (11 role accounts and 24 additional students), 4 departments, 13 venues (8 classrooms, 3 labs, 2 halls), 36 late-arrival records, 12 bookings, 11 gate passes, 8 events, 21 registrations, 16 complaints, 12 notifications, and sample audit activity. Dates are generated relative to the day the app is opened.

## Languages and tools

- **JavaScript and JSX** power the React UI, data services, and application logic.
- **CSS** provides the responsive theme and component styling; Tailwind CSS is configured for utility styling.
- **SQL** defines the Supabase PostgreSQL schema, row-level security policies, and role-aware database functions.
- **HTML** is the Vite app entry point; **JSON** is used for npm and tool configuration.
- Main tools/libraries: React, Vite, React Router, Supabase JS/PostgreSQL, Recharts, lucide-react, qrcode.react, html5-qrcode, React Leaflet, Framer Motion, and date-fns.

## Features

- Public Aurora Glass landing page with smooth scroll, modules, roles, highlights and a shared developer team section.
- Public login and sign-up, plus local demo password reset or Supabase email-based password recovery. New Student/Faculty sign-ups remain pending until approved in `/admin/users`.
- Authenticated `/dashboard`, profile and role-aware module routes.

- Role-aware navigation, Supabase-backed sessions and records, a quiet neutral-green layout, light/dark theme and notifications.
- Super Admin people and department directory management.
- Floor-based classroom and lab directory, live availability, filters and conflict-aware free-room finder.
- Hall requests with HOD → Campus Administrator approvals, remarks, cancellation and a day schedule.
- Late-arrival register, student history, ID-card return tracking, repeat threshold notifications and detailed CSV/chart reports.
- Facilities complaints with photo previews, priority, assignment, status timeline, overdue alerts, venue maintenance integration and maintenance completion-photo evidence.
- Student gate-pass requests, approvals, rotating QR, security scanner/manual token, geofence map and demo location simulation. Simulated/browser location is informational and does not validate gate approvals.
- Campus events, two-step approval, venue conflict checks, team registration, attendance tokens, feedback, certificates and On-Duty pass links.
- Role-aware help chat; announcements, direct messages, leave requests, escalations, security reports and operational assignments.
- Operational overview dashboard, activity feed, notifications inbox, campus geofence settings and demo-data reset.

## Five-minute demo

1. Sign in as **Super Admin**; explore the overview, people directory and campus settings. Reset demo data from Settings if you want to start fresh.
2. Open **Classrooms** and use “Find a free room”; switch to **Hall bookings** and review a seeded request as an HOD or Campus Administrator.
3. Use the quick demo login for **Faculty/Staff** to record a late arrival, or log in as a **Student** to view history and request a gate pass.
4. As **Maintenance Staff**, update an assigned complaint. Return as an administrator and confirm a linked venue's maintenance state follows the complaint.
5. As **Event Coordinator**, review event participants and check in a registration token; as a student, register for an event, request an On-Duty pass and view an eligible certificate.

## Notes

The Supabase adapter uses `campus_records` as a PostgreSQL-backed JSONB record store and caches records locally for the existing synchronous screens. The adapter is isolated in `src/data/db.js`; module rules are in `src/services/`. Supabase Auth owns remote sessions and passwords are never copied into the records table. The demo token signature is intended for workflow simulation, not production authentication. Map tiles require an internet connection to OpenStreetMap; location access requires browser permission.
