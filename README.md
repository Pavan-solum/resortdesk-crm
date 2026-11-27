# ResortDesk CRM

Sales CRM demo for resort teams — manage enquiries from Excel uploads, phone calls, and WhatsApp.

## Features

- **Today board** — overdue and due-today follow-ups
- **Lead register** — search and filter by pipeline status
- **Pipeline** — New → Contacted → Quotation sent → Booked / Lost
- **Add enquiry** — save with phone only; source Call or WhatsApp
- **Excel import** — `.xlsx` with Phone (required), Name & Notes (optional); skips duplicates
- **Lead actions** — Call, WhatsApp, notes, schedule next follow-up
- Data persists in `localStorage` (reset from the sidebar)

## Run locally

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually `http://localhost:5173`).

## Build

```bash
npm run build
npm run preview
```
