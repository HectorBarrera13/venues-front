import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  server: {
    proxy: {
      '/auth': {
        target: 'http://localhost:4000',
      },
      '/events-api': {
        target: 'http://localhost:3000',
        rewrite: (path) => path.replace(/^\/events-api/, ''),
      },
      '/api': {
        target: 'http://localhost:3000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
