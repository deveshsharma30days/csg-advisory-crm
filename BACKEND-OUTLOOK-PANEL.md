# CSG panel inside Outlook (add-in): what the server needs

For the backend and whoever runs the web server. 21 Dec 2026.

Until Entra is set up, quotations go out through a small CSG panel that runs
**inside Outlook** (an Outlook add-in). Outlook loads the panel from our own
address, and the panel calls our API with the agent's CRM sign-in. So Outlook
comes to us; the server never calls Microsoft. No Entra app, no webhook and no
WebSocket is needed for this.

The mailbox page (BACKEND-MAILBOX.md) and "Send now" (BACKEND-MAIL.md) stay as
they are, for after Entra.


## How it works

1. In the CRM, "Send to client" → "Open in Outlook". The frontend calls
   `POST /quotations/{id}/email` with `method: "file"` and the usual fields
   (`subject, html, inline_images, pdf_html, file_name, template, to, cc`).
   The quotation becomes `ready`. A new Outlook email opens in another tab.
2. In that email the agent opens the CSG panel
   (`https://crm.csgadvisory.com/outlook-addin/index.html`). It calls:
   - `GET /quotations?status=ready&limit=50`
   - `GET /quotations/{id}` (for `email.id`)
   - `GET /emails/{id}/content` (for `subject, to, cc, html, file_name`)
   - `GET /emails/{id}/pdf`
   and puts the body, the pictures, the recipients and the PDF into the email.
3. After sending, the panel calls `POST /quotations/{id}/mark-sent`.
4. In an email being read, the panel calls `GET /leads?q=<address>&limit=5`
   for the sender and recipients, and links to the lead.
5. Sign-in inside the panel: `POST /auth/login`, `GET /auth/me`,
   `POST /auth/logout`, with the token kept in the panel's own storage.

Every endpoint above exists today. **Nothing new has to be built.**


## Please check on the API

1. `GET /emails/{id}/content` and `GET /emails/{id}/pdf` must answer for an
   email that is still waiting (`status: "draft"`, `method: "file"`), not only
   for sent ones.
2. In the `html` from `/content`, pictures must be `data:` (as you said the
   logo is). The panel turns each into an inline attachment itself.
3. `GET /leads?q=` must match a contact's email address. If the search
   parameter has another name, tell me.
4. Optional, later: `GET /quotations?status=ready&created_by=me`, so the panel
   lists only the agent's own. Today it lists everyone's.


## Please check on the web server (the one serving crm.csgadvisory.com)

1. `/outlook-addin/` must be served as real files (`index.html`, `addin.js`,
   `manifest.xml`, five icons), not answered with the app's `index.html`.
   They are in the build's `dist/outlook-addin/`.
2. That folder must be allowed inside Outlook's frame. Do not send
   `X-Frame-Options` for it, and if a `Content-Security-Policy` with
   `frame-ancestors` is sent, it must allow Outlook:
   `frame-ancestors 'self' https://outlook.office.com https://outlook.office365.com https://outlook.cloud.microsoft https://*.office.com https://*.office365.com`
   The rest of the site can keep refusing frames.
3. If a `Content-Security-Policy` limits scripts, allow
   `https://appsforoffice.microsoft.com` for that folder (Microsoft's add-in
   library).
4. `manifest.xml` should be served as `text/xml` or `application/xml`, over
   HTTPS, without a sign-in.
5. The manifest names `https://crm.csgadvisory.com`. If the CRM is opened on
   another address, tell me and I will change the file.


## Adding it to Outlook

- One person: https://aka.ms/olksideload → My add-ins → Custom Addins →
  Add a custom add-in → Add from File → the manifest. Steps are on the CRM's
  My Outlook page.
- Everyone at once: Microsoft 365 admin centre → Settings → Integrated apps →
  Upload custom apps → the same manifest. This needs an administrator but no
  Entra app registration.


## Known limits of this first version

- Not tried inside real Outlook yet. It can only be tried after it is live on
  the domain, because Outlook loads it from there over HTTPS.
- The CRM learns that a quotation was sent from the panel's "I have sent it"
  (or "Send and record", where Outlook supports sending from a panel). If the
  agent presses Outlook's own Send and nothing else, the quotation stays
  "waiting to be sent" until they press "I have sent it" in the CRM.
- It works in Outlook on the web and the new Outlook. Classic Outlook for
  Windows should work too but is the least certain.
- Client replies are not read. That is the mailbox page, after Entra.
