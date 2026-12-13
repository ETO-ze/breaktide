// Rebuild the offline environment maps from Poly Haven's CC0 diffuse 1K JPEGs.
// Attribution, license, asset IDs and source pages are in art-source/map-credits.txt.
import { createHash } from 'node:crypto'
import { readFile, mkdir } from 'node:fs/promises'
import sharp from 'sharp'
const files = [
  ['wood_planks', 'planks', 512, 86, '3b0669f683e4bf10f5a55a381cfa9669a7b8dfd921901829daa3b35acc2bbdec'],
  ['clean_asphalt', 'asphalt', 512, 86, 'ddf9224e9cfa3eb2998d9097e4cd34bd3630c85e0e6798e5a0a000415a684083'],
  ['concrete', 'concrete', 512, 84, '046c0e2aebe31e6043a6bc074e779f6a345f1d823d0ca1c69446c5cabadefa8a'],
  ['worn_corrugated_iron', 'iron', 512, 84, '8980bec97815510c828cb6b3d840c05345eb44212e34c212c39ec54c0abecaa3'],
  ['metal_plate', 'plate', 256, 85, 'c6b6739eac2c75ccc898e753d7833df24eafbdb9aa92fb6eabfb92abd1a680a5'],
]
await mkdir('public/art', { recursive: true })
let bytes = 0
for (const [id, target, width, quality, sha] of files) {
  const original = await readFile('art-source/site/' + id + '.jpg')
  if (createHash('sha256').update(original).digest('hex') !== sha) {
    throw new Error('Unverified material ' + id)
  }
  const out = 'public/art/site-' + target + '.webp'
  const map = sharp(original).resize(width)
  if (target === 'plate') map.modulate({ brightness: 1.55, saturation: 0.33 })
  const { size } = await map.webp({ quality, effort: 5 }).toFile(out)
  console.log(out, width + ' px', size + ' bytes')
  bytes += size
}
console.log('Total map textures', bytes, 'bytes')
