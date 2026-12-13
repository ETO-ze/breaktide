import {
  credits,
  gear,
  gearIds,
  items,
  loot,
  modes,
  operators,
  roles,
  scenarios,
  slots,
  slotNames,
  starter,
  stats,
} from '../../src/game/catalog'
const $ = (id) => document.getElementById(id)
const img = (name, alt = '') => `<img src="${window.art[name]}" alt="${alt}" draggable="false">`
const mark = (on) => `aria-pressed="${on}"`
const shot = ([name, caption], label = true) =>
  `<button class="shot" data-image="${name}" data-label="${caption}" aria-label="放大，${caption}">${img(name, caption)}${label ? `<span>${caption} <b>↗</b></span>` : ''}</button>`
const gallery = (id, list) => ($(id).innerHTML = list.map((x) => shot(x)).join(''))
const scenes = {
  extract: {
    head: '带回第一件货物',
    meta: '常规 05:00　 /　 高压 03:00',
    steps: [
      '向前走到黄色货箱。按 E 或点「回收」拿到工业硬盘。',
      '按 M 查看出口，按 Q 启动潜锋的回声扫描。常规去北岸，高压看东西两岸随机亮起的信标。',
      '携货在绿色圈内停留 4 秒，离开会中断计时。回到仓库出售货物，信用点就能用于解锁装备。',
    ],
    extra: '常规有 3 名竞争回收员与 5 架巡逻机，高压增加到 5 名和 8 架。紫色物资包可回收。仅高压精英场，首次开箱会留下 8 秒橙圈，吸引附近的竞争者。',
    pictures: [
      ['loot', '靠近黄色货箱'],
      ['dockmap', '确认撤离方向'],
      ['green', '留在绿色圈中'],
      ['recovered', 'Android 撤离成功'],
    ],
  },
  conquest: {
    head: '把人手派到关键据点',
    meta: '8v8　 /　 16v16　 /　 32v32',
    steps: [
      '双方争夺西侧船台 A、中继广场 B、东侧货场 C。走进圆圈参与占领，双方都在场时进度冻结。',
      '打开战术地图，点选一个据点。3 名 AI 队友会前去支援 24 秒。',
      '每个己方据点每秒加 1 分。先到 240 分获胜，4 分钟后按总分结算，同分算平局。',
    ],
    extra: '与分区攻防共用临海枢纽。可选阵营，AI 分新兵、标准和精英三档。标记「AI」的队员都由本机模拟。',
    pictures: [
      ['battlemap', '选择支援方向'],
      ['direction', '手机战术地图'],
      ['score', '查看双方贡献'],
      ['paused', '切回应用时暂停'],
    ],
  },
  rush: {
    head: '随前线推进或坚守',
    meta: 'A 南岸机库　 /　 B 中继广场　 /　 C 北部电站',
    steps: [
      '进攻方从 A 段开始，仅当前一段开放占领。每突破一段，双方部署区域向下一段移动。',
      '攻方起始时间 180 秒，增援为单边人数的 6 倍。突破后增加 50 秒与单边人数 3 倍的增援，最多补至初始上限。',
      '攻下 C 段，进攻方获胜。时间或增援耗尽，防守方获胜。计分板可查看个人贡献。',
    ],
    extra: '阵地模式可救援倒地队友，也可能获得 AI 支援。倒地后等待救援或重新部署。主动放弃对局没有结算奖励。',
    pictures: [
      ['rushmap', '当前作战区'],
      ['action', '触控模式下的 A 段'],
      ['rescue', '靠近倒地队友'],
      ['restored', '救援完成'],
    ],
  },
}
function mission(id) {
  const scene = scenes[id],
    m = scenarios[id]
  $('mode-tabs').innerHTML = Object.entries(scenarios)
    .map(
      ([key, v], i) =>
        `<button data-mode="${key}" ${mark(key === id)}><small>0${i + 1}</small>${v.name} <em>${v.en}</em></button>`
    )
    .join('')
  $('mode-shot').innerHTML =
    shot([id, m.map + ' · ' + m.name], false) +
    `<div class="map-label">${m.map}<small>${m.en}　↗</small></div>`
  $('mode-desc').innerHTML =
    `<small>${scene.meta}</small><h3>${scene.head}</h3><ol>${scene.steps.map((x) => '<li>' + x + '</li>').join('')}</ol><p>${scene.extra}</p>`
  gallery('mode-shots', scene.pictures)
}

let role = 'vanguard',
  slot = 'device',
  kit = { ...starter },
  risk = 'normal',
  pack = []
const examples = {
  start: ['基础套装', starter],
  expedition: ['远洋回收', { ...starter, bag: 'cargo', helmet: 'reef' }],
  aid: ['支援队友', { ...starter, suit: 'seal', vest: 'aid', secondary: 'twin' }],
}
function operator(id) {
  role = id
  const op = operators[id]
  $('profiles').innerHTML = roles
    .map(
      (key) =>
        `<button data-role="${key}" ${mark(key === id)}>${img('face-' + key)}<span>${operators[key].name}<small>${operators[key].job}</small></span></button>`
    )
    .join('')
  $('identity').style.backgroundImage = `url("${window.art['op-' + id]}")`
  $('identity').style.setProperty('--accent', op.color)
  $('bio').innerHTML =
    `<small class="job">${op.job}　/　${op.en}</small><h3>${op.name}</h3><p>${op.story}</p><div class="ability"><h4>${op.skill} <small>Q　·　冷却 ${op.cooldown} 秒</small></h4><p>${op.effect}</p></div><div class="ability"><h4>${op.trait}<small>被动特长</small></h4><p>${op.passive}</p></div><a href="#loadout">为${op.name}试配战备 ↓</a>`
  loadout()
}

function loadout() {
  const s = stats(kit, role, slot === 'secondary')
  const cost = slots.reduce((n, k) => n + gear[kit[k]].price, 0)
  const g = gear[kit[slot]],
    data = [
      ['初始护盾', s.shield, 122],
      ['移动速度', Math.round(s.speed * 100), 105, '%'],
      ['背包空间', s.capacity, 10, ' 格'],
      ['恢复包', s.meds, 6, ' 个'],
      ['感知距离', s.radar, 30, ' 米'],
      [slot === 'secondary' ? '备用电量' : '主装置电量', s.energy, 44],
    ]
  $('kits').innerHTML = Object.entries(examples)
    .map(
      ([key, [name, p]]) =>
        `<button data-kit="${key}" ${mark(slots.every((k) => kit[k] === p[k]))}>${name}</button>`
    )
    .join('')
  $('slots').innerHTML = slots
    .map(
      (k) =>
        `<button data-slot="${k}" ${mark(k === slot)}>${img('item-' + gear[kit[k]].image)}<span><small>${slotNames[k]}</small>${gear[kit[k]].name}</span></button>`
    )
    .join('')
  $('item').innerHTML =
    `<small>${g.series}　/　${slotNames[slot]}</small>${img('item-' + g.image, g.name)}<div><h3>${g.name}</h3><b>${g.stat}</b><p>${g.desc}</p></div>`
  $('choices').innerHTML = gearIds
    .filter((k) => gear[k].slot === slot)
    .map(
      (k) =>
        `<button data-gear="${k}" ${mark(kit[slot] === k)}>${img('item-' + gear[k].image)}<b>${gear[k].name}</b><small>${gear[k].price ? credits(gear[k].price) : '免费'}</small></button>`
    )
    .join('')
  $('attr').innerHTML =
    `<div class="attr-head">${img('face-' + role)}<div><small>${operators[role].job} · 当前干员</small><h4>${operators[role].name}</h4></div><a href="#roster">切换 ↑</a></div><div class="stats">${data.map(([name, n, top, u = '']) => `<div><span>${name}</span><b>${n}${u}</b><i><i style="width:${Math.min(100, (n / top) * 100)}%"></i></i></div>`).join('')}</div><div class="price"><small>整套首次解锁</small><b>${credits(cost)}</b></div><p>${cost > 6000 ? '超过初始预算 ' + credits(cost - 6000) + ' 点' : '初始预算剩余 ' + credits(6000 - cost) + ' 点'}</p>`
  let lost = 0
  while (used() > s.capacity) {
    pack.pop()
    lost++
  }
  cargo(lost ? '已自动移出最后放入的 ' + lost + ' 件演练物资。' : '')
}

const value = (k) => Math.round(loot[k].price * modes[risk].factor)
const used = () => pack.reduce((n, id) => n + loot[id].size, 0)
const capacity = () => gear[kit.bag].capacity
function cargo(message = '') {
  const c = capacity(),
    v = pack.reduce((n, id) => n + value(id), 0)
  $('risk').innerHTML = Object.entries(modes)
    .map(
      ([key, m]) =>
        `<button data-risk="${key}" ${mark(risk === key)}>${m.name} ×${m.factor.toFixed(1)}</button>`
    )
    .join('')
  $('stock').innerHTML = items
    .map(
      (k) =>
        `<button data-add="${k}">${img('item-' + loot[k].image)}<span><small style="color:${loot[k].color}">${loot[k].quality}　·　${loot[k].size} 格</small>${loot[k].name}</span><b>${credits(value(k))}　＋</b></button>`
    )
    .join('')
  $('bag').innerHTML =
    `<small>${modes[risk].label}　/　演练背包</small><h3>${gear[kit.bag].name} <em>${used()} / ${c}</em></h3><div class="cells">${Array.from({ length: c }, (_, i) => `<i class="${i < used() ? 'used' : ''}"></i>`).join('')}</div><div class="in-bag">${pack.map((k, i) => `<button data-drop="${i}" aria-label="移出${loot[k].name}" title="移出${loot[k].name}">${img('item-' + loot[k].image)}<span>−</span></button>`).join('') || '<p>选择物资，试试怎样装满背包。</p>'}</div><div class="price"><small>带出后出售估值</small><b>${credits(v)}</b></div><p>物资回收委托　${Math.min(pack.length, 3)} / 3　·　${pack.length >= 3 ? '成功撤离另奖 800 点' : '带满 3 件撤离另奖 800 点'}</p><p>净空行动委托　·　清除 2 架巡逻机并撤离另奖 1,000 点。</p>`
  $('bag-note').textContent = message || '行动失败会失去所携货物。已解锁的战备会保留。'
}
const controls = {
  pc: [
    [17, 12, '战术地图', 'M 打开全图。搜集时查看信标，争夺时可以从图上指派小队。'],
    [51, 18, '方向与时间', '顶部显示朝向和剩余时间，绿色信标给出撤离距离。'],
    [39, 63, '就近交互', '靠近货箱、物资包或可救援队友，按 E。背包满时用 Tab 整理。'],
    [25, 87, '生命与护盾', '先消耗护盾，再扣生命。受损时按 H 使用恢复包。'],
    [74, 87, '技能和装置', 'Q 启动技能，R 充能，F 或数字 1、2 切换主备装置。'],
  ],
  touch: [
    [16, 19, '雷达与地图', '点左上角雷达可查看整张地图。三角形表示自己和当前朝向。'],
    [51, 17, '阵地进度', '攻防显示增援、时间与当前阶段。右上角可打开计分板和暂停。'],
    [62, 60, '救援队友', '靠近后点一次「救援」，等待进度完成。离开、受击或释放脉冲会打断。支援职业救援更快。'],
    [21, 76, '移动与姿态', '左摇杆推到最前可冲刺，旁边的上下箭头分别控制跳跃和蹲下。'],
    [
      85,
      79,
      '转向与操作',
      '右侧空白处滑动转向，按住大圆键可连续释放脉冲并转向。下方可恢复、使用技能、切换与充能。',
    ],
  ],
}
const bindings = {
  pc: [
    ['移动 / 冲刺', 'W A S D　/　Shift'],
    ['转向 / 聚焦', '鼠标　/　右键'],
    ['释放脉冲', '左键或空格'],
    ['跳跃 / 蹲下', 'V　/　C'],
    ['回收或救援', 'E'],
    ['技能 / 恢复', 'Q　/　H'],
    ['切换 / 充能', 'F 或 1、2　/　R'],
    ['背包 / 计分板', 'Tab 或 B'],
    ['地图 / 暂停', 'M　/　P 或 Esc'],
    ['行动指南', 'F1'],
  ],
  touch: [
    ['移动 / 冲刺', '左摇杆　/　上推到底'],
    ['转向 / 聚焦', '右侧拖动　/　准星键'],
    ['使用装置', '按住右侧大圆键'],
    ['跳跃 / 蹲下', '摇杆旁上下键'],
    ['回收或救援', '点场景中央提示'],
    ['技能 / 恢复', '技能图标　/　心形键'],
    ['切换 / 充能', '装置小图　/　电量区'],
    ['背包 / 计分板', '右上角背包或奖杯'],
    ['地图 / 暂停', '左上雷达　/　右上暂停'],
    ['行动指南', '暂停菜单内查看'],
  ],
}
let layout = 'touch'
function display(kind, index = 0) {
  layout = kind
  const mobile = kind === 'touch',
    list = controls[kind],
    name = mobile ? 'touch' : 'loot',
    label = mobile ? 'Android 触控布局' : '网页键鼠布局'
  $('device-tabs').innerHTML =
    `<button data-layout="touch" ${mark(mobile)}>手机触控</button><button data-layout="pc" ${mark(!mobile)}>网页键鼠</button><button data-image="${name}" data-label="${label}">放大原图 ↗</button>`
  $('hud-shot').innerHTML =
    img(name, label) +
    list
      .map(
        ([x, y, title], i) =>
          `<button class="pin" aria-label="${title}" data-pin="${i}" ${mark(index === i)} style="left:${x}%;top:${y}%">${i + 1}</button>`
      )
      .join('')
  $('annotations').innerHTML = list
    .map(
      ([, , title, desc], i) =>
        `<button data-note="${i}" ${mark(index === i)}><b>0${i + 1}</b> ${title}${index === i ? `<span>${desc}</span>` : ''}</button>`
    )
    .join('')
  $('keys').innerHTML = bindings[kind]
    .map(([k, v]) => `<div><span>${k}</span><strong>${v}</strong></div>`)
    .join('')
}
let previous = null
function closePhoto() {
  $('viewer').hidden = true
  document.body.classList.remove('open')
  previous?.focus({ preventScroll: true })
}
document.addEventListener('click', (e) => {
  const target = e.target.closest('button,a')
  if (e.target === $('viewer') || e.target === $('close-image')) return closePhoto()
  if (!target) return
  const d = target.dataset
  if (d.image) {
    previous = target
    $('full').src = window.art[d.image]
    $('full').alt = $('full-label').textContent = d.label
    $('viewer').hidden = false
    document.body.classList.add('open')
    $('close-image').focus({ preventScroll: true })
    return
  }
  if (d.mode) mission(d.mode)
  if (d.role) operator(d.role)
  if (d.slot || target.id === 'change-bag') {
    slot = d.slot || 'bag'
    loadout()
  }
  if (d.gear) {
    kit[slot] = d.gear
    loadout()
  }
  if (d.kit) {
    kit = { ...examples[d.kit][1] }
    loadout()
  }
  if (d.add) {
    if (used() + loot[d.add].size > capacity())
      cargo('剩余空间不够。点背包里的物资可以移出，或换一个更大的背包。')
    else {
      pack.push(d.add)
      cargo()
    }
  }
  if (d.drop != null) {
    pack.splice(+d.drop, 1)
    cargo()
  }
  if (d.clear != null) {
    pack = []
    cargo()
  }
  if (d.risk) {
    risk = d.risk
    cargo()
  }
  if (d.layout || d.pin != null || d.note != null) display(d.layout || layout, Number(d.pin ?? d.note ?? 0))
  if (!target.isConnected && e.detail === 0) {
    const key = Object.keys(d)[0]
    if (key) document.querySelector(`[data-${key}="${d[key]}"]`)?.focus({ preventScroll: true })
  }
})
document.addEventListener('keydown', (e) => {
  if ($('viewer').hidden) return
  if (e.key === 'Escape') closePhoto()
  if (e.key === 'Tab') {
    e.preventDefault()
    $('close-image').focus()
  }
})
function scrollspy() {
  const links = [...document.querySelectorAll('nav a')]
  const target = links.filter((a) => $(a.hash.slice(1)).getBoundingClientRect().top < 120).pop()
  links.forEach((a) => a.classList.toggle('current', a === target))
}
$('cover').style.backgroundImage = `url("${window.art['op-vanguard']}")`
mission('extract')
operator(role)
display(layout)
gallery('supply-shots', [
  ['inventory', '局内背包'],
  ['stock', '仓库出售'],
  ['west', '高压 · 西岸出口'],
  ['east', '高压 · 东岸出口'],
])
gallery('signal-shots', [
  ['eliteConfig', '同时选择高压和精英'],
  ['elitePickup', 'Android 开箱提示'],
  ['eliteStart', '02:54 · 起点出现橙圈'],
  ['eliteLater', '02:50 · 其他人也在开箱'],
])
gallery('squad-shots', [
  ['squadOptions', '选择三人小队'],
  ['squadSearch', '向导在货箱旁等候'],
  ['squadSignal', '指挥队友带路'],
  ['squadDone', 'Android 三人撤离'],
])
gallery('deploy-shots', [
  ['deployment', '干员与六个槽位'],
  ['compactKit', '小屏横向布局'],
  ['nextLife', '等待下次部署'],
  ['newLife', '以新干员入场'],
])
gallery('help-shots', [
  ['rescue', '救援读条'],
  ['restored', '救援贡献'],
  ['lost', '未撤离的货物'],
  ['result', '网页成功结算'],
])
gallery('save-shots', [
  ['transfer', '替换前对照'],
  ['received', 'Android 导入后重启'],
  ['returned', '还原移动端进度'],
])
gallery('design-shots', [
  ['lobby', '大厅与角色立绘'],
  ['roster', '干员与职业'],
  ['hero', '局内 3D 角色'],
  ['backup', '简化渲染路径'],
])
window.addEventListener('scroll', scrollspy, { passive: true })
scrollspy()
