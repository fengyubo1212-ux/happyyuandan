import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  LinearFilter,
  MathUtils,
  NormalBlending,
  PerspectiveCamera,
  Points,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  WebGLRenderer,
} from 'three'
import { PALETTE } from '../config/greeting'
import type { PerformanceTier } from '../hooks/usePerformanceTier'

/* ---------------- 档位与图层配置 ---------------- */

const TIER_CONFIG: Record<
  PerformanceTier,
  { counts: readonly [number, number, number]; maxDpr: number }
> = {
  high: { counts: [2600, 2000, 900], maxDpr: 2 },
  mid: { counts: [1300, 1000, 450], maxDpr: 1.5 },
  low: { counts: [520, 400, 200], maxDpr: 1 },
}

/** 远 / 中 / 近三层：壳半径、基础点径（世界单位）、透明度、漂移速度、视差强度 */
const LAYERS = [
  { radius: 132, size: 0.13, opacity: 0.55, speed: 0.0038, parallax: 0.5 },
  { radius: 100, size: 0.22, opacity: 0.8, speed: 0.009, parallax: 0.9 },
  { radius: 70, size: 0.38, opacity: 0.95, speed: 0.017, parallax: 1.5 },
] as const

/** 星点配色：暖白为主，少量香槟金与星云紫点缀 */
const STAR_COLORS = [
  PALETTE.warmWhite,
  PALETTE.warmWhite,
  PALETTE.warmWhite,
  PALETTE.warmWhite,
  PALETTE.champagne,
  PALETTE.nebula,
] as const

const NEBULA_SPRITES = [
  { color: PALETTE.midnight, alpha: 0.5, scale: 240, x: -60, y: 50, z: -150, blend: NormalBlending, speed: 0.02, phase: 0 },
  { color: PALETTE.nebula, alpha: 0.16, scale: 190, x: 90, y: -40, z: -140, blend: AdditiveBlending, speed: 0.016, phase: 2 },
  { color: PALETTE.nebula, alpha: 0.12, scale: 150, x: -100, y: -70, z: -120, blend: AdditiveBlending, speed: 0.022, phase: 4 },
  { color: PALETTE.champagne, alpha: 0.06, scale: 170, x: 40, y: 80, z: -130, blend: AdditiveBlending, speed: 0.014, phase: 1 },
  { color: PALETTE.midnight, alpha: 0.35, scale: 300, x: 0, y: 0, z: -160, blend: NormalBlending, speed: 0.012, phase: 5 },
] as const

/* ---------------- 星点着色器 ---------------- */

const STAR_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uScale;
  uniform float uTwinkle;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float twinkle = 0.7 + 0.3 * sin(uTime * aSpeed + aPhase);
    vAlpha = mix(1.0, twinkle, uTwinkle);
    vColor = aColor;
    gl_PointSize = aSize * uScale / max(1.0, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`

const STAR_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    float a = smoothstep(0.5, 0.06, d);
    gl_FragColor = vec4(vColor, a * a * uOpacity * vAlpha);
  }
`

/* ---------------- 工具函数 ---------------- */

/** 在球壳上均匀撒点（拒绝采样法），带半径抖动 */
function fillSphereShell(
  target: Float32Array,
  radius: number,
  count: number,
  jitter: number,
): void {
  for (let i = 0; i < count; i++) {
    let x = 0
    let y = 0
    let z = 0
    let s = 0
    do {
      x = Math.random() * 2 - 1
      y = Math.random() * 2 - 1
      z = Math.random() * 2 - 1
      s = x * x + y * y + z * z
    } while (s > 1 || s < 0.001)
    const r = radius * (1 + (Math.random() - 0.5) * jitter)
    const inv = r / Math.sqrt(s)
    target[i * 3] = x * inv
    target[i * 3 + 1] = y * inv
    target[i * 3 + 2] = z * inv
  }
}

function withAlpha(hex: string, alpha: number): string {
  const c = new Color(hex)
  const r = Math.round(c.r * 255)
  const g = Math.round(c.g * 255)
  const b = Math.round(c.b * 255)
  return `rgba(${r},${g},${b},${alpha})`
}

/** 生成柔和径向渐变的星云贴图（Canvas 绘制，无外部资源） */
function makeNebulaTexture(color: string, alpha: number): CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const half = size / 2
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half)
  gradient.addColorStop(0, withAlpha(color, alpha))
  gradient.addColorStop(0.4, withAlpha(color, alpha * 0.55))
  gradient.addColorStop(0.72, withAlpha(color, alpha * 0.16))
  gradient.addColorStop(1, withAlpha(color, 0))
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  const texture = new CanvasTexture(canvas)
  texture.minFilter = LinearFilter
  texture.colorSpace = SRGBColorSpace
  return texture
}

/* ---------------- 星空引擎 ---------------- */

export interface StarFieldOptions {
  tier: PerformanceTier
  reducedMotion: boolean
}

interface LayerRuntime {
  group: Group
  material: ShaderMaterial
  rotationY: number
  parallax: number
  speed: number
}

/**
 * 常驻背景层：Three.js 多层星空 + 星云 + 鼠标视差。
 * 跨场景唯一实例；Phase 4 将通过 scene / camera 驱动镜头转场。
 * 职责：渲染循环管理、尺寸自适应、后台暂停、资源释放。
 */
export class StarField {
  readonly scene = new Scene()
  readonly camera: PerspectiveCamera
  readonly failed: boolean

  private renderer: WebGLRenderer | null = null
  private layers: LayerRuntime[] = []
  private nebulas: { sprite: Sprite; baseX: number; baseY: number; phase: number; speed: number }[] = []
  private resizeObserver: ResizeObserver | null = null
  private raf = 0
  private animating = false
  private lastTime = 0
  private elapsed = 0
  private uScale = 100
  private pointer = { x: 0, y: 0 }
  private smoothX = 0
  private smoothY = 0
  private container: HTMLElement
  private options: StarFieldOptions

  constructor(container: HTMLElement, options: StarFieldOptions) {
    this.container = container
    this.options = options
    this.camera = new PerspectiveCamera(60, 1, 0.1, 400)

    try {
      this.renderer = new WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      this.failed = true
      return
    }
    this.failed = false

    const config = TIER_CONFIG[options.tier]
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, config.maxDpr),
    )
    const dom = this.renderer.domElement
    dom.style.width = '100%'
    dom.style.height = '100%'
    dom.style.display = 'block'
    container.appendChild(dom)

    this.buildStars(config.counts)
    this.buildNebulas()
    this.resize()

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    window.addEventListener('pointermove', this.onPointerMove, {
      passive: true,
    })
    document.addEventListener('visibilitychange', this.onVisibilityChange)
  }

  /* ---------- 构建 ---------- */

  private buildStars(counts: readonly [number, number, number]): void {
    for (let li = 0; li < LAYERS.length; li++) {
      const layer = LAYERS[li]
      const count = counts[li]

      const positions = new Float32Array(count * 3)
      const sizes = new Float32Array(count)
      const phases = new Float32Array(count)
      const speeds = new Float32Array(count)
      const colors = new Float32Array(count * 3)

      fillSphereShell(positions, layer.radius, count, 0.12)

      const palette = STAR_COLORS.map((c) => new Color(c))
      for (let i = 0; i < count; i++) {
        sizes[i] = layer.size * (0.6 + Math.random() * 0.8)
        phases[i] = Math.random() * Math.PI * 2
        speeds[i] = 0.5 + Math.random() * 2.2
        const c = palette[Math.floor(Math.random() * palette.length)]
        colors[i * 3] = c.r
        colors[i * 3 + 1] = c.g
        colors[i * 3 + 2] = c.b
      }

      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new BufferAttribute(positions, 3))
      geometry.setAttribute('aSize', new BufferAttribute(sizes, 1))
      geometry.setAttribute('aPhase', new BufferAttribute(phases, 1))
      geometry.setAttribute('aSpeed', new BufferAttribute(speeds, 1))
      geometry.setAttribute('aColor', new BufferAttribute(colors, 3))

      const material = new ShaderMaterial({
        vertexShader: STAR_VERTEX,
        fragmentShader: STAR_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uScale: { value: this.uScale },
          uTwinkle: { value: this.options.reducedMotion ? 0 : 1 },
          uOpacity: { value: layer.opacity },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      })

      const group = new Group()
      group.add(new Points(geometry, material))
      this.scene.add(group)

      this.layers.push({
        group,
        material,
        rotationY: Math.random() * Math.PI * 2,
        parallax: layer.parallax,
        speed: layer.speed,
      })
    }
  }

  private buildNebulas(): void {
    for (const spec of NEBULA_SPRITES) {
      const texture = makeNebulaTexture(spec.color, spec.alpha)
      const material = new SpriteMaterial({
        map: texture,
        blending: spec.blend,
        transparent: true,
        depthWrite: false,
      })
      const sprite = new Sprite(material)
      sprite.scale.set(spec.scale, spec.scale, 1)
      sprite.position.set(spec.x, spec.y, spec.z)
      this.scene.add(sprite)
      this.nebulas.push({
        sprite,
        baseX: spec.x,
        baseY: spec.y,
        phase: spec.phase,
        speed: spec.speed,
      })
    }
  }

  /* ---------- 生命周期 ---------- */

  start(): void {
    if (this.failed || this.animating) return
    this.animating = true
    if (this.options.reducedMotion) {
      this.renderFrame()
      return
    }
    this.lastTime = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  /** 暂停渲染（页面进入后台 / 场景需要时调用） */
  pause(): void {
    if (!this.animating) return
    this.animating = false
    cancelAnimationFrame(this.raf)
  }

  resume(): void {
    if (this.failed || this.animating) return
    this.animating = true
    if (this.options.reducedMotion) {
      this.renderFrame()
      return
    }
    this.lastTime = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  dispose(): void {
    this.animating = false
    cancelAnimationFrame(this.raf)
    window.removeEventListener('pointermove', this.onPointerMove)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.resizeObserver?.disconnect()
    this.resizeObserver = null

    this.scene.traverse((obj) => {
      if (obj instanceof Points) {
        obj.geometry.dispose()
        const material = obj.material
        if (Array.isArray(material)) material.forEach((m) => m.dispose())
        else material.dispose()
      } else if (obj instanceof Sprite) {
        obj.material.map?.dispose()
        obj.material.dispose()
      }
    })

    this.renderer?.dispose()
    this.renderer?.domElement.remove()
    this.renderer = null
  }

  /* ---------- 渲染循环 ---------- */

  private tick = (now: number): void => {
    if (!this.animating) return
    this.raf = requestAnimationFrame(this.tick)
    const dt = Math.min((now - this.lastTime) / 1000, 0.05)
    this.lastTime = now
    this.elapsed += dt

    // 视差平滑缓动
    const k = Math.min(1, dt * 6)
    this.smoothX += (this.pointer.x - this.smoothX) * k
    this.smoothY += (this.pointer.y - this.smoothY) * k

    this.renderFrame(dt)
  }

  private renderFrame(dt = 0): void {
    const reduce = this.options.reducedMotion
    if (!reduce) {
      // 星层缓慢漂移 + 鼠标视差（每层不同强度形成纵深）
      for (const layer of this.layers) {
        layer.rotationY += layer.speed * dt
        layer.group.rotation.y =
          layer.rotationY + this.smoothX * layer.parallax * 0.018
        layer.group.rotation.x = this.smoothY * layer.parallax * 0.016
        layer.material.uniforms.uTime.value = this.elapsed
      }
      // 星云缓慢流动
      for (const n of this.nebulas) {
        n.sprite.position.x = n.baseX + Math.sin(this.elapsed * n.speed + n.phase) * 10
        n.sprite.position.y = n.baseY + Math.cos(this.elapsed * n.speed * 0.8 + n.phase) * 8
      }
    }
    this.renderer?.render(this.scene, this.camera)
  }

  /* ---------- 尺寸与输入 ---------- */

  private resize(): void {
    if (!this.renderer) return
    const width = this.container.clientWidth || window.innerWidth
    const height = this.container.clientHeight || window.innerHeight
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.uScale =
      (height * this.renderer.getPixelRatio() * 0.5) /
      Math.tan(MathUtils.degToRad(this.camera.fov * 0.5))
    for (const layer of this.layers) {
      layer.material.uniforms.uScale.value = this.uScale
    }
    if (this.options.reducedMotion) this.renderFrame()
  }

  private onPointerMove = (e: PointerEvent): void => {
    // 归一化 -1..1，用于视差
    this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1
    this.pointer.y = (e.clientY / window.innerHeight) * 2 - 1
  }

  private onVisibilityChange = (): void => {
    if (document.hidden) this.pause()
    else this.resume()
  }
}
