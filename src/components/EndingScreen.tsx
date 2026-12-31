import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gsap } from '../effects/motion'
import { copyText, shareLink, type Personalization } from '../config/urlParams'

interface EndingScreenProps {
  personal: Personalization
  onReplay: () => void
}

/** 场景 7：结束页（新年寄语 + 重播 + 分享） */
export default function EndingScreen({ personal, onReplay }: EndingScreenProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [shareState, setShareState] = useState<'idle' | 'ok' | 'fail'>('idle')
  const timerRef = useRef(0)

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline()
      tl.fromTo(
        '.ending-title',
        { autoAlpha: 0, y: 22 },
        { autoAlpha: 1, y: 0, duration: 1.1, ease: 'expo.out', delay: 0.3 },
      )
        .fromTo('.ending-sub', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.9 }, '-=0.4')
        .fromTo('.ending-actions', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.8 }, '-=0.3')
    }, rootRef)
    return () => ctx.revert()
  }, [])

  useEffect(() => {
    return () => window.clearTimeout(timerRef.current)
  }, [])

  const handleShare = async (): Promise<void> => {
    const ok = await copyText(shareLink(personal))
    setShareState(ok ? 'ok' : 'fail')
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setShareState('idle'), 2800)
  }

  return (
    <div ref={rootRef} className="stage-copy">
      <p className="ending-title">新的一年，愿你依然闪闪发光。</p>
      <p className="ending-sub">2027 · A NEW BEGINNING</p>
      <div className="stage-actions ending-actions">
        <button type="button" className="btn-ghost" onClick={onReplay}>
          再看一次
        </button>
        <button type="button" className="btn-ghost btn-gold" onClick={handleShare}>
          分享这份祝福
        </button>
      </div>
      {shareState === 'ok' && <p className="ending-toast">✦ 专属链接已复制，快去分享吧</p>}
      {shareState === 'fail' && (
        <p className="ending-toast">复制失败，请手动复制链接：{shareLink(personal)}</p>
      )}
    </div>
  )
}
