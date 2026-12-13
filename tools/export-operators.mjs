// Run from the project root with node tools/export-operators.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const dir = 'output/characters/models/'
await mkdir(dir, { recursive: true })
const js = await build({
  entryPoints: ['tools/operator-export.ts'],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  write: false,
  target: 'chrome98',
})
const cloth = await readFile('public/art/operator-weave.webp')
const channel = process.env.BREAKTIDE_BROWSER || 'chrome'
const browser = await chromium.launch({ headless: true, ...(channel === 'bundled' ? {} : { channel }) })
const errors = []
const result = []
try {
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block' })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') errors.push(msg.text())
  })
  await page.evaluate(
    (src) => (window.__ART__ = { 'art/operator-weave.webp': src }),
    'data:image/webp;base64,' + cloth.toString('base64')
  )
  await page.addScriptTag({ content: js.outputFiles[0].text })
  const roles = await page.evaluate(() => window.roles)
  for (const role of roles) {
    const { base64, meta } = await page.evaluate((role) => window.exportActor(role), role)
    const data = Buffer.from(base64, 'base64')
    assert.equal(data.byteLength, meta.bytes)
    assert.equal(data.readUInt32LE(8), meta.bytes)
    assert.deepEqual(meta.clips, ['Idle', 'Walk'])
    assert.equal(meta.samples, 64)
    await writeFile(dir + role + '.glb', data)
    result.push({ ...meta, sha256: createHash('sha256').update(data).digest('hex') })
    console.log(role, meta.triangles, 'triangles', meta.bytes, 'bytes', meta.samples, 'samples')
  }
  assert.equal(result.length, 8)
  assert.deepEqual(errors, [])
  await writeFile(dir + 'operators.json', JSON.stringify(result, null, 2) + '\n')
  await writeFile(dir + 'CREDITS.txt', await readFile('art-source/character-credits.txt'))
  await writeFile(
    dir + '使用说明.txt',
    [
      '逆潮行动　/　干员 GLB 模型',
      '',
      '每份文件是一名干员穿戴初始战备的完整模型，可在支持 glTF 2.0 的查看器或 Blender 中打开。',
      'Idle 为待机循环，Walk 为原地行进循环。身体分为带父子关系的可动关节，没有蒙皮权重。',
      '导出文件使用标准金属度和粗糙度材质。面罩反射固定在正面方向，游戏检视中的反射会随视角移动。',
      '每个文件内嵌棉织物法线贴图。来源见 CREDITS.txt，原始角色与动画由本项目生成。',
      '',
      ...result.map((v) => v.name + '　' + v.role + '.glb'),
    ].join('\r\n')
  )
} finally {
  await browser.close()
}
