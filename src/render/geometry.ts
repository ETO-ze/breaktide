import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { art } from '../ui/parts'

export type Vec = [number, number, number]
const mapNames = [
  'sky',
  'red',
  'blue',
  'wall',
  'deck',
  'site-asphalt',
  'site-planks',
  'site-concrete',
  'site-iron',
  'site-plate',
] as const
export type TextureName = (typeof mapNames)[number]
export type Maps = Record<TextureName, HTMLImageElement>
export const PI = Math.PI,
  HALF = Math.PI / 2
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const up = v(0, 1, 0)
export const steel = 0x353f47,
  dark = 0x19242c,
  white = 0xeaf2ed,
  orange = 0xe0662d,
  yellow = 0xf5b535
export const loadMaps = async (): Promise<Maps> => {
  const images = {} as Maps
  await Promise.all(
    mapNames.map(
      (name) =>
        new Promise<void>((resolve, reject) => {
          const img = new Image()
          img.onload = () => {
            images[name] = img
            resolve()
          }
          img.onerror = () => reject(new Error('Missing material ' + name))
          img.src = art(name)
        })
    )
  )
  return images
}
export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function paint(w: number, h: number, render: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  render(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
export function texture(img: HTMLImageElement, repeat = 1, repeatY = 1) {
  const m = new T.Texture(img)
  m.colorSpace = T.SRGBColorSpace
  m.wrapS = m.wrapT = T.RepeatWrapping
  m.repeat.set(repeat, repeatY)
  m.needsUpdate = true
  m.anisotropy = 4
  return m
}
export type MaterialKey =
  | 'flat'
  | 'metal'
  | 'lit'
  | 'glass'
  | 'stone'
  | 'blue'
  | 'red'
  | 'roof'
  | 'wood'
  | 'cladding'
  | 'concrete'
  | 'rubber'
export function materials(img: Maps) {
  const grain = paint(256, 256, (c) => {
    const rng = seeded(502)
    c.fillStyle = '#f7f7f7'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 18000; i++) {
      c.fillStyle = 'rgba(41,51,62,' + rng() * 0.2 + ')'
      c.fillRect(rng() * 256, rng() * 256, 1 + rng() * 1.7, 1)
    }
    c.lineWidth = 0.6
    for (let i = 0; i < 150; i++) {
      c.strokeStyle = rng() > 0.3 ? '#242f3e4f' : '#fff8'
      const x = rng() * 256,
        y = rng() * 256
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + rng() * 13 - 3, y + rng() * 10 - 3)
      c.stroke()
    }
  })
  const p: Record<MaterialKey, T.Material> = {
    flat: new T.MeshLambertMaterial(),
    metal: new T.MeshPhongMaterial({ map: grain, shininess: 24, specular: 0x454e52 }),
    lit: new T.MeshBasicMaterial(),
    glass: new T.MeshPhongMaterial({ shininess: 60, specular: 0xaecddd, emissive: 0x172531 }),
    stone: new T.MeshLambertMaterial({ map: texture(img.wall, 2, 1) }),
    red: new T.MeshLambertMaterial({ map: texture(img.red, 3.25, 1) }),
    blue: new T.MeshLambertMaterial({ map: texture(img.blue, 3.25, 1) }),
    roof: new T.MeshLambertMaterial({ map: texture(img.wall, 3, 2) }),
    wood: new T.MeshLambertMaterial({ map: texture(img['site-planks']) }),
    cladding: new T.MeshPhongMaterial({
      map: texture(img['site-iron'], 3.75),
      shininess: 9,
      specular: 0x272d2f,
    }),
    concrete: new T.MeshLambertMaterial({ map: texture(img['site-concrete']) }),
    rubber: new T.MeshPhongMaterial({ map: grain, specular: 0x17191c, shininess: 7 }),
  }
  return p
}
export type Palette = ReturnType<typeof materials>
const geometries = {
  box: new T.BoxGeometry(),
  tube: new T.CylinderGeometry(0.5, 0.5, 1, 12),
  round: new RoundedBoxGeometry(1, 1, 1, 1, 0.12),
  ball: new T.SphereGeometry(0.5, 12, 8),
  flat: new T.PlaneGeometry(),
}
type Shape = keyof typeof geometries
type Part = { matrix: T.Matrix4; color: number }
const scratch = new T.Object3D()
// GLES 2 devices without ANGLE_instanced_arrays use a single transformed
// triangle stream per material. No 32-bit indices or extension are needed.
function flatten(shape: Shape, parts: Part[]) {
  const model = geometries[shape],
    geometry = new T.BufferGeometry()
  const point = model.getAttribute('position'),
    normal = model.getAttribute('normal'),
    uv = model.getAttribute('uv')
  const count = (model.index?.count ?? point.count) * parts.length
  const positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3),
    texCoords = new Float32Array(count * 2)
  const normalMat = new T.Matrix3(),
    tint = new T.Color(),
    temp = v()
  let offset = 0
  for (const part of parts) {
    normalMat.getNormalMatrix(part.matrix)
    tint.set(part.color)
    for (let i = 0; i < (model.index?.count ?? point.count); i++) {
      const idx = model.index ? model.index.getX(i) : i
      temp
        .fromBufferAttribute(point, idx)
        .applyMatrix4(part.matrix)
        .toArray(positions, 3 * offset)
      temp
        .fromBufferAttribute(normal, idx)
        .applyNormalMatrix(normalMat)
        .toArray(normals, 3 * offset)
      tint.toArray(colors, 3 * offset)
      texCoords[2 * offset] = uv.getX(idx)
      texCoords[2 * offset + 1] = uv.getY(idx)
      offset++
    }
  }
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new T.BufferAttribute(normals, 3))
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new T.BufferAttribute(texCoords, 2))
  return geometry
}
/** Collect each repeated primitive/material pair into one GPU draw call. */
export class Batch {
  private batches = new Map<string, { shape: Shape; mat: MaterialKey; parts: Part[] }>()
  constructor(private palette: Palette) {}
  private push(shape: Shape, mat: MaterialKey, color: number) {
    const key = shape + '-' + mat
    let set = this.batches.get(key)
    if (!set) {
      set = { shape, mat, parts: [] }
      this.batches.set(key, set)
    }
    scratch.updateMatrix()
    set.parts.push({ matrix: scratch.matrix.clone(), color })
  }
  part(shape: Shape, pos: Vec, size: Vec, color: number, mat: MaterialKey = 'flat', rot: Vec = [0, 0, 0]) {
    scratch.position.set(...pos)
    scratch.scale.set(...size)
    scratch.rotation.set(...rot, 'YXZ')
    this.push(shape, mat, color)
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: number,
    mat: MaterialKey = 'flat',
    yaw = 0
  ) {
    this.part('box', [x, y, z], [w, h, d], col, mat, [0, yaw, 0])
  }
  tube(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    col: number,
    mat: MaterialKey = 'flat',
    rot: Vec = [0, 0, 0]
  ) {
    this.part('tube', [x, y, z], [2 * r, h, 2 * r], col, mat, rot)
  }
  beam(from: Vec, to: Vec, thick: number, col: number, mat: MaterialKey = 'flat', tube = false) {
    const a = v(...from),
      b = v(...to)
    scratch.position.addVectors(a, b).multiplyScalar(0.5)
    scratch.scale.set(thick, a.distanceTo(b), thick)
    scratch.quaternion.setFromUnitVectors(up, b.sub(a).normalize())
    this.push(tube ? 'tube' : 'box', mat, col)
  }
  flush(dest: T.Object3D, shadow = true) {
    for (const { shape, mat, parts } of this.batches.values()) {
      if (this.palette[mat].vertexColors) {
        const mesh = new T.Mesh(flatten(shape, parts), this.palette[mat])
        mesh.castShadow = shadow && mat !== 'lit' && mat !== 'glass'
        mesh.receiveShadow = shadow && mat !== 'lit'
        dest.add(mesh)
        continue
      }
      const mesh = new T.InstancedMesh(geometries[shape], this.palette[mat], parts.length)
      let i = 0
      for (const part of parts) {
        mesh.setMatrixAt(i, part.matrix)
        mesh.setColorAt(i++, new T.Color(part.color))
      }
      mesh.castShadow = shadow && mat !== 'lit' && mat !== 'glass'
      mesh.receiveShadow = shadow && mat !== 'lit'
      mesh.computeBoundingSphere()
      dest.add(mesh)
    }
    this.batches.clear()
  }
}
export function surface(
  dest: T.Object3D,
  mat: T.Material,
  pos: Vec,
  width: number,
  height: number,
  yaw = 0,
  rx = 0
) {
  const mesh = new T.Mesh(geometries.flat, mat)
  mesh.scale.set(width, height, 1)
  mesh.position.set(...pos)
  mesh.rotation.set(rx, yaw, 0, 'YXZ')
  dest.add(mesh)
  return mesh
}
export function labelMap(text: string, subtitle: string, bg: string, fg: string, ratio = 3.5) {
  return paint(Math.round(128 * ratio), 128, (c) => {
    const w = c.canvas.width
    c.fillStyle = bg
    c.fillRect(0, 0, w, 128)
    c.fillStyle = fg
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '900 ' + (subtitle ? '71' : '94') + 'px Arial'
    c.fillText(text, w / 2, subtitle ? 50 : 68, w * 0.91)
    if (subtitle) {
      c.font = '700 24px Arial'
      c.fillText(subtitle, w / 2, 102, w * 0.88)
    }
    c.globalAlpha = 0.3
    const rng = seeded(w)
    for (let i = 0; i < 3800; i++) {
      c.fillStyle = rng() > 0.5 ? bg : '#00000052'
      c.fillRect(w * rng(), 128 * rng(), 2 * rng() + 0.3, rng() * 3)
    }
  })
}
export function shadowMat() {
  const blob = paint(96, 96, (c) => {
    const gradient = c.createRadialGradient(48, 48, 0, 48, 48, 48)
    gradient.addColorStop(0, '#030a12ba')
    gradient.addColorStop(0.54, '#030a1280')
    gradient.addColorStop(1, '#030a1200')
    c.fillStyle = gradient
    c.fillRect(0, 0, 96, 96)
  })
  return new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.64 })
}
