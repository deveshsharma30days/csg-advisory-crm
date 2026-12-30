// The one door to the CRM API. Every screen calls api(), apiBlob() or
// apiUpload() with the paths from the API guide.
//   VITE_API_MODE=http   talks to the real server at VITE_API_BASE_URL
//   anything else        uses the in-browser demo in ./mock/server.js
//   VITE_ALLOW_DEMO=true lets an http build also open the demo from the
//                        sign-in page (made-up data, nothing reaches the server)

const BUILD_HTTP = import.meta.env.VITE_API_MODE === 'http'
const BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1'
const DEMO_KEY = 'csgcrm.demo'
const ROLE_KEY = 'csgcrm.demoRole'

// True when this build holds both the real API and the demo.
export const canSwitchMode = BUILD_HTTP && import.meta.env.VITE_ALLOW_DEMO === 'true'
// Fixed for the life of the page: switching reloads it (see enterDemo).
export const isMock = !BUILD_HTTP || (canSwitchMode && sessionStorage.getItem(DEMO_KEY) === '1')

// sessionStorage: survives the trip to Microsoft and back when connecting
// Outlook, and is gone when the tab closes.
const TOKEN_KEY = 'csgcrm.token'
export const getToken = () => sessionStorage.getItem(TOKEN_KEY)
export const setToken = (t) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY))

// Opens the demo as an admin or an agent. The page reloads so that every
// screen starts clean on the made-up data.
export function enterDemo(role) {
  sessionStorage.setItem(DEMO_KEY, '1')
  sessionStorage.setItem(ROLE_KEY, role)
  setToken(null)
  window.location.assign('/login')
}
export function leaveDemo() {
  sessionStorage.removeItem(DEMO_KEY)
  sessionStorage.removeItem(ROLE_KEY)
  setToken(null)
  window.location.assign('/login')
}
// The role picked on the real sign-in page, read once.
export function takeDemoRole() {
  const role = sessionStorage.getItem(ROLE_KEY)
  sessionStorage.removeItem(ROLE_KEY)
  return role
}

let handlers = { onSignedOut() {}, onPasswordChange() {}, onForbidden() {} }
export const setAuthHandlers = (h) => (handlers = h)

const GENERAL = { code: 'unknown', message: 'Something went wrong. Please try again.' }

// token: use this one instead of the staff sign-in (the client page has its
// own). quiet: a failure does not touch the staff session.
async function send(method, path, { body, form, blob, token, quiet } = {}) {
  const auth = token === undefined ? getToken() : token
  let status, data, file, requestId, retryAfter
  // The first half is fixed at build time, so a build without the demo does
  // not contain the demo code at all.
  if ((import.meta.env.VITE_API_MODE !== 'http' || import.meta.env.VITE_ALLOW_DEMO === 'true') && isMock) {
    const mock = await import('./mock/server.js')
    ;({ status, data, blob: file, retry_after: retryAfter } = await mock.handle({ method, path, body, form, token: auth }))
  } else {
    let res
    try {
      res = await fetch(BASE + path, {
        method,
        headers: {
          ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      })
    } catch {
      throw { code: 'network', message: 'Could not reach the server. Check your connection and try again.' }
    }
    status = res.status
    requestId = res.headers.get('X-Request-ID')
    // How long to wait before asking for another code (seconds). The browser
    // can read this header because the API marks it exposed on these routes.
    retryAfter = res.headers.get('Retry-After')
    if (status === 204) return null
    if (res.ok && blob) return res.blob()
    // nginx can answer with an HTML page while the server restarts.
    data = await res.json().catch(() => null)
  }
  if (status === 204) return null
  if (status >= 200 && status < 300) return blob ? file : data
  const error = { ...(data?.error ?? (data?.code ? data : GENERAL)), status }
  // A 502/503 whose body is not the API's JSON (nginx's HTML page while the
  // server restarts) is the server being briefly unavailable, not a generic
  // fault: treat it as "unavailable" so the screen says so and lets them retry.
  if ((status === 502 || status === 503) && !data?.error?.code && !data?.code) {
    error.code = 'unavailable'
    error.message = 'The server is briefly unavailable. Please try again in a moment.'
  }
  if (retryAfter != null && retryAfter !== '' && Number.isFinite(Number(retryAfter))) error.retry_after = Number(retryAfter)
  if (requestId) console.error(`API ${method} ${path} failed: ${status} ${error.code}, X-Request-ID ${requestId}`)
  if (quiet) throw error
  if (status === 401 && path !== '/auth/login') handlers.onSignedOut()
  if (error.code === 'password_change_required') handlers.onPasswordChange()
  // The user's own role may have changed: the app loads it again.
  else if (status === 403) handlers.onForbidden?.()
  throw error
}

export const api = (method, path, body) => send(method, path, { body })
// Sign-in-help calls (login by code, forgot password). They carry no token,
// and a 401 here means a wrong code, NOT an ended session, so they are quiet:
// they never send the user to the sign-in page the way a normal 401 would.
export const authApi = (method, path, body) => send(method, path, { body, token: null, quiet: true })
// For the client's upload page: no staff session involved.
export const portalApi = (method, path, body, token = null) => send(method, path, { body, token, quiet: true })
// One file from the client's page, as multipart with the field "file".
// XMLHttpRequest is used because fetch cannot report upload progress.
export async function portalUpload(path, file, token, onProgress) {
  if ((import.meta.env.VITE_API_MODE !== 'http' || import.meta.env.VITE_ALLOW_DEMO === 'true') && isMock) {
    onProgress(0.5)
    const form = new FormData()
    form.append('file', file)
    const mock = await import('./mock/server.js')
    const { status, data } = await mock.handle({ method: 'POST', path, form, token })
    onProgress(1)
    if (status >= 200 && status < 300) return data
    throw { ...(data?.error ?? GENERAL), status }
  }
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('file', file)
    const x = new XMLHttpRequest()
    x.open('POST', BASE + path)
    x.setRequestHeader('Authorization', 'Bearer ' + token) // no Content-Type: the browser adds the boundary
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    x.onload = () => {
      let data = null
      try { data = JSON.parse(x.responseText) } catch { /* not JSON */ }
      if (x.status >= 200 && x.status < 300) return resolve(data)
      // nginx answers 413 itself, without the API's JSON.
      reject({ ...(data?.error ?? (data?.code ? data : x.status === 413 ? { code: 'too_large', message: 'This file is too large.' } : GENERAL)), status: x.status })
    }
    x.onerror = () => reject({ code: 'network', message: 'The upload did not go through. Check your connection and try again.', status: 0 })
    x.send(form)
  })
}
export const apiBlob = (path) => send('GET', path, { blob: true })
export const apiUpload = (path, form) => send('POST', path, { form })

// Builds "?a=1&b=2", leaving out empty values.
export function qs(params) {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) p.set(k, v)
  const s = p.toString()
  return s ? '?' + s : ''
}

export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
