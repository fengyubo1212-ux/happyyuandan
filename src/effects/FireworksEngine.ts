import type { PerformanceTier } from '../hooks/usePerformanceTier'

export type BurstShape = 'sphere' | 'ring' | 'willow' | 'palm' | 'double'

const TAU = Math.PI * 2

/** 档位预算：粒子池、单朵爆裂数、并发火箭数、发射间隔、DPR 上限 */
const TIER_BUDGET: Record<
  PerformanceTier,
  {
    maxParticles: number
    burstCount: number
    maxRockets: number
    launchInterval: readonly [number, number]
    maxDpr: number
    trails: boolean
    glow: boolean
    simple: boolean
  }
> = {
  high: { maxParticles: 1600, burstCount: 800, maxRockets: 4, launchInterval: [480, 950], maxDpr: 2, trails: true, glow: true, simple: false },
  mid: { maxParticles: 1000, burstCount: 460, maxRockets: 3, launchInterval: [620, 1100], maxDpr: 1.5, trails: true, glow: true, simple: false },
  low: { maxParticles: 520, burstCount: 240, maxRockets: 2, launchInterval: [900, 1400], maxDpr: 1, trails: false, glow: false, simple: true },
}

/** 烟花配色：香槟金 / 暖白 / 星云紫 / 少量星云蓝 */
const PALETTE_RGB: readonly [number, number, number][] = [
  [244, 213, 141],
  [247, 243, 234],
  [169, 155, 222],
  [143, 167, 216],
]

const ALPHA_LEVELS = 24

const SHAPES_FULL: BurstShape[] = ['sphere', 'sphere', 'ring', 'ring', 'willow', 'willow', 'palm', 'double']
const SHAPES_SIMPLE: BurstShape[] = ['sphere', 'sphere', 'ring', 'willow']

interface Particle {
  on: boolean
  kind: 0 | 1 // 0 火箭，1 火花
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: number
  drag: number
  gravity: number
  shape: BurstShape
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t)
}

/**
 * Canvas 2D 独立烟花引擎。
 * 特性：火箭升空与拖尾、多种爆裂形态（圆形/环形/柳枝/牡丹/双环）、
 * 重力、空气阻尼、透明度衰减、粒子对象池（渲染循环零临时对象）、
 * 按性能档位缩放、空闲自动停帧、后台随场景停止。
 */
export class FireworksEngine {
  private ctx: CanvasRenderingContext2D
  private pool: Particle[] = []
  private freeStack: number[] = []
  private freeLen = 0
  private styles: string[][] = []
  private budget = TIER_BUDGET.high
  private reduced = false
  private cadence = 1

  private width = 0
  private height = 0

  private raf = 0
  private running = false
  private last = 0
  private lastLaunch = 0
  private showUntil = 0
  private showDuration = 12000
  private taper = false

  private ro: ResizeObserver | null = null
  private canvas: HTMLCanvasElement

  constructor(
    canvas: HTMLCanvasElement,
    tier: PerformanceTier,
    reducedMotion = false,
  ) {
    this.canvas = canvas
    this.budget = TIER_BUDGET[tier]
    this.reduced = reducedMotion
    this.cadence = reducedMotion ? 1.8 : 1
    this.ctx = canvas.getContext('2d')!

    // 预建粒子池与空闲栈
    for (let i = 0; i < this.budget.maxParticles; i++) {
      this.pool.push({
        on: false, kind: 1, x: 0, y: 0, vx: 0, vy: 0,
        life: 0, maxLife: 1, size: 1, color: 0, drag: 1, gravity: 0, shape: 'sphere',
      })
    }
    this.freeStack = new Array(this.budget.maxParticles)
    for (let i = 0; i < this.budget.maxParticles; i++) this.freeStack[i] = i
    this.freeLen = this.budget.maxParticles

    // 预计算颜色字符串，避免每帧拼接 rgba
    for (const [r, g, b] of PALETTE_RGB) {
      const arr: string[] = []
      for (let l = 0; l <= ALPHA_LEVELS; l++) {
        arr.push(`rgba(${r},${g},${b},${(l / ALPHA_LEVELS).toFixed(3)})`)
      }
      this.styles.push(arr)
    }

    this.resize()
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas)
  }

  /* ---------- 对外接口 ---------- */

  /** 连续燃放一场烟花秀；taper 开启时发射节奏随时间逐渐放缓（收尾渐弱） */
  launchShow(durationSec = 12, opts: { taper?: boolean } = {}): void {
    this.showUntil = performance.now() + durationSec * 1000
    this.showDuration = durationSec * 1000
    this.taper = opts.taper ?? false
    this.lastLaunch = 0
    this.ensureRunning()
  }

  /** 在指定位置即兴绽放一朵（点击互动用） */
  burstAt(x: number, y: number, shape: BurstShape = 'sphere'): void {
    const primary = Math.floor(Math.random() * PALETTE_RGB.length)
    const secondary =
      Math.random() < 0.4 ? Math.floor(Math.random() * PALETTE_RGB.length) : primary
    this.explode(shape, x, y, this.speedScale(), primary, secondary)
    this.ensureRunning()
  }

  /** 停止动画循环（离开场景） */
  stop(): void {
    this.running = false
    cancelAnimationFrame(this.raf)
    this.showUntil = 0
    this.lastLaunch = 0
  }

  /** 清空全部粒子与画面 */
  clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      if (this.pool[i].on) this.kill(i)
    }
    this.ctx.clearRect(0, 0, this.width, this.height)
  }

  dispose(): void {
    this.stop()
    this.clear()
    this.ro?.disconnect()
    this.ro = null
    this.ctx.setTransform(1, 0, 0, 1, 0, 0)
  }

  /* ---------- 主循环 ---------- */

  private ensureRunning(): void {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  private tick = (nowMs: number): void => {
    const dt = Math.min((nowMs - this.last) / 1000, 0.05)
    this.last = nowMs

    // 连续燃放调度
    if (nowMs < this.showUntil) {
      const [lo, hi] = this.budget.launchInterval
      let gap = (lo + Math.random() * (hi - lo)) * this.cadence
      if (this.taper) {
        const remaining = Math.max(0, this.showUntil - nowMs)
        const frac = 1 - remaining / this.showDuration
        gap *= 1 + frac * 1.8
      }
      if (nowMs - this.lastLaunch >= gap) {
        this.lastLaunch = nowMs
        let rockets = 0
        for (const p of this.pool) if (p.on && p.kind === 0) rockets++
        if (rockets < this.budget.maxRockets) this.launchRocket()
      }
    }

    this.ctx.clearRect(0, 0, this.width, this.height)
    this.ctx.globalCompositeOperation = 'lighter'

    let alive = 0
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i]
      if (!p.on) continue
      p.life += dt
      if (p.life >= p.maxLife) {
        this.kill(i)
        continue
      }

      const damp = Math.exp(-p.drag * dt)
      p.vx *= damp
      p.vy += p.gravity * dt
      p.vy *= damp
      p.x += p.vx * dt
      p.y += p.vy * dt

      if (p.kind === 0) {
        // 火箭：拖尾 + 到达顶点（或寿命将尽）时爆裂
        if (this.budget.trails && Math.random() < 0.5) this.emitTrail(p)
        if (p.vy > -this.height * 0.04 || p.life > p.maxLife * 0.85) {
          this.explodeRocket(p)
          this.kill(i)
          continue
        }
      }

      alive++
      this.drawSpark(p)
    }

    // 空闲自动停帧（演出结束且无存活粒子）
    if (alive === 0 && nowMs >= this.showUntil) {
      this.running = false
      return
    }
    this.raf = requestAnimationFrame(this.tick)
  }

  /* ---------- 发射与爆裂 ---------- */

  private launchRocket(): void {
    const p = this.alloc()
    if (!p) return
    p.kind = 0
    p.x = this.width * (0.1 + Math.random() * 0.8)
    p.y = this.height * 1.02
    p.vx = (Math.random() - 0.5) * 40
    p.vy = -this.height * (0.68 + Math.random() * 0.4)
    p.life = 0
    p.maxLife = 2.6
    p.size = 2
    p.color = 0
    p.drag = 0.12
    p.gravity = this.height * 0.55
    p.shape = this.randomShape()
  }

  private explodeRocket(r: Particle): void {
    const secondary =
      Math.random() < 0.4
        ? Math.floor(Math.random() * PALETTE_RGB.length)
        : r.color
    this.explode(r.shape, r.x, r.y, this.speedScale(), r.color, secondary)
  }

  private explode(
    shape: BurstShape,
    cx: number,
    cy: number,
    vScale: number,
    primary: number,
    secondary: number,
  ): void {
    switch (shape) {
      case 'sphere':
        this.sphereBurst(cx, cy, this.budget.burstCount, vScale, primary, secondary)
        break
      case 'ring':
        this.ringBurst(cx, cy, Math.floor(this.budget.burstCount * 0.9), vScale, primary, secondary)
        break
      case 'willow':
        this.willowBurst(cx, cy, Math.floor(this.budget.burstCount * 0.75), vScale, secondary)
        break
      case 'palm':
        this.palmBurst(cx, cy, Math.min(Math.floor(this.budget.burstCount / 3), 56), vScale, primary, secondary)
        break
      case 'double': {
        const half = Math.floor(this.budget.burstCount / 2)
        this.ringBurst(cx, cy, half, vScale, primary, secondary)
        this.sphereBurst(cx, cy, half, vScale * 0.55, secondary, primary)
        break
      }
    }
  }

  private sphereBurst(
    cx: number, cy: number, count: number, vScale: number,
    primary: number, secondary: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const s = this.alloc()
      if (!s) break
      const angle = Math.random() * TAU
      const speed = (110 + Math.random() * 190) * vScale
      this.initSpark(
        s, cx, cy, Math.cos(angle) * speed, Math.sin(angle) * speed,
        1.1 + Math.random() * 0.7, 0.9 + Math.random() * 1.7,
        0.9 + Math.random() * 0.5, 110 + Math.random() * 50,
        Math.random() < 0.3 ? secondary : primary,
      )
    }
  }

  private ringBurst(
    cx: number, cy: number, count: number, vScale: number,
    primary: number, secondary: number,
  ): void {
    const speed = 165 * vScale
    for (let i = 0; i < count; i++) {
      const s = this.alloc()
      if (!s) break
      const angle = (i / count) * TAU + (Math.random() - 0.5) * 0.04
      const sp = speed * (0.94 + Math.random() * 0.12)
      this.initSpark(
        s, cx, cy, Math.cos(angle) * sp, Math.sin(angle) * sp,
        1.3 + Math.random() * 0.5, 1 + Math.random() * 0.8,
        0.7, 95 + Math.random() * 40,
        Math.random() < 0.25 ? secondary : primary,
      )
    }
  }

  private willowBurst(
    cx: number, cy: number, count: number, vScale: number,
    secondary: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const s = this.alloc()
      if (!s) break
      const angle = Math.random() * TAU
      const speed = (70 + Math.random() * 80) * vScale
      this.initSpark(
        s, cx, cy, Math.cos(angle) * speed, Math.sin(angle) * speed,
        2.0 + Math.random() * 0.9, 1 + Math.random() * 1.2,
        0.5 + Math.random() * 0.3, 150 + Math.random() * 50,
        Math.random() < 0.7 ? 0 : secondary,
      )
    }
  }

  private palmBurst(
    cx: number, cy: number, count: number, vScale: number,
    primary: number, secondary: number,
  ): void {
    const base = Math.random() * TAU
    for (let i = 0; i < count; i++) {
      const s = this.alloc()
      if (!s) break
      const angle = base + (i / count) * TAU + (Math.random() - 0.5) * 0.09
      const speed = (150 + Math.random() * 110) * vScale
      this.initSpark(
        s, cx, cy, Math.cos(angle) * speed, Math.sin(angle) * speed,
        1.5 + Math.random() * 0.7, 1.8 + Math.random() * 1.4,
        0.35, 160 + Math.random() * 30,
        i % 3 === 0 ? secondary : primary,
      )
    }
  }

  private initSpark(
    s: Particle, x: number, y: number, vx: number, vy: number,
    maxLife: number, size: number, drag: number, gravity: number, color: number,
  ): void {
    s.kind = 1
    s.x = x
    s.y = y
    s.vx = vx
    s.vy = vy
    s.life = 0
    s.maxLife = maxLife
    s.size = size
    s.drag = drag
    s.gravity = gravity
    s.color = color
    s.shape = 'sphere'
  }

  private emitTrail(r: Particle): void {
    const s = this.alloc()
    if (!s) return
    s.kind = 1
    s.x = r.x + (Math.random() - 0.5) * 3
    s.y = r.y + (Math.random() - 0.5) * 3
    s.vx = r.vx * 0.15 + (Math.random() - 0.5) * 20
    s.vy = r.vy * 0.1 + (Math.random() - 0.5) * 16
    s.life = 0
    s.maxLife = 0.25 + Math.random() * 0.22
    s.size = 0.9 + Math.random() * 0.7
    s.color = Math.random() < 0.8 ? 0 : 1
    s.drag = 3.2
    s.gravity = 40
    s.shape = 'sphere'
  }

  /* ---------- 绘制 ---------- */

  private drawSpark(p: Particle): void {
    const t = Math.max(0, 1 - p.life / p.maxLife)
    const a = smoothstep(t)
    const level = Math.round(a * ALPHA_LEVELS)
    const size = p.size * (0.35 + 0.65 * t)
    this.ctx.fillStyle = this.styles[p.color][level]
    this.ctx.beginPath()
    this.ctx.arc(p.x, p.y, size, 0, TAU)
    this.ctx.fill()
    // 柔光晕（高档位开启）
    if (this.budget.glow && size > 0.6) {
      this.ctx.fillStyle = this.styles[p.color][Math.round(a * ALPHA_LEVELS * 0.3)]
      this.ctx.beginPath()
      this.ctx.arc(p.x, p.y, size * 2.6, 0, TAU)
      this.ctx.fill()
    }
  }

  /* ---------- 池管理 ---------- */

  private alloc(): Particle | null {
    if (this.freeLen === 0) return null
    const p = this.pool[this.freeStack[--this.freeLen]]
    p.on = true
    return p
  }

  private kill(i: number): void {
    const p = this.pool[i]
    if (!p.on) return
    p.on = false
    this.freeStack[this.freeLen++] = i
  }

  private randomShape(): BurstShape {
    const shapes = this.budget.simple ? SHAPES_SIMPLE : SHAPES_FULL
    return shapes[Math.floor(Math.random() * shapes.length)]
  }

  private speedScale(): number {
    const scale = Math.min(this.width, this.height) / 900
    return (this.reduced ? 0.7 : 1) * scale
  }

  /* ---------- 尺寸 ---------- */

  private resize(): void {
    const parent = this.canvas.parentElement
    const width = parent?.clientWidth || window.innerWidth
    const height = parent?.clientHeight || window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, this.budget.maxDpr)
    this.canvas.width = Math.max(1, Math.round(width * dpr))
    this.canvas.height = Math.max(1, Math.round(height * dpr))
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.width = width
    this.height = height
  }
}
