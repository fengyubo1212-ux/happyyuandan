import { useEffect, useLayoutEffect, useRef } from 'react'
import { gsap } from '../effects/motion'

interface FireworksSceneProps {
  onDone: () => void
}

/**
 * 场景 5：星空烟花盛典。
 * 烟花由 App 层常驻的 FireworksEngine 燃放；本组件负责标题节奏与自动转场。
 */
export default function FireworksScene({ onDone }: FireworksSceneProps) {
  const rootRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline()
      tl.fromTo(
        '.fw-title',
        { autoAlpha: 0, y: 20 },
        { autoAlpha: 1, y: 0, duration: 1.2, ease: 'expo.out', delay: 4.2 },
      )
        .fromTo(
          '.fw-cn',
          { autoAlpha: 0, letterSpacing: '0.6em' },
          { autoAlpha: 1, letterSpacing: '0.3em', duration: 1.1 },
          '-=0.7',
        )
        .fromTo('.fw-actions', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8 }, '+=0.6')
    }, rootRef)
    return () => ctx.revert()
  }, [])

  // 演出结束后自动进入许愿环节
  useEffect(() => {
    const t = window.setTimeout(onDone, 24_000)
    return () => window.clearTimeout(t)
  }, [onDone])

  return (
    <div ref={rootRef} className="stage-copy">
      <p className="fw-title">HAPPY NEW YEAR 2027</p>
      <p className="fw-cn">新年快乐！</p>
      <div className="stage-actions fw-actions">
        <button type="button" className="btn-ghost btn-primary" onClick={onDone}>
          去许愿 ✦
        </button>
      </div>
    </div>
  )
}
