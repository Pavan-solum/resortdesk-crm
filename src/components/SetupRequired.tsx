import { Database, ExternalLink } from 'lucide-react'
import { BrandMark } from './BrandMark'

export function SetupRequired() {
  return (
    <div className="login-shell">
      <div className="login-card setup-card">
        <div className="login-brand">
          <BrandMark />
          <div className="brand-text">
            <span className="brand-name">ResortDesk</span>
            <span className="brand-tag">Sales CRM · Supabase</span>
          </div>
        </div>

        <div className="login-head">
          <span className="chip status-quotation" style={{ marginBottom: '0.65rem', display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
            <Database size={13} /> Configuration required
          </span>
          <h1>Connect your Supabase project</h1>
          <p>
            Add your Supabase Project URL and anon key to <code>.env.local</code>, run the SQL
            migration, and restart the dev server.
          </p>
        </div>

        <pre className="setup-code">
{`VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY`}
        </pre>

        <ol className="setup-steps">
          <li>
            Copy <code>.env.example</code> to <code>.env.local</code> and paste your project keys.
          </li>
          <li>
            Run <code>supabase/migrations/001_initial_schema.sql</code> in the Supabase SQL Editor.
          </li>
          <li>
            Deploy <code>supabase functions deploy admin-user-management</code> for Admin user
            creation &amp; password resets.
          </li>
          <li>
            Restart <code>npm run dev</code> (or rebuild with <code>npm run build</code>).
          </li>
        </ol>

        <div className="setup-links">
          <a
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noreferrer"
            className="btn btn-primary btn-sm"
          >
            Open Supabase Dashboard <ExternalLink size={14} />
          </a>
        </div>

        <p className="login-foot">
          See <code>SUPABASE_SETUP.md</code> for the full step-by-step guide including promoting
          your first Admin user.
        </p>
      </div>
    </div>
  )
}
