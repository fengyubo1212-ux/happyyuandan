import { useEffect, useState } from 'react'

export const TARGET_YEAR = 2027

/** 倒计时目标：2027 年 1 月 1 日 00:00:00（设备本地时区） */
export function targetTime(): number {
  return new Date(TARGET_YEAR, 0, 1, 0, 0, 0, 0).getTime()
}

export interface CountdownParts {
  done: boolean
  days: number
  hours: number
  minutes: number
  seconds: number
}

/** 基于真实时间计算剩余量；不允许出现负数 */
export function computeCountdown(now: number): CountdownParts {
  const remain = Math.max(0, targetTime() - now)
  return {
    done: remain <= 0,
    days: Math.floor(remain / 86_400_000),
    hours: Math.floor(remain / 3_600_000) % 24,
    minutes: Math.floor(remain / 60_000) % 60,
    seconds: Math.floor(remain / 1_000) % 60,
  }
}

/** 实时倒计时（每 250ms 用 Date 校准，依赖设备本地时间） */
export function useCountdown(): CountdownParts {
  const [parts, setParts] = useState<CountdownParts>(() =>
    computeCountdown(Date.now()),
  )

  useEffect(() => {
    const id = window.setInterval(() => {
      setParts(computeCountdown(Date.now()))
    }, 250)
    return () => window.clearInterval(id)
  }, [])

  return parts
}
