import { useCallback, useEffect, useMemo, useRef } from 'react'
import { gsap } from './effects/motion'
import { FireworksEngine } from './effects/FireworksEngine'
import { MouseParticles } from './effects/MouseParticles'
import { StarField } from './effects/StarField'
import { useAudio } from './hooks/useAudio'
import { targetTime } from './hooks/useCountdown'
import { usePerformanceTier } from './hooks/usePerformanceTier'
import { useScene, type Scene } from './hooks/useScene'
import { parsePersonalization } from './config/urlParams'
import IntroScreen from './components/IntroScreen'
import Countdown from './components/Countdown'
import Envelope from './components/Envelope'
import Letter from './components/Letter'
import FireworksScene from './components/Fireworks'
import WishStars from './components/WishStars'
import EndingScreen from './components/EndingScreen'
import MusicControl from './components/MusicControl'
import SceneTransition from './components/SceneTransition'

/** 每个场景的星空镜头景别（fov） */
const CAMERA_FOV: Record<Scene, number> = {
  INTRO: 60,
  COUNTDOWN: 62,
  ENVELOPE: 54,
  LETTER: 58,
  FIREWORKS: 66,
  WISH: 60,
  ENDING: 57,
}

/** 流程顺序（INTRO 的下一个场景按时间分支决定） */
const NEXT: Record<Scene, Scene | null> = {
  INTRO: 'COUNTDOWN',
  COUNTDOWN: 'ENVELOPE',
  ENVELOPE: 'LETTER',
  LETTER: 'FIREWORKS',
  FIREWORKS: 'WISH',
  WISH: 'ENDING',
  ENDING: null,
}

export default function App() {
  const { tier, reducedMotion } = usePerformanceTier()
  const personal = useMemo(() => parsePersonalization(), [])
  const audio = useAudio()
  const { scene, transitioning, replayKey, go, replay, handlePeak, handleDone } =
    useScene('INTRO')
  // 已过目标时间则不显示过期倒计时
  const hasCountdown = useMemo(() => Date.now() < targetTime(), [])

  const bgRef = useRef<HTMLDivElement>(null)
  const dustCanvasRef = useRef<HTMLCanvasElement>(null)
  const fwCanvasRef = useRef<HTMLCanvasElement>(null)
  const fieldRef = useRef<StarField | null>(null)
  const enginesRef = useRef<{
    dust: MouseParticles | null
    fireworks: FireworksEngine | null
  }>({ dust: null, fireworks: null })

  /* 星空常驻 */
  useEffect(() => {
    const el = bgRef.current
    if (!el) return
    const field = new StarField(el, { tier, reducedMotion })
    fieldRef.current = field
    field.start()
    return () => {
      field.dispose()
      fieldRef.current = null
    }
  }, [tier, reducedMotion])

  /* 星尘 + 烟花引擎常驻 */
  useEffect(() => {
    if (!dustCanvasRef.current || !fwCanvasRef.current) return
    const dust = new MouseParticles(dustCanvasRef.current, tier, reducedMotion)
    const fireworks = new FireworksEngine(fwCanvasRef.current, tier, reducedMotion)
    enginesRef.current = { dust, fireworks }
    return () => {
      dust.dispose()
      fireworks.dispose()
      enginesRef.current = { dust: null, fireworks: null }
    }
  }, [tier, reducedMotion])

  /* 星空镜头随场景平滑切换 */
  useEffect(() => {
    const field = fieldRef.current
    if (!field) return
    const fov = CAMERA_FOV[scene]
    if (reducedMotion) {
      field.camera.fov = fov
      field.camera.updateProjectionMatrix()
      return
    }
    const tween = gsap.to(field.camera, {
      fov,
      duration: 1.7,
      ease: 'power2.inOut',
      onUpdate: () => field.camera.updateProjectionMatrix(),
    })
    return () => {
      tween.kill()
    }
  }, [scene, reducedMotion])

  /* 烟花按场景启停 */
  useEffect(() => {
    const fw = enginesRef.current.fireworks
    if (!fw) return
    if (scene === 'FIREWORKS') {
      fw.clear()
      fw.launchShow(22, { taper: true })
    } else {
      fw.stop()
      fw.clear()
    }
  }, [scene])

  const advance = useCallback(() => {
    const next =
      scene === 'INTRO'
        ? hasCountdown
          ? ('COUNTDOWN' as Scene)
          : ('ENVELOPE' as Scene)
        : NEXT[scene]
    if (next) go(next)
  }, [scene, hasCountdown, go])

  const handleIntroOpen = useCallback(() => {
    // 首次用户交互时启动背景音乐（可失败，静默降级）
    audio.play()
    advance()
  }, [audio.play, advance])

  const burstGold = useCallback((x: number, y: number) => {
    enginesRef.current.fireworks?.burstAt(x, y)
  }, [])

  let sceneView: React.ReactNode = null
  switch (scene) {
    case 'INTRO':
      sceneView = <IntroScreen onOpen={handleIntroOpen} />
      break
    case 'COUNTDOWN':
      sceneView = <Countdown onSkip={advance} onComplete={advance} />
      break
    case 'ENVELOPE':
      sceneView = <Envelope onOpenDone={advance} onBurst={burstGold} />
      break
    case 'LETTER':
      sceneView = <Letter personal={personal} onContinue={advance} />
      break
    case 'FIREWORKS':
      sceneView = <FireworksScene onDone={advance} />
      break
    case 'WISH':
      sceneView = <WishStars onFinish={advance} />
      break
    case 'ENDING':
      sceneView = <EndingScreen personal={personal} onReplay={replay} />
      break
  }

  return (
    <div className="stage-root">
      <div ref={bgRef} className="stage-bg" aria-hidden="true" />
      <canvas ref={dustCanvasRef} className="stage-fx stage-fx-dust" aria-hidden="true" />
      <canvas ref={fwCanvasRef} className="stage-fx stage-fx-fireworks" aria-hidden="true" />
      <div className="stage-content">
        <div key={`${scene}-${replayKey}`} className="stage-scene">
          {sceneView}
        </div>
      </div>
      <MusicControl
        playing={audio.playing}
        volume={audio.volume}
        available={audio.available}
        onToggle={audio.toggle}
        onVolume={audio.setVolume}
      />
      <SceneTransition
        active={transitioning}
        onPeak={handlePeak}
        onDone={handleDone}
        duration={reducedMotion ? 0.24 : 0.7}
      />
    </div>
  )
}
