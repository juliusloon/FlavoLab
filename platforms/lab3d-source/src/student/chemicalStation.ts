import { createHydrogenationStation } from './hydrogenationStation.ts'
import { createWetCatalystStation } from './wetCatalystStation.ts'
import { createChemicalFeedStation } from './chemicalFeedStation.ts'
import { pdPourPivot, pdFlaskMouth, pdPourPose } from './wetCatalystStation.ts'
import { createWorkupEquipment } from './workupEquipment.ts'
import * as THREE from 'three'
import { acidCases, selectedAcidCases, synthesisPlan } from './chemistry.ts'
import type { RouteSession } from './types.ts'
import type { Physical } from './direct.ts'
import { currentStep } from './session.ts'

/**
 * 教学工作区，样品位置随阶段变化。
 * 视觉参考：Labconco Protector XStream 通风橱、DWK DURAN 50 mL
 * 圆底烧瓶、Heidolph MR Hei-Standard 搅拌器与 Thermo Scientific
 * Precision SWB 15 振荡水浴，U01366 操作手册。
 * https://assets.thermofisher.com/TFS-Assets/LPD/manuals/Precision-Shaking-Water-Baths-UserManual-U01366.pdf
 */
type Part = { id: string; object: THREE.Object3D; label: string; movable?: boolean; floor?: number }

export function createChemicalStation() {
 const g = new THREE.Group(); g.name = 'chemical-teaching-station'
 const shell = new THREE.MeshStandardMaterial({ color: 0xcbd8d3, roughness: 0.56, metalness: 0.13 })
 const trim = new THREE.MeshStandardMaterial({ color: 0x758b84, roughness: 0.42, metalness: 0.35 })
 const steel = new THREE.MeshStandardMaterial({ color: 0xb3c2bd, roughness: 0.36, metalness: 0.58 })
 const dark = new THREE.MeshStandardMaterial({ color: 0x294f49, roughness: 0.53, metalness: 0.12 })
 const glass = new THREE.MeshPhysicalMaterial({ color: 0xe2f5f1, transparent: true, opacity: 0.25, roughness: 0.08, metalness: 0, depthWrite: false, side: THREE.DoubleSide })
 const glassFlask = new THREE.MeshPhysicalMaterial({ color: 0xe5f7f6, transparent: true, opacity: 0.32, roughness: 0.09, metalness: 0, depthWrite: false, side: THREE.DoubleSide })
 const white = new THREE.MeshStandardMaterial({ color: 0xecf2eb, roughness: 0.6 })
 const geometries: THREE.BufferGeometry[] = []
 const labels: Array<{ texture: THREE.CanvasTexture; material: THREE.MeshBasicMaterial }> = []
 const synthesis = new THREE.Group()
 const hydrolysis = new THREE.Group()
 const solution = new THREE.MeshStandardMaterial({ color: 0xc7a745, roughness: 0.2, transparent: true, opacity: 0.67 })
 const water = new THREE.MeshStandardMaterial({ color: 0x85bcbf, roughness: 0.17, transparent: true, opacity: 0.59 })
 g.add(synthesis, hydrolysis)
 const workup = createWorkupEquipment(); synthesis.add(workup.group)
 const hydrogenation = createHydrogenationStation(); synthesis.add(hydrogenation.group)
 const pdFilter = createWetCatalystStation(); synthesis.add(pdFilter.group)
 const feedStation = createChemicalFeedStation(); synthesis.add(feedStation.group)
 let parent: THREE.Object3D = g
 const parts: Part[] = [{ id: 'chem:hood', object: g, label: '化学工作区' }, ...hydrogenation.parts, ...pdFilter.parts, ...feedStation.parts]
 const part = (id: string, object: THREE.Object3D, label: string, movable = false, floor?: number) => { parts.push({ id, object, label, movable, floor }); return object }
 part('chem:workup', workup.group, '过滤与旋转蒸发装置')
 part('chem:rotavap', workup.drive, '旋转蒸发仪玻璃组件')
 part('chem:rotavap-bath', workup.bath, '旋转蒸发仪浴槽')
 part('chem:filtration', workup.filter, '过滤漏斗与接收瓶')
 function printedLabel(width: number, height: number, x: number, y: number, z: number) {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 112
  const ink = canvas.getContext('2d')!
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.MeshBasicMaterial({ map: texture }); labels.push({ texture, material })
  const geometry = new THREE.PlaneGeometry(width, height); geometries.push(geometry)
  const label = new THREE.Mesh(geometry, material); label.position.set(x, y, z); parent.add(label)
  let previous = ''
  return (text: string) => {
   if (text === previous) return
   previous = text; ink.fillStyle = '#e8efe6'; ink.fillRect(0, 0, 256, 112)
   ink.fillStyle = '#244741'; ink.font = 'bold 57px sans-serif'; ink.textAlign = 'center'; ink.textBaseline = 'middle'
   ink.fillText(text, 128, 58, 228); texture.needsUpdate = true
  }
 }
 function block(name: string, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material = shell) {
  const geo = new THREE.BoxGeometry(w, h, d); geometries.push(geo)
  const m = new THREE.Mesh(geo, mat); m.name = name; m.position.set(x, y, z); parent.add(m); return m
 }
 function cylinder(name: string, r1: number, r2: number, h: number, x: number, y: number, z: number, mat: THREE.Material = steel) {
  const geo = new THREE.CylinderGeometry(r1, r2, h, 40, 1, /^(fraction-tube-|lower-receiver$|upper-receiver$|tube-wall$|product-vial-body$)/.test(name)); geometries.push(geo)
  const m = new THREE.Mesh(geo, mat); m.name = name; m.position.set(x, y, z); parent.add(m); return m
 }
 function supportRing(x: number, y: number, z: number, radius = 0.019) {
  const geometry = new THREE.TorusGeometry(radius, 0.003, 12, 36); geometries.push(geometry)
  const ring = new THREE.Mesh(geometry, trim)
  ring.position.set(x, y, z); ring.rotation.x = Math.PI / 2; parent.add(ring)
  return ring
 }
 // 通风橱：比例与活动视窗结构参照所引真实通风橱。
 block('hood-worktop', 1.12, 0.045, 0.66, 0, 0.025, 0, steel)
 block('hood-back', 1.12, 1.04, 0.035, 0, 0.56, -0.31, shell)
 for (const x of [-0.54, 0.54]) block('hood-side', 0.045, 1.04, 0.66, x, 0.56, 0, shell)
 block('hood-canopy', 1.12, 0.11, 0.66, 0, 1.085, 0, shell)
 block('hood-top-trim', 1.12, 0.035, 0.035, 0, 1.155, 0.315, trim)
 block('hood-lower-sill', 1.12, 0.028, 0.03, 0, 0.07, 0.315, trim)
 for (const x of [-0.52, 0.52]) block('hood-front-frame', 0.035, 1.05, 0.035, x, 0.60, 0.315, trim)
 for (const y of [0.27, 0.40, 0.53, 0.66, 0.79]) block('vent-baffle', 0.92, 0.011, 0.012, 0, y, -0.286, trim)
 block('cabinet-light', 0.72, 0.012, 0.06, 0, 1.024, -0.05, white)
 // 升起的视窗按静态展示；不声称模拟安全或气流。
 block('sash-glass', 0.99, 0.39, 0.008, 0, 0.935, 0.292, glass)
 block('sash-handle', 1.02, 0.018, 0.025, 0, 0.73, 0.303, trim)
 block('sash-top', 1.02, 0.016, 0.020, 0, 1.13, 0.303, trim)
 for (const x of [-0.50, 0.50]) block('sash-edge', 0.016, 0.40, 0.02, x, 0.93, 0.303, trim)
 block('hood-base', 1.12, 0.46, 0.62, 0, -0.23, -0.012, shell)
 for (const x of [-0.275, 0.275]) {
  block('base-door', 0.53, 0.418, 0.03, x, -0.232, 0.311, white)
  block('door-handle', 0.016, 0.11, 0.034, x + (x < 0 ? 0.17 : -0.17), -0.19, 0.337, trim)
 }
 block('toe-kick', 1.08, 0.064, 0.55, 0, -0.47, -0.025, dark)
 parent = synthesis
 const heater = new THREE.Group(); heater.name = 'high-temperature-mantle-demonstration'; synthesis.add(heater); parent = heater
 block('mantle-controller', 0.14, 0.038, 0.15, -0.22, 0.072, -0.04, white)
 const mantle = cylinder('mantle-insulation-open-bowl', 0.039, 0.033, 0.033, -0.22, 0.107, -0.04, white)
 mantle.geometry.dispose(); mantle.geometry = new THREE.CylinderGeometry(0.039, 0.033, 0.033, 48, 1, true); geometries.push(mantle.geometry)
 const heatingRing = supportRing(-0.22, 0.124, -0.04, 0.037)
 const innerBowl = cylinder('mantle-bottom', 0.029, 0.029, 0.005, -0.22, 0.092, -0.04, trim)
 const heatControl = cylinder('mantle-start-control', 0.009, 0.009, 0.012, -0.22, 0.073, 0.043, dark); heatControl.rotation.x = Math.PI / 2
 part('chem:heater', heater, '高温加热装置示意')
 part('chem:heat-start', heatControl, '高温装置启停')
 const temperatureControl = cylinder('mantle-temperature-control', 0.009, 0.009, 0.012, -0.265, 0.073, 0.043, dark); temperatureControl.rotation.x = Math.PI / 2; part('chem:temperature', temperatureControl, '高温设定温度旋钮')
 const coolingTimer = block('cooling-timer', 0.04, 0.018, 0.03, -0.13, 0.06, 0.12, dark); part('chem:cool', coolingTimer, '冷却等待计时器（教学压缩）')
 const heatStatus = printedLabel(0.105, 0.024, -0.22, 0.074, 0.039)
 part('chem:heat-seat', innerBowl, '高温反应瓶承托位', false, 0.0285)
 parent = synthesis
 // 圆底烧瓶置于支撑圈上，可放在台面或搅拌器上。
 block('stirrer-body', 0.18, 0.075, 0.22, -0.22, 0.095, -0.04, shell)
 block('stirrer-base', 0.18, 0.01, 0.22, -0.22, 0.057, -0.04, trim)
 const plate = cylinder('stirrer-plate', 0.075, 0.075, 0.007, -0.22, 0.137, -0.04, steel)
 const stirSupportRing = supportRing(-0.22, 0.151, -0.04)
 part('chem:stir-seat', plate, '搅拌台承托位', false, 0.035)
 const knob = cylinder('stirrer-speed-knob', 0.011, 0.011, 0.014, -0.22, 0.085, 0.076, dark)
 knob.rotation.x = Math.PI / 2
 part('chem:stir-start', knob, '搅拌开关')
 const rest = supportRing(0.085, 0.052, 0.16)
 part('chem:flask-rest', rest, '反应瓶支撑圈', false, 0.022)
 const flask = new THREE.Group(); flask.name = 'round-bottom-flask'; flask.position.set(0.085, 0.082, 0.16); synthesis.add(flask)
 parent = flask
 // 一体连续敞口瓶颈与圆底：旧烧瓶由球体加封盖圆柱在内部封死。
 // 保留既有 DURAN 参考与尺寸。
 const flaskProfile = [new THREE.Vector2(0, -0.026), new THREE.Vector2(0.010, -0.024), new THREE.Vector2(0.020, -0.017), new THREE.Vector2(0.025, -0.007), new THREE.Vector2(0.026, 0), new THREE.Vector2(0.022, 0.014), new THREE.Vector2(0.013, 0.023), new THREE.Vector2(0.009, 0.029), new THREE.Vector2(0.009, 0.045), new THREE.Vector2(0.010, 0.045), new THREE.Vector2(0.010, 0.0595)]
 const flaskGeo = new THREE.LatheGeometry(flaskProfile, 64); geometries.push(flaskGeo)
 const flaskWall = new THREE.Mesh(flaskGeo, glassFlask); flaskWall.name = 'continuous-open-flask-wall'; flask.add(flaskWall)
 const fillGeo = new THREE.SphereGeometry(0.023, 40, 16, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.46); geometries.push(fillGeo)
 const flaskSolution = new THREE.Mesh(fillGeo, solution); flaskSolution.name = 'chemical-solution'; flask.add(flaskSolution)
 const flaskSurface = cylinder('liquid-surface', 0.022, 0.022, 0.001, 0, -0.004, 0, solution)
 const stirBar = block('ptfe-stir-bar', 0.019, 0.004, 0.005, 0, -0.018, 0, white)
 part('chem:flask', flask, '圆底反应瓶', true)
 parent = synthesis
 const deacBath = new THREE.Group(); deacBath.name = 'deacetylation-cooling-bath'; deacBath.position.set(-0.27, 0.048, 0.15); synthesis.add(deacBath); parent = deacBath
 const bathGeo = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.039, 0), new THREE.Vector2(0.043, 0.004), new THREE.Vector2(0.043, 0.070), new THREE.Vector2(0.040, 0.070), new THREE.Vector2(0.040, 0.008), new THREE.Vector2(0, 0.008)], 48); geometries.push(bathGeo); deacBath.add(new THREE.Mesh(bathGeo, steel))
 cylinder('deacetylation-bath-water', 0.0385, 0.0385, 0.025, 0, 0.034, 0, water)
 for (const x of [-0.024, 0.024]) for (const z of [-0.024, 0.024]) block('deacetylation-ice', 0.008, 0.008, 0.008, x, 0.048, z, white)
 const deacControl = block('deacetylation-cooling-control', 0.026, 0.012, 0.02, -0.062, 0.012, 0.020, dark); part('chem:deac:cool', deacControl, '0°C 冷却浴教学设定')
 const deacSeat = new THREE.Group(); deacSeat.position.set(0, 0.0965, 0); deacBath.add(deacSeat); part('chem:deac:cool-seat', deacSeat, '冷却浴内反应瓶装载口', false, -0.0595)
 const deacStatus = printedLabel(0.066, 0.016, 0, 0.055, 0.0432)
 parent = synthesis
 const deacPivot = new THREE.Vector3(0.83, 0.344, -0.01)
 const resinSeat = new THREE.Group(); resinSeat.position.copy(pdPourPose(0, deacPivot).position); synthesis.add(resinSeat); part('chem:deac:filter-seat', resinSeat, '树脂过滤装置上方手持倒液位', false, 0)
 const resinStream = cylinder('resin-filtration-incoming-stream', 0.0008, 0.0008, 0.1115, 0.83, 0.28825, -0.01, solution); resinStream.visible = false
 // Chemglass CG-1197：玻璃储液瓶与层析柱、砂芯与活塞装在支架上。
 parent = synthesis
 const column = new THREE.Group(); column.name = 'flash-chromatography-column'; column.position.set(0.35, 0.049, -0.13); synthesis.add(column)
 parent = column
 block('column-stand-base', 0.16, 0.012, 0.13, 0, 0.006, 0, steel)
 cylinder('column-stand-rod', 0.005, 0.005, 0.57, -0.055, 0.29, -0.025, steel)
 for (const y of [0.25, 0.48]) block('column-clamp', 0.055, 0.013, 0.017, -0.029, y, -0.018, trim)
 cylinder('column-reservoir', 0.027, 0.027, 0.074, 0, 0.46, 0, glassFlask)
 cylinder('column-glass-tube', 0.016, 0.016, 0.203, 0, 0.325, 0, glassFlask)
 cylinder('column-stationary-phase', 0.0145, 0.0145, 0.132, 0, 0.30, 0, white)
 cylinder('column-frit', 0.0145, 0.0145, 0.004, 0, 0.231, 0, steel)
 cylinder('column-stem', 0.0035, 0.0035, 0.065, 0, 0.194, 0, glassFlask)
 const valve = cylinder('column-stopcock', 0.006, 0.006, 0.038, 0, 0.202, 0, trim)
 valve.rotation.z = Math.PI / 2
 part('chem:column-valve', valve, '层析柱活塞')
 const feedSeat = cylinder('column-loading-position', 0.024, 0.024, 0.002, 0, 0.50, 0, glassFlask)
 part('chem:column-feed', feedSeat, '层析柱上样位', false, 0.013)
 const columnLabel = printedLabel(0.061, 0.022, 0.060, 0.264, 0.025)
 const receiverRail = block('fraction-rack', 0.127, 0.014, 0.062, 0, 0.014, 0.012, trim)
 part('chem:fraction-rack', receiverRail, '馏分收集架')
 const fractions = [-0.042, 0, 0.042].map((x, index) => {
  const tube = new THREE.Group(); column.add(tube); tube.position.set(x, 0.024, 0.012); parent = tube
  cylinder('fraction-tube-' + index, 0.008, 0.007, 0.065, 0, 0.0325, 0, glassFlask)
  const liquid = cylinder('fraction-liquid-' + index, 0.0067, 0.0065, 0.024, 0, 0.014, 0, solution)
  const label = printedLabel(0.015, 0.011, 0, 0.047, 0.0085); label(String(index + 1))
  return { tube, liquid, label }
 })
 parent = column
 const fractionSeat = new THREE.Group(); fractionSeat.position.set(0, 0.024, 0.012); column.add(fractionSeat); part('chem:fraction-seat', fractionSeat, '分离柱本组目标收集管位', false, 0)
 part('chem:fraction:product', fractions[1].tube, '本组 F02 教学标记目标馏分', true)
 parent = synthesis
 const fractionRest = new THREE.Group(); fractionRest.position.set(0.24, 0.113, -0.005); synthesis.add(fractionRest); part('chem:fraction-rest', fractionRest, '本组目标馏分收集位', false, -0.065)
 block('fraction-rest-pad', 0.050, 0.001, 0.045, 0.24, 0.0475, -0.005, trim)
 const columnPivot = new THREE.Vector3(0.35, 0.680, -0.13)
 for (const [id, mouth] of [['chem:column-pour-seat', pdFlaskMouth], ['chem:column-vial-pour-seat', 0.095]] as const) { const guide = new THREE.Group(); guide.position.copy(pdPourPose(0, columnPivot, mouth).position); synthesis.add(guide); part(id, guide, '分离柱上方手持上样位', false, 0) }
 const columnIncoming = cylinder('column-incoming-stream', 0.0008, 0.0008, 0.1335, 0.35, 0.61325, -0.13, solution); columnIncoming.visible = false
 parent = synthesis
 const dish = new THREE.Group(); dish.position.set(0.214, 0.054, 0.112); synthesis.add(dish); parent = dish
 block('protection-crystal-dish', 0.062, 0.008, 0.047, 0, 0.004, 0, glassFlask)
 part('chem:crystal-dish', dish, '干燥保护产物', true)
 const crystals = Array.from({ length: 7 }, (_, i) => {
  const geometry = new THREE.OctahedronGeometry(0.004 + i % 2 * 0.001); geometries.push(geometry)
  const mesh = new THREE.Mesh(geometry, white); mesh.position.set(-0.020 + i * 0.006, 0.009, -0.002 + (i % 3) * 0.007); dish.add(mesh)
  return mesh
 })
 parent = synthesis
 const product = new THREE.Group(); product.position.set(0.25, 0.049, 0.13); synthesis.add(product); parent = product
 cylinder('product-vial-body', 0.014, 0.014, 0.068, 0, 0.034, 0, glassFlask)
 cylinder('product_vial_cap', 0.0145, 0.0145, 0.014, 0, 0.075, 0, dark)
 const productLabel = printedLabel(0.025, 0.012, 0, 0.047, 0.0146)
 part('chem:product', product, '待鉴定样品瓶', true)
 parent = synthesis
 function nmrVial(id: string, x: number, radius: number, height: number, name: string) {
  const vial = new THREE.Group(); vial.name = name; vial.position.set(x, 0.048, -0.13); synthesis.add(vial); parent = vial
  const geometry = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(radius - 0.001, 0), new THREE.Vector2(radius, 0.002), new THREE.Vector2(radius, height - 0.012), new THREE.Vector2(radius - 0.002, height - 0.006), new THREE.Vector2(radius - 0.002, height)], 40); geometries.push(geometry); vial.add(new THREE.Mesh(geometry, glassFlask))
  cylinder(name + '_cap', radius + 0.001, radius + 0.001, 0.012, 0, height + 0.004, 0, dark)
  printedLabel(0.029, 0.013, 0, height * 0.55, radius + 0.0005)(id === 'reagent:cd3od' ? 'CD₃OD' : 'NMR 独立份')
  part(id, vial, name, true); return vial
 }
 nmrVial('reagent:cd3od', -0.045, 0.010, 0.060, '氘代甲醇教学储液')
 const nmrPrep = nmrVial('chem:nmr:prep', 0.085, 0.008, 0.055, '本组独立核磁制样瓶')
 parent = synthesis
 const nmrPrepRest = new THREE.Group(); nmrPrepRest.position.set(0.085, 0.103, -0.13); synthesis.add(nmrPrepRest); part('chem:nmr:prep-rest', nmrPrepRest, '独立核磁制样瓶归位', false, -0.055)
 block('nmr-preparation-pad', 0.045, 0.001, 0.042, 0.085, 0.0475, -0.13, trim)
 const nmrTubeSeat = new THREE.Group(); nmrTubeSeat.position.set(0.24, 0.228, -0.13); synthesis.add(nmrTubeSeat); part('nmr:prep-rest', nmrTubeSeat, '5 mm 空核磁管制样支座', false, -0.178)
 const holderGeo = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.009, 0), new THREE.Vector2(0.009, 0.020), new THREE.Vector2(0.0028, 0.020), new THREE.Vector2(0.0028, 0.002), new THREE.Vector2(0, 0.002)], 40); geometries.push(holderGeo); const holder = new THREE.Mesh(holderGeo, white); holder.name = 'nmr-preparation-tube-holder'; holder.position.set(0.24, 0.048, -0.13); synthesis.add(holder)
 // 梨形分液漏斗、塞子与 PTFE 活塞装在铁架台上。
 // 参考 DWK Quickfit 梨形分液漏斗。尺寸为场景比例。
 parent = synthesis
 const separation = new THREE.Group(); separation.position.set(-0.34, 0.05, 0.17); synthesis.add(separation)
 parent = separation
 block('separation-stand-base', 0.15, 0.012, 0.13, 0, 0.006, 0, steel)
 cylinder('separation-stand-rod', 0.004, 0.004, 0.49, -0.065, 0.25, -0.015)
 const funnel = new THREE.Group(); funnel.position.y = 0.27; separation.add(funnel); parent = funnel
 const profile = [new THREE.Vector2(0.003, -0.10), new THREE.Vector2(0.005, -0.055), new THREE.Vector2(0.023, -0.030), new THREE.Vector2(0.036, 0.018), new THREE.Vector2(0.031, 0.050), new THREE.Vector2(0.012, 0.078), new THREE.Vector2(0.010, 0.11)]
 const funnelGeo = new THREE.LatheGeometry(profile, 48); geometries.push(funnelGeo); funnel.add(new THREE.Mesh(funnelGeo, glassFlask))
 const lower = cylinder('lower-phase', 0.021, 0.004, 0.045, 0, -0.034, 0, water)
 const upper = cylinder('upper-phase', 0.029, 0.021, 0.045, 0, 0.006, 0, water)
 parent = separation
 supportRing(0, 0.292, 0, 0.039)
 parent = funnel
 const stopper = cylinder('funnel-stopper', 0.012, 0.009, 0.025, 0, 0.12, 0, white); part('chem:sep-stopper', stopper, '分液漏斗塞')
 const sepValve = cylinder('funnel-stopcock', 0.005, 0.005, 0.035, 0, -0.087, 0, dark); sepValve.rotation.z = Math.PI / 2
 part('chem:sep-valve', sepValve, '分液漏斗旋塞')
 part('chem:separation', funnel, '梨形分液漏斗')
 part('chem:sep-mix', funnel, '握持分液漏斗轻摇与放气')

 parent = separation
 const lowerReceiver = new THREE.Group(); lowerReceiver.position.set(0, 0.016, 0); separation.add(lowerReceiver); parent = lowerReceiver
 cylinder('lower-receiver', 0.021, 0.026, 0.08, 0, 0.04, 0, glassFlask)
 const lowerFill = cylinder('lower-receiver-liquid', 0.019, 0.024, 0.04, 0, 0.022, 0, water)
 const lowerLabel = printedLabel(0.052, 0.017, 0, 0.052, 0.027)
 parent = separation
 const upperReceiver = new THREE.Group(); upperReceiver.position.set(0.085, 0.016, 0.07); separation.add(upperReceiver); parent = upperReceiver
 cylinder('upper-receiver', 0.021, 0.026, 0.08, 0, 0.04, 0, glassFlask)
 const upperFill = cylinder('upper-receiver-liquid', 0.019, 0.024, 0.04, 0, 0.022, 0, water)
 const upperLabel = printedLabel(0.052, 0.017, 0, 0.052, 0.027)
 part('chem:sep-upper', upperReceiver, '上层液接收瓶')
 part('chem:sep-pour', upperReceiver, '从分液漏斗上口倒出上层')
 parent = separation
 const drain = cylinder('separation-stream', 0.001, 0.001, 0.074, 0, 0.133, 0, water)
 const upperStream = cylinder('upper-phase-stream', 0.001, 0.001, 1, 0, 0.18, 0, water)
 parent = column
 const columnStream = cylinder('column-eluent-stream', 0.001, 0.001, 1, 0, 0.12, 0, water)
 parent = hydrolysis
 // 敞口水浴配可拆卸试管架。水面低于管口。
 const bath = block('water-bath-base', 0.43, 0.105, 0.30, -0.19, 0.100, -0.027, shell)
 part('chem:bath', bath, '恒温水浴')
 block('bath-control-fascia', 0.41, 0.072, 0.012, -0.19, 0.104, 0.128, dark)
 block('bath-display', 0.111, 0.025, 0.004, -0.264, 0.112, 0.136, water)
 const dial = cylinder('bath-dial', 0.019, 0.019, 0.013, -0.052, 0.106, 0.143, trim)
 dial.rotation.x = Math.PI / 2
 part('chem:bath-start', dial, '水浴启动键')
 const bathDisplay = printedLabel(0.111, 0.025, -0.264, 0.112, 0.140)
 for (const x of [-0.4, 0.02]) block('bath-side', 0.019, 0.091, 0.30, x, 0.191, -0.027, steel)
 for (const z of [-0.168, 0.114]) block('bath-side', 0.41, 0.091, 0.017, -0.19, 0.191, z, steel)
 block('bath-water', 0.391, 0.012, 0.266, -0.19, 0.197, -0.027, water)
 for (const x of [-0.36, -0.02]) block('bath-rack-rail', 0.019, 0.018, 0.257, x, 0.245, -0.027, trim)
 for (const z of [-0.145, 0.09]) block('bath-rack-rail', 0.34, 0.018, 0.018, -0.19, 0.245, z, trim)
 const rack = block('sample-rack-base', 0.292, 0.031, 0.25, 0.293, 0.061, 0.075, trim)
 part('chem:rack', rack, '编号样品架')
 for (const x of [0.152, 0.436]) block('sample-rack-side', 0.013, 0.072, 0.25, x, 0.108, 0.075, steel)
 const bathTray = new THREE.Group(); bathTray.name = 'bath-reciprocating-tray'; hydrolysis.add(bathTray)
 const holePositions = new Map<string, { first: number; spacing: number }>()
 function rackHoles(prefix: string, first: number, spacing: number, y: number, z: number, floor: number) {
  parent = prefix === 'bath' ? bathTray : hydrolysis
  holePositions.set(prefix, { first, spacing })
  block('rack-crossbar', spacing * 4 + 0.043, 0.011, 0.012, first + spacing * 2, y, z - 0.025, steel)
  for (let index = 0; index < 15; index++) {
   const x = first + spacing * (index % 5), support = cylinder('rack-pin', 0.004, 0.004, 0.016, x, y, z - 0.07 + Math.floor(index / 5) * 0.07 - 0.018, steel)
   support.rotation.x = Math.PI / 2
   supportRing(x, y, z - 0.07 + Math.floor(index / 5) * 0.07, 0.0148)
  }
  for (const item of acidCases) {
   const geometry = new THREE.TorusGeometry(0.0148, 0.001, 10, 36); geometries.push(geometry)
   const holder = new THREE.Mesh(geometry, steel); holder.rotation.x = Math.PI / 2
   holder.position.set(first, y, z); parent.add(holder)
   part('chem:' + prefix + ':' + item.id, holder, item.name + ' 瓶位', false, floor - y)
  }
 }
 rackHoles('rack', 0.184, 0.055, 0.132, 0.075, 0.077)
 rackHoles('bath', -0.313, 0.062, 0.247, -0.028, 0.156)
 const acidTubes = acidCases.map((item, i) => {
  const tube = new THREE.Group(); tube.name = 'hydrolysis-tube-' + (i + 1); hydrolysis.add(tube)
  parent = tube
  cylinder('tube-wall', 0.013, 0.012, 0.13, 0, 0.065, 0, glassFlask)
  cylinder('acid_tube_cap', 0.015, 0.015, 0.019, 0, 0.133, 0, dark)
  const label = printedLabel(0.023, 0.014, 0, 0.104, 0.0134)
  part('chem:tube:' + item.id, tube, item.name + ' 样品', true)
  return { id: item.id, tube, label }
 })
 g.traverse(object => {
  if (object instanceof THREE.Mesh && !object.material.transparent && !(object.material instanceof THREE.MeshBasicMaterial)) {
   object.castShadow = true; object.receiveShadow = true
  }
 })
 const slots = parts.filter(part => /^chem:(rack|bath):[^:]+$/.test(part.id))
 let lastState: Physical | null = null
 function update(session: RouteSession, state: Physical) {
  lastState = state
  synthesis.visible = session.routeId === 'chem-synthesis'
  hydrolysis.visible = !synthesis.visible
  flask.visible = synthesis.visible
  const step = currentStep(session).id
  const heatingStep = step === 'chem-a-protect', scheme = session.planId === 'scheme-2002'
  hydrogenation.update(state, synthesis.visible && scheme && step === 'chem-a-9')
  pdFilter.update(state, synthesis.visible && scheme && step === 'chem-a-9')
  feedStation.update(state, step === 'chem-a-nmr-solid' ? nmrPrep : flask, step, synthesis.visible && scheme, step === 'chem-a-nmr-solid' ? 0.055 : 0.0595)
  deacBath.visible = synthesis.visible && scheme && step === 'chem-a-9' && !state.processed['deac:ready']
  deacStatus(state.processed['deac:cold'] ? '浴设定 0°C' : '冷却浴 · 待设定')
  resinStream.visible = state.pending?.motion === 'resin-filter-pour' && (state.busyUntil - Date.now()) < 1950 && (state.busyUntil - Date.now()) > 550
  columnIncoming.visible = state.pending?.motion === 'column-pour' && (state.busyUntil - Date.now()) < 1950 && (state.busyUntil - Date.now()) > 550
  heater.visible = synthesis.visible && scheme && heatingStep
  const target = state.fields['chem:temperature'] ?? 0
  const progress = state.pending?.source === 'chem:heat-start' || state.pending?.source === 'chem:cool' ? THREE.MathUtils.clamp(1 - (state.busyUntil - Date.now()) / 2500, 0, 1) : 1
  const sample = state.pending?.source === 'chem:heat-start' ? Math.round(25 + (180 - 25) * progress) : state.pending?.source === 'chem:cool' ? Math.round(180 - (180 - 25) * progress) : state.fields['chem:sample-temperature'] ?? 25
  heatStatus(heater.visible ? '设 ' + target + '° / 模型 ' + sample + '°' : '加热装置示意')
  heatingRing.visible = heater.visible
  stirSupportRing.visible = !heater.visible
  for (const object of synthesis.children) if (object.name.startsWith('stirrer-')) object.visible = !heater.visible
  const last = state.events.at(-1)
  const deacWorkup = scheme && step === 'chem-a-9' && state.processed['deac:neutral'] && !state.processed['deac:ready']
  const columnEvap = scheme && state.processed['column:' + step + ':evaporator-loaded'] && !state.processed['column:' + step + ':ready']
  const mode = columnEvap ? 'evap' : deacWorkup ? (state.processed['deac:evaporator-loaded'] ? 'evap' : 'filter') : undefined
  workup.update(state.pending?.source ?? last?.source ?? '', String(state.events.length) + ':' + (last?.source ?? '') + ':' + (state.pending?.source ?? ''), mode)
  const hasMixture = scheme && step === 'chem-a-protect' ? !!state.processed['feed:chem:feed:ph2ccl2'] : scheme && step === 'chem-a-9' ? (!state.processed['deac:poured'] || !!state.processed['deac:ready']) && !state.processed['pd:filtered'] : !!(state.processed['chem:a:2'] && !state.processed['sep:loaded'] || state.processed['chem:a:crude'] && !state.processed['chem:a:column'])
  flaskSolution.visible = hasMixture; flaskSurface.visible = hasMixture
  const workupColumn = step === 'chem-a-6' && state.processed['a-workup:silica'] || step === 'chem-a-9' && state.processed['a-workup:c18']
  column.visible = synthesis.visible && (step === 'chem-a-isolate' || scheme && (step === 'chem-a-6' || step === 'chem-a-9' && !!state.processed['pd:collected']) || !!workupColumn || state.pending?.source === 'chem:column-valve')
  columnLabel(scheme ? '分离柱示意' : step === 'chem-a-9' ? 'C18' : '硅胶柱')
  fractions.forEach(({ tube, liquid, label }, i) => {
    const collecting = state.pending?.source === 'chem:column-valve'
    const progress = collecting ? THREE.MathUtils.clamp(1 - (state.busyUntil - Date.now()) / 2500, 0, 1) : 0
    const active = Math.min(2, Math.floor(progress * 3))
    columnStream.visible = collecting && progress > 0 && progress < 1
    columnStream.position.set(0, 0.125, 0.006); columnStream.scale.y = 0.073
    columnStream.rotation.x = -Math.atan2(0.012, 0.0725)
    if (tube.parent === column) tube.position.x = collecting ? (i - active) * 0.042 : [-0.042, 0, 0.042][i]
    else if (collecting) tube.position.copy(column.localToWorld(new THREE.Vector3((i - active) * 0.042, 0.024, 0.012)))
    label(scheme ? 'F0' + (i + 1) : String(i + 1))
    receiverRail.position.x = collecting ? (1 - active) * 0.042 : 0
    const fraction = state.processed['chem:a:fractions:' + step] ? 1 : THREE.MathUtils.clamp(progress * 3 - i, 0, 1)
    liquid.visible = fraction > 0; liquid.scale.y = Math.max(0.001, fraction); liquid.position.y = 0.002 + 0.012 * fraction
  })
  const showCrystals = synthesis.visible && step === 'chem-a-isolate' && !!state.processed['chem:a:solid']
  dish.visible = showCrystals; crystals.forEach(crystal => { crystal.visible = showCrystals })
  separation.visible = synthesis.visible && !scheme && step === 'chem-a-6' && state.cursor < 9
  const loaded = !!state.processed['sep:loaded'], drained = !!state.processed['sep:lower'], poured = !!state.processed['sep:upper']
  const pending = state.pending?.source
  const phase = THREE.MathUtils.clamp(1 - (state.busyUntil - Date.now()) / 2500, 0, 1)
  const mixing = pending === 'chem:sep-mix'
  const motion = Math.sin(Math.PI * phase), pouring = pending === 'chem:sep-pour'
  const tilt = Math.max(0, (motion - 0.35) / 0.65)
  funnel.position.set(0, 0.27 + (mixing ? 0.24 * motion : 0), mixing ? 0.14 * motion : 0)
  funnel.rotation.z = mixing ? Math.PI * 0.85 * tilt : 0
  if (pouring) {
    const progress = phase < 0.2 ? 0 : phase < 0.45 ? (phase - 0.2) / 0.25 : phase < 0.70 ? 1 : phase < 0.9 ? 1 - (phase - 0.7) / 0.2 : 0
    const raised = phase < 0.2 ? phase / 0.2 : phase > 0.9 ? (1 - phase) / 0.1 : 1
    funnel.position.y = 0.27 + 0.12 * raised - 0.21 * progress
    funnel.position.z = 0.10 * raised - 0.03 * progress
    funnel.rotation.z = -2.3 * progress
  }
  const unstoppered = !!state.processed['sep:unstoppered']?.length
  if (unstoppered) { if (stopper.parent !== separation) separation.add(stopper); stopper.position.set(0.15, 0.014, 0.07) }
  else { if (stopper.parent !== funnel) funnel.add(stopper); stopper.position.set(0, 0.12, 0) }
  stopper.visible = true
  upperStream.visible = pouring && phase > 0.45 && phase < 0.70
  if (upperStream.visible) {
    funnel.updateMatrixWorld(true); separation.updateWorldMatrix(true, false)
    const from = separation.worldToLocal(funnel.localToWorld(new THREE.Vector3(0, 0.11, 0)))
    const to = new THREE.Vector3(upperReceiver.position.x, 0.099, upperReceiver.position.z), direction = to.clone().sub(from)
    upperStream.position.copy(from).add(to).multiplyScalar(0.5)
    upperStream.scale.y = direction.length(); upperStream.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
  }
  lower.visible = loaded && !drained; upper.visible = loaded && !poured
  const lowerFraction = pending === 'chem:sep-valve' ? Math.max(0.001, 1 - phase) : 1
  const upperFraction = pouring ? Math.max(0.001, 1 - THREE.MathUtils.clamp((phase - 0.45) / 0.25, 0, 1)) : 1
  lower.scale.y = lowerFraction; lower.position.y = -0.0565 + 0.0225 * lowerFraction
  upper.scale.y = upperFraction; upper.position.y = -0.0165 + 0.0225 * upperFraction
  lowerFill.visible = drained || pending === 'chem:sep-valve'; upperFill.visible = poured || pending === 'chem:sep-pour'
  const lowerCollected = drained ? 1 : Math.max(0.001, phase), upperCollected = poured ? 1 : 1 - upperFraction
  lowerFill.scale.y = lowerCollected; lowerFill.position.y = 0.002 + 0.020 * lowerCollected
  upperFill.scale.y = Math.max(0.001, upperCollected); upperFill.position.y = 0.002 + 0.020 * upperCollected
  drain.visible = pending === 'chem:sep-valve'
  const current = synthesisPlan(session.planId)
  const organicLower = current.position === '7-O'
  lowerLabel(organicLower ? '二氯甲烷相' : '水相'); upperLabel(organicLower ? '水相' : '乙酸乙酯相')
  productLabel(state.processed['vial:chem:product']?.includes(current.position) ? current.position + ' 糖苷' : '待鉴定样品')
  const picked = selectedAcidCases(session)
  for (const slot of slots) {
   const [, prefix, id] = slot.id.split(':')
   const index = picked.findIndex(row => row.id === id), placement = holePositions.get(prefix)!
   slot.object.position.x = placement.first + Math.max(0, index % 5) * placement.spacing
   slot.object.position.z = (prefix === 'bath' ? -0.028 : 0.075) - 0.07 + Math.max(0, Math.floor(index / 5)) * 0.07
   slot.object.visible = hydrolysis.visible && index >= 0
  }
  product.visible = synthesis.visible && !!state.processed['chem:product']
  for (const { id, tube, label } of acidTubes) {
   tube.visible = hydrolysis.visible && picked.some(row => row.id === id)
   label(acidCases.find(item => item.id === id)!.name)
  }
  bathDisplay(state.clock >= 1200 ? '振荡已停止' : state.settings?.['acid:rpm'] ? '70°C · 120 rpm' : '待机')
 }
 function animate(stirring: boolean, delta: number) {
  if (stirring) stirBar.rotation.y += delta * 20
  pdFilter.animate(flask)
  feedStation.animate()
  if (lastState?.pending?.motion === 'resin-filter-pour') {
   const phase = THREE.MathUtils.clamp(1 - (lastState.busyUntil - Date.now()) / 2500, 0, 1), pose = pdPourPose(phase, deacPivot)
   flask.position.copy(flask.parent!.worldToLocal(synthesis.localToWorld(pose.position))); flask.quaternion.copy(pose.quaternion)
  }
  if (lastState?.pending?.motion === 'column-pour') {
   const pending = lastState.pending, object = parts.find(part => part.id === pending.source)?.object
   if (object) { const phase = THREE.MathUtils.clamp(1 - (lastState.busyUntil - Date.now()) / 2500, 0, 1), pose = pdPourPose(phase, columnPivot, pending.source === 'chem:pd:receiver' ? 0.095 : pdFlaskMouth); object.position.copy(object.parent!.worldToLocal(synthesis.localToWorld(pose.position))); object.quaternion.copy(pose.quaternion) }
  }
 }
 function dispose() {
  workup.dispose(); hydrogenation.dispose(); pdFilter.dispose(); feedStation.dispose()
  for (const geo of geometries) geo.dispose()
  for (const { texture, material } of labels) { texture.dispose(); material.dispose() }
  for (const mat of [shell, trim, steel, dark, glass, glassFlask, white, solution, water]) mat.dispose()
 }
 return { group: g, parts, update, animate, bathTray, dispose, pourRecipe: (motion: string, source?: string) => motion === 'reagent-pour' ? feedStation.pourRecipe() : ({ pivot: motion === 'column-pour' ? columnPivot.clone() : motion === 'resin-filter-pour' ? deacPivot.clone() : pdPourPivot.clone(), mouth: motion === 'column-pour' && source === 'chem:pd:receiver' ? 0.095 : pdFlaskMouth, frame: (motion === 'wet-catalyst-pour' ? pdFilter.group.matrixWorld : g.matrixWorld).clone() }), diagnostics: () => ({
   heatingVisible: heater.visible, heatingDemonstration: true, heaterWorld: heater.getWorldPosition(new THREE.Vector3()).toArray(), wetFiltration: pdFilter.diagnostics(), workup: workup.diagnostics(), funnelVisible: separation.visible, stopperVisible: stopper.visible, stopperSeated: stopper.parent === funnel,
   columnStreamVisible: columnStream.visible, lowerStreamVisible: drain.visible, upperStreamVisible: upperStream.visible,
   funnelPosition: funnel.position.toArray(), funnelRotation: funnel.rotation.z,
   lowerPhaseBounds: new THREE.Box3().setFromObject(lower).getSize(new THREE.Vector3()).toArray(),
   receiverSpacing: upperReceiver.position.x - lowerReceiver.position.x,
   lowerStreamGap: Math.max(drain.localToWorld(new THREE.Vector3(0, 0.037, 0)).distanceTo(funnel.localToWorld(new THREE.Vector3(0, -0.10, 0))), drain.localToWorld(new THREE.Vector3(0, -0.037, 0)).distanceTo(lowerReceiver.localToWorld(new THREE.Vector3(0, 0.08, 0)))),
 })}
}
