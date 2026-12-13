import { type Role, type Loadout } from '../game/catalog'
import { type Vec, HALF } from './geometry'
import { Sculpt, ink, strap, graphite, dark, edge, copper, snow, alloy } from './operator-mesh'
const sides = [-1, 1]
const face: Partial<Record<Role, [number, number, number, number]>> = {
  kite: [0xd7a080, 0x96574a, 0x4b3323, 0xb18352],
  drift: [0xb77a56, 0x774232, 0x1c191a, 0x392d28],
  ember: [0x754535, 0x4d231e, 0x1a161a, 0x362a27],
  pilot: [0xdeaa8b, 0xa5554d, 0x19191e, 0x372d30],
  mender: [0xb98466, 0x84493d, 0x393333, 0x958678],
}

function features(s: Sculpt, role: Role, cover: boolean) {
  const [skin, shade, hair, light] = face[role]!
  const mature = role === 'mender',
    male = mature || role === 'drift'
  s.hull(
    [0, 0, 0],
    [
      [-122, 3, 5, 49],
      [-120, 28, 27, 46],
      [-113, 43, 46, 38],
      [-95, male ? 74 : 61, 70, 21],
      [-81, male ? 79 : 67, 79, 14],
      [-59, 76, 89, 5],
      [-36, 83, 97, 1],
      [-21, 88, 99, 0],
      [-5, 88, 96, -1],
      [11, 89, 97, -1],
      [25, 93, 102, 0],
      [51, 93, 103, -4],
      [72, 89, 93, -7],
      [98, 66, 67, -9],
      [118, 12, 10, -8],
      [119, 1, 1, -8],
    ],
    skin,
    'panel',
    0.94,
    undefined,
    28
  )
  for (const side of sides) {
    const x = side * 39
    s.oval([x, 2, 86], [47, 15, 8], shade, [0, side * 0.32, side * 0.07])
    s.oval([x, 2, 88], [37, 10, 6], 0xe5decf, [0, side * 0.32, side * 0.075])
    s.oval([x - side * 3, 3, 92], [13, 12, 4], 0x47352c, [0, side * 0.27, 0])
    s.oval([x - side * 3, 3, 93], [8, 9, 4], dark)
    s.oval([x - side * 3 - 2, 5, 95], [2.7, 2.7, 2.7], snow)
    s.tube(
      [
        [side * 16, 6, 96],
        [x, 8, 91],
        [side * 59, 6, 81],
      ],
      male ? 1.5 : 2.1,
      hair
    )
    s.tube(
      [
        [side * 15, 16, 99],
        [x, 23, 96],
        [side * 57, 23, 87],
        [side * 69, 18, 78],
      ],
      male ? 4.5 : 2.9,
      hair
    )
    s.oval([side * 9, -40, 102], [14, 10, 13], skin)
    s.oval([side * 10, -43, 108], [8, 3, 8], shade)
    s.oval([side * 88, -21, 0], [23, 58, 36], skin)
    s.oval([side * 88, -18, 7], [22, 38, 26], shade)
  }
  s.hull(
    [0, 0, 0],
    [
      [-46, 1, 1, 104],
      [-43, 9, 12, 105],
      [-37, 11, 15, 107],
      [-28, 9, 12, 103],
      [18, 7, 8, 91],
      [22, 1, 1, 89],
    ],
    skin,
    'panel'
  )
  s.oval([0, -69, 92], [49, 9, 7], shade)
  s.oval([0, -65, 93], [49, 2.7, 8], 0x582c21)
  if (mature) {
    s.hull(
      [0, 0, 0],
      [
        [-134, 3, 5, 39],
        [-125, 49, 55, 38],
        [-96, 77, 76, 19],
        [-65, 81, 76, 5],
        [-31, 84, 68, -5],
        [-19, 11, 15, 0],
      ],
      hair,
      'cloth'
    )
    for (const j of sides) {
      s.tube(
        [
          [j * 4, -56, 99],
          [j * 27, -58, 96],
          [j * 38, -79, 94],
        ],
        7,
        hair
      )
      for (let i = 0; i < 6; i++) {
        s.tube(
          [
            [j * (28 + i * 8), -79 + i * 3, 91 - i * 4],
            [j * (26 + i * 7), -103, 88 - i * 3],
            [j * (19 + i * 4), -120, 77 - i * 3],
          ],
          3,
          i % 2 ? light : graphite
        )
      }
      s.plate([j * 40, 2, 96], [77, 47, 9], hair, [0, j * 0.3, 0])
      s.plate([j * 40, 3, 100], [68, 34, 9], 0xe0e3ef, [0, j * 0.3, 0], 'visor')
      s.band([j * 76, 6, 84], [j * 93, 9, 5], 6, 7, alloy)
    }
    s.plate([0, 10, 106], [15, 8, 5], alloy)
  }
  if (role === 'drift') {
    for (const side of sides) {
      s.tube(
        [
          [side * 4, -61, 95],
          [side * 21, -62, 94],
          [side * 27, -64, 92],
        ],
        1.6,
        hair
      )
    }
    s.tube(
      [
        [-65, 47, 71],
        [-46, 32, 93],
        [-31, 9, 93],
      ],
      1.5,
      shade
    )
  }
  if (role === 'ember') {
    s.hull(
      [0, 0, 0],
      [
        [-134, 2, 4, 48],
        [-119, 55, 52, 47],
        [-65, 84, 112, 13],
        [-26, 91, 119, 13],
        [-18, 72, 85, 40],
        [-19, 1, 5, 92],
      ],
      ink
    )
    s.tube(
      [
        [-87, -27, 52],
        [-58, -31, 103],
        [0, -16, 126],
        [58, -31, 103],
        [87, -27, 52],
      ],
      3.5,
      graphite
    )
    s.plate([0, -79, 122], [16, 51, 5], strap, [0.3, 0, 0])
  }
  // Short swept hair, tied braids and a wind-blown bob have different silhouettes.
  s.oval([0, 5, -56], [196, 216, 148], hair)
  if (!cover) {
    s.hull(
      [0, 0, 0],
      [
        [29, 2, 5, 12],
        [45, 97, 110, -1],
        [78, 104, 108, -7],
        [109, 85, 88, -15],
        [130, 51, 63, -13],
        [137, 1, 1, -10],
      ],
      hair
    )
    for (let i = -5; i <= 5; i++) {
      const x = i * 16,
        h = 20 - Math.abs(i) * 3
      if (role === 'drift') {
        s.hull(
          [x * 0.87, 55, 85 - i * i * 0.99],
          [
            [0, 1, 1],
            [5, 16, 23],
            [23, 21, 22, -4],
            [48, 22, 24, -24],
            [57 + h, 9, 13, -41],
            [64 + h, 1, 1, -42],
          ],
          i % 3 ? hair : light,
          'cloth',
          1,
          [0, 0, 0.19]
        )
      } else if (role === 'pilot') {
        s.tube(
          [
            [x, 122 - i * i * 2, 36],
            [x - 12, 102 - i * i, 73],
            [x - 35, 56 - i * i * 0.75, 98 - i * i],
            [x - 59, 17 - i * i * 1.5, 97 - i * i * 1.7],
          ],
          i < 1 ? 13 : 9,
          i % 3 ? hair : light,
          'cloth'
        )
      } else {
        s.tube(
          [
            [x, 49 - Math.abs(i) * 3, 93 - i * i * 1.85],
            [x * 0.93 + 13, 99 + h, 73 - i * i * 1.3],
            [x * 0.86 + 22, 116 + h, 3],
            [x * 0.55 + 21, 88, -83],
          ],
          13,
          i % 4 === 0 ? light : hair,
          'cloth'
        )
      }
    }
  }
  if (role === 'kite') {
    for (let i = 0; i < 9; i++) {
      const x = -100 - 36 * Math.sin(i * 0.51),
        y = -70 - i * 21,
        z = -48 + i * 31
      s.oval([x + 7, y, z], [32, 51, 48], light, [0, 0.22, -0.46])
      s.oval([x - 7, y - 10, z + 14], [37, 54, 53], hair, [0, -0.21, 0.4])
    }
    s.plate([-77, -240, 214], [45, 36, 40], 0x323733)
    s.tube(
      [
        [83, 48, 17],
        [86, 27, 19],
        [79, -54, 50],
        [76, -69, 71],
      ],
      2.5,
      light
    )
  }
  if (role === 'ember') {
    s.oval([1, cover ? 65 : 135, -107], [147, 144, 142], hair, undefined, 'cloth')
    for (let i = -3; i <= 3; i++)
      s.tube(
        [
          [i * 13, cover ? 71 : 132, -81],
          [i * 16, cover ? 118 : 192, -93],
          [i * 14, cover ? 97 : 167, -162],
          [i * 12, 79, -154],
        ],
        10,
        i % 2 ? hair : light
      )
    if (!cover) {
      s.plate([0, 78, 99], [177, 62, 42], ink, [-0.29, 0, 0])
      for (const j of sides) {
        s.plate([j * 45, 78, 115], [87, 51, 20], copper, [-0.29, j * 0.25, j * 0.05])
        s.plate([j * 45, 80, 121], [79, 39, 18], 0xffffff, [-0.29, j * 0.25, j * 0.05], 'visor')
      }
    }
  }
  if (role === 'pilot') {
    for (const j of sides)
      for (let i = 0; i < 7; i++) {
        const len = 146 - (i % 4) * 9
        s.tube(
          [
            [j * 67, 78, 23 - i * 17],
            [j * (89 + i * 2), 19, 51 - i * 27],
            [j * (83 + i * 4), -69, 44 - i * 27],
            [j * (101 + i * 4), -len, 47 - i * 28],
          ],
          13 + i * 0.42,
          i % 3 === 0 ? light : hair,
          'cloth'
        )
      }
  }
}

export function sculptHead(s: Sculpt, role: Role, kit: Loadout, coat: number, accent: number) {
  const masked = !face[role]
  const hood = role === 'vanguard',
    dive = role === 'warden',
    build = role === 'bolt'
  const helmet = kit.helmet !== 'cap',
    abyss = kit.helmet === 'abyss'
  const shell = helmet ? (abyss ? 0x234958 : 0x586054) : coat
  if (!masked) features(s, role, helmet || role === 'kite')
  else {
    s.hull(
      [0, 0, 0],
      [
        [-127, 2, 2, 29],
        [-104, 73, 88, 17],
        [-57, 99, 106, 8],
        [4, 108, 118],
        [68, 101, 107],
        [116, 65, 82],
        [124, 2, 3],
      ],
      ink
    )
    // Curved visor, retaining rim, secondary seals and a recessed chin panel.
    const head = (
      w: number,
      h: number,
      d: number,
      z: number,
      tint: number,
      surface: 'panel' | 'visor' = 'panel'
    ) => {
      s.hull(
        [0, 7, z],
        [
          [-h * 0.5, 1, 1],
          [-h * 0.44, w * 0.85, d * 0.73],
          [-h * 0.22, w * 0.99, d * 0.94],
          [0, w, d],
          [h * 0.3, w * 0.96, d * 0.97],
          [h * 0.48, w * 0.79, d * 0.76],
          [h * 0.5, 1, 1],
        ],
        tint,
        surface,
        build ? 0.28 : 0.76
      )
    }
    head(132, dive ? 153 : 127, 93, 49, ink)
    head(127, dive ? 142 : 118, 91, 58, build ? edge : graphite)
    head(122, dive ? 119 : 99, 90, 68, 0xffffff, 'visor')
    if (hood) {
      s.oval([0, -12, -49], [313, 365, 234], coat, undefined, 'cloth')
      for (const j of sides) {
        s.hull(
          [j * 127, -12, -23],
          [
            [-169, 1, 1],
            [-144, 70, 114, -9],
            [-94, 41, 111, -6],
            [24, 23, 119],
            [79, 25, 122],
            [135, 7, 114],
            [140, 1, 1],
          ],
          coat
        )
        s.tube(
          [
            [j * 179, -170, 44],
            [j * 147, -81, 73],
            [j * 140, 19, 91],
            [j * 113, 88, 106],
            [0, 143, 117],
          ],
          10,
          strap
        )
      }
      s.hull(
        [0, 0, 0],
        [
          [64, 1, 1],
          [69, 135, 147, 0],
          [101, 123, 135],
          [141, 86, 97],
          [167, 30, 49, -9],
          [173, 1, 1, -15],
        ],
        coat
      )
    }
    if (build || dive || helmet) {
      s.hull(
        [0, 5, 0],
        [
          [53, 1, 1],
          [59, 144, 158],
          [84, 143, 153],
          [117, 115, 132, -4],
          [141, 82, 92, -15],
          [154, 23, 52, -12],
          [155, 1, 1],
        ],
        shell,
        'panel',
        0.82
      )
      for (const j of sides) {
        s.plate([j * 125, 55, 51], [31, 63, 159], build ? 0xd4bb30 : strap, [0.17, j * 0.18, -j * 0.27])
        s.band([j * 94, 72, 122], [j * 78, 124, 60], 24, 28, graphite)
        for (let k = 0; k < 4; k++)
          s.disc([j * (18 + k * 26), 65, 156 - 0.0031 * Math.pow(18 + 26 * k, 2)], 4, 9, alloy)
      }
      if (build) s.label([0, 90, 156], 112, 35)
    }
    s.hull(
      [0, -75, 99],
      [
        [-69, 1, 1],
        [-58, 65, 44, -11],
        [-29, 86, 74, 2],
        [12, 83, 78, 4],
        [32, 65, 64, 17],
        [61, 21, 32, 34],
        [62, 1, 1, 21],
      ],
      ink,
      'panel',
      0.68,
      [0.18, 0, 0]
    )
    if (dive) {
      for (const [r, z, t] of [
        [55, 166, strap],
        [49, 177, alloy],
        [43, 185, dark],
        [39, 197, graphite],
        [30, 206, ink],
      ])
        s.disc([0, -72, z], r, 15, t)
      s.tube(
        [
          [0, -72, 210],
          [0, -97, 250],
          [47, -174, 254],
          [131, -203, 181],
          [156, -178, 90],
        ],
        27,
        strap,
        'panel',
        26
      )
      for (let i = 0; i < 9; i++) s.disc([0, -72 - i * 2, 208 + i * 4], 31, 2, i % 2 ? edge : ink)
    } else {
      s.plate([0, -68, 169], [build ? 95 : 63, 79, 22], edge, [0.19, 0, 0])
      for (let i = 0; i < 6; i++)
        s.plate(
          [0, -94 + i * 10, 176 + i * 2],
          [(build ? 87 : 57) - Math.abs(2 - i) * 6, 7, 12],
          dark,
          [0.19, 0, 0]
        )
    }
    for (const j of sides) {
      s.disc([j * 79, -57, 118], 35, 31, graphite, j * 0.64)
      s.disc([j * 88, -57, 131], 27, 19, ink, j * 0.64)
      for (let k = -2; k <= 2; k++)
        s.plate([j * (93 + k * 6), -56, 138 - k * 4], [4, 36 - 3 * k * k, 8], edge, [0, j * 0.64, j * 0.13])
    }
  }
  if (role === 'kite' && !helmet) {
    s.hull(
      [0, 0, 0],
      [
        [29, 1, 1],
        [32, 104, 119],
        [72, 107, 117],
        [111, 87, 99],
        [145, 23, 36],
        [149, 1, 1],
      ],
      coat
    )
    s.oval([0, 39, 107], [223, 20, 156], coat, [0.12, 0, 0], 'cloth')
    s.tube(
      [
        [-82, 38, 69],
        [-61, 101, 67],
        [0, 145, 0],
        [62, 105, 71],
        [81, 38, 69],
      ],
      2.5,
      edge
    )
    s.plate([0, 74, 113], [62, 29, 6], strap, [-0.15, 0, 0])
    s.plate([0, 75, 116], [38, 6, 5], accent)
  }
  if (helmet) {
    const h = masked ? 22 : 0
    s.hull(
      [0, h, 0],
      [
        [43, 2, 1],
        [44, 148, 165],
        [88, 147, 157],
        [137, 119, 129],
        [160, 68, 93],
        [161, 1, 1],
      ],
      shell,
      'panel',
      0.78
    )
    s.plate([0, 94 + h, 156], [79, 61, 28], graphite, [-0.29, 0, 0])
    s.plate([0, 96 + h, 169], [54, 34, 18], ink, [-0.29, 0, 0])
    s.plate([0, 96 + h, 180], [37, 9, 4], abyss ? 0x67efff : snow, [-0.29, 0, 0], 'led')
    if (abyss && !masked) {
      s.hull(
        [0, 1, 73],
        [
          [-67, 1, 1],
          [-54, 91, 56],
          [-17, 115, 71],
          [34, 119, 74],
          [55, 91, 59],
          [56, 2, 2],
        ],
        0xa3f5ff,
        'visor'
      )
      s.plate([0, -87, 92], [130, 76, 76], shell)
      for (let i = 0; i < 3; i++) s.bar([0, -64 - 18 * i, 131], [87, 8, 5], ink)
    }
  }
  for (const j of sides) {
    const width = masked ? 145 : role === 'pilot' ? 109 : 103
    const at = (d: number): Vec => [j * (width + d), -6, -8]
    s.plate(at(2), [44, 117, 86], ink, [0.15, 0, 0])
    s.disc(at(24), 47, 18, graphite, j * HALF)
    s.disc(at(35), 39, 13, dark, j * HALF)
    s.disc(at(42), 28, 6, build ? alloy : strap, j * HALF)
    s.disc(at(46), build ? 23 : 13, 4, accent, j * HALF, build || dive ? 'led' : 'panel')
    if (!masked && !helmet && role !== 'pilot')
      s.tube(
        [
          [j * 109, 33, 0],
          [j * 101, 89, -15],
          [j * 70, 132, -26],
          [0, 150, -29],
        ],
        7,
        ink
      )
    if (masked || helmet)
      s.tube(
        [
          [j * width, 14, -47],
          [j * 144, 84, -43],
          [j * 104, 123, -53],
        ],
        6,
        ink
      )
  }
  if (!masked && !abyss) {
    s.tube(
      [
        [-119, -26, 0],
        [-121, -58, 58],
        [-92, -78, 96],
        [-46, -80, 114],
      ],
      3.3,
      ink
    )
    s.oval([-43, -79, 114], [34, 18, 18], ink)
  }
}
