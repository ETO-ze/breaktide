import assert from 'node:assert/strict'
import { roles, type Role, type Scenario } from '../src/game/catalog'
import { belts, tools } from '../src/game/field'
import { distance } from '../src/game/harbor'
import { fresh } from '../src/game/profile'
import { Raid, idle, type Input } from '../src/game/simulation'
import {
  accepts,
  allowed,
  assign,
  defaults,
  findAction,
  ids,
  Profiles,
  storageKey,
} from '../src/platform/bindings'

let count = 0
function check(label: string, work: () => void) {
  work()
  console.log('OK', ++count, label)
}

check('default PC controls are unique, valid and resolve back to their actions', () => {
  const table = defaults()
  assert.equal(new Set(Object.values(table)).size, ids.length)
  for (const action of ids) {
    assert(accepts(action, table[action]))
    assert.equal(findAction(table, table[action]), action)
  }
  assert.deepEqual([table.forward, table.left, table.backward, table.right], ['KeyW', 'KeyA', 'KeyS', 'KeyD'])
  assert.deepEqual([table.leanL, table.leanR, table.duck, table.prone], ['KeyQ', 'KeyE', 'ControlLeft', 'KeyZ'])
  assert.deepEqual([table.melee, table.other, table.tool1, table.tool2], ['Digit3', 'Digit4', 'KeyV', 'KeyG'])
})

check('all occupied-key swaps are reversible and reject invalid wheel assignments in both directions', () => {
  const table = defaults()
  for (const a of ids)
    for (const b of ids) {
      const result = assign(table, a, table[b])
      if (!accepts(a, table[b]) || !accepts(b, table[a])) assert.equal(result, null)
      else {
        assert(result)
        assert.equal(result[a], table[b])
        assert.equal(result[b], table[a])
        assert.deepEqual(assign(result, a, table[a]), table)
      }
    }
  assert.equal(assign(table, 'forward', 'WheelDown'), null)
  assert.equal(assign(table, 'prev', 'Mouse0'), null)
  assert.deepEqual(table, defaults())
})

check('free side buttons, numpad and punctuation rebind without accepting reserved or corrupt codes', () => {
  const table = defaults()
  for (const code of ['Mouse3', 'Mouse4', 'NumpadEnter', 'Numpad7', 'BracketRight', 'ShiftRight']) {
    const result = assign(table, 'jump', code)
    assert(result)
    assert.equal(findAction(result, code), 'jump')
    assert.equal(findAction(result, table.jump), undefined)
  }
  for (const code of [
    '',
    'Escape',
    'F12',
    'Mouse5',
    'WheelLeft',
    'Key',
    'Keyab',
    'keyA',
    'KeyA ',
    'constructor',
    '__proto__',
  ]) {
    assert.equal(allowed(code), false)
    assert.equal(assign(table, 'jump', code), null)
  }
})

check('saved operator profiles are isolated, reset to current common keys, then restore all defaults', () => {
  const p = new Profiles()
  const base = assign(p.common, 'pick', 'Mouse3')!
  assert(p.set('all', base))
  base.pick = 'KeyF'
  assert.equal(p.common.pick, 'Mouse3')
  assert(p.set('pilot', assign(p.get('pilot'), 'jump', 'Mouse4')!))
  assert(p.set('drift', assign(p.get('drift'), 'prone', 'KeyC')!))
  assert(p.set('all', assign(p.common, 'pick', 'KeyF')!))
  const loaded = new Profiles()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let raw = ''
  try {
    const setItem = (key: string, data: string) => {
      assert.equal(key, storageKey)
      raw = data
    }
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { setItem } })
    assert(p.save())
    loaded.load(raw)
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw Error('private storage')
      },
    })
    assert.equal(p.save(), false)
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
  loaded.role = 'pilot'
  assert.equal(loaded.current.jump, 'Mouse4')
  assert.equal(loaded.current.pick, 'Mouse3')
  loaded.reset('pilot')
  assert.equal(loaded.current, loaded.common)
  assert.equal(loaded.current.pick, 'KeyF')
  loaded.role = 'drift'
  assert.equal(loaded.current.prone, 'KeyC')
  loaded.reset('all')
  assert.deepEqual(loaded.current, defaults())
  assert.deepEqual(loaded.personal, {})
})

check(
  'corrupt common profiles fall back to defaults, bad personal profiles leave healthy siblings intact',
  () => {
    const common = assign(defaults(), 'jump', 'Mouse4')!
    const pilot = assign(common, 'pick', 'Mouse3')!
    const invalid = [
      null,
      {},
      { ...common, jump: 'KeyW' },
      { ...common, jump: 42 },
      { ...common, jump: 'Escape' },
      { ...common, next: 'KeyW', forward: 'WheelDown' },
    ]
    for (const raw of [
      null,
      '{',
      'null',
      ...invalid.map((table) => JSON.stringify({ common: table, personal: { pilot } })),
    ]) {
      const p = new Profiles()
      p.load(raw)
      assert.deepEqual(p.get('pilot'), defaults())
    }
    for (const broken of invalid) {
      const p = new Profiles()
      p.load(JSON.stringify({ common, personal: { pilot, kite: broken, unknown: common } }))
      assert.deepEqual(p.personal, { pilot })
      assert.deepEqual(p.get('kite'), common)
    }
  }
)

function raid(scenario: Scenario = 'extract', role: Role = 'vanguard', escort = false) {
  return new Raid({ ...fresh(), scenario, role, escort }, 7)
}
function tick(r: Raid, frames: number, input: Partial<Input> = {}) {
  const control = { ...idle(), ...input }
  for (let i = 0; i < frames; i++) r.step(1 / 60, control)
}
function group(r: Raid) {
  const friends = r.bots.filter((b) => b.team === r.team)
  const enemies = r.bots.filter((b) => b.team !== r.team)
  return { ally: friends[0], other: friends[1], enemy: enemies[0], far: enemies[1] }
}
function full(r: Raid) {
  assert.deepEqual(
    r.cells,
    r.devices.map((d) => d.energy)
  )
  assert.equal(r.field.reserve, 8)
  assert.equal(r.field.pocketWait, 0)
  assert.equal(r.reload, 0)
}

check('wheel cycles four devices in extraction, skips the role tool in both team modes', () => {
  for (const mode of ['extract', 'conquest', 'rush'] as const) {
    const r = raid(mode),
      f = r.field
    f.rotate(1)
    assert(r.secondary)
    f.rotate(1)
    assert(f.melee)
    f.rotate(1)
    if (mode === 'extract') {
      assert(f.pocket)
      f.rotate(1)
    }
    assert(!r.secondary && !f.melee && !f.pocket)
    f.rotate(-1)
    assert(mode === 'extract' ? f.pocket : f.melee)
    assert.equal(f.jobCd, 0)
  }
})

check('slot 3 interrupts charging and hits only a nearby visible rival once per swing', () => {
  const r = raid('conquest'),
    { ally, enemy, far } = group(r)
  r.energy = 5
  r.charge()
  assert(r.reload > 0)
  r.field.select(2)
  assert.equal(r.reload, 0)
  tick(r, 15)
  Object.assign(ally, { x: r.player.x, z: r.player.z - 1 })
  Object.assign(enemy, { x: r.player.x, z: r.player.z - 1.7, shield: 0 })
  Object.assign(far, { x: r.player.x, z: r.player.z - 3, shield: 0 })
  r.pulse()
  r.pulse()
  assert(r.field.swing > 0 && r.fireWait > 0)
  assert.deepEqual([ally.hp, enemy.hp, far.hp, r.energy], [100, 34, 100, 5])
  r.fireWait = r.field.swing = 0
  Object.assign(r.player, { x: -7, z: 46.2 })
  Object.assign(far, { x: -7, z: 44.5 })
  r.pulse()
  assert.equal(far.hp, 100)
})

check(
  'slot 4 has a separate charge, blocks output while charging and automatically replenishes at zero',
  () => {
    const r = raid(),
      f = r.field
    f.select(3)
    tick(r, 12)
    r.pulse()
    assert.equal(f.reserve, 7)
    r.charge()
    tick(r, 30)
    r.pulse()
    assert(f.pocketWait > 0)
    assert.equal(f.reserve, 7)
    tick(r, 56)
    full(r)
    f.reserve = 1
    r.pulse()
    assert.equal(f.reserve, 0)
    assert(f.pocketWait > 0)
    tick(r, 86)
    full(r)
  }
)

check('single input ignores held fire, energy cells vary consumption, power and interval', () => {
  const r = raid(),
    f = r.field
  f.single = true
  tick(r, 24, { fire: true })
  full(r)
  const before = r.energy,
    normal = f.power,
    interval = f.interval
  r.pulse()
  assert.equal(r.energy, before - 1)
  f.cell = 1
  assert(f.power > normal && f.interval > interval)
  tick(r, 24)
  r.pulse()
  assert.equal(r.energy, before - 3)
  f.cell = 2
  assert(f.power < normal)
  for (let i = 0; i < 2; i++) {
    tick(r, 24)
    r.pulse()
  }
  assert.equal(r.energy, before - 4)
  f.single = false
  tick(r, 59, { fire: true })
  assert(r.energy < before - 4)
})

check('both tool slots of all eight operators apply their effects and enforce independent cooldowns', () => {
  const seen = new Set<string>()
  for (const role of roles)
    for (const slot of [0, 1] as const) {
      const r = raid('conquest', role),
        f = r.field,
        { ally, enemy, far } = group(r)
      const tool = belts[role][slot],
        delay = tools[tool][2]
      seen.add(tool)
      r.cells.fill(1)
      r.charge()
      f.reserve = 1
      r.shield = 0
      r.hp = ally.hp = enemy.hp = 50
      Object.assign(ally, { x: r.player.x + 1, z: r.player.z })
      Object.assign(enemy, { x: r.player.x - 1, z: r.player.z })
      f.useTool(slot)
      f.tick(0.05)
      switch (tool) {
        case 'reserve':
          full(r)
          break
        case 'burst':
          assert(enemy.jam > 0 && far.jam === 0 && ally.jam === 0)
          break
        case 'barrier':
          assert.equal(r.shield, Math.min(30, r.stats.shield))
          break
        case 'wave':
          assert(r.scan)
          break
        case 'beacon':
          assert.deepEqual([r.hp, ally.hp, enemy.hp], [57, 57, 50])
          break
        case 'boost':
          assert(f.boost > 0)
          break
      }
      const remaining = f.beltCd[slot]
      assert(remaining > 0 && remaining < delay)
      f.useTool(slot)
      assert.equal(f.beltCd[slot], remaining)
      assert.equal(f.beltCd[1 - slot], 0)
      f.tick(delay)
      assert.equal(f.beltCd[slot], 0)
      assert(!r.scan && !f.boost)
    }
  assert.deepEqual([...seen].sort(), Object.keys(tools).sort())
})

check('a beacon stays at its original location and stops healing after expiry', () => {
  const r = raid('conquest', 'pilot'),
    { ally } = group(r)
  Object.assign(ally, { x: r.player.x + 1, z: r.player.z, hp: 40 })
  r.hp = 40
  r.field.useTool(0)
  r.field.tick(0.1)
  r.player.x += 15
  r.time += 1.1
  r.field.tick(1.1)
  assert.deepEqual([r.hp, ally.hp], [47, 54])
  r.time += 8
  r.field.tick(8)
  assert.equal(r.field.clinic, undefined)
  assert.equal(ally.hp, 54)
})

check('slot 4 uses the four class-specific abilities in battle and never switches devices', () => {
  for (const role of roles) {
    const r = raid('conquest', role),
      f = r.field,
      { ally, other, enemy } = group(r)
    Object.assign(ally, { x: r.player.x + 1, z: r.player.z, hp: 40, shield: 0 })
    Object.assign(enemy, { x: r.player.x - 1, z: r.player.z, hp: 40, shield: 0 })
    Object.assign(other, { x: r.player.x + 19, z: r.player.z, hp: 40, shield: 0 })
    r.hp = 40
    r.shield = 0
    f.select(3)
    f.select(3)
    assert(!f.pocket && !r.secondary && !f.melee)
    assert(f.jobCd > 0)
    switch (f.job) {
      case '侦察':
        assert(r.scan)
        break
      case '支援':
        assert.deepEqual([r.hp, ally.hp], [70, 70])
        break
      case '工程':
        assert.deepEqual([r.shield, ally.shield], [30, 20])
        break
      case '突击': {
        const start = { ...r.player }
        tick(r, 30, { forward: 1 })
        assert(distance(start, r.player) > 4.7 * r.stats.speed * 0.5 * 1.2)
        break
      }
    }
    if (f.job === '工程' || f.job === '支援')
      assert.deepEqual([enemy.hp, enemy.shield, other.hp, other.shield], [40, 0, 40, 0])
  }
})

check('repair enforces the engineer requirement, range and cooldown, and refuses redundant use', () => {
  const denied = raid('conquest', 'pilot')
  denied.shield = 0
  denied.field.repair()
  assert.equal(denied.shield, 0)
  const r = raid('conquest', 'bolt'),
    f = r.field,
    { ally, other } = group(r)
  f.repair()
  assert.equal(f.repairCd, 0)
  r.shield = 0
  Object.assign(ally, { x: r.player.x + 2, z: r.player.z, shield: 0 })
  Object.assign(other, { x: r.player.x + 7, z: r.player.z, shield: 0 })
  f.repair()
  f.repair()
  assert.deepEqual([r.shield, ally.shield, other.shield], [18, 18, 0])
  f.tick(12.1)
  f.repair()
  assert.equal(ally.shield, 20)
})

check('extraction packs do not spend at full capacity or refill twice', () => {
  const r = raid(),
    f = r.field
  for (const index of [0, 1, 2]) f.use(index)
  assert.deepEqual([r.meds, f.shields, f.batteries], [r.stats.meds, 1, 1])
  r.hp = 10
  r.shield = 0
  r.cells.fill(1)
  f.reserve = 0
  for (const index of [0, 1, 2]) f.use(index)
  assert.deepEqual(
    [r.hp, r.shield, r.meds, f.shields, f.batteries],
    [10 + r.stats.healing, r.stats.shield, r.stats.meds - 1, 0, 0]
  )
  full(r)
  r.shield = r.energy = 1
  f.use(1)
  f.use(2)
  assert.deepEqual([r.shield, r.energy], [1, 1])
})

check('team support debits points only on success and limits protection and healing to nearby allies', () => {
  const r = raid('rush'),
    f = r.field,
    { ally, other, enemy } = group(r)
  f.use(1)
  assert.equal(f.spent, 0)
  f.use(0)
  assert(r.scan)
  assert.equal(f.budget, 0)
  r.me.points = 350
  f.use(1)
  assert.equal(f.budget, 350)
  f.tick(18.1)
  assert(!r.scan)
  Object.assign(ally, { x: r.player.x + 1, z: r.player.z, hp: 40 })
  Object.assign(enemy, { x: r.player.x - 1, z: r.player.z, hp: 40 })
  Object.assign(other, { x: r.player.x + 21, z: r.player.z, hp: 40 })
  r.cells.fill(0)
  r.hp = 45
  f.use(1)
  assert.deepEqual(
    [f.budget, r.meds, r.hp, ally.hp, enemy.hp, other.hp],
    [200, r.stats.meds + 1, 90, 85, 40, 40]
  )
  full(r)
  f.tick(18.1)
  f.use(2)
  assert.deepEqual(
    [f.budget, f.spent, r.protection, ally.guard, enemy.guard, other.guard],
    [0, 450, 6, 5, 0, 0]
  )
})

check('overcharge cancels a pending pocket recharge and permits a new pulse at full reserve', () => {
  const r = raid('extract', 'ember')
  r.field.select(3)
  tick(r, 12)
  r.field.reserve = 1
  r.pulse()
  assert(r.field.pocketWait > 0)
  r.skill()
  full(r)
  tick(r, 21)
  r.pulse()
  assert(r.fireWait > 0)
  assert.equal(r.field.reserve, 8)
})

check('carry, drop and rescue work in extraction squads and on the frontline', () => {
  for (const mode of ['extract', 'conquest'] as const) {
    const r = raid(mode, 'pilot', true),
      f = r.field,
      { ally, enemy } = group(r)
    assert(!f.carry())
    const start = { ...r.player }
    Object.assign(ally, { x: start.x, z: start.z - 1 })
    r.director.damage(ally, 500, enemy)
    assert(f.carry())
    tick(r, 30, { forward: 1 })
    assert.equal(f.carrying, ally)
    assert(distance(ally, r.player) < 0.12)
    const travel = distance(start, r.player)
    assert(travel > 1 && travel < 1.8)
    assert(!r.rescue.incoming(ally.id))
    assert(f.carry())
    assert.equal(f.carrying, undefined)
    assert(f.carry())
    r.pick()
    tick(r, 58)
    assert.equal(f.carrying, undefined)
    assert.deepEqual([ally.hp, ally.respawn, r.me.revives, r.me.points], [55, 0, 1, 100])
    assert(!f.carry())
  }
})

check('the squad moves toward a map order, follows a moving player and stops obeying expired orders', () => {
  const r = raid('conquest'),
    f = r.field,
    { ally, enemy } = group(r)
  f.command('move')
  assert.equal(f.order, undefined)
  f.mark({ x: 10, z: r.player.z })
  f.command('move')
  assert(f.marker)
  const start = distance(ally, f.marker)
  assert.equal(f.commandFor(enemy), undefined)
  assert.equal(f.commandFor(r.bots.find((b) => b.team === r.team && b.slot >= 4)!), undefined)
  tick(r, 40)
  assert(distance(ally, f.marker) < start - 1)
  f.command('follow')
  r.player.x += 1
  assert.equal(f.commandFor(ally), r.player)
  r.time += 21
  f.tick(1 / 60)
  assert.equal(f.commandFor(ally), undefined)
  f.command('help')
  assert(f.commandFor(ally))
  f.clearMark()
  assert.equal(f.commandFor(ally), undefined)
})

check('search and exit commands guide extraction squads, zone orders respect the active front', () => {
  const solo = raid()
  solo.field.command('follow')
  assert.equal(solo.field.order, undefined)
  const r = raid('extract', 'pilot', true)
  r.field.command('search')
  assert.equal(r.escortOrder, 'search')
  assert.equal(r.field.marker?.name, '货箱')
  r.player.z = 32
  r.pick()
  assert.equal(r.cargo.length, 1)
  r.field.command('exit')
  assert.equal(r.escortOrder, 'exit')
  assert.equal(r.field.marker?.name, r.evacuation.name)
  const battle = raid('conquest')
  battle.field.command('B')
  assert.equal(battle.battle!.order, 1)
  assert.equal(battle.field.marker?.name, battle.battle!.zones[1].name)
  const rush = raid('rush')
  rush.field.command('C')
  assert.equal(rush.field.marker?.name, undefined)
  rush.field.command('A')
  assert.equal(rush.field.marker?.name, rush.battle!.current.name)
})

check('the nearer object wins when a cache and a supply station share an interaction area', () => {
  const r = raid(),
    f = r.field
  const site = f.stations[3]
  r.player.x = site.x
  r.player.z = site.z
  const box = r.nearby
  assert(box)
  assert.equal(f.preferredSite, site)
  r.player.x += (box.x - site.x) * 0.6
  r.player.z += (box.z - site.z) * 0.6
  assert.equal(f.nearSite, site)
  assert.equal(f.preferredSite, undefined)
  r.pick()
  assert(box.opened && !site.used)
  assert.equal(f.preferredSite, site)
})

check('all station routes reach their destinations and sites reward only one interaction', () => {
  for (const mode of ['extract', 'conquest', 'rush'] as const) {
    const r = raid(mode),
      f = r.field
    assert.equal(f.stations.length, 4)
    assert(!f.activateSite())
    for (const site of f.stations) {
      const before = r.me.points,
        meds = r.meds
      f.mark(site)
      const dest = f.marker!
      assert.equal(dest.name, site.name)
      assert(dest.distance > 0 && distance(dest.route[dest.route.length - 1], site) < 0.01)
      assert.deepEqual(dest.route[0], r.player)
      r.player.x = site.x
      r.player.z = site.z
      r.cooldown = 10
      f.sonar = 0
      r.cells.fill(0)
      f.reserve = 0
      assert.equal(f.preferredSite, site)
      assert(f.activateSite())
      assert(site.used)
      assert.equal(f.marker, undefined)
      assert(!f.activateSite())
      assert.equal(r.me.points, before + (r.battle ? 50 : 0))
      if (site.type === 'supply') {
        full(r)
        assert.equal(r.meds, meds + 1)
      } else {
        assert(r.scan)
        assert.equal(r.cooldown, 0)
        assert.equal(r.meds, meds)
      }
    }
  }
})

check('defeat locks actions, redeploy clears temporary tools without refunding spent support', () => {
  const r = raid('conquest'),
    f = r.field,
    { enemy } = group(r)
  f.select(2)
  f.lamp = true
  f.useTool(1)
  f.use(0)
  assert(f.beltCd[1] > 0)
  r.protection = 0
  r.injure(400, enemy)
  assert(r.dead)
  f.useTool(0)
  f.select(1)
  assert(f.melee && !r.secondary && !f.beltCd[0])
  r.respawn = 0.01
  tick(r, 1)
  assert(!r.dead && !f.lamp && !f.melee && !r.scan)
  assert.deepEqual(f.beltCd, [0, 0])
  assert.equal(f.spent, 100)
  assert(f.supportCd > 0)
})
console.log(count + ' PC controls and field checks passed')
