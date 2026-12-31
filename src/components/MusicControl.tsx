interface MusicControlProps {
  playing: boolean
  volume: number
  available: boolean | null
  onToggle: () => void
  onVolume: (v: number) => void
}

/** 常驻音乐开关 + 音量滑杆（音频不可用时优雅降级） */
export default function MusicControl({
  playing,
  volume,
  available,
  onToggle,
  onVolume,
}: MusicControlProps) {
  const unavailable = available === false
  return (
    <div className="music-control">
      <button
        type="button"
        className={`music-btn${playing ? '' : ' music-btn--off'}${unavailable ? ' music-btn--unavailable' : ''}`}
        onClick={onToggle}
        title={
          unavailable
            ? '背景音乐不可用（缺少 audio/background.mp3）'
            : playing
              ? '暂停音乐'
              : '播放音乐'
        }
        aria-label="音乐开关"
      >
        {playing ? '♪' : '♩'}
      </button>
      <input
        className="music-vol"
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={volume}
        aria-label="音量"
        disabled={unavailable}
        onChange={(e) => onVolume(Number(e.target.value))}
      />
    </div>
  )
}
