import { useLayoutEffect, useRef } from 'react'
import { gsap } from '../effects/motion'

interface SceneTransitionProps {
  /** 为 true 时播放一次「遮罩淡入 → 峰值 → 淡出」转场 */
  active: boolean
  /** 遮罩完全遮盖时回调（此时切换场景内容，保证无跳切） */
  onPeak?: () => void
  onDone?: () => void
  /** 总时长（秒） */
  duration?: number
}

/**
 * 统一转场壳：GSAP 驱动的深空遮罩。
 * Phase 4 场景管理器将以本组件作为所有场景切换的标准转场。
 */
export default function SceneTransition({
  active,
  onPeak,
  onDone,
  duration = 0.7,
}: SceneTransitionProps) {
  const ref = useRef<HTMLDivElement>(null)
  const callbacks = useRef({ onPeak, onDone })
  callbacks.current = { onPeak, onDone }

  // useLayoutEffect：遮罩时间线在提交时同步创建，
  // 保证转场开始瞬间遮罩即覆盖（无首帧闪烁），也不依赖浏览器的帧调度。
  useLayoutEffect(() => {
    if (!active || !ref.current) return
    const half = duration / 2
    const tl = gsap.timeline({
      onComplete: () => callbacks.current.onDone?.(),
    })
    tl.to(ref.current, { autoAlpha: 1, duration: half, ease: 'power2.inOut' })
      .add(() => callbacks.current.onPeak?.())
      .to(ref.current, { autoAlpha: 0, duration: half, ease: 'power2.inOut' })
    return () => {
      tl.kill()
    }
  }, [active, duration])

  return <div ref={ref} className="scene-transition" aria-hidden="true" />
}
