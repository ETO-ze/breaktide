import { build, transform } from 'esbuild'
import { access, readFile, writeFile, mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { gameData } from './data.mjs'

const source = {
  lobby: 'lobby',
  roster: 'roster',
  hero: 'portrait3d',
  device: 'hardware',
  armory: 'armory',
  extract: 'contact',
  loot: 'loot',
  dockmap: 'dockmap',
  inventory: 'inventory',
  green: 'extracting',
  result: 'result',
  stock: 'stock',
  conquest: 'conquest',
  battlemap: 'battlemap',
  score: 'scoreboard',
  rush: 'rush',
  action: 'rush-action',
  rushmap: 'rush-map',
  touch: '../playwright/android-indexed-32-b',
  rescue: '../playwright/touch-help-progress-0',
  restored: '../playwright/touch-help-rescued-0',
  west: '../playwright/hi-map-west',
  east: '../playwright/hi-map-east',
  transfer: '../browser/transfer-confirm',
  received: '../playwright/android-review-reloaded',
  returned: '../playwright/android-review-restored',
  recovered: '../playwright/android-final-trip-line-result',
  lost: '../playwright/android-final-trip-walk',
  paused: '../playwright/android-fresh-control-return',
  direction: '../playwright/android-fresh-control-map',
  backup: '../browser/rush-basic',
  deployment: '../browser/redeploy',
  compactKit: '../browser/redeploy-small',
  nextLife: '../playwright/deploy-down',
  newLife: '../playwright/deploy-reenter',
  squadOptions: '../playwright/android-pack-select-crew',
  squadSignal: '../playwright/android-pack-route',
  squadSearch: '../playwright/android-pack-search',
  squadDone: '../playwright/android-pack-done',
  eliteConfig: '../browser/expert-config',
  elitePickup: '../playwright/android-shipped-ping',
  eliteStart: '../playwright/android-shipped-map',
  eliteLater: '../playwright/android-shipped-later',
}
const data = await gameData()
const pictures = {}
const inline = async (file, mime = 'image/webp') =>
  'data:' + mime + ';base64,' + (await readFile(file)).toString('base64')
await mkdir('docs/screens', { recursive: true })
for (const [name, path] of Object.entries(source)) {
  const preview = 'docs/screens/' + name + '.webp'
  if (process.argv.includes('--refresh')) {
    const raw = 'output/footage/' + path + '.png'
    await access(raw)
    await sharp(raw)
      .resize({ width: 1440, withoutEnlargement: true })
      .webp({ quality: 86, effort: 5, smartSubsample: true })
      .toFile(preview)
  }
  pictures[name] = await inline(preview)
}
for (const role of data.roles) {
  pictures['op-' + role] = await inline('public/art/' + role + '.webp')
  pictures['face-' + role] = await inline('public/art/face-' + role + '.webp')
}
for (const x of [...Object.values(data.gear), ...Object.values(data.loot)]) {
  pictures['item-' + x.image] = await inline('public/art/item-' + x.image + '.webp')
}
const icon = await inline('public/icons/mark.svg', 'image/svg+xml')
const font = await inline(
  'node_modules/@fontsource/rajdhani/files/rajdhani-latin-700-normal.woff2',
  'font/woff2'
)
const terms = (
  await Promise.all(
    ['@fontsource/rajdhani', 'lucide', 'three', '@fontsource-variable/noto-sans-sc'].map(
      async (x) => x + '\n' + (await readFile('node_modules/' + x + '/LICENSE', 'utf8'))
    )
  )
).join('\n\n')
const html = await readFile('tools/guide/guide.html', 'utf8')
const css = await transform(await readFile('tools/guide/guide.css', 'utf8'), {
  loader: 'css',
  target: 'chrome83',
  minify: true,
})
const js = await build({
  entryPoints: ['tools/guide/guide.js'],
  format: 'iife',
  target: ['chrome83', 'safari14'],
  bundle: true,
  minify: true,
  legalComments: 'none',
  charset: 'utf8',
  write: false,
})
const page = html
  .replaceAll('@@icon@@', icon)
  .replace('@@style@@', () => css.code.replace('raj.woff2', font))
  .replace('@@images@@', () => JSON.stringify(pictures))
  .replace('@@script@@', () => js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
  .replace('@@notice@@', () => terms.replaceAll('--', '—'))
const outfile = 'docs/逆潮行动-设计手册.html'
await writeFile(outfile, page)
console.log(
  outfile,
  Math.round(Buffer.byteLength(page) / 1024) + ' KiB',
  Object.keys(pictures).length,
  'embedded pictures'
)
