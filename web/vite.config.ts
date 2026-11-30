import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Dev-only proxy (decision: Vite proxy instead of CORS on the API).
    // The browser calls /api/... on the UI's own origin (localhost:5173), so no CORS is needed.
    // Vite forwards the request to the Express API and strips the /api prefix,
    // because the API's routes have no prefix (e.g. /applications, /review-queue).
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
