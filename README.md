# ResortDesk CRM

Sales CRM for resort teams — manage enquiries from Excel uploads, phone calls, and WhatsApp.

## Features

- **Supabase Auth** — email/password sign in, self-service sign up (defaults to `agent`), forgot password, session restore, change password, log out / log out everywhere
- **Dynamic Roles & Access (Postgres + RLS)** — screens, API queries, and mutations are enforced in PostgreSQL via Row-Level Security (`leads.read`, `leads.write`, `leads.import`, `insights.read`, `users.read`, `users.write`, `roles.read`, `roles.write`)
- **Users admin** — create users (via Supabase Edge Function), assign roles, activate/deactivate, reset passwords
- **Roles & access admin** — create custom roles, pick which access each role has, delete unused custom roles
- **Leads & Notes in PostgreSQL** — Today board, Lead register, Pipeline, Add enquiry, Excel/CSV import (with global duplicate phone check via `check_phone_exists` RPC), notes history, follow-up scheduling, and user assignment

## Run locally

See [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) for full Supabase project setup, SQL migration, promoting your first Admin user, and deploying the Edge Function.

```bash
npm install
cp .env.example .env.local   # fill VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
npm run dev
```

## Build & Lint

```bash
npm run build
npm run lint
```
