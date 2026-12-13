import * as T from 'three'
import { paint, seeded } from './geometry'
import type { Role } from '../game/catalog'

// Jacket, lining, trousers, personal insignia. Shared by both levels of detail.
export const uniforms: Record<Role, [number, number, number, number]> = {
  vanguard: [0x455763, 0x283845, 0x34424c, 0xffaa35],
  kite: [0x788259, 0x4d553d, 0x474e42, 0x99dfaa],
  drift: [0xac8259, 0x6c5f3d, 0x5a5244, 0xf4a34b],
  ember: [0x91403e, 0x5b2f35, 0x3e3b44, 0xfa7a4b],
  pilot: [0xcecdc0, 0xcd5c24, 0x494e4a, 0xf8a053],
  mender: [0x345681, 0x28436a, 0x373f53, 0xda5450],
  warden: [0x304f68, 0x244157, 0x27343f, 0x51e5ff],
  bolt: [0xd4942d, 0x695038, 0x434645, 0xf5cf32],
}

/** An elliptical section in the local XZ plane. The final number offsets
 * its centre so the front and back can have asymmetric silhouettes. */
type Section = [number, number, number, number?]
export function skin(sections: Section[], count: number, curve = 1) {
  const p: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const signed = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), curve)
  for (let row = 0; row < sections.length; row++) {
    const [y, x, z, shift = 0] = sections[row]
    for (let k = 0; k <= count; k++) {
      const angle = (k * 2 * Math.PI) / count
      p.push(x * signed(Math.sin(angle)), y, shift + z * signed(Math.cos(angle)))
      uv.push(k / count, row / (sections.length - 1))
      const i = row * (count + 1) + k,
        j = i + count + 1
      if (k < count && row < sections.length - 1) indices.push(i, i + 1, j, j, i + 1, j + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  const n = g.getAttribute('normal')
  const left = new T.Vector3(),
    right = new T.Vector3()
  for (let i = 0; i < sections.length; i++) {
    const first = i * (count + 1),
      last = first + count
    left.fromBufferAttribute(n, first).add(right.fromBufferAttribute(n, last)).normalize()
    n.setXYZ(first, left.x, left.y, left.z)
    n.setXYZ(last, left.x, left.y, left.z)
  }
  return g
}
export function uniformShapes(fast: boolean) {
  return {
    // Rounded collar and sloped shoulders over a tapered waist.
    jacket: skin(
      [
        [-0.51, 0.01, 0.01],
        [-0.48, 0.416, 0.42],
        [-0.35, 0.413, 0.483],
        [-0.15, 0.45, 0.45, -0.01],
        [0.07, 0.505, 0.53, -0.023],
        [0.3, 0.56, 0.495, -0.02],
        [0.405, 0.49, 0.446, -0.014],
        [0.505, 0.18, 0.27],
        [0.515, 0.01, 0.01],
      ],
      fast ? 12 : 8,
      0.76
    ),
    // Domed helmet, a short overhang above the eyes and a lower rear rim.
    helmet: skin(
      [
        [-0.5, 0.01, 0.01, 0.1],
        [-0.45, 0.407, 0.404, 0.04],
        [-0.25, 0.52, 0.54, -0.023],
        [-0.108, 0.51, 0.507],
        [0.19, 0.464, 0.45, 0.017],
        [0.389, 0.337, 0.342, 0.024],
        [0.49, 0.164, 0.176, 0.025],
        [0.514, 0.008, 0.008, 0.026],
      ],
      fast ? 14 : 8,
      0.94
    ),
    soft: skin(
      [
        [-0.5, 0.004, 0.004],
        [-0.43, 0.365, 0.36],
        [-0.25, 0.463, 0.476],
        [0.072, 0.51, 0.516],
        [0.303, 0.462, 0.45],
        [0.456, 0.225, 0.23],
        [0.495, 0.004, 0.004],
      ],
      fast ? 10 : 6,
      0.89
    ),
    limb: fast
      ? skin(
          [
            [-0.51, 0.002, 0.002],
            [-0.48, 0.427, 0.424],
            [-0.34, 0.468, 0.47],
            [-0.14, 0.494, 0.49],
            [0.07, 0.463, 0.461],
            [0.2, 0.493, 0.496],
            [0.32, 0.529, 0.53],
            [0.451, 0.471, 0.48],
            [0.5, 0.362, 0.37],
            [0.51, 0.002, 0.002],
          ],
          8,
          0.9
        )
      : new T.CylinderGeometry(0.5, 0.43, 1, 6),
  }
}
export function fabric(fast: boolean) {
  if (!fast) return new T.MeshPhongMaterial({ specular: 0x17212b, shininess: 8 })
  const texture = paint(128, 128, (c) => {
    const rnd = seeded(7201)
    c.fillStyle = '#fff'
    c.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 3600; i++) {
      c.fillStyle = 'rgba(10,18,29,' + (0.07 + rnd() * 0.13) + ')'
      c.fillRect(128 * rnd(), 128 * rnd(), 1 + 3 * rnd(), 0.6 + rnd())
    }
    for (let row = 0; row < 128; row += 8) {
      c.fillStyle = 'rgba(17,28,35,.12)'
      c.fillRect(0, row, 128, 1)
      c.fillRect(row, 0, 1, 128)
    }
  })
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(2, 1)
  return new T.MeshPhongMaterial({ map: texture, specular: 0x15212a, shininess: 14 })
}
