// Build-only entry point. No GLTF code is pulled into the game itself.
import * as T from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Operator } from '../src/render/operator'
import { operators, roles, starter, type Role } from '../src/game/catalog'

function clip(actor: Operator, moving: boolean) {
  const targets: T.Group[] = []
  actor.root.traverse((o) => {
    if (o instanceof T.Group && o !== actor.root) targets.push(o)
  })
  const tracks: T.KeyframeTrack[] = []
  const start = moving ? (Math.PI * 4) / 5.81 : 0
  const duration = moving ? (Math.PI * 2) / 5.81 : (Math.PI * 6) / 2.24
  const n = moving ? 32 : 128
  actor.update(0, false)
  if (moving) for (let i = 1; i <= 64; i++) actor.update((start * i) / 64, true)
  const times: number[] = [],
    positions: number[][] = targets.map(() => []),
    rotations: number[][] = targets.map(() => [])
  for (let i = 0; i <= n; i++) {
    const u = i / n
    times.push(duration * u)
    actor.update(start + duration * u, moving)
    // Blend the last fraction of a breath and head turn back to the first.
    // Foot placement and the forward stride retain their native cycle.
    const t = u < 0.8 ? 0 : Math.min(1, (u - 0.8) * 5)
    const mix = t * t * (3 - 2 * t)
    targets.forEach((node, k) => {
      const q = node.quaternion.clone(),
        p = node.position.clone()
      if (mix > 0 && (!moving || node.name === 'spine' || node.name === 'head')) {
        p.lerp(new T.Vector3().fromArray(positions[k]), mix)
        q.slerp(new T.Quaternion().fromArray(rotations[k]), mix)
      }
      if (i === n) {
        p.fromArray(positions[k])
        q.fromArray(rotations[k])
      }
      positions[k].push(p.x, p.y, p.z)
      rotations[k].push(q.x, q.y, q.z, q.w)
    })
  }
  targets.forEach((o, k) => {
    if (positions[k].some((x, i) => Math.abs(x - positions[k][i % 3]) > 1e-5))
      tracks.push(new T.VectorKeyframeTrack(o.uuid + '.position', times, positions[k]))
    if (rotations[k].some((x, i) => Math.abs(x - rotations[k][i % 4]) > 1e-6))
      tracks.push(new T.QuaternionKeyframeTrack(o.uuid + '.quaternion', times, rotations[k]))
  })
  return new T.AnimationClip(moving ? 'Walk' : 'Idle', duration, tracks)
}
async function exportActor(role: Role) {
  const actor = new Operator(role, starter)
  const root = actor.root
  const clips = [clip(actor, false), clip(actor, true)]
  actor.update(0, false)
  const converted = new Map<T.Material, T.Material>()
  const ready: Promise<unknown>[] = []
  let triangles = 0
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const m = o.material
    if (m.transparent) {
      o.visible = false
      return
    }
    triangles += o.geometry.index.count / 3
    if (m instanceof T.MeshMatcapMaterial) {
      // Matcap itself is view dependent. Give the standalone glTF an
      // equivalent forward-facing reflection on its visor UVs.
      const uv = o.geometry.getAttribute('uv'),
        normal = o.geometry.getAttribute('normal')
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + normal.getX(i) * 0.45, 0.5 + normal.getY(i) * 0.46)
      const lens = new T.MeshStandardMaterial({
        map: m.matcap,
        metalness: 0.25,
        roughness: 0.18,
        vertexColors: true,
      })
      lens.name = 'Visor'
      converted.set(m, lens)
    } else if (m instanceof T.MeshPhongMaterial && !converted.has(m)) {
      const surface = new T.MeshStandardMaterial({
        map: m.map,
        normalMap: m.normalMap,
        roughness: m.normalMap ? 0.89 : 0.58,
        metalness: m.map ? 0 : 0.13,
        vertexColors: m.vertexColors,
      })
      if (m.normalMap) {
        surface.normalScale.copy(m.normalScale)
        ready.push(
          new Promise((resolve, reject) => {
            const check = () =>
              m.normalMap?.image?.width
                ? resolve(true)
                : performance.now() - begin > 7000
                  ? reject(Error('Missing local cloth map'))
                  : requestAnimationFrame(check)
            const begin = performance.now()
            check()
          })
        )
      }
      surface.name = m.normalMap ? 'Canvas' : m.map ? 'Callsign' : 'Hard surfaces'
      converted.set(m, surface)
    }
    o.material = converted.get(m) || m
    // Strip unused UVs and weld identical vertices before baking tangent
    // space, so importers do not need to infer the fabric orientation.
    if (!o.material.map && !o.material.normalMap) o.geometry.deleteAttribute('uv')
    if (o.material.name === 'Callsign') {
      const src = o.material.map
      const tex = document.createElement('canvas')
      tex.width = 256
      tex.height = 128
      tex.getContext('2d')!.drawImage(src.image, 0, 0, 256, 128)
      src.image = tex
    }
    o.geometry = mergeVertices(o.geometry, 1e-4)
    if (o.material.normalMap) o.geometry.computeTangents()
    if (!o.material.name) o.material.name = 'Indicator'
  })
  await Promise.all(ready)
  root.userData = {
    name: operators[role].name,
    project: 'Breaktide',
    cloth: 'Book Pattern / Rob Tuytel / Poly Haven / CC0',
  }
  const bytes = (await new GLTFExporter().parseAsync(root, {
    binary: true,
    animations: clips,
    trs: true,
  })) as ArrayBuffer
  if (new DataView(bytes).getUint32(0, true) !== 0x46546c67) throw Error('No glTF header')
  const reread = await new GLTFLoader().parseAsync(bytes, '')
  const mixer = new T.AnimationMixer(reread.scene)
  const heights: number[] = []
  for (const a of reread.animations) {
    const action = mixer.clipAction(a)
    action.play()
    const foot = reread.scene.getObjectByName('foot1')!
    const feet: number[] = []
    for (let i = 0; i < 32; i++) {
      mixer.setTime((i * a.duration) / 32)
      const box = new T.Box3().setFromObject(reread.scene, true)
      const height = box.getSize(new T.Vector3()).y
      if (!(height > 1.56 && height < 2.2)) throw Error(role + ' dimensions')
      heights.push(height)
      feet.push(foot.getWorldPosition(new T.Vector3()).y)
    }
    if (a.name === 'Walk' && Math.max(...feet) - Math.min(...feet) < 0.075) throw Error('Walk lost motion')
    action.stop()
  }
  actor.dispose()
  converted.forEach((m) => m.dispose())
  const data = new Uint8Array(bytes)
  let decoded = ''
  for (let i = 0; i < data.length; i += 0x8000) decoded += String.fromCharCode(...data.subarray(i, i + 0x8000))
  return {
    base64: btoa(decoded),
    meta: {
      role,
      name: operators[role].name,
      bytes: bytes.byteLength,
      triangles,
      clips: reread.animations.map((c) => c.name),
      samples: heights.length,
      minHeight: Math.min(...heights),
      maxHeight: Math.max(...heights),
    },
  }
}
Object.assign(window, { exportActor, roles })
