import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { transform } from 'esbuild'
const read = (file) => readFile(file, 'utf8')
const load = async (file) => JSON.parse(await read('docs/data/' + file + '.json'))
const data = {}
for (const test of ['balance', 'crew', 'patrol']) {
  const { total, results } = await load(test)
  assert.equal(total.matches, results.length)
  data[test + 'Total'] = total
  data[test] = results.map((x) =>
    test === 'balance'
      ? [
          x.scenario,
          x.scale,
          x.team,
          x.strength,
          +x.active,
          +['victory', 'extracted'].includes(x.outcome),
          x.seconds,
          x.aiRescues,
        ]
      : test === 'crew'
        ? [x.mode, x.route, x.strength, +(x.outcome === 'extracted'), x.seconds, x.value]
        : [x.mode, +x.escort, x.strength, +(x.outcome === 'extracted'), x.duration, x.value, x.damage]
  )
}
for (const name of ['browser', 'guide', 'desktop']) data[name] = await load(name)
assert(data.browser.complete && !data.browser.errors.length && !data.browser.external.length)
assert(!data.guide.errors.length && data.guide.layouts.every((x) => !x.bad.length))
const android = async (name) => {
  const log = await read('docs/data/' + name + '.log')
  assert(log.includes('INSTRUMENTATION_CODE: -1'), name)
  const samples = log
    .split(/\r?\n/)
    .filter((s) => s.includes('STATUS: sample='))
    .map((s) => JSON.parse(s.split('sample=')[1]))
  const launch = Number(log.match(/launchMs=(\d+)/)?.[1]) || 0
  const checks = Number(log.match(/PASS (\d+)/)?.[1]) || 0
  if (name.startsWith('touch')) return { launch, checks, samples }
  const readings = samples.filter((x) => !x.down).map((x) => parseInt(x.stats))
  assert.equal(readings.length, 12)
  assert(readings.every((v) => v > 0))
  return { launch, checks, readings }
}
for (const n of [8, 16, 32]) data[n] = await android('action-' + n)
data.touch = await android('touch-8')
const match = await read('docs/data/match-32.log')
assert.match(match, /summary=match PASS 5/)
assert.match(match, /INSTRUMENTATION_CODE: -1/)
assert.match(match, /已突破 2 \/ 3 段/)
assert.match(match, /02:52/)
assert.match(match, /\+515/)
assert.match(match, /changed=false/)
assert.match(match, /"down":true/)
for (const phase of ['A', 'B', 'C']) assert(match.includes('推进 ' + phase))
data.previous = await Promise.all(['previous-32-busy', 'previous-32-repeat', 'interim-32'].map(android))
data.repeats = {}
for (const n of [8, 16, 32]) data.repeats[n] = await android('repeat-' + n)
data.checks = (await read('docs/data/verify.txt')).split(/\r?\n/).filter((x) => x.startsWith('OK ')).length
const assets = {}
for (const name of [
  'launch',
  'touch',
  'resume',
  'control',
  'frontline',
  'ready',
  'action8',
  'action16',
  'action32',
  'failure',
  'stock',
  'queue',
  'redeployed',
  'hold',
  'depart',
  'push',
  'round',
  'back',
]) {
  assets[name] = (await readFile('docs/qa/' + name + '.webp')).toString('base64')
}
for (const name of [
  'squadDone',
  'squadSignal',
  'eliteLater',
  'rescue',
  'returned',
  'backup',
  'lost',
  'result',
]) {
  assets[name] = (await readFile('docs/screens/' + name + '.webp')).toString('base64')
}
assets.hero = (await readFile('public/art/front.webp')).toString('base64')
const icon = (await readFile('public/icons/mark.svg')).toString('base64')
const css = await transform(await read('tools/report/report.css'), {
  loader: 'css',
  minify: true,
  target: 'chrome83',
})
const js = await transform(await read('tools/report/report.js'), {
  loader: 'js',
  minify: true,
  charset: 'utf8',
  target: 'chrome83',
})
const out = (await read('tools/report/report.html'))
  .replace('@@css@@', () => css.code)
  .replace('@@js@@', () => js.code.replace(/<\/script/gi, '<\\/script'))
  .replace('@@icon@@', icon)
  .replace('@@images@@', () => JSON.stringify(assets))
  .replace('@@data@@', () => JSON.stringify(data).replaceAll('<', '\\u003c'))
const dest = 'docs/逆潮行动-实测报告.html'
await writeFile(dest, out)
console.log(
  dest,
  Math.round(Buffer.byteLength(out) / 1024),
  'KiB',
  data.balance.length + data.crew.length + data.patrol.length,
  'matches',
  data.checks,
  'unit checks'
)
