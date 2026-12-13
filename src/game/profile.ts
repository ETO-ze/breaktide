import {
  contracts,
  gear,
  gearIds,
  items,
  roles,
  slots,
  starter,
  type Scenario,
  type Strength,
  type Team,
  type Scale,
  type Cargo,
  type Difficulty,
  type GearId,
  type Loadout,
  type Role,
  valueOf,
} from './catalog'

export type Quality = 'auto' | 'low' | 'high' | 'basic'
export type Preferences = {
  sound: boolean
  sensitivity: number
  quality: Quality
  metrics: boolean
  assist: boolean
  touch: boolean
}
export type BattleRecord = {
  scenario: 'conquest' | 'rush'
  team: Team
  score: [number, number]
  scale: Scale
  strength: Strength
  deaths: number
  captures: number
  assists: number
  revives?: number
  points: number
  rank: number
}
export type Outcome = 'victory' | 'defeat' | 'draw' | 'extracted' | 'lost' | 'timeout' | 'abandoned'
export type Result = {
  id: string
  at: number
  role: Role
  mode: Difficulty
  outcome: Outcome
  duration: number
  kills: number
  cargo: Cargo[]
  battle?: BattleRecord
  squad?: { standing: number; rescues: number }
  rivals?: number
}
export type RecordLine = Omit<Result, 'cargo'> & { value: number; count: number; bonus: number }
export type Profile = {
  version: 1
  credits: number
  loadout: Loadout
  unlocked: GearId[]
  role: Role
  mode: Difficulty
  scenario: Scenario
  team: Team
  strength: Strength
  scale: Scale
  matches: number
  escort: boolean
  wins: number
  points: number
  presets: (Loadout | null)[]
  warehouse: Cargo[]
  prefs: Preferences
  history: RecordLine[]
  sorties: number
  successes: number
  earned: number
}
export const storageKey = 'breaktide.profile.1'
export function fresh(): Profile {
  return {
    version: 1,
    credits: 6000,
    loadout: { ...starter },
    unlocked: Object.values(starter),
    role: 'vanguard',
    mode: 'normal',
    warehouse: [],
    history: [],
    sorties: 0,
    successes: 0,
    earned: 0,
    scenario: 'extract',
    team: 0,
    strength: 'regular',
    scale: 8,
    escort: false,
    matches: 0,
    wins: 0,
    points: 0,
    presets: [null, null, null],
    prefs: { sound: true, sensitivity: 1, quality: 'auto', metrics: false, assist: true, touch: false },
  }
}
const amount = (x: unknown, def = 0) => (typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 ? x : def)
const flag = (x: unknown, def: boolean) => (typeof x === 'boolean' ? x : def)
const validBattle = (b: BattleRecord) =>
  ['conquest', 'rush'].includes(b.scenario) &&
  [0, 1].includes(b.team) &&
  [8, 16, 32].includes(b.scale) &&
  ['rookie', 'regular', 'expert'].includes(b.strength) &&
  Array.isArray(b.score) &&
  b.score.length === 2 &&
  [b.deaths, b.captures, b.assists, b.revives ?? 0, b.points, b.rank, ...b.score].every(
    (v) => amount(v, -1) >= 0
  )
const validLine = (x: RecordLine) =>
  x &&
  typeof x.id === 'string' &&
  ['normal', 'surge'].includes(x.mode) &&
  roles.includes(x.role) &&
  (x.squad === undefined ||
    (!x.battle &&
      !!x.squad &&
      [0, 1, 2, 3].includes(x.squad.standing) &&
      [0, 1, 2, 3].includes(x.squad.rescues))) &&
  (x.battle
    ? validBattle(x.battle) && ['victory', 'defeat', 'draw', 'abandoned'].includes(x.outcome)
    : ['extracted', 'lost', 'timeout', 'abandoned'].includes(x.outcome)) &&
  [x.at, x.count, x.duration, x.bonus, x.kills, x.rivals ?? 0, x.value].every((v) => amount(v, -1) >= 0)
export function parseProfile(raw: string | null) {
  const profile = fresh()
  if (!raw) return profile
  try {
    const stored: Profile = JSON.parse(raw)
    if (!stored || stored.version !== 1) return profile
    profile.credits = amount(stored.credits, profile.credits)
    if (roles.includes(stored.role)) profile.role = stored.role
    if (stored.mode === 'surge') profile.mode = 'surge'
    profile.escort = stored.escort === true
    if (stored.scenario === 'rush' || stored.scenario === 'conquest') profile.scenario = stored.scenario
    if (stored.team === 1) profile.team = 1
    if (stored.scale === 16 || stored.scale === 32) profile.scale = stored.scale
    if (stored.strength === 'rookie' || stored.strength === 'expert') profile.strength = stored.strength
    profile.matches = amount(stored.matches)
    profile.wins = Math.min(amount(stored.wins), profile.matches)
    profile.points = amount(stored.points)
    if (Array.isArray(stored.unlocked))
      profile.unlocked = [
        ...new Set([...profile.unlocked, ...stored.unlocked.filter((id) => gearIds.includes(id))]),
      ]
    for (const slot of slots) {
      const id = stored.loadout?.[slot]
      if (profile.unlocked.includes(id) && gear[id].slot === slot) profile.loadout[slot] = id
    }
    if (Array.isArray(stored.presets))
      for (const [i, loadout] of stored.presets.slice(0, 3).entries()) {
        if (
          loadout &&
          slots.every((s) => profile.unlocked.includes(loadout[s]) && gear[loadout[s]].slot === s)
        ) {
          profile.presets[i] = Object.fromEntries(slots.map((s) => [s, loadout[s]])) as Loadout
        }
      }
    if (Array.isArray(stored.warehouse))
      profile.warehouse = stored.warehouse.filter((c) => c && items.includes(c.item) && amount(c.value) > 0)
    if (Array.isArray(stored.history)) profile.history = stored.history.filter(validLine).slice(0, 30)
    profile.sorties = amount(stored.sorties)
    profile.successes = Math.min(profile.sorties, amount(stored.successes))
    profile.earned = amount(stored.earned)
    const prefs = stored.prefs
    if (prefs) {
      profile.prefs.sound = flag(prefs.sound, true)
      profile.prefs.metrics = flag(prefs.metrics, false)
      profile.prefs.assist = flag(prefs.assist, true)
      profile.prefs.touch = flag(prefs.touch, false)
      if (typeof prefs.sensitivity === 'number')
        profile.prefs.sensitivity = Math.min(2, Math.max(0.3, prefs.sensitivity))
      if (['auto', 'low', 'high', 'basic'].includes(prefs.quality)) profile.prefs.quality = prefs.quality
    }
    return profile
  } catch {
    return fresh()
  }
}
export function readProfile() {
  try {
    return parseProfile(localStorage.getItem(storageKey))
  } catch {
    return fresh()
  }
}
export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(p))
    return true
  } catch {
    return false
  }
}
export function equip(p: Profile, id: GearId) {
  if (!gearIds.includes(id)) return false
  const g = gear[id]
  if (!p.unlocked.includes(id)) {
    if (p.credits < g.price) return false
    p.credits -= g.price
    p.unlocked.push(id)
  }
  p.loadout[g.slot] = id
  return true
}
export function sell(p: Profile, index: number | 'all') {
  if (index !== 'all' && (!Number.isInteger(index) || index < 0 || index >= p.warehouse.length)) return 0
  const value = valueOf(index === 'all' ? p.warehouse.splice(0) : p.warehouse.splice(index, 1))
  p.credits += value
  return value
}
export function contractProgress(kills: number, bag: Cargo[]) {
  return [bag.length, kills].map((v, i) => Math.min(contracts[i].count, v))
}
export function settle(p: Profile, r: Result): RecordLine {
  const existing = p.history.find((line) => line.id === r.id)
  if (existing) return existing
  const { cargo, ...base } = r
  if (r.battle) {
    const b = r.battle
    const bonus =
      r.outcome === 'abandoned'
        ? 0
        : (r.outcome === 'victory' ? 1200 : r.outcome === 'draw' ? 800 : 500) + Math.min(b.points, 1500)
    p.matches++
    if (r.outcome === 'victory') p.wins++
    if (r.outcome !== 'abandoned') p.points += b.points
    p.credits += bonus
    p.earned += bonus
    const line: RecordLine = { ...base, value: 0, count: 0, bonus }
    p.history.unshift(line)
    p.history.length = Math.min(30, p.history.length)
    return line
  }
  const ok = r.outcome === 'extracted' && cargo.length > 0
  const progress = contractProgress(r.kills - (r.rivals || 0), cargo)
  const bonus = ok ? contracts.reduce((n, c, i) => n + (progress[i] >= c.count ? c.bonus : 0), 0) : 0
  const line: RecordLine = { ...base, value: ok ? valueOf(cargo) : 0, count: ok ? cargo.length : 0, bonus }
  if (ok) {
    p.warehouse.push(...cargo.map((c) => ({ ...c })))
    p.credits += bonus
    p.successes++
    p.earned += line.value + bonus
  }
  p.sorties++
  p.history.unshift(line)
  p.history.length = Math.min(30, p.history.length)
  return line
}
