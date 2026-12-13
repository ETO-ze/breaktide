import { clamp } from '../game/harbor'
import type { Raid } from '../game/simulation'

// Keep the software projection, GPU projection and HUD markers on the same
// optical axis. The second magnification halves the projected width at depth.
export function playerCamera(r: Raid, aspect: number) {
  const wide = clamp(65 + (1.7 - aspect) * 13, 58, 78)
  const near = wide - 18
  const tight = r.field.zoom === 2 ? (Math.atan(Math.tan((near * Math.PI) / 360) / 2) * 360) / Math.PI : near
  const amplitude = 1 - r.steadiness * 0.97
  const bob = 0.032 * r.sway * Math.sin(2 * r.walk) + Math.sin(r.time * 1.8) * 0.003
  return {
    x: r.viewpoint.x,
    y: r.eyes + amplitude * bob,
    z: r.viewpoint.z,
    yaw: r.yaw,
    pitch: r.pitch + 0.009 * r.kick - r.actionWeight * (r.diving ? 0.075 : 0.038),
    roll: r.lean * -0.17 + amplitude * 0.004 * r.sway * Math.sin(r.walk) + r.hurt * 0.01,
    fov: wide + (tight - wide - 1.8 * r.steadiness) * r.aim,
  }
}

export function ringStrike(r: Raid) {
  const t = clamp(1 - r.field.swing / 0.35, 0, 1)
  return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.78)), 2)
}
