# Part 2 (login help) vs BACKEND-LOGIN-HELP.md — differences

Comparing **Part 2 "PROPOSED, NOT BUILT"** of the CSG CRM API note against our
`BACKEND-LOGIN-HELP.md` (the front-end's earlier suggestion + open questions).

Short version: the **sign-in-with-a-code** flow matches almost exactly. The
**forgot-password** flow is genuinely different — our doc assumed an emailed
**reset link with a token**, Part 2 proposes an emailed **6-digit code** typed
into the app. Error codes also differ. Details below.

Endpoint names and paths are identical in both:
`/auth/login-code`, `/auth/login-code/verify`, `/auth/forgot-password`, `/auth/reset-password`.

---

## A. Things that MATCH (no change needed)

- **Sign-in-with-a-code, both steps.**
  - `POST /auth/login-code { email }` → 204, same answer whether or not the
    account exists. ✔ identical.
  - `POST /auth/login-code/verify { email, code }` → 200 with the same body as
    `POST /auth/login` (token, expires_at, user). ✔ identical.
- **`POST /auth/forgot-password { email }` → 204 always.** ✔ identical.
- **Code rules:** 6 digits, valid 10 minutes, works once, a new request cancels
  the previous code. ✔ identical.
- **Never reveal whether an email has an account.** ✔ identical.
- **5 wrong tries then the code is dead,** user asks for a new one. ✔ identical.
- **429 `too_many_attempts`** for rate limiting. ✔ both use the same code.

---

## B. Real DIFFERENCES (need a decision / front-end change)

### B1. Forgot-password: link+token (ours) vs code in request body (Part 2) — biggest difference
- **BACKEND-LOGIN-HELP.md:** `POST /auth/reset-password { token, new_password }`.
  The email carries a **link** to `https://crm.csgadvisory.com/reset-password?token=...`
  and a separate reset-password web page consumes the token. (That page was
  never built — "it will be once the token format is known.")
- **Part 2:** `POST /auth/reset-password { email, code, new_password }`. No link,
  no token, no separate page — the user types the same 6-digit **code** sent by
  email, right in the sign-in flow.
- **Impact:** the request body is different (`token` → `email` + `code`), and the
  whole "reset link page" idea is dropped. Our placeholder `src/lib/loginHelpApi.js`
  lists `reset-password { token, new_password }` — that would change to
  `{ email, code, new_password }`.

### B2. Reset credential lifetime: 30 min (ours) vs 10 min (Part 2)
- **Ours:** "a reset **link** lasts 30 minutes."
- **Part 2:** the reset **code** follows the common 10-minute rule like every
  other code. (Consistent, but shorter than our 30-minute suggestion.)

### B3. Error on a bad/expired code
- **`login-code/verify`** — ours: **422** with `fields.code`. Part 2: **401
  `invalid_code`**.
- **`reset-password`** — ours: **410 or 422 `link_expired`**. Part 2: **401
  `invalid_code`** (for wrong/expired/used code). There is **no 410** in Part 2,
  and the code name is `invalid_code`, not `link_expired`.
- **Impact:** our placeholder throws a `fields.code` (422-style) error on a bad
  code. Against the real server the front end must treat **401 `invalid_code`**
  as "wrong/expired code, offer Send again," and keep **422 `validation_failed`**
  only for things like a too-short password.

### B4. Password length rule now stated
- **Ours:** only "422 with `fields.new_password` for a weak password" — no length.
- **Part 2:** the new password must be **12 to 128 characters**.

---

## C. New in Part 2, not in our doc (mostly additive — adopt)

- **60-second wait between code requests** (both kinds). Ours mentioned rate
  limiting generally but no explicit 60s gap. Part 2 wants a 60s "Send again"
  countdown on screen.
- **Sign-in code and reset code are not interchangeable** — "a sign-in code
  can't reset a password, and a reset code can't sign in." Not stated in ours.
- **Send the code as a string** because it can start with 0. Not stated in ours
  (our demo already generates it, but this is worth pinning as a rule).
- **503 `email_unavailable`** — if the email service is off/not set up, both
  flows fail this way and the UI should offer the password instead. This also
  effectively answers our open question #1 ("can the server send email today?"):
  possibly not yet — hence the fallback.
- **reset-password also replaces a temporary password** and **signs the user out
  everywhere.** Ours only said "signs out other sessions" (for the link). Part 2
  adds the temp-password replacement, then opens sign-in with "Password changed.
  Sign in."
- **UI specifics:** `inputmode="numeric"`, `autocomplete="one-time-code"` on the
  code field. Not in ours.

---

## D. In our doc, NOT addressed by Part 2 (still open)

- **Our 3 backend questions:**
  1. Can the server send email by itself today? — Part 2 implies "maybe not"
     via `503 email_unavailable`, but doesn't confirm a sender.
  2. Both features or only one? — Part 2 proposes **both**. (Answered.)
  3. Should deactivated / must-change-password users be refused here the same as
     at normal sign-in? — **not answered** in Part 2.
- **Per-IP rate limiting** and the **activity log** (requested / used / failed,
  without the code) from our "suggested rules" — Part 2 doesn't mention either.
  These are server-side, so possibly just unstated rather than dropped, but worth
  confirming.

---

## E. Summary table

| Topic | BACKEND-LOGIN-HELP.md | Part 2 (proposed) | Same? |
|---|---|---|---|
| login-code (request + verify) | email→204; verify→login body | identical | ✔ |
| forgot-password step 1 | email→204 | identical | ✔ |
| reset-password body | `{ token, new_password }` (link) | `{ email, code, new_password }` | ✘ |
| reset credential lifetime | link, 30 min | code, 10 min | ✘ |
| bad code error (verify) | 422 `fields.code` | 401 `invalid_code` | ✘ |
| bad code error (reset) | 410/422 `link_expired` | 401 `invalid_code` | ✘ |
| password length | unspecified | 12–128 chars | ✘ (new) |
| 60s between requests | not stated | required | ✘ (new) |
| code types separated | not stated | yes | ✘ (new) |
| email outage fallback | — | 503 `email_unavailable` | ✘ (new) |
| deactivated / temp-pw users | open question | not answered | open |
| per-IP limit + activity log | suggested | not mentioned | open |
