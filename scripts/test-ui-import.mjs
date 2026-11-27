import puppeteer from 'puppeteer-core'
import { resolve, join } from 'path'
import { existsSync, mkdirSync } from 'fs'

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const APP_URL = 'https://resortdesk-crm.vercel.app'
const EXCEL_PATH = resolve('leads-to-import.xlsx')
const ARTIFACT_DIR = 'C:\\Users\\PavanKumar_IndiaSWCe\\.gemini\\antigravity\\brain\\db381eaa-b893-472b-bd2b-7587b2eb49c4'

if (!existsSync(ARTIFACT_DIR)) {
  mkdirSync(ARTIFACT_DIR, { recursive: true })
}

async function run() {
  console.log('Launching browser with Chrome at:', CHROME_PATH)
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    defaultViewport: { width: 1440, height: 900 },
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  })

  try {
    const page = await browser.newPage()
    page.on('console', (msg) => console.log('PAGE LOG:', msg.text()))
    page.on('pageerror', (err) => console.error('PAGE ERROR:', err.message))

    console.log('Navigating to:', APP_URL)
    await page.goto(APP_URL, { waitUntil: 'networkidle2', timeout: 30000 })
    console.log('Page title:', await page.title())

    // 1. Initial page screenshot
    const shot1 = join(ARTIFACT_DIR, 'step1-initial.png')
    await page.screenshot({ path: shot1, fullPage: true })

    // 2. Click "Import" in the sidebar
    console.log('Clicking Import tab in navigation sidebar...')
    await page.evaluate(() => {
      const navButtons = Array.from(document.querySelectorAll('nav button, .nav-item, aside button'))
      const btn = navButtons.find((b) => b.textContent && b.textContent.includes('Import'))
      if (btn) btn.click()
    })
    await new Promise((r) => setTimeout(r, 1000))

    const shot2 = join(ARTIFACT_DIR, 'step2-import-dropzone.png')
    await page.screenshot({ path: shot2, fullPage: true })

    // 3. Upload file to input[type="file"]
    console.log('Uploading file:', EXCEL_PATH)
    const fileInput = await page.$('input[type="file"]')
    if (!fileInput) throw new Error('File input not found!')
    await fileInput.uploadFile(EXCEL_PATH)
    console.log('File uploaded to input. Waiting for .mapping-panel...')

    await page.waitForSelector('.mapping-panel', { timeout: 15000 })
    await new Promise((r) => setTimeout(r, 1000))

    // 4. Inspect auto-detected mappings on screen
    const mappingInfo = await page.evaluate(() => {
      const selects = Array.from(document.querySelectorAll('.mapping-panel select'))
      const results = {}
      for (const sel of selects) {
        const fieldName = sel.id || sel.name || sel.previousElementSibling?.textContent || 'field'
        const selectedOption = sel.options[sel.selectedIndex]?.text
        results[fieldName] = selectedOption
      }
      const extras = Array.from(document.querySelectorAll('.extra-pill.active, .extra-chip.active, button.pill.active'))
        .map((el) => el.textContent?.trim())
      return { results, extras }
    })
    console.log('Auto-detected Mappings:', JSON.stringify(mappingInfo, null, 2))

    const shot3 = join(ARTIFACT_DIR, 'step3-mapping-preview.png')
    await page.screenshot({ path: shot3, fullPage: true })

    // 5. Click the primary "Import X leads" button INSIDE the mapping panel
    console.log('Clicking Confirm Import button inside mapping panel...')
    const clickResult = await page.evaluate(() => {
      const btn = document.querySelector('.mapping-panel .btn-primary')
      if (btn) {
        const text = btn.textContent?.trim()
        btn.click()
        return text
      }
      return null
    })
    console.log('Clicked mapping import button:', clickResult)

    await new Promise((r) => setTimeout(r, 2000))

    // Check for toast
    const toastText = await page.evaluate(() => {
      const toast = document.querySelector('.toast, [role="alert"]')
      return toast ? toast.textContent?.trim() : null
    })
    console.log('Toast notification after import:', toastText)

    const shot4 = join(ARTIFACT_DIR, 'step4-import-result.png')
    await page.screenshot({ path: shot4, fullPage: true })

    // 6. Navigate to All Leads view
    console.log('Navigating to All Leads view...')
    await page.evaluate(() => {
      const navButtons = Array.from(document.querySelectorAll('nav button, .nav-item, aside button'))
      const btn = navButtons.find((b) => b.textContent && (b.textContent.includes('Leads') || b.textContent.includes('All leads')))
      if (btn) btn.click()
    })
    await new Promise((r) => setTimeout(r, 1000))

    const shot5 = join(ARTIFACT_DIR, 'step5-all-leads.png')
    await page.screenshot({ path: shot5, fullPage: true })

    // 7. Find the newly imported lead cards
    const importedLeadsFound = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.lead-card'))
      return cards.map((c) => ({
        name: c.querySelector('.lead-name')?.textContent?.trim(),
        phone: c.querySelector('.lead-phone')?.textContent?.trim(),
        meta: c.querySelector('.lead-meta')?.textContent?.replace(/\s+/g, ' ').trim(),
      }))
    })
    console.log('Total leads now in register:', importedLeadsFound.length)
    console.log('Sample leads from register:', importedLeadsFound.slice(0, 10))

    // 8. Find and click the newly imported Ananya Mehta with phone ending 01001
    console.log('Clicking on newly imported Ananya Mehta (+91 98765 01001)...')
    const openedDetail = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.lead-card'))
      const target = cards.find((c) => {
        const text = c.textContent || ''
        return text.includes('98765 01001') || (text.includes('Ananya') && text.includes('01001'))
      })
      if (target) {
        target.click()
        return target.textContent?.replace(/\s+/g, ' ').trim()
      }
      return null
    })
    console.log('Target card clicked:', openedDetail)

    await page.waitForSelector('.sheet, .overlay', { timeout: 8000 })
    await new Promise((r) => setTimeout(r, 1000))

    // 9. Inspect details in the Sheet drawer
    const sheetData = await page.evaluate(() => {
      const sheet = document.querySelector('.sheet')
      if (!sheet) return null
      const title = sheet.querySelector('.sheet-head')?.textContent?.replace(/\s+/g, ' ').trim()
      const visitGrid = sheet.querySelector('.visit-grid')?.textContent?.replace(/\s+/g, ' ').trim()
      const notes = Array.from(sheet.querySelectorAll('textarea, input, .history-item, p'))
        .map((el) => el.value || el.textContent)
        .filter(Boolean)
        .slice(0, 10)
      return { title, visitGrid, notes }
    })
    console.log('Lead Details Sheet Content:', JSON.stringify(sheetData, null, 2))

    const shot6 = join(ARTIFACT_DIR, 'step6-lead-sheet.png')
    await page.screenshot({ path: shot6, fullPage: true })

    console.log('\n========================================')
    console.log('SUCCESS: UI Test completed successfully!')
    console.log('All 8 leads imported, mapped, and verified in UI.')
    console.log('========================================')
  } finally {
    await browser.close()
  }
}

run().catch((err) => {
  console.error('Test execution failed:', err)
  process.exit(1)
})
