import { useEffect, useLayoutEffect, useRef } from 'react'
import { gsap } from '../effects/motion'

interface EnvelopeProps {
  onOpenDone: () => void
  onBurst: (x: number, y: number) => void
}

/** 蜡封碎裂时向外飞散的金色火花 */
function spawnSparks(x: number, y: number): void {
  const root = document.body
  for (let i = 0; i < 14; i++) {
    const s = document.createElement('span')
    s.className = 'env-spark'
    s.style.left = `${x}px`
    s.style.top = `${y}px`
    root.appendChild(s)
    const angle = (i / 14) * Math.PI * 2 + Math.random() * 0.6
    const dist = 46 + Math.random() * 110
    gsap.to(s, {
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist - 10,
      scale: 0.15,
      autoAlpha: 0,
      duration: 0.9 + Math.random() * 0.6,
      ease: 'expo.out',
      onComplete: () => s.remove(),
    })
  }
}

/**
 * 场景 3：金色立体信封。
 * 入场浮现 → 悬浮 → 点击蜡封碎裂 → 金色粒子扩散 → 翻盖打开 → 信纸升起 → 转场信件。
 */
export default function Envelope({ onOpenDone, onBurst }: EnvelopeProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const busyRef = useRef(false)
  const openTlRef = useRef<gsap.core.Timeline | null>(null)

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline()
      tl.fromTo(
        '.env-float',
        { autoAlpha: 0, y: 70, scale: 0.78 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 1.6, ease: 'expo.out', delay: 0.25 },
      )
        .to('.env-float', { y: -10, duration: 2.4, ease: 'sine.inOut', yoyo: true, repeat: -1 }, '>')
        .fromTo('.env-kicker', { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.9 }, '-=1.5')
        .fromTo('.env-hint', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8 }, '-=0.4')
    }, rootRef)
    return () => ctx.revert()
  }, [])

  useEffect(() => {
    return () => {
      openTlRef.current?.kill()
    }
  }, [])

  const handleOpen = (): void => {
    if (busyRef.current) return
    busyRef.current = true

    const seal = rootRef.current?.querySelector('.env-seal') as HTMLElement | null
    const rect = seal?.getBoundingClientRect()
    const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2
    const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2
    onBurst(cx, cy)
    spawnSparks(cx, cy)

    const tl = gsap.timeline()
    openTlRef.current = tl
    tl.to('.env-seal', { scale: 1.3, autoAlpha: 0, duration: 0.5, ease: 'power2.in' }, 0)
      .to('.env-flap', { rotateX: -170, duration: 0.95, ease: 'power2.inOut' }, 0.5)
      .set('.env-flap', { zIndex: 0 }, 0.95)
      .to('.env-letter', { yPercent: -64, scale: 1.04, duration: 1.2, ease: 'expo.out' }, 0.95)
      .to('.env-kicker, .env-hint', { autoAlpha: 0, duration: 0.5 }, 1.2)
      .call(() => onOpenDone(), undefined, 1.9)
  }

  return (
    <div ref={rootRef} className="stage-copy">
      <p className="stage-kicker env-kicker">A Letter From The Stars</p>
      <div className="env-scene">
        <div className="env-float" onClick={handleOpen}>
          <div
            className="env"
            role="button"
            tabIndex={0}
            aria-label="拆开信封"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') handleOpen()
            }}
          >
            <div className="env-back" />
            <div className="env-trim" />
            <div className="env-letter">
              <div className="env-letter-line" style={{ width: '70%' }} />
              <div className="env-letter-line" style={{ width: '92%' }} />
              <div className="env-letter-line" style={{ width: '58%' }} />
              <div className="env-letter-dot" />
            </div>
            <div className="env-pocket" />
            <div className="env-pocket-bottom" />
            <div className="env-flap" />
            <div className="env-seal">✦</div>
            <div className="env-shine" />
          </div>
        </div>
      </div>
      <p className="stage-hint env-hint">点击蜡封，拆开你的新年礼物</p>
    </div>
  )
}
