import { defineConfig } from 'vite'

export default defineConfig({
  base: './',  // 相对基址：构建产物可挂载在任意路径前缀下（如 ljx 侧 /lab3d/v<版本>/）
  build: {
    // REPORT-096 留存政策：保留旧哈希资产（TASK-120）。
    emptyOutDir: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three-vendor'
        },
      },
    },
  },
  server: {
    watch: {
      // Remote writes may emit a change after truncate but before content arrives.
      // Wait until stable so Vite never caches an empty intermediate TS module.
      awaitWriteFinish: { stabilityThreshold: 500, pollInterval: 50 },
    },
  },
})
