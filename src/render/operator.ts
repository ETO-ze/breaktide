import * as T from 'three'
import { operators, type Loadout, type Role } from '../game/catalog'
import { HALF, shadowMat, type Vec } from './geometry'
import { sculptHead } from './operator-head'
import { Sculpt, OperatorPaint, ink, strap, graphite, edge, snow, dark, copper, alloy } from './operator-mesh'
import { uniforms } from './uniform'

const sides = [-1, 1]
const team = 0x77d7fb
const signal = new Map([
  ['echo', 0xc5ef5c],
  ['flux', 0xff9234],
  ['tide', 0x3aeeff],
])
type Costume = ReturnType<typeof costume>
function costume(role: Role, kit: Loadout) {
  const [coat, lining, pants, accent] = uniforms[role]
  const heavy = kit.suit === 'shell' || role === 'warden' || role === 'bolt'
  const support = role === 'pilot' || role === 'mender'
  const armor = kit.suit === 'seal' ? 0x326068 : kit.suit === 'shell' ? 0x485c63 : heavy ? 0x364957 : 0x303e46
  return { role, kit, heavy, support, coat, lining, pants, accent, armor }
}
function mark(s: Sculpt, at: Vec, positive: boolean, size = 1) {
  const [x, y, z] = at,
    tone = positive ? snow : copper
  s.plate([x, y, z], [70 * size, 17 * size, 6], tone)
  s.plate([x, y, z], [17 * size, 70 * size, 7], tone)
}
function torso(s: Sculpt, c: Costume) {
  const { support, heavy, armor, coat, lining, accent, role, kit } = c
  const insulated = kit.suit !== 'weave'
  // Waist at y = 0. Chest and shoulders move with the breathing bone.
  s.hull(
    [0, 0, 0],
    [
      [5, 5, 6],
      [14, 181, 132],
      [36, 199, 146],
      [50, 190, 133],
      [74, 186, 137],
      [84, 194, 137],
      [98, 188, 135],
      [151, 167, 118],
      [215, 177, 128],
      [334, 207, 155, 6],
      [410, 231, 147, 4],
      [452, 238, 138],
      [488, 203, 115],
      [520, 102, 79],
      [534, 12, 19],
    ],
    coat
  )
  s.hull(
    [0, 0, 0],
    [
      [150, 1, 1],
      [155, 181, 135],
      [204, 187, 146],
      [370, 217, 160],
      [443, 199, 141],
      [460, 1, 1],
    ],
    armor,
    'panel',
    0.55
  )
  s.plate([0, 296, 140], [heavy ? 351 : 319, 245, 62], ink, undefined, 'cloth')
  s.plate([0, 337, 162], [heavy ? 332 : 311, 172, 57], armor)
  s.plate([0, 370, 189], [155, 51, 12], strap)
  s.label([0, 370, 196], 142, 44)
  for (const side of sides) {
    const x = side * 137
    const route: Vec[] = [
      [x - 5 * side, 287, 179],
      [x + 14 * side, 391, 156],
      [x + 4 * side, 464, 114],
      [x, 511, 16],
      [x, 492, -74],
      [x, 409, -157],
    ]
    for (let j = 0; j < route.length - 1; j++) s.band(route[j], route[j + 1], 58, 22, ink, 'cloth')
    for (let i = 0; i < 3; i++)
      s.plate([x + side * 8, 380 - i * 30, 182 + i * 3], [46, 17, 9], edge, [-0.18, 0, 0])
    s.plate([x, 426, 148], [55, 44, 26], strap, [-0.47, 0, 0])
    s.plate([x, 431, 162], [42, 9, 8], accent, [-0.47, 0, 0])
    s.plate([side * 194, 251, 9], [54, 148, 189], insulated ? lining : strap)
    s.plate([side * 182, 159, 75], [57, 93, 118], ink)
    if (insulated) {
      s.plate([side * 196, 343, 42], [87, 101, 192], armor, [0.08, side * 0.18, side * 0.12])
      s.plate([side * 186, 272, 28], [90, 80, 190], lining)
      s.plate([side * 222, 315, 73], [19, 17, 92], team, undefined, 'led')
    }
  }
  for (let i = 0; i < 3; i++) {
    s.plate([0, 322 - 23 * i, 196], [228, 15, 13], ink)
    for (const x of [-78, -26, 26, 78]) s.bar([x, 322 - i * 23, 204], [29, 17, 6], graphite)
  }
  if (kit.vest === 'aid') {
    s.plate([0, 241, 211], [245, 136, 72], 0xac402d, undefined, 'cloth')
    s.plate([0, 257, 242], [242, 32, 16], 0x712e2a)
    mark(s, [0, 239, 253], true, 1.29)
  } else {
    const cell = kit.vest === 'cell'
    for (let i = -1; i <= 1; i++) {
      const x = i * 102
      s.plate([x, 220, 176], [96, 139, 84], cell ? edge : lining, [0, i * 0.05, 0], cell ? 'panel' : 'cloth')
      s.plate([x, 260, 213], [93, 50, 34], strap, [-0.08, i * 0.05, 0])
      s.plate([x, 220, 220], [27, 119, 11], ink)
      s.plate(
        [x, 224, 230],
        [cell ? 47 : 26, cell ? 37 : 17, 12],
        cell ? 0xbbea61 : alloy,
        undefined,
        cell ? 'led' : 'panel'
      )
      if (cell) for (let j = 0; j < 3; j++) s.bar([x, 257 + j * 8, 232], [62, 5, 4], graphite)
    }
  }
  // Paired rescue beacon and a different collar shape for each profession.
  if (support) {
    s.plate([149, 353, 206], [77, 91, 36], 0x984832)
    mark(s, [149, 353, 226], true, 0.79)
  } else if (role === 'vanguard' || role === 'kite') {
    s.plate([152, 357, 197], [73, 105, 39], ink)
    s.disc([152, 370, 224], 24, 23, edge)
    s.disc([152, 370, 238], 17, 9, accent, 0, 'led')
    s.plate([152, 326, 222], [54, 12, 9], edge)
  }
  if (heavy) {
    for (const j of sides) {
      s.disc([j * 108, 436, 145], 32, 43, graphite)
      s.disc([j * 108, 436, 169], 23, 12, ink)
      s.disc([j * 108, 436, 177], 15, 8, role === 'bolt' ? 0xf6b84d : team, 0, 'led')
    }
  }
  s.hull(
    [0, 0, 0],
    [
      [446, 10, 12],
      [478, 104, 92],
      [562, 85, 87],
      [609, 69, 73],
      [612, 1, 1],
    ],
    ink
  )
  const wrapped = role === 'kite' || role === 'drift' || role === 'vanguard' || heavy
  if (wrapped) {
    s.hull(
      [0, 0, 0],
      [
        [398, 1, 1],
        [412, 117, 108, 31],
        [431, 149, 134, 18],
        [443, 142, 131, 18],
        [454, 161, 145, 13],
        [500, 154, 137, 17],
        [523, 161, 146, 9],
        [549, 145, 148],
        [563, 133, 123],
        [567, 1, 1],
      ],
      lining
    )
    s.tube(
      [
        [-143, 482, -8],
        [-117, 480, 118],
        [9, 455, 161],
        [117, 502, 107],
        [146, 508, 6],
      ],
      17,
      coat,
      'cloth',
      23
    )
    s.tube(
      [
        [-139, 540, 24],
        [-112, 520, 110],
        [2, 509, 156],
        [94, 507, 113],
        [139, 531, 0],
      ],
      11,
      lining,
      'cloth',
      25
    )
  } else {
    s.hull(
      [0, 0, 0],
      [
        [421, 1, 1],
        [423, 112, 163, 5],
        [494, 126, 132, 1],
        [569, 121, 112, -6],
        [571, 1, 1, -5],
      ],
      lining
    )
    for (const j of sides) {
      s.plate([j * 133, 499, -4], [54, 145, 241], lining, [-0.24, j * 0.19, j * 0.34], 'cloth')
      s.band([j * 63, 400, 136], [j * 146, 527, 92], 26, 25, accent)
      s.band([j * 76, 402, 147], [j * 154, 526, 102], 12, 12, ink)
    }
  }
}
function pack(s: Sculpt, c: Costume) {
  const { heavy, coat, armor, accent, kit, support, role } = c
  const cargo = kit.bag === 'cargo',
    travel = kit.bag === 'trail'
  const size = cargo ? 1.3 : travel ? 1.13 : 1
  const cloth = cargo ? 0x675740 : travel ? 0x415949 : coat
  const depth = (cargo ? 183 : travel ? 143 : 102) + (heavy ? 25 : 0)
  const z = -149 - depth
  s.plate([0, 296, -139 - depth / 2], [282 * size, 362 * size, depth + 55], cloth, undefined, 'cloth')
  s.plate([0, 298, z - 35], [259 * size, 335 * size, 41], ink)
  s.plate([0, 258, z - 59], [237 * size, 206 * size, 54], armor, undefined, 'cloth')
  s.plate([0, 379, z - 56], [234, 116, 64], graphite)
  s.label([0, 391, z - 90], 175, 51, Math.PI)
  s.plate([0, 352, z - 90], [159, 8, 6], team, undefined, 'led')
  if (support) mark(s, [0, 251, z - 91], true, 1.6)
  else if (heavy)
    for (let i = 0; i < 5; i++) s.plate([0, 310 - i * 25, z - 91], [143, 13, 16], i === 4 ? accent : ink)
  else for (const j of sides) s.plate([j * 57, 253, z - 86], [41, 136, 25], strap)
  for (const j of sides) {
    const x = j * 105 * size
    s.plate([x, 281, z - 92], [24, 296 * size, 9], dark)
    s.plate([x, 339, z - 103], [42, 44, 16], edge)
    s.plate([x, 342, z - 113], [28, 23, 12], ink)
    if (cargo || travel || heavy) {
      const width = j * 149 * size
      s.plate([width, 244, z + 29], [74, 199, 108], armor)
      s.plate([width, 311, z + 27], [82, 49, 112], cloth)
      s.plate([width, 282, z - 28], [24, 54, 12], strap)
    }
    if (role === 'ember' || role === 'bolt' || role === 'mender') {
      const x = j * 160
      s.band([x, 193, z + 9], [x, 464, z + 9], 69, 69, ink, 'panel', true)
      for (let i = 0; i < 3; i++)
        s.band(
          [x, 222 + i * 83, z + 9],
          [x, 238 + i * 83, z + 9],
          74,
          74,
          i === 2 ? accent : edge,
          'panel',
          true
        )
    }
  }
  if (cargo) {
    s.band([-211, 530, z + 28], [211, 530, z + 28], 124, 124, cloth, 'cloth', true)
    for (const j of sides) s.band([j * 131, 530, z + 28], [j * 157, 530, z + 28], 129, 129, ink, 'panel', true)
  }
  if (role === 'vanguard' || role === 'kite' || role === 'mender') {
    s.plate([137, 406, z - 26], [57, 171, 65], ink)
    s.band([137, 462, z - 26], [151, 703, z - 41], 8, 8, dark, 'panel', true)
    s.band([151, 674, z - 41], [151, 713, z - 41], 13, 13, accent, 'panel', true)
  }
}
function belt(s: Sculpt, c: Costume) {
  s.hull(
    [0, 0, 0],
    [
      [-84, 8, 8],
      [-68, 174, 118, -13],
      [14, 194, 142, -16],
      [98, 166, 118],
      [102, 1, 1],
    ],
    c.pants
  )
  s.hull(
    [0, 0, 0],
    [
      [27, 1, 1],
      [29, 211, 164],
      [98, 206, 163],
      [100, 1, 1],
    ],
    ink,
    'panel',
    0.73
  )
  s.plate([0, 61, 164], [96, 69, 27], edge)
  s.plate([0, 61, 180], [74, 47, 16], dark)
  s.plate([0, 61, 188], [49, 17, 8], graphite)
  for (const j of sides)
    for (const k of [-1, 1]) {
      s.plate([j * 164, 54, k * 81], [98, 121, 111], c.armor, [0, j * k * 0.64, 0])
      s.plate([j * 166, 82, k * 85], [107, 42, 121], strap, [0, j * k * 0.64, 0])
      s.plate([j * 202, 56, k * 124], [30, 49, 14], ink, [0, j * k * 0.64, 0])
    }
}
function leg(top: Sculpt, shin: Sculpt, boot: Sculpt, c: Costume, j: number) {
  const { coat, armor, pants, heavy } = c
  top.hull(
    [0, 0, 0],
    [
      [-461, 2, 2],
      [-445, 61, 78],
      [-399, 88, 100],
      [-344, 92, 112],
      [-327, 95, 118],
      [-306, 89, 109],
      [-261, 98, 116],
      [-175, 101, 119],
      [-96, 107, 125],
      [-62, 109, 124],
      [-14, 107, 124],
      [68, 75, 76],
      [71, 1, 1],
    ],
    pants
  )
  top.hull(
    [0, 0, 0],
    [
      [-207, 1, 1],
      [-205, 106, 124],
      [-164, 106, 125],
      [-162, 1, 1],
    ],
    ink,
    'panel'
  )
  top.plate([j * 109, -183, -3], [72, 172, 172], heavy ? armor : coat, [0.18, 0, 0], 'cloth')
  top.plate([j * 128, -135, 1], [52, 59, 183], strap, [0.18, 0, 0])
  top.plate([j * 152, -170, 4], [12, 72, 29], ink)
  top.plate([j * 156, -194, 3], [14, 24, 31], edge)
  top.tube(
    [
      [j * 66, -241, 82],
      [j * 34, -267, 103],
      [-j * 55, -283, 80],
    ],
    7,
    pants,
    'cloth'
  )
  shin.hull(
    [0, 0, 0],
    [
      [-401, 1, 1],
      [-395, 60, 73],
      [-309, 71, 87],
      [-285, 78, 96],
      [-260, 71, 87],
      [-212, 89, 102, -8],
      [-154, 93, 106, -11],
      [-107, 86, 99, -5],
      [-11, 79, 91],
      [49, 61, 78],
      [50, 1, 1],
    ],
    pants
  )
  shin.oval([0, 0, 2], [175, 178, 204], strap)
  shin.plate([0, -13, 95], [147, 174, 63], ink, [0.06, 0, 0])
  shin.plate([0, 3, 126], [121, 128, 36], armor)
  shin.plate([0, 0, 143], [104, 51, 17], graphite)
  shin.plate([0, -36, 143], [59, 5, 8], edge)
  for (const t of [-25, -147])
    shin.hull(
      [0, t, -9],
      [
        [-19, 1, 1],
        [-17, 94, 112],
        [16, 94, 112],
        [18, 1, 1],
      ],
      ink,
      'panel'
    )
  if (heavy) shin.plate([0, -192, 88], [134, 172, 42], armor, [0.13, 0, 0])
  shin.plate([0, -153, 108], [91, 15, 8], edge)
  shin.hull(
    [0, -325, 0],
    [
      [-64, 1, 1],
      [-63, 79, 95],
      [-7, 83, 106],
      [58, 90, 107],
      [62, 1, 1],
    ],
    ink,
    'panel'
  )
  boot.hull(
    [0, 0, 0],
    [
      [-102, 5, 5],
      [-99, 86, 164, 62],
      [-50, 87, 161, 64],
      [-17, 79, 135, 38],
      [6, 74, 108, 15],
      [55, 76, 88],
      [61, 4, 4],
    ],
    ink,
    'panel',
    0.68
  )
  boot.plate([0, -92, 64], [177, 32, 327], dark)
  boot.plate([0, -59, 171], [168, 54, 115], strap)
  for (let i = 0; i < 5; i++)
    boot.plate([0, 35 - i * 17, 95 + i * 9], [99, 9, 14], edge, [-0.21, 0, 0.09 * (i % 2 ? 1 : -1)])
  for (let i = 0; i < 8; i++) boot.bar([0, -102, -70 + i * 38], [174, 16, 22], dark)
}
function arm(upper: Sculpt, lower: Sculpt, c: Costume, j: number) {
  const { role, coat, armor, accent, heavy, kit } = c
  upper.hull(
    [0, 0, 0],
    [
      [-341, 1, 1],
      [-329, 59, 63],
      [-286, 76, 83],
      [-236, 69, 81],
      [-222, 78, 93],
      [-210, 76, 85],
      [-148, 83, 93],
      [-76, 86, 99],
      [-22, 99, 103],
      [33, 93, 93],
      [63, 71, 71],
      [86, 31, 41],
      [91, 1, 1],
    ],
    coat
  )
  upper.plate([j * 73, -49, 0], [68, 142, 158], ink, [0, 0, -j * 0.15])
  upper.plate([j * 99, -37, 0], [34, 132, 132], armor, [0, 0, -j * 0.15])
  upper.plate([j * 94, -95, 0], [39, 17, 138], team, [0, 0, -j * 0.15], 'led')
  for (const k of [-1, 0, 1]) upper.plate([j * 119, -27, k * 25], [8, 51, 14], accent, [0.41, 0, -j * 0.15])
  upper.hull(
    [0, -171, 0],
    [
      [-23, 1, 1],
      [-21, 85, 96],
      [21, 87, 98],
      [23, 1, 1],
    ],
    strap,
    'panel'
  )
  if (heavy || kit.suit !== 'weave') {
    upper.plate([j * 25, 28, 1], [198, 138, 235], armor, [0, 0, -j * 0.37])
    upper.plate([j * 36, 76, 1], [159, 52, 205], role === 'bolt' ? 0xe29a24 : graphite, [0, 0, -j * 0.37])
    upper.plate([j * 87, 43, 107], [38, 16, 10], accent, [0, 0, -j * 0.37])
  }
  lower.oval([0, -9, 0], [155, 152, 164], strap, undefined, 'cloth')
  lower.hull(
    [0, 0, 0],
    [
      [-267, 1, 1],
      [-252, 53, 56],
      [-205, 57, 65],
      [-184, 70, 72],
      [-142, 66, 75],
      [-90, 81, 87],
      [-36, 80, 83],
      [12, 76, 77],
      [28, 2, 2],
    ],
    coat
  )
  lower.plate([0, -4, -73], [131, 122, 49], ink)
  lower.plate([j * 55, -138, 11], [39, 167, 125], armor, [0, 0, -j * 0.1])
  for (let i = 0; i < 3; i++)
    lower.plate([j * 75, -95 - i * 28, 11], [9, 14, 99], i === 2 ? accent : ink, [0.18, 0, -j * 0.1])
  lower.hull(
    [0, -229, 0],
    [
      [-31, 1, 1],
      [-29, 65, 73],
      [30, 68, 74],
      [31, 1, 1],
    ],
    ink,
    'panel'
  )
  lower.plate([j * 54, -223, 8], [29, 53, 66], edge)
  lower.plate([j * 68, -223, 8], [9, 38, 52], dark)
  lower.plate([j * 73, -223, 9], [4, 19, 34], accent, undefined, 'led')
  lower.oval([0, -294, 5], [98, 146, 122], ink, undefined, 'cloth')
  lower.plate([j * 36, -315, 0], [38, 89, 98], strap)
  lower.oval([-j * 34, -294, 56], [59, 98, 38], ink, [0.17, 0, -j * 0.28])
  for (let k = 0; k < 4; k++) {
    const y = -353 + (k === 3 ? 18 : 0),
      z = 49 - k * 29
    lower.plate([j * 7, y, z], [54, 71, 27], ink, [0, 0, -j * 0.13])
    lower.plate([-j * 15, y - 29, z], [63, 31, 27], strap, [0, 0, j * 0.23])
    lower.oval([j * 44, y + 21, z], [11, 25, 24], graphite)
  }
  if (j === 1) {
    // A compact field reader, carried vertically from the right wrist.
    const lamp = signal.get(kit.device) || accent
    lower.plate([-29, -456, 12], [78, 221, 110], ink)
    lower.plate([-17, -470, 21], [86, 142, 126], armor)
    lower.plate([-17, -494, 83], [55, 47, 9], dark)
    lower.plate([-17, -494, 89], [43, 31, 5], lamp, undefined, 'led')
    for (let i = 0; i < 4; i++) lower.bar([28, -439 - i * 22, 12], [8, 9, 91], i === 0 ? lamp : ink)
    lower.plate([-17, -552, 16], [91, 42, 122], strap)
    lower.plate([-17, -578, 16], [66, 14, 97], lamp, undefined, 'led')
  }
}

function bone(parent: T.Group, name: string, x = 0, y = 0, z = 0) {
  const part = new T.Group()
  part.name = name
  part.position.set(x, y, z)
  parent.add(part)
  return part
}
const armLength = 302,
  thighLength = 425,
  shinLength = 410
function paired(body: T.Group, hips: T.Group, j: number, c: Costume, style: OperatorPaint) {
  const thigh = bone(hips, 'thigh' + j, j * 109, 0),
    shin = bone(thigh, 'shin' + j, 0, -thighLength),
    foot = bone(shin, 'foot' + j, 0, -shinLength)
  const shoulder = bone(body, 'upper arm' + j, j * (c.heavy ? 252 : 235), 421)
  const forearm = bone(shoulder, 'forearm' + j, 0, -armLength)
  const paint = [thigh, shin, foot, shoulder, forearm].map((o) => new Sculpt(o, style))
  leg(paint[0], paint[1], paint[2], c, j)
  arm(paint[3], paint[4], c, j)
  paint.forEach((s) => s.finish())
  return { thigh, shin, foot, shoulder, forearm }
}
type Limb = ReturnType<typeof paired>

/** Articulated close-up model. The battlefield uses the much smaller
 * instanced Squad model so its draw calls never scale with this detail. */
export class Operator {
  readonly root = new T.Group()
  private style: OperatorPaint
  private hips = bone(this.root, 'hips')
  private body = bone(this.hips, 'spine')
  private head = bone(this.body, 'head', 0, 697, 48)
  private limbs: Limb[]
  private shadows: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = []
  private broad: boolean
  private shift: number
  private weight = 0
  private last = 0
  private elbow = new T.Vector3()
  private toStrap = new T.Vector3()
  private inverse = new T.Quaternion()
  private reaching = new T.Quaternion()
  private down = new T.Vector3(0, -1, 0)
  constructor(
    readonly role: Role,
    readonly kit: Loadout,
    detail = true
  ) {
    const c = costume(role, kit)
    this.style = new OperatorPaint(role, detail)
    this.root.name = operators[role].en
    this.root.scale.setScalar(0.001)
    this.broad = c.heavy
    this.shift = (Object.keys(operators).indexOf(role) + 2) * 1.11
    const suit = new Sculpt(this.body, this.style),
      utility = new Sculpt(this.hips, this.style),
      face = new Sculpt(this.head, this.style)
    torso(suit, c)
    pack(suit, c)
    belt(utility, c)
    sculptHead(face, role, kit, c.coat, c.accent)
    for (const part of [suit, utility, face]) part.finish()
    this.limbs = sides.map((j) => paired(this.body, this.hips, j, c, this.style))
    for (const j of sides) {
      const shadow = new T.Mesh(new T.PlaneGeometry(498, 652), shadowMat())
      shadow.rotation.x = -HALF
      shadow.position.set(j * 141, 5, 0)
      this.root.add(shadow)
      this.shadows.push(shadow)
    }
    this.update(0, false)
  }
  update(t: number, moving: boolean) {
    const dt = Math.max(0, Math.min(0.08, t - this.last))
    this.last = t
    if (!t) this.weight = 0
    else this.weight += ((moving ? 1 : 0) - this.weight) * (1 - Math.exp(-dt * 8))
    const w = this.weight,
      phase = t * 5.81,
      stride = w * Math.sin(phase),
      breath = Math.sin(t * 2.24 + this.shift)
    const y = 921 + breath * 2 - w * (17 + 29 * Math.sin(phase) ** 2)
    this.hips.position.set(11 * w * Math.cos(phase), y, 0)
    this.body.position.y = breath * 3
    this.body.rotation.set(
      0.018 + w * 0.087 + 0.009 * breath,
      (0.079 + 0.057 * Math.sin(this.shift)) * (1 - w) - stride * 0.11,
      -0.021 * stride
    )
    this.head.rotation.set(
      0.026 + breath * 0.016 - w * 0.074,
      0.13 * Math.sin(t * 0.81 + this.shift) - this.body.rotation.y * 0.82,
      0.016 * Math.cos(phase * 0.23)
    )
    // Solve a two-bone leg against each planted ankle. Take the feet through
    // opposite flight phases and counter-rotate the soles over the contact arc.
    for (let i = 0; i < 2; i++) {
      const { thigh, shin, foot, shoulder, forearm } = this.limbs[i],
        j = sides[i]
      const swing = Math.max(0, j * Math.cos(phase))
      const lift = 104 * swing * swing * w
      const z = j * (73 * (1 - w) + stride * 257)
      const h = y - 110 - lift,
        d = Math.min(thighLength + shinLength, Math.hypot(h, z))
      const hip =
        Math.atan2(-z, h) - Math.acos((thighLength ** 2 + d * d - shinLength ** 2) / (2 * thighLength * d))
      const knee = Math.acos((d * d - thighLength ** 2 - shinLength ** 2) / (2 * thighLength * shinLength))
      thigh.rotation.set(hip, 0, j * (0.058 + 0.029 * Number(this.broad)), 'ZXY')
      shin.rotation.x = knee
      foot.rotation.set(
        -hip - knee - ((0.42 * lift) / 104) * stride * j,
        j * 0.13 * (1 - w * 0.73),
        -thigh.rotation.z,
        'XYZ'
      )
      this.shadows[i].position.z = z + 47
      this.shadows[i].material.opacity = 0.87 - lift * 0.005
      const gesture =
        j === -1 &&
        (this.role === 'mender' || this.role === 'vanguard' || this.role === 'ember' || this.role === 'bolt')
          ? 1 - w
          : 0
      shoulder.rotation.set(
        0.21 + j * stride * 0.35 + breath * 0.018 - gesture * 0.31,
        -j * 0.058,
        j * (this.broad ? 0.31 : 0.25)
      )
      forearm.rotation.set((j === 1 ? -0.5 : -0.56) - 0.21 * w - 0.03 * breath, -j * 0.038, -j * 0.156)
      if (gesture > 0) {
        // Rest a gloved hand on the adjustable chest strap, then release
        // it smoothly as the stride begins. Aim in the shoulder's frame.
        this.elbow.copy(forearm.position).applyQuaternion(shoulder.quaternion).add(shoulder.position)
        this.inverse.copy(shoulder.quaternion).invert()
        this.toStrap.set(-153, 361, 227).sub(this.elbow).normalize().applyQuaternion(this.inverse)
        this.reaching.setFromUnitVectors(this.down, this.toStrap)
        forearm.quaternion.slerp(this.reaching, gesture)
      }
    }
  }
  dispose() {
    this.style.dispose()
    for (const m of this.shadows) {
      m.material.map?.dispose()
      m.material.dispose()
    }
    this.root.traverse((m) => {
      if (m instanceof T.Mesh) m.geometry.dispose()
    })
  }
}
