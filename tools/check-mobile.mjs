import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const out = 'output/mobile'
await mkdir(out, { recursive: true })
const file = pathToFileURL(resolve(process.argv[2] || 'releases/Breaktide-Web.html')).href
const channel = process.env.BREAKTIDE_BROWSER || 'chrome'
const browser = await chromium.launch({ headless: true, ...(channel === 'bundled' ? {} : { channel }) })
const phone = { width: 780, height: 360 }
const ctx = await browser.newContext({
  viewport: phone,
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  offline: true,
  serviceWorkers: 'block',
  locale: 'zh-CN',
})
const page = await ctx.newPage()
page.setDefaultTimeout(5200)
const cdp = await ctx.newCDPSession(page)
await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
// Keep the file:// document's navigator.onLine state in sync with Playwright's network block.
const offline = async () => {
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  })
}
await offline()
const result = {
  browser: browser.version(),
  platform: 'Chrome mobile emulation',
  offline: true,
  deviceScaleFactor: 2,
  errors: [],
  external: [],
  checks: [],
  layouts: [],
  captures: [],
  complete: false,
}
page.on('pageerror', (e) => result.errors.push(e.message))
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) result.external.push(r.url())
})
const verify = (pass, label, detail = '') => {
  if (!pass) throw Error(label + ' ' + detail)
  result.checks.push(label)
  console.log(label)
}
const wait = (time) => page.waitForTimeout(time)
const el = (selector) => page.locator(selector)
const act = (id) => el(`[data-do="${id}"]:visible:not([inert] *)`).last()
const pad = (id) => el(`#hud [data-pad="${id}"]`)
const read = (s) => el(s).textContent()
const shot = async (name) => {
  await wait(140)
  await page.screenshot({ path: out + '/' + name + '.png', timeout: 12000 })
  result.captures.push(name)
}
const tap = async (loc) => {
  await loc.tap()
  await wait(70)
}
const press = (id) => tap(pad(id))
const choose = (id) => tap(act(id))
const closed = () => el('#modal').waitFor({ state: 'hidden' })
const center = async (loc) => {
  const box = await loc.boundingBox()
  if (!box) throw Error('不可见的触摸目标 ' + loc)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, height: box.height }
}
const expectText = async (s, partial, label = partial) => {
  await el(s).filter({ hasText: partial }).first().waitFor({ state: 'attached' })
  verify(true, label)
}
const expectPanel = async (partial) => {
  await el('#modal:visible').filter({ hasText: partial }).waitFor()
  verify(true, '打开' + partial)
}
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('breaktide.controls.touch.v1')))
const launch = async () => {
  await choose('start')
  await pad('stick').waitFor({ state: 'visible', timeout: 18000 })
  await el('.loading').waitFor({ state: 'hidden' })
  await wait(450)
}
const leave = async () => {
  await press('pause')
  await choose('abandon')
  await choose('quit')
  await el('.report').waitFor()
  await choose('page:lobby')
}
const more = async (action) => {
  await press('more')
  await choose(action)
}

// Send native browser touch streams, not synthetic page-side events. Coordinates are in CSS pixels.
const touch = (type, ...points) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map(({ x, y }, id) => ({ id, x, y, radiusX: 2, radiusY: 2, force: 0.55 })),
  })
const touchStart = (...points) => touch('touchStart', ...points)
const touchMove = (...points) => touch('touchMove', ...points)
const touchEnd = () => touch('touchEnd')
const hold = async (id, measure, delay = 480) => {
  const p = await center(pad(id))
  await touchStart(p)
  try {
    await wait(delay)
    if (measure) await measure()
  } finally {
    await touchEnd()
  }
  await wait(150)
}
const drag = async (p, q) => {
  await touchStart(p)
  try {
    for (let i = 1; i <= 8; i++) {
      await touchMove({ x: p.x + ((q.x - p.x) * i) / 8, y: p.y + ((q.y - p.y) * i) / 8 })
      await wait(15)
    }
  } finally {
    await touchEnd()
  }
  await wait(120)
}
const drive = async (destination, dx = 0, dy = -1, timeout = 8000) => {
  const p = await center(pad('stick'))
  await touchStart(p)
  try {
    await touchMove({ x: p.x + dx * p.width * 0.48, y: p.y + dy * p.height * 0.48 })
    await destination.waitFor({ state: 'visible', timeout })
  } finally {
    await touchEnd()
  }
  await wait(80)
}
const status = async (state) => {
  await el('#stance:not([hidden])').filter({ hasText: state }).waitFor({ state: 'attached' })
  verify(true, state)
}
async function checkHitAreas(scenario) {
  const observation = await page.evaluate(() => {
    const pads = Array.from(document.querySelectorAll('#hud [data-pad]'))
      .map((e) => {
        const b = e.getBoundingClientRect()
        const samples = [
          [0, 0],
          [0.29, 0],
          [-0.29, 0],
          [0, 0.29],
          [0, -0.29],
        ]
        const targets = samples.map(([x, y]) =>
          document.elementFromPoint(b.x + b.width * (0.5 + x), b.y + b.height * (0.5 + y))
        )
        const target = targets.find((t) => !t || !e.contains(t))
        return {
          id: e.dataset.pad,
          x: b.x,
          y: b.y,
          w: b.width,
          h: b.height,
          hit: target === undefined,
          target: target?.closest('[data-pad]')?.dataset.pad || target?.id || target?.tagName,
        }
      })
      .filter((row) => row.w && row.h)
    const missed = pads.filter(
      (e) => !e.hit || e.x < -1 || e.y < -1 || e.x + e.w > innerWidth + 1 || e.y + e.h > innerHeight + 1
    )
    const minSide = Math.floor(Math.min(...pads.map((p) => Math.min(p.w, p.h))))
    return { width: innerWidth, height: innerHeight, visible: pads.length, missed, minSide }
  })
  result.layouts.push({ scenario, ...observation })
  const { width, height, visible, missed } = observation
  verify(
    visible === 29 && !missed.length,
    `${scenario}　${width} × ${height}　${visible} 个按钮均在屏内，按钮中心及四周触点可用`,
    JSON.stringify(missed)
  )
}

const editBtn = (id) => el(`.touch-editor [data-edit="${id}"]`)
const edit = (id) => tap(editBtn(id))
const editPad = (id) => el(`.touch-editor [data-pad="${id}"]`)
const adjust = async (id, ratio) => {
  const control = el('#touch-' + id)
  const box = await center(control)
  const [v, min, max] = await control.evaluate((e) => [e.valueAsNumber, Number(e.min), Number(e.max)])
  const point = (t) => ({ x: box.x + (t - 0.5) * (box.width - 18), y: box.y })
  await drag(point((v - min) / (max - min)), point(ratio))
  const next = Number(await control.inputValue())
  verify(Math.abs(v - next) >= 10, '触摸调整' + (id === 'size' ? '尺寸' : '透明度') + '　' + v + ' → ' + next)
  return next
}
async function checkEditor() {
  await shot('lobby')
  await choose('settings')
  await choose('touch-layout')
  await editPad('fire').waitFor()
  await edit('fold')
  await edit('fold')
  verify(await el('#touch-size').isVisible(), '收起后可再次展开编辑工具栏')
  const original = await center(editPad('fire'))
  verify((await el('.touch-editor [data-pad]').count()) === 29, '编辑器包含全部 29 个操作位')
  await shot('editor-default')
  const target = { x: phone.width * 0.63, y: phone.height * 0.53 }
  await drag(original, target)
  const moved = await center(editPad('fire'))
  verify(
    Math.hypot(moved.x - original.x, moved.y - original.y) > 100 &&
      Math.hypot(moved.x - target.x, moved.y - target.y) < 8,
    '将右侧脉冲按钮拖到新位置'
  )
  const size = await adjust('size', 0.2)
  const opacity = await adjust('opacity', 0.4)
  const resized = await center(editPad('fire'))
  verify(
    resized.width + 5 < original.width && Math.abs((100 * resized.width) / original.width - size) < 2,
    '画面实时预览尺寸变化'
  )
  await shot('editor-custom')
  await edit('save')
  const config = await stored()
  verify(
    config?.fire.size === size &&
      config.fire.opacity === opacity &&
      Math.abs(config.fire.x - 63) < 2 &&
      Math.abs(config.fire.y - 53) < 2,
    '保存位置、尺寸与透明度'
  )
  result.edited = config.fire
  await choose('close')
  await page.reload()
  await offline()
  await act('start').waitFor()
  await choose('settings')
  await choose('touch-layout')
  const again = await center(editPad('fire'))
  verify(
    Math.hypot(resized.x - again.x, resized.y - again.y) < 2 && Math.abs(again.width - resized.width) < 2,
    '刷新后编辑器保留位置和大小'
  )
  await drag(again, { x: again.x - 75, y: again.y - 20 })
  await edit('cancel')
  if (await editBtn('confirm').isVisible()) await edit('confirm')
  await act('touch-layout').waitFor()
  verify(JSON.stringify((await stored()).fire) === JSON.stringify(config.fire), '取消编辑不改动已保存方案')
  await choose('close')
  await launch()
  const live = await center(pad('fire'))
  const alpha = await pad('fire').evaluate((e) => Number(getComputedStyle(e).opacity))
  verify(
    Math.hypot(live.x - again.x, live.y - again.y) < 2 &&
      Math.abs(live.width - again.width) < 2 &&
      Math.abs(alpha - opacity / 100) < 0.01,
    '局内三个参数与编辑器一致'
  )
  await shot('custom-hud')
  const initial = Number(await read('#charge b'))
  await press('fire')
  verify(Number(await read('#charge b')) < initial, '移动后的按键真正触发脉冲')
  await press('pause')
  await choose('settings')
  await choose('touch-layout')
  await edit('reset')
  await edit('stay')
  verify(Math.abs((await center(editPad('fire'))).x - live.x) < 2, '取消重置后保留编辑结果')
  await edit('reset')
  await shot('confirm-reset')
  await edit('confirm')
  await edit('save')
  await choose('close')
  await choose('resume')
  await wait(230)
  const restored = await center(pad('fire'))
  const unedited = await pad('fire').evaluate((e) => Number(getComputedStyle(e).opacity))
  verify(
    Math.hypot(original.x - restored.x, original.y - restored.y) < 2 &&
      Math.abs(restored.width - original.width) < 2 &&
      Math.abs(unedited - 0.84) < 0.01,
    '对局暂停时恢复默认并实时应用'
  )
  const defaults = await stored()
  verify(
    Object.keys(defaults).length === 29 &&
      Object.keys(config).every(
        (id) => id === 'fire' || JSON.stringify(defaults[id]) === JSON.stringify(config[id])
      ),
    '改动单键不影响其余 28 个控件'
  )
  await leave()
  await page.reload()
  await offline()
  await act('start').waitFor()
  verify(JSON.stringify(await stored()) === JSON.stringify(defaults), '重载后保持默认布局')
}
async function inspectControls() {
  await launch()
  for (const [width, height] of [
    [640, 320],
    [844, 390],
    [915, 412],
    [1024, 768],
    [780, 360],
  ]) {
    await page.setViewportSize({ width, height })
    await wait(260)
    await checkHitAreas('extract')
    await shot(`hud-${width}x${height}`)
  }
  await hold('crouch', async () => await status('蹲姿'))
  verify(!(await pad('crouch').evaluate((e) => e.classList.contains('on'))), '按住蹲下并松手起身')
  await press('crouch')
  await status('蹲姿')
  await press('crouch')
  await press('prone')
  await status('卧倒')
  await press('prone')
  await press('quiet')
  await status('静步')
  await press('quiet')
  for (const [id, label] of [
    ['leanL', '左侧身'],
    ['leanR', '右侧身'],
    ['focus', '聚焦'],
  ]) {
    await hold(id, async () => {
      verify(await pad(id).evaluate((e) => e.classList.contains('on')), '按住启用' + label)
      if (id !== 'focus') await status(label)
      else
        verify(
          await el('#reticle').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a < 0.83),
          '聚焦时准星收缩'
        )
    })
    verify(!(await pad(id).evaluate((e) => e.classList.contains('on'))), '抬手解除' + label)
    await press(id)
    await wait(180)
    verify(await pad(id).evaluate((e) => e.classList.contains('on')), '短按切换并保持' + label)
    await press(id)
    await wait(220)
    verify(!(await pad(id).evaluate((e) => e.classList.contains('on'))), '再次短按恢复' + label)
  }
  const breath = await center(pad('auto')),
    focus = await center(pad('focus'))
  await touchStart(focus)
  try {
    await touchStart(focus, breath)
    await wait(380)
    await status('屏息')
  } finally {
    await touchEnd()
  }
  await wait(210)
  const position = () => el('#nearest-box').evaluate((node) => parseFloat(node.style.top))
  const baseline = await position()
  await press('jump')
  await wait(185)
  const airborne = await position()
  await wait(780)
  verify(
    Math.abs(airborne - baseline) > 2 && Math.abs((await position()) - baseline) < 1.4,
    '触摸跳跃，视角升起后回到地面'
  )
  await press('auto')
  await status('奔跑')
  await press('dive')
  await status('飞扑')
  await status('卧倒')
  await shot('after-dive')
  await leave()
}

async function checkMultiTouch() {
  await launch()
  const stick = await center(pad('stick')),
    left = await center(pad('leftFire')),
    right = await center(pad('fire'))
  const walk = { x: stick.x, y: stick.y - stick.height * 0.46 }
  const startLook = { x: phone.width * 0.55, y: phone.height * 0.46 }
  const reading = async () => ({
    direction: await read('#direction'),
    energy: Number(await read('#charge b')),
    distance: parseInt((await read('#escape span')).match(/\d+/)?.[0] || '0'),
  })
  const before = await reading()
  await touchStart(stick)
  try {
    await touchMove(walk)
    await touchStart(walk, startLook)
    await touchStart(walk, startLook, left)
    for (let i = 0; i < 7; i++) {
      await touchMove(walk, { x: startLook.x + i * 9, y: startLook.y - i * 2 }, left)
      await wait(55)
    }
    const after = await reading()
    result.gesture = { before, after }
    verify(
      before.direction !== after.direction &&
        after.energy < before.energy - 1 &&
        after.distance < before.distance,
      '三指同时推摇杆、拖动视角、左侧连续脉冲',
      JSON.stringify(result.gesture)
    )
    await shot('triple-touch')
  } finally {
    await touch('touchCancel')
  }
  await wait(190)
  const released = await reading()
  await wait(365)
  const idle = await reading()
  verify(
    released.energy === idle.energy &&
      released.distance === idle.distance &&
      !(await el('#hud [data-pad].held').count()),
    '触摸被系统中断后无持续移动和发射'
  )
  await touchStart(right)
  try {
    await touchMove({ x: right.x - 56, y: right.y + 3 })
    await wait(240)
    const moved = await reading()
    verify(moved.energy < idle.energy && moved.direction !== idle.direction, '右侧按钮按住发射并滑动转向')
  } finally {
    await touchEnd()
  }
  await wait(250)
  await press('charge')
  await el('#power.charging').waitFor({ state: 'attached' })
  await el('#power.charging').waitFor({ state: 'detached' })
  verify((await reading()).energy === before.energy, '短按充能后电量恢复')
  await hold('charge')
  await expectPanel('电芯选择')
  await shot('cells')
  await choose('use-cell:1')
  await expectText('#pc-info', '高能', '长按充能后使用高能电芯')
  await press('mark')
  await el('#pin:visible').waitFor()
  verify(await pad('mark').evaluate((e) => e.classList.contains('on')), '触摸标记目标并在视野显示')
  await press('map')
  await choose('map-clear')
  await choose('map-zoom:in')
  const frame = await center(el('.map-frame'))
  const start = await el('#tactical-map').evaluate((c) => c.style.transform)
  await drag(frame, { x: frame.x + 26, y: frame.y + 29 })
  const changed = await el('#tactical-map').evaluate((c) => c.style.transform)
  verify(
    start !== changed && (await el('#tactical-map').getAttribute('data-zoom')) === '1.5',
    '地图按钮放大后手指平移'
  )
  await choose('map-zoom:reset')
  const origin = await center(el('.map-frame'))
  const pinch = (offset) => [
    { x: origin.x - offset, y: origin.y },
    { x: origin.x + offset, y: origin.y },
  ]
  await touchStart(pinch(20)[0])
  try {
    await touchStart(...pinch(20))
    for (const d of [22, 26, 31, 36, 40]) {
      await touchMove(...pinch(d))
      await wait(35)
    }
  } finally {
    await touchEnd()
  }
  await wait(90)
  verify(
    Number(await el('#tactical-map').getAttribute('data-zoom')) > 1.7 && !(await act('map-clear').isVisible()),
    '双指缩放地图且抬手不会留下误标记'
  )
  await choose('map-zoom:reset')
  const pos = await center(el('.map-frame'))
  await page.touchscreen.tap(pos.x + 19, pos.y + 36)
  await act('map-clear').waitFor()
  verify(true, '触摸地图设标记')
  await choose('map-clear')
  await choose('nav:relay')
  await act('map-clear').waitFor()
  await shot('map-relay')
  await choose('resume')
  await expectText('#pin', '中继', '中继路线同步至局内')
  await hold('mark')
  verify(await el('#pin').isHidden(), '长按标记移除导航路线')
  await leave()
}
async function checkEquipment() {
  await launch()
  for (const [key, device] of [
    ['backup', '备用'],
    ['melee', '能量环'],
    ['other', '流萤'],
    ['primary', '主装置'],
  ]) {
    await press(key)
    await expectText('#device', device, '切换至' + device)
    if (key === 'melee') {
      await more('inspect')
      await el('#preview-canvas canvas').waitFor()
      await expectText('.stage-info', '能量环', '打开 3D 检视')
      await shot('inspect')
      await dismiss()
    }
  }
  for (const [id, name] of [
    ['skill', '干员技能'],
    ['tool1', '战术道具一'],
    ['tool2', '战术道具二'],
  ]) {
    await hold(id)
    await expectPanel(name)
    await dismiss()
  }
  await press('wheel')
  await expectPanel('医疗轮盘')
  await shot('medical')
  await dismiss()
  await press('radio')
  await expectPanel('小队指令')
  await choose('radio-order:search')
  await el('#pin:visible').waitFor()
  await hold('radio')
  await expectPanel('小队文字')
  await el('#chat-text').fill('找箱')
  await tap(el('#radio-form button'))
  await closed()
  await hold('radio')
  await expectText('.chat-rows', '找箱', '离线文字指令发出并记录')
  await dismiss()
  await press('more')
  await act('devices').waitFor()
  await shot('extra')
  await choose('devices')
  await expectPanel('战术设备')
  for (const item of ['lamp', 'range', 'night']) await choose('toggle-device:' + item)
  await choose('resume')
  await el('#scene canvas.night-view:visible').waitFor()
  await el('#range-display:visible').waitFor()
  await expectText('#pc-info', '照明', '触摸启用测距、夜视与照明')
  await shot('night')
  await more('devices')
  for (const item of ['lamp', 'range', 'night']) await choose('toggle-device:' + item)
  await choose('resume')
  for (const [id, name] of [
    ['single', '单次'],
    ['zoom', '×2'],
  ]) {
    await more(id)
    await dismiss()
    await expectText('#pc-info', name, '扩展操作切换' + name)
  }
  for (const [id, title] of [
    ['health', '健康与战备'],
    ['emoji', '表情信号'],
    ['guide', '行动指南'],
  ]) {
    await more(id)
    await expectPanel(title)
    await dismiss()
  }
  await press('tool1')
  await press('tool2')
  await press('skill')
  await wait(140)
  verify(
    (await el('#hud [data-pad=tool1].cooling,#hud [data-pad=tool2].cooling').count()) === 2 &&
      (await el('#hud [data-pad=skill].on').count()) === 1,
    '两个道具独立冷却，干员技能启动'
  )
  await shot('tools')
  await leave()
}
async function dismiss() {
  for (let n = 0; n < 3 && (await el('#modal').isVisible()); n++) {
    await tap(el('#modal header [data-do=close]:visible').first())
  }
  await closed()
}
async function checkSupply() {
  await launch()
  await drive(el('#station-use:visible'), 0.707, -0.707)
  await shot('supply')
  await press('pick')
  await expectText('#message', '恢复包 +1', '摇杆斜向移动并使用南侧补给站')
  await el('#station-use').waitFor({ state: 'hidden' })
  await leave()
}
async function checkBattle(mode) {
  await choose('scenario:' + mode)
  await launch()
  await checkHitAreas(mode)
  await shot(mode)
  await press('other')
  await expectText('#message', '战区扫描', mode + '　4 号位调用侦察兵种工具')
  await press('wheel')
  await expectPanel('阵地支援')
  await shot(mode + '-support')
  await choose('use-pack:0')
  await expectText('#message', '全域扫描', mode + '　支援点消费')
  await press('map')
  await choose('nav:zone')
  await shot(mode + '-map')
  await choose('radio-order:move')
  await expectText('#pc-info', '分队指令', mode + '　AI 接受地图指令')
  await press('bag')
  await expectPanel('计分板')
  await dismiss()
  await more('deploy')
  await el('.deploy-panel').waitFor()
  await choose('deploy-role:kite')
  await choose('deploy-confirm')
  await closed()
  await press('pause')
  await expectText('#modal', '待部署', mode + '　换人后已预约重新部署')
  await choose('resume')
  await leave()
}
async function checkExtraction() {
  await choose('scenario:extract')
  await choose('map-select')
  await choose('escort:crew')
  await choose('close')
  await launch()
  await checkHitAreas('crew')
  await drive(el('#pickup:visible'))
  await shot('pickup')
  await tap(el('#pickup'))
  await press('bag')
  await expectText('.cargo-list', '工业硬盘', '触摸回收货箱并核对背包')
  await dismiss()
  await press('map')
  await choose('nav:exit')
  await shot('crew-route')
  await choose('escort-order:exit')
  await drive(page.getByText('正在撤离，请留在圈内', { exact: true }), 0, -1, 24000)
  await shot('evacuation')
  await el('.report').waitFor({ timeout: 15000 })
  await shot('result')
  await expectText('.report', '撤离成功', '三人小队完成移动端搜集与撤离')
  await choose('page:warehouse')
  await page.reload()
  await offline()
  await choose('page:warehouse')
  await expectText('#menu', '工业硬盘', '重载后战利品已入库')
}

const flows = {
  editor: checkEditor,
  controls: inspectControls,
  multitouch: checkMultiTouch,
  kit: checkEquipment,
  supply: checkSupply,
  conquest: () => checkBattle('conquest'),
  rush: () => checkBattle('rush'),
  extract: checkExtraction,
}
const only = process.env.BREAKTIDE_MOBILE_CASE
try {
  if (only && !Object.hasOwn(flows, only)) throw Error('未知用例 ' + only)
  await page.goto(file)
  await offline()
  await act('start').waitFor()
  verify(
    await page.evaluate(
      () => !navigator.onLine && navigator.maxTouchPoints >= 3 && matchMedia('(pointer:coarse)').matches
    ),
    '离线移动浏览器使用多点触控'
  )
  for (const [name, run] of Object.entries(flows)) {
    if (only && name !== only) continue
    console.log('---', name)
    result.stage = name
    await run()
  }
  verify(!result.errors.length && !result.external.length, '零页面异常与外部 HTTP 请求')
  delete result.stage
  if (only) result.focused = only
  else result.complete = true
} catch (error) {
  await shot('failure-' + (result.stage || 'launch')).catch(() => {})
  console.error(
    error,
    (
      await el('body')
        .innerText()
        .catch(() => '')
    ).slice(-500),
    result.errors
  )
  result.failure = error.message
  process.exitCode = 1
} finally {
  await writeFile(out + '/' + (only ? 'case' : 'summary') + '.json', JSON.stringify(result, null, 2))
  await browser.close()
}
