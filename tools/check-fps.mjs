import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const out = 'output/performance'
await mkdir(out, { recursive: true })
const channel = process.env.BREAKTIDE_BROWSER || 'chrome'
const browser = await chromium.launch({ headless: true, ...(channel === 'bundled' ? {} : { channel }) })
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  offline: true,
  serviceWorkers: 'block',
})
const button = (x) => page.locator('[data-do="' + x + '"]:visible:not([inert] *)').last()
const click = (x) => button(x).click({ timeout: 7000 })
const wait = (n) => page.waitForTimeout(n)
const meter = page.locator('#stats-meter')
const screen = (name) => page.screenshot({ path: out + '/' + name + '.png' })
const rows = [],
  errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push(r.url())
})
try {
  await page.goto(pathToFileURL(resolve('releases/Breaktide-Web.html')).href)
  await click('settings')
  if ((await button('metrics').getAttribute('aria-checked')) !== 'true') await click('metrics')
  await click('quality:auto')
  await click('close')
  await click('scenario:rush')
  for (const scale of [8, 16, 32]) {
    await click('map-select')
    await click('team:0')
    await click('strength:regular')
    await click('scale:' + scale)
    await click('close')
    const t = Date.now()
    await click('start')
    await page.locator('#hud:not([hidden]) #mini-map').waitFor({ state: 'visible', timeout: 22000 })
    await page.locator('.loading').waitFor({ state: 'hidden' })
    const launchMs = Date.now() - t
    await wait(500)
    const readings = []
    await page.keyboard.down('w')
    await page.keyboard.down('Shift')
    for (let step = 0; step < 12; step++) {
      await wait(1050)
      const reading = await meter.innerText()
      assert(/^\d+ FPS/.test(reading), reading)
      const down = await page.locator('#rejoin').isVisible()
      readings.push({ step, reading, down })
      if ([0, 2, 4, 8, 11].includes(step)) await screen('front-' + scale + '-' + step)
      if (step === 1) {
        await page.keyboard.up('w')
        await page.keyboard.up('Shift')
        await page.mouse.down({ button: 'left' })
      }
      if (step === 5) await page.mouse.up({ button: 'left' })
    }
    const row = { scale, launchMs, readings }
    rows.push(row)
    console.log(scale, launchMs, readings.map((s) => parseInt(s.reading) + (s.down ? '*' : '')).join(' '))
    await page.keyboard.press('KeyP')
    await click('abandon')
    await click('quit')
    await click('page:lobby')
  }
  const result = { viewport: page.viewportSize(), browser: browser.version(), rows, errors }
  await writeFile(out + '/desktop.json', JSON.stringify(result, null, 2))
  assert.deepEqual(errors, [])
} catch (e) {
  await screen('failure').catch(() => {})
  throw e
} finally {
  await browser.close()
}
