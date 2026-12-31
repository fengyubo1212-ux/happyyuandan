import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // 使用相对路径，兼容 GitHub Pages 项目子路径部署
  base: './',
  plugins: [react()],
  build: {
    // three 核心类互相强依赖（WebGLRenderer 拖入整个 WebGL 状态机），
    // minify 后 ~545KB / gzip 134KB 已是使用官方构建的最小体积，提高告警阈值至 600KB
    chunkSizeWarningLimit: 600,
    // 手动分包：three / gsap / 其余依赖独立缓存，利于浏览器缓存复用与并行加载
    rolldownOptions: {
      output: {
        manualChunks(id: string): string | void {
          if (!id.includes('node_modules')) return
          if (id.includes('/three/') || id.includes('/three.') || id.includes('/@types/three')) {
            return 'three'
          }
          if (id.includes('/gsap/')) return 'gsap'
          return 'vendor'
        },
      },
    },
  },
})
