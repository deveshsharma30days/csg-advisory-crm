# Sign-in page: forgot password and sign in with a code

Asked by Rashi ma'am on 29 Dec 2026: she could not sign in and wants a
"forgot password" or an OTP option on the sign-in page.

UPDATE (30 Dec 2026): Shreyan sent the full "sign in with a code and forgot
password" API spec, so the screens are now built against the live endpoints,
not the old placeholder. Forgot password is now a 6-digit code plus a new
password on one page (no reset link). See the build note in
`data/out/S18/for_them/`. The rest of this file is kept for the original
background and the open questions below.

The sign-in page has both screens. The front end side is one file,
`src/lib/loginHelpApi.js`, which calls the four public endpoints below through
`authApi()` (no token; a 401 there means a wrong code, not an ended session).
The in-browser demo answers the same endpoints so the whole flow can be tried
on made-up data.

## Questions for the backend

1. Can the server send email by itself today (not through an agent's Outlook)?
   Both features need that. If not, which sender should it use?
2. Do you want both features, or only one? A reset link alone covers "I forgot
   my password". A code covers that too and needs no new password.
3. Should deactivated users, and users who must still change a temporary
   password, be refused here the same way as at the normal sign-in?

## What the front end would call (names are a suggestion)

Forgot password

    POST /auth/forgot-password    { "email": "a@b.com" }
    204 always, whether or not the email has an account.

    POST /auth/reset-password     { "token": "...", "new_password": "..." }
    204. 422 with fields.new_password for a weak password.
    410 or 422 with code "link_expired" for an old or used link.

    The email holds a link to https://crm.csgadvisory.com/reset-password?token=...
    The page for that link is not built yet; it will be once the token format is known.

Sign in with a code

    POST /auth/login-code         { "email": "a@b.com" }
    204 always, whether or not the email has an account.

    POST /auth/login-code/verify  { "email": "a@b.com", "code": "123456" }
    200 with the same body as POST /auth/login.
    422 with fields.code for a wrong or expired code.

## Suggested rules

- The answer never tells whether an email has an account.
- A code is 6 digits, lasts 10 minutes, works once, and a new code cancels the old one.
- A reset link lasts 30 minutes and works once. Using it signs out other sessions.
- Limit requests per email and per IP, with the same 429 "too_many_attempts"
  as sign-in. Limit wrong codes to 5, then the code is dead.
- Both go into the activity log (requested, used, failed), without the code or token.
