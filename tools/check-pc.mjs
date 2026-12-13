import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const dir = 'output/pc'
await mkdir(dir, { recursive: true })
const channel = process.env.BREAKTIDE_BROWSER || 'chrome'
const browser = await chromium.launch({ headless: true, ...(channel === 'bundled' ? {} : { channel }) })
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 810 },
  hasTouch: false,
  offline: true,
  serviceWorkers: 'block',
})
const page = await ctx.newPage()
page.setDefaultTimeout(3800)
const result = {
  browser: browser.version(),
  offline: true,
  errors: [],
  external: [],
  checks: [],
  complete: false,
}
page.on('pageerror', (e) => result.errors.push(e.message))
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) result.external.push(r.url())
})
const ok = (condition, label) => {
  if (!condition) throw Error(label)
  result.checks.push(label)
  console.log(label)
}
const el = (s) => page.locator(s)
const btn = (a) => el('[data-do="' + a + '"]:visible:not([inert] *)').last()
const click = (a) => btn(a).click()
const wait = (n) => page.waitForTimeout(n)
const text = (s) => el(s).last().innerText()
const see = async (s, t, label) => {
  await el(s + ':visible')
    .filter({ hasText: t })
    .last()
    .waitFor()
  ok(true, label || t)
}
const shot = async (name) => {
  await wait(160)
  await page.screenshot({ path: dir + '/' + name + '.png' })
}
const k = page.keyboard,
  press = async (code) => {
    await k.press(code)
    await wait(85)
  }
const start = async () => {
  await click('start')
  await el('#hud:not([hidden]) #mini-map').waitFor({ timeout: 15000 })
  await wait(480)
}
const leave = async (cancel = false) => {
  await press('KeyP')
  await click('abandon')
  if (cancel) {
    await press('F5')
    await click('abandon')
  }
  await press('F4')
  await el('.report').waitFor()
  await click('page:lobby')
}
const scope = (role) => el('#scope').selectOption(role)
const isClosed = () => el('#modal').isHidden()
const storage = () => page.evaluate(() => JSON.parse(localStorage.getItem('breaktide.controls.pc.v1')))
const holdUntil = async (codes, loc, timeout = 6000) => {
  for (const code of codes) await k.down(code)
  try {
    await loc.waitFor({ timeout })
  } finally {
    for (const code of codes.reverse()) await k.up(code)
  }
}
try {
  await page.goto(pathToFileURL(resolve(process.argv[2] || 'releases/Breaktide-Web.html')).href)
  await btn('start').waitFor()
  await shot('lobby')
  await click('settings')
  await click('bindings')
  await shot('bindings')
  await click('keys:set-forward')
  await page.mouse.wheel(0, 128)
  await see('.keys-mask', '不能绑定滚轮', '拒绝为按住动作绑定滚轮')
  await press('Escape')
  await click('keys:set-forward')
  await press('KeyS')
  await see('.keys-mask', '已被占用', '检测按键冲突')
  await shot('conflict')
  await click('keys:cancel')
  ok((await btn('keys:set-forward').innerText()).includes('W'), '取消交换保留旧键')
  await click('keys:set-forward')
  await press('KeyS')
  await click('keys:swap')
  const state = await storage()
  ok(state.common.forward === 'KeyS' && state.common.backward === 'KeyW', '交换并写入通用方案')
  await click('keys:restore')
  await press('F4')
  await scope('kite')
  await click('keys:page-2')
  await click('keys:set-wheel')
  await page.mouse.click(600, 374, { button: 'middle' })
  await btn('keys:swap').waitFor()
  await click('keys:swap')
  ok((await storage()).personal.kite.wheel === 'Mouse1', '捕获中键并交换')
  await click('keys:restore')
  await click('keys:reset')
  ok(!(await storage()).personal.kite, '单干员跟随通用')
  await scope('vanguard')
  await click('keys:page-2')
  await click('keys:set-pick')
  await press('KeyL')
  await page.setViewportSize({ width: 960, height: 540 })
  await shot('small-bindings')
  await click('close')
  await click('close')
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.reload()
  const prefs = await storage()
  ok(
    prefs.personal.vanguard.pick === 'KeyL' && prefs.common.pick === 'KeyF' && prefs.common.forward === 'KeyW',
    '刷新后保留干员独立键位'
  )
  await start()
  await shot('field')
  for (const [width, height] of [
    [1024, 576],
    [1280, 720],
    [1440, 810],
  ]) {
    await page.setViewportSize({ width, height })
    await wait(150)
    const gaps = await page.evaluate(() => {
      const fields = ['.health-group', '.actions', '#kit-bar', '#swap', '#power']
        .map((x) => document.querySelector(x).getBoundingClientRect())
        .sort((a, b) => a.left - b.left)
      return fields.slice(1).map((x, i) => x.left - fields[i].right)
    })
    ok(Math.min(...gaps) >= -1, width + 'px 局内主要控制区不重叠 ' + gaps.map(Math.floor).join('/'))
  }
  ok(
    await page.evaluate(() => !navigator.maxTouchPoints && !!document.querySelector('#kit-bar')?.offsetWidth),
    '桌面键鼠界面'
  )
  await holdUntil(['KeyW'], el('#pickup:visible'))
  await see('#pickup', 'L', '回收提示显示自定义键')
  await press('KeyF')
  ok(await el('#pickup').isVisible(), '旧键不再回收')
  await press('KeyL')
  await el('#pickup').waitFor({ state: 'hidden' })
  ok(true, '新键回收成功')
  await press('Tab')
  await see('#modal', '背包', 'Tab 查看背包')
  await el('.cargo-list>div').first().hover()
  await press('Alt+KeyD')
  ok((await el('.cargo-list>div').count()) === 0, 'Alt+D 快速放回指针处货物')
  await press('Tab')
  await press('KeyP')
  await click('settings')
  await click('bindings')
  ok((await el('#scope').inputValue()) === 'vanguard', '局内设置自动选择独立方案')
  await scope('all')
  await click('keys:restore')
  await click('keys:reset')
  ok(!Object.keys((await storage()).personal).length, '恢复全部默认，不清游戏进度')
  await click('close')
  await click('close')
  await click('resume')
  await press('KeyM')
  await click('map-zoom:in')
  const map = el('#tactical-map'),
    box = await el('.map-frame').boundingBox()
  ok((await map.getAttribute('data-zoom')) === '1.5', '地图放大到 1.5 倍')
  await page.mouse.move(box.x + 100, box.y + 140)
  await page.mouse.down()
  await page.mouse.move(box.x + 155, box.y + 155, { steps: 5 })
  await page.mouse.up()
  ok((await map.evaluate((c) => c.style.transform)).includes('translate('), '拖动地图')
  await page.mouse.click(box.x + 130, box.y + 220)
  await btn('map-clear').waitFor()
  await click('map-clear')
  await click('nav:relay')
  await see('.nav-card', '中继', '地图可缩放、平移、设点和清除')
  await click('map-zoom:reset')
  await click('nav:exit')
  await shot('map')
  await press('KeyM')
  await el('#pin:visible').waitFor()
  ok(true, '导航标记同步到视野')
  await leave(true)
  ok(true, 'F5 取消和 F4 确认')
  await start()
  await shot('overview')
  await press('KeyC')
  await see('#stance', '蹲姿')
  await press('KeyC')
  await k.down('ControlLeft')
  await see('#stance', '蹲姿', '按住左 Ctrl 蹲下')
  await k.up('ControlLeft')
  await press('KeyZ')
  await see('#stance', '卧倒')
  await press('KeyZ')
  await press('CapsLock')
  await see('#stance', '静步')
  await press('CapsLock')
  for (const [code, label] of [
    ['KeyQ', '左侧身'],
    ['KeyE', '右侧身'],
  ]) {
    await k.down(code)
    await see('#stance', label)
    await k.up(code)
  }
  await page.mouse.down({ button: 'right' })
  await k.down('ShiftLeft')
  await see('#stance', '屏息')
  await k.up('ShiftLeft')
  await page.mouse.up({ button: 'right' })
  await page.mouse.click(720, 405, { button: 'middle' })
  await el('#pin:visible').waitFor()
  ok(true, '中键标记')
  const startEnergy = Number(await text('#charge b'))
  await page.mouse.click(720, 405)
  await wait(200)
  ok(Number(await text('#charge b')) < startEnergy, '鼠标左键消耗能量')
  await press('KeyR')
  await el('#power.charging').waitFor()
  await el('#power.charging').waitFor({ state: 'hidden' })
  ok(Number(await text('#charge b')) === startEnergy, '短按 R 充能')
  await k.down('KeyR')
  await btn('use-cell:1').waitFor()
  await k.up('KeyR')
  await shot('cells')
  await press('Digit2')
  await see('#pc-info', '高能', '长按 R 选择电芯')
  await press('KeyY')
  await el('#range-display:visible').waitFor()
  await k.down('KeyY')
  await btn('toggle-device:lamp').waitFor()
  await k.up('KeyY')
  await press('Digit2')
  ok((await btn('toggle-device:lamp').getAttribute('aria-pressed')) === 'false', '长按 Y 单独关闭照明')
  await press('KeyY')
  await press('Alt+KeyK')
  await see('#pc-info', '夜视')
  await shot('night')
  await press('Alt+KeyK')
  for (const [code, label] of [
    ['Alt+KeyX', '干员技能'],
    ['Alt+KeyV', '战术道具一'],
    ['Alt+KeyG', '战术道具二'],
  ]) {
    await press(code)
    await see('#modal', label)
    await press(code)
  }

  for (const [code, label] of [
    ['KeyN', '×2'],
    ['KeyB', '单次'],
    ['KeyU', '照明'],
  ]) {
    await press(code)
    await see('#pc-info', label)
  }
  const primary = await text('#device')
  await page.mouse.wheel(0, 120)
  await wait(260)
  ok((await text('#device')) !== primary, '滚轮切换装置')
  await page.mouse.wheel(0, -120)
  await wait(260)
  ok((await text('#device')) === primary, '反向滚轮切回主装置')
  await press('Digit3')
  await see('#device', '能量环')
  await press('KeyI')
  await el('#preview-canvas canvas').waitFor()
  await see('.stage-info', '能量环')
  await shot('loop')
  await press('KeyI')
  await press('Digit4')
  await see('#device', '流萤')
  await press('KeyI')
  await el('#preview-canvas canvas').waitFor()
  await see('.stage-info', '流萤')
  await shot('pocket')
  await press('KeyI')
  await press('Digit1')
  await press('KeyI')
  await el('#preview-canvas').waitFor()
  await press('KeyI')
  for (const [code, label] of [
    ['F1', '行动指南'],
    ['F3', '健康与战备'],
    ['F2', '表情信号'],
    ['Digit5', '医疗轮盘'],
    ['KeyT', '小队指令'],
  ]) {
    await press(code)
    await see('#modal', label)
    await press(code)
    ok(await isClosed(), code + ' 关闭面板')
  }
  await press('Enter')
  await el('#chat-text').fill('找箱')
  await press('Enter')
  await press('Enter')
  await see('.chat-rows', '找箱', '文字口令和行动台应答')
  await press('Escape')
  await press('KeyV')
  await press('KeyG')
  await press('KeyX')
  ok((await el('#kit-bar .cooling').count()) === 2, 'V 与 G 独立计时')
  await shot('tools')
  await press('Equal')
  await see('#stance', '奔跑', '等号自动奔跑')
  await press('KeyJ')
  await see('#stance', '飞扑')
  await see('#stance', '卧倒', '飞扑落地转卧姿')
  await leave()
  await start()
  await holdUntil(['KeyW', 'KeyD'], el('#station-use:visible'))
  await shot('station')
  await press('KeyF')
  await see('#message', '恢复包 +1', 'F 激活补给站')
  await el('#station-use').waitFor({ state: 'hidden' })
  await leave()
  for (const mode of ['conquest', 'rush']) {
    await click('scenario:' + mode)
    await start()
    await press('Digit5')
    await see('#modal', '阵地支援', mode + ' 支援轮盘')
    await shot(mode + '-support')
    await press('Digit1')
    await see('#message', '全域扫描', '使用支援点扫描')
    await press('KeyM')
    await click('nav:zone')
    await shot(mode + '-map')
    await click('radio-order:move')
    await see('#pc-info', '分队指令', mode + ' 向 AI 分队发出指令')
    await press('F6')
    await el('.deploy-panel').waitFor()
    await press(mode === 'rush' ? 'F4' : 'F6')
    ok(await isClosed(), '重新整备面板关闭 ' + mode)
    await press('Tab')
    await see('#modal', '计分板')
    await press('Tab')
    await shot(mode)
    await leave()
  }
  await click('scenario:extract')
  await click('map-select')
  await click('escort:crew')
  await click('close')
  await start()
  await holdUntil(['KeyW'], el('#pickup:visible'))
  await see('#pickup', 'F', '复位后的 F 键提示')
  await press('KeyF')
  await press('KeyM')
  await click('nav:exit')
  await shot('crew-map')
  await click('escort-order:exit')
  await holdUntil(['ShiftLeft', 'KeyW'], page.getByText('正在撤离，请留在圈内', { exact: true }), 22000)
  await shot('evacuate')
  await el('.report').waitFor({ timeout: 15000 })
  await shot('result')
  await see('.report', '撤离成功', '完整 PC 三人小队回收与撤离')
  ok(!result.errors.length && !result.external.length, '零页面异常与外部请求')
  result.complete = true
} catch (e) {
  await shot('error').catch(() => {})
  console.error((await text('body').catch(() => '')).slice(-500), e)
  process.exitCode = 1
} finally {
  await writeFile(dir + '/summary.json', JSON.stringify(result, null, 2))
  await browser.close()
}
