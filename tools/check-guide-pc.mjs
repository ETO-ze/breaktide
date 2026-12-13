import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { gameData } from './data.mjs'
const { ids, controls, sections } = await gameData()
const channel = process.env.BREAKTIDE_BROWSER || 'chrome'
const browser = await chromium.launch({ headless: true, ...(channel === 'bundled' ? {} : { channel }) })
const page = await browser.newPage({ offline: true, serviceWorkers: 'block' })
const issues = []
page.on('pageerror', (e) => issues.push(e.message))
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) issues.push(r.url())
})
await mkdir('output/pc', { recursive: true })
try {
  await page.goto(pathToFileURL(resolve(process.argv[2] || 'docs/pc/PC-Guide.html')).href)
  const keys = page.locator('.keylist div:visible')
  assert.equal(await keys.count(), ids.length)
  for (const [i, section] of sections.entries()) {
    await page.getByRole('button', { name: section }).click()
    assert.equal(await keys.count(), ids.filter((k) => controls[k][0] === i).length)
  }
  await page.locator('input').fill('侧身')
  assert.equal(await keys.count(), 2)
  await page.getByRole('button', { name: '全部' }).click()
  assert.equal(await keys.count(), ids.length)
  await page.locator('summary').click()
  assert.ok((await page.locator('details[open] li').count()) >= 70)
  assert.ok(
    await page.evaluate(
      () =>
        Array.from(document.images).length === 8 &&
        Array.from(document.images).every((x) => x.complete && x.naturalWidth > 0)
    )
  )
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  for (const width of [1440, 960, 390]) {
    await page.setViewportSize({ width, height: 870 })
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      String(width)
    )
    if (width === 1440) await page.screenshot({ path: 'output/pc/guide.png' })
  }
  assert.deepEqual(issues, [])
  console.log('PC manual – all categories, search, checks, 8 images and 3 widths passed offline.')
} finally {
  await browser.close()
}
