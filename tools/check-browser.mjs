import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gameData } from './data.mjs'
import { chromium } from 'playwright'
import verifyPortable from '../tests/browser/offline.js'

const entry = pathToFileURL(resolve('releases/Breaktide-Web.html')).href
const out = resolve('output/browser')
await mkdir(out, { recursive: true })
const channel = process.env.BREAKTIDE_BROWSER || 'chrome'
const browser = await chromium.launch({ headless: true, ...(channel === 'bundled' ? {} : { channel }) })
const context = await browser.newContext({ offline: true, serviceWorkers: 'block' })
const page = await context.newPage()
try {
  const { fresh, equip, encodeTransfer } = await gameData()
  const other = fresh()
  other.role = 'bolt'
  equip(other, 'shell')
  other.warehouse.push({ item: 'disk', value: 650 })
  const summary = await verifyPortable(page, entry, encodeTransfer(other))
  console.log(summary)
  await writeFile(resolve(out, 'summary.json'), JSON.stringify(summary, null, 2))
  if (!summary.complete || summary.errors.length || summary.external.length) process.exitCode = 1
} catch (error) {
  await page.screenshot({ path: resolve(out, 'error.png') }).catch(() => {})
  throw error
} finally {
  await context.close()
  await browser.close()
}
