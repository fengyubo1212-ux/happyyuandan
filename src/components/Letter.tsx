import { useLayoutEffect, useRef, useState } from 'react'
import { gsap } from '../effects/motion'
import { LETTER } from '../config/greeting'
import type { Personalization } from '../config/urlParams'

interface LetterProps {
  personal: Personalization
  onContinue: () => void
}

const FIRST_BATCH = 2

/** 场景 4：祝福信件（暖白信纸，逐段显现，手机端优先） */
export default function Letter({ personal, onContinue }: LetterProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const paperRef = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo('.letter-paper', { autoAlpha: 0, y: 34 }, { autoAlpha: 1, y: 0, duration: 1.0, ease: 'expo.out' })
      gsap.fromTo(
        '.letter-batch-a',
        { autoAlpha: 0, y: 14 },
        { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.55, delay: 0.45, ease: 'power2.out' },
      )
    }, rootRef)
    return () => ctx.revert()
  }, [])

  // 「继续阅读」后揭示剩余段落并平滑滚动
  useLayoutEffect(() => {
    if (!expanded) return
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.letter-batch-b',
        { autoAlpha: 0, y: 14 },
        { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.5, ease: 'power2.out' },
      )
      gsap.fromTo('.letter-cta', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.7, delay: 1.6 })
    }, rootRef)
    const t = window.setTimeout(() => {
      paperRef.current?.scrollTo({ top: paperRef.current.scrollHeight, behavior: 'smooth' })
    }, 250)
    return () => {
      window.clearTimeout(t)
      ctx.revert()
    }
  }, [expanded])

  return (
    <div ref={rootRef} className="stage-copy letter-scene">
      <div ref={paperRef} className="letter-paper">
        <p className="letter-greeting letter-batch-a">{LETTER.greeting(personal.to)}</p>
        {LETTER.paragraphs.slice(0, FIRST_BATCH).map((p, i) => (
          <p key={i} className="letter-p letter-batch-a">
            {p}
          </p>
        ))}
        {expanded && (
          <>
            {LETTER.paragraphs.slice(FIRST_BATCH).map((p, i) => (
              <p key={i + FIRST_BATCH} className="letter-p letter-batch-b">
                {p}
              </p>
            ))}
            <p className="letter-cheer letter-batch-b">{LETTER.cheer}</p>
            <p className="letter-sign letter-batch-b">{LETTER.sign(personal.from)}</p>
          </>
        )}
        <div className="letter-actions">
          {!expanded ? (
            <button type="button" className="btn-paper" onClick={() => setExpanded(true)}>
              继续阅读
            </button>
          ) : (
            <button type="button" className="btn-paper letter-cta" onClick={onContinue}>
              继续 · 去看烟花
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
