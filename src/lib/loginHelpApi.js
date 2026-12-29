// Forgot password and sign-in by code: the ONE placeholder file.
//
// The server has no endpoints for these yet (see BACKEND-LOGIN-HELP.md).
// Until it has, the real sign-in page only explains who can reset a password,
// and the demo walks through the screens on made-up data. Nothing here signs
// anyone in on the real server.
//
// Planned (names to be confirmed by the backend):
//   POST /auth/forgot-password   { email }            -> 204, always the same answer
//   POST /auth/reset-password    { token, new_password }
//   POST /auth/login-code        { email }            -> 204, always the same answer
//   POST /auth/login-code/verify { email, code }      -> same answer as POST /auth/login
import { isMock } from '../api/client.js'

export const SERVER_READY = false

const notReady = () => Object.assign(new Error('not ready'), { code: 'not_ready' })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const okEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())

function check(email) {
  if (!okEmail(email)) throw Object.assign(new Error('invalid'), { fields: { email: 'Enter your work email address' } })
}

// Ask for a password reset email.
export async function requestPasswordReset(email) {
  check(email)
  if (!isMock) throw notReady()
  await wait(400)
  return { demo: true }
}

// Ask for a 6-digit sign-in code by email.
let demoCode = null
export async function requestLoginCode(email) {
  check(email)
  if (!isMock) throw notReady()
  await wait(400)
  demoCode = { email: email.trim().toLowerCase(), code: String(Math.floor(100000 + Math.random() * 900000)) }
  return { demo: true, code: demoCode.code }
}

// Demo only: checks the code shown on screen and returns the demo account to sign in as.
export async function verifyLoginCode(email, code) {
  if (!isMock) throw notReady()
  await wait(300)
  const { DEMO_USERS } = await import('../api/mock/seed.js')
  const user = DEMO_USERS.find((d) => d.email.toLowerCase() === String(email).trim().toLowerCase())
  if (!demoCode || demoCode.email !== String(email).trim().toLowerCase() || demoCode.code !== String(code).trim() || !user) {
    throw Object.assign(new Error('invalid'), { fields: { code: 'That code is not right. Check it or ask for a new one.' } })
  }
  demoCode = null
  return user
}
