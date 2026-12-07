import * as THREE from 'three'
import type { Physical } from './direct.ts'
type Part = { id: string; object: THREE.Object3D; label: string; movable?: boolean; floor?: number }
// 所有坐标均使用既有通风橱的局部坐标系（单位：米）。
export const pdPourPivot = new THREE.Vector3(0.24, 0.289, 0.08)
export const pdFlaskMouth = 0.0595
export function pdPourPose(phase: number, pivot = pdPourPivot, mouth = pdFlaskMouth) {
 const angle = 2.1 * Math.sin(Math.PI * THREE.MathUtils.clamp(phase, 0, 1))
 const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle)
 return { position: pivot.clone().sub(new THREE.Vector3(0, mouth, 0).applyQuaternion(quaternion)), quaternion }
}
/** 敞口重力漏斗、硅藻土滤层、接收瓶与独立的湿金属废物瓶。
 * 几何仅示意流路，不代表体积或回收率的测量结果。 */
export function createWetCatalystStation() {
 const group = new THREE.Group()
 group.name = 'wet-catalyst-filtration'
 group.position.y = 0.002 // 使组件与通风橱内衬上方的既有台面对齐
 const parts: Part[] = []
 const geos: THREE.BufferGeometry[] = []
 const labels: Array<{ texture: THREE.Texture; material: THREE.Material }> = []
 const glass = new THREE.MeshPhysicalMaterial({ color: 0xd7efea, transparent: true, opacity: 0.33, depthWrite: false, side: THREE.DoubleSide })
 const metal = new THREE.MeshStandardMaterial({ color: 0x83a69c, metalness: 0.5, roughness: 0.4 })
 const white = new THREE.MeshStandardMaterial({ color: 0xe8e6d4 })
 const wet = new THREE.MeshStandardMaterial({ color: 0x404d45 })
 const product = new THREE.MeshStandardMaterial({ color: 0xcdb75e, transparent: true, opacity: 0.65 })
 const water = new THREE.MeshStandardMaterial({ color: 0x82b8bf, transparent: true, opacity: 0.5 })
 const dark = new THREE.MeshStandardMaterial({ color: 0x31564b })
 const mesh = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material, at: number[], owner: THREE.Object3D = group) => {
  geos.push(geo)
  const m = new THREE.Mesh(geo, mat)
  m.name = name
  m.position.fromArray(at)
  owner.add(m)
  return m
 }
 const cylinder = (name: string, r: number, h: number, at: number[], mat: THREE.Material, owner = group, open = false) => mesh(name, new THREE.CylinderGeometry(r, r, h, 40, 1, open), mat, at, owner)
 const register = (id: string, object: THREE.Object3D, label: string, movable = false, floor?: number) => {
  if (!object.parent) group.add(object)
  parts.push({ id: 'chem:pd:' + id, object, label, movable, floor })
  return object
 }
 function label(text: string, at: number[], owner: THREE.Object3D = group, width = 0.063) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#f4f2df'
  ctx.fillRect(0, 0, 256, 64)
  ctx.fillStyle = '#254e43'
  ctx.font = 'bold 27px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(text, 128, 42, 246)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
  labels.push({ texture, material })
  const l = mesh('label-' + text, new THREE.PlaneGeometry(width, 0.016), material, at, owner)
  l.userData.guidanceOnly = true
 }
 const receiver = new THREE.Group()
 receiver.name = 'pd-product-receiver'
 receiver.position.set(0.24, 0.048, 0.08)
 group.add(receiver)
 const profile = [new THREE.Vector2(0, 0), new THREE.Vector2(0.023, 0), new THREE.Vector2(0.025, 0.003), new THREE.Vector2(0.025, 0.050), new THREE.Vector2(0.010, 0.073), new THREE.Vector2(0.010, 0.095)]
 mesh('pd-receiver-open-glass', new THREE.LatheGeometry(profile, 48), glass, [0, 0, 0], receiver)
 const filtrate = cylinder('pd-product-liquid', 0.022, 0.022, [0, 0.014, 0], product, receiver)
 label('产物滤液', [0, 0.039, 0.026], receiver, 0.055)
 register('receiver', receiver, '本组产物滤液接收瓶', true)
 const funnel = new THREE.Group()
 funnel.name = 'pd-wet-filter-assembly'
 funnel.position.set(0.24, 0.17, 0.08)
 group.add(funnel)
 mesh('pd-open-funnel', new THREE.LatheGeometry([new THREE.Vector2(0.003, -0.060), new THREE.Vector2(0.003, -0.028), new THREE.Vector2(0.027, 0.020)], 48), glass, [0, 0, 0], funnel)
 const bed = cylinder('pd-wet-celite-bed', 0.014, 0.004, [0, -0.014, 0], white, funnel)
 const cake = cylinder('pd-wet-catalyst-cake', 0.013, 0.003, [0, -0.0105, 0], wet, funnel)
 register('bed', bed, '预润湿硅藻土滤层与接收瓶')
 register('funnel', funnel, '湿滤层组件', true)
 // 侧置支架与支撑环避免托板穿过玻璃漏斗。
 mesh('pd-filter-stand-base', new THREE.BoxGeometry(0.09, 0.005, 0.09), metal, [0.16, 0.050, 0.08])
 cylinder('pd-filter-support-rod', 0.0025, 0.23, [0.135, 0.1675, 0.08], metal)
 mesh('pd-filter-clamp-arm', new THREE.BoxGeometry(0.087, 0.005, 0.009), metal, [0.185, 0.151, 0.08])
 const ring = mesh('pd-filter-support-ring', new THREE.TorusGeometry(0.00975, 0.002, 12, 40), metal, [0.24, 0.151, 0.08])
 ring.rotation.x = Math.PI / 2
 const pour = register('pour-seat', new THREE.Group(), '手持倒液位置（不作为台面承托）', false, 0)
 pour.position.copy(pdPourPose(0).position)
 // 废物瓶在使用前即已含水；其敞口瓶口宽于细颈。
 const jar = new THREE.Group()
 jar.name = 'dedicated-wet-palladium-waste'
 jar.position.set(0.41, 0.048, 0.08)
 group.add(jar)
 mesh('pd-waste-open-wall', new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.031, 0), new THREE.Vector2(0.033, 0.003), new THREE.Vector2(0.033, 0.103), new THREE.Vector2(0.026, 0.115)], 48), glass, [0, 0, 0], jar)
 cylinder('pd-waste-water', 0.030, 0.064, [0, 0.035, 0], water, jar)
 const wasteSolid = cylinder('pd-collected-wet-solid', 0.026, 0.007, [0, 0.008, 0], wet, jar)
 label('含钯／含水', [0, 0.078, 0.0335], jar)
 const cap = cylinder('pd-waste-lid', 0.029, 0.011, [0.46, 0.0535, 0.18], dark)
 register('waste-lid', cap, '含钯废物瓶盖', true)
 const wasteSeat = register('waste-seat', new THREE.Group(), '含水专用废物瓶上方的过滤组件位', false, 0)
 wasteSeat.position.set(0.41, 0.205, 0.08)
 const close = register('waste-close', new THREE.Group(), '专用含水废物瓶口', false, 0)
 close.position.set(0.41, 0.1685, 0.08)
 const filterRest = register('filter-rest', new THREE.Group(), '冲洗后过滤组件支架', false, 0)
 filterRest.position.set(0.47, 0.185, -0.11)
 const restRing = mesh('pd-clean-filter-ring', new THREE.TorusGeometry(0.00975, 0.002, 12, 40), metal, [0.47, 0.166, -0.11])
 restRing.rotation.x = Math.PI / 2
 cylinder('pd-clean-filter-support', 0.0025, 0.12, [0.42, 0.108, -0.11], metal)
 mesh('pd-clean-filter-arm', new THREE.BoxGeometry(0.038, 0.004, 0.008), metal, [0.439, 0.166, -0.11])
 const productRest = register('product-rest', new THREE.Group(), '同组产物滤液后续纯化交接位', false, 0)
 productRest.position.set(0.24, 0.048, 0.235)
 mesh('pd-product-rest-pad', new THREE.BoxGeometry(0.064, 0.001, 0.066), metal, [0.24, 0.0475, 0.235])
 label('待纯化', [0.24, 0.055, 0.271])
 function washBottle(id: string, title: string, x: number, z: number) {
  const bottle = new THREE.Group()
  bottle.position.set(x, 0.048, z)
  group.add(bottle)
  cylinder('pd-' + id + '-body', 0.020, 0.063, [0, 0.033, 0], glass, bottle, true)
  cylinder('pd-' + id + '-bottom', 0.019, 0.002, [0, 0.001, 0], glass, bottle)
  const fluid = cylinder('pd-' + id + '-liquid', 0.017, 0.030, [0, 0.019, 0], id === 'water' ? water : product, bottle)
  cylinder('pd-' + id + '-lid', 0.021, 0.008, [0, 0.068, 0], dark, bottle)
  const curve = new THREE.CatmullRomCurve3([[0, 0.071, 0], [0, 0.096, 0], [0.023, 0.102, 0]].map(a => new THREE.Vector3(...a)))
  mesh('pd-' + id + '-nozzle', new THREE.TubeGeometry(curve, 16, 0.002, 8, false), white, [0, 0, 0], bottle)
  label(title, [0, 0.040, 0.021], bottle, 0.043)
  register(id, bottle, title + '洗瓶（按住沿指定流路冲洗）', true)
  return { bottle, fluid }
 }
 const rinse = washBottle('rinse', '本组洗液', 0.15, 0.235)
 const aqueous = washBottle('water', '去离子水', 0.41, 0.235)
 for (const [id, at] of [['rinse-seat', [0.18, 0.14, 0.08]], ['water-seat', [0.35, 0.17, 0.08]], ['rinse-rest', [0.15, 0.048, 0.235]], ['water-rest', [0.41, 0.048, 0.235]]] as const) {
  const seat = register(id, new THREE.Group(), id.endsWith('rest') ? '洗瓶台面归位' : '手持洗瓶出液位置', false, 0)
  seat.position.set(at[0], at[1], at[2])
 }
 register('flush', mesh('pd-flush-control', new THREE.BoxGeometry(0.025, 0.015, 0.025), dark, [0.475, 0.06, 0.08]), '湿滤饼冲洗操作点')
 const incoming = cylinder('pd-incoming-stream', 0.0008, 1, [0, 0, 0], product)
 incoming.visible = false
 const outgoing = cylinder('pd-filtrate-stream', 0.0007, 1, [0, 0, 0], product)
 outgoing.visible = false
 function stream(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, show: boolean) {
  mesh.visible = show
  if (!show) return
  const delta = to.clone().sub(from)
  mesh.position.copy(from).add(to).multiplyScalar(0.5)
  mesh.scale.y = delta.length()
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize())
 }
 let current: Physical | null = null
 function update(p: Physical, visible: boolean) {
  current = p
  group.visible = visible
  if (!visible) return
  const has = (tag: string) => !!p.processed['pd:' + tag]
  const pending = p.pending?.source
  const phase = THREE.MathUtils.clamp(1 - (p.busyUntil - Date.now()) / 2500, 0, 1)
  const pouring = p.pending?.motion === 'wet-catalyst-pour'
  const washing = pending === 'chem:pd:rinse'
  const watering = pending === 'chem:pd:water' || pending === 'chem:pd:flush'
  let collected = 0
  if (has('filtered')) collected = 1
  else if (pouring) collected = phase
  filtrate.visible = collected > 0
  filtrate.scale.y = Math.max(0.001, collected)
  filtrate.position.y = 0.003 + 0.011 * collected
  cake.visible = has('filtered') && !has('disposed')
  bed.visible = !has('disposed')
  wasteSolid.visible = has('disposed')
  cap.visible = true
  rinse.fluid.visible = !has('rinsed')
  aqueous.fluid.visible = true
  // 洗瓶保持直立；其喷嘴流路仅为定性示意。
  const local = (object: THREE.Object3D, point: THREE.Vector3) => group.worldToLocal(object.localToWorld(point))
  const from = local(watering ? aqueous.bottle : rinse.bottle, new THREE.Vector3(0.023, 0.102, 0))
  const mouth = local(funnel, new THREE.Vector3(0, 0.020, 0))
  stream(incoming, pouring ? pdPourPivot.clone() : from, mouth, pouring && phase > 0.22 && phase < 0.78 || washing || watering)
  const lower = local(funnel, new THREE.Vector3(0, -0.060, 0))
  stream(outgoing, lower, p.locations['chem:pd:funnel'] === 'chem:pd:waste-seat' ? jar.position.clone().add(new THREE.Vector3(0, 0.07, 0)) : local(receiver, new THREE.Vector3(0, 0.04, 0)), pouring && phase > 0.25 && phase < 0.8 || washing || watering)
 }
 function animate(flask: THREE.Object3D) {
  const p = current
  if (!group.visible || !p || p.pending?.motion !== 'wet-catalyst-pour') return
  const phase = THREE.MathUtils.clamp(1 - (p.busyUntil - Date.now()) / 2500, 0, 1)
  const pose = pdPourPose(phase)
  const world = group.localToWorld(pose.position)
  flask.position.copy(flask.parent!.worldToLocal(world))
  flask.quaternion.copy(pose.quaternion)
 }
 return {
  group,
  parts,
  update,
  animate,
  diagnostics: () => ({
   visible: group.visible,
   pouring: current?.pending?.motion === 'wet-catalyst-pour',
   funnel: funnel.getWorldPosition(new THREE.Vector3()).toArray(),
   receiver: receiver.getWorldPosition(new THREE.Vector3()).toArray(),
   incoming: incoming.visible,
   outgoing: outgoing.visible,
   cakeWet: !current?.processed['pd:disposed'],
   wasteWater: true,
  }),
  dispose() {
   geos.forEach(g => g.dispose())
   labels.forEach(l => { l.texture.dispose(); l.material.dispose() })
   ;[glass, metal, white, wet, product, water, dark].forEach(m => m.dispose())
  },
 }
}
