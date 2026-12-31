import { useEffect, useLayoutEffect, useRef } from 'react'
import { gsap } from '../effects/motion'
import { useCountdown } from '../hooks/useCountdown'

interface CountdownProps {
  onSkip: () => void
  onComplete: () => void
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** 场景 2：新年倒计时（设备本地时间） */
export default function Countdown({ onSkip, onComplete }: CountdownProps) {
  const parts = useCountdown()
  const doneRef = useRef(false)
  const rootRef = useRef<HTMLDivElement>(null)

  // 到达目标时间自动进入下一场景（只触发一次）
  useEffect(() => {
    if (parts.done && !doneRef.current) {
      doneRef.current = true
      onComplete()
    }
  }, [parts.done, onComplete])

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline()
      tl.fromTo('.count-kicker', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.9, delay: 0.25 })
        .fromTo(
          '.count-block',
          { autoAlpha: 0, y: 26 },
          { autoAlpha: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.12 },
          '-=0.4',
        )
        .fromTo('.count-note', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8 }, '+=0.2')
        .fromTo('.count-actions', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8 }, '-=0.4')
    }, rootRef)
    return () => ctx.revert()
  }, [])

  const units = [
    { key: 'd', label: '天', value: parts.days },
    { key: 'h', label: '时', value: parts.hours },
    { key: 'm', label: '分', value: parts.minutes },
    { key: 's', label: '秒', value: parts.seconds },
  ]

  return (
    <div ref={rootRef} className="stage-copy">
      <p className="stage-kicker count-kicker">Countdown To 2027</p>
      <div className="count-grid">
        {units.map((u) => (
          <div key={u.key} className="count-block">
            <div className="count-num">
              <span key={u.value}>{pad(u.value)}</span>
            </div>
            <div className="count-label">{u.label}</div>
          </div>
        ))}
      </div>
      <p className="count-note">距离 2027 年 1 月 1 日 00:00 · 依据设备本地时间</p>
      <div className="stage-actions count-actions">
        <button type="button" className="btn-ghost" onClick={onSkip}>
          跳过倒计时
        </button>
      </div>
    </div>
  )
}
