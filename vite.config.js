import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'fs'
import path from 'path'

const APP_BUILD_ID =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ||
  process.env.GITHUB_SHA?.slice(0, 12) ||
  `local-${Date.now().toString(36)}`

function emitBuildVersionManifest() {
  return {
    name: 'emit-build-version-manifest',
    apply: 'build',
    closeBundle() {
      const outDir = path.resolve(process.cwd(), 'dist')
      if (!fs.existsSync(outDir)) return
      const payload = {
        buildId: APP_BUILD_ID,
        builtAt: new Date().toISOString()
      }
      fs.writeFileSync(
        path.join(outDir, 'version.json'),
        JSON.stringify(payload, null, 2),
        'utf8'
      )
    }
  }
}

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_BUILD_ID__: JSON.stringify(APP_BUILD_ID)
  },
  plugins: [
    tailwindcss(),
    react(),
    emitBuildVersionManifest()
  ],
  server: {
    host: '0.0.0.0',
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000', // Node.js Express server address
        changeOrigin: true,
        secure: false,
      }
    }
  },
  build: {
    modulePreload: {
      polyfill: true
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) {
              return 'vendor-react';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('chart.js') || id.includes('react-chartjs-2')) {
              return 'vendor-charts';
            }
            if (id.includes('jspdf') || id.includes('html2canvas') || id.includes('xlsx')) {
              return 'vendor-docs';
            }
            if (id.includes('qrcode')) {
              return 'vendor-qr';
            }
            return 'vendor-utils';
          }
        }
      }
    },
    chunkSizeWarningLimit: 800
  }
})
