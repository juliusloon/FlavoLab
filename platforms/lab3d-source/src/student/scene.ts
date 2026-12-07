import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createLabModels } from '../scene/labModels.ts'
import { configureLaboratoryRenderer } from '../scene/renderQuality.ts'
import { createModelBuilder } from '../scene/modelPrimitives.ts'
import { createInstrumentFeedback } from '../scene/instrumentMotion.ts'
import { createProfileLiquid } from '../scene/liquidMesh.ts'
import { cameraSafeArea } from '../scene/cameraBounds.ts'
import { frontalStepDirection, configureOrbitFeel, applyOrbitMode } from '../scene/orbitPolicy.ts'
import { pickSceneEntity, objectIsVisible } from '../interaction/scenePicking.ts'
import { disposeUnsharedTree } from '../scene/renderAssets.ts'
import { currentStep } from './session.ts'
import { toolSpecs } from './volume.ts'
import type { LabRoute, RouteSession, ToolId } from './types.ts'
import type { RouteMode } from '../lab/types.ts'

interface SceneCallbacks {
  onTool(tool: ToolId): void
  onEntity(entity: string, dragged: boolean): void
  onCameraMode(mode: string): void
}

const modeFor = (route: LabRoute): RouteMode => {
  if (route.id === 'R1') return 'R1_standard'
  if (route.id === 'R2') return 'R2_hydrolysis'
  return 'R3_shake_flask'
}

export function createStudentScene(canvas: HTMLCanvasElement, callbacks: SceneCallbacks) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  const scene = new THREE.Scene()
  const quality = configureLaboratoryRenderer(renderer, scene)
  scene.background = new THREE.Color('#b8c5ce')
  const camera = new THREE.PerspectiveCamera(42, 1, 0.02, 40)
  const controls = new OrbitControls(camera, canvas)
  configureOrbitFeel(controls)
  applyOrbitMode(controls, true)
  controls.enabled = false
  scene.add(new THREE.HemisphereLight(0xe5edf4, 0x778d92, 1.2))
  const key = new THREE.DirectionalLight(0xfff7e8, 2.2)
  key.position.set(-2.2, 4.5, 3)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.left = -4
  key.shadow.camera.right = 4
  key.shadow.camera.top = 4
  key.shadow.camera.bottom = -4
  key.shadow.normalBias = 0.008
  scene.add(key)
  const fill = new THREE.DirectionalLight(0xd6eaf2, 0.8)
  fill.position.set(2, 2, 3)
  scene.add(fill)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ color: 0x718893, roughness: 0.88 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.008
  floor.receiveShadow = true
  scene.add(floor)

  const models = createLabModels(scene)
  const assets = models.assets
  const builder = createModelBuilder(assets)
  const common = models.assemblies.common
  common.bench.attach(common.sampleRack)
  common.sampleRack.position.set(0.58, 0.785, 0.16)
  models.assemblies.analysis.root.attach(models.assemblies.r2.filter)
  models.assemblies.r2.filter.position.set(0.82, 0.775, 0.20)
  models.assemblies.analysis.root.attach(models.assemblies.r2.heaterBlock)
  models.assemblies.r2.heaterBlock.position.set(-0.02, 0.775, -0.23)

  const interactive = new Map<string, THREE.Object3D>()
  const register = (entity: string, object: THREE.Object3D) => {
    object.userData.entityId = entity
    interactive.set(entity, object)
    return object
  }
  const tools = new Map<ToolId, THREE.Object3D>()
  const toolHomes = new Map<ToolId, THREE.Vector3>()
  const attachedTips = new Map<ToolId, THREE.Object3D>()
  const tipLiquids = new Map<ToolId, THREE.Object3D>()
  function registerTool(tool: ToolId, object: THREE.Object3D, pickHeight: number): void {
    scene.attach(object)
    object.userData.pickHeight = pickHeight
    register('tool:' + tool, object)
    tools.set(tool, object)
    toolHomes.set(tool, object.position.clone())
  }
  for (const [index, tool] of (['P20', 'P200'] as ToolId[]).entries()) {
    const handle = common.pipette.getObjectByName('pipette_' + (index + 1))!
    registerTool(tool, handle, 0.09)
    const tip = new THREE.Mesh(assets.geometry('pipette-tip', () => new THREE.CylinderGeometry(0.004, 0.0006, 0.038, 24)), assets.readableShell('polypropylene'))
    tip.name = 'student_attached_tip'
    tip.position.y = -0.076
    tip.visible = false
    handle.add(tip)
    attachedTips.set(tool, tip)
    const tipLiquid = new THREE.Mesh(assets.geometry('student-tip-liquid', () => new THREE.CylinderGeometry(0.0024, 0.0005, 0.024, 20)), assets.plastic(0xd7bf66))
    tipLiquid.position.y = -0.064
    tipLiquid.visible = false
    handle.add(tipLiquid)
    tipLiquids.set(tool, tipLiquid)
  }

  const glassRack = common.bench.getObjectByName('graduated_pipette_rack')!
  for (const [index, tool] of (['P5', 'P10'] as ToolId[]).entries()) {
    const suffix = tool === 'P5' ? '5ml' : '10ml'
    const tube = glassRack.getObjectByName('graduated_pipette_' + suffix)!
    const band = glassRack.getObjectByName('graduated_pipette_band_' + index)!
    const length = tool === 'P5' ? 0.22 : 0.26
    const root = builder.group('student_graduated_' + suffix, glassRack)
    root.position.set(0.01 + index * 0.045, 0.125, 0)
    glassRack.remove(tube, band)
    root.add(tube, band)
    tube.position.set(0, 0, 0)
    ;(tube as THREE.Mesh).material = assets.glass()
    band.position.set(0, length / 2 - 0.02, 0)
    const nozzle = new THREE.Mesh(assets.geometry('student-graduated-nozzle-' + suffix, () => new THREE.CylinderGeometry(0.003, 0.0006, 0.045, 24)), assets.readableShell('glass'))
    nozzle.position.y = -length / 2 - 0.022
    root.add(nozzle)
    const connector = builder.cylinder('student_graduated_connector_' + suffix, 0.0055, 0.026, assets.plastic(tool === 'P5' ? 0x5a9ec8 : 0x67a567), 24)
    connector.position.y = length / 2 + 0.012
    root.add(connector)
    const bulb = new THREE.Mesh(assets.geometry('student-graduated-bulb', () => new THREE.SphereGeometry(0.012, 24, 16)), assets.plastic(tool === 'P5' ? 0x5a9ec8 : 0x67a567))
    bulb.scale.y = 1.25
    bulb.position.y = length / 2 + 0.024
    root.add(bulb)
    const tickGeometry = assets.geometry('student-graduated-tick', () => new THREE.BoxGeometry(0.006, 0.0007, 0.0008))
    const ticks = builder.instances('student_graduated_ticks_' + suffix, tickGeometry, assets.plastic(0x355b65), Array.from({ length: 11 }, (_, i) => ({
      position: new THREE.Vector3(i % 2 ? 0.001 : 0, -length / 2 + 0.018 + i * (length - 0.036) / 10, 0.0045),
    })))
    root.add(ticks)
    const framing = new THREE.Mesh(
      assets.geometry('student-graduated-framing-' + suffix, () => new THREE.BoxGeometry(0.025, length + 0.13, 0.025)),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.001, depthWrite: false }),
    )
    framing.name = 'student_graduated_framing_' + suffix
    framing.raycast = () => {}
    root.add(framing)
    registerTool(tool, root, 0)
  }
  register('tipbox', common.tips)
  register('ice', common.ice)
  register('sample', common.sampleRack)
  register('hplc', models.assemblies.analysis.hplc)
  register('injection-tray', models.assemblies.analysis.injectionTray)
  register('prep-station', models.assemblies.analysis.prep)
  register('filter', models.assemblies.r2.filter)
  register('inoculation', models.assemblies.shake.cleanBench)
  register('work-area', common.bench)

  const balance = builder.group('student_analytical_balance', common.bench)
  balance.position.set(-0.22, 0.775, 0.27)
  balance.add(builder.box('balance_case', 0.23, 0.06, 0.19, 0, 0.03, 0, assets.plastic(0xe1e7e3)))
  balance.add(builder.box('balance_display', 0.12, 0.028, 0.004, 0, 0.035, 0.097, assets.plastic(0x233f42)))
  builder.planeLabel(balance, 'balance_readout', { title: '0.000 g', subtitle: '分析天平', footer: '教学示意', dark: true }, 0.105, 0.025, new THREE.Vector3(0, 0.035, 0.100))
  const pan = builder.cylinder('balance_pan', 0.058, 0.008, assets.metal(0xb8c5c6), 48)
  pan.position.set(0, 0.075, 0)
  balance.add(pan)
  const windshield = builder.box('balance_windshield', 0.15, 0.105, 0.13, 0, 0.13, 0, builder.acrylic(), false)
  balance.add(windshield)
  balance.add(builder.box('balance_weigh_boat', 0.07, 0.006, 0.055, 0, 0.084, 0, assets.plastic(0xf0ead8)))
  const powder = new THREE.Mesh(assets.geometry('student-quercetin-powder', () => new THREE.DodecahedronGeometry(0.018, 1)), assets.plastic(0xd8bd56))
  powder.scale.y = 0.3
  powder.position.set(0, 0.093, 0)
  balance.add(powder)
  register('balance', balance)
  balance.visible = false

  const station = new THREE.Group()
  station.name = 'student_original_reagent_station'
  station.position.y = 0.79
  scene.add(station)
  const reagentRoots: THREE.Group[] = []
  const bottleLiquids: Array<ReturnType<typeof createProfileLiquid>> = []
  const definitions: Record<string, Array<{ id: string; title: string; subtitle: string; color: number; enzyme?: boolean }>> = {
    R1: [
      { id: 'buffer', title: '磷酸缓冲液', subtitle: '500 mM', color: 0x5a9bbb },
      { id: 'quercetin', title: '槲皮素母液', subtitle: '12.5 mM / DMSO', color: 0xc4a54d },
      { id: 'sucrose', title: '蔗糖母液', subtitle: '1000 mM', color: 0x79a886 },
      { id: 'udp', title: 'UDP母液', subtitle: '5 mM', color: 0x8c85b6 },
      { id: 'ugt', title: 'AtUGT78D2', subtitle: '1400 mU/mL', color: 0x4f92ac, enzyme: true },
      { id: 'sus', title: 'GmSUS', subtitle: '2400 mU/mL', color: 0x4f92ac, enzyme: true },
      { id: 'water', title: '纯水', subtitle: '补足体积', color: 0x5a9bbb },
      { id: 'methanol', title: '甲醇', subtitle: '终止剂', color: 0x9a8c70 },
    ],
    R2: [
      { id: 'buffer', title: '磷酸钠缓冲液', subtitle: '500 mM', color: 0x5a9bbb },
      { id: 'rutin', title: '芦丁母液', subtitle: '200 mM', color: 0xc4a54d },
      { id: 'dmso', title: 'DMSO', subtitle: '5% 配方', color: 0x9a8c70 },
      { id: 'rhamnosidase', title: '鼠李糖苷酶', subtitle: '60000 mU/mL', color: 0x4f92ac, enzyme: true },
      { id: 'water', title: '纯水', subtitle: '补足体积', color: 0x5a9bbb },
      { id: 'extractant', title: '乙酸乙酯', subtitle: '教学萃取剂', color: 0x8dad82 },
      { id: 'methanol', title: '甲醇', subtitle: '复溶', color: 0x9a8c70 },
    ],
    R3: [
      { id: 'medium', title: '培养基', subtitle: '文献配方', color: 0x79a886 },
      { id: 'cells', title: 'BS400G 种子液', subtitle: '工程菌', color: 0x8c85b6 },
      { id: 'water', title: '无菌水', subtitle: '备用', color: 0x5a9bbb },
      { id: 'methanol', title: '甲醇', subtitle: '样品处理', color: 0x9a8c70 },
    ],
  }
  function clearReagents(): void {
    for (const root of reagentRoots.splice(0)) {
      root.removeFromParent()
      disposeUnsharedTree(root)
    }
    for (const liquid of bottleLiquids.splice(0)) liquid.dispose()
  }
  function buildReagents(route: LabRoute): void {
    clearReagents()
    let bottleIndex = 0, enzymeIndex = 0
    for (const definition of definitions[route.id]) {
      const enzyme = definition.enzyme === true
      let appearance: 'polypropylene' | 'amber' | 'glass' = 'glass'
      if (enzyme) appearance = 'polypropylene'
      else if (/槲皮素|芦丁/.test(definition.title)) appearance = 'amber'
      const model = builder.vessel(
        'student_original_' + route.id + '_' + definition.id,
        enzyme ? 'tube' : 'bottle',
        enzyme ? 0.009 : 0.027,
        enzyme ? 0.043 : 0.12,
        definition.title,
        false,
        {
          appearance,
          closure: enzyme ? 'hinged' : 'screw', capColor: definition.color, clarity: true,
        }
      )
      const object = model.group
      object.userData.label = definition.title
      object.userData.studentSubtitle = definition.subtitle
      if (enzyme) {
        object.position.copy(common.enzymeSlots[enzymeIndex++ % common.enzymeSlots.length])
        common.ice.add(object)
      } else {
        object.position.set(-0.43 + (bottleIndex % 3) * 0.16 + (Math.floor(bottleIndex / 3) % 2) * 0.08, 0, -0.04 + Math.floor(bottleIndex / 3) * 0.18)
        bottleIndex++
        station.add(object)
      }
      register('reagent:' + definition.id, object)
      reagentRoots.push(object)
      const liquid = createProfileLiquid({ profile: model.profile, assets, key: 'student-stock-' + route.id + '-' + definition.id, color: definition.color })
      liquid.setFraction(0.65)
      object.add(liquid.anchor)
      bottleLiquids.push(liquid)
    }
  }

  const liquids = new Map<RouteMode, ReturnType<typeof createProfileLiquid>>()
  for (const routeId of ['R1', 'R2', 'R3'] as const) {
    const routeMode = modeFor({ id: routeId } as LabRoute)
    const target = models.liquids.get(routeMode)!
    let capacity = 50000
    if (routeId === 'R1') capacity = 100
    else if (routeId === 'R2') capacity = 10000
    target.setCapacity?.(capacity)
    const liquid = createProfileLiquid({
      profile: target.profile ?? [{ radius: target.radius, y: 0 }, { radius: target.radius, y: target.height }],
      assets,
      key: 'student-reactor-' + routeId,
      color: target.color ?? 0xd8bd65
    })
    target.object.add(liquid.anchor)
    liquid.setFraction(0)
    liquids.set(routeMode, liquid)
  }
  const deviceControllers = new Map<RouteMode, ReturnType<typeof createInstrumentFeedback>>()
  for (const routeMode of ['R1_standard', 'R2_hydrolysis', 'R3_shake_flask'] as RouteMode[]) {
    const rig = models.devices.get(routeMode)
    if (rig) deviceControllers.set(routeMode, createInstrumentFeedback(rig))
  }
  let activeRoute: LabRoute | null = null
  let activeMode: RouteMode = 'R1_standard'
  let latestSession: RouteSession | null = null
  let lastStepId = ''
  let lastSignature = ''
  let cameraMode = 'fixed'
  let framedEntities: string[] = []
  let lastFit: Record<string, unknown> | null = null
  const focusHistory: Array<Record<string, unknown>> = []
  let highlight: THREE.BoxHelper | null = null
  const objectTweens: Array<{ object: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; start: number; duration: number; onComplete?: () => void }> = []
  const sampleTubes: THREE.Group[] = []
  const injectionVials: THREE.Group[] = []
  const sampleFills: THREE.Object3D[] = []
  const injectionFills: THREE.Object3D[] = []
  for (let i = 0; i < 3; i++) {
    const tube = builder.vessel('student_sample_tube_' + i, 'tube', 0.009, 0.043, '样品 ' + (i + 1), false, { appearance: 'polypropylene', closure: 'hinged', clarity: true }).group
    tube.position.set(-0.075 + i * 0.075, 0.045, 0)
    common.sampleRack.add(tube)
    sampleTubes.push(tube)
    const sampleFill = builder.cylinder('student_sample_liquid_' + i, 0.0065, 0.026, assets.plastic(0xd9bd64), 24)
    sampleFill.position.y = 0.018
    tube.add(sampleFill)
    sampleFills.push(sampleFill)
    const vial = builder.vessel('student_injection_vial_' + i, 'tube', 0.007, 0.033, '进样 ' + (i + 1), false, { appearance: 'glass', closure: 'none', clarity: true }).group
    vial.position.set(-0.07 + i * 0.07, 0.014, 0)
    models.assemblies.analysis.injectionTray.add(vial)
    injectionVials.push(vial)
    const injectionFill = builder.cylinder('student_injection_liquid_' + i, 0.005, 0.018, assets.plastic(0xd9bd64), 24)
    injectionFill.position.y = 0.011
    vial.add(injectionFill)
    injectionFills.push(injectionFill)
  }

  let animationCount = 0
  function moveObject(object: THREE.Object3D, to: THREE.Vector3, duration = 520, onComplete?: () => void): void {
    animationCount++
    for (let i = objectTweens.length - 1; i >= 0; i--) if (objectTweens[i].object === object) objectTweens.splice(i, 1)
    objectTweens.push({ object, from: object.position.clone(), to, start: performance.now(), duration, onComplete })
  }
  const capStates = new WeakMap<THREE.Object3D, boolean>()
  function setCapState(root: THREE.Object3D, open: boolean): void {
    root.traverse(object => {
      if (!/_cap$/.test(object.name) && !/_cap_hinge$/.test(object.name) && !/_cloth_stop$/.test(object.name)) return
      if (capStates.get(object) === open) return
      capStates.set(object, open)
      if (!object.userData.studentCapHome) object.userData.studentCapHome = object.position.clone()
      const home = object.userData.studentCapHome as THREE.Vector3
      object.visible = true
      if (/_cap_hinge$/.test(object.name)) object.rotation.z = open ? -1.15 : 0
      moveObject(object, home.clone().add(open ? new THREE.Vector3(-0.018, 0.025, 0) : new THREE.Vector3()), 320)
    })
  }
  function returnTools(immediate = false): void {
    for (const [tool, object] of tools) {
      const home = toolHomes.get(tool)!
      if (immediate) {
        for (let i = objectTweens.length - 1; i >= 0; i--) if (objectTweens[i].object === object) objectTweens.splice(i, 1)
        object.position.copy(home)
      } else if (object.position.distanceToSquared(home) > 1e-8) moveObject(object, home.clone(), 450)
    }
  }
  function setCameraPose(position: THREE.Vector3, target: THREE.Vector3): void {
    camera.position.copy(position)
    controls.target.copy(target)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    controls.update()
    renderer.render(scene, camera)
  }
  function fitFrontal(camera: THREE.PerspectiveCamera, objects: THREE.Object3D[], direction: THREE.Vector3, padding: number, safe: ReturnType<typeof cameraSafeArea>) {
    const box = new THREE.Box3()
    for (const object of objects) {
      object.updateWorldMatrix(true, true)
      if (object.userData.entityId?.startsWith('tool:')) {
        const current = object.getWorldPosition(new THREE.Vector3())
        const home = toolHomes.get(object.userData.entityId.slice(5) as ToolId) ?? current
        box.union(new THREE.Box3().setFromObject(object).translate(home.clone().sub(current)))
        box.union(new THREE.Box3(home.clone().add(new THREE.Vector3(-0.04, -0.16, -0.04)), home.clone().add(new THREE.Vector3(0.04, 0.16, 0.04))))
      } else box.union(new THREE.Box3().setFromObject(object))
    }
    if (box.isEmpty()) return null
    const center = box.getCenter(new THREE.Vector3()), forward = direction.clone().normalize()
    const right = new THREE.Vector3().crossVectors(camera.up, forward).normalize(), up = new THREE.Vector3().crossVectors(forward, right).normalize()
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), tanH = tanV * Math.max(0.1, camera.aspect)
    const width = Math.max(0.15, 1 - safe.left - safe.right), height = Math.max(0.15, 1 - safe.top - safe.bottom)
    const cx = safe.left - safe.right, cy = safe.bottom - safe.top
    let distance = Math.max(0.18, box.getSize(new THREE.Vector3()).length() * 1.2)
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          const relative = new THREE.Vector3(x, y, z).sub(center), depth = relative.dot(forward)
          distance = Math.max(
            distance,
            depth + padding * Math.abs(relative.dot(right)) / (tanH * width),
            depth + padding * Math.abs(relative.dot(up)) / (tanV * height),
            depth + camera.near * 3
          )
        }
      }
    }
    const target = new THREE.Vector3()
    function apply() {
      target.copy(center).addScaledVector(right, -cx * distance * tanH).addScaledVector(up, -cy * distance * tanV)
      camera.zoom = 1
      camera.position.copy(target).addScaledVector(forward, distance)
      camera.lookAt(target)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }
    for (let i = 0; i < 12; i++) {
      apply()
      let scale = 1
      for (const x of [box.min.x, box.max.x]) {
        for (const y of [box.min.y, box.max.y]) {
          for (const z of [box.min.z, box.max.z]) {
            const point = new THREE.Vector3(x, y, z).project(camera)
            scale = Math.max(scale, Math.abs(point.x - cx) / width, Math.abs(point.y - cy) / height)
          }
        }
      }
      if (scale <= 1.00001) break
      distance *= scale * 1.02
    }
    apply()
    return { target, box, distance }
  }
  function focusEntities(ids: string[]): void {
    const objects = [...new Set(ids.map(id => interactive.get(id)).filter((object): object is THREE.Object3D => !!object && objectIsVisible(object)))]
    if (!objects.length) return
    const scratch = camera.clone()
    const fit = fitFrontal(scratch, objects, frontalStepDirection(), 1.12, cameraSafeArea(canvas))
    if (!fit) return
    framedEntities = objects.map(object => object.userData.entityId as string)
    lastFit = { min: fit.box.min.toArray(), max: fit.box.max.toArray(), camera: scratch.position.toArray(), target: fit.target.toArray() }
    focusHistory.push({ ids, min: fit.box.min.toArray(), max: fit.box.max.toArray() })
    if (focusHistory.length > 12) focusHistory.shift()
    cameraMode = 'fixed'
    controls.enabled = false
    applyOrbitMode(controls, true, fit.distance)
    callbacks.onCameraMode(cameraMode)
    setCameraPose(scratch.position, fit.target)
  }
  function focusFor(session: RouteSession): string[] {
    const step = currentStep(session)
    if (step.kind === 'hplc' || step.kind === 'report') return ['hplc', 'injection-tray']
    if (step.kind === 'mass') return ['balance', 'reaction']
    if (step.id === 'r2-heat') return ['sample', 'quench']
    if (step.id === 'r2-dry') return ['sample', 'prep-station']
    if (step.id === 'r1-filter' || step.id === 'r2-filter') return ['sample', 'filter']
    if (step.id === 'r3-prepare') return ['sample', 'prep-station', 'filter']
    const ids = step.focus.map(id => id.startsWith('tool:') ? 'tool:' + session.selectedTool : id)
    if (step.kind === 'transfer') {
      if (toolSpecs[session.selectedTool].micro) ids.push('tipbox')
      if (step.cold) ids.push('ice')
    }
    if (['settings', 'timeline'].includes(step.kind)) ids.push('reaction', 'equipment')
    if (step.kind === 'action' && /混匀|装载|放入/.test(step.title)) ids.push('reaction', 'equipment')
    return [...new Set(ids)]
  }
  function overview(): void {
    if (!activeRoute) return
    focusEntities(['work-area', 'reaction', 'equipment', 'tool:P20', 'tool:P200', 'tool:P5', 'tool:P10'])
  }
  function freeView(): void {
    cameraMode = 'free'
    controls.enabled = true
    applyOrbitMode(controls, false)
    callbacks.onCameraMode(cameraMode)
  }
  function zoom(factor: number): void {
    const offset = camera.position.clone().sub(controls.target)
    const distance = THREE.MathUtils.clamp(offset.length() * factor, 0.12, 8)
    camera.position.copy(controls.target).add(offset.normalize().multiplyScalar(distance))
    controls.update()
    renderer.render(scene, camera)
  }
  function dispenseDroplet(target: THREE.Object3D): void {
    const drop = new THREE.Mesh(assets.geometry('student-drop', () => new THREE.SphereGeometry(0.0025, 12, 8)), assets.plastic(0xe3c665))
    const p = target.getWorldPosition(new THREE.Vector3())
    drop.position.copy(p).add(new THREE.Vector3(0, 0.14, 0))
    scene.add(drop)
    moveObject(drop, p.clone().add(new THREE.Vector3(0, 0.06, 0)), 360, () => drop.removeFromParent())
  }
  function applyRoute(route: LabRoute): void {
    const previous = deviceControllers.get(activeMode)
    previous?.setState({ placed: false, running: false, setpointC: null, reducedMotion: true })
    activeMode = modeFor(route)
    models.layout.applyMode(activeMode)
    buildReagents(route)
    register('reaction', models.layout.object(activeMode, 'reaction')!)
    register('equipment', models.layout.object(activeMode, 'equipment')!)
    register('quench', models.layout.object(activeMode, 'quench')!)
    models.assemblies.r2.filter.visible = true
    returnTools(true)
  }
  function sync(route: LabRoute, session: RouteSession): void {
    latestSession = session
    if (activeRoute?.id !== route.id) {
      activeRoute = route
      applyRoute(route)
      lastStepId = ''
      lastSignature = ''
    }
    const step = currentStep(session)
    balance.visible = step.kind === 'mass'
    models.assemblies.analysis.prep.visible = route.id === 'R2' || step.id === 'r3-prepare'
    models.assemblies.r2.filter.visible = ['r1-filter', 'r2-filter', 'r3-prepare'].includes(step.id)
    models.assemblies.r2.heaterBlock.visible = route.id === 'R2'
    sampleTubes.forEach((tube, index) => {
      tube.visible = index < Math.max(session.sampleCount, step.kind === 'transfer' && step.target === 'sample' ? session.sampleCount + 1 : 0)
    })
    injectionVials.forEach((vial, index) => {
      vial.visible = index < session.sampleCount && (step.kind === 'hplc' || step.kind === 'report')
    })
    for (const [tool, tip] of attachedTips) tip.visible = session.started && step.kind === 'transfer' && session.selectedTool === tool && session.tipAttached
    for (const [tool, liquid] of tipLiquids) liquid.visible = session.started && step.kind === 'transfer' && session.selectedTool === tool && session.aspirated && !session.cycleDispensed
    sampleFills.forEach((fill, index) => {
      fill.visible = index < session.sampleCount
    })
    injectionFills.forEach((fill, index) => {
      fill.visible = index < session.sampleCount && (session.hplcStage === 'results' || session.complete)
    })
    powder.visible = step.kind === 'mass' && session.weighed
    let reactionVolume = 0
    route.steps.forEach((item, index) => {
      if (item.kind === 'transfer' && item.target === 'reaction' && !item.sample) {
        if (index < session.stepIndex) reactionVolume += item.expectedUl * item.repetitions
        else if (index === session.stepIndex) reactionVolume += item.expectedUl * session.repetition
      }
    })
    liquids.get(activeMode)?.setFraction(Math.min(1, reactionVolume / route.reactionVolumeUl))
    const placeIndex = route.steps.findIndex(item => item.id.endsWith(route.id === 'R2' ? '-mix' : '-place'))
    const startIndex = route.steps.findIndex(item => item.kind === 'timeline' && item.mode === 'start')
    const placed = session.stepIndex > placeIndex
    const running = (session.timelineStarted || session.stepIndex > startIndex) && !['hplc', 'report'].includes(step.kind)
    let setpointC = 37
    if (route.id === 'R1') setpointC = 35
    else if (route.id === 'R2') setpointC = 55
    deviceControllers.get(activeMode)?.setState({ placed, running, setpointC })
    const sourceId = step.kind === 'transfer' ? step.source : ''
    for (const root of reagentRoots) setCapState(root, root.userData.entityId === sourceId && session.opened)
    const reaction = interactive.get('reaction')!
    setCapState(reaction, sourceId === 'reaction' && session.opened)
    const hplcScreen = models.assemblies.analysis.hplc.getObjectByName('HPLC_screen') as THREE.Mesh
    let hplcTitle = 'HPLC'
    if (session.hplcStage === 'results' || session.complete) hplcTitle = 'COMPLETE'
    else if (session.hplcStage === 'run') hplcTitle = 'RUNNING'
    else if (session.hplcStage === 'inject') hplcTitle = 'INJECT'
    hplcScreen.material = assets.labelMaterial({
      title: hplcTitle,
      subtitle: session.hplcStage === 'results' ? '查看示意检测结果' : '按方法与样品编号核对',
      footer: route.shortName,
      dark: true
    }, true)
    const readout = balance.getObjectByName('balance_readout') as THREE.Mesh
    readout.material = assets.labelMaterial({ title: session.weighed ? session.massText + ' g' : '0.000 g', subtitle: '分析天平', footer: '教学示意', dark: true }, true)
    const signature = [session.started, session.stepIndex, session.selectedTool, session.retrieved, session.tipAttached, session.opened, session.aspirated, session.cycleDispensed, session.repetition, session.hplcStage].join('|')
    if (!session.started) {
      if (lastSignature !== signature) overview()
    } else if (step.id !== lastStepId || lastSignature.startsWith('false|')) {
      returnTools(true)
      focusEntities(focusFor(session))
    } else if (step.kind === 'transfer' && signature !== lastSignature) {
      const tool = tools.get(session.selectedTool)
      const source = interactive.get(step.source)
      const target = interactive.get(step.target)
      const clearance = toolSpecs[session.selectedTool].micro ? 0.12 : 0.20
      if (tool && session.tipAttached && !session.opened && !session.aspirated && !session.cycleDispensed && toolSpecs[session.selectedTool].micro) {
        const dock = interactive.get('tipbox')!.getWorldPosition(new THREE.Vector3())
        moveObject(tool, dock.add(new THREE.Vector3(0, 0.12, 0)), 320, () => moveObject(tool, toolHomes.get(session.selectedTool)!.clone(), 360))
      }
      if (tool && session.aspirated && source) {
        const p = source.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, clearance, 0))
        moveObject(tool, p, 360, () => moveObject(tool, p.clone().add(new THREE.Vector3(0, -0.022, 0)), 220, () => moveObject(tool, p, 260)))
      }
      if (tool && session.cycleDispensed && target) {
        const p = target.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, clearance, 0))
        moveObject(tool, p, 420, () => dispenseDroplet(target))
      }
    } else if (step.kind === 'action' && session.actionIndex > 0 && signature !== lastSignature && /混匀/.test(step.title)) {
      const reaction = interactive.get('reaction')!
      const home = reaction.position.clone()
      moveObject(reaction, home.clone().add(new THREE.Vector3(0.012, 0.006, 0)), 180, () =>
        moveObject(reaction, home.clone().add(new THREE.Vector3(-0.012, 0, 0)), 180, () =>
          moveObject(reaction, home, 220)))
    } else if (step.kind === 'hplc' && ['inject', 'run'].includes(session.hplcStage) && signature !== lastSignature && injectionVials[0]) {
      const vial = injectionVials[0]
      const home = vial.position.clone()
      moveObject(vial, home.clone().add(new THREE.Vector3(0, 0.07, -0.04)), 380, () => moveObject(vial, home, 380))
    }
    if (highlight) {
      highlight.removeFromParent()
      highlight.geometry.dispose()
      ;(highlight.material as THREE.Material).dispose()
      highlight = null
    }
    const targetId = session.started ? focusFor(session)[0] : 'reaction'
    const target = interactive.get(targetId)
    if (target && objectIsVisible(target)) {
      highlight = new THREE.BoxHelper(target, 0xe8b54b)
      highlight.material.transparent = true
      highlight.material.opacity = 0.72
      scene.add(highlight)
    }
    lastStepId = step.id
    lastSignature = signature
  }

  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.80)
  const dragRayCamera = new THREE.PerspectiveCamera()
  let pointerRoot: THREE.Object3D | null = null
  const pointerStart = new THREE.Vector2()
  const dragOriginal = new THREE.Vector3()
  const lastDragPosition = new THREE.Vector3()
  let dragging = false
  let canDrag = false
  let lastDrop: Record<string, unknown> | null = null
  let lastDown: string | null = null
  function hit(event: PointerEvent, exclude?: THREE.Object3D, referenceCamera: THREE.Camera = camera): THREE.Object3D | null {
    const rect = canvas.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1)
    const targets = [...interactive.values()].filter(object => object !== exclude && objectIsVisible(object))
    const id = pickSceneEntity(referenceCamera, { x: pointer.x, y: pointer.y }, targets.map(object => ({ entityId: object.userData.entityId, object })))
    const activeStep = latestSession ? currentStep(latestSession) : null
    let allowed: Set<string> | null = null
    if (activeStep?.kind === 'transfer') allowed = new Set([activeStep.source, activeStep.target, 'tipbox', 'ice'])
    else if (activeStep?.kind === 'mass') allowed = new Set(['balance', 'reaction'])
    if (id && id !== 'work-area' && interactive.get(id) !== exclude && (!allowed || allowed.has(id) || id.startsWith('tool:'))) return interactive.get(id)!
    let nearest: THREE.Object3D | null = null
    let nearestDistance = 36
    for (const [entity, object] of interactive) {
      if (object === exclude || !objectIsVisible(object)) continue
      const world = entity.startsWith('tool:') ? new THREE.Vector3(0, object.userData.pickHeight ?? 0, 0).applyMatrix4(object.matrixWorld) : new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3())
      const p = world.project(referenceCamera)
      const x = rect.left + (p.x + 1) * rect.width / 2
      const y = rect.top + (1 - p.y) * rect.height / 2
      const distance = Math.hypot(event.clientX - x, event.clientY - y)
      if (distance < nearestDistance) {
        nearest = object
        nearestDistance = distance
        lastDown = 'fallback:' + entity
      }
    }
    return nearest
  }
  function planePoint(event: PointerEvent): THREE.Vector3 | null {
    const rect = canvas.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1)
    raycaster.setFromCamera(pointer, dragging ? dragRayCamera : camera)
    return raycaster.ray.intersectPlane(dragPlane, new THREE.Vector3())
  }
  function onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return
    pointerRoot = hit(event)
    lastDown = pointerRoot?.userData.entityId ?? null
    if (!pointerRoot) return
    pointerStart.set(event.clientX, event.clientY)
    dragOriginal.copy(pointerRoot.position)
    lastDragPosition.copy(pointerRoot.position)
    dragging = false
    canDrag = pointerRoot.userData.entityId?.startsWith('tool:') || pointerRoot.userData.entityId === 'reaction'
    canvas.setPointerCapture(event.pointerId)
  }
  function onPointerMove(event: PointerEvent): void {
    if (!pointerRoot || !canDrag) return
    if (!dragging && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) < 5) return
    const point = planePoint(event)
    if (!point) return
    if (!dragging) {
      dragRayCamera.copy(camera)
      dragging = true
      cameraMode = 'follow'
      controls.enabled = false
      callbacks.onCameraMode(cameraMode)
    }
    const next = new THREE.Vector3(point.x, dragOriginal.y + 0.025, point.z)
    const delta = next.clone().sub(lastDragPosition)
    pointerRoot.position.copy(next)
    camera.position.add(delta)
    controls.target.add(delta)
    lastDragPosition.copy(next)
    renderer.render(scene, camera)
  }
  function nearestDrop(root: THREE.Object3D): THREE.Object3D | null {
    let nearest: THREE.Object3D | null = null
    let distance = 0.20
    const rootWorld = root.getWorldPosition(new THREE.Vector3())
    for (const object of interactive.values()) {
      if (object === root || object.userData.entityId?.startsWith('tool:') || !objectIsVisible(object)) continue
      const p = object.getWorldPosition(new THREE.Vector3())
      const candidate = Math.hypot(p.x - rootWorld.x, p.z - rootWorld.z)
      if (candidate < distance) {
        nearest = object
        distance = candidate
      }
    }
    return nearest
  }
  function onPointerUp(event: PointerEvent): void {
    if (!pointerRoot) return
    const root = pointerRoot
    const entity = root.userData.entityId as string
    const priorStepId = latestSession ? currentStep(latestSession).id : ''
    const dropTarget = dragging ? hit(event, root, dragRayCamera) ?? nearestDrop(root) : null
    lastDrop = { entity, dragging, rootPosition: root.getWorldPosition(new THREE.Vector3()).toArray(), target: dropTarget?.userData.entityId ?? null }
    if (entity.startsWith('tool:')) {
      if (!dragging) callbacks.onTool(entity.slice(5) as ToolId)
      if (dropTarget) callbacks.onEntity(dropTarget.userData.entityId as string, true)
    } else if (dropTarget && dragging) callbacks.onEntity(dropTarget.userData.entityId as string, true)
    else callbacks.onEntity(entity, dragging)
    if (entity.startsWith('tool:')) moveObject(root, toolHomes.get(entity.slice(5) as ToolId)!.clone(), 420)
    else if (entity === 'reaction' && (!dragging || !latestSession || currentStep(latestSession).id === priorStepId)) moveObject(root, dragOriginal, 350)
    pointerRoot = null
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
    if (dragging && activeRoute && latestSession) focusEntities(focusFor(latestSession))
    dragging = false
  }
  function onPointerCancel(): void {
    if (pointerRoot) moveObject(pointerRoot, dragOriginal, 300)
    pointerRoot = null
    dragging = false
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerCancel)
  const resize = () => {
    const parent = canvas.parentElement
    if (!parent) return
    const width = Math.max(1, parent.clientWidth)
    const height = Math.max(1, parent.clientHeight)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas.parentElement ?? canvas)
  resize()
  let disposed = false
  let lastFrame = performance.now()
  let qualityTime = 0
  renderer.setAnimationLoop(() => {
    if (disposed) return
    const now = performance.now()
    const delta = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000))
    lastFrame = now
    for (let i = objectTweens.length - 1; i >= 0; i--) {
      const tween = objectTweens[i]
      const t = Math.min(1, (now - tween.start) / tween.duration)
      const eased = THREE.MathUtils.smoothstep(t, 0, 1)
      tween.object.position.lerpVectors(tween.from, tween.to, eased)
      if (t >= 1) {
        objectTweens.splice(i, 1)
        tween.onComplete?.()
      }
    }
    for (const controller of deviceControllers.values()) controller.update(delta)
    for (const liquid of liquids.values()) liquid.updatePlane()
    if (cameraMode === 'free') controls.update()
    highlight?.update()
    qualityTime += delta
    if (qualityTime > 0.2) {
      models.updateQuality(camera)
      qualityTime = 0
    }
    quality.recordFrame(delta * 1000)
    renderer.render(scene, camera)
  })
  return {
    sync,
    overview,
    freeView,
    focusCurrent() {
      if (activeRoute && latestSession) {
        if (latestSession.started) focusEntities(focusFor(latestSession))
        else overview()
      }
    },
    zoom,
    diagnostics() {
      camera.updateMatrixWorld()
      const rect = canvas.getBoundingClientRect()
      const entityPoints = [...interactive.entries()].map(([id, object]) => {
        object.updateWorldMatrix(true, true)
        const center = (id.startsWith('tool:')
          ? new THREE.Vector3(0, object.userData.pickHeight ?? 0, 0).applyMatrix4(object.matrixWorld)
          : new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3())).project(camera)
        return { id, x: rect.left + (center.x + 1) * rect.width / 2, y: rect.top + (1 - center.y) * rect.height / 2,
          visible: objectIsVisible(object) && center.z >= -1 && center.z <= 1 && Math.abs(center.x) <= 1 && Math.abs(center.y) <= 1 }
      })
      return {
        cameraMode,
        camera: { position: camera.position.toArray(), target: controls.target.toArray() },
        // 诊断口径固定：刻度移液管计 2 支，不存在悬浮的第三支模型。
        tools: [...tools.keys()], graduatedPipettes: 2, floatingThirdModel: false,
        modelSource: 'original-labModels', cameraDirection: 'frontal', framedEntities, lastFit, focusHistory,
        toolPositions: [...tools].map(([id, object]) => ({ id, position: object.getWorldPosition(new THREE.Vector3()).toArray(), home: toolHomes.get(id)!.toArray() })),
        focusComplete: framedEntities.length > 0 && framedEntities.every(id => entityPoints.find(point => point.id === id)?.visible),
        visibleEntities: entityPoints.filter(point => point.visible).map(point => point.id), entityPoints,
        lastDrop, lastDown, animationCount, animating: objectTweens.length > 0 || [...deviceControllers.values()].some(controller => controller.isBusy()), drawCalls: renderer.info.render.calls,
      }
    },

    dispose() {
      disposed = true
      renderer.setAnimationLoop(null)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerCancel)
      controls.dispose()
      for (const controller of deviceControllers.values()) controller.dispose()
      for (const liquid of liquids.values()) liquid.dispose()
      clearReagents()
      for (const tool of tools.values()) {
        tool.removeFromParent()
        disposeUnsharedTree(tool)
      }
      station.removeFromParent()
      disposeUnsharedTree(station)
      models.dispose()
      quality.dispose()
      floor.geometry.dispose()
      ;(floor.material as THREE.Material).dispose()
      renderer.dispose()
    },
  }
}
