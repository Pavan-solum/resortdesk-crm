/**
 * End-to-end browser test for auth + users + roles integration.
 *
 * Requires:
 *   - backend running on http://localhost:4000
 *   - frontend running on http://localhost:5173
 *   - Google Chrome installed (override with CHROME_PATH)
 *
 * Run: node scripts/test-auth-flow.mjs
 */
import puppeteer from 'puppeteer-core'
import { existsSync, mkdirSync } from 'fs'
import { join } from 'path'

const CHROME_PATH = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const APP_URL = process.env.APP_URL || 'http://localhost:5173'
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@resortdesk.local'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@12345'
const ARTIFACT_DIR = process.env.E2E_ARTIFACTS || '/tmp/rd-e2e'

const SUFFIX = Date.now().toString(36)
const AGENT_EMAIL = `e2e.agent.${SUFFIX}@example.com`
const AGENT_PASSWORD = 'Agent@12345'
const AGENT_NEW_PASSWORD = 'AgentNew@12345'
const LIMITED_EMAIL = `e2e.limited.${SUFFIX}@example.com`
const LIMITED_PASSWORD = 'Limited@12345'
const LIMITED_NEW_PASSWORD = 'LimitedNew@12345'
const CUSTOM_ROLE_NAME = `Front Desk E2E ${SUFFIX}`
const CUSTOM_ROLE_CODE = `front_desk_e2e_${SUFFIX}`
const LIMITED_ROLE_NAME = `Limited E2E ${SUFFIX}`
const LIMITED_ROLE_CODE = `limited_e2e_${SUFFIX}`

if (!existsSync(ARTIFACT_DIR)) mkdirSync(ARTIFACT_DIR, { recursive: true })

let passed = 0
const pageErrors = []
const consoleErrors = []

function ok(condition, label) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${label}`)
  passed += 1
  console.log(`  ✓ ${label}`)
}

function step(title) {
  console.log(`\n▶ ${title}`)
}

async function setInput(page, selector, value) {
  await page.waitForSelector(selector, { visible: true })
  await page.$eval(selector, (el) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
    setter.call(el, '')
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await page.type(selector, value)
}

async function selectByText(page, selector, text) {
  await page.waitForSelector(selector, { visible: true })
  await page.$eval(
    selector,
    (el, wanted) => {
      const option = [...el.options].find((o) => o.textContent.trim() === wanted)
      if (!option) throw new Error(`Option not found: ${wanted}`)
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
      setter.call(el, option.value)
      el.dispatchEvent(new Event('change', { bubbles: true }))
    },
    text,
  )
}

async function textOf(page, selector) {
  await page.waitForSelector(selector, { visible: true })
  return page.$eval(selector, (el) => el.textContent.trim())
}

async function click(page, selector) {
  await page.waitForSelector(selector, { visible: true })
  await page.click(selector)
}

async function waitText(page, selector, substring, timeout = 10000) {
  await page.waitForFunction(
    (sel, sub) => {
      const el = document.querySelector(sel)
      return Boolean(el && (el.textContent || '').includes(sub))
    },
    { timeout },
    selector,
    substring,
  )
}

async function exists(page, selector) {
  return page.$(selector).then(Boolean)
}

async function login(page, email, password) {
  await page.waitForSelector('[data-testid="login-email"]', { timeout: 15000, visible: true })
  await setInput(page, '[data-testid="login-email"]', email)
  await setInput(page, '[data-testid="login-password"]', password)
  await click(page, '[data-testid="login-submit"]')
}

async function waitForShell(page) {
  await page.waitForSelector('[data-testid="app-shell"]', { timeout: 15000, visible: true })
}

async function waitForLogin(page) {
  await page.waitForSelector('[data-testid="login-email"]', { timeout: 15000, visible: true })
}

async function logout(page) {
  await click(page, '[data-testid="user-menu-button"]')
  await click(page, '[data-testid="logout-btn"]')
  await waitForLogin(page)
}

async function shot(page, name) {
  await page.screenshot({ path: join(ARTIFACT_DIR, `${name}.png`), fullPage: true })
}

async function gotoView(page, view) {
  await click(page, `[data-testid="nav-${view}"]`)
}

async function readNavLabels(page) {
  return page.$$eval('.sidebar nav .nav-btn', (els) => els.map((e) => e.textContent.trim()))
}

async function run() {
  console.log('Launching Chrome:', CHROME_PATH)
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    defaultViewport: { width: 1440, height: 900 },
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  })

  try {
    const context = await browser.createBrowserContext()
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    page.on('pageerror', (err) => {
      pageErrors.push(err.message)
      console.error('  PAGE ERROR:', err.message)
    })
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
        consoleErrors.push(msg.text())
        console.error('  CONSOLE ERROR:', msg.text())
      }
    })

    // ── 1. Login page & validation ─────────────────────────────────────────
    step('Login page loads for a guest and validates input')
    await page.goto(APP_URL, { waitUntil: 'networkidle2' })
    const cdp = await page.createCDPSession()
    await cdp.send('Network.clearBrowserCookies')
    await page.evaluate(() => localStorage.clear())
    await page.reload({ waitUntil: 'networkidle2' })
    await waitForLogin(page)
    ok(!(await exists(page, '[data-testid="app-shell"]')), 'App shell is not shown to guests')
    await shot(page, '01-login')

    await setInput(page, '[data-testid="login-email"]', 'not-an-email')
    await setInput(page, '[data-testid="login-password"]', 'whatever')
    await click(page, '[data-testid="login-submit"]')
    await waitText(page, '[data-testid="login-error"]', 'valid email')
    ok(true, 'Invalid email is rejected client-side')

    await setInput(page, '[data-testid="login-email"]', ADMIN_EMAIL)
    await setInput(page, '[data-testid="login-password"]', 'WrongPass@1')
    await click(page, '[data-testid="login-submit"]')
    await waitText(page, '[data-testid="login-error"]', 'Invalid email or password.')
    ok(true, 'Wrong password shows the server error')

    // ── 2. Admin login ─────────────────────────────────────────────────────
    step('Admin signs in and sees the authenticated workspace')
    await setInput(page, '[data-testid="login-password"]', ADMIN_PASSWORD)
    await click(page, '[data-testid="login-submit"]')
    await waitForShell(page)
    ok((await textOf(page, '[data-testid="current-user-name"]')) === 'Administrator', 'Sidebar shows the signed-in user')
    ok((await textOf(page, '[data-testid="current-user-role"]')) === 'Admin', 'Sidebar shows the role name')
    const adminNav = await readNavLabels(page)
    for (const label of ['Today', 'Leads', 'Pipeline', 'Import', 'Insights', 'Users', 'Roles']) {
      ok(adminNav.some((l) => l.startsWith(label)), `Admin nav includes ${label}`)
    }
    ok(!(await exists(page, '.staff-chip-btn [aria-haspopup="listbox"]')), 'Staff switcher is gone')
    await shot(page, '02-admin-dashboard')

    // ── 3. Reload keeps the session ────────────────────────────────────────
    step('Reloading the page restores the session (refresh cookie + CSRF)')
    await page.reload({ waitUntil: 'networkidle2' })
    await waitForShell(page)
    ok((await textOf(page, '[data-testid="current-user-name"]')) === 'Administrator', 'Session restored after reload')
    ok(!(await exists(page, '[data-testid="login-email"]')), 'Login form is not shown after restore')

    // ── 4. Users view ──────────────────────────────────────────────────────
    step('Users view lists users and creates a new Agent')
    await gotoView(page, 'users')
    await page.waitForSelector('[data-testid="users-table"]')
    const adminRow = await textOf(page, `[data-testid="user-row-${ADMIN_EMAIL}"]`)
    ok(adminRow.includes('Administrator') && adminRow.includes('Admin') && adminRow.includes('Active'), 'Admin row shows name, role and Active status')
    await shot(page, '03-users-list')

    await click(page, '[data-testid="add-user-btn"]')
    await page.waitForSelector('[data-testid="create-user-modal"]')
    await setInput(page, '[data-testid="user-form-name"]', 'E2E Agent')
    await setInput(page, '[data-testid="user-form-email"]', AGENT_EMAIL)
    await setInput(page, '[data-testid="user-form-password"]', AGENT_PASSWORD)
    await selectByText(page, '[data-testid="user-form-role"]', 'Agent')
    await click(page, '[data-testid="user-form-submit"]')
    await page.waitForSelector(`[data-testid="user-row-${AGENT_EMAIL}"]`)
    const agentRow = await textOf(page, `[data-testid="user-row-${AGENT_EMAIL}"]`)
    ok(agentRow.includes('E2E Agent') && agentRow.includes('Agent') && agentRow.includes('Active'), 'New user appears as an active Agent')
    await shot(page, '04-user-created')

    step('Duplicate email is rejected in the create user modal')
    await click(page, '[data-testid="add-user-btn"]')
    await page.waitForSelector('[data-testid="create-user-modal"]')
    await setInput(page, '[data-testid="user-form-name"]', 'Duplicate')
    await setInput(page, '[data-testid="user-form-email"]', AGENT_EMAIL)
    await setInput(page, '[data-testid="user-form-password"]', 'Duplicate@12345')
    await click(page, '[data-testid="user-form-submit"]')
    await waitText(page, '[data-testid="user-form-error"]', 'already exists')
    ok(true, 'Duplicate email shows "already exists"')
    await click(page, '[data-testid="create-user-modal"] .sheet-head .btn-icon')
    await page.waitForFunction(() => !document.querySelector('[data-testid="create-user-modal"]'))

    step('Admin resets the new user password')
    await click(page, `[data-testid="user-reset-${AGENT_EMAIL}"]`)
    await page.waitForSelector('[data-testid="reset-password-modal"]')
    await setInput(page, '[data-testid="reset-password-input"]', 'short')
    await setInput(page, '[data-testid="reset-password-confirm"]', 'short')
    await click(page, '[data-testid="reset-password-submit"]')
    await waitText(page, '[data-testid="reset-password-error"]', 'at least 8')
    ok(true, 'Short reset password is rejected')
    await setInput(page, '[data-testid="reset-password-input"]', AGENT_NEW_PASSWORD)
    await setInput(page, '[data-testid="reset-password-confirm"]', AGENT_NEW_PASSWORD)
    await click(page, '[data-testid="reset-password-submit"]')
    await page.waitForFunction(() => !document.querySelector('[data-testid="reset-password-modal"]'))
    await waitText(page, '.toast', 'Password reset')
    ok(true, 'Reset password succeeds with a toast')

    // ── 5. Roles view ──────────────────────────────────────────────────────
    step('Roles view shows system roles and their access')
    await gotoView(page, 'roles')
    await page.waitForSelector('[data-testid="role-card-admin"]')
    const adminCard = await textOf(page, '[data-testid="role-card-admin"]')
    ok(adminCard.includes('System') && adminCard.includes('roles.write') && adminCard.includes('users.write'), 'Admin role card lists all access')
    const agentCard = await textOf(page, '[data-testid="role-card-agent"]')
    ok(agentCard.includes('System') && agentCard.includes('leads.read'), 'Agent role card lists its access')
    ok(!(await exists(page, '[data-testid="role-delete-agent"]')), 'System roles have no delete button')
    await shot(page, '05-roles')

    step('Admin creates a custom role with selected access')
    await click(page, '[data-testid="add-role-btn"]')
    await page.waitForSelector('[data-testid="role-form-modal"]')
    await setInput(page, '[data-testid="role-form-name"]', CUSTOM_ROLE_NAME)
    const autoCode = await page.$eval('[data-testid="role-form-code"]', (el) => el.value)
    ok(autoCode === CUSTOM_ROLE_CODE, 'Role code is generated from the name')
    await setInput(page, '[data-testid="role-form-desc"]', 'Front desk team')
    await click(page, `[data-testid="access-checkbox-leads.read"]`)
    await click(page, `[data-testid="access-checkbox-users.read"]`)
    await click(page, '[data-testid="role-form-submit"]')
    await page.waitForSelector(`[data-testid="role-card-${CUSTOM_ROLE_CODE}"]`)
    const customCard = await textOf(page, `[data-testid="role-card-${CUSTOM_ROLE_CODE}"]`)
    ok(customCard.includes('Custom') && customCard.includes('leads.read') && customCard.includes('users.read') && !customCard.includes('roles.write'), 'Custom role shows only the selected access')
    await shot(page, '06-custom-role-created')

    step('Admin edits the custom role access')
    await click(page, `[data-testid="role-edit-${CUSTOM_ROLE_CODE}"]`)
    await page.waitForSelector('[data-testid="role-form-modal"]')
    await click(page, `[data-testid="access-checkbox-insights.read"]`)
    await click(page, `[data-testid="access-checkbox-users.read"]`)
    await click(page, '[data-testid="role-form-submit"]')
    await page.waitForFunction(() => !document.querySelector('[data-testid="role-form-modal"]'))
    await waitText(page, `[data-testid="role-card-${CUSTOM_ROLE_CODE}"]`, 'insights.read')
    const editedCard = await textOf(page, `[data-testid="role-card-${CUSTOM_ROLE_CODE}"]`)
    ok(editedCard.includes('leads.read') && editedCard.includes('insights.read') && !editedCard.includes('users.read'), 'Access was replaced by the edited selection')

    step('Admin deletes the custom role (two-step confirm)')
    await click(page, `[data-testid="role-delete-${CUSTOM_ROLE_CODE}"]`)
    await click(page, `[data-testid="role-delete-confirm-${CUSTOM_ROLE_CODE}"]`)
    await page.waitForFunction(
      (sel) => !document.querySelector(sel),
      {},
      `[data-testid="role-card-${CUSTOM_ROLE_CODE}"]`,
    )
    ok(true, 'Custom role deleted')

    step('Admin creates a limited role (leads.read + users.read)')
    await click(page, '[data-testid="add-role-btn"]')
    await page.waitForSelector('[data-testid="role-form-modal"]')
    await setInput(page, '[data-testid="role-form-name"]', LIMITED_ROLE_NAME)
    await click(page, `[data-testid="access-checkbox-leads.read"]`)
    await click(page, `[data-testid="access-checkbox-users.read"]`)
    await click(page, '[data-testid="role-form-submit"]')
    await page.waitForSelector(`[data-testid="role-card-${LIMITED_ROLE_CODE}"]`)
    ok(true, 'Limited role created')

    step('Admin creates a user with the limited role')
    await gotoView(page, 'users')
    await page.waitForSelector('[data-testid="users-table"]')
    await click(page, '[data-testid="add-user-btn"]')
    await page.waitForSelector('[data-testid="create-user-modal"]')
    await setInput(page, '[data-testid="user-form-name"]', 'Limited User')
    await setInput(page, '[data-testid="user-form-email"]', LIMITED_EMAIL)
    await setInput(page, '[data-testid="user-form-password"]', LIMITED_PASSWORD)
    await selectByText(page, '[data-testid="user-form-role"]', LIMITED_ROLE_NAME)
    await click(page, '[data-testid="user-form-submit"]')
    await page.waitForSelector(`[data-testid="user-row-${LIMITED_EMAIL}"]`)
    ok((await textOf(page, `[data-testid="user-row-${LIMITED_EMAIL}"]`)).includes(LIMITED_ROLE_NAME), 'Limited user created with the custom role')

    // ── 6. Agent login (all access) ────────────────────────────────────────
    step('Admin logs out; new Agent signs in with the reset password')
    await logout(page)
    await login(page, AGENT_EMAIL, AGENT_PASSWORD)
    await waitText(page, '[data-testid="login-error"]', 'Invalid email or password.')
    ok(true, 'Old password no longer works after reset')
    await setInput(page, '[data-testid="login-password"]', AGENT_NEW_PASSWORD)
    await click(page, '[data-testid="login-submit"]')
    await waitForShell(page)
    ok((await textOf(page, '[data-testid="current-user-name"]')) === 'E2E Agent', 'Agent name shown')
    ok((await textOf(page, '[data-testid="current-user-role"]')) === 'Agent', 'Agent role shown')
    const agentNav = await readNavLabels(page)
    for (const label of ['Today', 'Leads', 'Import', 'Insights', 'Users', 'Roles']) {
      ok(agentNav.some((l) => l.startsWith(label)), `Agent (all access) sees ${label}`)
    }
    await shot(page, '07-agent-dashboard')

    step('Lead assignment uses real users from the API instead of hard-coded staff')
    await gotoView(page, 'leads')
    await page.waitForSelector('.lead-card')
    await click(page, '.lead-card .lead-name')
    await page.waitForSelector('#detail-assignee')
    // Users load asynchronously; wait for the team list to arrive in the assignee picker.
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('#detail-assignee option')].some(
          (o) => o.textContent.trim() === 'Administrator · Admin',
        ),
      { timeout: 10000 },
    )
    const assigneeOptions = await page.$$eval('#detail-assignee option', (els) => els.map((e) => e.textContent.trim()))
    ok(assigneeOptions.some((o) => o.startsWith('E2E Agent')), 'Assignee options include the signed-in Agent')
    ok(assigneeOptions.some((o) => o === 'Administrator · Admin'), 'Assignee options include the Admin user')
    ok(!assigneeOptions.some((o) => o.includes('Sana Kapoor')), 'Old dummy staff is gone')
    await shot(page, '08-lead-detail-assignees')
    await click(page, '#detail-assignee') // no-op focus
    await page.select('#detail-assignee', await page.$eval('#detail-assignee option:nth-child(2)', (el) => el.value))
    await waitText(page, '.toast', 'Assigned to')
    ok(true, 'Assigning a lead shows a confirmation toast')
    await click(page, '.sheet-head .btn-icon')
    await page.waitForFunction(() => !document.querySelector('#detail-assignee'))

    step('Agent reload keeps the session')
    await page.reload({ waitUntil: 'networkidle2' })
    await waitForShell(page)
    ok((await textOf(page, '[data-testid="current-user-name"]')) === 'E2E Agent', 'Agent session restored after reload')

    // ── 7. Limited user ────────────────────────────────────────────────────
    step('Limited role user sees only the screens and actions allowed by role_access')
    await logout(page)
    await login(page, LIMITED_EMAIL, LIMITED_PASSWORD)
    await waitForShell(page)
    ok((await textOf(page, '[data-testid="current-user-role"]')) === LIMITED_ROLE_NAME, 'Limited role shown')
    const limitedNav = await readNavLabels(page)
    ok(limitedNav.some((l) => l.startsWith('Today')), 'Sees Today')
    ok(limitedNav.some((l) => l.startsWith('Leads')), 'Sees Leads')
    ok(limitedNav.some((l) => l.startsWith('Pipeline')), 'Sees Pipeline')
    ok(limitedNav.some((l) => l.startsWith('Users')), 'Sees Users')
    ok(!limitedNav.some((l) => l.startsWith('Import')), 'Does not see Import')
    ok(!limitedNav.some((l) => l.startsWith('Insights')), 'Does not see Insights')
    ok(!limitedNav.some((l) => l.startsWith('Roles')), 'Does not see Roles & access')
    ok(!(await exists(page, '[data-testid="sidebar-add-enquiry"]')), 'Add enquiry button is hidden without leads.write')
    await shot(page, '09-limited-dashboard')

    await gotoView(page, 'leads')
    await page.waitForSelector('.lead-card')
    await click(page, '.lead-card .lead-name')
    await page.waitForSelector('[data-testid="lead-readonly"]')
    ok(await page.$eval('#detail-assignee', (el) => el.disabled), 'Lead editing is read-only without leads.write')
    ok(!(await exists(page, '#detail-note')), 'Note form is hidden in read-only mode')
    await click(page, '.sheet-head .btn-icon')
    await page.waitForFunction(() => !document.querySelector('#detail-assignee'))

    // Direct API check from the browser: the BE also enforces access.
    const forbidden = await page.evaluate(async () => {
      const res = await fetch('http://localhost:4000/api/v1/roles', { credentials: 'include' })
      return res.status
    })
    ok(forbidden === 401, 'Roles API without a bearer token is rejected')

    // ── 8. Change password ─────────────────────────────────────────────────
    step('User changes their own password from the account menu')
    await click(page, '[data-testid="user-menu-button"]')
    await click(page, '[data-testid="change-password-btn"]')
    await page.waitForSelector('[data-testid="change-password-modal"]')
    await setInput(page, '[data-testid="cp-current"]', LIMITED_PASSWORD)
    await setInput(page, '[data-testid="cp-new"]', LIMITED_NEW_PASSWORD)
    await setInput(page, '[data-testid="cp-confirm"]', 'Different@12345')
    await click(page, '[data-testid="cp-submit"]')
    await waitText(page, '[data-testid="cp-error"]', 'do not match')
    ok(true, 'Mismatched confirmation is rejected')
    await setInput(page, '[data-testid="cp-current"]', 'WrongCurrent@1')
    await setInput(page, '[data-testid="cp-confirm"]', LIMITED_NEW_PASSWORD)
    await click(page, '[data-testid="cp-submit"]')
    await waitText(page, '[data-testid="cp-error"]', 'Current password is incorrect.')
    ok(true, 'Wrong current password is rejected')
    await setInput(page, '[data-testid="cp-current"]', LIMITED_PASSWORD)
    await click(page, '[data-testid="cp-submit"]')
    await page.waitForFunction(() => !document.querySelector('[data-testid="change-password-modal"]'))
    await waitText(page, '.toast', 'Password changed')
    ok(true, 'Password changed toast shown')

    await page.reload({ waitUntil: 'networkidle2' })
    await waitForShell(page)
    ok((await textOf(page, '[data-testid="current-user-name"]')) === 'Limited User', 'Current session still valid after password change')

    await logout(page)
    await login(page, LIMITED_EMAIL, LIMITED_PASSWORD)
    await waitText(page, '[data-testid="login-error"]', 'Invalid email or password.')
    ok(true, 'Old password rejected after change')
    await setInput(page, '[data-testid="login-password"]', LIMITED_NEW_PASSWORD)
    await click(page, '[data-testid="login-submit"]')
    await waitForShell(page)
    ok(true, 'New password works')
    await logout(page)

    // ── 9. Logout everywhere ───────────────────────────────────────────────
    step('Log out everywhere revokes other browser sessions')
    await login(page, ADMIN_EMAIL, ADMIN_PASSWORD)
    await waitForShell(page)

    const contextB = await browser.createBrowserContext()
    const pageB = await contextB.newPage()
    pageB.setDefaultTimeout(15000)
    await pageB.goto(APP_URL, { waitUntil: 'networkidle2' })
    await login(pageB, ADMIN_EMAIL, ADMIN_PASSWORD)
    await waitForShell(pageB)
    ok(true, 'Second browser context signed in')

    await click(page, '[data-testid="user-menu-button"]')
    await click(page, '[data-testid="logout-all-btn"]')
    await waitForLogin(page)
    ok(true, 'Session A signed out everywhere')

    await pageB.reload({ waitUntil: 'networkidle2' })
    await waitForLogin(pageB)
    ok(true, 'Session B was revoked by logout-all')
    await contextB.close()

    // ── 10. Deactivate / reactivate user ───────────────────────────────────
    step('Admin deactivates a user: login is blocked until reactivated')
    await login(page, ADMIN_EMAIL, ADMIN_PASSWORD)
    await waitForShell(page)
    await gotoView(page, 'users')
    await page.waitForSelector(`[data-testid="user-toggle-${AGENT_EMAIL}"]`)
    await click(page, `[data-testid="user-toggle-${AGENT_EMAIL}"]`)
    await waitText(page, `[data-testid="user-row-${AGENT_EMAIL}"]`, 'Inactive')
    ok(true, 'User row shows Inactive')

    const contextC = await browser.createBrowserContext()
    const pageC = await contextC.newPage()
    pageC.setDefaultTimeout(15000)
    await pageC.goto(APP_URL, { waitUntil: 'networkidle2' })
    await login(pageC, AGENT_EMAIL, AGENT_NEW_PASSWORD)
    await waitText(pageC, '[data-testid="login-error"]', 'Account is not active.')
    ok(true, 'Deactivated user cannot sign in')
    await contextC.close()

    await click(page, `[data-testid="user-toggle-${AGENT_EMAIL}"]`)
    await waitText(page, `[data-testid="user-row-${AGENT_EMAIL}"]`, 'Active')
    ok(true, 'User reactivated')

    step('Admin cannot deactivate their own account')
    await click(page, `[data-testid="user-toggle-${ADMIN_EMAIL}"]`)
    await waitText(page, '.toast', 'cannot deactivate your own account')
    ok(true, 'Self-deactivation is blocked with a toast')
    await shot(page, '10-users-final')

    // ── 11. Mobile viewport smoke test ─────────────────────────────────────
    step('Mobile viewport: topbar account menu works')
    const contextM = await browser.createBrowserContext()
    const pageM = await contextM.newPage()
    pageM.setDefaultTimeout(15000)
    await pageM.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
    await pageM.goto(APP_URL, { waitUntil: 'networkidle2' })
    await login(pageM, ADMIN_EMAIL, ADMIN_PASSWORD)
    await waitForShell(pageM)
    ok(await exists(pageM, '.mobile-nav'), 'Mobile nav is rendered')
    await shot(pageM, '11-mobile-dashboard')
    await click(pageM, '[data-testid="user-menu-button-top"]')
    await click(pageM, '[data-testid="logout-btn-top"]')
    await waitForLogin(pageM)
    ok(true, 'Mobile topbar logout returns to the login page')
    await contextM.close()

    await context.close()
  } finally {
    await browser.close()
  }

  console.log('\n──────────────────────────────────────────────')
  if (pageErrors.length > 0) {
    console.error(`✗ ${pageErrors.length} page error(s):`, pageErrors)
    process.exitCode = 1
  }
  if (consoleErrors.length > 0) {
    console.error(`✗ ${consoleErrors.length} console error(s):`, consoleErrors)
    process.exitCode = 1
  }
  if (!process.exitCode) {
    console.log(`✅ E2E PASSED — ${passed} assertions, 0 page errors, 0 console errors`)
  }
  console.log(`Screenshots: ${ARTIFACT_DIR}`)
}

run().catch((err) => {
  console.error('\n❌ E2E FAILED:', err.message)
  process.exit(1)
})
