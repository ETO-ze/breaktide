import * as T from 'three'
import { stationSites, type Station } from '../game/field'
import type { Layout } from '../game/harbor'
import { HALF, PI, paint, surface } from './geometry'

function centerIcon(c: CanvasRenderingContext2D, supply: boolean) {
  c.lineJoin = 'round'
  c.lineCap = 'round'
  if (supply) {
    c.fillRect(-26, -8, 52, 16)
    c.fillRect(-8, -26, 16, 52)
  } else {
    c.beginPath()
    c.arc(0, 0, 6, 0, 2 * PI)
    c.fill()
    c.lineWidth = 6
    for (const r of [15, 26])
      for (const a of [0, PI]) {
        c.beginPath()
        c.arc(0, 0, r, a - 0.9, a + 0.9)
        c.stroke()
      }
    c.fillRect(-3, 4, 6, 21)
  }
}

function layers(type: Station['type']) {
  const supply = type === 'supply'
  const color = supply ? '#56edbb' : '#6edcff'
  const map = paint(192, 192, (c) => {
    c.translate(96, 96)
    c.lineWidth = 3
    c.fillStyle = '#001c2d5e'
    c.strokeStyle = color
    c.beginPath()
    c.arc(0, 0, 82, 0, 2 * PI)
    c.fill()
    c.stroke()
    c.fillStyle = color
    for (let i = 0; i < 8; i++) {
      c.rotate(PI / 4)
      c.fillRect(-3, 83, 6, 11)
      c.lineWidth = 6
      c.beginPath()
      c.arc(0, 0, 72, 0.026, 0.48)
      c.stroke()
    }
    c.scale(1.6, 1.6)
    centerIcon(c, supply)
  })
  const icon = paint(128, 128, (c) => {
    c.translate(64, 64)
    c.shadowColor = color
    c.shadowBlur = 15
    c.strokeStyle = color
    c.fillStyle = '#092531ed'
    c.rotate(PI / 4)
    c.lineWidth = 4
    c.fillRect(-37, -37, 74, 74)
    c.strokeRect(-37, -37, 74, 74)
    c.rotate(-PI / 4)
    c.shadowBlur = 0
    c.fillStyle = color
    centerIcon(c, supply)
  })
  return {
    ring: new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    icon: new T.SpriteMaterial({ map: icon, transparent: true, depthWrite: false }),
  }
}

/** Same unobstructed interaction coordinates as the simulation. A light
 * projection is deliberately walk-through and never creates a solid. */
export function installStations(dest: T.Group, layout: Layout) {
  const colors = { supply: layers('supply'), relay: layers('relay') }
  return stationSites(layout).map(({ type, x, z }) => {
    const ring = colors[type].ring.clone()
    const icon = colors[type].icon
    surface(dest, ring, [x, 0.026, z], 1.84, 1.84, 0, -HALF)
    const marker = new T.Sprite(icon)
    marker.position.set(x, 0.78, z)
    marker.scale.set(0.76, 0.76, 1)
    marker.name = 'Field / ' + type
    dest.add(marker)
    return { marker, ring }
  })
}
