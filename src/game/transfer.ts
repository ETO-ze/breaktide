import { slots, type Loadout, type GearId } from './catalog'
import { parseProfile, saveProfile, storageKey, type Profile, type RecordLine } from './profile'

// Offline transfers never contain device preferences. Fixed field order makes
// it possible to reject a partial or invalid record before writing anything.
const unpackKit = (ids: GearId[]) => Object.fromEntries(slots.map((s, i) => [s, ids[i]])) as Loadout
const packKit = (l: Loadout) => slots.map((s) => l[s])
function payload(p: Profile) {
  return JSON.stringify([
    p.credits,
    p.role,
    p.mode,
    p.scenario,
    p.team,
    p.strength,
    p.scale,
    p.matches,
    p.wins,
    p.points,
    p.sorties,
    p.successes,
    p.earned,
    packKit(p.loadout),
    p.unlocked,
    p.presets.map((x) => x && packKit(x)),
    p.warehouse.map((c) => [c.item, c.value]),
    p.history.map((x) => [
      x.id,
      x.at,
      x.role,
      x.mode,
      x.outcome,
      x.duration,
      x.kills,
      x.rivals ?? 0,
      x.value,
      x.count,
      x.bonus,
      x.battle
        ? [
            x.battle.scenario,
            x.battle.team,
            x.battle.score,
            x.battle.scale,
            x.battle.strength,
            x.battle.deaths,
            x.battle.captures,
            x.battle.assists,
            x.battle.revives ?? 0,
            x.battle.points,
            x.battle.rank,
          ]
        : null,
      ...(x.squad ? [[x.squad.standing, x.squad.rescues]] : []),
    ]),
    // Preserve the original byte layout when the optional squad is off.
    ...(p.escort ? [true] : []),
  ])
}
function record(a: unknown[]): RecordLine {
  if (!Array.isArray(a) || ![12, 13].includes(a.length) || typeof a[0] !== 'string' || a[0].length > 100)
    throw Error('Bad record')
  const [id, at, role, mode, outcome, duration, kills, rivals, value, count, bonus, b] = a
  const battle = Array.isArray(b)
    ? {
        scenario: b[0],
        team: b[1],
        score: b[2],
        scale: b[3],
        strength: b[4],
        deaths: b[5],
        captures: b[6],
        assists: b[7],
        revives: b[8],
        points: b[9],
        rank: b[10],
      }
    : undefined
  const squad = Array.isArray(a[12]) ? { standing: a[12][0], rescues: a[12][1] } : undefined
  return {
    id,
    at,
    role,
    mode,
    outcome,
    duration,
    kills,
    rivals,
    value,
    count,
    bonus,
    battle,
    squad,
  } as RecordLine
}
// This is a transcription checksum, not a trust boundary.
function checksum(s: string) {
  let x = 2166136261
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619)
  return (x >>> 0).toString(16).padStart(8, '0')
}
export function encodeTransfer(p: Profile) {
  const bytes = new TextEncoder().encode(payload(p))
  let s = ''
  for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.subarray(i, i + 4096))
  const encoded = btoa(s)
  return 'BT2.' + encoded + '.' + checksum(encoded)
}
export function decodeTransfer(text: string): Profile | null {
  if (text.length > 1048576) return null
  try {
    const fields = text.replace(/\s/g, '').split('.')
    if (fields.length !== 3 || fields[0] !== 'BT2' || fields[2] !== checksum(fields[1])) return null
    const data = new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(atob(fields[1]), (ch) => ch.charCodeAt(0))
    )
    const a = JSON.parse(data)
    if (!Array.isArray(a) || ![18, 19].includes(a.length)) return null
    const [
      credits,
      role,
      mode,
      scenario,
      team,
      strength,
      scale,
      matches,
      wins,
      points,
      sorties,
      successes,
      earned,
      kit,
      unlocked,
      kits,
      goods,
      records,
      escort,
    ] = a
    if (
      !Array.isArray(records) ||
      records.length > 30 ||
      !Array.isArray(goods) ||
      !Array.isArray(kits) ||
      kits.length !== 3
    )
      return null
    const candidate = parseProfile(
      JSON.stringify({
        version: 1,
        escort,
        credits,
        role,
        mode,
        scenario,
        team,
        strength,
        scale,
        matches,
        wins,
        points,
        sorties,
        successes,
        earned,
        loadout: unpackKit(kit),
        unlocked,
        presets: kits.map((x) => x && unpackKit(x)),
        warehouse: goods.map((x) => ({ item: x[0], value: x[1] })),
        history: records.map(record),
      })
    )
    return payload(candidate) === data ? candidate : null
  } catch {
    return null
  }
}
const previousKey = storageKey + '.previous'
export function previousTransfer() {
  try {
    return decodeTransfer(localStorage.getItem(previousKey) || '')
  } catch {
    return null
  }
}
export function replaceProgress(current: Profile, candidate: Profile) {
  const next = { ...candidate, prefs: current.prefs }
  try {
    const backup = encodeTransfer(current)
    if (!decodeTransfer(backup)) return false
    localStorage.setItem(previousKey, backup)
    if (!saveProfile(next)) return false
    Object.assign(current, next)
    return true
  } catch {
    return false
  }
}
