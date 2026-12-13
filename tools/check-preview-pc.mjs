import { chromium } from 'playwright'
import { gameData } from './data.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const { ids, controls, sections, displayCode } = await gameData()
const channel = process.env.BREAKTIDE_BROWSER || 'chrome'
const browser = await chromium.launch({ headless: true, ...(channel === 'bundled' ? {} : { channel }) })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const origin = 'http://127.0.0.1:' + (process.env.PORT || 4178)
const issues = []
page.on('pageerror', (e) => issues.push(e.message))
page.on('request', (r) => {
  if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== origin) issues.push(r.url())
})
page.on('response', (r) => {
  if (r.status() >= 400) issues.push(r.url() + r.status())
})
const click = (a) =>
  page
    .locator('[data-do="' + a + '"]:visible:not([inert] *)')
    .last()
    .click()
page.setDefaultTimeout(5500)
await mkdir('output/pc', { recursive: true })
try {
  await page.goto(origin)
  await page.locator('[data-do="start"]:visible').waitFor()
  await page.keyboard.press('F1')
  await click('bindings')
  let n = 0
  for (const i of sections.keys()) {
    await click('keys:page-' + i)
    const table = await page
      .locator('.key-line button')
      .evaluateAll((rows) => rows.map((row) => [row.dataset.do, row.querySelector('kbd').textContent]))
    assert.deepEqual(
      table,
      ids.filter((a) => controls[a][0] === i).map((a) => ['keys:set-' + a, displayCode(controls[a][2])])
    )
    n += table.length
  }
  await click('close')
  await click('close')
  await click('page:operators')
  await click('inspect')
  await page.locator('#preview-canvas canvas').waitFor()
  await click('model:stride')
  await page.waitForTimeout(450)
  await page.screenshot({ path: 'output/pc/operator.png' })
  await click('close')
  await click('page:lobby')
  await click('start')
  await page.locator('#hud:not([hidden]) #mini-map').waitFor({ timeout: 15000 })
  await page.waitForTimeout(650)
  await page.keyboard.press('KeyM')
  await click('nav:supply')
  assert.match(await page.locator('.nav-card span').first().innerText(), /南侧补给/)
  await page.keyboard.press('KeyM')
  await page.locator('#pin:visible').waitFor()
  assert.deepEqual(issues, [])
  console.log(origin, n, 'bindings matched, operator preview, game and route passed')
} finally {
  await browser.close()
}
