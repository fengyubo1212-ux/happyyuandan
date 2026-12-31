import { useCallback, useEffect, useRef, useState } from 'react'

export interface AudioControl {
  playing: boolean
  volume: number
  /** null = 尚未尝试；true = 可用；false = 加载失败（优雅降级） */
  available: boolean | null
  play: () => void
  toggle: () => void
  setVolume: (v: number) => void
}

const AUDIO_SRC = `${import.meta.env.BASE_URL}audio/background.mp3`

/**
 * 背景音乐：单一 Audio 实例常驻 App 层，场景切换保持连续；
 * 首次用户主动点击后播放；加载失败静默降级，不影响任何功能。
 */
export function useAudio(): AudioControl {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const volumeRef = useRef(0.6)
  const [playing, setPlaying] = useState(false)
  const [volume, setVolumeState] = useState(0.6)
  const [available, setAvailable] = useState<boolean | null>(null)

  const ensureAudio = useCallback((): HTMLAudioElement | null => {
    if (audioRef.current) return audioRef.current
    try {
      const audio = new Audio(AUDIO_SRC)
      audio.loop = true
      audio.preload = 'auto'
      audio.volume = volumeRef.current
      audio.addEventListener('error', () => setAvailable(false), { once: true })
      audioRef.current = audio
      return audio
    } catch {
      setAvailable(false)
      return null
    }
  }, [])

  const play = useCallback(() => {
    const audio = ensureAudio()
    if (!audio) return
    audio
      .play()
      .then(() => {
        setPlaying(true)
        setAvailable(true)
      })
      .catch(() => setAvailable(false))
  }, [ensureAudio])

  const toggle = useCallback(() => {
    const audio = audioRef.current ?? ensureAudio()
    if (!audio) {
      setAvailable(false)
      return
    }
    if (audio.paused) {
      audio
        .play()
        .then(() => {
          setPlaying(true)
          setAvailable(true)
        })
        .catch(() => setAvailable(false))
    } else {
      audio.pause()
      setPlaying(false)
    }
  }, [ensureAudio])

  const setVolume = useCallback((v: number) => {
    const clamped = Math.min(1, Math.max(0, v))
    volumeRef.current = clamped
    setVolumeState(clamped)
    if (audioRef.current) audioRef.current.volume = clamped
  }, [])

  useEffect(() => {
    return () => {
      audioRef.current?.pause()
    }
  }, [])

  return { playing, volume, available, play, toggle, setVolume }
}
