import * as THREE from 'three'
import { feedLots } from './chemicalFeeds.ts'
import { pdPourPose } from './wetCatalystStation.ts'
import type { Physical } from './direct.ts'
type Part = { id: string; object: THREE.Object3D; label: string; movable?: boolean; floor?: number }
export const feedMouth = 0.063
export function createChemicalFeedStation() {
  const group = new THREE.Group()
  group.name = 'individually-prepared-chemical-lots'
  const parts: Part[] = [], geos: THREE.BufferGeometry[] = [], textures: THREE.Texture[] = [], labelMats: THREE.Material[] = []
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xe3f3ee, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })
  const liquid = new THREE.MeshStandardMaterial({ color: 0xb5c1aa, transparent: true, opacity: 0.5 })
  const solid = new THREE.MeshStandardMaterial({ color: 0xf1e3a0 })
  const trayMat = new THREE.MeshStandardMaterial({ color: 0x7c9e91, metalness: 0.2, roughness: 0.6 })
  const mesh = (name: string, geometry: THREE.BufferGeometry, mat: THREE.Material, owner: THREE.Object3D, at: number[]) => {
    geos.push(geometry)
    const object = new THREE.Mesh(geometry, mat)
    object.name = name
    object.position.fromArray(at)
    owner.add(object)
    return object
  }
  const sources = new Map<string, { object: THREE.Group; content: THREE.Object3D; stepIds: readonly string[] }>()
  feedLots.forEach((lot, i) => {
    const id = 'chem:feed:' + lot.id, object = new THREE.Group()
    object.name = 'prepared-lot-' + lot.id
    object.position.set(-0.44 + i * 0.095, 0.048, 0.285)
    group.add(object)
    mesh('prepared-vial-open-wall', new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.0115, 0), new THREE.Vector2(0.012, 0.002), new THREE.Vector2(0.012, 0.048), new THREE.Vector2(0.010, 0.055), new THREE.Vector2(0.010, feedMouth)], 40), glass, object, [0, 0, 0])
    const content = mesh(lot.kind === 'solid' ? 'prepared-solid-lot' : 'prepared-liquid-lot', new THREE.CylinderGeometry(0.009, 0.009, 0.018, 32), lot.kind === 'solid' ? solid : liquid, object, [0, 0.011, 0])
    const cv = document.createElement('canvas')
    cv.width = 512
    cv.height = 128
    const ctx = cv.getContext('2d')!
    ctx.fillStyle = '#f4f1de'
    ctx.fillRect(0, 0, 512, 128)
    ctx.fillStyle = '#254e43'
    ctx.font = 'bold 40px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(lot.name, 256, 52, 500)
    ctx.font = '28px sans-serif'
    ctx.fillText('本组分装 · 用量未披露', 256, 100, 500)
    const texture = new THREE.CanvasTexture(cv)
    texture.colorSpace = THREE.SRGBColorSpace
    textures.push(texture)
    const mat = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
    labelMats.push(mat)
    const label = mesh('label-' + lot.id, new THREE.PlaneGeometry(0.046, 0.014), mat, object, [0, 0.035, 0.0125])
    label.userData.guidanceOnly = true
    parts.push({ id, object, label: lot.name + '（本组预分装）', movable: true })
    const rest = new THREE.Group()
    rest.position.copy(object.position)
    rest.position.y += feedMouth
    group.add(rest)
    parts.push({ id: 'chem:feed:rest:' + lot.id, object: rest, label: lot.name + ' 空容器归位', floor: -feedMouth })
    mesh('prepared-lot-tray', new THREE.BoxGeometry(0.054, 0.001, 0.038), trayMat, group, [object.position.x, 0.0475, 0.285])
    sources.set(id, { object, content, stepIds: lot.steps })
  })
  const seat = new THREE.Group()
  group.add(seat)
  parts.push({ id: 'chem:feed:pour-seat', object: seat, label: '本组反应瓶上方手持加样位', floor: 0 })
  const stream = mesh('chemical-feed-stream', new THREE.CylinderGeometry(0.0007, 0.0007, 1, 12), liquid, group, [0, 0, 0])
  stream.visible = false
  const grains = Array.from({ length: 9 }, () => {
    const grain = mesh('chemical-feed-grain', new THREE.SphereGeometry(0.0012, 6, 6), solid, group, [0, 0, 0])
    grain.visible = false
    return grain
  })
  let current: Physical | null = null, pivot = new THREE.Vector3()
  function update(p: Physical, flask: THREE.Object3D, step: string, visible: boolean, sinkMouth = 0.0595) {
    current = p
    group.visible = visible
    if (!visible) return
    flask.updateWorldMatrix(true, false)
    group.updateWorldMatrix(true, false)
    const mouth = group.worldToLocal(flask.localToWorld(new THREE.Vector3(0, sinkMouth, 0)))
    pivot = mouth.clone().add(new THREE.Vector3(0, 0.11, 0))
    seat.position.copy(pdPourPose(0, pivot, feedMouth).position)
    for (const [id, entry] of sources) {
      entry.content.visible = !p.processed['feed:' + id]
      entry.object.userData.feedApplicable = entry.stepIds.includes(step)
    }
    const active = p.pending?.motion === 'reagent-pour', source = active ? sources.get(p.pending!.source) : undefined, t = THREE.MathUtils.clamp(1 - (p.busyUntil - Date.now()) / 2500, 0, 1)
    const pouring = !!source && t > 0.22 && t < 0.78, isSolid = feedLots.find(lot => 'chem:feed:' + lot.id === p.pending?.source)?.kind === 'solid'
    stream.visible = pouring && !isSolid
    if (stream.visible) {
      const delta = mouth.clone().sub(pivot)
      stream.position.copy(pivot).add(mouth).multiplyScalar(0.5)
      stream.scale.y = delta.length()
      stream.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize())
    }
    grains.forEach((grain, i) => {
      grain.visible = pouring && isSolid
      if (grain.visible) {
        const u = (t * 3 + i / 9) % 1
        grain.position.copy(pivot).lerp(mouth, u)
        grain.position.x += (i % 3 - 1) * 0.0015
      }
    })
  }
  function animate() {
    if (!group.visible || !current || current.pending?.motion !== 'reagent-pour') return
    const source = sources.get(current.pending.source)
    if (!source) return
    const t = THREE.MathUtils.clamp(1 - (current.busyUntil - Date.now()) / 2500, 0, 1), pose = pdPourPose(t, pivot, feedMouth)
    source.object.position.copy(source.object.parent!.worldToLocal(group.localToWorld(pose.position)))
    source.object.quaternion.copy(pose.quaternion)
  }
  return {
    group, parts, update, animate,
    pourRecipe: () => ({ pivot: pivot.clone(), mouth: feedMouth, frame: group.matrixWorld.clone() }),
    dispose() {
      geos.forEach(g => g.dispose())
      textures.forEach(t => t.dispose())
      labelMats.forEach(m => m.dispose())
      ;[glass, liquid, solid, trayMat].forEach(m => m.dispose())
    }
  }
}
