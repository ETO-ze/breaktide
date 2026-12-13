const $ = (id) => document.getElementById(id)
const fmt = (n) => n.toLocaleString('en-US')
const mean = (list, index) => list.reduce((n, row) => n + row[index], 0) / list.length
const sum = (list, index) => list.reduce((n, row) => n + row[index], 0)
const metric = (name, label) => `<div><strong>${name}</strong><span>${label}</span></div>`
const tabs = (id, options, chosen, fn) => {
  const parent = $(id)
  for (const [key, name] of Object.entries(options)) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = name
    b.dataset.key = key
    b.setAttribute('aria-pressed', String(key === chosen))
    b.addEventListener('click', () => {
      for (const t of parent.children) t.setAttribute('aria-pressed', String(t === b))
      fn(key)
    })
    parent.appendChild(b)
  }
  fn(chosen)
}
const img = (id) => 'data:image/webp;base64,' + art[id]
const shot = ([id, label]) =>
  `<button class="shot" data-picture="${id}" aria-label="放大，${label}"><img src="${img(id)}" alt="${label}"><span>${label}<b>↗</b></span></button>`
$('hero').style.backgroundImage =
  `linear-gradient(0deg,#0d171efd,transparent 80%),linear-gradient(95deg,#081521f2,#0d18216b 70%,#0919214a),url("${img('hero')}")`
const total = data.balance.length + data.crew.length + data.patrol.length
const safety = [data.balanceTotal, data.crewTotal, data.patrolTotal]
$('numbers').innerHTML =
  metric(fmt(total), '完整模拟局数') +
  metric(data.checks + ' / ' + data.checks, '规则与边界检查') +
  metric(data.browser.layouts, '网页布局组合') +
  metric('1 + 63', '最大场次的玩家与 AI')
$('counts').innerHTML =
  metric(fmt(safety.reduce((v, s) => v + s.checks, 0)), '人机位置抽样次数') +
  metric(
    safety.reduce((v, s) => v + (s.clips || 0), 0),
    '位置越界或穿墙报警'
  ) +
  metric(
    safety.reduce((v, s) => v + s.stalls, 0),
    '连续受阻报警'
  )
const galleries = {
  android: [
    ['launch', 'Android · 离线加载步骤'],
    ['touch', '摇杆、脉冲、聚焦同时按住'],
    ['resume', '取消触摸后切换装置与恢复对局'],
    ['action32', '32v32 · 进攻方实测'],
    '系统断网，Android 11 模拟器。测试程序发送多点触摸事件，再从画面读回方向、电量和计时。截图与脚本读数之间存在少量时间差。',
  ],
  squad: [
    ['squadSignal', '三人小队 · 地图指挥'],
    ['squadDone', 'Android · 三人撤离成功'],
    ['stock', '重新启动后的仓库'],
    ['failure', '高压精英场 · 本局货物遗失'],
    '小队成功撤离时带回 1 件工业硬盘。高压精英场的另一次实测在第 14 秒失败，未成功撤离的物资没有进入仓库。',
  ],
  arena: [
    ['control', '据点争夺 · 8v8 结算'],
    ['frontline', '分区攻防 · 32v32 结算'],
    ['queue', '预约下一次部署的配置'],
    ['redeployed', '完整部署后干员已变更'],
    '两场 Android 对战都实际运行到结算，后半段以 AI 自主行动为主。两场结果均为负。8v8 据点比分 144 比 240，32v32 守方在 2 分 22 秒失守第三段。',
  ],
  match: [
    ['depart', '进攻方出发 · 已预约下一次部署'],
    ['push', '突破前两段 · 目标转至北部电站'],
    ['round', '02:52 · 增援耗尽，入账 515'],
    ['back', '断网冷启动 · 余额 9,640'],
    '交付版 APK 在 Android 11 模拟器完整跑完 32v32。脚本短暂移动和发射，随后主要观察 AI。潜锋倒地后获救，没有触发下一次部署，预约的磐石未上场。返回大厅再冷启动，余额从本局前的 9,125 变为 9,640。',
  ],
  more: [
    ['eliteLater', '橙圈标示双方最近开过的箱子'],
    ['returned', '导入新存档后再还原'],
    ['hold', '切到后台再返回时暂停'],
    ['rescue', '网页 · 队友救援进度'],
    '大厅与存档保存在设备本地。导入时先预览，确认后才覆盖。中断或打开战术地图会冻结当前模拟。网页和 Android 不会自行同步。',
  ],
}
tabs(
  'shots',
  { android: '横屏操作', squad: '回收与仓库', arena: '阵地对战', match: '32v32 全局', more: '其他验证' },
  'android',
  (key) => {
    $('gallery').innerHTML = galleries[key].slice(0, -1).map(shot).join('')
    $('caption').textContent = galleries[key][galleries[key].length - 1]
  }
)
const row = (label, list, outcome, extra) => {
  const count = list.length,
    n = sum(list, outcome),
    pct = (n * 100) / count
  return `<div class="result"><div class="label"><h3>${label}</h3><div><small>${n} / ${count} 局</small><strong>${pct.toFixed(1)}%</strong></div></div><div class="track"><i style="width:${pct}%"></i></div><p>${extra}</p></div>`
}
let rule = 'extract'
function compare() {
  const level = $('difficulty').value,
    size = $('size').value,
    team = $('team').value,
    risk = $('risk').value
  const rows = []
  if (rule === 'extract') {
    for (const [route, name] of [
      [0, '慢速搜集 · 独行'],
      [1, '慢速搜集 · 小队'],
    ]) {
      const subset = data.patrol.filter(
        (x) => x[0] === risk && x[1] === route && (level === 'all' || x[2] === level)
      )
      rows.push(
        row(
          name,
          subset,
          3,
          `平均用时 ${mean(subset, 4).toFixed(1)} 秒　平均入库估值 ${fmt(Math.round(mean(subset, 5)))}`
        )
      )
    }
    for (const [route, name] of [
      ['first', '小队 · 取一件后直奔出口'],
      ['contract', '小队 · 优先完成三件委托'],
      ['wait', '小队 · 发出指令后原地等待'],
    ]) {
      const subset = data.crew.filter(
        (x) => x[0] === risk && x[1] === route && (level === 'all' || x[2] === level)
      )
      rows.push(
        row(
          name,
          subset,
          3,
          `平均用时 ${mean(subset, 4).toFixed(1)} 秒　平均入库估值 ${fmt(Math.round(mean(subset, 5)))}`
        )
      )
    }
    const solo = data.balance.filter(
      (x) => x[0] === 'extract' && x[2] === (risk === 'normal' ? 0 : 1) && (level === 'all' || x[3] === level)
    )
    for (const active of [1, 0]) {
      const group = solo.filter((x) => x[4] === active)
      rows.push(
        row(
          active ? '独行 · 取一件后直奔出口' : '独行 · 原地等待',
          group,
          5,
          `平均用时 ${mean(group, 6).toFixed(1)} 秒`
        )
      )
    }
    $('explanation').textContent =
      '按成功撤离占该组局数的比例计算。慢速脚本开箱后停留 3.5 至 6.5 秒，收集至多五件或约一分钟后返回。直奔出口的脚本掌握地图，能够精确移动，适合检查撤离规则。平均入库估值包含失败的零收入。'
  } else {
    const list = data.balance.filter(
      (x) =>
        x[0] === rule &&
        (size === 'all' || x[1] === +size) &&
        (team === 'all' || x[2] === +team) &&
        (level === 'all' || x[3] === level)
    )
    for (const active of [1, 0]) {
      const group = list.filter((x) => x[4] === active)
      rows.push(
        row(
          active ? '操作角色参与争夺' : '操作角色原地不动',
          group,
          5,
          `每局平均 ${mean(group, 6).toFixed(1)} 秒　双方 AI 每局合计救援 ${mean(group, 7).toFixed(1)} 次`
        )
      )
    }
    $('explanation').textContent =
      '按玩家所在阵营获胜的比例计算。两组使用相同的初始种子。参与组按有限的反应速度和视角移动到目标，等待组不操作。数据只说明当前规则、路线上单个位置的作用。'
  }
  $('results').innerHTML = rows.join('')
}
tabs('rules', { extract: '搜集撤离', conquest: '据点争夺', rush: '分区攻防' }, 'extract', (key) => {
  rule = key
  $('level').hidden = key !== 'extract'
  $('scale').hidden = $('side').hidden = key === 'extract'
  $('team').innerHTML = ['全部阵营', ...(key === 'rush' ? ['进攻方', '防守方'] : ['潮汐队', '礁石队'])]
    .map((a, i) => `<option value="${i ? i - 1 : 'all'}">${a}</option>`)
    .join('')
  compare()
})
for (const e of document.querySelectorAll('select')) e.addEventListener('change', compare)
function range(a) {
  return Math.min(...a) + '–' + Math.max(...a)
}
function median(a) {
  const sorted = [...a].sort((a, b) => a - b),
    n = a.length
  return (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2
}
function chart(n) {
  const one = data[n],
    two = data.repeats[n],
    values = [...one.readings, ...two.readings]
  const web = data.desktop.rows.find((x) => x.scale === Number(n))
  const desktop = web.readings.filter((x) => !x.down).map((x) => parseInt(x.reading))
  $('readouts').innerHTML =
    `<div class="read"><strong>${range(values)}</strong><span>模拟器 FPS</span></div><div class="read"><strong>${median(values)}</strong><span>中位数</span></div><div class="read"><strong>${values.filter((x) => x < 30).length} / 24</strong><span>低于 30 FPS</span></div>`
  const x = $('chart')
  x.style.display = 'grid'
  x.style.gridTemplateColumns = 'repeat(12,1fr)'
  x.style.gridTemplateRows = '1fr 1fr'
  x.style.height = '294px'
  x.style.rowGap = '14px'
  x.innerHTML = values
    .map(
      (v, i) =>
        `<div class="${v < 30 ? 'low' : ''}" title="第 ${i < 12 ? 1 : 2} 轮 第 ${(i % 12) + 1} 次" style="height:${Math.min(81, v * 1.34)}%;width:70%;justify-self:center"><b>${v}</b></div>`
    )
    .join('')
  $('run').innerHTML =
    `上排是正序测试，下排是反序测试，橙色低于 30 FPS。从点击开始到摇杆可用分别为 ${(one.launch / 1000).toFixed(2)} 秒和 ${(two.launch / 1000).toFixed(2)} 秒。<br>桌面 Chrome 的独立离线测试在 1366 × 768 下，${desktop.length} 个存活画面读数范围为 ${range(desktop)} FPS。两端图形环境不同。`
  $('sample').innerHTML = shot(['action' + n, 'Android 模拟器　 /　 ' + n + 'v' + n + ' 进入争夺区'])
}
tabs('sizes', { 8: '8v8', 16: '16v16', 32: '32v32' }, '32', chart)
const a = data.previous.map((d) => d.readings)
$('difference').innerHTML =
  `<p>Android 11 x86_64 模拟器使用 WebView 83、WebGL 1 和自动画质，窗口为 1560 × 720，内部渲染分辨率会随负载变化。每次启动后，测试程序从进攻方出发，读取局内帧率表。每档每轮取 12 次存活时的读数，倒地间隔单独记入日志。桌面端采用独立键鼠脚本。以上都是短时采样，无法保证整局或实体手机的帧率。</p>
<p>开发中也出现过卡顿。最初防守方部分画面对着集装箱，不能代表交战时的负载。改用进攻路线后，旧包在主机繁忙时读到 ${range(a[0])} FPS，原包复测为 ${range(a[1])} FPS。中间版本最低读到 ${Math.min(...a[2])} FPS。主机负载和场上局势都会变，无法把读数变化归结为某一项优化。</p>
<p>手机建议从 8v8 开始，先打开设置中的帧率显示。大规模对局卡顿时可选择流畅画质，或在下一局使用兼容渲染。交付版两轮 32v32 仍有低于 30 FPS 的画面。</p>`
const tags = data.browser.tags
const checked = data.browser.notes.length
const details = [
  [
    '网页离线交互',
    `单文件直接打开。检查 ${data.browser.layouts} 个大厅、干员和战备布局组合，逐件预览 ${data.browser.equipment} 件战备。完成 ${checked} 项操作断言，记录到 ${data.browser.errors.length} 个页面错误和 ${data.browser.external.length} 个 HTTP 请求。`,
  ],
  [
    '控件与触摸',
    `安卓测试含 ${data.touch.checks} 项断言，验证三指并用、触摸取消、恢复、切换装置与技能。另在桌面浏览器的 ${tags.length} 种横屏尺寸抽查 ${tags.reduce((n, x) => n + x.frames, 0)} 帧，${tags.reduce((n, x) => n + x.labels, 0)} 次可见队员标记与主要控件重叠 ${tags.reduce((n, x) => n + x.collisions, 0)} 次。`,
  ],
  [
    '模拟覆盖',
    `主回归 ${fmt(data.balance.length)} 局，三人小队 ${fmt(data.crew.length)} 局，慢速搜集 ${fmt(data.patrol.length)} 局。优化寻路后用同一批种子复测，三份逐局数据的 SHA-256 都与优化前一致，合计只算一轮。`,
  ],
  [
    '人机移动与物资',
    `主回归与慢速搜集每秒检查存活人机，小队每 0.25 秒检查队友。受阻计数大于 4 会报警。抽样间隔内的瞬时问题可能遗漏。主回归执行 ${fmt(data.balanceTotal.cargoChecks)} 次物资归属核对。`,
  ],
  [
    '跨端存档',
    '网页测试拒绝截断的存档码，验证导入前取消、确认后重启和恢复上一份进度。安卓模拟器单独执行过导入、重开和还原。两端使用相同的存档格式。',
  ],
  [
    '安装与重建',
    `安装包使用本地测试签名，已验证 v2 / v3。APK 内的 85 项网页资源和本机构建逐个比对相同。交互手册经过 ${data.guide.layouts.length} 种窗口尺寸检查。`,
  ],
]
$('notes').innerHTML = details
  .map(([title, body]) => `<article><h3>${title}</h3><p>${body}</p></article>`)
  .join('')
let focusBefore
function closeViewer() {
  $('viewer').hidden = true
  document.body.style.overflow = ''
  $('large').removeAttribute('src')
  focusBefore?.focus({ preventScroll: true })
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-picture]')
  if (b) {
    focusBefore = b
    $('large').src = img(b.dataset.picture)
    $('large').alt = $('title').textContent = b.querySelector('img').alt
    $('viewer').hidden = false
    document.body.style.overflow = 'hidden'
    $('dismiss').focus({ preventScroll: true })
  } else if (e.target === $('dismiss') || e.target === $('viewer')) closeViewer()
})
document.addEventListener('keydown', (e) => {
  if ($('viewer').hidden) return
  if (e.key === 'Escape') closeViewer()
  if (e.key === 'Tab') {
    e.preventDefault()
    $('dismiss').focus()
  }
})
