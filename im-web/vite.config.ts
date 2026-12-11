import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootDir, 'VITE_')
  const apiTarget = env.VITE_API_TARGET || 'http://localhost:19090'
  const wsTarget = env.VITE_WS_TARGET || 'ws://localhost:19091'

  return {
    plugins: [vue(), UnoCSS()],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src')
      }
    },
    server: {
      port: 5173,
      strictPort: false,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true },
        '/message': { target: apiTarget, changeOrigin: true },
        '/group': { target: apiTarget, changeOrigin: true },
        '/upload': { target: apiTarget, changeOrigin: true },
        '/im': { target: wsTarget, ws: true, changeOrigin: true }
      }
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            vue: ['vue', 'vue-router', 'pinia'],
            naive: ['naive-ui']
          }
        }
      }
    }
  }
})
