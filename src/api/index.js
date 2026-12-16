// The only place the app chooses its data source. Screens import `api` from here
// and never touch the mock or fetch directly.
import { mockApi } from './mock/mockApi.js'
import { httpApi } from './httpApi.js'

export const api = import.meta.env.VITE_API_MODE === 'http' ? httpApi : mockApi
