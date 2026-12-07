import type { InSceneIntent, SceneOutcome } from '../interaction/inSceneTypes.ts'
import { fitStationCamera } from '../scene/stationCamera.ts'
import type { StationLayout } from '../scene/stationLayout.ts'
import type { StationItem, StationView } from '../scene/workstationPlan.ts'
import type { RenderAssets } from '../scene/renderAssets.ts'
import type { InstrumentRig } from '../scene/instrumentMotion.ts'
import type { SceneHover } from '../interaction/scenePicking.ts'
import { createPracticalScene, type PracticalSceneView, type ProjectedEntity, type LiquidTarget } from '../interaction/practicalScene.ts'
import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { RouteMode } from './types.ts'

export interface SceneAdapter {
  showMode(mode: RouteMode): void
  resetCamera(mode: RouteMode): void
  getSceneItems?(): StationItem[]
  getViewpoints?(): StationView[]
  setViewpoint?(id: string): void
  getCurrentView?(): { id: string; label: string }
  refitView?(): void
  highlightObject(name: string | null): void
  setGuidanceTarget?(name: string | null): void
  updateGuidance?(elapsedSeconds: number): void
  syncPracticalObjects?(view: PracticalSceneView): void
  projectPracticalObjects?(): ProjectedEntity[]
  onPickEntity?(listener: (entityId: string) => void): () => void
  onHoverEntity?(listener: (event: SceneHover & { label: string }) => void): () => void
  hoverEntity?(entityId: string | null): void
  highlightEntity?(entityId: string | null): void
  focusEntity?(entityId: string): void
  onSceneIntent?(listener: (intent: InSceneIntent) => SceneOutcome): () => void
  sceneFeedback?(result: SceneOutcome): void
  describeSceneControls?(): Array<{ id: string; label: string; enabled: boolean }>
  updatePracticalVisuals?(deltaSeconds: number): void
  dispose(): void
}

export function createSceneAdapter(options: {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  groups: {
    bench: THREE.Group
    r1: THREE.Group
    r2: THREE.Group
    shakeFlask: THREE.Group
    fermenter: THREE.Group
  }
  highlights: ReadonlyMap<string, THREE.Object3D>
  layout?: StationLayout
  practical?: {
    canvas: HTMLCanvasElement
    staticTargets: Array<{ entityId: string; object: THREE.Object3D; label: string }>
    liquids: ReadonlyMap<RouteMode, LiquidTarget>
    assets?: RenderAssets
    devices?: ReadonlyMap<RouteMode, InstrumentRig>
    rotor?: THREE.Object3D
    enzymeRack?: { root: THREE.Group; slots: readonly THREE.Vector3[] }
  }
}): SceneAdapter {
  const { scene, camera, controls, groups, highlights } = options
  const practical = options.practical ? createPracticalScene({ scene, camera, orbit: controls, ...options.practical }) : null
  let mode: RouteMode = 'R1_standard'
  let viewId = 'overview'
  let focusedEntity: string | null = null
  let outline: THREE.BoxHelper | null = null
  let disposed = false
  let guide: THREE.Group | null = null
  let guideTarget: string | null = null
  let guideBaseY = 0
  function clearGuide(): void {
    if (!guide) return
    scene.remove(guide)
    guide.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        materials.forEach(material => material.dispose())
      }
    })
    guide = null
    guideTarget = null
  }
  function setGuidanceTarget(name: string | null): void {
    if (disposed || name === guideTarget) return
    clearGuide()
    const target = name === null ? undefined : highlights.get(name)
    if (!target) return
    const box = new THREE.Box3().setFromObject(target)
    const center = box.getCenter(new THREE.Vector3())
    const scale = name === 'R3_fermenter_group' ? 2 : 1
    guide = new THREE.Group()
    guide.name = 'sop_guidance_arrow'
    guide.userData.targetName = name
    const material = new THREE.MeshBasicMaterial({ color: 0x3a9c7c, depthTest: false })
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.025 * scale, 0.05 * scale, 20), material)
    tip.rotation.x = Math.PI
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * scale, 0.009 * scale, 0.065 * scale, 16), material.clone())
    stem.position.y = 0.045 * scale
    guide.add(tip, stem)
    guideBaseY = box.max.y + 0.12 * scale
    guide.position.set(center.x, guideBaseY, center.z)
    guide.renderOrder = 101
    tip.renderOrder = 101
    stem.renderOrder = 101
    scene.add(guide)
    guideTarget = name
  }
  function clear(): void {
    if (!outline) return
    scene.remove(outline)
    outline.geometry.dispose()
    const materials = Array.isArray(outline.material) ? outline.material : [outline.material]
    materials.forEach(material => material.dispose())
    outline = null
  }
  function showOutline(object: THREE.Object3D): void {
    outline = new THREE.BoxHelper(object, 0xe89919)
    outline.name = 'workbench_highlight'
    outline.material.depthTest = false
    outline.renderOrder = 100
    scene.add(outline)
  }
  function resolveEntity(id: string): THREE.Object3D | null {
    const object = id === 'reagents' ? practical?.objectFor(id) : options.layout?.object(mode, id) ?? practical?.objectFor(id)
    if (!object) return null
    for (let node: THREE.Object3D | null = object; node; node = node.parent) if (!node.visible) return null
    return object
  }
  function frameObjects(objects: THREE.Object3D[]): void {
    if (disposed || !objects.length) return
    const damping = controls.enableDamping
    controls.enableDamping = false
    controls.update()
    const result = fitStationCamera(camera, objects)
    if (result) {
      controls.target.copy(result.target)
      controls.update()
    }
    controls.enableDamping = damping
  }
  function setViewpoint(id: string): void {
    const spec = options.layout?.views(mode).find(v => v.id === id)
    if (!spec) return
    viewId = id
    focusedEntity = null
    frameObjects(spec.entityIds.map(resolveEntity).filter((o): o is THREE.Object3D => o !== null))
  }
  return {
    showMode(nextMode) {
      mode = nextMode
      if (disposed) return
      clear()
      clearGuide()
      groups.r1.visible = mode.startsWith('R1_')
      groups.r2.visible = mode === 'R2_hydrolysis'
      groups.shakeFlask.visible = mode === 'R3_shake_flask'
      groups.fermenter.visible = mode === 'R3_fermenter'
      groups.bench.visible = mode !== 'R3_fermenter'
      options.layout?.applyMode(mode)
      viewId = 'overview'
      focusedEntity = null
      // 共享分析台刻意不纳入本可见性注册表。
    },
    resetCamera(mode) {
      if (disposed) return
      if (options.layout) {
        setViewpoint('overview')
        return
      }
      const damping = controls.enableDamping
      controls.enableDamping = false
      controls.update() // 先消耗残余的旋转/平移/缩放惯性，再重置机位
      if (mode === 'R3_fermenter') {
        controls.target.set(3, 0.7, 0)
        camera.position.set(5, 2.4, 3.2)
        if (practical) {
          controls.target.set(2.9, 0.75, 0.25)
          camera.position.set(4.5, 1.9, 2.6)
        }
      } else {
        controls.target.set(0, 0.75, 0)
        camera.position.set(4, 3, 5)
        if (practical) {
          controls.target.set(0.1, 0.8, 0)
          camera.position.set(1.65, 1.65, 2.1)
        }
      }
      camera.zoom = 1
      camera.updateProjectionMatrix()
      controls.update()
      controls.enableDamping = damping
    },
    highlightObject(name) {
      if (disposed) return
      clear()
      const object = name === null ? undefined : highlights.get(name)
      if (!object) return
      showOutline(object)
    },
    setGuidanceTarget,
    updateGuidance(elapsedSeconds) {
      if (!disposed && guide && Number.isFinite(elapsedSeconds)) guide.position.y = guideBaseY + Math.sin(elapsedSeconds * 3) * 0.022
    },
    onSceneIntent(listener) { return practical?.onSceneIntent(listener) ?? (() => {}) },
    sceneFeedback(result) { practical?.sceneFeedback(result) },
    describeSceneControls() { return practical?.describeSceneControls() ?? [] },
    syncPracticalObjects(view) { if (!disposed) practical?.sync(view) },
    projectPracticalObjects() { return disposed ? [] : practical?.project() ?? [] },
    onPickEntity(listener) { return practical?.onPick(listener) ?? (() => {}) },
    onHoverEntity(listener) { return practical?.onHover(listener) ?? (() => {}) },
    hoverEntity(entityId) { practical?.hoverEntity(entityId) },
    highlightEntity(entityId) {
      clear()
      practical?.setSelected(entityId)
      const object = entityId ? practical?.objectFor(entityId) : null
      if (disposed || !object) return
      showOutline(object)
    },
    getSceneItems() { return options.layout?.items(mode).filter(item => !!resolveEntity(item.id)) ?? [] },
    getViewpoints() { return options.layout?.views(mode) ?? [] },
    setViewpoint,
    getCurrentView() {
      if (focusedEntity) {
        const label = options.layout?.items(mode).find(i => i.id === focusedEntity)?.label ??
          String(practical?.objectFor(focusedEntity)?.userData.label ?? '试剂近景')
        return { id: 'object:' + focusedEntity, label }
      }
      const label = options.layout?.views(mode).find(v => v.id === viewId)?.label ?? '本路线全景'
      return { id: viewId, label }
    },
    refitView() {
      if (focusedEntity) {
        const object = resolveEntity(focusedEntity)
        if (object) frameObjects([object])
      } else setViewpoint(viewId)
    },
    focusEntity(entityId) {
      if (disposed) return
      const object = resolveEntity(entityId)
      if (!object) return
      focusedEntity = entityId
      frameObjects([object])
    },
    updatePracticalVisuals(deltaSeconds) {
      if (!disposed) {
        practical?.update(deltaSeconds)
        outline?.update()
      }
    },
    dispose() {
      clear()
      clearGuide()
      practical?.dispose()
      disposed = true
    },
  }
}
