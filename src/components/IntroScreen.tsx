import { useLayoutEffect, useRef } from 'react'
import { gsap } from '../effects/motion'

interface IntroScreenProps {
  onOpen: () => void
}

/** 场景 1：星空序幕 */
export default function IntroScreen({ onOpen }: IntroScreenProps) {
  const rootRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline()
      tl.fromTo(
        '.stage-kicker',
        { autoAlpha: 0, letterSpacing: '0.5em' },
        { autoAlpha: 1, letterSpacing: '0.34em', duration: 1.5, ease: 'power2.out', delay: 0.3 },
      )
        .fromTo(
          '.stage-title-char',
          { autoAlpha: 0, y: 30 },
          { autoAlpha: 1, y: 0, duration: 1.15, ease: 'expo.out', stagger: 0.13 },
          '-=0.95',
        )
        .fromTo('.stage-sub', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.9 }, '-=0.5')
        .fromTo('.stage-actions', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.8 }, '-=0.4')
        .fromTo('.stage-hint', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8 }, '-=0.3')
    }, rootRef)
    return () => ctx.revert()
  }, [])

  return (
    <div ref={rootRef} className="stage-copy">
      <p className="stage-kicker">A New Year Is Waiting For You</p>
      <h1 className="stage-title">
        {'星河来信'.split('').map((ch, i) => (
          <span key={i} className="stage-title-char">
            {ch}
          </span>
        ))}
      </h1>
      <p className="stage-sub">一份跨越星空的 2027 新年祝福</p>
      <div className="stage-actions">
        <button type="button" className="btn-ghost btn-primary" onClick={onOpen}>
          开启礼物
        </button>
      </div>
      <p className="stage-hint">建议戴上耳机 · 这是一封来自星空的信</p>
    </div>
  )
}
