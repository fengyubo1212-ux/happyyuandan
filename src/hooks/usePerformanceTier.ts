import { useState } from 'react'

export type PerformanceTier = 'high' | 'mid' | 'low'

export interface PerformanceState {
  tier: PerformanceTier
  reducedMotion: boolean
}

/**
 * 依据「减弱动效」偏好与设备能力（CPU 核心数 / 内存 / DPR / 视口像素量）
 * 判定渲染档位：high / mid / low。
 * 档位在页面加载时确定一次；用户切换系统减弱动效后刷新页面即可生效。
 */
export function detectPerformance(): PerformanceState {
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (reducedMotion) return { tier: 'low', reducedMotion }

  const dpr = window.devicePixelRatio || 1
  const cores = navigator.hardwareConcurrency ?? 4
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 4
  const megaPixels =
    ((window.innerWidth * dpr) * (window.innerHeight * dpr)) / 1_000_000

  let score = 0
  if (cores <= 2) score += 2
  if (memory <= 2) score += 2
  if (dpr > 2) score += 1
  if (megaPixels > 6) score += 1

  if (score >= 4) return { tier: 'low', reducedMotion }
  if (score >= 2) return { tier: 'mid', reducedMotion }
  return { tier: 'high', reducedMotion }
}

export function usePerformanceTier(): PerformanceState {
  const [state] = useState<PerformanceState>(() => detectPerformance())
  return state
}
