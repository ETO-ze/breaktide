import { chromium } from 'playwright'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const out = 'output/report'
await mkdir(out, { recursive: true })
const channel = process.env.BREAKTIDE_BROWSER || 'chrome'
const browser = await chromium.launch({ headless: true, ...(channel === 'bundled' ? {} : { channel }) })
const page = await browser.newPage({ offline: true, serviceWorkers: 'block' })
page.setDefaultTimeout(5000)
const rows = JSON.parse(await readFile('docs/data/balance.json', 'utf8')).results
const errors = [],
  layouts = []
const tab = (id, k) => page.locator('#' + id + ' [data-key="' + k + '"]').click()
const shot = (name) => page.screenshot({ path: out + '/' + name + '.png', timeout: 11000 })
const set = (width, height) => page.setViewportSize({ width, height })
const pick = (id, val) => page.locator('#' + id).selectOption(val)
const view = (id) => page.locator('#' + id).evaluate((n) => n.scrollIntoView({ block: 'start' }))
const win = async (expected) =>
  assert.equal(await page.locator('.result:first-child small').textContent(), expected)
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push(r.url())
})
page.on('pageerror', (e) => errors.push(e.message))
try {
  await set(1440, 900)
  await page.goto(pathToFileURL(resolve('docs/逆潮行动-实测报告.html')).href)
  await page.waitForSelector('#chart b')
  await shot('cover')
  await win('34 / 50 局')
  let galleries = 0
  for (const g of ['android', 'squad', 'arena', 'match', 'more']) {
    await tab('shots', g)
    const list = page.locator('#gallery button')
    for (let i = 0; i < 4; i++) {
      await list.nth(i).click()
      await page.locator('#large').evaluate((e) => e.decode())
      assert(await page.locator('#large').isVisible())
      await page.keyboard.press('Escape')
      assert(await page.locator('#viewer').isHidden())
      galleries++
    }
  }
  let filters = 0
  for (const mode of ['conquest', 'rush']) {
    await tab('rules', mode)
    for (const n of ['all', '8', '16', '32']) {
      await pick('size', n)
      for (const level of ['all', 'rookie', 'regular', 'expert']) {
        await pick('difficulty', level)
        for (const team of ['all', '0', '1']) {
          await pick('team', team)
          const list = rows.filter(
            (r) =>
              r.scenario === mode &&
              (n === 'all' || r.scale === Number(n)) &&
              (level === 'all' || r.strength === level) &&
              (team === 'all' || r.team === +team)
          )
          const expected = [true, false].map((active) => {
            const filtered = list.filter((r) => r.active === active)
            return filtered.filter((r) => r.outcome === 'victory').length + ' / ' + filtered.length + ' 局'
          })
          assert.deepEqual(await page.locator('.result small').allTextContents(), expected)
          filters++
        }
      }
    }
  }
  const slow = JSON.parse(await readFile('docs/data/patrol.json', 'utf8')).results
  const crew = JSON.parse(await readFile('docs/data/crew.json', 'utf8')).results
  await tab('rules', 'extract')
  const count = (items) => items.filter((i) => i.outcome === 'extracted').length + ' / ' + items.length + ' 局'
  for (const mode of ['normal', 'surge'])
    for (const difficulty of ['all', 'rookie', 'regular', 'expert']) {
      await pick('risk', mode)
      await pick('difficulty', difficulty)
      const match = (r) => r.mode === mode && (difficulty === 'all' || r.strength === difficulty)
      const expected = [
        ...[false, true].map((flag) => count(slow.filter((x) => match(x) && x.escort === flag))),
        ...['first', 'contract', 'wait'].map((route) =>
          count(crew.filter((x) => match(x) && x.route === route))
        ),
        ...[true, false].map((active) =>
          count(
            rows.filter(
              (x) =>
                x.scenario === 'extract' &&
                x.active === active &&
                x.team === (mode === 'surge' ? 1 : 0) &&
                (difficulty === 'all' || x.strength === difficulty)
            )
          )
        ),
      ]
      assert.deepEqual(await page.locator('.result small').allTextContents(), expected)
      filters++
    }
  for (const n of [8, 16, 32]) {
    await tab('sizes', n)
    assert.equal(await page.locator('#chart b').count(), 24)
    assert.equal(await page.locator('#sample button').count(), 1)
    assert.equal(
      await page.locator('#chart div.low').count(),
      (await page.locator('#chart b').allTextContents()).filter((s) => Number(s) < 30).length
    )
  }
  await view('rate')
  await shot('performance')
  await view('bots')
  await shot('comparison')
  for (const [w, h] of [
    [1440, 900],
    [1280, 720],
    [1024, 768],
    [844, 390],
    [780, 360],
    [768, 1024],
    [568, 320],
    [414, 896],
    [390, 844],
    [360, 720],
    [320, 640],
  ]) {
    await set(w, h)
    await tab('rules', 'rush')
    await tab('shots', 'android')
    const bad = await page.evaluate(() => {
      const list = []
      for (const e of document.querySelectorAll(
        '.metrics,.proofs,button,summary,select,article,p,nav,h1,h2,.label,.plot,.tabs'
      )) {
        const b = e.getBoundingClientRect()
        if (b.width && (b.left < -1 || b.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 3))
          list.push(e.className || e.tagName)
      }
      if (document.documentElement.scrollWidth > innerWidth + 1) list.push('body')
      return list
    })
    layouts.push({ w, h, bad })
    if (w === 390 || w === 780) {
      await view('bots')
      await shot('filters-' + w)
      await view('rate')
      await shot('rates-' + w)
    }
  }
  const summary = { filters, galleries, layouts, errors }
  await writeFile(out + '/summary.json', JSON.stringify(summary, null, 2))
  console.log({ filters, galleries, layouts: layouts.length, errors, bad: layouts.filter((x) => x.bad.length) })
  assert.deepEqual(errors, [])
  assert(!layouts.some((x) => x.bad.length))
} catch (error) {
  await shot('failure').catch(() => {})
  throw error
} finally {
  await browser.close()
}
