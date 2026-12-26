import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Preview with the security headers used in production, so a CSP mistake shows up in the e2e tests.
const { headers } = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[]
}
const siteHeaders = Object.fromEntries(
  (headers.find((h) => h.source === '/(.*)')?.headers ?? []).map((h) => [h.key, h.value]),
)

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  preview: { headers: siteHeaders },
  server: {
    // In development, /api/crawl is served by the Crawl Finder server
    // (projects/crawl-finder, `npm run dev`). On Vercel it is api/crawl.ts.
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
})
