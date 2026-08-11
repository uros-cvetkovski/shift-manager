# Shift Manager

A shift scheduling and work-hours tracking application for lifeguards at the Tašmajdan swimming pool complex in Belgrade. Managers create and staff shifts; lifeguards claim open slots, request swaps and time off, and track their own hours.

Built as a responsive web app that installs as a PWA on mobile, since most of the people using it are on their phones between shifts rather than at a desk.

---

## Screenshots

### Manager — weekly schedule
Shift type × day matrix with pool toggle. Green marks completed shifts, colour-coded by type otherwise, with staffing counts and pending applications per slot.

![Manager calendar](docs/screenshots/manager-calendar.png)

### Approvals queue
Shift applications, swap requests and time-off requests in a single queue.

![Approvals](docs/screenshots/approvals.png)

### Worker — my schedule
Workers apply directly from the calendar. Pending applications can be withdrawn until a manager decides.

![Worker schedule](docs/screenshots/worker-schedule.png)

### Staff management
Search and filter by status and role, with seniority used to auto-assign shift leads.

![Staff](docs/screenshots/staff.png)

### Reports
Hours per worker over a date range, with CSV export and a print-friendly view.

![Reports](docs/screenshots/reports.png)

### Shift history
Computed status per shift — upcoming, completed, or cancelled with the reason shown.

![History](docs/screenshots/history.png)
---

## Features

### Manager

- **Weekly calendar** — shift type × day matrix with a pool toggle, week navigation, and a "working today" column per shift type. Clicking an empty slot opens a pre-filled new-shift form.
- **Shift management** — view applicants by status, mark attendance (attended / no-show), assign a shift lead (automatically by seniority or manually), cancel a shift with a required reason.
- **Shift history** — every shift with computed status (upcoming / in progress / completed / cancelled), filterable by pool and status.
- **Staff management** — search and filter workers, create accounts, adjust seniority, activate or deactivate.
- **Approvals** — shift applications, swap requests and time-off requests in one queue.
- **Reports** — per-worker hours, plus CSV export in matrix format (workers as rows, days of the month as columns) and a print-friendly view.

### Worker

- **Schedule** — the same calendar view; apply for a shift, cancel an application, request a swap, or cancel a shift with a reason.
- **Open shifts** — list of everything still available.
- **My hours** — automatically calculated from attendance.
- **Requests** — submit time-off requests and accept or decline incoming swap requests.

### Business rules

- A shift counts as completed when its end time passes **or** at least one approved worker is marked present. Hours count when attendance is confirmed; no-shows do not count.
- **Swaps require two approvals** — the receiving colleague accepts *and* a manager approves. Whichever party decides second triggers the reassignment. A swap cannot target someone already working that shift.
- **Approved time off blocks shift applications** for that period, enforced on the server and reflected in the calendar.
- At most **one active shift** per pool + type + date combination, enforced by a database index.

### Notifications

In-app notification bell covering applications, swaps, time-off requests, approval decisions, and shift cancellations (all applicants notified, with the reason).

### Offline support

Installable PWA with an offline app shell. The service worker uses network-first for navigation with an offline fallback, and cache-first for static assets. It deliberately never caches authenticated HTML, POST requests, Server Actions, or anything from the Supabase origin — user data is never written to the cache.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router), React Server Components, Server Actions |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| Database | Supabase (PostgreSQL) with Row Level Security |
| Auth | Supabase Auth |
| PWA | Custom service worker, Web App Manifest |

---

## Security model

Access control is enforced at the database level rather than in the UI:

- **Row Level Security on every table.** Workers can read and modify only their own records; managers have full access. A compromised client cannot read data the policies don't allow.
- **The `service_role` key never reaches the browser.** It lives in a single server-only module (`src/lib/supabase/admin.ts`, marked with `import "server-only"`) and is used only after verifying the caller is a manager — for account creation, writing notifications, and reassignments where RLS intentionally blocks the worker.
- **All mutations run through Server Actions** with server-side validation. The client never talks to the database directly for writes.

---

## Database schema

| Table | Purpose |
| --- | --- |
| `profiles` | User profile linked to `auth.users`; role (manager/worker), seniority, active flag. Auto-created by trigger. |
| `shifts` | Pool, type, date, times, capacity, status, cancellation reason, shift lead |
| `shift_assignments` | Worker ↔ shift, application status, attendance |
| `swap_requests` | Swap between workers, with separate colleague and manager decisions |
| `time_off_requests` | Date range, reason, status |
| `notifications` | Per-user notifications with read state |

SQL migrations live in `supabase/`. For a fresh database, run them in order: `schema.sql`, `notifications.sql`, `swap-approval.sql`, `cancel-reason.sql`.

---

## Getting started

**Requirements:** Node.js 20+, a Supabase project

```bash
git clone https://github.com/uros-cvetkovski/shift-manager.git
cd shift-manager
npm install
```

Create `.env.local` in the project root:

```
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

Run the migrations from `supabase/` in the Supabase SQL Editor, then start the dev server:

```bash
npm run dev
```

Open <http://localhost:3000>.

### Creating the first manager

The signup trigger creates every profile with the `worker` role. Promote the first account manually in the SQL Editor:

```sql
update profiles set role = 'manager' where email = 'your@email.com';
```

### Testing the PWA

The service worker only registers in production builds:

```bash
npm run build
PORT=3210 npm run start
```

Then use DevTools → Application → Service Workers, and Network → Offline to verify the offline shell.

---

## Project structure

```
src/
├── app/
│   ├── (manager)/          # Manager routes
│   ├── (worker)/           # Worker routes
│   └── manifest.ts         # PWA manifest
├── components/             # Navigation, notification bell, offline indicator
├── lib/
│   ├── supabase/           # Browser, server and admin clients
│   ├── shift-templates.ts  # Working hours — single source of truth
│   ├── shift-status.ts     # Shift status computation
│   ├── hours.ts            # Hours calculation
│   └── {shifts,worker,approvals,attendance,notifications}/  # Server actions
└── middleware.ts           # Auth redirects

supabase/                   # SQL migrations
public/                     # Service worker, offline page, icons
```

---

## Status

Feature-complete for the original scope. Not currently deployed — the Supabase project runs on the free tier and pauses after periods of inactivity.

Possible next steps: realtime notification updates via Supabase Realtime, offline data reads, pre-shift reminders, and deployment.

---

## Author

**Uroš Cvetkovski** — [github.com/uros-cvetkovski](https://github.com/uros-cvetkovski)
