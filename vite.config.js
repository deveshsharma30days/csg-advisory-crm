import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_API_PROXY_TARGET
  return {
    plugins: [react()],
    server: {
      port: Number(process.env.PORT) || 5183,
      strictPort: true,
      // In http mode during development, /api is forwarded to the API server
      // so the browser needs no CORS permission.
      proxy: target ? { '/api': { target, changeOrigin: true } } : undefined,
    },
  }
})
