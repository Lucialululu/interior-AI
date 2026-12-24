import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import glsl from 'vite-plugin-glsl'

export default defineConfig({
  plugins: [react(), glsl()],
  server: {
    // this computer only: the dev server has no passcode. Phones use `npm start`.
    host: 'localhost',
    port: 5173,
    strictPort: true,
    proxy: { '/api': { target: `http://127.0.0.1:${process.env.PORT ?? 8787}`, changeOrigin: false } },
    // never serve private files, even locally
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/reference/**', '**/screenshots/**'] },
    watch: { ignored: ['**/data/**', '**/reference/**', '**/screenshots/**'] },
  },
  assetsInclude: ['**/*.glb'],
})
