// Sign in with a code, and forgot password. One small layer over the four
// public endpoints from the backend note (no Authorization header, JSON body):
//
//   POST /auth/login-code          { email }               -> 204, always the same
//   POST /auth/login-code/verify   { email, code }         -> 200, same body as /auth/login
//   POST /auth/forgot-password     { email }               -> 204, always the same
//   POST /auth/reset-password      { email, code, new_password } -> 204
//
// A 204 is returned whether or not the email has an account, so the screens
// never reveal who has one. A 401 here means the code is wrong or expired, not
// that a session ended, so these calls go through authApi() (quiet, no token).
import { authApi, isMock } from '../api/client.js'

// Email as typed, tidied. Lower-cased so the demo matches its seed accounts.
const normEmail = (email) => String(email || '').trim().toLowerCase()
// The code is text, can start with 0, and pasted spaces are fine: keep only
// the digits and send those.
const cleanCode = (code) => String(code || '').replace(/\s/g, '')

// STEP 1 of signing in with a code: ask for one.
export const requestLoginCode = (email) => authApi('POST', '/auth/login-code', { email: normEmail(email) })
// STEP 2: sign in. Returns the same body as a password sign-in.
export const verifyLoginCode = (email, code) =>
  authApi('POST', '/auth/login-code/verify', { email: normEmail(email), code: cleanCode(code) })

// STEP 1 of forgot password: ask for a code.
export const requestPasswordReset = (email) => authApi('POST', '/auth/forgot-password', { email: normEmail(email) })
// STEP 2: set the new password. The one request checks the code and changes
// the password together; only new_password is sent.
export const resetPassword = (email, code, new_password) =>
  authApi('POST', '/auth/reset-password', { email: normEmail(email), code: cleanCode(code), new_password })

// Demo only: the mock sends no email, so the screens can show the code that
// "was sent". Returns null on the real server and for an email with no account.
export async function peekDemoCode(email, kind) {
  if (!isMock) return null
  const mock = await import('../api/mock/server.js')
  return mock.peekDemoCode?.(normEmail(email), kind) ?? null
}
