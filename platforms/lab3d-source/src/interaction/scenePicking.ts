import * as THREE from 'three'

export interface SceneHover { entityId:string|null; clientX:number; clientY:number }
export interface PickTarget { entityId: string; object: THREE.Object3D }
export function objectIsVisible(object: THREE.Object3D): boolean {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) if (!current.visible) return false
  return true
}
export function pointerNdc(canvas:HTMLCanvasElement,x:number,y:number):THREE.Vector2|null{
 const r=canvas.getBoundingClientRect()
 return r.width>0&&r.height>0?new THREE.Vector2((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2):null
}
export function isSelectableHit(hit:THREE.Intersection):boolean{
 if(!objectIsVisible(hit.object))return false
 for(let node:THREE.Object3D|null=hit.object;node;node=node.parent){
  if(node.userData.pickIgnore||node.userData.schematicOnly||node.userData.guidanceOnly&&!node.userData.controlId)return false
 }
 if(hit.object.userData.interactionProxy||/(?:_label|label_|_helper|_hitbox)/i.test(hit.object.name))return false
 if('isMesh' in hit.object&&hit.object.isMesh===true){
  const mesh=hit.object as THREE.Mesh,material=Array.isArray(mesh.material)?mesh.material[hit.face?.materialIndex??0]:mesh.material
  if(!material||!material.visible||!material.colorWrite||material.transparent&&material.opacity<=0)return false
  const outside=material.clippingPlanes?.map(p=>p.distanceToPoint(hit.point)<0)??[]
  if(outside.length&&(material.clipIntersection?outside.every(Boolean):outside.some(Boolean)))return false
 }
 return true
}
export function pickSceneEntity(camera: THREE.Camera, ndc: { x: number; y: number }, targets: readonly PickTarget[]): string | null {
  camera.updateMatrixWorld()
  const visible = targets.filter(t => objectIsVisible(t.object))
  visible.forEach(t => t.object.updateWorldMatrix(true, true))
  const ray = new THREE.Raycaster()
  ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera)
  const ids = new Map(visible.map(t => [t.object, t.entityId]))
  for (const hit of ray.intersectObjects(visible.map(t => t.object), true)) {
    if(!isSelectableHit(hit))continue
    for (let object: THREE.Object3D | null = hit.object; object; object = object.parent) {
      const id = ids.get(object)
      if (id) return id
    }
  }
  return null
}
export function createClickGesture(maxTravel = 5) {
  const pointers = new Map<number, { x: number; y: number; moved: boolean }>()
  let multi = false
  return {
    down(id: number, x: number, y: number, button: number) {
      if (button !== 0) return
      pointers.set(id, { x, y, moved: false })
      if (pointers.size > 1) multi = true
    },
    move(id: number, x: number, y: number) {
      const p = pointers.get(id)
      if (p && Math.hypot(x - p.x, y - p.y) > maxTravel) p.moved = true
    },
    up(id: number, x: number, y: number): boolean {
      const p = pointers.get(id)
      const click = !!p && !p.moved && !multi && Math.hypot(x - p.x, y - p.y) <= maxTravel
      pointers.delete(id)
      if (!pointers.size) multi = false
      return click
    },
    cancel() {
      pointers.clear()
      multi = false
    },
  }
}
export function attachScenePicking(options: {
  canvas: HTMLCanvasElement; camera: THREE.Camera
  getTargets(): readonly PickTarget[]
  onPick(entityId: string): void
  onBlank?():void
  getContextKey?():string
  isBlocked?():boolean
  onHover?(event:SceneHover):void
}): { dispose(): void } {
  const abort = new AbortController(), gesture = createClickGesture()
  const { canvas } = options
  let contextAtDown=''
  let hoverFrame=0
  let pendingHover:PointerEvent|null=null
  let lastHoverAt=0
  const hideHover=()=>{
    pendingHover=null
    if(hoverFrame)cancelAnimationFrame(hoverFrame)
    hoverFrame=0
    options.onHover?.({entityId:null,clientX:0,clientY:0})
  }
  const updateHover=()=>{
    hoverFrame=0
    const e=pendingHover
    if(options.isBlocked?.()||!e||e.buttons!==0||e.pointerType==='touch')return
    const now=performance.now()
    if(now-lastHoverAt<32){
      hoverFrame=requestAnimationFrame(updateHover)
      return
    }
    lastHoverAt=now
    pendingHover=null
    const rect=canvas.getBoundingClientRect()
    if(rect.width<=0||rect.height<=0)return
    const id=pickSceneEntity(options.camera,{x:(e.clientX-rect.left)/rect.width*2-1,y:-(e.clientY-rect.top)/rect.height*2+1},options.getTargets())
    options.onHover?.({entityId:id,clientX:e.clientX,clientY:e.clientY})
  }
  canvas.addEventListener('pointerdown', e => {
    if(options.isBlocked?.()){
      gesture.cancel()
      return
    }
    contextAtDown=options.getContextKey?.()??''
    gesture.down(e.pointerId,e.clientX,e.clientY,e.button)
    hideHover()
  }, { signal: abort.signal, capture: true })
  canvas.addEventListener('pointermove', e => {
    gesture.move(e.pointerId,e.clientX,e.clientY)
    if(options.onHover&&e.buttons===0&&e.pointerType!=='touch'){
      pendingHover=e
      if(!hoverFrame)hoverFrame=requestAnimationFrame(updateHover)
    }
  }, { signal: abort.signal })
  canvas.addEventListener('pointerup', e => {
    if(options.isBlocked?.()||contextAtDown!==(options.getContextKey?.()??'')){
      gesture.cancel()
      return
    }
    if (!gesture.up(e.pointerId, e.clientX, e.clientY) || e.button !== 0) return
    const ndc=pointerNdc(canvas,e.clientX,e.clientY)
    if(!ndc||Math.abs(ndc.x)>1||Math.abs(ndc.y)>1)return
    const id=pickSceneEntity(options.camera,ndc,options.getTargets())
    if (id) options.onPick(id)
    else options.onBlank?.()
  }, { signal: abort.signal, capture: true })
  canvas.addEventListener('pointerleave',hideHover,{signal:abort.signal})
  canvas.addEventListener('pointercancel', () => gesture.cancel(), { signal: abort.signal })
  canvas.addEventListener('lostpointercapture', () => gesture.cancel(), { signal: abort.signal })
  canvas.addEventListener('wheel', () => gesture.cancel(), { passive: true, signal: abort.signal })
  return {
    dispose() {
      abort.abort()
      gesture.cancel()
      hideHover()
    }
  }
}
