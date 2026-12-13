export type Scenario = 'extract' | 'conquest' | 'rush'
export type Team = 0 | 1
export type Strength = 'rookie' | 'regular' | 'expert'
export type Scale = 8 | 16 | 32
export type Slot = 'device' | 'secondary' | 'helmet' | 'suit' | 'vest' | 'bag'
export type Difficulty = 'normal' | 'surge'
export const scenarios = {
  extract: {
    name: '搜集撤离',
    en: 'RECOVERY',
    map: '雾港船坞',
    art: 'port',
    objective: '回收至少一件货物，前往绿色信标并停留 4 秒。',
  },
  conquest: {
    name: '据点争夺',
    en: 'CONTROL',
    map: '临海枢纽',
    art: 'front',
    objective: '占领 A、B、C，控制每个据点每秒得 1 分，先达 240 分或到时领先获胜。',
  },
  rush: {
    name: '分区攻防',
    en: 'BREAKTHROUGH',
    map: '临海枢纽',
    art: 'front',
    objective: '攻方依次占领三段，守方拖到时间结束或耗尽攻方增援。',
  },
} as const
export const strengthNames = { rookie: '新兵', regular: '标准', expert: '精英' }
export const escortNames = { follow: '随行', search: '找货箱', exit: '引导撤离' }
export type EscortOrder = keyof typeof escortNames
export const rescueWindow = 12
export const forces = ['潮汐', '礁石']
export const bySide = (mode: Scenario, team: Team) =>
  mode === 'rush' ? ['进攻方', '防守方'][team] : forces[team] + '队'
export const operators = {
  vanguard: {
    name: '潜锋',
    en: 'VANGUARD',
    job: '侦察',
    skill: '回声扫描',
    duration: 8,
    cooldown: 22,
    color: '#c6fc48',
    story: '港口引航员出身，熟悉雾里的每一座吊机。第一艘失联的回收船上，还有他没来得及取回的航行记录。',
    effect: '在视野和地图标出敌方单位与未开货箱，持续 8 秒。',
    brief: '标记敌方与货箱',
    trait: '广域接收',
    passive: '雷达感知距离增加 6 米。',
  },
  kite: {
    name: '云雀',
    en: 'KITE',
    job: '侦察',
    skill: '静默波',
    duration: 5,
    cooldown: 23,
    color: '#89f0c9',
    story: '从海上救援队转来的测绘员。她记得岛上每一条通往高处的旧管廊，也听得懂风暴里的无线电杂音。',
    effect: '干扰 18 米内的敌方单位，使其移动减慢并暂停脉冲，持续 5 秒。',
    brief: '干扰周围敌方行动',
    trait: '轻步',
    passive: '移动速度提高 5%。',
  },
  drift: {
    name: '飞梭',
    en: 'DRIFT',
    job: '突击',
    skill: '疾行',
    duration: 6,
    cooldown: 20,
    color: '#ffb669',
    story: '内湾快艇队的搜救员。总在最后一艘拖轮离开前，带着被困的同伴赶回码头。',
    effect: '移动速度提高 40%，持续 6 秒。',
    brief: '短时大幅提升移速',
    trait: '先行者',
    passive: '参与占领时多计半个人。回收货箱的距离增加 1 米。',
  },
  ember: {
    name: '燎原',
    en: 'EMBER',
    job: '突击',
    skill: '相位超载',
    duration: 5,
    cooldown: 24,
    color: '#ff8867',
    story: '她曾在断电的主港修复整段储能环。现在，她把那套应急供能技术装进了便携设备。',
    effect: '立即充满当前装置，5 秒内释放脉冲不耗能。',
    brief: '瞬间充能并锁定电量',
    trait: '增幅器',
    passive: '主备装置脉冲强度均提高 4 点。',
  },
  pilot: {
    name: '引航',
    en: 'PILOT',
    job: '支援',
    skill: '应急恢复',
    duration: 0,
    cooldown: 25,
    color: '#ffae6a',
    story: '常年随远洋救援船出海的队医。雾港停电以来，她一直在寻找失踪的医疗运输队。',
    effect: '立即恢复 55 点生命，生命满时不消耗技能。',
    brief: '立即恢复 55 点生命',
    trait: '随身补给',
    passive: '每次部署多带 1 个恢复包。',
  },
  mender: {
    name: '白帆',
    en: 'MENDER',
    job: '支援',
    skill: '救援信标',
    duration: 0,
    cooldown: 26,
    color: '#78edb8',
    story: '白帆的工作台还在远洋医院船的甲板上。他的呼号曾经让九艘在雾里迷航的船找到方向。',
    effect: '为自己与 15 米内的队友恢复 38 点生命。',
    brief: '为附近友方恢复生命',
    trait: '精细护理',
    passive: '每个恢复包额外恢复 15 点生命。',
  },
  warden: {
    name: '磐石',
    en: 'WARDEN',
    job: '工程',
    skill: '偏转屏障',
    duration: 6,
    cooldown: 26,
    color: '#74e4ff',
    story: '水下钢构的检修负责人，习惯在海床上负重前行。风暴过后，依然有人等他守住北岸的最后一班船。',
    effect: '展开屏障，持续 6 秒抵消所有伤害。',
    brief: '短时抵消所有伤害',
    trait: '厚壳',
    passive: '护盾上限增加 12 点。',
  },
  bolt: {
    name: '铆钉',
    en: 'RIVET',
    job: '工程',
    skill: '整备脉冲',
    duration: 0,
    cooldown: 21,
    color: '#f9da62',
    story: '枢纽站最年轻的检修班长。风暴刚过，他就架起一条临时供电线，让西塔重新亮了起来。',
    effect: '为自己与 15 米内的队友补充 42 点护盾。',
    brief: '修复附近友方护盾',
    trait: '快充回路',
    passive: '主备装置充能时间缩短 20%。',
  },
} as const
export type Role = keyof typeof operators
export const roles = Object.keys(operators) as Role[]
export const jobs = ['侦察', '突击', '支援', '工程'] as const
export const slots: Slot[] = ['device', 'secondary', 'helmet', 'suit', 'vest', 'bag']
export const slotNames = {
  device: '主装置',
  secondary: '备用装置',
  helmet: '头盔',
  suit: '防护服',
  vest: '胸挂',
  bag: '背包',
}
export type GearId =
  | 'echo'
  | 'flux'
  | 'tide'
  | 'sun'
  | 'spark'
  | 'twin'
  | 'cap'
  | 'reef'
  | 'abyss'
  | 'weave'
  | 'shell'
  | 'seal'
  | 'line'
  | 'aid'
  | 'cell'
  | 'scout'
  | 'cargo'
  | 'trail'
export const gear: Record<
  GearId,
  {
    slot: Slot
    name: string
    series: string
    price: number
    image: number
    desc: string
    stat: string
    energy?: number
    power?: number
    interval?: number
    shield?: number
    capacity?: number
    speed?: number
    meds?: number
    bonus?: number
    charge?: number
    range?: number
  }
> = {
  echo: {
    slot: 'device',
    name: '回响',
    series: 'ECHO 01',
    price: 0,
    image: 0,
    desc: '稳定的脉冲节奏，适合跟踪快速移动的目标。',
    stat: '能量 24　强度 24',
    energy: 24,
    power: 24,
    interval: 0.16,
  },
  flux: {
    slot: 'device',
    name: '白昼',
    series: 'FLUX 02',
    price: 4600,
    image: 3,
    desc: '单次脉冲强度高，两次释放间隔更长。',
    stat: '能量 16　强度 48',
    energy: 16,
    power: 48,
    interval: 0.28,
  },
  tide: {
    slot: 'device',
    name: '潮汐',
    series: 'TIDE 03',
    price: 3200,
    image: 9,
    desc: '高频脉冲阵列，电量充足，适合持续释放。',
    stat: '能量 36　强度 17',
    energy: 36,
    power: 17,
    interval: 0.1,
  },
  sun: {
    slot: 'device',
    name: '日冕',
    series: 'SOL 04',
    price: 5800,
    image: 10,
    desc: '高强度单次脉冲，需要掌握充能时机。',
    stat: '能量 10　强度 72',
    energy: 10,
    power: 72,
    interval: 0.43,
  },
  spark: {
    slot: 'secondary',
    name: '微光',
    series: 'SPARK',
    price: 0,
    image: 11,
    desc: '小型备用装置，电量独立，随时可以切换。',
    stat: '能量 12　强度 20',
    energy: 12,
    power: 20,
    interval: 0.17,
  },
  twin: {
    slot: 'secondary',
    name: '双星',
    series: 'GEMINI',
    price: 1800,
    image: 12,
    desc: '紧凑的双相模块，每次发出一束复合脉冲。',
    stat: '能量 8　强度 36',
    energy: 8,
    power: 36,
    interval: 0.24,
  },
  cap: {
    slot: 'helmet',
    name: '巡岸盔',
    series: 'RANGE',
    price: 0,
    image: 13,
    desc: '集成基础感应器，结构轻巧。',
    stat: '感知半径 16 米',
    range: 16,
  },
  reef: {
    slot: 'helmet',
    name: '岛礁盔',
    series: 'REEF',
    price: 2400,
    image: 14,
    desc: '强化接收阵列，在雷达上显示更远的可见单位。',
    stat: '感知 24 米　护盾 +8',
    range: 24,
    shield: 8,
  },
  abyss: {
    slot: 'helmet',
    name: '深渊盔',
    series: 'ABYSS',
    price: 2900,
    image: 15,
    desc: '使用深潜舱同款护盾模块，略微增加负重。',
    stat: '护盾 +25　移速 −4%',
    range: 16,
    shield: 25,
    speed: -0.04,
  },
  weave: {
    slot: 'suit',
    name: '轻织防护服',
    series: 'WEAVE',
    price: 0,
    image: 1,
    desc: '标准轻质纤维，行动时保持灵活。',
    stat: '护盾 35　移速 ±0%',
    shield: 35,
  },
  seal: {
    slot: 'suit',
    name: '海堤防护服',
    series: 'SEAL',
    price: 2100,
    image: 16,
    desc: '中型防护层，兼顾长途移动与抗冲击。',
    stat: '护盾 60　移速 −4%',
    shield: 60,
    speed: -0.04,
  },
  shell: {
    slot: 'suit',
    name: '深潜防护服',
    series: 'SHELL',
    price: 3400,
    image: 4,
    desc: '加厚防护层，能抵消更多伤害。',
    stat: '护盾 85　移速 −8%',
    shield: 85,
    speed: -0.08,
  },
  line: {
    slot: 'vest',
    name: '系带胸挂',
    series: 'CARRIER',
    price: 0,
    image: 17,
    desc: '轻便胸挂，保留标准的补给与充能速度。',
    stat: '标准挂点　恢复包 2',
  },
  aid: {
    slot: 'vest',
    name: '救援胸挂',
    series: 'RESCUE',
    price: 1900,
    image: 18,
    desc: '在每次部署时补充额外的应急物资。',
    stat: '恢复包 +2　移速 −2%',
    meds: 2,
    speed: -0.02,
  },
  cell: {
    slot: 'vest',
    name: '电容胸挂',
    series: 'CAPACITOR',
    price: 2600,
    image: 19,
    desc: '额外的蓄能接口同时增强主备装置。',
    stat: '能量 +4　充能耗时 −15%',
    bonus: 4,
    charge: 0.15,
  },
  scout: {
    slot: 'bag',
    name: '轻行背包',
    series: 'SCOUT',
    price: 0,
    image: 2,
    desc: '小型回收包，适合短途往返。',
    stat: '容量 6 格　移速 ±0%',
    capacity: 6,
  },
  trail: {
    slot: 'bag',
    name: '山线背包',
    series: 'TRAIL',
    price: 2100,
    image: 20,
    desc: '额外两格收纳空间，并附带一份恢复包。',
    stat: '容量 8 格　恢复包 +1',
    capacity: 8,
    speed: -0.03,
    meds: 1,
  },
  cargo: {
    slot: 'bag',
    name: '远洋背包',
    series: 'CARGO',
    price: 3800,
    image: 5,
    desc: '增加收纳空间，可一次带回更多货物。',
    stat: '容量 10 格　移速 −6%',
    capacity: 10,
    speed: -0.06,
  },
}
export const gearIds = Object.keys(gear) as GearId[]
export type Loadout = Record<Slot, GearId>
export const starter: Loadout = {
  device: 'echo',
  secondary: 'spark',
  helmet: 'cap',
  suit: 'weave',
  vest: 'line',
  bag: 'scout',
}
export const modes = {
  normal: {
    name: '常规',
    label: '常规行动',
    time: 300,
    factor: 1,
    rivals: 3,
    droneCount: 5,
    damage: 9,
    hitDelay: 2.3,
    desc: '港区能见度良好，适合熟悉路线。',
  },
  surge: {
    name: '高压',
    label: '高压行动',
    time: 180,
    factor: 1.5,
    rivals: 5,
    droneCount: 8,
    damage: 14,
    hitDelay: 1.85,
    desc: '东西岸随机撤离，货物估值 ×1.5。',
  },
} as const
export const loot = {
  disk: {
    name: '工业硬盘',
    quality: '常规',
    image: 6,
    color: '#7bd1ff',
    price: 650,
    size: 1,
    desc: '从货运终端拆下的加固存储盘。',
  },
  core: {
    name: '相位晶核',
    quality: '稀有',
    image: 7,
    color: '#ce9bff',
    price: 1750,
    size: 2,
    desc: '深海勘探仪中保存完好的晶核。',
  },
  archive: {
    name: '航行记录仪',
    quality: '机密',
    image: 8,
    color: '#ffc263',
    price: 3200,
    size: 2,
    desc: '装有失联船队最后一组航行数据。',
  },
  compass: {
    name: '黄铜罗盘',
    quality: '珍藏',
    image: 21,
    color: '#ffc263',
    price: 2550,
    size: 1,
    desc: '罗盘的刻度圈上留着一段手写经纬度。',
  },
  chip: {
    name: '导航芯片',
    quality: '稀有',
    image: 22,
    color: '#ce9bff',
    price: 1300,
    size: 1,
    desc: '用于雾中导航的小型运算模组。',
  },
  radio: {
    name: '船用信标',
    quality: '机密',
    image: 23,
    color: '#ffc263',
    price: 3650,
    size: 3,
    desc: '依然在发送最后一次出港的船舶编号。',
  },
  ship: {
    name: '鎏金航船',
    quality: '传世',
    image: 24,
    color: '#ff816d',
    price: 6800,
    size: 3,
    desc: '首艘越过风暴带的远洋船纪念模型。',
  },
} as const
export type ItemId = keyof typeof loot
export const items = Object.keys(loot) as ItemId[]
export const contracts = [
  { name: '物资回收', desc: '携带 3 件货物撤离', count: 3, bonus: 800 },
  { name: '净空行动', desc: '清除 2 架巡逻机并撤离', count: 2, bonus: 1000 },
] as const
export const credits = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
export function timer(t: number) {
  const v = Math.ceil(Math.max(t, 0))
  return String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0')
}
export function stats(loadout: Loadout, role?: Role, secondary = false) {
  const unit = gear[secondary ? loadout.secondary : loadout.device]
  const { suit, helmet, bag, vest } = loadout
  const speed = [suit, helmet, bag, vest].reduce(
    (n, id) => n + (gear[id].speed || 0),
    role === 'kite' ? 1.05 : 1
  )
  return {
    capacity: gear[bag].capacity!,
    shield: gear[suit].shield! + (gear[helmet].shield || 0) + (role === 'warden' ? 12 : 0),
    speed: Math.round(speed * 100) / 100,
    energy: unit.energy! + (gear[vest].bonus || 0),
    power: unit.power! + (role === 'ember' ? 4 : 0),
    interval: unit.interval!,
    radar: gear[helmet].range! + (role === 'vanguard' ? 6 : 0),
    meds: 2 + (gear[bag].meds || 0) + (gear[vest].meds || 0) + (role === 'pilot' ? 1 : 0),
    healing: role === 'mender' ? 60 : 45,
    charge: (secondary ? 1.08 : 1.65) * (1 - (gear[vest].charge || 0)) * (role === 'bolt' ? 0.8 : 1),
    reach: role === 'drift' ? 3.95 : 2.95,
  }
}
export type Cargo = { item: ItemId; value: number }
export const valueOf = (bag: Cargo[]) => bag.reduce((sum, c) => sum + c.value, 0)
export const usedSlots = (bag: Cargo[]) => bag.reduce((sum, c) => sum + loot[c.item].size, 0)
