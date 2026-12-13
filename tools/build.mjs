import { build, transform } from 'esbuild'
import { mkdir, readFile, writeFile, cp, copyFile, readdir } from 'node:fs/promises'
import { extname, join } from 'node:path'
import subsetFont from 'subset-font'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'

for (const p of ['dist', 'releases', 'dist/fonts', '.scratch/fonts']) await mkdir(p, { recursive: true })
const read = (file) => readFile(file, 'utf8')
const hash = (x) => createHash('sha256').update(x).digest('hex').slice(0, 12)
const sourceFiles = (await readdir('src', { recursive: true })).filter(
  (p) => p.endsWith('.ts') || p.endsWith('.html')
)
const content = (await Promise.all(sourceFiles.map((p) => read(join('src', p))))).join('')
const points = new Set([...content].map((c) => c.codePointAt(0)).filter((p) => p >= 0x3400 && p <= 0x9fff))
const noto = 'node_modules/@fontsource-variable/noto-sans-sc/'
const ranges = JSON.parse(await read(noto + 'unicode.json'))
let fonts =
  '@font-face{font-family:Raj;src:url("fonts/raj.woff2") format("woff2");font-weight:100 1000;font-display:swap}'
await copyFile(
  'node_modules/@fontsource/rajdhani/files/rajdhani-latin-700-normal.woff2',
  'dist/fonts/raj.woff2'
)
for (const [id, r] of Object.entries(ranges)) {
  const digits = id.match(/^\[(\d+)\]$/)?.[1]
  if (!digits) continue
  const selected = new Set()
  for (const range of r.split(',')) {
    const [first, last = first] = range
      .replace(/^U\+/i, '')
      .split('-')
      .map((x) => parseInt(x, 16))
    if (first > 0x9fff || last < 0x3400) continue
    for (let i = first; i <= last; i++) if (points.has(i)) selected.add(i)
  }
  if (!selected.size) continue
  const chars = String.fromCodePoint(...selected),
    filename = `cn-${digits}.woff2`
  const cachefile = `.scratch/fonts/${digits}-${hash(chars)}.woff2`
  if (!existsSync(cachefile)) {
    const raw = await readFile(`${noto}files/noto-sans-sc-${digits}-wght-normal.woff2`)
    await writeFile(cachefile, await subsetFont(raw, chars, { targetFormat: 'woff2' }))
  }
  await copyFile(cachefile, 'dist/fonts/' + filename)
  fonts += `@font-face{font-family:Hanzi;src:url("fonts/${filename}") format("woff2");font-weight:100 900;font-display:swap;unicode-range:${Array.from(selected, (p) => 'U+' + p.toString(16)).join(',')}}`
  for (const p of selected) points.delete(p)
}
if (points.size) console.log('System font fallback:', String.fromCodePoint(...points))
const assets = {}
const mime = { '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' }
const license = []
for (const name of ['three', 'lucide', '@fontsource-variable/noto-sans-sc', '@fontsource/rajdhani'])
  license.push(name + '\n' + (await read('node_modules/' + name + '/LICENSE')))
for (const source of ['art-source/map-credits.txt', 'art-source/character-credits.txt']) {
  license.push(await read(source))
}
await writeFile('dist/THIRD-PARTY.txt', license.join('\n\n'))
for (const group of ['art', 'icons']) await cp('public/' + group, 'dist/' + group, { recursive: true })
for (const group of ['art', 'icons', 'fonts']) {
  for (const f of await readdir('dist/' + group)) {
    const path = group + '/' + f
    assets[path] = 'data:' + mime[extname(f)] + ';base64,' + (await readFile('dist/' + path)).toString('base64')
  }
}
const css = await transform(
  fonts +
    (
      await Promise.all(
        ['base', 'lobby', 'screens', 'hud', 'compat', 'expansion', 'arena', 'pc', 'touch', 'touch-editor'].map(
          (f) => read('src/ui/' + f + '.css')
        )
      )
    ).join('\n'),
  { loader: 'css', target: 'chrome83', minify: true }
)
await writeFile('dist/style.css', css.code)
const js = await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  legalComments: 'none',
  charset: 'utf8',
  target: ['chrome83', 'safari14'],
  outfile: 'dist/app.js',
  write: false,
})
const script = js.outputFiles[0].text
await writeFile('dist/app.js', script)
const html = await read('src/index.html')
await writeFile('dist/index.html', html)
const inline = (s) =>
  s.replace(/url\(["']?([^)'"]+)["']?\)/g, (v, p) => (assets[p] ? 'url("' + assets[p] + '")' : v))
const single = html
  .replace('href="icons/mark.svg"', 'href="' + assets['icons/mark.svg'] + '"')
  .replace('href="icons/icon.png"', 'href="' + assets['icons/icon.png'] + '"')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + inline(css.code) + '</style>')
  .replace(
    '<script src="app.js"></script>',
    () =>
      '<script>window.__ART__=' +
      JSON.stringify(Object.fromEntries(Object.entries(assets).filter(([p]) => p.startsWith('art/')))) +
      ';<\/script><script>' +
      script.replace(/<\/script/gi, '<\\/script') +
      '<\/script>\n<!--\n' +
      license.join('\n').replaceAll('--', '—') +
      '\n-->'
  )
await writeFile('releases/Breaktide-Web.html', single)
console.log(
  'Web bundle',
  Math.round(Buffer.byteLength(script) / 1024),
  'KiB JS,',
  Math.round(Buffer.byteLength(single) / 1024),
  'KiB portable HTML'
)
