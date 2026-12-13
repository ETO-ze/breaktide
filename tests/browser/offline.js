export default async function verifyPortable(page, entry, code) {
  const errors = [],
    external = [],
    notes = []
  const verify = (pass, label) => {
    if (!pass) throw Error(label)
    notes.push(label)
  }
  const act = (a) => page.locator('[data-do="' + a + '"]:visible:not([inert] *)').last()
  const click = async (a) => act(a).click({ timeout: 6000 })
  const shot = async (name) => page.screenshot({ path: 'output/browser/' + name + '.png', timeout: 12000 })
  const wait = (n) => page.waitForTimeout(n)
  const set = (width, height) => page.setViewportSize({ width, height })
  const press = (key) => page.keyboard.press(key)
  const text = () => page.locator('body').innerText()
  const enter = async () => {
    await click('start')
    await page.locator('#hud:not([hidden]) #mini-map').waitFor({ state: 'visible', timeout: 14000 })
    await wait(570)
  }
  const leave = async () => {
    await press('KeyP')
    await click('abandon')
    await click('quit')
    await page.locator('.report').waitFor({ state: 'visible' })
    await click('page:lobby')
  }
  const visit = async (goal) => {
    await click(goal)
    await wait(90)
  }
  const badControls = () =>
    page.evaluate(() => {
      const buttons = document.querySelectorAll('#menu button:not([disabled])')
      const bad = []
      for (const el of buttons) {
        const b = el.getBoundingClientRect()
        if (!b.height || !b.width) continue
        if (
          b.x < -0.55 ||
          b.right > innerWidth + 0.55 ||
          b.top < -0.55 ||
          (b.top > innerHeight - 1 && innerHeight < innerWidth)
        )
          bad.push(el.dataset.do + ' bounds')
        else if (
          b.bottom <= innerHeight &&
          b.top >= 0 &&
          !el.contains(document.elementFromPoint(b.x + b.width * 0.5, b.y + b.height * 0.5))
        )
          bad.push(el.dataset.do + ' overlap')
      }
      return bad
    })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) external.push(req.url())
  })
  const context = page.context()
  page.setDefaultTimeout(6000)
  let layouts = 0,
    equipment = 0
  const tags = []
  const checkLabels = async (w, h) => {
    await set(w, h)
    await wait(180)
    const observations = await page.evaluate(async () => {
      const seen = (query) =>
        Array.from(document.querySelectorAll(query), (el) => el.getBoundingClientRect()).filter(
          (r) => r.width && r.height
        )
      let labels = 0,
        collisions = 0,
        names = 0
      const frames = 16
      for (let i = 0; i < frames; i++) {
        await new Promise(requestAnimationFrame)
        const reserved = seen(
          '.radar-wrap,.hud-right,#bearing,#clock,#combat-bar,#zones,#move-stick,#fire,#focus,#hud.touch [data-pad]'
        )
        names += seen('.unit-tag.close em').length
        for (const a of seen('.unit-tag')) {
          labels++
          if (
            reserved.some((b) => a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left)
          )
            collisions++
        }
      }
      return { width: innerWidth, height: innerHeight, frames, labels, names, collisions }
    })
    tags.push(observations)
    verify(observations.collisions === 0, 'No unit tags cover controls at ' + w + 'x' + h)
  }
  await context.setOffline(true)
  try {
    await page.goto(entry, { waitUntil: 'load' })
    verify(page.url().startsWith('file:'), 'Using the portable HTML')
    await set(1440, 900)
    await page.reload({ waitUntil: 'load' })
    await act('start').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await shot('home')
    await click('settings')
    if ((await act('touch').getAttribute('aria-checked')) !== 'true') await click('touch')
    await click('close')
    for (const [w, h] of [
      [1440, 900],
      [1280, 720],
      [1112, 834],
      [960, 540],
      [844, 390],
      [780, 360],
      [667, 375],
      [568, 320],
      [390, 844],
      [360, 640],
      [412, 920],
      [768, 1024],
      [2560, 1080],
    ]) {
      await set(w, h)
      for (const screen of ['lobby', 'operators', 'gear']) {
        await visit('page:' + screen)
        const bad = await badControls()
        if (bad.length) errors.push([w, h, screen, bad])
        layouts++
      }
    }
    await set(1366, 768)
    const before = await page.locator('button.balance').innerText()
    for (const [slot, items] of Object.entries({
      device: ['echo', 'flux', 'tide', 'sun'],
      secondary: ['spark', 'twin'],
      helmet: ['cap', 'reef', 'abyss'],
      suit: ['weave', 'seal', 'shell'],
      vest: ['line', 'cell', 'aid'],
      bag: ['scout', 'cargo', 'trail'],
    })) {
      await click('slot:' + slot)
      for (const id of items) {
        await click('item:' + id)
        await click('inspect')
        await page.locator('#preview-canvas canvas, #preview-canvas img').waitFor({ timeout: 7000 })
        if (id === 'cargo') await shot('preview')
        await click('close')
        equipment++
      }
    }
    verify(before === (await page.locator('button.balance').innerText()), 'Inspecting gear costs no credits')
    await click('slot:device')
    await click('presets')
    await click('store:0')
    await click('close')
    await click('item:tide')
    await click('equip')
    await click('buy')
    verify((await page.locator('button.balance').innerText()).includes('2,800'), 'Unlock debited once')
    await click('presets')
    await click('recall:0')
    verify((await act('slot:device').innerText()).includes('回响'), 'Saved preset restored')
    await click('page:operators')
    await click('role:kite')
    await click('page:lobby')
    await click('scenario:conquest')
    await click('map-select')
    await click('team:0')
    await click('scale:32')
    await click('strength:expert')
    await click('close')
    await set(844, 390)
    await enter()
    await shot('conquest')
    for (const [w, h] of [
      [568, 320],
      [780, 360],
      [1280, 720],
      [844, 390],
    ])
      await checkLabels(w, h)
    verify(
      tags.some((sample) => sample.names > 0) && tags.every((sample) => sample.labels > 0),
      'Unit labels remain visible after resizing'
    )
    await click('tactical')
    await click('order:1')
    await page.locator('#objective').getByText('分队前往 B 点').waitFor()
    await click('inventory')
    await shot('board')
    verify((await page.locator('.score-line:not(.labels)').count()) === 64, '64 participants counted')
    await click('resume')
    await click('swap')
    await click('skill')
    await press('KeyC')
    await wait(180)
    await press('Space')
    await wait(180)
    await press('KeyP')
    const t = await page.locator('.pause-status').innerText()
    await wait(1280)
    verify(t === (await page.locator('.pause-status').innerText()), 'Pause freezes timer')
    await click('deploy')
    await click('deploy-role:warden')
    await click('deploy-slot:device')
    verify((await act('deploy-slot:device').innerText()).includes('潮汐'), 'Reserve uses only unlocked items')
    await set(640, 320)
    await shot('redeploy-small')
    await click('deploy-kit:0')
    verify((await act('deploy-slot:device').innerText()).includes('回响'), 'Switch reserve kit by preset')
    await set(1366, 768)
    await shot('redeploy')
    await click('deploy-confirm')
    await press('KeyP')
    verify((await act('deploy').innerText()).includes('磐石'), 'Pending duty change')
    verify((await page.locator('.pause-status').innerText()).includes('云雀'), 'Active operator unchanged')
    await click('deploy')
    await click('deploy-kit:now')
    await click('deploy-confirm')
    await press('F6')
    verify(
      (await act('deploy-role:kite').getAttribute('aria-pressed')) === 'true',
      'Canceled reserve returns to current kit'
    )
    await press('F6')
    await leave()
    await set(1280, 720)
    await click('scenario:rush')
    await click('map-select')
    await click('team:1')
    await click('scale:16')
    await click('strength:regular')
    await click('close')
    await click('settings')
    await click('quality:basic')
    await click('close')
    await enter()
    await shot('rush-basic')
    verify((await text()).includes('防守 A'), 'Rush defender objective')
    await leave()
    await click('scenario:extract')
    await click('settings')
    await click('quality:auto')
    await click('close')
    await enter()
    await page.keyboard.down('w')
    try {
      await page.locator('#pickup:visible').waitFor({ timeout: 7000 })
    } finally {
      await page.keyboard.up('w')
    }
    await press('KeyF')
    await press('Tab')
    verify((await text()).includes('工业硬盘'), 'First cache in inventory')
    await shot('cargo')
    await press('Tab')
    await leave()
    await page.reload()
    await click('page:history')
    const history = await text()
    await shot('history')
    verify(history.includes('0/2') && history.includes('0/1'), 'Progress after restart')
    verify(history.includes('2,800'), 'No extra credit for quitting')
    await click('settings')
    await click('transfer')
    const box = page.locator('#save-code')
    await box.fill(code.slice(0, -1))
    await click('review-code')
    verify((await text()).includes('存档码无效'), 'Reject a truncated code')
    await box.fill(code)
    await click('review-code')
    await wait(2400)
    await shot('transfer-confirm')
    verify((await act('apply-save').count()) === 1, 'Review before replacing')
    await click('close')
    verify((await text()).includes('2,800'), 'Cancel import preserves the balance')
    await click('review-code')
    await click('apply-save')
    await page.reload()
    verify(
      (await text()).includes('2,600') && (await text()).includes('铆钉'),
      'Second profile survived reload'
    )
    await click('settings')
    verify((await act('touch').getAttribute('aria-checked')) === 'true', 'Touch preference preserved')
    await click('transfer')
    await click('previous-code')
    await click('apply-save')
    await page.reload()
    await click('page:history')
    verify((await text()).includes('2,800') && (await text()).includes('0/2'), 'Previous progress restored')
    await click('page:lobby')
    await click('scenario:extract')
    await click('map-select')
    await click('mode:normal')
    await click('escort:crew')
    await click('strength:regular')
    await set(780, 360)
    await shot('squad-config')
    await click('close')
    await page.reload()
    await act('start').waitFor()
    verify((await act('map-select').innerText()).includes('AI 小队'), 'Team selection survived reload')
    await enter()
    const team = page.locator('#crew-control')
    verify(
      (await team.innerText()).includes('白帆') && (await team.innerText()).includes('铆钉'),
      'Two local partners'
    )
    await team.click()
    verify(await act('escort-order:exit').isDisabled(), 'No exit command without goods')
    await shot('squad-map-small')
    await click('escort-order:search')
    await wait(1250)
    await shot('squad-leader')
    verify((await team.innerText()).includes('找货箱'), 'AI scout follows the map order')
    await page.keyboard.down('w')
    try {
      await page.locator('#pickup:visible').waitFor({ timeout: 6000 })
    } finally {
      await page.keyboard.up('w')
    }
    await press('KeyF')
    await wait(280)
    verify((await team.innerText()).includes('随行'), 'Crew regroups after pickup')
    await set(1280, 720)
    await press('KeyM')
    await shot('squad-map')
    await click('escort-order:exit')
    await wait(980)
    await shot('squad-going')
    await page.keyboard.down('Shift')
    await page.keyboard.down('w')
    try {
      await page
        .getByText('正在撤离，请留在圈内', { exact: true })
        .waitFor({ state: 'visible', timeout: 19000 })
    } finally {
      await page.keyboard.up('w')
      await page.keyboard.up('Shift')
    }
    await shot('squad-hold')
    await page.locator('.report').waitFor({ state: 'visible', timeout: 14000 })
    await shot('squad-done')
    verify(
      (await text()).includes('撤离成功') && (await text()).includes('三人小队'),
      'Completed a crew extraction'
    )
    await click('page:warehouse')
    await page.reload()
    await click('page:warehouse')
    verify(
      (await text()).includes('工业硬盘') && (await text()).includes('650'),
      'Extracted goods persist after reopening'
    )
    await click('page:lobby')
    await click('map-select')
    await click('mode:surge')
    await click('escort:alone')
    await click('strength:expert')
    verify((await text()).includes('8 秒橙圈'), 'Visible signal warning when choosing elite surge')
    await shot('expert-config')
    await click('close')
    await enter()
    await page.keyboard.down('w')
    try {
      await page.locator('#pickup:visible').waitFor({ timeout: 6000 })
    } finally {
      await page.keyboard.up('w')
    }
    await press('KeyF')
    await page.getByText(/开箱信号 8 秒/).waitFor({ state: 'visible', timeout: 3000 })
    await shot('expert-cache')
    await press('KeyM')
    const map = page.locator('#tactical-map')
    await map.waitFor({ state: 'visible' })
    const orange = () =>
      map.evaluate((c) => {
        const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        let n = 0
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i] === 255 && pixels[i + 1] === 146 && pixels[i + 2] === 61) n++
        return n
      })
    await wait(240)
    verify((await orange()) > 50 && (await text()).includes('橙圈'), 'Recovery cache leaves a map signal')
    await shot('expert-signal')
    await set(780, 360)
    await wait(300)
    await shot('expert-small')
    await press('KeyM')
    await leave()
    verify(external.length === 0, 'No HTTP requests in offline browser')
    return { complete: true, layouts, equipment, tags, notes, external, errors }
  } finally {
    await context.setOffline(false)
  }
}
