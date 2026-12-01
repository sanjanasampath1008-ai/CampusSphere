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

1. Create a Supabase project.
2. In the Supabase SQL Editor, run `supabase/migrations/20261130000000_create_campus_records.sql`.
3. In **Authentication → Users**, create the demo accounts listed below (and `student01@campus.edu` through `student24@campus.edu`) with password `Pass@123`. Confirm the accounts so they can sign in.
4. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the project API settings. Never put a `service_role` key in this frontend.
5. Restart `npm run dev`. Sign in with an account you created; if the database is empty, the app seeds its demo records on first sign-in.

The migration seeds role-to-email access mappings for the demo accounts. The first authenticated sign-in seeds the campus records; later seed upgrades are performed by an administrator. The app's People screen manages campus directory records, not Supabase Auth identities. New people who need to sign in must also be created in **Authentication → Users**. A password set in People is checked for the 10-character minimum but does not change a Supabase Auth password; manage that password in Supabase Auth. Without both environment values, the app explicitly runs in local demo mode.

The migration enables row-level security and role-scoped policies for records, with database-side checks for approvals, event attendance, pass scans, notification ownership, venue maintenance, and admin-only deletes. These policies are designed for the included demo roles and accounts. Review and adapt the migration before using it with real student data. QR signing is browser-side demo logic, not production-grade cryptography; use a trusted backend signer and verification endpoint before relying on gate-pass QR codes for physical security.

| Role | Demo email |
|---|---|
| Super Admin | `superadmin@campus.edu` |
| Campus Administrator | `admin@campus.edu` |
| HOD | `hod.cse@campus.edu` |
| Faculty/Staff | `faculty@campus.edu` |
| Student | `student@campus.edu` |
| Security Personnel | `security@campus.edu` |
| Maintenance Staff | `maintenance@campus.edu` |
| Event Coordinator | `coordinator@campus.edu` |

Twenty-four additional student accounts (`student01@campus.edu` through `student24@campus.edu`) are seeded with the same password.

## Roles and access

The Overview, theme toggle, and personal notifications are available to all roles. The six operational modules are restricted as follows:

| Module | Super Admin | Campus Admin | HOD | Faculty/Staff | Student | Security | Maintenance | Event Coordinator |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Late arrivals | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | — |
| Classrooms | ✓ | ✓ | ✓ | ✓ | — | — | — | — |
| Hall bookings | ✓ | ✓ | ✓ | ✓ | — | — | — | ✓ |
| Gate passes | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — |
| Events | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | ✓ |
| Complaints | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | — |

People management, global settings, record deletion, and audit-log viewing are administrator-only. HOD and Faculty/Staff approvals are department-scoped; Security can verify passes but cannot approve them; Maintenance Staff can update only assigned complaints; students see their own gate passes and submitted complaints and cannot change statuses. Newly created or changed directory passwords must be at least 10 characters.

## Seeded demo data

The demo contains 32 user profiles (8 role accounts and 24 additional students), 4 departments, 13 venues (8 classrooms, 3 labs, 2 halls), 36 late-arrival records, 12 bookings, 11 gate passes, 8 events, 21 registrations, 16 complaints, 12 notifications, and sample audit activity. Dates are generated relative to the day the app is opened.

## Languages and tools

- **JavaScript and JSX** power the React UI, data services, and application logic.
- **CSS** provides the responsive theme and component styling; Tailwind CSS is configured for utility styling.
- **SQL** defines the Supabase PostgreSQL schema, row-level security policies, and role-aware database functions.
- **HTML** is the Vite app entry point; **JSON** is used for npm and tool configuration.
- Main tools/libraries: React, Vite, React Router, Supabase JS/PostgreSQL, Recharts, lucide-react, qrcode.react, html5-qrcode, React Leaflet, Framer Motion, and date-fns.

## Features

- Public Aurora Glass landing page with smooth scroll, modules, roles, highlights and a shared developer team section.
- Public login, sign-up and simulated password reset flows. New Student/Faculty sign-ups remain pending until approved in `/admin/users`.
- Authenticated `/dashboard`, profile and role-aware module routes.

- Role-aware navigation, Supabase-backed sessions and records, a quiet neutral-green layout, light/dark theme and notifications.
- Super Admin people and department directory management.
- Floor-based classroom and lab directory, live availability, filters and conflict-aware free-room finder.
- Hall requests with HOD → Campus Administrator approvals, remarks, cancellation and a day schedule.
- Late-arrival register, student history, ID-card return tracking, repeat threshold notifications and CSV/chart reports.
- Facilities complaints with photo previews, priority, assignment, status timeline, overdue alerts, venue maintenance integration and reports.
- Student gate-pass requests, approvals, rotating QR, security scanner/manual token, geofence map and location simulation.
- Campus events, two-step approval, venue conflict checks, team registration, attendance tokens, feedback, certificates and On-Duty pass links.
- Operational overview dashboard, activity feed, notifications inbox, campus geofence settings and demo-data reset.

## Five-minute demo

1. Sign in as **Super Admin**; explore the overview, people directory and campus settings. Reset demo data from Settings if you want to start fresh.
2. Open **Classrooms** and use “Find a free room”; switch to **Hall bookings** and review a seeded request as an HOD or Campus Administrator.
3. Use the quick demo login for **Faculty/Staff** to record a late arrival, or log in as a **Student** to view history and request a gate pass.
4. As **Maintenance Staff**, update an assigned complaint. Return as an administrator and confirm a linked venue's maintenance state follows the complaint.
5. As **Event Coordinator**, review event participants and check in a registration token; as a student, register for an event, request an On-Duty pass and view an eligible certificate.

## Notes

The Supabase adapter uses `campus_records` as a PostgreSQL-backed JSONB record store and caches records locally for the existing synchronous screens. The adapter is isolated in `src/data/db.js`; module rules are in `src/services/`. Supabase Auth owns remote sessions and passwords are never copied into the records table. The demo token signature is intended for workflow simulation, not production authentication. Map tiles require an internet connection to OpenStreetMap; location access requires browser permission.
