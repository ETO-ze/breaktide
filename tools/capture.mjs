import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = resolve('output/footage')
await mkdir(dir, { recursive: true })
const viewport = { width: 1280, height: 720 }
const browser = await chromium.launch({ channel: process.env.BREAKTIDE_BROWSER || 'chrome', headless: true })
const entry = pathToFileURL(resolve('releases/Breaktide-Web.html')).href
const summaries = {}

async function film(name, touch, procedure) {
  if (process.argv[2] && process.argv[2] !== name) return
  const context = await browser.newContext({
    viewport,
    offline: true,
    hasTouch: touch,
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url())
  })
  // Record only the game's own Web Audio mix. This creates a synthetic
  // destination inside this isolated page. No microphone or system capture.
  await page.addInitScript(() => {
    const original = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (destination, ...args) {
      if (!window.captureMix && destination === this.context.destination) {
        const mix = this.context.createMediaStreamDestination()
        original.call(this, mix)
        const chunks = [],
          rec = new MediaRecorder(mix.stream, { mimeType: 'audio/webm;codecs=opus' })
        rec.ondataavailable = (e) => chunks.push(e.data)
        const started = performance.now()
        rec.start(500)
        window.captureMix = async () => {
          await new Promise((done) => {
            rec.onstop = done
            rec.stop()
          })
          const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer())
          let data = ''
          for (let i = 0; i < bytes.length; i += 4096)
            data += String.fromCharCode(...bytes.subarray(i, i + 4096))
          return { base64: btoa(data), started }
        }
      }
      return original.call(this, destination, ...args)
    }
  })
  await page.goto(entry, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  const get = (a) => page.locator('[data-do="' + a + '"]:visible:not([inert] *)').last()
  const wait = (n) => page.waitForTimeout(n)
  const fire = async () => {
    if (touch) {
      const area = await page.locator('#fire').boundingBox()
      await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2)
    }
    await page.mouse.down()
  }
  const key = page.keyboard,
    press = (k) => key.press(k)
  const click = async (a, n = 0) => {
    if (touch) await get(a).tap({ timeout: 4500 })
    else await get(a).click({ timeout: 4500 })
    if (n) await wait(n)
  }
  const shot = async (id) => {
    await page.screenshot({ path: dir + '/' + id + '.png', timeout: 12000 })
  }
  const start = async () => {
    await click('start')
    await page.locator('#hud:not([hidden]) #mini-map').waitFor({ timeout: 13000 })
    await wait(390)
  }
  const race = async (n) => {
    await key.down('Shift')
    await key.down('w')
    await wait(n)
    await key.up('w')
    await key.up('Shift')
  }
  const begin = async () => {
    await page.screencast.start({ path: dir + '/' + name + '.webm', size: viewport, fps: 30, quality: 95 })
    return page.evaluate(() => performance.now())
  }
  let zero = 0
  const record = async () => {
    zero = await begin()
  }
  try {
    await procedure({ page, start, get, click, press, race, wait, shot, key, record })
    const stopped = await page.evaluate(() => performance.now())
    // Stop both streams now. Waiting for the video encoder to drain before
    // stopping the audio recorder would keep a tail unrelated to gameplay.
    const [audio] = await Promise.all([page.evaluate(() => window.captureMix()), page.screencast.stop()])
    await writeFile(dir + '/' + name + '-mix.webm', Buffer.from(audio.base64, 'base64'))
    const result = { name, duration: (stopped - zero) / 1000, offset: Math.round(audio.started - zero), errors }
    if (errors.length) throw Error(JSON.stringify(errors))
    summaries[name] = result
    await writeFile(dir + '/' + name + '.json', JSON.stringify(result))
    console.log(result)
  } catch (e) {
    await shot(name + '-error')
    throw e
  } finally {
    await context.close()
  }
}
try {
  await film('harbor', false, async ({ page, start, click, press, key, wait, shot, record }) => {
    await record()
    await wait(1450)
    await shot('lobby')
    await click('page:operators', 510)
    await click('role:ember', 1030)
    await shot('roster')
    await click('role:bolt', 930)
    await click('role:kite', 850)
    await click('role:vanguard', 300)
    await click('inspect', 550)
    await click('model:stride', 650)
    await shot('portrait3d')
    await wait(1120)
    await click('close', 270)
    await click('page:gear', 560)
    await click('item:tide', 780)
    await shot('armory')
    await click('inspect', 800)
    await shot('hardware')
    await wait(820)
    await click('close', 480)
    await click('equip', 520)
    await click('buy', 680)
    await click('page:lobby', 780)
    await start()
    await shot('dock')
    await wait(270)
    await key.down('w')
    try {
      await page.locator('#pickup:visible').waitFor({ timeout: 4300 })
    } finally {
      await key.up('w')
    }
    await wait(530)
    await shot('loot')
    await press('KeyF')
    await wait(340)
    await press('Tab')
    await wait(645)
    await shot('inventory')
    await wait(420)
    await press('Tab')
    await press('KeyX')
    await wait(420)
    await press('KeyM')
    await wait(560)
    await shot('dockmap')
    await wait(720)
    await press('KeyM')
    await key.down('w')
    await fire()
    try {
      await wait(2030)
      await shot('contact')
      await page.mouse.up()
      await key.down('Shift')
      await wait(1770)
      await fire()
      await wait(1920)
      await page.mouse.up()
      await wait(1420)
      await fire()
      await page
        .getByText('正在撤离，请留在圈内', { exact: true })
        .waitFor({ state: 'visible', timeout: 18000 })
      await wait(145)
    } finally {
      await key.up('w')
      await key.up('Shift')
      await page.mouse.up()
    }
    await wait(760)
    await shot('extracting')
    await page.getByText('撤离成功', { exact: true }).waitFor({ timeout: 9800 })
    await wait(680)
    await shot('result')
    await wait(820)
    await click('page:warehouse', 750)
    await shot('stock')
    await wait(630)
  })
  await film('squad', true, async ({ page, start, click, wait, shot, record }) => {
    await click('role:pilot', 270)
    await record()
    await wait(550)
    await click('map-select', 360)
    await click('escort:crew', 750)
    await click('close', 400)
    await start()
    const stick = await page.locator('#move-stick').boundingBox()
    if (!stick) throw Error('Touch controls missing')
    const forward = async (stop) => {
      const x = stick.x + stick.width * 0.5,
        y = stick.y + stick.height * 0.5
      await page.mouse.move(x, y)
      await page.mouse.down()
      try {
        await page.mouse.move(x, y - stick.height * 0.44, { steps: 4 })
        await stop()
      } finally {
        await page.mouse.up()
      }
    }
    await page.locator('#crew-control').tap()
    await wait(630)
    await click('escort-order:search', 1150)
    await shot('squad-scout')
    await forward(() => page.locator('#pickup:visible').waitFor({ timeout: 4200 }))
    await wait(370)
    await click('pick', 450)
    await page.locator('#crew-control').tap()
    await wait(510)
    await shot('squad-order')
    await click('escort-order:exit', 1230)
    await shot('squad-run')
    await forward(() =>
      page.getByText('正在撤离，请留在圈内', { exact: true }).waitFor({ state: 'visible', timeout: 18500 })
    )
    await wait(1050)
    await shot('squad-beacon')
    await page.getByText('撤离成功', { exact: true }).waitFor({ timeout: 10000 })
    await wait(1100)
    await shot('squad-out')
  })
  await film('control', false, async ({ page, click, press, wait, shot, key, race, start, record }) => {
    await click('role:drift', 180)
    await click('scenario:conquest', 410)
    await record()
    await wait(620)
    await click('map-select', 280)
    await click('scale:16', 480)
    await shot('conquest-config')
    await wait(480)
    await click('close', 520)
    await start()
    await press('KeyM')
    await wait(430)
    await shot('battlemap')
    await wait(665)
    await click('order:1', 220)
    await press('KeyX')
    await race(3730)
    await key.down('w')
    await fire()
    await wait(790)
    await shot('conquest')
    await wait(960)
    await key.up('w')
    await wait(750)
    await page.mouse.up()
    await press('Tab')
    await wait(420)
    await shot('scoreboard')
    await wait(875)
  })
  await film('breakthrough', true, async ({ page, click, press, wait, shot, key, race, start, record }) => {
    await click('role:warden', 240)
    await click('scenario:rush', 420)
    await record()
    await wait(590)
    await click('map-select', 310)
    await click('scale:32', 310)
    await click('strength:rookie', 430)
    await shot('rush-config')
    await wait(400)
    await click('close', 550)
    await start()
    await shot('rush-approach')
    await key.down('Shift')
    await key.down('w')
    await wait(2100)
    await click('skill')
    await wait(880)
    await key.up('w')
    await key.up('Shift')
    await wait(180)
    await shot('rush')
    await fire()
    await wait(1640)
    await page.mouse.up()
    await click('swap', 380)
    await fire()
    await wait(1150)
    await page.mouse.up()
    await wait(320)
    await shot('rush-action')
    await click('inventory', 480)
    await shot('rush-score')
    await wait(940)
    await click('tactical', 370)
    await shot('rush-map')
    await wait(840)
    await click('resume', 950)
    await press('KeyP')
    await wait(520)
    await click('deploy', 670)
    await click('deploy-role:mender', 820)
    await shot('new-duty')
    await click('deploy-confirm', 980)
  })
} finally {
  await browser.close()
}
