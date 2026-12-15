import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    // In development, /api/crawl is served by the Crawl Finder server
    // (projects/crawl-finder, `npm run dev`). On Vercel it is api/crawl.ts.
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
})
