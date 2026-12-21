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

Until B is done the button answers "the server cannot send our template
yet" and agents use copy and paste or the `.eml` file.

**C. Send from the CRM, and keep a copy the CRM can show**

Pasting into Outlook by hand loses the design (it depends on each agent's
paste setting), and nothing records what the client really received. So
sending should go through the CRM, and the CRM should hold the record.

1. Sending at once. The same request as in B with one more field:

   ```
   POST /quotations/{id}/email
   { "method": "outlook", "send": true, "to": [...], "cc": [...],
     "subject": "...", "html": "...", "inline_images": [...],
     "pdf_html": "...", "file_name": "...", "template": "..." }
   ```

   With `send: true` the server creates the message in the agent's mailbox
   and sends it straight away (it then sits in their Sent Items). The answer
   is the email object with `status: "sent"` and `sent_at`; the quotation
   moves to `sent` and the lead to Quoted, as mark-sent does. This needs the
   delegated permission `Mail.Send` in the Entra app, next to
   `Mail.ReadWrite`. Without `send`, it leaves a draft as in B.

2. Keeping the content. For every email made this way, draft or sent, store
   the `html` and the PDF (S3) with the email record.

3. Reading it in the CRM:

   ```
   GET /emails/{id}/content
   → { "subject", "to", "cc", "html", "file_name", "pdf_url", "sent_at" }
   ```

   `pdf_url` is a short-lived download link. `404` when no content is kept
   (emails sent by hand, or older ones). The lead page's Emails tab has a
   "View" button that calls this.

4. Optional, for oversight: `GET /emails?user_id=&lead_id=&from=&to=` for
   admins, so every email sent through the CRM can be listed in one place.

Who may read an email's content: everyone who can see the lead, or only the
sender and admins? Please decide; the frontend follows the answer.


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


## 3. Asking a client for documents: done

Built by the backend (thank you) and in use: the lead page's "Documents" tab
and the client page at `/u/<code>` follow the "Documents tab and client page"
guide. The frontend address must serve `/u/<code>` for the links to open.


## 4. Outsourced work on a lead: done

Built by the backend (thank you) and in use: the lead page's "Outsourcing"
tab calls `GET/POST /leads/{id}/outsourcing`, `PATCH/DELETE /outsourcing/{id}`
and shows the P&L that comes with the list.

Still open, small:

- A number on the lead object (for example `outsourced`) and a filter
  `GET /leads?outsourced=true`, so the leads list can mark outsourced leads.
  Today only the lead page knows.
- A list of firms used before, so their details can be filled in again.


## 5. Lead statuses from the server, with "ringing": done

Built by the backend (thank you) and in use: the frontend loads
`GET /lead-stages` once after sign-in and builds the board, sidebar, filters,
badges and timeline from it. No status name, colour or order is fixed in the
frontend any more.


## 6. New: calling a client from the CRM

Wanted: the agent presses "Call" on a lead, their own phone rings, then the
client is connected. No recording and no transcript; only a log of who
called whom, when, for how long, and whether it connected.

This needs a telephony provider with click-to-call (for India: Exotel,
Knowlarity, Ozonetel, MyOperator or similar). Suggested shape:

- `POST /leads/{id}/calls` with `{ contact_id }`: the server asks the
  provider to ring the agent's phone (from the user's `phone`), then the
  client. Answers `201` with the call.
- The provider's webhook updates the call: `status` (ringing, connected,
  no_answer, busy, failed), `started_at`, `connected_at`, `ended_at`,
  `duration_seconds`.
- `GET /leads/{id}/calls`: the log, newest first.
- Timeline kind `call_made` with `{ contact_name, status, duration_seconds }`.
- A call that ends as `no_answer` could move a `new` lead to `ringing`.

Recording stays off at the provider.


## 7. Already known, for completeness

- The deployed frontend calls the API through its own address
  (`/api/v1` forwarded by Vercel), because `CORS_ORIGINS` does not include
  it. Either is fine; tell us if you prefer a direct call.
- For Outlook: `OUTLOOK_REDIRECT_URL` must be the frontend's `/outlook` page.

Thank you.
