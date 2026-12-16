# CSG Advisory CRM

A React (Vite) CRM front end for CSG Advisory executives, with a neutral,
restrained interface that keeps the csgadvisory.com wordmark and gradient as accents.

## What is in it

- **Login** with Google sign-in (executives use their Gmail / Google account;
  the app never sees a password).
- **Dashboard**: total leads in, leads by status, latest leads.
- **Leads**: every lead, with search and a status filter. Click a lead to
  open its page: requirement, contact, status steps, document checklist,
  quotes and an activity log with notes. Status can be changed there.
- **Send quote** (side navbar): pick or enter a lead, add services and prices,
  see a live quote preview, then save it, print / save as PDF, or open a
  draft in your own email app or WhatsApp.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5183. Until Google sign-in is set up (next section) the
login page shows a "Continue as demo executive" button instead.

## Setting up Google sign-in

1. In Google Cloud Console (APIs & Services > Credentials) create an
   **OAuth client ID** of type **Web application**.
2. Under **Authorised JavaScript origins** add `http://localhost:5183`, and
   later the live CRM address.
3. Copy `.env.example` to `.env.local` and put the client ID in
   `VITE_GOOGLE_CLIENT_ID`. Restart `npm run dev`.
4. List the executives' Google email addresses in `ALLOWED_EMAILS` in
   `src/api/mock/seed.js`. While that list is empty, any Google account can
   sign in.

The demo button disappears once a client ID is set. The real Google flow has
not been tested yet, because no client ID exists for this project.

## Sample data: read this

There is **no real backend yet**. The app runs against an in-browser mock API:

- `src/api/mock/seed.js`: made-up leads, assumed statuses, assumed services
  and placeholder prices, and the demo user. None of it is real CSG data.
- `src/api/mock/mockApi.js`: the mock. It keeps data in the browser's
  localStorage, so changes survive a reload but stay on that one browser.
- The people and company names are invented so the screens look realistic;
  any match with a real person or company is chance. The document checklist
  per service is an assumption too.
- Documents: the mock records only a file's name. "Attach file" keeps the
  file in the open browser tab so it can be viewed; nothing is uploaded.
- "Save quote & mark as sent" only records the quote in the mock and moves the
  lead to "Quote Sent". **The app itself never emails or messages anyone.**
  The email / WhatsApp buttons open a draft in your own app.

## Connecting a real API

Screens only import `api` from `src/api/index.js`. To switch:

1. Copy `.env.example` to `.env.local` and set `VITE_API_MODE=http` and
   `VITE_API_BASE_URL`.
2. Make `src/api/httpApi.js` match the real endpoints. It is a skeleton with
   placeholder paths and has not been tested against any server.

The methods a backend must provide: `loginWithGoogle`, `getSession`, `logout`,
`getMeta`, `listLeads`, `getLeadStats`, `createLead`, `createQuote`,
`listQuotes`.

## Not built yet

- Secure authentication. On the mock, the browser only reads Google's sign-in
  token; it cannot verify it. A real backend must verify the token and check
  the allowed-users list (`POST /auth/google` in `src/api/httpApi.js`).
- User management (the allowed list is a file today).
- Real lead intake from the website forms / WhatsApp.
- Real document upload and storage (needs a backend and a decision on where
  client documents may be kept).
- Editing a lead's contact details, assigning a lead to another executive.
- Server-side sending of quotes, and a generated PDF file (today: browser print).
- Tests.
