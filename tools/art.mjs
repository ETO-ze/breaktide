import sharp from 'sharp'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
const dir = 'public/art'
await mkdir(dir, { recursive: true })
const src = (name) => sharp(`art-source/${name}.png`)
const files = {}
const encode = async (img, name, q = 86) => {
  const { size, width, height } = await img.webp({ quality: q, effort: 5 }).toFile(`${dir}/${name}.webp`)
  files[name] = { width, height, size }
}
for (const [name, x, w] of [
  ['vanguard', 817, 346],
  ['pilot', 822, 356],
  ['warden', 800, 362],
  ['drift', 818, 357],
  ['kite', 820, 377],
  ['ember', 824, 395],
  ['mender', 827, 352],
  ['bolt', 819, 371],
]) {
  await encode(src(name), name, 88)
  await encode(
    src(name)
      .extract({ left: x - Math.round(w * 0.5), top: 16, width: w, height: w + 34 })
      .resize(224),
    'face-' + name,
    88
  )
}
const columns = [0, 315, 630, 943, 1254],
  rows = [0, 301, 612, 923, 1254]
for (let i = 0; i < 16; i++) {
  const row = Math.floor(i / 4),
    col = i % 4
  await encode(
    src('supply')
      .extract({
        left: columns[col] + 1,
        top: rows[row] + 1,
        width: columns[col + 1] - columns[col] - 2,
        height: rows[row + 1] - rows[row] - 2,
      })
      .resize(320, 320, { fit: 'contain', background: '#000000' }),
    'item-' + (9 + i),
    88
  )
}
await encode(src('front').resize(1152), 'front', 85)
await encode(src('port').resize(1152), 'port', 85)
await encode(src('sky').resize(2048), 'sky', 85)
for (let i = 0; i < 9; i++) {
  const row = Math.floor(i / 3),
    col = i % 3
  await encode(
    src('gear')
      .extract({ left: col * 418, top: row * 418, width: 418, height: 418 })
      .resize(336),
    'item-' + i,
    87
  )
}
for (const [i, name] of ['deck', 'wall', 'red', 'blue'].entries()) {
  await encode(
    src('surfaces')
      .extract({ left: (i % 2) * 627 + 5, top: Math.floor(i / 2) * 627 + 5, width: 617, height: 617 })
      .resize(512),
    name,
    86
  )
}
await writeFile('art-source/export.json', JSON.stringify(files, null, 2))
const icon = await readFile('public/icons/mark.svg')
await sharp(icon, { density: 520 }).resize(512, 512).png().toFile('public/icons/icon.png')
for (const [size, folder] of [
  [48, 'mdpi'],
  [72, 'hdpi'],
  [96, 'xhdpi'],
  [144, 'xxhdpi'],
  [192, 'xxxhdpi'],
]) {
  const dest = 'android/res/mipmap-' + folder
  await mkdir(dest, { recursive: true })
  await sharp(icon, { density: 220 })
    .resize(size, size)
    .png()
    .toFile(dest + '/ic_launcher.png')
}
console.table(files)
console.log('WebP payload', Math.round(Object.values(files).reduce((sum, f) => sum + f.size, 0) / 1024), 'KiB')
