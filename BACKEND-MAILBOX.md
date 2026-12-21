# Mailbox inside the CRM: what the server needs

For the backend. 21 Dec 2026.

Outlook's own screen cannot be shown on our domain. Microsoft sends it with
`frame-ancestors 'self' teams.microsoft.com`, so every browser refuses to put it
inside any other site, and no tenant setting changes that. So the CRM draws its
own mailbox on the **My Outlook** page, and the server reads and sends through
the agent's Microsoft connection (Microsoft Graph).

The frontend is built against the endpoints below and works on the demo. On the
live server it shows "The server does not offer the mailbox yet" until
`GET /outlook/folders` exists.

Everything below is under `/api/v1`, with the usual token, and is always the
**signed-in user's own mailbox**. Nobody reads another person's mail, admins
included.


## 1. Set-up on Microsoft and the server (once)

1. In Entra, on the CRM's app registration, the delegated Graph permissions
   must be: `Mail.ReadWrite`, `Mail.Send`, `User.Read`, `offline_access`.
   Reading the mailbox needs nothing beyond `Mail.ReadWrite`. `Mail.Send` is
   the one you were already adding for "Send now".
2. Press **Grant admin consent**.
3. Redirect address: `https://crm.csgadvisory.com/outlook` (exactly).
4. Tenant ID, client ID, secret and redirect address in `.env`, then `make up`.
5. An agent who connected before `Mail.Send` was added must connect again.
   Please answer `409 outlook_not_connected` in that case, so the CRM sends
   them to connect.

No CORS, header or iframe setting is needed anywhere: the browser only ever
talks to our own API.


## 2. Endpoints

A person is `{ "name": "Asha Rao", "email": "asha@client.com" }`. Name may be "".

### Folders

`GET /outlook/folders`

```json
{ "data": [
  { "id": "inbox",   "name": "Inbox",         "unread": 3, "total": 120 },
  { "id": "drafts",  "name": "Drafts",        "unread": 0, "total": 2 },
  { "id": "sent",    "name": "Sent Items",    "unread": 0, "total": 85 },
  { "id": "archive", "name": "Archive",       "unread": 0, "total": 10 },
  { "id": "junk",    "name": "Junk Email",    "unread": 0, "total": 4 },
  { "id": "deleted", "name": "Deleted Items", "unread": 0, "total": 31 }
] }
```

- The frontend shows them in the order they come and opens `inbox` first.
- Please use exactly `inbox`, `sent` and `drafts` as the ids of those three
  (the frontend shows "To …" instead of the sender in `sent` and `drafts`).
  Other ids are up to you; the user's own folders may be added.

### List of emails

`GET /outlook/messages?folder=inbox&q=invoice&limit=25&cursor=<from "next">`

```json
{ "data": [ {
    "id": "AAMk…",
    "conversation_id": "AAQk…",
    "subject": "Re: Compliance quotation",
    "from": { "name": "Arjun Mehta", "email": "arjun@client.com" },
    "to":   [ { "name": "Adam", "email": "adam@csgadvisory.com" } ],
    "cc":   [],
    "received_at": "2026-12-21T10:16:00Z",
    "sent_at": "2026-12-21T10:15:40Z",
    "preview": "Thank you for the quotation. Could you confirm…",
    "is_read": false,
    "is_draft": false,
    "has_attachments": true,
    "lead_id": "<lead id>",
    "lead_name": "Meridian Spice Trading Private Limited"
} ],
  "next": "<opaque text>" }
```

- Newest first. `next` is `null` when there is no more.
- This list uses a cursor, not `offset`, because Graph cannot skip while
  searching. The frontend sends `next` back as `cursor`, unchanged.
- `q` is optional: search within the folder (subject, body, people).
- `received_at` is `null` for sent mail and drafts.
- `lead_id` / `lead_name`: the lead that has a contact with the sender's or a
  recipient's email address; `null` when none. If several match, the most
  recently updated.

### One email

`GET /outlook/messages/{id}` → the same object plus:

```json
{ "html": "<p>Dear Adam…</p>",
  "attachments": [ { "id": "…", "name": "Board_resolution.pdf",
                     "content_type": "application/pdf", "size": 184320 } ] }
```

- `html`: the body as HTML. A plain-text email: wrap it in `<pre>` or `<p>`.
- Pictures placed inside the email (`cid:`): please put them into the HTML as
  `data:` so they show. Do not list those as attachments.
- Scripts need no removal for safety (the frontend shows the email in a locked
  frame where nothing runs), but removing them does no harm.
- Opening an email must not mark it as read by itself; the frontend does that
  with the call below.

### Read / unread

`PATCH /outlook/messages/{id}`  `{ "is_read": true }` → 200, the list object.

### Download an attachment

`GET /outlook/messages/{id}/attachments/{attachmentId}` → the file's bytes,
with its `Content-Type`. Usual token.

### Reply

`POST /outlook/messages/{id}/reply`

```json
{ "html": "<p>Thank you, received.</p>", "reply_all": false }
```

→ 201, the sent email as a list object.

- The server adds the earlier messages below `html`, the way Outlook does
  (Graph's `createReply` / `createReplyAll`, then send).
- Sent from the agent's mailbox, saved in their Sent Items.

### New email

`POST /outlook/messages`

```json
{ "to": ["asha@client.com"], "cc": ["boss@client.com"],
  "subject": "Documents needed", "html": "<p>Dear Asha…</p>" }
```

→ 201, the sent email as a list object. `cc` may be left out.

### Errors

| Status | Code | Meaning |
|---|---|---|
| 409 | `outlook_not_configured` | Outlook is not set up on the server |
| 409 | `outlook_not_connected` | Connect the mailbox, perhaps again |
| 404 | `not_found` | The email or attachment does not exist |
| 422 | `validation_failed` | See `fields` (`to`, `subject`, `html`, `folder`) |
| 502 | `outlook_refused` | Show `message`; it has Microsoft's reason |
| 502 | `outlook_unavailable` | Microsoft did not answer; show `message` |


## 3. Not in this first version

The frontend does not do these yet. Say if any should come first:

- sending attachments with a new email or a reply
- forwarding, deleting, moving to another folder
- editing a draft (drafts can be read; quotation drafts still open in Outlook)
- new-mail alerts: the list refreshes when the page opens and on "Refresh"


## 4. Questions

1. **Logging.** Should emails sent from this page (replies and new emails) be
   added to the lead's Emails tab and the admin email log when the recipient is
   a lead's contact? The owner wants "everything logged in the CRM". The
   frontend needs no change for this.
2. **Storage.** The frontend assumes the server keeps nothing from the mailbox:
   it passes each request through to Graph. Please say if you plan to store
   mail, because that changes what staff should be told.
3. You answered "not now" to showing client replies. This page does show them,
   but only to the mailbox's own owner. Is that acceptable?
