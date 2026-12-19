# ResortDesk CRM

Sales CRM for resort teams — manage enquiries from Excel uploads, phone calls, and WhatsApp.

## Features

- **Email + password sign in** against the ResortDesk CRM backend (sessions survive reload, silent token refresh, change password, log out / log out everywhere)
- **Role-based access** — screens and actions follow the signed-in user's access list (`leads.read`, `leads.write`, `leads.import`, `insights.read`, `users.read`, `users.write`, `roles.read`, `roles.write`)
- **Users admin** — create users, assign roles, activate/deactivate, reset passwords
- **Roles & access admin** — create custom roles, pick which access each role has, delete unused custom roles
- **Today board** — overdue and due-today follow-ups
- **Lead register** — search and filter by pipeline status
- **Pipeline** — New → Contacted → Quotation sent → Booked / Lost
- **Add enquiry** — save with phone only; source Call or WhatsApp
- **Excel / CSV import** — `.xlsx` with Phone (required), Name & Notes (optional); skips duplicates
- **Lead actions** — Call, WhatsApp, notes, schedule next follow-up, assign to real users
- Lead data itself still persists in `localStorage` for now (reset from the sidebar); accounts, roles and access live in the backend.

## Run locally

Start the backend first (see `../resortdesk-crm-backend/README.md`, default `http://localhost:4000`), then:

```bash
npm install
cp .env.example .env.local   # VITE_API_URL=http://localhost:4000
npm run dev
```

Then open the URL Vite prints (usually `http://localhost:5173`). Sign in with the seeded Admin
(`ADMIN_EMAIL` / `ADMIN_PASSWORD` from the backend `.env`) and create Agent users from **Users**.

## Build

```bash
npm run build
npm run preview
```

## Tests

- `npm run build` — TypeScript + production bundle
- `npm run lint` — oxlint
- `node scripts/test-auth-flow.mjs` — browser E2E (Puppeteer + local Chrome) covering login, session restore, users, roles, access gating, change password, logout, logout-all and mobile layout. Requires the backend on `:4000` and the dev server on `:5173`. After a run, clean up the created accounts with `npm run cleanup:e2e` in the backend repo.
