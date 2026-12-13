import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { gameData } from './data.mjs'

const url = pathToFileURL(resolve(process.argv[2] || 'docs/逆潮行动-设计手册.html')).href
const out = resolve('output/guide')
await mkdir(out, { recursive: true })
const channel = process.env.BREAKTIDE_BROWSER || 'chrome'
const data = await gameData()
const browser = await chromium.launch({ headless: true, ...(channel === 'bundled' ? {} : { channel }) })
const context = await browser.newContext({ offline: true, serviceWorkers: 'block', reducedMotion: 'reduce' })
const page = await context.newPage()
const errors = [],
  screens = [],
  layouts = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push(r.url())
})
const click = (sel) => page.locator(sel).first().click({ timeout: 3400 })
const text = (sel) => page.locator(sel).innerText()
const show = async (section, name) => {
  await page.locator(section).evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await page.waitForTimeout(140)
  await page.screenshot({ path: resolve(out, name + '.png') })
  screens.push(name)
}
try {
  await page.goto(url)
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(
      Object.values(window.art).map(async (src) => {
        const pic = new Image()
        pic.src = src
        await pic.decode()
      })
    )
  })
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1024, 768],
    [844, 390],
    [768, 1024],
    [667, 375],
    [480, 800],
    [390, 844],
    [360, 800],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(90)
    const audit = await page.evaluate(() => {
      const bad = []
      const all = [
        ...document.querySelectorAll(
          'button,a,section,.panel,h1,h2,h3,.gallery span,.tools,.builder,#hud-shot'
        ),
      ]
      for (const el of all) {
        const b = el.getBoundingClientRect()
        if (!b.width || !b.height) continue
        if (
          b.left < -3 ||
          b.right > innerWidth + 3 ||
          (el.scrollWidth > el.clientWidth + 4 && getComputedStyle(el).display !== 'inline')
        )
          bad.push([
            el.id || el.className || el.tagName,
            el.innerText.slice(0, 40),
            Math.round(b.right),
            el.scrollWidth,
            el.clientWidth,
          ])
      }
      return { width: innerWidth, height: innerHeight, scrollWidth: document.body.scrollWidth, bad }
    })
    layouts.push(audit)
    if (width === 1440 || width === 390) {
      for (const id of ['cover', 'missions', 'roster', 'loadout', 'goods', 'hud', 'files'])
        await show('#' + id, id + '-' + width)
    }
    if (width === 844) await show('#hud-shot', 'touch-landscape')
  }
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    for (const [id, m] of Object.entries(data.scenarios)) {
      await click('[data-mode="' + id + '"]')
      assert.match(await text('#mode-shot'), new RegExp(m.map))
    }
    for (const [id, op] of Object.entries(data.operators)) {
      await click('[data-role="' + id + '"]')
      assert.ok((await text('#bio')).includes(op.skill))
      assert.ok((await text('#attr')).includes(op.name))
    }
    await click('[data-role="vanguard"]')
    await click('[data-kit="start"]')
    const testKit = { ...data.starter }
    for (const slot of data.slots) {
      await click('[data-slot="' + slot + '"]')
      for (const id of data.gearIds.filter((key) => data.gear[key].slot === slot)) {
        await click('[data-gear="' + id + '"]')
        testKit[slot] = id
        const stats = data.stats(testKit, 'vanguard', slot === 'secondary')
        const price = data.slots.reduce((t, s) => t + data.gear[testKit[s]].price, 0)
        assert.equal(await text('#item h3'), data.gear[id].name)
        assert.equal(await text('#attr .price b'), data.credits(price))
        assert.equal(await text('#attr .stats div:first-child b'), String(stats.shield))
        assert.equal(await text('#attr .stats div:last-child b'), String(stats.energy))
      }
    }
    await click('[data-kit="expedition"]')
    await click('[data-clear]')
    await click('[data-risk="normal"]')
    for (const x of ['ship', 'radio', 'archive', 'core', 'disk']) await click('[data-add="' + x + '"]')
    assert.ok((await text('#bag-note')).includes('不够'))
    assert.equal(await text('#bag .price b'), '15,400')
    await click('[data-risk="surge"]')
    assert.equal(await text('#bag .price b'), '23,100')
    await click('[data-drop="0"]')
    assert.equal(await text('#bag .price b'), '12,900')
    await click('[data-kit="start"]')
    assert.ok((await text('#bag-note')).includes('移出'))
    for (const layout of ['pc', 'touch']) {
      await click('[data-layout="' + layout + '"]')
      for (let i = 0; i < 5; i++) {
        await click('[data-pin="' + i + '"]')
        assert.equal(await page.locator('[data-note="' + i + '"]').getAttribute('aria-pressed'), 'true')
      }
    }
    await click('#device-tabs [data-image]')
    assert.equal(await page.locator('#viewer').isVisible(), true)
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#viewer').isVisible(), false)
  }
  const fail = layouts.filter((x) => x.bad.length || x.scrollWidth > x.width + 1)
  console.log(JSON.stringify({ layouts: layouts.length, visuals: screens.length, errors, fail }, null, 2))
  await writeFile(resolve(out, 'summary.json'), JSON.stringify({ layouts, errors, screens }, null, 2))
  if (errors.length || fail.length) process.exitCode = 1
} catch (error) {
  await page.screenshot({ path: resolve(out, 'error.png') }).catch(() => {})
  throw error
} finally {
  await context.close()
  await browser.close()
}
