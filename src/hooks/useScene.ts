import { useCallback, useRef, useState } from 'react'

export type Scene =
  | 'INTRO'
  | 'COUNTDOWN'
  | 'ENVELOPE'
  | 'LETTER'
  | 'FIREWORKS'
  | 'WISH'
  | 'ENDING'

export interface SceneControl {
  scene: Scene
  transitioning: boolean
  replayKey: number
  go: (next: Scene) => void
  /** 重播：重置所有场景状态并回到开场（背景音乐保持连续） */
  replay: () => void
  handlePeak: () => void
  handleDone: () => void
}

/**
 * 场景状态机：只能按流程前进；转场由 SceneTransition 承担，
 * 遮罩峰值时切换场景内容（busy 锁防止重复点击）。
 */
export function useScene(initial: Scene): SceneControl {
  const [scene, setScene] = useState<Scene>(initial)
  const [transitioning, setTransitioning] = useState(false)
  const [replayKey, setReplayKey] = useState(0)
  const pendingRef = useRef<Scene | null>(null)
  const busyRef = useRef(false)

  const go = useCallback((next: Scene) => {
    if (busyRef.current) return
    busyRef.current = true
    pendingRef.current = next
    setTransitioning(true)
  }, [])

  const replay = useCallback(() => {
    if (busyRef.current) return
    busyRef.current = true
    pendingRef.current = 'INTRO'
    setReplayKey((k) => k + 1)
    setTransitioning(true)
  }, [])

  const handlePeak = useCallback(() => {
    const next = pendingRef.current
    pendingRef.current = null
    if (next) setScene(next)
  }, [])

  const handleDone = useCallback(() => {
    busyRef.current = false
    setTransitioning(false)
  }, [])

  return { scene, transitioning, replayKey, go, replay, handlePeak, handleDone }
}
