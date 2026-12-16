# CSG Advisory CRM

A React (Vite) CRM front end for CSG Advisory executives, styled after
csgadvisory.com (rose-to-purple gradient, dark ink text, pill buttons).

## What is in it

- **Login** with email and password.
- **Dashboard**: total leads in, leads by status, latest leads.
- **Send quote** (side navbar): pick or enter a lead, add services and prices,
  see a live quote preview, then save it, print / save as PDF, or open a
  draft in your own email app or WhatsApp.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5183 and sign in with the demo account listed in
`src/api/mock/seed.js` (`DEMO_USERS`).

## Sample data: read this

There is **no real backend yet**. The app runs against an in-browser mock API:

- `src/api/mock/seed.js`: made-up leads, assumed statuses, assumed services
  and placeholder prices, and the demo login. None of it is real CSG data.
- `src/api/mock/mockApi.js`: the mock. It keeps data in the browser's
  localStorage, so changes survive a reload but stay on that one browser.
- "Save quote & mark as sent" only records the quote in the mock and moves the
  lead to "Quote Sent". **The app itself never emails or messages anyone.**
  The email / WhatsApp buttons open a draft in your own app.

## Connecting a real API

Screens only import `api` from `src/api/index.js`. To switch:

1. Copy `.env.example` to `.env.local` and set `VITE_API_MODE=http` and
   `VITE_API_BASE_URL`.
2. Make `src/api/httpApi.js` match the real endpoints. It is a skeleton with
   placeholder paths and has not been tested against any server.

The methods a backend must provide: `login`, `getSession`, `logout`,
`getMeta`, `listLeads`, `getLeadStats`, `createLead`, `createQuote`,
`listQuotes`.

## Not built yet

- Real authentication (the mock checks a demo password in the browser; this is
  not secure and is for local demo only), password reset, user management.
- Real lead intake from the website forms / WhatsApp.
- A leads list page, lead editing, changing a lead's status by hand.
- Server-side sending of quotes, and a generated PDF file (today: browser print).
- Tests.
