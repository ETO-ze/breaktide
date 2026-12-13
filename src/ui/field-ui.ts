import { cellNames, costs, packNames, supportNames, tools, belts, jobNames } from '../game/field'
import { operators } from '../game/catalog'
import { distance } from '../game/harbor'
import type { Raid } from '../game/simulation'
import { button, icon, key, portrait, type IconName } from './parts'
import { bind } from '../platform/bindings'

export type ExtraPanel =
  | 'devices'
  | 'skillView'
  | 'toolView1'
  | 'toolView2'
  | 'health'
  | 'radio'
  | 'chat'
  | 'emoji'
  | 'wheel'
  | 'cell'
  | 'giveup'
export const panelNames = {
  devices: '战术设备',
  skillView: '干员技能',
  toolView1: '战术道具一',
  toolView2: '战术道具二',
  health: '健康与战备',
  radio: '小队指令',
  chat: '小队文字',
  emoji: '表情信号',
  wheel: '医疗轮盘',
  cell: '电芯选择',
  giveup: '放弃救援',
}
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const wheelIcons: IconName[] = [
  'HeartPulse',
  'Shield',
  'BatteryCharging',
  'Scan',
  'Box',
  'Shield',
  'Zap',
  'Target',
  'BatteryCharging',
]
export function roleInfo(r: Raid) {
  const op = operators[r.role],
    belt = belts[r.role]
  return `<section class="role-brief">${portrait(r.role)}<div><b>${op.name}　·　${op.job}　${key(bind('skill'))} ${op.skill}</b><p>${op.effect}</p><p>特长　${op.trait} · ${op.passive}</p></div></section>
   <div class="tool-guide">${belt.map((t, i) => `<span>${key(bind(i ? 'tool2' : 'tool1'))} ${tools[t][0]} · ${tools[t][1]}</span>`).join('')}</div>`
}
export function extra(which: ExtraPanel, r: Raid) {
  const f = r.field,
    m = r.battle
  if (which === 'devices')
    return `<div class="device-grid">${(['range', 'lamp', 'night'] as const).map((id, i) => `<button class="wheel-option ${f[id] ? 'active' : ''}" aria-pressed="${f[id]}" data-do="toggle-device:${id}"><span>${key(bind((['primary', 'backup', 'melee'] as const)[i]))}　${['距离显示', '装置照明', '夜视显示'][i]}</span><b>${f[id] ? '已开启' : '已关闭'}</b></button>`).join('')}</div>
 <p class="dialog-note touch-hint">点选各项开关。测距和照明也可在扩展操作中一起切换。</p><p class="dialog-note pc-hint">轻按 ${key(bind('target'))} 同时切换测距和照明。夜视可单独切换。</p>
 <div class="buttons">${button('resume', '继续行动', 'Play', 'primary')}</div>`
  if (which === 'skillView' || which === 'toolView1' || which === 'toolView2') {
    const op = operators[r.role]
    const skill = which === 'skillView',
      i = which === 'toolView2' ? 1 : 0
    const [name, desc, cooldown] = tools[belts[r.role][i]]
    const wait = skill ? r.cooldown : f.beltCd[i]
    return `<div class="tool-detail"><strong>${key(bind(skill ? 'skill' : i ? 'tool2' : 'tool1'))}　${skill ? op.skill : name}</strong><p>${skill ? op.effect : desc}</p><p>${skill ? op.name + ' · ' + op.trait : '冷却 ' + cooldown + ' 秒'}　·　${wait > 0 ? '剩余 ' + Math.ceil(wait) + ' 秒' : '已就绪'}</p></div>
   <div class="buttons">${button('guide', '干员档案', 'BookOpen')}${button('resume', '继续行动', 'Play', 'primary')}</div>`
  }
  if (which === 'health')
    return (
      roleInfo(r) +
      `<div class="field-vitals">${[
        ['生命', r.hp, 100],
        ['护盾', r.shield, r.stats.shield],
        ['恢复包', r.meds, r.stats.meds],
        ['呼吸', Math.round(100 * r.breath), 100],
        ['主装置', r.cells[0], r.devices[0].energy],
        ['备用装置', r.cells[1], r.devices[1].energy],
      ]
        .map(
          ([l, n, m]) =>
            `<div><span>${l} <b>${Math.ceil(+n)} / ${m}</b></span><i style="--pct:${Math.min(100, (100 * +n) / +m)}%"></i></div>`
        )
        .join('')}</div>
 <div class="buttons">${button('quick-heal', '恢复包', 'HeartPulse')}${button('wheel', m ? '阵地支援' : '医疗轮盘', 'Layers')}${button('resume', '继续行动', 'Play', 'primary')}</div>`
    )
  if (which === 'chat')
    return `<div class="chat-rows">${
      f.radioLog
        .slice()
        .reverse()
        .map(({ speaker, text }) => `<p><b>${escape(speaker)}</b>　${escape(text)}</p>`)
        .join('') || '<p>本局暂无消息</p>'
    }</div>
 <p class="dialog-note">离线指令可输入「集合」「前往标记」「跟随」${m ? '或据点代号 A、B、C' : '「找箱」「撤离」'}。仅对本机 AI 生效。</p>
 <form id="radio-form"><input type="text" id="chat-text" placeholder="输入指令，Enter 发送" maxlength="48" autocomplete="off" aria-label="小队指令"><button class="primary">发送</button></form>`
  if (which === 'radio' || which === 'emoji') {
    const choices =
      which === 'emoji'
        ? [
            ['ok', '收到', 'Check'],
            ['thanks', '谢谢', 'HeartPulse'],
            ['help', '求援', 'Cross'],
          ]
        : [
            ['move', '前往标记', 'MapPin'],
            ['here', '向我集合', 'Users'],
            ['follow', '跟我走', 'Navigation'],
            ...(m
              ? m.zones.map((z) => [z.code, z.code + ' ' + z.name, 'Target'])
              : [
                  ['search', '找货箱', 'Box'],
                  ['exit', '引导撤离', 'Radio'],
                ]),
          ]
    return `<div class="quick-comms">${choices.map(([id, title, ic], i) => `<button class="wheel-option" data-do="radio-order:${id}">${icon(ic as IconName, 26)}<span>${title}</span>${i < 4 ? key(bind((['primary', 'backup', 'melee', 'other'] as const)[i])) : ''}</button>`).join('')}</div>
 <div class="dialog-note">${m || r.escort ? '蓝色为己方 AI。分队优先完成救援，再执行指令。' : '本局为独行，行动台仍可提供货物和出口导航。'}</div>
 <div class="buttons">${button('chat', '小队文字', 'Keyboard')}${button('resume', '继续行动', 'Play', 'primary')}</div>`
  }
  const cells = which === 'cell'
  const opts = cells ? cellNames : m ? supportNames : packNames
  const counts = [r.meds, f.shields, f.batteries]
  const details = cells
    ? ['标准强度与速度', '每次消耗 2 格，强度 +45%', '每两次消耗 1 格，强度 −31%']
    : m
      ? ['扫描 10 秒', '分队治疗与个人补给', '附近队员短时保护']
      : ['恢复 ' + r.stats.healing + ' 点生命', '补满个人护盾', '充满所有装置']
  return `<div class="wheel-header">${cells ? '主备装置通用 · 当前 ' + cellNames[f.cell] : m ? '剩余支援点 ' + f.budget + (f.supportCd ? ' · 冷却 ' + Math.ceil(f.supportCd) + ' 秒' : ' · 个人贡献可补充') : '本局携带物资'}</div>
 <div class="radial"><i>${icon(cells ? 'Zap' : m ? 'Radio' : 'Cross', 26)}</i>${opts
   .map(
     (
       label,
       i
     ) => `<button class="wheel-option ${cells && i === f.cell ? 'active' : ''}" data-do="${cells ? 'use-cell' : 'use-pack'}:${i}" ${!cells && (m ? f.budget < costs[i] || f.supportCd > 0 : !counts[i]) ? 'disabled' : ''}>
 ${icon(wheelIcons[i + (cells ? 6 : m ? 3 : 0)], 25)}<strong>${key(bind((['primary', 'backup', 'melee'] as const)[i]))} ${label}${cells ? '' : m ? ' · ' + costs[i] : ' ×' + counts[i]}</strong><small>${details[i]}</small></button>`
   )
   .join('')}</div>
 <p class="touch-hint wheel-tip-touch">点选使用，按返回键取消</p><p class="wheel-tip">点击选项或按对应快捷键　·　Esc 取消</p>`
}
export function mapControls(r: Raid) {
  const pin = r.field.marker
  return `<div class="nav-card"><div><span>${icon('MapPin', 16)} ${pin ? pin.name + '　' + Math.ceil(pin.distance) + ' m' : '单击地图设标记'}</span>
 ${pin ? '<button data-do="map-clear">清除</button>' : ''}</div>
 <div class="nav-targets"><button data-do="nav:supply">补给</button><button data-do="nav:relay">中继</button>${r.battle ? '<button data-do="nav:zone">当前目标</button>' : '<button data-do="nav:box">货箱</button><button data-do="nav:exit">撤离点</button>'}</div>
 ${pin && (r.battle || r.escort) ? '<button class="send-to" data-do="radio-order:move">分队前往标记 · 20 秒</button>' : ''}
 <small>${key(bind('pick'))} 补给恢复包与能量 · 中继扫描并刷新技能</small></div>`
}
export function destination(r: Raid, id: string) {
  const nearest = <A extends { x: number; z: number }>(list: A[]) =>
    list.slice().sort((a, b) => distance(a, r.player) - distance(b, r.player))[0]
  if (id === 'box') {
    const p = r.nearest.box
    if (p) r.field.mark(p, '物资', false)
    return !!p
  }
  if (id === 'exit') {
    r.field.mark(r.evacuation, r.evacuation.name, false)
    return true
  }
  if (id === 'zone' && r.battle) {
    const m = r.battle,
      z = m.rush ? m.current : nearest(m.zones.filter((z) => z.owner !== r.team)) || nearest(m.zones)
    r.field.mark(z, z.name, false)
    return true
  }
  const site = nearest(r.field.stations.filter((p) => p.type === id && !p.used))
  if (site) r.field.mark(site, site.name, false)
  return !!site
}
export function badges(r: Raid) {
  const f = r.field,
    m = r.battle
  const body = (id: string, code: string, name: string, cd: number, ic: IconName) =>
    `<button data-do="${id}" class="kit-button ${cd > 0 ? 'cooling' : ''}" title="${name}">${icon(ic, 20)}<span>${cd > 0 ? Math.ceil(cd) + 's' : name}</span>${key(code)}</button>`
  const [v, g] = belts[r.role]
  return (
    body('tool:0', bind('tool1'), tools[v][0], f.beltCd[0], 'Disc3') +
    body('tool:1', bind('tool2'), tools[g][0], f.beltCd[1], 'Layers') +
    body('device:3', bind('other'), m ? jobNames[f.job] : '流萤', m ? f.jobCd : 0, m ? 'Users' : 'Zap') +
    body('wheel', bind('wheel'), m ? '支援 ' + f.budget : '物资', m ? f.supportCd : 0, m ? 'Radio' : 'Box')
  )
}
