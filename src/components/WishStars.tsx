import { useLayoutEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { gsap } from '../effects/motion'
import { WISHES } from '../config/greeting'

interface Star {
  id: number
  x: number
  y: number
  size: number
  delay: number
  dur: number
}

interface WishStarsProps {
  onFinish: () => void
}

/** 按分区随机生成星星位置，避免重叠 */
function makeStars(count: number): Star[] {
  return Array.from({ length: count }, (_, i) => {
    const zone = 1 / count
    return {
      id: i,
      x: 5 + (zone * i + Math.random() * zone) * 90,
      y: 8 + Math.random() * 62,
      size: 15 + Math.random() * 13,
      delay: Math.random() * 2.4,
      dur: 3 + Math.random() * 1.8,
    }
  })
}

/** 周围粒子向星星中心汇聚 */
function convergeSparks(x: number, y: number): void {
  for (let i = 0; i < 8; i++) {
    const s = document.createElement('span')
    s.className = 'wish-spark'
    const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.5
    const dist = 36 + Math.random() * 42
    const sx = x + Math.cos(angle) * dist
    const sy = y + Math.sin(angle) * dist
    s.style.left = `${sx}px`
    s.style.top = `${sy}px`
    document.body.appendChild(s)
    gsap.fromTo(
      s,
      { scale: 1, autoAlpha: 1 },
      {
        x: x - sx,
        y: y - sy,
        scale: 0.1,
        autoAlpha: 0,
        duration: 0.75,
        ease: 'power2.in',
        onComplete: () => s.remove(),
      },
    )
  }
}

/** 场景 6：互动许愿 */
export default function WishStars({ onFinish }: WishStarsProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [stars] = useState<Star[]>(() => {
    const count = Math.min(12, Math.max(8, Math.round(window.innerWidth / 90)))
    return makeStars(count)
  })
  const [wish, setWish] = useState<{ text: string; key: number } | null>(null)
  const wishSeq = useRef(0)
  const lastWish = useRef(-1)
  const litRef = useRef<Set<number>>(new Set())

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo('.wish-kicker', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.9, delay: 0.2 })
      gsap.fromTo(
        '.wish-star',
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.9, stagger: 0.06, delay: 0.35 },
      )
      gsap.fromTo('.wish-actions', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.8, delay: 1.1 })
    }, rootRef)
    return () => ctx.revert()
  }, [])

  const handleStar = (star: Star, e: MouseEvent<HTMLButtonElement>): void => {
    // 同一颗星短锁，避免连续点击重叠动画；其他星星可继续点击
    if (litRef.current.has(star.id)) return
    litRef.current.add(star.id)
    window.setTimeout(() => litRef.current.delete(star.id), 900)

    const el = e.currentTarget
    const rect = el.getBoundingClientRect()
    convergeSparks(rect.left + rect.width / 2, rect.top + rect.height / 2)

    let idx = Math.floor(Math.random() * WISHES.length)
    if (idx === lastWish.current) idx = (idx + 1) % WISHES.length
    lastWish.current = idx
    wishSeq.current += 1
    setWish({ text: WISHES[idx], key: wishSeq.current })
  }

  return (
    <div ref={rootRef} className="wish-scene">
      <p className="stage-kicker wish-kicker wish-center">Make A Wish · 点击星星许愿</p>
      {stars.map((s) => (
        <button
          key={s.id}
          type="button"
          className="wish-star"
          style={{
            left: `${s.x}%`,
            top: `${s.y}%`,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.dur}s`,
          }}
          aria-label="许愿星星"
          onClick={(e) => handleStar(s, e)}
        />
      ))}
      {wish && (
        <p
          key={wish.key}
          className="wish-text"
          onAnimationEnd={() =>
            setWish((w) => (w && w.key === wish.key ? null : w))
          }
        >
          {wish.text}
        </p>
      )}
      <div className="stage-actions wish-actions wish-bottom">
        <button type="button" className="btn-ghost btn-primary" onClick={onFinish}>
          收下这份祝福
        </button>
      </div>
    </div>
  )
}
