import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const backend = process.env.FLAVOLAB_BACKEND_URL || process.env.FLAVOGLYCOLAB_BACKEND_URL || 'http://127.0.0.1:8767'
const proxy = { target: backend, changeOrigin: false }

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          whitespace: 'preserve',
        },
      },
    }),
  ],
  base: '/',
  // TASK-121: public/ 仅含 lab3d 旧快照；生产 /lab3d/ 由 serve_lab 从
  // platforms/lab3d-source/dist 供应，复制进 dist 属不可达死重。dev 经代理取最新。
  publicDir: false,
  build: {
    // REPORT-096 留存政策：保留旧哈希资产，避免已开页面与边缘缓存回源失效（TASK-120）。
    emptyOutDir: false,
    // 旧内核 webview（钉钉 UWS 等）语法降级；运行时 API 缺口由 src/compat.js 兜底。
    target: 'chrome87',
    // The molecule viewer fetches these files under a same-origin CSP.
    assetsInlineLimit(filePath) {
      if (/[\\/]assets[\\/]molecules[\\/][^\\/]+\.json$/.test(filePath)) return false
    },
    rollupOptions: {
      output: {
        // Vue vendor 单独成块：业务代码变更时 vue chunk 哈希保持稳定，利于回访缓存。
        manualChunks(id) {
          if (id.includes('/node_modules/vue/') || id.includes('/node_modules/@vue/')) return 'vue'
        },
      },
    },
  },
  resolve: {
    alias: {
      '@lab': fileURLToPath(new URL('./legacy/student', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    fs: { allow: ['..'] },
    proxy: {
      '/lab/': proxy,
      '/lab3d/': proxy,
      '/api': proxy,
      '/content/': proxy,
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
  },
})
