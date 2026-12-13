import { bind, wasd } from '../platform/bindings'
import { extra, panelNames, roleInfo, mapControls, type ExtraPanel } from './field-ui'
import {
  type GearId,
  slotNames,
  roles,
  escortNames,
  gearIds,
  stats,
  contracts,
  credits,
  gear,
  slots,
  scenarios,
  strengthNames,
  bySide,
  loot,
  modes,
  operators,
  timer,
  usedSlots,
  valueOf,
} from '../game/catalog'
import { previousTransfer } from '../game/transfer'
import { contractProgress, type Profile } from '../game/profile'
import type { Raid, Deployment } from '../game/simulation'
import { art, portrait, button, icon, key, pic, price, square, titleLine } from './parts'

export type Dialog =
  | 'bindings'
  | 'touch-layout'
  | 'more'
  | ExtraPanel
  | 'deploy'
  | 'transfer'
  | 'review-save'
  | 'inspect'
  | 'presets'
  | 'settings'
  | 'guide'
  | 'contracts'
  | 'map-select'
  | 'sell-all'
  | 'sell'
  | 'pause'
  | 'tactical'
  | 'inventory'
  | 'abandon'
  | 'error'
  | 'leave'
  | 'unlock'
const panel = (
  title: string,
  en: string,
  body: string,
  cls = ''
) => `<div class="veil" data-veil></div><section class="dialog panel ${cls}" role="dialog" aria-modal="true" aria-label="${title}">
  <header>${titleLine(title, en)}${square('close', '关闭', 'X')}</header><div class="dialog-body">${body}</div></section>`
const switcher = (act: string, label: string, enabled: boolean) =>
  `<button class="switch ${enabled ? 'on' : ''}" data-do="${act}" role="switch" aria-checked="${enabled}" aria-label="${label}"><i></i></button>`
export function inspection(p: Profile, item?: GearId, raid?: Raid) {
  const field = raid?.field
  const special = field?.pocket
    ? ['SIDE / 04', '流萤', '袖珍装置', '能量 ' + field.reserve + ' / 8　·　充能 1.4 秒']
    : field?.melee
      ? ['ARC / 03', '能量环', '近战工具', '近距离脉冲　·　无需充能']
      : undefined
  const operator = operators[p.role],
    g = item ? gear[item] : undefined
  const device = g?.slot === 'device' || g?.slot === 'secondary'
  const label = g ? (device ? '装置模型' : '穿戴预览') : '干员模型'
  const state = item
    ? p.unlocked.includes(item)
      ? p.loadout[g!.slot] === item
        ? '已装备'
        : '已拥有'
      : '未解锁 · 仅预览'
    : operator.job + '干员'
  return panel(
    label,
    '3D INSPECTION',
    `<div class="turntable">
    <div class="stage-info"><small>${special?.[0] || g?.series || operator.en}</small><h3>${special?.[1] || g?.name || operator.name}</h3><span>${special ? special[2] + '　·　已装备' : (g ? slotNames[g.slot] + '　·　' : '') + state}</span></div>
    <div id="preview-canvas"><span>载入模型…</span></div>
    <div class="stage-control">${square('model:larger', '放大', 'Plus')}${square('model:smaller', '缩小', 'Minus')}${square('model:reset', '重置视角', 'RotateCcw')}</div>
    <span class="stage-hint">${icon('MousePointer2', 15)} 拖动旋转　·　上下查看</span>
    </div>
    <footer><span>${special?.[3] || g?.stat || operator.skill + ' / ' + operator.trait}</span><div>${button('model:spin', '自动旋转', 'RotateCcw')}${device ? '' : button('model:stride', '行进', 'Activity')}${button('close', raid ? '继续行动' : item ? '返回战备' : '返回档案', 'ArrowLeft', 'primary')}</div></footer>`,
    'inspection'
  )
}
const saveSummary = (title: string, p: Profile) => `<div class="save-summary">
    <strong>${title}<span>${operators[p.role].name}　${price(p.credits)}</span></strong>
    <p>已拥有 ${p.unlocked.length} 件战备　·　仓库 ${p.warehouse.length} 件　·　行动 ${p.sorties + p.matches} 场</p>
  </div>`
export function reviewSave(current: Profile, next: Profile) {
  return panel(
    '核对存档',
    'COMPARE',
    `
    ${saveSummary('本机进度', current)}
    ${saveSummary('待导入进度', next)}
    <div class="dialog-note">${icon('TriangleAlert', 17)}替换本机信用点、仓库、战备、战绩与行动配置。保留本机操作、声音及画质。替换前的存档可还原一次。</div>
    <div class="buttons">${button('close', '取消')}${button('apply-save', '确认替换', 'Check', 'primary')}</div>`,
    'transfer'
  )
}
function transfer(p: Profile) {
  const prev = previousTransfer()
  return panel(
    '离线存档',
    'LOCAL SAVE',
    `
    ${saveSummary('本机进度', p)}
    <div class="save-actions">
      ${button('export-code', '复制本机存档码', 'Archive')}
      ${prev ? button('previous-code', '还原上次进度', 'History') : ''}
    </div>
    <label for="save-code">存档码</label>
    <textarea id="save-code" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="在这里粘贴另一端的完整存档码"></textarea>
    <div class="dialog-note">${icon('HardDrive', 17)}可在网页和 Android 间手动转移。只导入自己的存档码，继续前会先核对进度。</div>
    <div class="buttons">${button('close', '返回')}${button('review-code', '核对并导入', 'ArrowUpRight', 'primary')}</div>`,
    'transfer'
  )
}
function settings(p: Profile, native: boolean, playing: boolean) {
  return panel(
    '游戏设置',
    'SETTINGS',
    `
    <div class="preference"><strong>触屏操作<small>位置、大小、透明度与恢复默认</small></strong>${button('touch-layout', '触屏布局', 'Smartphone')}</div>
    ${native ? '' : `<div class="preference pc-link"><strong>键盘与鼠标<small>修改操作、恢复默认、干员独立方案</small></strong>${button('bindings', '键鼠设置', 'Keyboard')}</div>`}
    <div class="preference"><strong>游戏音效</strong>${switcher('sound', '游戏音效', p.prefs.sound)}</div>
    <div class="preference"><strong>视角灵敏度</strong><input aria-label="视角灵敏度" id="sensitivity" type="range" min="0.3" max="2" step=".1" value="${p.prefs.sensitivity}"><b id="sens-value">${p.prefs.sensitivity.toFixed(1)}×</b></div>
    <div class="preference"><strong>渲染画质</strong><div class="segments">${(['auto', 'low', 'high', 'basic'] as const).map((q, i) => `<button data-do="quality:${q}" aria-pressed="${p.prefs.quality === q}">${['自动', '流畅', '清晰', '兼容'][i]}</button>`).join('')}</div></div>
    <small class="quality-note">兼容模式简化光影，无需 WebGL。切换渲染模式在下一局生效。</small>
    <div class="preference"><strong>显示帧率<small>局内查看实际绘制帧率和分辨率</small></strong>${switcher('metrics', '显示帧率', p.prefs.metrics)}</div>
    <div class="preference"><strong>辅助瞄准<small>扩大准星附近敌方单位的命中范围</small></strong>${switcher('assist', '辅助瞄准', p.prefs.assist)}</div>
    ${native ? '' : `<div class="preference"><strong>始终显示触屏按键<small>触控为主的设备会自动显示</small></strong>${switcher('touch', '始终显示触屏按键', p.prefs.touch)}</div>`}
    <div class="dialog-note">${icon('HardDrive', 16)}进度仅保存在当前设备的${native ? '应用' : '浏览器'}中${playing ? '' : button('transfer', '离线存档', 'Archive', 'save-link')}</div>
    <div class="buttons">${button('guide', '行动指南', 'BookOpen')}${button('close', '完成', 'Check', 'primary')}</div>`
  )
}
function guide(touch: boolean, r?: Raid) {
  const pairs = touch
    ? [
        ['移动 / 快跑', '左摇杆 / 推到底'],
        ['转向', '拖动右半屏'],
        ['发射脉冲', '长按脉冲并拖动'],
        ['回收 / 救援', '靠近后点提示'],
        ['主动技能', '技能图标'],
        ['充能 / 选电芯', '点按 / 长按环形箭头'],
        ['物资或支援 / 快速恢复', '点按 / 长按医疗键'],
        ['地图 / 计分板', '点击对应图标'],
        ['切换 / 检视装置', '点按 / 长按底部槽位'],
        ['蹲姿 / 暂时蹲下', '点按 / 按住蹲姿键'],
        ['跳跃 / 翻越', '点跳跃 / 向前跳'],
        ['卧倒 / 飞扑', '点卧倒 / 奔跑中点飞扑'],
        ['聚焦 / 侧身', '点按切换或按住使用'],
        ['自动跑 / 屏息', '点双箭头 / 聚焦时按住'],
        ['技能与两个道具', '点按使用，长按检视'],
        ['小队指令 / 文字', '点按 / 长按电台'],
        ['标记 / 清除', '点按 / 长按定位键'],
        ['设备、倍率、整备', '右上角三横线'],
        ['布局编辑', '长按三横线或进入设置'],
      ]
    : [
        ['移动 / 快跑', key(wasd()) + ' ' + key(bind('run'))],
        ['跳跃翻越 / 飞扑', key(bind('jump')) + ' ' + key(bind('dive'))],
        ['蹲姿 / 按住蹲下', key(bind('crouch')) + ' ' + key(bind('duck'))],
        ['侧身 / 卧倒', key(bind('leanL')) + ' ' + key(bind('leanR')) + ' ' + key(bind('prone'))],
        ['自动奔跑 / 静步', key(bind('auto')) + ' ' + key(bind('quiet'))],
        ['发射 / 聚焦', key(bind('fire')) + ' ' + key(bind('aim'))],
        [
          '装置 / 近战 / 特装',
          key(bind('primary')) +
            ' ' +
            key(bind('backup')) +
            ' ' +
            key(bind('melee')) +
            ' ' +
            key(bind('other')),
        ],
        ['交互救援 / 背扶', key(bind('pick')) + ' ' + key(bind('aux'))],
        ['技能 / 战术道具', key(bind('skill')) + ' ' + key(bind('tool1')) + ' ' + key(bind('tool2'))],
        ['医疗或支援 / 快速恢复', key(bind('wheel')) + ' ' + key(bind('heal'))],
        ['充能 / 长按选电芯', key(bind('charge'))],
        ['地图 / 标记', key(bind('map')) + ' ' + key(bind('mark'))],
        ['背包或计分板 / 指令', key(bind('bag')) + ' ' + key(bind('radio'))],
        ['重新整备 / 暂停', key(bind('deploy')) + ' ' + key(bind('pause'))],
        ['检视 / 倍率 / 照明', key(bind('inspect')) + ' ' + key(bind('zoom')) + ' ' + key(bind('lamp'))],
        [
          '切换模式 / 战术设备 / 夜视',
          key(bind('single')) + ' ' + key(bind('target')) + ' ' + key(bind('night')),
        ],
        [
          '检视技能 / 战术道具',
          key(bind('skillView')) + ' ' + key(bind('toolView1')) + ' ' + key(bind('toolView2')),
        ],
        ['指令 / 文字 / 表情', key(bind('radio')) + ' ' + key(bind('chat')) + ' ' + key(bind('emoji'))],
        ['健康状态 / 工程维修', key(bind('health')) + ' ' + key(bind('repair'))],
      ]
  return panel(
    '行动指南',
    'FIELD MANUAL',
    `${r ? roleInfo(r) : ''}<div class="steps">
    <div><b>01</b><strong>回收</strong><p>靠近黄箱或紫色物资包，带走至少一件货物。</p></div>
    <div><b>02</b><strong>对抗</strong><p>瞄准对手释放脉冲，电量用完自动充能。</p></div>
    <div><b>03</b><strong>撤离</strong><p>在绿色信标内停留 4 秒，高压局会轮换地点。</p></div>
    </div>
    <div class="manual-modes"><p><b>高压 · 精英</b>　任一方首次打开货箱，原地亮起橙圈 8 秒，附近竞争者会前来查看。橙圈不会跟随开箱者。</p><p><b>三人小队</b>　雾港地图配置可开启两名 AI 队友。在战术地图选随行、找货箱或引导撤离。队员可以互救，每人每局限被救起一次，倒地等待 12 秒。自己携货进圈撤离。</p><p><b>据点争夺</b>　${scenarios.conquest.objective}在地图上选择据点可调动 3 名队友。</p><p><b>分区攻防</b>　${scenarios.rush.objective}每突破一段可补充增援和 50 秒。</p><p>阵地战中蓝色为队友，红色为对手。进入圈内即可占领，双方同圈时暂停。倒地 4 秒后重新部署。在暂停菜单中选择重新整备，换人换装下次部署生效。靠近倒地队友点救援，离开、受击或发射会打断。每次部署可被救起一次。</p></div>
    <div class="key-grid">${pairs.map(([a, b]) => `<div class="brief-row"><span>${a}</span><strong>${b}</strong></div>`).join('')}</div>
    <div class="dialog-note">${icon('CircleHelp', 17)}${touch ? '建议横屏游玩。' : '未锁定鼠标时可拖动画面转向、单击发射。浏览器可能会截获 Ctrl 组合键，建议此时切换蹲姿或更改按键。'}打开背包或地图会暂停计时。</div>
    <div class="buttons">${touch ? button('touch-layout', '触屏布局', 'Smartphone') : button('bindings', '键鼠设置', 'Keyboard')}${button('guide-toggle', touch ? '查看键鼠' : '查看触控', touch ? 'Keyboard' : 'Smartphone')}${button('close', '知道了', 'Check', 'primary')}</div>`,
    'wide'
  )
}
export function contractHTML(r?: Raid) {
  const progress = r ? contractProgress(r.droneKills, r.cargo) : [0, 0]
  return contracts
    .map(
      (c, i) =>
        `<div class="commission"><div>${icon(i ? 'Drone' : 'Box', 23)}<div><strong>${c.name}　<b>${progress[i]} / ${c.count}</b></strong><p>${c.desc}</p></div></div>${price(c.bonus)}</div>`
    )
    .join('')
}
function segments(
  title: string,
  op: string,
  values: (number | string)[],
  labels: string[],
  current: string | number
) {
  return `<div class="preference"><strong>${title}</strong><div class="segments">${values.map((v, i) => `<button data-do="${op}:${v}" aria-pressed="${current === v}">${labels[i]}</button>`).join('')}</div></div>`
}
function difficulty(p: Profile) {
  const sc = scenarios[p.scenario],
    battle = p.scenario !== 'extract'
  return panel(
    sc.map,
    sc.en,
    `<div class="map-config"><img src="${art(sc.art)}" alt="" class="map-photo">
    <div><strong>${sc.name}</strong><p>${sc.objective}</p></div></div>
    ${
      battle
        ? segments('阵营', 'team', [0, 1], [bySide(p.scenario, 0), bySide(p.scenario, 1)], p.team) +
          segments('对战规模', 'scale', [8, 16, 32], ['8v8', '16v16', '32v32'], p.scale)
        : `<div class="mode-list">${(['normal', 'surge'] as const)
            .map(
              (
                m,
                i
              ) => `<button data-do="mode:${m}" class="mode-option ${p.mode === m ? 'selected' : ''}"><span>${modes[m].label} ${p.mode === m ? icon('Check', 18) : ''}</span><p>${modes[m].desc}</p>
    <div>${icon('Clock3', 16)}${timer(modes[m].time)}　${icon('Boxes', 16)}${i ? '1.5' : '1.0'}×　${modes[m].rivals} 名对手</div></button>`
            )
            .join('')}</div>`
    }
    ${battle ? '' : segments('行动编组', 'escort', ['alone', 'crew'], ['独自行动', '三人小队'], p.escort ? 'crew' : 'alone')}
    ${segments('人机难度', 'strength', Object.keys(strengthNames), Object.values(strengthNames), p.strength)}
    <div class="dialog-note">${icon('Users', 17)}${battle ? '本机 1 人与 ' + (p.scale * 2 - 1) + ' 名 AI。' + (p.scale === 32 ? '大规模对战建议使用流畅画质。' : '') : p.mode === 'surge' && p.strength === 'expert' ? '首次开箱会在地图上留下 8 秒橙圈，吸引附近的竞争者。' : p.escort ? '本机 1 人与 2 名 AI 队友。可互相救援、指挥找箱和引导撤离。' : '与独立回收员争夺物资，击败对手可回收紫色物资包。'}</div>
    <div class="buttons">${button('close', '确认配置', 'Check', 'primary')}</div>`,
    'wide config-panel'
  )
}
function presets(p: Profile) {
  return panel(
    '战备方案',
    'PRESETS',
    `<p class="preset-hint">保存当前六件装备，之后可一键切换。</p>
  ${p.presets
    .map(
      (l, i) => `<div class="preset-row"><strong>0${i + 1}</strong>
  <div>${l ? slots.map((k) => `<span title="${gear[l[k]].name}">${pic(gear[l[k]].image)}</span>`).join('') : '尚未保存'}</div>
  ${button('store:' + i, l ? '覆盖' : '保存', undefined, 'secondary')}${l ? button('recall:' + i, '装配', undefined, 'primary') : ''}</div>`
    )
    .join('')}`,
    'wide'
  )
}
export function deployPanel(p: Profile, r: Raid, draft: Deployment) {
  const { role, kit } = draft
  const op = operators[role]
  const values = stats(kit, role)
  const current = role === r.role && slots.every((slot) => kit[slot] === r.loadout[slot])
  const header = `<div class="deploy-calls">${roles.map((id) => `<button data-do="deploy-role:${id}" aria-pressed="${role === id}">${portrait(id)}<span>${operators[id].name}</span></button>`).join('')}</div>
  <div class="deploy-ability"><strong>${op.job}　/　${op.skill}</strong><span>${op.brief}</span><em>${op.trait}</em></div>`
  const gearSet = slots
    .map((slot) => {
      const available = gearIds.filter((id) => gear[id].slot === slot && p.unlocked.includes(id))
      const item = gear[kit[slot]]
      const extra = available.length > 1
      return `<button data-do="deploy-slot:${slot}" ${extra ? '' : 'disabled'} aria-label="${slotNames[slot]} ${item.name}${extra ? '，切换装备' : ''}">${pic(item.image)}<span><small>${slotNames[slot]}</small>${item.name}</span>${extra ? icon('RotateCcw', 17) : ''}</button>`
    })
    .join('')
  const options = `<div class="deploy-presets"><button data-do="deploy-kit:now">当前配置</button><button data-do="deploy-kit:entry">入场配置</button>${p.presets.map((l, i) => (l ? `<button data-do="deploy-kit:${i}">方案 0${i + 1}</button>` : '')).join('')}</div>`
  return panel(
    '重新整备',
    'REDEPLOY',
    header +
      `<div class="deploy-gear">${gearSet}</div>${options}
    <div class="deploy-attribute"><b>护盾 ${values.shield}</b><b>移速 ${Math.round(values.speed * 100)}%</b><b>恢复包 ${values.meds}</b><b>电量 ${values.energy}</b></div>
    <div class="deploy-bottom"><p>点选干员，点带有循环图标的槽位换装。<br>仅本局下次重新部署生效。获救后沿用原配置。</p>
    ${button('deploy-confirm', current ? (r.queued ? '取消待部署配置' : '沿用当前配置') : '确认下次部署', 'Check', 'primary')}</div>`,
    'wide deploy-panel'
  )
}
function leaderboard(r: Raid) {
  const m = r.battle!
  return panel(
    '对局计分板',
    'SCOREBOARD',
    `<div class="board-head"><strong>${scenarios[m.scenario].name} · ${m.scale}v${m.scale}</strong><span>本机 1 人 · AI ${r.bots.length} 人</span><b>${timer(r.remain)}</b></div>
    <div class="board">${([r.team, 1 - r.team] as (0 | 1)[])
      .map(
        (side) => `<div class="team ${side === r.team ? 'blue' : 'red'}">
    <div class="team-head">${m.label(side)} · ${side === r.team ? '我方' : '敌方'}<b>${m.rush ? (side === 0 ? m.tickets + ' 增援' : 3 - m.stage + ' 段待守') : m.score[side] + ' 分'}</b></div>
    <div class="score-line labels"><span>队员</span><b>压制</b><b>倒地</b><b>助攻</b><b>救援</b><b>占点</b><b>得分</b></div>
    ${m
      .ranking(r, side)
      .map(
        (u) =>
          `<div class="score-line ${u === r.me ? 'self' : ''}"><span><small>${u.id === -1 ? '我' : 'AI'}</small>${u.id === -1 ? operators[u.role].name : u.name}</span><b>${u.kills}</b><b>${u.deaths}</b><b>${u.assists}</b><b>${u.revives}</b><b>${u.captures}</b><b>${u.points}</b></div>`
      )
      .join('')}</div>`
      )
      .join('')}</div>
    <div class="buttons">${button('tactical', '战术地图', 'Map')}${button('resume', '继续行动', 'Play', 'primary')}</div>`,
    'scoreboard'
  )
}
export const confirmDialog = (title: string, msg: string, ok: string, action: string, danger = false) =>
  panel(
    title,
    'CONFIRM',
    `<p class="confirmation">${msg}</p><div class="buttons">${button('close', '取消')}${button(action, ok, undefined, danger ? 'danger-btn' : 'primary')}</div>`,
    'small'
  )
export function overlay(which: Dialog, p: Profile, native: boolean, touch: boolean, r?: Raid) {
  switch (which) {
    case 'presets':
      return presets(p)
    case 'transfer':
      return transfer(p)
    case 'settings':
      return settings(p, native, !!r)
    case 'guide':
      return guide(touch, r)
    case 'contracts':
      return panel(
        '行动委托',
        'CONTRACTS',
        `${contractHTML()}<div class="dialog-note">${icon('FileCheck2', 17)}每局自动接取，成功撤离后发放额外信用点。</div><div class="buttons">${button('close', '返回大厅', 'ArrowLeft', 'primary')}</div>`
      )
    case 'map-select':
      return difficulty(p)
    case 'sell-all':
      return confirmDialog(
        '出售全部货物',
        `出售仓库里的 ${p.warehouse.length} 件货物可获得 ${credits(valueOf(p.warehouse))} 信用点。成交后无法撤销。`,
        '确认出售',
        'confirm-sale:all'
      )
    case 'abandon':
      return confirmDialog(
        '放弃行动',
        r?.battle
          ? '提前离场将计入战绩，本局不发放信用点。'
          : '本局回收的货物和委托奖励将会丢失。已入库的货物与战备不受影响。',
        '确认放弃',
        'quit',
        true
      )
    case 'error':
      return panel(
        '场景启动失败',
        'RENDERER',
        `<p>请检查浏览器硬件加速或更新系统 WebView，再重新进入。存档与战备均已保留。</p><div class="buttons">${button('close', '返回大厅', 'ArrowLeft', 'primary')}</div>`,
        'small'
      )
  }
  if (!r) return ''
  if (which === 'more') {
    const f = r.field
    return panel(
      '扩展操作',
      'QUICK ACTIONS',
      `<div class="touch-extra-grid">
     ${button('inspect', '装置检视', 'Eye')}
     ${button('single', f.single ? '单次脉冲' : '连续脉冲', 'Activity')}
     ${button('zoom', '聚焦 ×' + f.zoom, 'Scan')}
     ${button('devices', '战术设备', 'SlidersHorizontal')}
     ${button('lamp', f.lamp ? '照明已开' : '照明', 'Zap', f.lamp ? 'secondary is-on' : 'secondary')}
     ${button('night', f.night ? '夜视已开' : '夜视', 'Eye', f.night ? 'secondary is-on' : 'secondary')}
     ${button('target', f.lamp || f.range ? '关闭设备' : '测距照明', 'Target')}
     ${button('repair', '工程维修', 'ShieldCheck')}
     ${button('health', '健康状态', 'HeartPulse')}
     ${button('heal', '快速恢复', 'Cross')}
     ${button('emoji', '表情信号', 'Activity')}
     ${button('chat', '小队文字', 'Keyboard')}
     ${button('guide', '行动指南', 'BookOpen')}
     ${r.battle ? button('deploy', '重新整备', 'Layers') : button('cell', '电芯选择', 'BatteryCharging')}
     ${button('touch-layout', '触屏布局', 'Smartphone')}
     ${button('resume', '继续行动', 'Play', 'primary')}
      </div><p class="dialog-note">${operators[r.role].name} · ${operators[r.role].skill}　长按技能或道具查看详情</p>`,
      'wide touch-extra'
    )
  }
  if (which === 'giveup')
    return confirmDialog(
      '放弃本次救援',
      r.battle ? '放弃队友救援，进入下一次部署。' : '本次行动将直接失败，背包中的货物会丢失。',
      '放弃救援',
      'confirm-giveup',
      true
    )
  if (Object.prototype.hasOwnProperty.call(panelNames, which)) {
    const p = which as ExtraPanel
    return panel(
      which === 'wheel' && r.battle ? '阵地支援' : panelNames[p],
      'FIELD KIT',
      extra(p, r),
      'field-panel'
    )
  }
  if (which === 'pause')
    return panel(
      '行动暂停',
      'PAUSED',
      `<div class="pause-status"><span>${operators[r.role].name}　/　${scenarios[r.scenario].name}</span><b>${timer(r.remain)}</b></div>
    <div class="pause-buttons">${button('resume', '继续行动', 'Play', 'primary')}${button('tactical', '战术地图', 'Map')}${button('inventory', r.battle ? '计分板' : '背包', r.battle ? 'Trophy' : 'Backpack')}${button('guide', '行动指南', 'BookOpen')}${button('settings', '游戏设置', 'Settings')}${r.battle ? button('deploy', r.queued ? '待部署 · ' + operators[r.queued.role].name : '重新整备', 'Layers', 'secondary pause-deploy') : ''}${button('abandon', '放弃行动', 'DoorOpen', 'danger-btn')}</div>`,
      r.battle ? 'small pause-arena' : 'small'
    )
  if (which === 'inventory' && r.battle) return leaderboard(r)
  if (which === 'tactical' && r.battle) {
    const m = r.battle
    return panel(
      '战术地图',
      'TACTICAL MAP',
      `<div class="tactical-info"><div class="tactical-map"><div class="map-frame"><canvas id="tactical-map" width="612" height="720"></canvas></div><div class="mapbar"><span>滚轮缩放 · 拖动平移</span><small class="touch-hint">双指缩放</small>${square('map-zoom:out', '缩小地图', 'Minus')}${square('map-zoom:reset', '地图复位', 'RotateCcw')}${square('map-zoom:in', '放大地图', 'Plus')}</div></div><div>
    <h3>临海枢纽　<b>${timer(r.remain)}</b></h3>
    <p>${m.label(r.team)} · ${m.rush ? (r.team === 0 ? '推进至 ' : '防守 ') + m.current.code + ' 区，攻方增援 ' + m.tickets : '选择据点，指挥 3 名队友前往支援 24 秒。'}</p>
    <div class="order-list">${m.zones.map((z, i) => `<button class="${m.order === i ? 'selected' : ''}" data-do="order:${i}" ${m.rush ? 'disabled' : ''}><b>${z.code}</b><strong>${z.name}</strong><span>${m.rush && !m.open(i) ? (i < m.stage ? '已突破' : '未开启') : z.contested ? '争夺中' : z.owner === null ? '中立' : z.owner === r.team ? '己方' : '敌方'}</span>${m.rush ? '' : icon('ArrowUpRight', 16)}</button>`).join('')}</div>
    ${mapControls(r)}<div class="map-key"><span>我方 AI</span><span>对手 AI</span><span>当前方向</span></div>
    ${button('resume', '继续行动', 'Play', 'primary')}</div></div>`,
      'wide tactical'
    )
  }
  if (which === 'tactical')
    return panel(
      '战术地图',
      'TACTICAL MAP',
      `<div class="tactical-info"><div class="tactical-map"><div class="map-frame"><canvas id="tactical-map" width="612" height="720"></canvas></div><div class="mapbar"><span>滚轮缩放 · 拖动平移</span><small class="touch-hint">双指缩放</small>${square('map-zoom:out', '缩小地图', 'Minus')}${square('map-zoom:reset', '地图复位', 'RotateCcw')}${square('map-zoom:in', '放大地图', 'Plus')}</div></div><div>
    <h3>雾港船坞${r.escort ? ' · 三人小队' : ''}　<b>${timer(r.remain)}</b></h3>
    <p>${r.cargo.length ? '沿虚线前往' + r.evacuation.name + '，停留 4 秒。' : '本局撤离点为' + r.evacuation.name + '，至少回收一件货物。'}</p>
    ${mapControls(r)}<div class="legend"><span>${icon('Navigation', 16)}当前朝向</span><span>${icon('Box', 16)}黄箱 / 紫色物资包</span><span>${icon('Radio', 16)}${r.evacuation.name}</span><span>${icon(r.signalsEnabled ? 'Radio' : 'Drone', 16)}${r.signalsEnabled ? '橙圈 · 8 秒内开箱' : '可见巡逻机'}</span></div>
    ${
      r.escort
        ? `<div class="escort-orders"><div>小队指令 <span>${r.crew.map((b) => b.name + ' ' + (b.hp ? Math.ceil(b.hp) : b.respawn > 0 ? '待援' : '离场')).join('　')}</span></div>
      <div>${Object.entries(escortNames)
        .map(
          ([id, name]) =>
            `<button data-do="escort-order:${id}" aria-pressed="${r.escortOrder === id}" ${r.dead || !r.crew.some((b) => b.hp) || (id === 'exit' && !r.cargo.length) || (id === 'search' && !r.boxes.some((b) => !b.opened)) ? 'disabled' : ''}>${name}</button>`
        )
        .join('')}</div></div>`
        : contractHTML(r)
    }${button('resume', '继续行动', 'Play', 'primary')}
  </div></div>`,
      'wide tactical'
    )
  if (which === 'inventory') {
    return panel(
      '行动背包',
      'INVENTORY',
      `<div class="stock-summary"><span>已用格数　<b>${usedSlots(r.cargo)} / ${r.stats.capacity}</b></span><span>估值　${price(valueOf(r.cargo))}</span></div>
    <p class="dialog-note pc-hint">将鼠标指向物资，按 ${key(bind('dropHover'))} 快速放回。若浏览器截获组合键，请点击放回。</p><div class="cargo-list">${r.cargo.map((c, i) => `<div>${pic(loot[c.item].image)}<strong style="color:${loot[c.item].color}">${loot[c.item].name}</strong><small>${loot[c.item].size} 格</small>${price(c.value)}${button('drop:' + i, '放回', undefined, 'drop-btn')}</div>`).join('') || '<p>还没有货物，靠近黄色货箱即可回收。</p>'}</div>
    <div class="dialog-note">${icon('Package', 17)}货物仅在撤离后入库，放回的货物可从原箱重新回收。</div>
    <div class="buttons">${button('tactical', '战术地图', 'Map')}${button('resume', '继续行动', 'Play', 'primary')}</div>`
    )
  }
  return ''
}
