# CSG Advisory CRM (frontend)

React app for the CSG Advisory CRM API (`https://crm-api.csgadvisory.com/api/v1`).
It follows the "API guide for the frontend" endpoint by endpoint.

## What is in it

| Screen | What it does |
| --- | --- |
| Sign in, change password | Email and password. A temporary password must be changed first. |
| My day | Lead counts by stage, my open tasks, my new leads, latest leads. |
| Leads | Board by stage (drag a card to change its stage) or table, search and filters, a side panel with the main contact and notes. |
| Lead | Stage steps, timeline, tasks, quotations, emails, company details, contacts, notes, assignee (admin). |
| Add / edit lead | Company, contacts and address. Only changed fields are sent. |
| Import | Upload an `.xlsx`, see counts and rows to check, list earlier imports. |
| Quotations | All quotations, filtered by status. |
| Quotation editor | Form on the left, live preview on the right, totals from the server, and the buttons for each status (Mail, Reopen, I have sent it, Revise, Accepted, Declined, Delete). |
| My Outlook | Connect or disconnect the mailbox; also the page Microsoft returns to. |
| Admin | Users (temporary password shown once), quotation defaults, quotation settings. |

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5183.

## Demo data or the real API

Set in `.env.local` (see `.env.example`):

- `VITE_API_MODE=mock` (default). Made-up data kept in the browser. The login
  page shows two demo accounts (an admin and an agent). Nothing reaches the
  real server. The demo "PDF" is an HTML page, Outlook is "not set up", and
  an Excel import only adds one sample lead.
- `VITE_API_MODE=http`. The real API. With `VITE_API_BASE_URL=/api/v1`, the dev
  server forwards `/api` to `VITE_API_PROXY_TARGET`, so no CORS permission is
  needed while developing. **You are then working on live data.**

The deployed site is built in http mode (`.env.production`) with
`VITE_ALLOW_DEMO=true`: real sign-ins use the API, and the sign-in page also
offers a clearly marked demo on made-up data (set it to `false` to remove the
demo; the build then contains no demo code). It calls `/api/v1`
on its own address and `vercel.json` forwards that to the API server, so no
CORS entry is needed. `npm run dev` stays on demo data unless `.env.local` says
otherwise. For Outlook, the site's `/outlook` page must be `OUTLOOK_REDIRECT_URL`
on the server and registered at Microsoft.

## Where things are

- `src/api/client.js`: the only place that talks to the API (`api`, `apiBlob`,
  `apiUpload`). Handles the token, 204, non-JSON answers, 401 and
  `password_change_required`, and logs `X-Request-ID` on failures.
- `src/api/mock/`: the in-browser stand-in (`server.js`) and its made-up data
  (`seed.js`). Same paths and shapes as the guide, lighter validation.
- `src/lib/format.js`: money (paise), dates, labels, timeline sentences.
- `src/pages/`, `src/components/`: the screens. `src/styles.css`: all styling.

## Made in the UI because the backend has no API for it yet

`BACKEND-REQUESTS.md` is the message to the backend team listing all of this.

- **Quotation templates** (`src/quote/`): three designs drawn in the browser
  (`render.js`), picked in a modal with live samples. The form and its
  formatting bar, presets and outputs come from the CSG Quotation Generator.
  The backend stores the wording and numbers; the template choice, colours,
  payment link, "why us" key points and stats, and italic / underline / size /
  colour are kept in this browser only (`model.js`).
- **Send log**: who a quotation went to and the PDF's name are shown from this
  browser; the server only records that it was sent.
- **Documents from a client** (`src/docs/store.js`, lead > Documents tab,
  `/portal/<token>`): a stand-in. Requests and uploaded files stay in the
  browser, the code is shown on screen instead of being sent, and the link
  works only on the same computer.

## Not done or not tested

- Nothing has been run against the real API with a signed-in user. All screens
  were tested on the in-browser stand-in, which was written from the guide.
- Uploading a real Excel file, the Outlook connect round trip and drag and
  drop on the board were not tested.
- Phone-sized screens were not checked.
- No automated tests.
