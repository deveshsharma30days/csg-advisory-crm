# For the backend: sending quotations through the CRM (Outlook)

> **Status, 21 Dec 2026: answered by the backend, and the frontend follows it.**
> The email endpoint takes our fields and `send: true`; `GET /emails/{id}/content`,
> `GET /emails/{id}/pdf` and the admin-only `GET /emails` are used by the frontend.
> By-hand sends go as `method: "file"` with the same fields, then `mark-sent`.
> `/quotations/{id}/sends` is not used. Still waiting: Outlook set up on the server.
>
> One thing to confirm: on `GET /emails` the frontend sends `from` and `to` as
> RFC 3339 times (start and end of the chosen days), like every other time in the
> API. Say so if you expect plain dates instead.

Date: 21 Dec 2026. From the frontend.

## What we want

1. The agent presses **Send** in the CRM and the quotation goes out from their
   own Outlook mailbox, looking exactly like it does on screen. No copying and
   pasting by hand: pasting depends on each agent's Outlook paste setting and
   usually drops the colours and layout.
2. The CRM keeps a record of every draft and every sent email, including what
   the client received, so staff can read it in the CRM without opening
   Outlook.

The frontend for this is built and waiting. Below: what the server already
has, what needs changing, and what is missing.

## 1. What the live server has today

Checked on 21 Dec 2026 against `crm-api.csgadvisory.com`, without signing in:
an endpoint that exists answers 401, one that does not answers 404. This shows
only that the route is there, not how it behaves.

| Endpoint | There? | Used by the frontend |
| --- | --- | --- |
| `GET /outlook` | yes | yes: "My Outlook" page and "Send to client" |
| `POST /outlook/connect` | yes | yes |
| `POST /outlook/callback` | yes | yes |
| `DELETE /outlook` | yes | yes |
| `POST /quotations/{id}/email` | yes | yes |
| `POST /quotations/{id}/mark-sent` | yes | yes (when sent by hand) |
| `GET /leads/{id}/emails` | yes | yes: the lead's Emails tab |
| `GET /quotations/{id}/sends` | yes | **no: we have no guide for it** |
| `POST /quotations/{id}/sends` | yes | **no: we have no guide for it** |
| `GET /emails/{id}/content` | **no** | yes: the "View" button on an email |
| `GET /emails` | **no** | not yet (optional, see 3.3) |

## 2. Changes needed in what exists

### 2.1 Outlook is "not set up on the server"

**Updated 31 Dec 2026 — Entra app registration is confirmed.**
Vipin Sir (Microsoft tenant admin) has completed the app registration.
The confirmed non-secret values are:

| Variable | Value |
|---|---|
| `OUTLOOK_TENANT_ID` | `999d85d8-2b9f-4eca-8563-e8c64f938b39` |
| `OUTLOOK_CLIENT_ID` | `c4d64c28-4b37-4562-b6bf-8c475102c69c` |
| `OUTLOOK_REDIRECT_URL` | `https://crm.csgadvisory.com/outlook` |
| `OUTLOOK_SCOPES` | `Mail.ReadWrite Mail.Send User.Read offline_access` |
| `OUTLOOK_CLIENT_SECRET` | **set in secret store only — not in Git or chat** |

Pilot restrictions (from Vipin Sir):
- Pilot user: `info@csgadvisory.com` only. The app assignment in Entra is restricted to this user.
- Individual user consent is still pending — do NOT grant tenant-wide admin consent.
- Only `info@csgadvisory.com` will be able to complete the OAuth flow during the pilot.

`GET /outlook` answers `configured: false`, so nothing can be sent yet.
Once the secret and env vars are set, please:

1. Set `OUTLOOK_TENANT_ID`, `OUTLOOK_CLIENT_ID`, `OUTLOOK_REDIRECT_URL`, and
   `OUTLOOK_CLIENT_SECRET` in the backend secret store / `.env`.
2. Use the Microsoft Entra v2 endpoint for the authorization URL:
   `https://login.microsoftonline.com/{TENANT_ID}/oauth2/v2.0/authorize`
3. Use `https://login.microsoftonline.com/{TENANT_ID}/oauth2/v2.0/token` for
   the token exchange in `POST /outlook/callback`.
4. Store the refresh token securely per user and refresh using `offline_access`.
5. Once configured, `GET /outlook` must answer `configured: true` so the
   frontend can proceed.

Delegated permissions confirmed: `Mail.ReadWrite`, `Mail.Send`, `User.Read`, `offline_access`.

### 2.2 `POST /quotations/{id}/email` must use our content

The quotation templates are drawn by the frontend. With `method: "outlook"`
the server must not draw its own email or PDF. The frontend sends these extra
fields (today they are refused as unknown fields, 400):

```json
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

- `html` is the email body, used as it is. It shows the logo as
  `cid:csglogo@quote`: attach each entry of `inline_images` as an inline
  attachment with that content ID.
- `pdf_html` is the same quotation as a printable A4 page. Turn it into a PDF
  on the server and attach it as `file_name`. (If you prefer the browser to
  upload a finished PDF to S3 and send an `s3_key`, say so.)
- Sizes to allow: `html` and `pdf_html` about 400 KB each, the logo about
  100 KB.
- When these fields are absent, behave as today.

### 2.3 Sending at once: `"send": true`

One more field on the same request:

```json
{ "method": "outlook", "send": true, "...": "as in 2.2" }
```

- With `send: true`: create the message in the agent's mailbox and send it
  immediately (Graph: create the message, then send; it lands in their Sent
  Items). Answer with the email object, `status: "sent"` and `sent_at` set.
  Move the quotation to `sent` and an early-stage lead to Quoted, exactly as
  `mark-sent` does.
- Without `send`: leave a draft, as now, and notice later when it is sent.
- Errors we handle: 409 when Outlook is not configured or not connected, 422
  with `fields`, 502 when Microsoft refuses (show the message).

### 2.4 Keep what was sent

For every email made with 2.2 or 2.3, draft or sent, store with the email
record: the `html`, the PDF (S3), `file_name`, `template`, the sender, `to`,
`cc`, `subject`, and the times.

## 3. Missing endpoints

### 3.1 `GET /emails/{id}/content` (needed)

So staff can read an email in the CRM:

```json
{
  "subject": "...", "to": ["..."], "cc": [],
  "html": "<!DOCTYPE html>...",
  "file_name": "Q-1001_Client_Name.pdf",
  "pdf_url": "https://... (short-lived S3 link)",
  "sent_at": "2026-12-21T08:30:00Z"
}
```

- `404` when no content is kept (sent by hand, or older emails). The frontend
  then says so.
- The `html` may keep `cid:csglogo@quote`; the frontend puts the logo in.

### 3.2 A guide for `/quotations/{id}/sends`

These routes exist, but we were not given their request and response shapes,
so the frontend does not call them. Please send the guide, and say how they
relate to the email records in `GET /leads/{id}/emails`: is a "send" the same
thing as an email, or a separate log? We would prefer one list.

### 3.3 `GET /emails` (optional, for oversight)

A list of all emails sent through the CRM, for admins:
`GET /emails?user_id=&lead_id=&from=&to=&limit=&offset=`, newest first, same
objects as `GET /leads/{id}/emails` plus `lead_id` and `company`.

## 4. Questions

1. Who may read an email's content: everyone who can see the lead, or only
   the sender and admins?
2. Should sending by hand (copy and paste, `.eml` file) stay available once
   Outlook works, or be removed so that everything goes through the CRM?
3. Should the CRM also show replies from the client? That would need the
   server to read the mailbox (`Mail.Read`) and is a bigger piece of work.

## 5. What the frontend does today

- "Send to client" has **Send now** and **Put a draft in my Outlook instead**.
  Both call `POST /quotations/{id}/email` with the fields in 2.2 (and
  `send: true` for Send now). They are greyed out while `GET /outlook` says
  not configured or not connected.
- If the server answers 400 to the new fields, the agent sees "the server
  cannot send our quotation template through Outlook yet".
- The lead's Emails tab has a **View** button that calls
  `GET /emails/{id}/content`.
- "My Outlook" starts connecting by itself once the server is configured.
