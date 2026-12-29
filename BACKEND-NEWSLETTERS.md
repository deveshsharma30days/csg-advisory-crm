# Newsletters: what the frontend needs from the backend

> **Status, 29 Dec 2026.** Part 1 is built on the server and the front end now
> uses it, as the backend described it (not exactly as written below):
> `subject` (required, 300), `html`, `text`, `content`; list without
> html/text/content; PATCH replaces `content` whole; delete and edit on drafts
> only (409 `already_sent`); `POST /newsletters/{id}/mark-sent` takes no body;
> only admins write. The template is kept in `content.tpl`, and who it went to
> in `content.sent`, saved just before mark-sent. Parts 2 (sending) and 3
> (picture upload) are not built; the front end does not call them.
> Backend's decisions for part 2: one mail per person, not Bcc; unsubscribe is
> saved against the email address, not the contact or the lead.

The CRM now has a Newsletters page: an agent picks a template, changes the
wording, chooses who gets it and sends it. The templates and the email layout
are made in the frontend, as with quotations. The backend only stores the
wording and, later, sends the email.

Today nothing of this exists on the server, so newsletters are kept in the
agent's browser and sent by hand from Outlook (everyone in Bcc). Part 1 moves
them to the server. Part 2 lets the server send them.

All paths are under `/api/v1`, with the usual token and error format.

## Part 1: store newsletters (needed first)

A newsletter:

```json
{
  "id": "uuid",
  "template": "digest",
  "subject": "CSG Advisory update: January 2027",
  "title": "What changed this month",
  "status": "draft",
  "content": { },
  "created_by": "uuid", "creator_name": "Adam Agent",
  "created_at": "...", "updated_at": "...",
  "sent_at": null, "sender_name": null,
  "audience": "", "recipients": 0, "method": ""
}
```

- `status` is `draft` or `sent`.
- `template` is one of `digest`, `calendar`, `announce`, `greeting`. Please
  accept any short text, so a new template needs no backend change.
- `content` is a JSON object the frontend owns. Please store it as it comes
  and do not check its fields (limit: 200 KB). Its keys today: `tpl`, `look`,
  `name`, `subject`, `issue`, `title`, `hero`, `heroAlt`, `greet`, `intro`,
  `articles` (list of `{ t, p, l, u, img }`), `datesT`, `dates`, `tipT`, `tip`,
  `btnL`, `btnU`, `closing`, `sign`, `links`, `footer`.
- `subject` and `title` are copies of the same keys in `content`, for the list.

| Call | Body | Answer |
|---|---|---|
| `GET /newsletters?status=&limit=&offset=` | | `{ data, total, limit, offset }`, last changed first. `content` may be left out of the list. |
| `POST /newsletters` | `{ template, subject, title, content }` | 201, the newsletter |
| `GET /newsletters/{id}` | | the newsletter |
| `PATCH /newsletters/{id}` | `{ template, subject, title, content }` | the newsletter. 409 `already_sent` if it is sent. |
| `DELETE /newsletters/{id}` | | 204. 409 `already_sent` if it is sent. |
| `POST /newsletters/{id}/mark-sent` | `{ audience, recipients, method }` | the newsletter, now `sent`, with `sent_at` and `sender_name`. For a newsletter sent by hand from Outlook. `audience` is text such as "Status: Won", `recipients` a number, `method` text. |

Who may do what: every signed-in user can read, create and send; a draft can be
changed or deleted by the person who made it and by admins. Tell us if you
would rather limit sending to admins.

## Part 2: send from the server (later, needs Outlook set up)

```
GET  /newsletters/audience?stage=&sector=
  -> { "leads": 120, "emails": 97, "without_email": 31, "unsubscribed": 4 }

POST /newsletters/{id}/send
  { "audience": { "stage": "won", "sector": "" },     or  { "emails": ["a@b.com"] }
    "html": "<the finished email>",
    "text": "<the same as plain text>",
    "inline_images": [ { "cid": "csglogo@quote", "name": "logo.png",
                         "content_type": "image/png", "data": "<base64>" } ] }
  -> 202 the newsletter with status "sending"
```

- One email per recipient (or Bcc in batches under Exchange's limit of 500),
  from the agent's connected mailbox, as with quotations.
- Emails come from the lead's `email` and every contact's `email`, each address
  once. An empty `stage` and `sector` means every lead.
- The same errors as sending a quotation: `outlook_not_configured`,
  `outlook_not_connected`, `outlook_refused`, `outlook_unavailable`.
- The newsletter then gets `status` `sending`, `sent` or `failed`, and
  `recipients`, `delivered` and `failed_count`.
- Unsubscribe: a field on the lead contact, such as `no_newsletters: true`,
  that the send leaves out. The footer asks people to reply with
  "Unsubscribe", so an agent needs a place to tick it.
- A timeline entry on each lead, `newsletter_sent` with
  `{ newsletter_id, subject }`, would be useful but can wait.

## Part 3: pictures (small, useful early)

A newsletter has a cover picture and a picture per story. Today the agent can
only give a link to a picture that is already on the internet. To let them
upload one:

```
POST /newsletter-images      multipart, field "file" (JPEG or PNG, up to 2 MB)
  -> 201 { "url": "https://.../abc.jpg" }
```

The link must open without signing in, because the client's mail program
loads it, and it must keep working after the newsletter is sent.

## Questions

1. Is Part 1 fine as written? The frontend will match whatever you document.
2. For Part 2, one email per person or Bcc batches?
3. Should unsubscribing sit on the contact or on the lead?
