import * as T from 'three'
import { type Layout, type Solid } from '../game/harbor'
import {
  Batch,
  HALF,
  PI,
  dark,
  orange,
  paint,
  seeded,
  steel,
  surface,
  texture,
  white,
  yellow,
  type Maps,
  type Palette,
  type Vec,
} from './geometry'
import { SiteSigns } from './site-signs'
import { installStations } from './site-stations'

// Periodic ripples sampled on both the colour and the bump channel. No
// per-frame canvas updates and no extra HTTP requests for the water.
function waterSurface() {
  const map = paint(256, 256, (ctx) => {
    const pixels = ctx.createImageData(256, 256),
      buf = pixels.data
    for (let y = 0; y < 256; y++) {
      const v = (y * PI) / 128
      for (let x = 0; x < 256; x++) {
        const u = (x * PI) / 128,
          offset = (256 * y + x) * 4
        const phase =
          1.32 * Math.cos(u * 2 + v) + 0.89 * Math.cos(u * 4 - v * 3) + 0.48 * Math.sin(u * 6 + v * 5)
        const value =
          139 +
          23 * Math.sin(phase + v * 8) +
          16 * Math.sin(u * 3 + v * 19 + phase) +
          11 * Math.sin(u * 10 + v * 31 + phase * 1.8)
        buf[offset] = value * 0.64
        buf[offset + 1] = value * 0.93
        buf[offset + 2] = value
        buf[offset + 3] = 255
      }
    }
    ctx.putImageData(pixels, 0, 0)
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(20, 26)
  return map
}

function ground(imgs: Maps, lite: boolean, layout: Layout) {
  const { halfDepth, halfWidth, obstacles } = layout
  const scale = layout.id === 'port' ? (lite ? 18 : 32) : lite ? 14 : 23,
    w = halfWidth * 2,
    h = halfDepth * 2
  const map = paint(w * scale, h * scale, (c) => {
    const rnd = seeded(55)
    c.scale(scale, scale)
    for (let i = 0; i < w; i += 7)
      for (let j = 0; j < h; j += 7) {
        c.save()
        c.translate(i + 3.5, j + 3.5)
        c.rotate(Math.floor(rnd() * 4) * HALF)
        c.drawImage(imgs.deck, -3.51, -3.51, 7.02, 7.02)
        c.restore()
      }
    c.fillStyle = '#37485450'
    c.fillRect(0, 0, w, h)
    c.translate(halfWidth, halfDepth)
    const rect = (x: number, z: number, w: number, d: number, color: string) => {
      c.fillStyle = color
      c.fillRect(x - w / 2, z - d / 2, w, d)
    }
    for (let i = 4 - Math.floor(halfWidth / 4) * 4; i < halfWidth; i += 4) rect(i, 0, 0.041, h, '#18222995')
    for (let j = -halfDepth; j < halfDepth; j += 5) rect(0, j, w, 0.05, '#12202c9c')
    const hub = layout.id === 'front'
    const lane = (angle: number, length: number) => {
      c.save()
      c.rotate(angle)
      c.globalAlpha = hub ? 0.61 : 0.72
      for (let z = -length; z < length; z += 6) {
        c.drawImage(imgs['site-asphalt'], -3.9, z, 7.8, 6.03)
      }
      c.globalAlpha = 1
      rect(0, 0, 7.8, 2 * length, hub ? '#6e533620' : '#092b3c24')
      for (const x of [-2.66, -1.04, 1.04, 2.66]) {
        const tint = c.createLinearGradient(x - 0.31, 0, x + 0.31, 0)
        tint.addColorStop(0, '#11101700')
        tint.addColorStop(0.5, '#1919194f')
        tint.addColorStop(1, '#11101700')
        c.fillStyle = tint
        c.fillRect(x - 0.31, -length, 0.62, length * 2)
        for (let z = 2 - length; z < length; z += 7) {
          const edge = x + rnd() * 0.07
          rect(edge, z, 0.23, 1.5 + rnd() * 3, '#11111821')
          for (let k = 0; k < 18; k++) rect(edge, z - 1.05 + 0.12 * k, 0.24, 0.042, '#06081318')
        }
      }
      c.restore()
    }
    if (hub) lane(HALF, halfWidth)
    lane(0, halfDepth)
    const plate = (x: number, z: number, length: number) => {
      for (const s of [-1, 1]) rect(x, z + s * (length / 2 + 0.08), 1.38, 0.15, '#a9ac9deb')
      rect(x, z, 1.5, length, '#192932')
      for (let i = 0; i < length; i++) {
        c.drawImage(imgs['site-plate'], x - 0.68, z - length * 0.5 + i + 0.05, 1.36, 0.91)
      }
    }
    const stencil = (x: number, z: number, angle: number, symbol: string, tint: string) => {
      c.save()
      c.translate(x, z)
      c.rotate(angle)
      c.textAlign = 'center'
      c.fillStyle = tint
      c.font = 'bold 1.5px Arial'
      c.fillText(symbol, 0, 0, 5)
      c.restore()
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const z = side * (hub ? 12 + j * 12 : 10 + j * 9)
        plate(4.85 * side, z, 2)
      }
      if (hub) {
        for (const x of [5, 19, 30, 42]) plate(side * x, -3.1 * side, 2)
        for (const x of [-31, 0, 31]) {
          rect(x, -3.82 * side, 20, 0.1, '#f5c368b5')
        }
        for (const x of [-18, 18]) {
          rect(x, 44 * side, 4.5, 26, '#6b6d7238')
          for (const dx of [-2.25, 2.25]) {
            for (let z = 34; z < 58; z += 4) rect(x + dx, z * side, 0.14, 2.4, '#f5c368cd')
          }
        }
        stencil(-17 * side, 48.7 * side, side > 0 ? 0 : PI, side > 0 ? 'HANGAR' : 'POWER', '#f5d188e0')
        stencil(-23 * side, -1.1 * side, side > 0 ? -HALF : HALF, side > 0 ? 'WEST' : 'EAST', '#f5d188e0')
      } else {
        stencil(-12, 34.6, 0, 'W   /   01', '#ffcf71cf')
        stencil(15, 35, 0, 'E   /   02', '#ffcf71cf')
        stencil(0, 25.2, 0, 'N    07', '#e7ece2db')
      }
    }
    for (let i = 0; i < 320; i++) {
      c.save()
      c.translate(rnd() * w - w / 2, rnd() * h - h / 2)
      c.scale(0.2 + 3.5 * rnd(), 0.2 + 2.2 * rnd())
      const g = c.createRadialGradient(0, 0, 0.01, 0, 0, 1)
      g.addColorStop(0, rnd() < 0.8 ? '#07111c4e' : '#a4957b59')
      g.addColorStop(1, '#11171a00')
      c.fillStyle = g
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    const stripe = '#ffc252d9',
      paintWhite = '#f3f3e4b0'
    for (const sign of [-1, 1]) {
      rect(sign * (halfWidth - 0.85), 0, 0.22, h, stripe)
      rect(0, sign * (halfDepth - 0.95), w, 0.24, stripe)
      rect(sign * 3.8, 2, 0.135, h - 8, stripe)
      rect(sign * 3.52, 2, 0.055, h - 8, paintWhite)
      for (let i = 4 - halfDepth; i < halfDepth - 2; i += 4)
        if ((hub || Math.abs(i - 25.2) > 1.3) && Math.abs(i) > 4) rect(0.05, i, 0.128, 2.1, paintWhite)
      for (let i = -33; i < 34; i += 11) {
        rect(sign * 14, i, 18, 0.12, paintWhite)
        rect(sign * 23, i + 1, 0.13, 2, paintWhite)
      }
      for (let j = -32; j < 31; j += 8) {
        rect(sign * 3.31, j, 0.36, 1.45, '#17272cd2')
        for (let k = 0; k < 8; k++) rect(sign * 3.31, j - 0.64 + k * 0.18, 0.32, 0.045, '#8d989a')
      }
      for (let i = -halfWidth; i <= halfWidth; i += 2) {
        rect(i, sign * (halfDepth - 0.45), 1, 0.45, '#d29221da')
      }
    }
    for (const z of hub ? [36, -36, 8, -8] : [18.8, -5, -29.4]) {
      for (let x = -3.1; x <= 3.2; x += 0.9) rect(x, z, 0.56, 1.5, paintWhite)
    }
    for (const z of hub ? [45, 22, -22, -45] : [28.3, 4.6, -21.1]) {
      c.save()
      c.translate(0, z)
      if (hub && z < 0) c.rotate(PI)
      rect(0, 0, 2.84, 3.52, '#43443a40')
      c.fillStyle = paintWhite
      c.beginPath()
      c.moveTo(0, -1.1)
      c.lineTo(1.1, 0)
      c.lineTo(0.35, 0)
      c.lineTo(0.35, 1.4)
      c.lineTo(-0.35, 1.4)
      c.lineTo(-0.35, 0)
      c.lineTo(-1.1, 0)
      c.closePath()
      c.fill()
      c.restore()
    }
    if (hub) {
      for (const r of [3.05, 3.24]) {
        c.strokeStyle = '#fbca74c4'
        c.lineWidth = r < 3.2 ? 0.11 : 0.055
        c.beginPath()
        c.arc(0, 0, r, 0, Math.PI * 2)
        c.stroke()
      }
      for (let i = 0; i < 4; i++) {
        c.save()
        c.rotate(i * HALF)
        rect(0, -2.85, 0.33, 0.72, '#ffdc8ef7')
        c.restore()
      }
      c.fillStyle = '#ddd9c9c0'
      c.font = 'bold 4px Arial'
      c.textAlign = 'center'
      c.fillText('B', 0, 1.37)
    }
    for (const o of obstacles) {
      c.shadowColor = '#111b22ec'
      c.shadowBlur = scale * 0.78
      rect(o.x, o.z, o.w, o.d, '#0d1922')
      c.shadowBlur = 0
    }
    for (let i = 0; i < 26000; i++) {
      const x = rnd() * w - w / 2,
        z = rnd() * h - h / 2
      rect(x, z, rnd() * 0.095, rnd() * 0.085, rnd() > 0.5 ? '#13242e40' : '#b3aca252')
    }
    if (layout.id === 'front') {
      for (const sign of [-1, 1]) {
        for (let i = 6; i < halfWidth - 3; i += 4) rect(sign * i, 0, 1.85, 0.12, '#f3f3e4a5')
        for (const x of [-31, 0, 31]) {
          c.save()
          c.translate(sign * x, sign * 39.5)
          if (sign < 0) c.rotate(PI)
          c.fillStyle = '#ebe7d09f'
          c.textAlign = 'center'
          c.font = 'bold 1.65px Arial'
          c.fillText('H U B   /   0' + (x < 0 ? 1 : x > 0 ? 3 : 2), 0, 1)
          c.restore()
        }
      }
      return
    }
    // The active recovery ring is placed per session by Actors.
  })
  return new T.MeshPhongMaterial({ map, specular: 0x313943, shininess: 18 })
}
export class Dock {
  readonly group = new T.Group()
  readonly sky: T.Mesh
  readonly sea: T.Mesh
  private parts: Batch
  private signs = new SiteSigns()
  private stations: ReturnType<typeof installStations>
  private relayMap: boolean
  constructor(palette: Palette, imgs: Maps, lite: boolean, layout: Layout) {
    const { halfWidth, halfDepth, obstacles } = layout
    this.relayMap = layout.id === 'front'
    this.parts = new Batch(palette)
    const skyMap = texture(imgs.sky, 2)
    skyMap.wrapS = T.MirroredRepeatWrapping
    skyMap.wrapT = T.ClampToEdgeWrapping
    const skyMat = new T.MeshBasicMaterial({
      map: skyMap,
      fog: false,
      side: T.BackSide,
      depthWrite: false,
      color: this.relayMap ? 0xffe4ca : 0xeff8ff,
    })
    this.sky = new T.Mesh(new T.SphereGeometry(230, 64, 26, 0, 2 * PI, 0, PI * 0.55), skyMat)
    this.sky.rotation.y = this.relayMap ? -0.78 : 1.51
    this.sky.renderOrder = -10
    this.group.add(this.sky)
    const water = waterSurface()
    this.sea = surface(
      this.group,
      new T.MeshPhongMaterial({
        map: water,
        color: 0x63b3bc,
        emissive: 0x10323e,
        specular: 0x345b68,
        shininess: 64,
        bumpMap: lite ? null : water,
        bumpScale: 0.11,
      }),
      [0, -1.72, 0],
      380,
      380,
      0,
      -HALF
    )
    const floor = surface(
      this.group,
      ground(imgs, lite, layout),
      [0, 0, 0],
      halfWidth * 2,
      halfDepth * 2,
      0,
      -HALF
    )
    floor.receiveShadow = true
    this.parts.box(0, -1.6, 0, halfWidth * 2, 3.18, halfDepth * 2, 0x8897a2, 'stone')
    for (const [index, o] of obstacles.entries()) this.obstacle(o, index)
    if (layout.id === 'port') this.bridge()
    else this.relay()
    this.perimeter(halfWidth, halfDepth)
    this.stations = installStations(this.group, layout)
    this.parts.flush(this.group)
    if (layout.id === 'port') this.breakwater()
    this.signs.finish(this.group, lite)
    this.crane(this.relayMap ? -24 : -34, -halfDepth - 9, 1.13)
    this.crane(halfWidth + 14, 6, 0.94)
    this.crane(-halfWidth - 15, 26, 0.77)
    this.ship(4, -halfDepth - 37, 1.35)
    this.ship(-halfWidth - 48, -10, 0.73)
    this.horizon()
    this.parts.flush(this.group, false)
  }
  private sign(
    pos: Vec,
    w: number,
    h: number,
    yaw: number,
    txt: string,
    sub = '',
    bg = '#223746',
    fg = '#e7ece5',
    accent?: string
  ) {
    this.signs.put(pos, w, h, yaw, txt, sub, bg, fg, accent)
  }
  private obstacle(o: Solid, index: number) {
    const { x, z, w, h, d, kind } = o,
      b = this.parts
    if (kind === 'blue' || kind === 'red') {
      const vertical = d > w,
        a = vertical ? HALF : 0
      const endColor = kind === 'red' ? 0xa4462c : 0x316275
      const trim = kind === 'red' ? 0x87351f : 0x224454
      const band = kind === 'red' ? '#ad4826' : '#145072'
      const code = String(index + 1).padStart(2, '0')
      const pos = (px: number, y: number, pz: number): Vec =>
        vertical ? [x + pz, y, z - px] : [x + px, y, z + pz]
      const bar = (lx: number, y: number, lz: number, sx: number, sy: number, sz: number, c: number) =>
        b.box(...pos(lx, y, lz), sx, sy, sz, c, 'flat', a)
      for (let j = 0; j < h / 2.85 - 0.1; j++) {
        const level = j * 2.85
        b.box(x, level + 1.425, z, 11.31, 2.79, 2.72, j ? 0xe3d7cc : 0xffffff, kind, a)
        for (const s of [-1, 1]) {
          for (const k of [-1, 1]) {
            bar(0, level + 1.425 + 1.36 * k, s * 1.38, 11.4, 0.12, 0.1, trim)
            bar(k * 5.61, level + 1.425, s * 1.37, 0.16, 2.84, 0.14, trim)
            bar(s * 5.685, level + 1.425, k * 0.667, 0.085, 2.68, 1.298, endColor)
            for (const dz of [0.29, 1.04]) {
              bar(s * 5.762, level + 1.42, k * dz, 0.068, 2.53, 0.049, 0xb4b0a1)
              bar(s * 5.798, level + 1.07, k * dz, 0.067, 0.091, 0.3, steel)
            }
          }
          bar(s * 5.76, level + 2.62, 0, 0.09, 0.12, 2.72, trim)
          bar(s * 5.76, level + 0.12, 0, 0.09, 0.12, 2.72, trim)
          bar(s * 5.752, level + 1.42, 0, 0.086, 2.65, 0.043, dark)
          if (j === 0 && ((vertical && s === -1) || (!vertical && s === 1)))
            this.sign(
              pos(s * 5.847, level + 2.05, 0.67),
              0.67,
              0.55,
              a + s * HALF,
              code,
              'BT',
              '#b08b2a',
              '#162129'
            )
          if (j === 0 && (vertical ? x : z) * s < 0) {
            this.sign(
              pos(2.6, level + 1.64, s * 1.405),
              3.58,
              1.12,
              a + (s === -1 ? PI : 0),
              this.relayMap ? 'R E L A Y' : 'T I D E',
              this.relayMap ? 'TRANSIT   /   TERMINAL' : 'PORT   LOGISTICS',
              band,
              '#f7edd7',
              '#fff7d2'
            )
            this.sign(
              pos(-4.52, 1.92, s * 1.406),
              1.33,
              0.53,
              a + (s === -1 ? PI : 0),
              'BTU  ' + code,
              'MAX   24 T',
              '#d7cda5',
              '#1b2d34'
            )
            bar(-3.83, 0.22, s * 1.415, 2.66, 0.13, 0.035, yellow)
            bar(-1.85, 0.22, s * 1.415, 0.83, 0.13, 0.035, white)
          }
        }
      }
      if (!this.relayMap && vertical && z > 25) {
        this.sign(
          pos(-5.86, 1.62, 0),
          2.1,
          1.05,
          0,
          x < 0 ? '西货场' : '修理库',
          x < 0 ? 'WEST   /   01' : 'EAST   /   02',
          '#132f3c',
          '#f5f2dc',
          x < 0 ? '#ffc664' : '#66dfe7'
        )
      }
      if (this.relayMap && !vertical && Math.abs(z) === 44) {
        const facing = z > 0 ? 1 : -1
        const west = x * facing < -14
        const east = x * facing > 14
        const location = west
          ? z > 0
            ? '南岸机库'
            : '北部电站'
          : east
            ? z > 0
              ? '东侧货场'
              : '西侧船台'
            : '中继广场'
        const english = west
          ? z > 0
            ? 'HANGAR'
            : 'POWER'
          : east
            ? z > 0
              ? 'CARGO'
              : 'DRY DOCK'
            : 'RELAY PLAZA'
        const elevation = west || east ? 1.61 : 3.68
        this.sign(
          [x + facing * (east ? -2.25 : 2.15), elevation, z + 1.46 * facing],
          4.85,
          1.51,
          facing === 1 ? 0 : PI,
          location,
          '↑    ' + english + '    ↑',
          '#163842',
          '#f7efd9',
          '#f5b12d'
        )
      }
    } else if (kind === 'shed' || kind === 'tower') {
      const high = kind === 'tower',
        front = z > 15 ? -1 : 1,
        side = x < 0 ? 1 : -1
      b.box(x, h / 2, z, w, h, d, high ? 0xe1e3dc : 0xd8e5e5, high ? 'stone' : 'cladding')
      b.box(x, 0.5, z, w + 0.22, 1, d + 0.22, 0x495762, 'metal')
      b.box(x, h - 0.12, z, w + 0.65, 0.34, d + 0.64, steel)
      b.box(x, h - 1.5, z, w + 0.12, high ? 1 : 0.61, d + 0.12, high ? orange : 0x926546)
      for (const i of [-1, 1]) {
        for (const j of [-1, 1]) b.box(x + i * w * 0.49, h * 0.49, z + j * d * 0.49, 0.33, h, 0.38, 0x424f55)
        for (let k = 1; k < w - 1; k += 1.65) {
          b.box(x - w / 2 + k, h - 2.64, z + i * (d / 2 + 0.061), 1.41, 1.07, 0.12, 0x284555, 'glass')
          b.box(x - w / 2 + k, h - 2.04, z + i * (d / 2 + 0.09), 1.54, 0.1, 0.21, dark)
        }
        for (let k = 1; k < d - 1; k += 1.69) {
          b.box(x + i * (w / 2 + 0.064), h - 2.69, z - d / 2 + k, 0.15, 1.11, 1.46, 0x354b59, 'glass')
          b.box(x + i * (w / 2 + 0.09), h - 2.04, z - d / 2 + k, 0.22, 0.1, 1.56, dark)
        }
      }
      if (high) {
        for (const level of [4.6, 8.7]) {
          b.box(x, level, z, w + 0.42, 0.24, d + 0.42, steel)
          for (const s of [-1, 1])
            for (let i = -3; i <= 3; i += 2) {
              b.box(x + i, level - 1.15, z + s * 5.09, 1.48, 1.49, 0.2, 0x284250, 'glass')
              b.box(x + s * 5.09, level - 1.15, z + i, 0.2, 1.49, 1.48, 0x284250, 'glass')
            }
        }
        b.box(x, h + 1.7, z, 7.2, 3, 7.2, 0x234453, 'glass')
        for (let i = -3.55; i <= 3.56; i += 1.775)
          for (const s of [-1, 1]) {
            b.box(x + i, h + 1.7, z + 3.62 * s, 0.14, 3, 0.12, 0x879099)
            b.box(x + 3.62 * s, h + 1.7, z + i, 0.12, 3, 0.14, 0x879099)
          }
        b.box(x, h + 3.35, z, 9, 0.42, 9, 0xeacfb5)
        b.box(x, h + 3.69, z, 8.64, 0.38, 8.64, orange)
        for (const [dx, dz, len] of [
          [0, 0, 8],
          [2.8, 2.8, 4],
          [-3, -2.8, 3],
        ]) {
          b.tube(x + dx, h + 3.8 + len / 2, z + dz, 0.085, len, steel)
          b.tube(x + dx, h + 3.8 + len, z + dz, 0.115, 0.27, 0xff4542, 'lit')
        }
        b.tube(x, h + 8, z, 0.95, 0.32, white)
        const title = this.relayMap ? (z > 0 ? '南区中继' : '北区中继') : '调度塔'
        const label = this.relayMap ? (z > 0 ? 'SOUTH RELAY' : 'NORTH RELAY') : 'CONTROL  03'
        for (const s of [-1, 1]) {
          this.sign(
            [x, h - 1.49, z + 5.096 * s],
            5.3,
            0.91,
            s > 0 ? 0 : PI,
            label,
            '',
            this.relayMap ? '#1d5461' : '#b43f1e'
          )
        }
        b.box(x + side * 5.17, 5.74, z, 0.18, 1.86, 5.64, steel)
        this.sign(
          [x + side * 5.27, 5.74, z],
          5.48,
          1.74,
          side * HALF,
          title,
          label,
          '#173240',
          '#fff5d8',
          '#ffb739'
        )
        b.box(x, 1.99, z + front * 5.15, 1.86, 3.99, 0.16, 0x303b44, 'metal')
        b.box(x, 1.68, z + front * 5.24, 1.48, 3.37, 0.04, 0x677580, 'cladding')
        b.box(x, 2.5, z + front * 5.27, 1.13, 0.51, 0.05, 0x2a4557, 'glass')
        b.box(x, 3.79, z + front * 5.25, 0.9, 0.09, 0.02, 0xfdf4cb, 'lit')
      } else {
        const sx = x + side * (w * 0.5 + 0.13)
        b.box(sx, 1.69, z, 0.24, 3.41, 5, 0x47525c, 'metal')
        for (let i = 0; i < 11; i++) b.box(sx + side * 0.14, 0.19 + i * 0.28, z, 0.07, 0.059, 4.8, 0x758591)
        b.box(sx, 3.5, z, 0.84, 0.22, 5.38, steel)
        b.box(sx + side * 0.38, 3.43, z, 0.06, 0.14, 4.6, 0xffe5aa, 'lit')
        for (const s of [-1, 1]) {
          b.box(sx, 1.67, z + s * 2.57, 0.22, 3.34, 0.2, yellow)
          for (let j = 0; j < 4; j++)
            b.box(sx + side * 0.115, 0.41 + j * 0.46, z + s * 2.57, 0.033, 0.21, 0.2, dark)
        }
        const [title, name] = this.shedName(x, z)
        this.sign(
          [x, 1.75, z + front * (d * 0.5 + 0.142)],
          Math.min(5.55, w * 0.6),
          1.73,
          front > 0 ? 0 : PI,
          title,
          name,
          '#1a3441',
          '#ffefcf',
          this.relayMap ? '#4cd8ea' : '#f1a22a'
        )
        this.sign(
          [sx + side * 0.187, 1.64, z],
          2.84,
          0.94,
          side * HALF,
          title,
          name,
          '#1a3441',
          '#ffefcf',
          this.relayMap ? '#4cd8ea' : '#f1a22a'
        )
        b.box(x - 1.7, h + 0.68, z, 3.55, 1.25, 2.7, 0x80919a, 'metal')
        for (const dz of [-1, 1])
          for (let i = 0; i < 5; i++)
            b.box(x - 1.7, h + 0.28 + i * 0.18, z + dz * 1.36, 2.97, 0.082, 0.055, steel)
      }
    } else if (kind === 'block') {
      const vertical = d > w,
        yaw = vertical ? HALF : 0,
        length = Math.max(w, d),
        depth = Math.min(w, d)
      b.box(x, h * 0.5, z, length, h, depth * 0.74, 0xf8f8ff, 'concrete', yaw)
      b.box(x, 0.16, z, length, 0.32, depth, 0xcdd3db, 'concrete', yaw)
      b.box(x, h - 0.15, z, length, 0.18, depth * 0.76, 0xe5b242, 'flat', yaw)
      for (let k = -length / 2 + 0.23; k < length / 2 - 0.09; k += 0.53)
        b.part(
          'box',
          [x + (vertical ? 0 : k), h - 0.15, z - (vertical ? k : 0)],
          [0.22, 0.21, depth * 0.78],
          dark,
          'flat',
          [0, yaw, -0.52]
        )
    } else if (kind === 'pallet') {
      b.box(x, h * 0.5, z, w * 0.95, h * 0.95, d * 0.95, 0xfaf5eb, 'wood')
      for (const s of [-1, 1]) {
        b.box(x, h * 0.5, z + s * 0.33 * d, w, h, 0.11, steel)
        b.box(x + s * 0.33 * w, h * 0.5, z, 0.11, h, d, steel)
        b.box(x, h * 0.5 + s * 0.39 * h, z, w, 0.14, d, 0xe0dcd4, 'wood')
        b.part('box', [x + s * (w * 0.477), h * 0.5, z], [0.06, 0.145, d * 0.8], 0x957551, 'flat', [
          Math.atan2(h * 0.67, d * 0.8),
          0,
          0,
        ])
        this.sign(
          [x, h * 0.54, z + s * d * 0.48],
          w * 0.44,
          h * 0.32,
          s > 0 ? 0 : PI,
          '//  B T',
          '',
          '#443d31',
          '#ffdf9e'
        )
      }
    } else if (kind === 'tank') {
      b.tube(x, h * 0.5, z, w * 0.5, h, 0xe8e8db, 'stone')
      for (const l of [0.7, 2.9, h - 0.55]) b.tube(x, l, z, w * 0.5 + 0.035, 0.24, steel)
      b.tube(x, h - 0.98, z, w * 0.5 + 0.033, 0.48, orange)
      b.tube(x, h + 0.22, z, w * 0.26, 0.57, dark)
      b.tube(x, h + 0.66, z, 0.66, 0.5, steel)
    } else {
      b.box(x, h / 2, z, w * 0.64, h, d * 0.65, orange, 'metal')
      b.box(x, 0.58, z, w, 1.14, d, steel)
      b.box(x, 1.38, z, w * 0.7, 0.44, d * 0.7, yellow)
      for (let k = 0; k < 4; k++) b.box(x, 2.38 + k * 1.6, z, w * 0.76, 0.12, d * 0.76, 0x9c4e2c)
    }
  }
  private shedName(x: number, z: number) {
    if (this.relayMap) {
      if (Math.abs(z) > 40)
        return z > 0 ? ['南岸机库', 'HANGAR   /   SOUTH'] : ['北部电站', 'POWER   /   NORTH']
      return x < 0 ? ['西侧船台', 'WEST   /   DOCK'] : ['东侧货场', 'EAST   /   CARGO']
    }
    if (z > 0) return x < 0 ? ['西货场', 'WEST   /   CARGO'] : ['修理库', 'REPAIR   /   EAST']
    return x < 0 ? ['机务区', 'MAINTENANCE'] : ['东货场', 'EAST   /   CARGO']
  }
  private bridge() {
    const b = this.parts
    for (const z of [11, 17]) {
      b.box(0, 8.61, z, 18, 0.85, 1.3, orange, 'metal')
      b.box(0, 9.18, z, 18.2, 0.29, 1.5, steel)
      for (let i = -8; i < 8; i += 2) {
        b.beam([i, 8.31, z + 0.66], [i + 1, 9.09, z + 0.66], 0.135, 0x963820)
        b.beam([i + 1, 9.09, z + 0.66], [i + 2, 8.31, z + 0.66], 0.135, 0x963820)
      }
      for (const s of [-1, 1]) {
        b.beam([7.73 * s, 5.2, z], [4.6 * s, 8.42, z], 0.43, orange)
        b.box(4.5 * s, 7.96, z, 1.6, 0.2, 0.41, dark)
        b.box(4.5 * s, 7.85, z, 1.26, 0.081, 0.35, 0xffefbb, 'lit')
        b.box(s * 7.8, 4.53, z + 0.65, 1.1, 0.34, 0.12, white)
        b.box(s * 7.8, 4.08, z + 0.65, 1.1, 0.18, 0.12, white)
        b.box(s * 7.8, 3, z + 0.69, 0.94, 1.68, 0.1, steel)
        this.sign(
          [s * 7.8, 3, z + 0.747],
          0.79,
          1.5,
          0,
          s > 0 ? 'E' : 'W',
          '0' + (s > 0 ? 2 : 1),
          '#172c33',
          '#ffe5a5'
        )
        b.box(s * 7.8, 9.6, z, 0.67, 0.56, 0.5, dark)
        b.box(s * 7.8, 9.61, z + 0.26, 0.55, 0.32, 0.02, 0xffbc52, 'lit')
        b.box(0, 10.06, z + s * 0.62, 18, 0.082, 0.055, yellow)
        b.box(0, 9.68, z + s * 0.62, 18, 0.04, 0.055, yellow)
        for (let k = -9; k <= 9; k += 1.5) b.box(k, 9.69, z + s * 0.62, 0.054, 0.83, 0.055, steel)
      }
    }
    for (const s of [-1, 1]) {
      b.box(7.8 * s, 8.7, 14, 1, 0.8, 6, orange)
      b.beam([s * 7.8, 5, 11], [s * 7.8, 8.53, 14], 0.3, orange)
      b.beam([s * 7.8, 5, 17], [s * 7.8, 8.53, 14], 0.3, orange)
      for (let i = 0; i < 3; i++)
        b.beam([s * 8.15, 9 + i * 0.25, 17], [s * 15.82, 10 + i * 0.25, 39.9], 0.034, dark)
      b.tube(s * 15.82, 5.45, 39.9, 0.109, 10.9, steel)
    }
    b.box(0, 8.32, 17.75, 6.7, 2.16, 0.32, steel)
    b.box(0, 7.29, 17.92, 6.63, 0.07, 0.06, 0x91eae9, 'lit')
    this.sign(
      [0, 8.32, 17.93],
      6.45,
      1.96,
      0,
      '北岸码头',
      '↑     NORTH  QUAY    /    07     ↑',
      '#113649',
      '#fbf8e7',
      '#6ce5de'
    )
    this.sign([0, 8.59, 10.32], 4.9, 1.38, PI, '南堤入口', 'SOUTH  /  02', '#293946', '#f5e8ce', '#f1a746')
  }
  private breakwater() {
    // The lighthouse is a compass landmark, not an active exit marker.
    const b = this.parts,
      x = 1.2,
      z = -54
    b.tube(x, -0.4, z, 7, 4.2, 0x4b575e, 'concrete')
    b.tube(x, 1.8, z, 6.8, 0.46, 0x989b95)
    for (let i = 0; i < 5; i++) {
      b.tube(x, 3.5 + i * 3, z, 2.9 - i * 0.18, 3.02, i % 2 ? 0xfb5c2d : 0xf1f0d8)
      b.tube(x, 4.93 + i * 3, z, 2.97 - i * 0.18, 0.15, steel)
      b.box(x, 3.45 + i * 3, z + 2.83 - i * 0.18, 0.51, 1.32, 0.24, 0x213e4d)
    }
    b.tube(x, 17.2, z, 3.26, 0.72, steel)
    b.tube(x, 17.59, z, 3.36, 0.12, white)
    b.tube(x, 18.95, z, 1.74, 2.66, 0xffe6a2, 'lit')
    b.tube(x, 20.4, z, 2.32, 0.38, 0xe54921)
    b.tube(x, 20.85, z, 1.53, 0.61, 0xd75021)
    b.tube(x, 21.2, z, 0.84, 0.34, orange)
    b.tube(x, 22.55, z, 0.09, 2.6, steel)
    b.tube(x, 23.89, z, 0.18, 0.24, 0xff4735, 'lit')
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6
      b.box(x + 1.74 * Math.cos(a), 18.93, z + 1.74 * Math.sin(a), 0.15, 2.74, 0.15, steel)
      const u = x + 3.08 * Math.cos(a),
        v = z + 3.08 * Math.sin(a)
      b.box(u, 18.16, v, 0.1, 1.11, 0.1, steel)
      b.beam(
        [u, 18.68, v],
        [x + 3.08 * Math.cos(a + PI / 6), 18.68, z + 3.08 * Math.sin(a + PI / 6)],
        0.1,
        steel
      )
    }
    for (const s of [-1, 1]) {
      b.box(s * 5.48, 3.05, -40.48, 0.67, 6.16, 0.76, steel)
      b.beam([s * 5.48, 4.05, -40.48], [s * 3.81, 6, -40.48], 0.25, orange)
      b.box(s * 5.48, 6.58, -40.48, 0.39, 0.26, 0.31, 0xffb435, 'lit')
      for (let i = 0; i < 4; i++) b.box(s * 5.48, 2.11 + i * 0.48, -40.48, 0.69, 0.17, 0.77, yellow)
    }
    b.box(0, 6.1, -40.48, 12.32, 0.53, 0.8, orange)
    b.box(0, 6, -40, 5.31, 1.95, 0.25, steel)
    this.sign(
      [0, 6, -39.84],
      5.1,
      1.67,
      0,
      '北岸码头',
      'NORTH   QUAY   /   07',
      '#173b48',
      '#fcf5dd',
      '#64d4ce'
    )
  }
  private relay() {
    const b = this.parts
    this.skyway()
    for (const sign of [1, -1]) {
      const x = sign * 39,
        z = -sign * 48
      b.tube(x, 8, z, 5.3, 3.7, 0x778992, 'stone')
      b.tube(x, 9.6, z, 5.7, 0.43, orange)
      // The geometry is non-indexed. Baking the normal of each triangle avoids
      // fragment derivatives on WebGL 1 Android drivers without smoothing the facets.
      const facets = new T.IcosahedronGeometry(5.1, 2)
      facets.computeVertexNormals()
      const dome = new T.Mesh(facets, new T.MeshPhongMaterial({ color: 0xe8e5d9, specular: 0x9caeaf }))
      dome.position.set(x, 11.5, z)
      dome.castShadow = true
      this.group.add(dome)
      b.tube(x, 10.1, z, 5.1, 0.44, steel)
      const tx = -sign * 39,
        tz = -sign * 16
      for (const j of [-1, 1])
        for (const i of [-1, 1]) {
          b.beam([tx + j * 2, 5, tz + i * 2], [tx + j * 0.6, 21, tz + i * 0.6], 0.24, orange)
          for (let k = 0; k < 5; k++) {
            const a = 2 - k * 0.28,
              adj = a - 0.28
            b.beam(
              [tx + j * a, 5 + k * 3.2, tz + i * a],
              [tx - j * adj, 8.2 + k * 3.2, tz + i * adj],
              0.095,
              white
            )
          }
        }
      for (const h of [12, 16, 20]) {
        b.box(tx, h, tz, 3.2, 0.27, 3.2, steel)
        b.tube(tx, h + 0.47, tz, 1.13, 0.59, orange)
      }
      b.tube(tx, 22.5, tz, 0.13, 5, steel)
      b.tube(tx, 25, tz, 0.22, 0.35, 0xff402c, 'lit')
      b.box(sign * 12.8, 5.74, sign * 34.88, 5.96, 1.86, 0.19, steel)
      this.sign(
        [sign * 12.8, 5.74, sign * 34.99],
        5.71,
        1.74,
        sign === 1 ? 0 : PI,
        sign === 1 ? '南部枢纽' : '北部枢纽',
        sign === 1 ? 'SOUTH  HUB' : 'NORTH  HUB',
        '#173342',
        '#fff1cf',
        '#f3bb4d'
      )
    }
    for (const s of [-1, 1]) {
      const x = -s * 7.5,
        z = s * 42.53
      this.sign([x, 3.64, z], 6.61, 1.56, s > 0 ? PI : 0, 'H U B   /   02', 'BREAKTIDE     TRANSIT', '#37424b')
    }
  }
  private skyway() {
    // Sensor bridge anchored to the two existing roofs. All structural
    // members stay above the playable space, even in the centre lane.
    const b = this.parts
    const angle = -Math.atan(0.5)
    const tx = Math.cos(angle),
      tz = -Math.sin(angle)
    const point = (along: number, up: number, side: number): Vec => [
      along * tx - side * tz,
      up,
      along * tz + side * tx,
    ]
    const deck = (
      up: number,
      side: number,
      w: number,
      h: number,
      d: number,
      color: number,
      mat: 'flat' | 'lit' = 'flat'
    ) => b.box(...point(0, up, side), w, h, d, color, mat, angle)
    deck(9.6, 0, 45, 0.31, 2.25, steel)
    deck(11.5, 0, 45, 0.29, 2.38, 0xea972f)
    deck(10.42, 0, 44, 1.66, 1.55, 0x344e60)
    for (const sign of [-1, 1]) {
      deck(11.06, sign * 0.8, 44, 0.13, 0.08, 0x89e6ff, 'lit')
      deck(9.88, sign * 1.1, 45, 0.23, 0.15, 0xdb8133)
      deck(12.31, sign * 1, 44, 0.081, 0.09, yellow)
      const pane = point(9.8 * sign, 10.46, 1.19 * sign)
      this.sign(
        pane,
        6.4,
        1.39,
        angle + (sign === 1 ? 0 : PI),
        '中继广场',
        'RELAY    /    PLAZA',
        '#193a48',
        '#ffeac3',
        '#63d1e2'
      )
      for (let i = -22; i < 22; i += 2) {
        const z = 1.018 * sign
        b.beam(point(i, 9.88, z), point(i + 1, 11.44, z), 0.15, 0xc4cbca)
        b.beam(point(i + 1, 11.44, z), point(i + 2, 9.88, z), 0.15, 0xc4cbca)
        b.box(...point(i, 11.93, z), 0.074, 0.8, 0.074, steel)
      }
      for (const side of [-1, 1]) {
        b.box(...point(sign * 21, 7.56, side * 0.83), 0.62, 3.78, 0.64, steel, 'flat', angle)
        b.beam(point(21 * sign, 6.23, side * 0.83), point(17 * sign, 9.5, side * 0.83), 0.39, orange)
      }
      b.box(...point(21.3 * sign, 11.52, 0), 2.36, 0.6, 3.4, steel, 'flat', angle)
      b.box(...point(21 * sign, 14, 0), 0.55, 4.6, 0.55, 0xeda234, 'flat', angle)
      b.beam(point(21 * sign, 16, 0), point(1.4 * sign, 15, 0), 0.085, steel)
      b.beam(point(21 * sign, 16, 0), point(16 * sign, 11.8, 0), 0.085, steel)
    }
    b.tube(0, 16.2, 0, 0.89, 9.26, steel)
    for (const y of [15, 18, 21]) {
      b.tube(0, y, 0, 1.43, 0.65, 0xd8d6cc)
      b.tube(0, y + 0.38, 0, 1.32, 0.15, 0x9dedff, 'lit')
    }
    b.tube(0, 23.3, 0, 0.11, 4.7, steel)
    b.tube(0, 25.59, 0, 0.24, 0.37, 0xff4a35, 'lit')
    for (const sign of [-1, 1]) {
      b.box(sign * 0.84, 9.04, 0, 0.12, 1.52, 0.17, steel)
      b.box(0, 8, sign * 1.39, 4.04, 2.11, 0.12, steel)
      this.sign(
        [0, 8, 1.46 * sign],
        3.91,
        1.96,
        sign > 0 ? 0 : PI,
        'B',
        'RELAY   PLAZA',
        '#163949',
        '#fff9dd',
        '#79eafa'
      )
    }
    b.box(0, 8.15, 0, 3.92, 1.75, 2.7, steel)
    for (const sign of [-1, 1])
      this.sign(
        [1.97 * sign, 8.15, 0],
        2.68,
        1.7,
        sign * HALF,
        'B',
        'RELAY   PLAZA',
        '#163949',
        '#fff9dd',
        '#79eafa'
      )
    b.box(0, 7.13, 0, 3.9, 0.14, 2.74, 0x9eeaff, 'lit')
  }
  private perimeter(hw: number, hd: number) {
    const b = this.parts
    for (const sign of [-1, 1]) {
      for (let i = 2 - hd; i <= hd - 2; i += 4) {
        const x = (hw - 0.15) * sign
        b.tube(x, 0.59, i, 0.094, 1.15, 0x394c58)
        b.tube(x, 0.97, i, 0.099, 0.19, yellow)
        if (i % 12 === 2) {
          b.tube(x, 4.8, i, 0.092, 9.6, steel)
          b.box(x, 9.53, i, 0.78, 0.41, 2.35, steel)
          b.box(x - sign * 0.42, 9.5, i, 0.13, 0.33, 2.17, 0xfef1cb, 'lit')
        }
      }
      for (let i = 2 - hw; i <= hw - 2; i += 4) {
        b.tube(i, 0.56, sign * (hd - 0.15), 0.088, 1.12, steel)
        b.tube(i, 0.94, sign * (hd - 0.15), 0.091, 0.18, yellow)
      }
      for (const y of [0.54, 1.08]) {
        b.box(sign * (hw - 0.15), y, 0, 0.074, 0.064, hd * 2, steel)
        b.box(0, y, sign * (hd - 0.15), hw * 2, 0.064, 0.074, steel)
      }
    }
  }
  private crane(x: number, z: number, k: number) {
    const b = this.parts
    const p = (a: number, y: number, c: number): Vec => [x + a * k, y * k, z + c * k]
    const beam = (a: Vec, t: Vec, w: number, col = orange) => b.beam(p(...a), p(...t), w * k, col)
    const body = (a: number, y: number, d: number, w: number, h: number, l: number, col: number) =>
      b.box(...p(a, y, d), w * k, h * k, l * k, col)
    body(0, -1, 0, 18, 2, 12, steel)
    for (const s of [-1, 1]) {
      for (const f of [-1, 1]) {
        beam([s * 6, 0, f * 4], [s * 3.5, 16, f * 3], 0.96)
        body(s * 6, 1, f * 4, 2, 2.1, 2.4, dark)
        beam([s * 3.5, 16, f * 3], [0, 24, f * 0.84], 0.44)
      }
      beam([s * 5.3, 6.8, 3.5], [0, 15.7, 3.2], 0.42)
      beam([s * 5.3, 6.8, -3.5], [0, 15.7, -3.2], 0.42)
      body(5.5, 16.5, s * 2.2, 41, 0.81, 0.52, orange)
      body(5.5, 17.6, s * 2.2, 41, 0.17, 0.18, steel)
      for (let i = 0; i < 19; i++) {
        const a = -14 + i * 2.17
        beam([a, 16.7, s * 2.2], [a + 1.03, 17.64, s * 2.2], 0.12)
        beam([a + 1.03, 17.64, s * 2.2], [a + 2.17, 16.7, s * 2.2], 0.12)
      }
      for (const bx of [-14, 13, 25.4]) beam([0, 24, s * 0.7], [bx, 16.68, s * 2.2], 0.075, steel)
      for (const bx of [18.15, 19.9]) beam([bx, 16.7, s * 1.12], [bx, 10.4, s * 0.42], 0.051, dark)
    }
    body(19.1, 10.3, 0, 3, 0.54, 1.6, yellow)
    body(0, 24, 0, 3.2, 1.2, 3.15, orange)
    body(-8, 17.64, 0, 6, 2.24, 6, white)
    body(-8, 17.9, 3.05, 5.7, 0.96, 0.12, 0x1a3647)
    body(5, 15.78, 0, 41, 0.34, 5, dark)
  }
  private ship(x: number, z: number, k: number) {
    const b = this.parts
    b.box(x, 0.35, z, 57 * k, 3.3 * k, 10 * k, 0x202c34)
    b.box(x, 0, z, 57.5 * k, 1.08, 10.3 * k, 0xa43324)
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 1 + (i % 3); j++)
        b.box(
          x + (-16 + i * 9.1) * k,
          3.6 * k + j * 2.39 * k,
          z,
          8.9 * k,
          2.36 * k,
          8 * k,
          0xb6b7b0,
          (i + j) % 2 ? 'red' : 'blue'
        )
    b.box(x - 23 * k, 6.1 * k, z, 5 * k, 7.4 * k, 6 * k, 0xdfdbca)
    b.box(x - 23 * k, 10 * k, z, 6 * k, 1.5 * k, 8 * k, steel)
    b.tube(x - 23 * k, 12 * k, z, 0.17, 6 * k, steel)
  }
  private horizon() {
    const rng = seeded(351),
      b = this.parts
    for (let i = 0; i < 68; i++) {
      const a = rng() * PI * 2,
        r = 78 + rng() * 49
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r
      const h = 3 + rng() * 12,
        w = 4 + rng() * 10,
        d = 7 + rng() * 13
      b.box(x, -1.22, z, w + 3, 0.97, d + 3, 0x334959)
      b.box(x, h / 2 - 1.1, z, w, h, d, 0x728691)
      if (i % 2 === 0) b.box(x, h - 0.9, z, w + 0.53, 0.42, d + 0.53, 0x485665)
      if (i % 3 === 0) b.box(x, h * 0.67, z, w + 0.2, 1.4, d + 0.2, 0x1a3443)
      if (i % 4 === 0) {
        b.tube(x, h * 0.69, z, 1, h * 1.5, 0x6e7e85)
        b.tube(x, h * 1.36, z, 1.01, 1.2, 0x9b6256)
      }
    }
  }
  update(x: number, z: number, time: number, stations?: readonly { used: boolean }[]) {
    this.sky.position.set(x, -18, z)
    for (let i = 0; i < this.stations.length; i++) {
      const { marker: m, ring } = this.stations[i]
      const used = stations?.[i]?.used
      const d2 = (m.position.x - x) ** 2 + (m.position.z - z) ** 2
      m.position.y = 0.78 + 0.056 * Math.sin(2.8 * time + m.position.x)
      m.visible = d2 > 0.7 && !used
      ring.opacity = used ? 0.19 : 1
    }
    const water = this.sea.material as T.MeshPhongMaterial
    if (water.map) water.map.offset.set(time * 0.013, time * 0.009)
  }
}
