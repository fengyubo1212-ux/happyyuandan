import gsap from 'gsap'

// 全局 GSAP 默认值：所有场景动画统一缓动与时长基调
gsap.defaults({ ease: 'power2.out', duration: 1, overwrite: 'auto' })

export { gsap }

export const EASE = {
  out: 'power2.out',
  inOut: 'power2.inOut',
  expo: 'expo.out',
  slow: 'power3.inOut',
} as const

export const DURATION = {
  text: 0.9,
  scene: 1.0,
  ritual: 1.8,
} as const

/** 文字上浮显现（Phase 4 各场景统一入口） */
export function fadeUp(
  targets: gsap.TweenTarget,
  vars: gsap.TweenVars = {},
): gsap.core.Tween {
  return gsap.fromTo(
    targets,
    { autoAlpha: 0, y: 16 },
    { autoAlpha: 1, y: 0, duration: DURATION.text, ...vars },
  )
}
