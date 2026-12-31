import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/global.css'
import './styles/animations.css'
import './styles/scenes.css'
import App from './App.tsx'
import { gsap } from './effects/motion'

// 仅开发模式：暴露 GSAP 供自动化验收加速动画（生产构建中会被剔除）
if (import.meta.env.DEV) {
  ;(window as unknown as { __gsap?: typeof gsap }).__gsap = gsap
  // 自动化验收加速：?fast=N 将全局时间线加速 N 倍。
  // 由页面自身执行（不受后台标签页 rAF 节流与求值环境隔离影响）。
  const fast = Number(new URLSearchParams(window.location.search).get('fast') || 0)
  if (Number.isFinite(fast) && fast > 0) {
    gsap.globalTimeline.timeScale(fast)
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
