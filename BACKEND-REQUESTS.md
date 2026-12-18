# Message for the backend team: what the CRM frontend needs next

Hi team,

The frontend now follows the API guide. Three things have been decided on our
side that need backend support. Until then the frontend covers them itself,
in the browser, and marks them as such on screen.

1. The quotation **templates are made in the frontend** (three designs, the
   agent picks one). The backend does not need to draw the quotation any
   more: it stores the wording and numbers, keeps a **log** of what was sent,
   and stores the **file in S3**.
2. A few boxes of the quotation have **no field in the API** yet.
3. A new feature: **asking a client for documents**, with a client upload
   portal that puts files straight into S3.

Paths below are suggestions. Please change names to fit your conventions.


## 1. Quotations: send log and file storage

Today the frontend records a send with `POST /quotations/{id}/email`
(method `file`) followed by `POST /quotations/{id}/mark-sent`. That works, but
the server also builds its own email and PDF, which we no longer use, and
nothing records which file the client actually received.

Please add:

| Call | Purpose |
| --- | --- |
| `POST /quotations/{id}/files/upload-url` with `{ file_name, content_type, size }` | Returns a one-time S3 upload link and the `s3_key`. The browser uploads the PDF (and the HTML) directly. |
| `POST /quotations/{id}/sends` with `{ to, cc, method, template, file_name, s3_key, subject }` | Logs one send. Moves a draft or ready quotation to `sent` and the lead to `quoted`, as mark-sent does now. `method`: `outlook_paste`, `eml`, `other`. |
| `GET /quotations/{id}/sends` | The log, newest first: who, when, to whom, template, file name. |
| `GET /quotations/{id}/sends/{send_id}/file` | A short-lived S3 download link for the stored file. |

Timeline: `quotation_sent` should carry `file_name` and `template`.

### Outlook: setting it up, and drafts with our template

The frontend is ready for Outlook: the "My Outlook" page connects and
disconnects, and "Send to client" has a "Put a draft in my Outlook" button.
Today the page says "Outlook is not set up on the server". Two things are
needed from you.

**A. Set Outlook up on the server**

1. Register the app in Microsoft Entra with delegated permissions
   `Mail.ReadWrite`, `User.Read`, `offline_access`, and create a client
   secret.
2. Add a **Web** redirect address that is the frontend's Outlook page on the
   address agents really use: `https://<CRM address>/outlook`. Set the very
   same value as `OUTLOOK_REDIRECT_URL`.
3. Put the tenant ID, client ID and secret in the backend `.env` and restart.

After this, `GET /outlook` answers `configured: true` and agents can connect.

**B. Let the draft carry our quotation**

The templates are made in the frontend, so the draft must not be drawn by the
server. The frontend already sends this when the agent presses the button
(the extra fields are new; today they would be refused as unknown fields):

```
POST /quotations/{id}/email
{
  "method": "outlook",
  "to": ["client@example.com"],
  "cc": [],
  "subject": "Compliance Framework for FY 2026-27 - ... (Q-1001)",
  "html": "<!DOCTYPE html>...",
  "inline_images": [
    { "cid": "csglogo@quote", "name": "logo.png",
      "content_type": "image/png", "data": "<base64>" }
  ],
  "pdf_html": "<!DOCTYPE html>...",
  "file_name": "Q-1001_Client_Name.pdf",
  "template": "executive"
}
```

- `html`: the email body, used as it is. It refers to the logo as
  `cid:csglogo@quote`; attach each entry of `inline_images` to the draft as an
  inline attachment with that content ID.
- `pdf_html`: the same quotation as a printable A4 page. Please turn it into
  a PDF on the server, attach it to the draft as `file_name`, and keep it as
  the stored file of this send (the S3 file above). If you would rather have
  the browser upload a finished PDF, tell us and we will send an `s3_key`
  instead.
- `subject`, `template`, `file_name`: also for the send log.
- Limits we expect: `html` and `pdf_html` up to about 400 KB each, the logo
  up to about 100 KB.
- The answer stays the email object as now, with `outlook_url` pointing to
  the draft. Noticing that the agent pressed Send, and moving the quotation
  to `sent`, stays as it is.
- When these fields are absent, behave as today.

Until B is done the button answers "the server does not accept our template
yet" and agents use copy and paste or the `.eml` file.


## 2. Quotation fields that are missing

These are in the quotation form (they come from the CSG Quotation Generator)
but the API refuses unknown fields, so they live in the browser only. They are
lost on another computer.

Per quotation, inside the content:

| Proposed field | What it is |
| --- | --- |
| `template` | `executive`, `letterhead` or `vivid`. Which design was chosen. |
| `payment_link`, `payment_label` | Adds a "Pay Now" button under the fee table. |
| `why_us.points` | List of key points, shown with ticks. |
| `why_us.stats` | List of `{ value, label }`, such as "500+ / clients". |
| `style` | Optional object: `{ color, color2, footer_color, footer_style }` to override the template's colours. |
| `formats` | Optional object: per box, `{ bold, italic, underline, size, color }`. |

Text formatting: the API understands `**bold**`. The form also offers italic,
underline, size and colour on selected words, written as `[i]…[/i]`,
`[u]…[/u]`, `[size=20]…[/size]`, `[color=#rrggbb]…[/color]`. Today we strip
these before saving and keep the formatted text in the browser. Please store
them as typed (the frontend draws them). No server rendering is needed.

In the quotation settings (once for the firm):

| Proposed field | What it is |
| --- | --- |
| `logo_url` | Public link of the logo, used in emails. |
| `logo_mode`, `logo_text_dark`, `logo_text_color` | Image or text logo. |
| `tagline` | Line below the logo. |
| `tax_reg_label`, `tax_reg_number` | For example `TRN` or `GSTIN`, printed in the signature. |
| `email_2`, `phone_2` | Second contact line in the signature. |

Other points:

- **More templates of wording.** `GET /quotation-types` has three fixed codes.
  We need to add more (for example "UAE company setup") and a blank one:
  `POST /quotation-types` and `DELETE /quotation-types/{code}`.
- **Draft history.** The form keeps "earlier versions" in the browser when a
  preset replaces the wording. A server-side history of a draft would be
  better (`GET /quotations/{id}/versions`).

Questions:

1. May `items[].quantity` be a decimal (the generator allowed 0.5, 1.5)?
2. May a `scope.sections[]` entry have an empty `heading` (bullets with no
   sub-heading)?
3. Bank details are firm-wide and admin-only. Do we need them per quotation?


## 3. New: asking a client for documents

An agent opens a lead, presses "Ask for documents", types the names of the
documents needed (free text, any number, editable later), and gets a link.
The client opens the link, proves who they are with a one-time code sent to
the phone number or email we already hold, and uploads each document. Files
go directly to a private S3 bucket. The agent then accepts each file or asks
for it again with a reason.

The frontend for all of this is built and runs on a stand-in in the browser.
`src/docs/store.js` holds one function per call below.

For the CRM (signed-in users):

| Call | Purpose |
| --- | --- |
| `GET /leads/{id}/document-requests` | Requests of a lead, with their items. |
| `POST /leads/{id}/document-requests` with `{ title, contact_id, note, expires_in_days, items: [{ name, note, required }] }` | Creates a request. Returns it with `portal_url`. |
| `PATCH /document-requests/{id}` with `{ title, note, status, items }` | Rename, add or remove items; close or reopen. An item that has a file cannot be removed. |
| `POST /document-requests/{id}/items/{item_id}/accept` | Marks the file accepted. |
| `POST /document-requests/{id}/items/{item_id}/reject` with `{ reason }` | Asks for it again. The client sees the reason. |
| `GET /document-requests/{id}/items/{item_id}/file` | A short-lived S3 download link. |

For the client portal (no CRM account, the link's token identifies the request):

| Call | Purpose |
| --- | --- |
| `GET /portal/{token}` | Before sign-in: firm name, request title, company, masked phone and email, open or closed. No document names. |
| `POST /portal/{token}/code` with `{ value }` | `value` is a phone number or email. If it matches the contact, sends a 6-digit code by SMS or email. Always answer the same way, so the link cannot be used to test numbers. |
| `POST /portal/{token}/verify` with `{ code }` | Returns a portal session token, valid for about an hour, for this request only. |
| `GET /portal/{token}/request` | The items with their status. |
| `POST /portal/{token}/items/{item_id}/upload-url` with `{ file_name, content_type, size }` | A one-time S3 upload link. |
| `POST /portal/{token}/items/{item_id}/uploaded` | Confirms the upload; the item becomes `uploaded`. |

Item statuses: `pending`, `uploaded`, `accepted`, `rejected`.
Timeline kinds: `documents_requested`, `document_uploaded`,
`document_accepted`, `document_rejected`.

Security we are counting on:

- Private bucket, encryption at rest, links that expire in minutes.
- The token is long and random; the link expires (default 14 days) and can be
  closed by the agent.
- Limits on code requests and wrong codes, per token and per network.
- File limits enforced on the server too: PDF, JPG, PNG, 10 MB (please confirm
  the limits you want), and a virus scan before the file can be downloaded.
- An SMS and email provider for the codes.
- CORS for the portal's address, since clients are not signed in to the CRM.


## 4. New: outsourced work on a lead

Sometimes part of a lead's work goes to another firm, and that costs us. We
want to record it on the lead: what is outsourced, what it costs, and the
details of the firm. The screen exists (lead page, "Outsourcing" tab) and
keeps its data in the browser until these endpoints exist.

One entry:

```json
{
  "id": "...",
  "lead_id": "...",
  "work": "DSC for two directors",
  "status": "planned",
  "cost": 350000,
  "paid": 100000,
  "due_on": "2027-01-10",
  "notes": "",
  "vendor": {
    "name": "", "contact_name": "", "phone": "", "email": "",
    "address": "", "gstin": "", "pan": "", "bank_details": ""
  },
  "created_by": "...", "creator_name": "...",
  "created_at": "...", "updated_at": "..."
}
```

- `status`: planned, in_progress, done, cancelled.
- `cost` and `paid` in paise. `paid` from 0 to `cost`.
- Required: `work`, `vendor.name`, `cost`.

Endpoints we would call:

- `GET /leads/{id}/outsourcing`: the lead's entries, newest first.
- `POST /leads/{id}/outsourcing`: add one.
- `PATCH /outsourcing/{id}`: change one.
- `DELETE /outsourcing/{id}`: remove one.
- `GET /outsourcing/vendors`: the firms used before, so their details can be
  filled in again. A separate vendors table is fine too; then an entry would
  carry `vendor_id` and we would add vendor create and edit calls.

On the lead object, a number `outsourced` (entries that are not cancelled),
so the list and the lead page can show an "Outsourced" mark, and a filter
`GET /leads?outsourced=true`.

Timeline kinds: `outsourcing_added`, `outsourcing_updated`,
`outsourcing_removed`, with `{ work, vendor, cost }`.

Questions: who may see the cost and the firm's bank details (everyone, or
admins only)? Should the cost show up in any report?


## 5. Already known, for completeness

- The deployed frontend calls the API through its own address
  (`/api/v1` forwarded by Vercel), because `CORS_ORIGINS` does not include
  it. Either is fine; tell us if you prefer a direct call.
- For Outlook: `OUTLOOK_REDIRECT_URL` must be the frontend's `/outlook` page.

Thank you.
