# Supabase Setup Guide — ResortDesk CRM

This branch (`feat/supabase-backend`) replaces the REST API integration with **Supabase Auth + PostgreSQL + Row-Level Security (RLS)** while keeping PR #1's dynamic **Users**, **Roles & Access**, and **Leads** experience.

## 1. Create a Supabase project
1. Go to https://supabase.com and create a project.
2. In **Project Settings → API**, copy:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public key** → `VITE_SUPABASE_ANON_KEY`
   - *(Never expose the `service_role` key in `.env.local` or frontend code.)*

## 2. Configure `.env.local`
```powershell
Copy-Item .env.example .env.local
```

Fill in:
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

## 3. Run the database schema & RLS migration
Paste `supabase/migrations/001_initial_schema.sql` into **Supabase Dashboard → SQL Editor** and execute it (or run `supabase link --project-ref YOUR_REF` and `supabase db push`).

This creates:
- `public.access` (seeded with `leads.read`, `leads.write`, `leads.import`, `insights.read`, `users.read`, `users.write`, `roles.read`, `roles.write`)
- `public.roles` (`admin` and `agent` system roles + custom roles support)
- `public.role_access` (role-to-access mapping)
- `public.profiles` (linked 1:1 to `auth.users`, auto-created on signup as `agent`)
- `public.leads` & `public.lead_notes` (global unique normalized phone + role-scoped RLS)
- `public.check_phone_exists(text)` RPC (duplicate check without exposing other agents' leads)
- Triggers protecting system roles, the last active admin, and preventing self role escalation

## 4. Promote your first Admin user
1. Run `npm run dev` and create an account from the **Create account** tab (confirm your email if email confirmation is enabled in Supabase).
2. In **Supabase Dashboard → SQL Editor**, promote your user to `admin`:

```sql
update public.profiles
set role_id = (select id from public.roles where code = 'admin')
where email = 'YOUR_EMAIL_HERE';
```

3. Reload the app — you now have full access to **Users**, **Roles**, **Import**, **Insights**, and all **Leads**.

## 5. Deploy the Admin Edge Function
Creating users from the **Users** screen and resetting another user's password require `SUPABASE_SERVICE_ROLE_KEY`, which stays strictly server-side:

```powershell
supabase functions deploy admin-user-management
```

## 6. Configure Auth URLs
In **Supabase Dashboard → Authentication → URL Configuration**, set:
- Site URL: `http://localhost:5173` (or your production domain)
- Redirect URLs: `http://localhost:5173/**` (and your production domain)

## 7. Run locally
```powershell
npm install
npm run dev
```

*(Note: Lead records now persist in Supabase Postgres — there is no `localStorage` fallback.)*
