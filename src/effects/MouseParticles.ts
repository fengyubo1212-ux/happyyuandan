import type { PerformanceTier } from '../hooks/usePerformanceTier'

interface Dust {
  on: boolean
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: number
}

/** 星尘配色：香槟金为主，暖白点缀 */
const DUST_COLORS: readonly [number, number, number][] = [
  [244, 213, 141],
  [247, 243, 234],
]

const ALPHA_LEVELS = 20

const TIER_COUNT: Record<PerformanceTier, number> = { high: 70, mid: 36, low: 0 }

/**
 * 鼠标金色星尘：指针移动时撒出漂浮的金色微粒。
 * 对象池复用、空闲自动停帧；low 档与「减弱动效」下自动禁用。
 */
export class MouseParticles {
  private ctx: CanvasRenderingContext2D | null = null
  private pool: Dust[] = []
  private freeStack: number[] = []
  private freeLen = 0
  private styles: string[][] = []
  private width = 0
  private height = 0
  private raf = 0
  private running = false
  private last = 0
  private lastX = 0
  private lastY = 0
  private hasLast = false
  private ro: ResizeObserver | null = null
  private enabled = false
  private canvas: HTMLCanvasElement

  constructor(
    canvas: HTMLCanvasElement,
    tier: PerformanceTier,
    reducedMotion: boolean,
  ) {
    this.canvas = canvas
    const count = reducedMotion ? 0 : TIER_COUNT[tier]
    if (count <= 0) return
    this.ctx = canvas.getContext('2d')
    if (!this.ctx) return
    this.enabled = true

    for (let i = 0; i < count; i++) {
      this.pool.push({
        on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 1, color: 0,
      })
    }
    this.freeStack = new Array(count)
    for (let i = 0; i < count; i++) this.freeStack[i] = i
    this.freeLen = count

    for (const [r, g, b] of DUST_COLORS) {
      const arr: string[] = []
      for (let l = 0; l <= ALPHA_LEVELS; l++) {
        arr.push(`rgba(${r},${g},${b},${(l / ALPHA_LEVELS).toFixed(3)})`)
      }
      this.styles.push(arr)
    }

    this.resize()
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas)
    window.addEventListener('pointermove', this.onPointerMove, { passive: true })
  }

  dispose(): void {
    this.running = false
    cancelAnimationFrame(this.raf)
    window.removeEventListener('pointermove', this.onPointerMove)
    this.ro?.disconnect()
    this.ro = null
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.width, this.height)
      this.ctx.setTransform(1, 0, 0, 1, 0, 0)
    }
  }

  /* ---------- 输入 ---------- */

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.enabled) return
    const x = e.clientX
    const y = e.clientY
    if (this.hasLast) {
      // 沿移动路径插值撒尘，保证快速甩动也有连续轨迹
      const dx = x - this.lastX
      const dy = y - this.lastY
      const dist = Math.hypot(dx, dy)
      const steps = Math.min(Math.floor(dist / 7), 10)
      for (let i = 1; i <= steps; i++) {
        const t = i / steps
        this.emit(this.lastX + dx * t, this.lastY + dy * t)
      }
    } else {
      this.emit(x, y)
    }
    this.lastX = x
    this.lastY = y
    this.hasLast = true
  }

  private emit(x: number, y: number): void {
    const p = this.alloc()
    if (!p) return
    p.on = true
    p.x = x + (Math.random() - 0.5) * 6
    p.y = y + (Math.random() - 0.5) * 6
    p.vx = (Math.random() - 0.5) * 30
    p.vy = (Math.random() - 0.5) * 18 - 10
    p.life = 0
    p.maxLife = 0.7 + Math.random() * 0.6
    p.size = 0.9 + Math.random() * 1.7
    p.color = Math.random() < 0.82 ? 0 : 1
    this.ensureRunning()
  }

  /* ---------- 主循环 ---------- */

  private ensureRunning(): void {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  private tick = (nowMs: number): void => {
    if (!this.running || !this.ctx) return
    const dt = Math.min((nowMs - this.last) / 1000, 0.05)
    this.last = nowMs
    const ctx = this.ctx
    ctx.clearRect(0, 0, this.width, this.height)
    ctx.globalCompositeOperation = 'lighter'

    let alive = 0
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i]
      if (!p.on) continue
      p.life += dt
      if (p.life >= p.maxLife) {
        this.kill(i)
        continue
      }
      const damp = Math.exp(-1.8 * dt)
      p.vx *= damp
      p.vy = p.vy * damp - 6 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      alive++

      const t = 1 - p.life / p.maxLife
      const a = t * t * (3 - 2 * t)
      const level = Math.round(a * ALPHA_LEVELS)
      const size = p.size * (0.5 + 0.5 * t)
      ctx.fillStyle = this.styles[p.color][level]
      ctx.beginPath()
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2)
      ctx.fill()
      // 柔和光晕
      ctx.fillStyle = this.styles[p.color][Math.round(a * ALPHA_LEVELS * 0.35)]
      ctx.beginPath()
      ctx.arc(p.x, p.y, size * 2.2, 0, Math.PI * 2)
      ctx.fill()
    }

    if (alive === 0) {
      this.running = false
      return
    }
    this.raf = requestAnimationFrame(this.tick)
  }

  /* ---------- 池与尺寸 ---------- */

  private alloc(): Dust | null {
    if (this.freeLen === 0) return null
    return this.pool[this.freeStack[--this.freeLen]]
  }

  private kill(i: number): void {
    const p = this.pool[i]
    if (!p.on) return
    p.on = false
    this.freeStack[this.freeLen++] = i
  }

  private resize(): void {
    if (!this.ctx) return
    const parent = this.canvas.parentElement
    const width = parent?.clientWidth || window.innerWidth
    const height = parent?.clientHeight || window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = Math.max(1, Math.round(width * dpr))
    this.canvas.height = Math.max(1, Math.round(height * dpr))
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.width = width
    this.height = height
  }
}
