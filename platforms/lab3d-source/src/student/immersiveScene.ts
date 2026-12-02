import {consumables as resourceState,cleanTipsUsed,wasteTipsStored,wasteTipSeat,cleanTipCapacity,wasteTipCapacity,tipLength,tipRadius} from './consumables.ts'
import {transportPath,pointOnPath,type Solid} from './objectMotion.ts'
import {pdPourSweeps} from './pourClearance.ts'
import { cameraClearance, safeCameraPath, constrainCamera } from './cameraSafety.ts'
import {microRack,largeRack} from './rackSeating.ts'
import { zhangChoice } from './exploration.ts'
import {createZoneExplorer} from './zoneExplorer.ts'
import {zoneInventory,type LabZone} from './zoneInventory.ts'
import { createChemicalStation } from './chemicalStation.ts'
import { synthesisPlan, acidAnalysis, isChemistry } from './chemistry.ts'
import { cameraViewport } from './hudLayout.ts'
import * as THREE from 'three'
import { refineBenchModels } from './modelDetail.ts'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createLabModels } from '../scene/labModels.ts'
import { createAdaptivePixelRatio } from '../scene/renderQuality.ts'
import { createModelBuilder } from '../scene/modelPrimitives.ts'
import { createProfileLiquid } from '../scene/liquidMesh.ts'
import { objectIsVisible, isSelectableHit } from '../interaction/scenePicking.ts'
import { currentStep } from './session.ts'
import { physical, instruction, adjustmentScale, currentField, fieldValue, sampleIds, transferTarget, acidSecondVialIds, vialIds, reagentName } from './direct.ts'
import { toolSpecs } from './volume.ts'
import type { Intent } from './direct.ts'
import type { LabRoute, RouteSession, ToolId } from './types.ts'
import type { RouteMode } from '../lab/types.ts'

export type CourseBatchAction={id:string;label:string;kind?:string;source?:string;sourceLabel?:string;sourceViewId?:string;sourceFrom?:number;sourceTo?:number;tool?:string;location?:string;fromPosition?:number[];toPosition?:number[];from:number;to:number}
interface Callbacks { intent(value: Intent): boolean; hover(text: string): void }
export function createImmersiveScene(canvas: HTMLCanvasElement, callbacks: Callbacks) {
  // A display:none iframe keeps rAF running and still reports visibilityState 'visible',
  // so the frame element's client boxes are the authoritative hide signal. Animation time
  // (sceneNow) only accumulates while visible, so pausing never jumps on resume.
  let hiddenSince:number|null=document.visibilityState==='hidden'?performance.now():null
  let pausedTotal=0
  let canvasIntersecting=true
  const sceneNow=()=>hiddenSince===null?performance.now()-pausedTotal:hiddenSince-pausedTotal
  const frameHost=window.frameElement
  const sceneHidden=()=>{
    const hidden=document.visibilityState==='hidden'||!canvasIntersecting||!!(frameHost&&frameHost.getClientRects().length===0)
    if(hidden){if(hiddenSince===null)hiddenSince=performance.now()}
    else if(hiddenSince!==null){pausedTotal+=performance.now()-hiddenSince;hiddenSince=null}
    return hidden
  }
  const visibilityObserver=new IntersectionObserver(entries=>{canvasIntersecting=entries[entries.length-1].isIntersecting;sceneHidden()})
  visibilityObserver.observe(canvas)
  const onVisibilityChange=()=>{sceneHidden()}
  document.addEventListener('visibilitychange',onVisibilityChange)
  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const adaptiveQuality=createAdaptivePixelRatio(renderer,Math.min(devicePixelRatio,1.6),()=>Math.min(window.devicePixelRatio,1.6))
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25
  // TASK-124: glass transmission pre-pass at half resolution (same policy as the legacy bench).
  renderer.transmissionResolutionScale = .5
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#dce5e3')
  scene.fog = new THREE.Fog('#dce5e3',9,22)
  const camera = new THREE.PerspectiveCamera(42,1,.005,45)
  const controls = new OrbitControls(camera,canvas)
  controls.enableDamping = true; controls.dampingFactor = .12
  controls.minDistance = .12; controls.maxDistance = 9
  controls.minPolarAngle = .12; controls.maxPolarAngle = Math.PI * .49
  controls.mouseButtons = { LEFT: undefined as unknown as THREE.MOUSE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }
  controls.touches = { ONE: undefined as unknown as THREE.TOUCH, TWO: THREE.TOUCH.DOLLY_PAN }
  scene.add(new THREE.HemisphereLight(0xf2f5ff,0x828895,1.7))
  const sun = new THREE.DirectionalLight(0xfff8ef,2.7)
  sun.position.set(-3,6,3); sun.castShadow=true; sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.1,far:15})
  sun.shadow.normalBias=.002;sun.shadow.bias=-.00012
  scene.add(sun)
  const fill = new THREE.DirectionalLight(0xd5edff,1.1); fill.position.set(4,3,0); scene.add(fill)
  const models=createLabModels(scene), b=createModelBuilder(models.assets), a=models.assets
  const roots = new Map<string,THREE.Object3D>(), parts = new Map<string,THREE.Object3D>()
  const home = new Map<string,THREE.Vector3>(), toolTips = new Map<string,THREE.Object3D>(), toolLiquid=new Map<string,THREE.Mesh>()
  const solventLiquids:Array<ReturnType<typeof createProfileLiquid>>=[]
  const fluids = new Map<string,ReturnType<typeof createProfileLiquid>>()
  const labels: Array<{mesh:THREE.Mesh;canvas:HTMLCanvasElement;texture:THREE.CanvasTexture;key:string;value:string}>=[]
  const disposables: THREE.Object3D[]=[]
  let route: LabRoute | null=null, session: RouteSession | null=null, lastFocus='', disposed=false, frame=0
  let cameraFlight: { from:THREE.Vector3;to:THREE.Vector3;fromTarget:THREE.Vector3;target:THREE.Vector3;start:number;path:THREE.Vector3[] } | null=null
  let actionAnimation:null|{obj:THREE.Object3D;fromPosition:THREE.Vector3;toPosition:THREE.Vector3;fromRotation:THREE.Euler;toRotation:THREE.Euler;start:number;duration:number;kind:string;targetId?:string;stepId:string;settling?:boolean;pourAfter?:boolean;motionPath?:THREE.Vector3[];fallingTip?:THREE.Object3D;releasePoint?:THREE.Vector3;tool?:THREE.Object3D;toolBase?:THREE.Vector3;aspirating?:boolean;fluidFrom:Array<[string,number]>;fluidTo:Array<[string,number]>}=null
  let panelMotion:{kind:string;start:number}|null=null
  let cameraHoldUntil=0, cameraDeferred=false, previouslyRunning=false
  let lastCommonFrame='',commonFrameCount=0,commonFramingActive=false
  let resizePending=false
  let presentationVersion=0, forceRebuild=false
  let pendingZone:string|null=null
  let procedureToken=0
  let procedureRunning=false, stopProcedure=false
  let pourStartFraction=0
  let highlighted:THREE.Object3D|null=null
  const highlightMaterials=new Map<THREE.Material,{emissive:THREE.Color;intensity:number}>()
  let automaticBusy=false
  let blenderLoaded=false,lastIntent:unknown=null
  const tipSlots:THREE.Object3D[]=[],usedTips:THREE.Object3D[]=[]
  const resultPause=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?0:1000
  const isPipetteButton=(id:string)=>id.includes(':plunger')
  const isGlassButton=(id:string)=>id.endsWith('-aspirate')||id.endsWith('-dispense')
  const holdDuration=(id:string)=>isGlassButton(id)?1000:300
  function pressPipetteButton(button:THREE.Object3D,amount:number){
    if(isGlassButton(button.userData.directId))button.position.z=button.userData.restZ-.003*amount
    else button.position.y=button.userData.restY-.004*amount
  }
  const smooth=(t:number)=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t)}
  const reg=(id:string,object:THREE.Object3D,label:string,movable=false) => {
    object.userData.directId=id;object.userData.directLabel=label;object.userData.movable=movable
    parts.set(id,object); return object
  }
  const root=(id:string,object:THREE.Object3D,label:string,movable=false) => {
    scene.attach(object);reg(id,object,label,movable);roots.set(id,object);home.set(id,object.position.clone());return object
  }
  function box(parent:THREE.Object3D,name:string,w:number,h:number,d:number,x:number,y:number,z:number,color:number) {
    const m=b.box(name,w,h,d,x,y,z,a.plastic(color));parent.add(m);return m
  }
  function screen(parent:THREE.Object3D,key:string,w:number,h:number,pos:THREE.Vector3) {
    const previous=labels.findIndex(item=>item.key===key)
    if(previous>=0){const old=labels.splice(previous,1)[0];old.mesh.removeFromParent();old.texture.dispose();old.mesh.geometry.dispose();(old.mesh.material as THREE.Material).dispose()}
    const cv=document.createElement('canvas');cv.width=768;cv.height=256
    const texture=new THREE.CanvasTexture(cv);texture.colorSpace=THREE.SRGBColorSpace
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}))
    mesh.position.copy(pos);parent.add(mesh);labels.push({mesh,canvas:cv,texture,key,value:''});return mesh
  }
  function textFor(key:string,text:string) {
    const item=labels.find(l=>l.key===key);if(!item||item.value===text)return
    item.value=text;const ctx=item.canvas.getContext('2d')!
    ctx.fillStyle=key.includes('label')?'#f5f0df':'#102e2d';ctx.fillRect(0,0,768,256)
    ctx.fillStyle=key.includes('label')?'#284343':'#b7f5da';ctx.textAlign='center'
    const lines=text.split('\n');lines.forEach((line,i)=>{ctx.font=(i===0?'bold 48':'32')+'px sans-serif';ctx.fillText(line,384,68+i*64,730)})
    item.texture.needsUpdate=true
  }
  function control(parent:THREE.Object3D,id:string,label:string,pos:THREE.Vector3,r=.015) {
    const knob=new THREE.Mesh(new THREE.CylinderGeometry(r,r,.014,32),a.metal(0x315d59));knob.name=id+'-control'
    knob.rotation.x=Math.PI/2;knob.position.copy(pos);parent.add(knob);reg(id,knob,label)
    const tick=box(knob,id+'-mark',.002,.015,.002,0,.008,r*.6,0xc8f0d9);tick.userData.guidanceOnly=true
    return knob
  }
  function cap(id:string,object:THREE.Object3D) {
    let chosen:THREE.Object3D|undefined
    object.traverse(child=>{if(!chosen && /_cap_hinge$|_cap$|_cloth_stop$/.test(child.name)) chosen=child})
    if(!chosen) { const top=new THREE.Box3().setFromObject(object).max.y-object.getWorldPosition(new THREE.Vector3()).y
      chosen=b.cylinder(id+'-cap',.012,.008,a.plastic(0x7fa49b));chosen.position.y=top;object.add(chosen) }
    chosen.userData.closedPosition??=chosen.position.clone();chosen.userData.closedRotation??=chosen.rotation.clone()
    chosen.userData.owner=object;reg(id+':cap',chosen,'开合容器盖');return chosen
  }
  const mounts=new Map<string,{owner:THREE.Object3D;point:THREE.Vector3;floor:number}>()
  function mount(id:string,owner:THREE.Object3D,x:number,y:number,z:number,floor:number){mounts.set(id,{owner,point:new THREE.Vector3(x,y,z),floor})}
  function mountWorld(id:string){const m=mounts.get(id);if(!m)return null;m.owner.updateWorldMatrix(true,false);return m.owner.localToWorld(m.point.clone())}
  function mountObject(obj:THREE.Object3D,id:string){const m=mounts.get(id);if(!m)return false;obj.position.copy(m.owner.localToWorld(new THREE.Vector3(m.point.x,m.floor,m.point.z)));obj.userData.seat=id;return true}
  function clearSeat(obj:THREE.Object3D){delete obj.userData.seat}
  function wasteBin(parent:THREE.Object3D,name:string,w:number,h:number,d:number,color:number){
    const wall=.004
    box(parent,name+'-bottom',w,wall,d,0,wall/2,0,color)
    for(const x of [-w/2+wall/2,w/2-wall/2])box(parent,name+'-side',wall,h,d,x,h/2,0,color)
    for(const z of [-d/2+wall/2,d/2-wall/2])box(parent,name+'-end',w-2*wall,h,wall,0,h/2,z,color)
    parent.userData.bin={width:w,height:h,depth:d,floor:wall,wall}
  }
  function station(id:string,label:string,x:number,z:number,width=.3) {
    const g=b.group('direct_'+id,scene);g.position.set(x,.79,z)
    box(g,id+'-case',width,.14,.24,0,.07,0,0xc9d9d5)
    box(g,id+'-foot',width-.01,.016,.23,0,.009,0,0x334f4d)
    const slot=b.holePlate(id+'-slot',width-.04,.18,[{x:0,z:0,radius:.025}]);slot.position.y=.147;slot.userData.guidanceOnly=true;g.add(slot)
    const well=b.cylinder(id+'-well-bottom',.024,.005,a.plastic(0x355650));well.position.y=.143;g.add(well);reg(id+':slot',well,label+'装载孔位承托面')
    const lid=b.group(id+'-lid-hinge',g);lid.position.set(0,.165,-.12);box(lid,id+'-cover',width,.015,.24,0,0,.12,0x93b8b3);lid.userData.hinged=true;reg(id+':lid',lid,label+'上盖');lid.userData.closedPosition=lid.position.clone()
    root(id,g,label)
    screen(g,id+':display',width*.63,.045,new THREE.Vector3(-.026,.07,.123))
    control(g,id+':start','按住启动／操作',new THREE.Vector3(width*.38,.065,.132),.018)
    textFor(id+':display',label+'\n待机')
    return g
  }
  // Permanent room and storage; all work surfaces remain in place throughout a route.
  const room=b.group('laboratory-room',scene);disposables.push(room)
  box(room,'floor',12,.08,10,1,-.06,0,0x9bafa9)
  box(room,'back-wall',12,3,.10,1,1.5,-2,0xe1e9e4)
  box(room,'left-wall',.10,3,6,-3,1.5,1,0xd9e2df)
  for(let x=-2.7;x<6;x+=.6) box(room,'floor-seam',.003,.001,8,x,-.018,1,0x899e98)
  for(let z=-1.5;z<5;z+=.6) box(room,'floor-seam',9,.001,.003,1,-.017,z,0x899e98)
  for(const x of [-1.9,-.5,1.1,2.6,4.1]) {
    box(room,'wall-cabinet',1.2,.65,.35,x,1.95,-1.76,0xb7ceca)
    box(room,'cabinet-split',.004,.59,.007,x,1.95,-1.58,0x64847e)
    for(const dx of [-.07,.07]) box(room,'handle',.012,.14,.018,x+dx,1.93,-1.56,0x456a63)
  }
  box(room,'window-frame',1.9,1.2,.05,-2.91,1.65,.5,0xe7eeeb).rotation.y=Math.PI/2
  const windowGlass=box(room,'window',1.7,1.05,.02,-2.87,1.65,.5,0xb9dfe4);windowGlass.rotation.y=Math.PI/2
  for(const x of [-.7,1.1,3]) {
    box(room,'ceiling-light',1.15,.035,.2,x,2.85,-.3,0xfaf8dc)
    const light=new THREE.PointLight(0xe9fff5,2,5,2);light.position.set(x,2.5,-.3);scene.add(light)
  }
  // A continuous secondary bench for preparation and analysis.
  box(room,'secondary-bench',3.5,.06,.9,2.45,.755,.0,0x405d5d)
  for(const x of [.9,2.4,4]) {
    box(room,'base-cabinet',.84,.70,.76,x,.36,0,0xc3d7d0)
    for(const y of [.25,.49,.67]) box(room,'drawer-handle',.21,.014,.018,x,y,.39,0x577971)
  }
  const wallSign=screen(room,'room-label',1.45,.35,new THREE.Vector3(1.3,1.4,-1.93));textFor('room-label','FLAVOGLYCOLAB\n糖基化与生物转化实验室')
  wallSign.userData.guidanceOnly=true
  // Blender-authored room detail is optional during loading, never required for business state.
  new GLTFLoader().load(import.meta.env.BASE_URL+'models/laboratory-detail.glb',gltf=>{
    if(disposed)return
    scene.add(gltf.scene);disposables.push(gltf.scene);blenderLoaded=true
  },undefined,()=>{})
  const chemicalStation=createChemicalStation()
  chemicalStation.group.position.set(-1.8,.50,1.58)
  scene.add(chemicalStation.group)
  chemicalStation.group.updateMatrixWorld(true)
  const hoodLight=new THREE.PointLight(0xe2fff0,.55,1.3)
  hoodLight.position.set(.07,.98,.12);chemicalStation.group.add(hoodLight)
  for(const {id,object,label,movable,floor} of chemicalStation.parts){
    if(movable){root(id,object,label,true);object.userData.pickPoint=new THREE.Vector3(0,id==='chem:flask'?0:id==='chem:product'?.035:id==='chem:crystal-dish'?.009:id==='chem:nmr:prep'||id==='reagent:cd3od'?.030:id==='chem:fraction:product'?.032:id.startsWith('chem:feed:')?.035:id==='chem:pd:waste-lid'?0:id==='chem:pd:funnel'?-.014:id==='chem:pd:receiver'?.045:id.startsWith('chem:pd:')?.038:.103,0)}
    else reg(id,object,label)
    if(movable&&(id.startsWith('chem:tube:')||id==='chem:product'||id==='chem:nmr:prep'||id==='reagent:cd3od'))cap(id,object)
    if(floor!==undefined){
      const owner=object.parent!
      mount(id,owner,object.position.x,object.position.y+(['chem:heat-seat','chem:stir-seat'].includes(id)?.055:0),object.position.z,object.position.y+floor)
    }
  }
  chemicalStation.group.visible=false
  const chemistryActive=()=>!!route&&isChemistry(route.id)
  const common=models.assemblies.common
  common.bench.attach(common.sampleRack);common.sampleRack.position.set(.40,.785,.36)
  root('rack',common.sampleRack,'样品管架')
  const courseRackHoles=Array.from({length:20},(_,i)=>({x:-.09+(i%5)*.045,z:-.060+Math.floor(i/5)*.040,radius:.010}))
  for(const child of [...common.sampleRack.children])if(/bores|rim|well-number/.test(child.name)||child instanceof THREE.Mesh&&child.geometry instanceof THREE.TorusGeometry)child.removeFromParent()
  common.sampleRack.userData.holes=courseRackHoles
  for(const y of [.020,.040]){const plate=b.holePlate('course-rack-drilled-'+y,.25,.19,courseRackHoles);plate.position.y=y;common.sampleRack.add(plate)}
  for(const [i,h] of courseRackHoles.entries())mount('rack:'+i,common.sampleRack,h.x,.048,h.z,.009)
  common.reagentTray.visible=false
  common.tips.position.set(-.30,.79,.25);root('tipbox',common.tips,'洁净枪头盒')
  const openTipLid=common.tips.getObjectByName('tip_box_lid');if(openTipLid){openTipLid.position.set(0,.12,-.10);openTipLid.rotation.x=-1.4}
  root('ice',common.ice,'酶液冰盒')
  for(const index of courseRackHoles.keys()){
    const seat=common.sampleRack.userData.holes[index]
    const marker=b.cylinder('rack-seat-'+index,.008,.003,a.plastic(0x52766c))
    marker.position.set(seat.x,.012,seat.z);common.sampleRack.add(marker);reg('rack:'+index,marker,'离心管架 '+(index+1)+' 号位')
  }
  const rack=b.group('enzyme-work-rack',scene);rack.position.set(-.16,.79,.08);const enzymePlate=b.holePlate('enzyme-rest-bores',.12,.09,[{x:-.035,z:0,radius:.012},{x:.035,z:0,radius:.012}]);enzymePlate.position.y=.033;rack.add(enzymePlate);box(rack,'enzyme-foot',.12,.006,.09,0,.003,0,0xb6ccd4);for(const x of [-.052,.052])box(rack,'enzyme-post',.008,.03,.07,x,.018,0,0x87a9b9);root('enzyme-rest',rack,'取酶操作架');mount('enzyme-rest:0',rack,-.035,.041,0,.006);mount('enzyme-rest:1',rack,.035,.041,0,.006)
  const reactionHome=b.group('reaction-home',scene);reactionHome.position.set(.02,.79,.20);root('reaction-home',reactionHome,'反应容器支座')
  box(room,'waste-side-shelf',.25,.035,.24,-.97,.76,.20,0x405d5d)
  const waste=b.group('used-tip-waste',scene);waste.position.set(-.98,.78,.20)
  wasteBin(waste,'used-tip-bin',.14,.10,.13,0xd9b96f)
  root('waste',waste,'废弃枪头盒');screen(waste,'waste-label',.13,.04,new THREE.Vector3(0,.05,.067));textFor('waste-label','废弃耗材')
  common.pipette.position.set(-.65,.79,.22);root('tool-rack',common.pipette,'微量移液枪支架')
  for(const [index,id] of (['P20','P200'] as ToolId[]).entries()) {
    const obj=common.pipette.getObjectByName('pipette_'+(index+1))!
    root('tool:'+id,obj,toolSpecs[id].label,true);obj.scale.setScalar(1)
    const plunger=obj.getObjectByName('pipette_thumb_button_'+index)!
    reg('tool:'+id+':plunger',plunger,'按住并释放柱塞');plunger.userData.restY=plunger.position.y
    control(obj,'tool:'+id+':dial','调量旋钮',new THREE.Vector3(.012,.145,.008),.006)
    const display=screen(obj,'tool:'+id+':display',.020,.018,new THREE.Vector3(0,.113,.016));display.userData.guidanceOnly=true
    // Replace the legacy body with a Blender-authored, dimensioned instrument.
    const legacy=[...obj.children].filter(child=>child!==plunger&&child!==display&&!child.userData.directId)
    new GLTFLoader().load(import.meta.env.BASE_URL+'models/micropipette.glb',gltf=>{
      if(disposed)return
      for(const child of legacy)child.visible=false
      obj.add(gltf.scene)
      const body=gltf.scene.getObjectByName('body')
      if(body)body.userData.directLabel=toolSpecs[id].label
    },undefined,()=>{})
    const ejector=b.cylinder('ejector-sleeve-'+id,.0058,.027,a.metal(0xb0b9b8));ejector.position.set(0,.018,0);obj.add(ejector);obj.userData.ejector=ejector
    const tip=new THREE.Mesh(new THREE.CylinderGeometry(tipRadius,.0007,tipLength,24),a.readableShell('polypropylene'))
    tip.position.y=-.018;obj.add(tip);toolTips.set(id,tip)
    const liquid=new THREE.Mesh(new THREE.CylinderGeometry(.0025,.0005,.028,20),a.plastic(0xdbb84c));liquid.position.y=-.017;obj.add(liquid);toolLiquid.set(id,liquid)
  }
  for(const name of ['tips_0','tips_1']){const old=common.tips.getObjectByName(name);if(old)old.visible=false}
  for(let i=0;i<24;i++){
    const seated=new THREE.Mesh(new THREE.CylinderGeometry(tipRadius,.0007,tipLength,24),a.readableShell('polypropylene'))
    seated.position.set(-.09+(i%6)*.036,.047,-.05+Math.floor(i/6)*.033);common.tips.add(seated);tipSlots.push(seated)
  }
  for(let i=0;i<wasteTipCapacity;i++){
    const discarded=new THREE.Mesh(new THREE.CylinderGeometry(tipRadius,.0007,tipLength,24),a.readableShell('polypropylene'));discarded.position.fromArray(wasteTipSeat(i));discarded.rotation.z=Math.PI/2;discarded.visible=false;waste.add(discarded);usedTips.push(discarded)
  }
  const oldGlass=common.bench.getObjectByName('graduated_pipette_rack')!;oldGlass.visible=true;oldGlass.position.set(-.78,.775,-.28)
  for(const child of [...oldGlass.children])if(/^graduated_pipette_(5ml|10ml|band)/.test(child.name))child.removeFromParent()
  root('glass-tool-rack',oldGlass,'刻度移液管独立支架')
  for(const [index,id] of (['P5','P10'] as ToolId[]).entries()) {
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.013,.002,8,24),a.plastic(0x527a70));ring.rotation.x=Math.PI/2;ring.position.set(-.035+index*.07,.016,0);ring.userData.guidanceOnly=true;oldGlass.add(ring)
    const seat=b.cylinder('glass-rack-seat-'+id,.011,.004,a.plastic(0x527a70));seat.position.set(-.035+index*.07,.014,0);oldGlass.add(seat);reg('glass-tool-rack:'+id,seat,id+'独立归架孔位')
  }
  for(const [index,id] of (['P5','P10'] as ToolId[]).entries()) {
    const obj=b.group('direct-'+id,scene);obj.position.set(-.815+index*.07,.82,-.28)
    const tube=b.cylinder(id+'-tube',.005,.23,a.readableShell('glass'));tube.position.y=.12;obj.add(tube)
    // Controls follow the two-trigger layout in the Eppendorf Easypet 3 operating manual.
    // The glass barrel follows the marked scale of the DWK KIMBLE serological pipettes.
    const aid=b.group('pipette-controller-'+id,obj);aid.position.y=.265
    box(aid,'controller-body',.046,.066,.060,0,.025,0,0xe8f0ed)
    box(aid,'controller-head',.042,.040,.038,0,.058,-.010,0xd9e8e1)
    box(aid,'controller-grip',.030,.072,.034,0,-.006,-.030,0x486c67)
    const collar=b.cylinder('controller-pipette-collar',.010,.018,a.plastic(0x547f75));collar.position.y=-.020;aid.add(collar)
    const aspirate=box(aid,'aspirate-trigger',.023,.014,.005,0,.040,.031,0x4f9881)
    const dispense=box(aid,'dispense-trigger',.023,.014,.005,0,.020,.031,0x77b4a0)
    reg('tool:'+id+':plunger-aspirate',aspirate,'助吸器 · 吸液键');aspirate.userData.restZ=aspirate.position.z
    reg('tool:'+id+':plunger-dispense',dispense,'助吸器 · 排液键');dispense.userData.restZ=dispense.position.z
    const divisions=id==='P5'?50:100
    for(let n=0;n<=divisions;n++)box(obj,'graduation',n%10===0?.012:.007,.0005,.001,0,.025+n*.20/divisions,.0055,0x31534d)
    const glassTip=new THREE.Mesh(new THREE.CylinderGeometry(.005,.0009,.018,24),a.readableShell('glass'));glassTip.position.y=0;obj.add(glassTip)
    const scaleCanvas=document.createElement('canvas')
    scaleCanvas.width=128;scaleCanvas.height=1024
    const scaleInk=scaleCanvas.getContext('2d')!
    scaleInk.font='bold 42px sans-serif';scaleInk.fillStyle='#244941';scaleInk.textAlign='left';scaleInk.textBaseline='middle'
    const capacity=toolSpecs[id].maxUl/1000
    for(let mark=0;mark<=capacity;mark++)scaleInk.fillText(String(mark),3,34+(1-mark/capacity)*956)
    const scaleTexture=new THREE.CanvasTexture(scaleCanvas);scaleTexture.colorSpace=THREE.SRGBColorSpace
    const scaleLabel=new THREE.Mesh(new THREE.PlaneGeometry(.014,.214),new THREE.MeshBasicMaterial({map:scaleTexture,transparent:true,depthWrite:false}))
    scaleLabel.position.set(.009,.125,.0058);scaleLabel.userData.guidanceOnly=true;obj.add(scaleLabel)
    const liquidProfile=[new THREE.Vector2(0,-.1),new THREE.Vector2(.0037,-.1),new THREE.Vector2(.0037,.101),new THREE.Vector2(.0026,.1004),new THREE.Vector2(.0013,.1001),new THREE.Vector2(0,.1)]
    const liquid=new THREE.Mesh(new THREE.LatheGeometry(liquidProfile,32),a.plastic(0xd8bf65));obj.add(liquid);toolLiquid.set(id,liquid)
    root('tool:'+id,obj,toolSpecs[id].label,true)
  }
  const vortex=station('vortex','涡旋混匀器',.52,-.08,.22)
  vortex.getObjectByName('vortex-slot')?.removeFromParent()
  vortex.getObjectByName('vortex-foot')?.removeFromParent()
  const vortexScreen=labels.find(l=>l.key==='vortex:display');if(vortexScreen)vortexScreen.mesh.visible=false
  parts.get('vortex:start')!.position.set(.05,.04,.075);parts.get('vortex:start')!.userData.directLabel='速度/触压模式旋钮（本步已预设）'
  screen(vortex,'vortex:mode',.145,.038,new THREE.Vector3(-.020,.083,.123));textFor('vortex:mode','TOUCH · 触压模式\n按住样品管才混匀')
  const cup=b.cylinder('vortex-cup',.035,.022,b.rubber());cup.position.y=.17;vortex.add(cup);mount('vortex',cup,0,.011,0,.011)
  for(const id of ['vortex:slot','vortex:lid']){parts.get(id)?.removeFromParent();parts.delete(id)}
  const centrifuge=station('centrifuge','微量离心机',.52,-.08,.36)
  // Opposing microtube seats keep the rotor balanced.
  const rotor=b.group('centrifuge-rotor',centrifuge);rotor.position.y=.145
  const rotorSeats=Array.from({length:8},(_,i)=>({x:Math.sin(i*Math.PI/4)*.08,z:Math.cos(i*Math.PI/4)*.08,radius:.010}))
  const rotorPlate=b.holePlate('centrifuge-rotor-drilled',.24,.24,rotorSeats,true);rotorPlate.position.y=.020;rotor.add(rotorPlate)
  rotorSeats.forEach(({x,z},i)=>{
    const hole=b.cylinder('rotor-hole-bottom',.009,.004,b.rubber());hole.position.set(x,-.006,z);rotor.add(hole)
    reg('centrifuge:slot:'+i,hole,'转子孔位 '+(i+1));mount('centrifuge:slot:'+i,rotor,x,.024,z,-.004)
  })
  const centrifugeLid=parts.get('centrifuge:lid')!
  centrifugeLid.userData.closedPosition=centrifugeLid.position.clone().setY(.209)
  control(centrifuge,'centrifuge:rcf','离心力旋钮',new THREE.Vector3(-.12,.115,.13),.013)
  control(centrifuge,'centrifuge:duration','离心时间旋钮',new THREE.Vector3(-.075,.115,.13),.013)
  const extraCentrifuges:Array<{root:THREE.Object3D;rotor:THREE.Object3D;lid:THREE.Object3D}>=[]
  function centrifugeCapacity(count:number){
    const needed=Math.ceil(count/8)-1
    while(extraCentrifuges.length<needed){
      const bank=extraCentrifuges.length+1,copy=centrifuge.clone(true)
      copy.position.copy(centrifuge.position).add(new THREE.Vector3(.97*bank,0,0))
      scene.add(copy);reg('centrifuge:bank:'+bank,copy,'并行离心机 '+(bank+1));roots.set('centrifuge:bank:'+bank,copy)
      const spinning=copy.getObjectByName('centrifuge-rotor')!
      const lid=copy.getObjectByName(parts.get('centrifuge:lid')!.name)!
      extraCentrifuges.push({root:copy,rotor:spinning,lid})
      rotorSeats.forEach(({x,z},index)=>{
        const marker=b.cylinder('batch-rotor-bottom-'+bank+'-'+index,.009,.004,b.rubber())
        marker.position.set(x,-.006,z);spinning.add(marker)
        reg('centrifuge:slot:'+(bank*8+index),marker,'第 '+(bank+1)+' 台离心机 '+(index+1)+' 号孔')
        mount('centrifuge:slot:'+(bank*8+index),spinning,x,.024,z,-.004)
      })
    }
    extraCentrifuges.forEach((entry,index)=>entry.root.visible=index<needed)
  }
  const dryer=station('dryer','冻干机',.52,-.08,.36)
  const dome=new THREE.Mesh(new THREE.CylinderGeometry(.10,.12,.18,32),b.acrylic());dome.position.y=.25;dryer.add(dome);parts.get('dryer:lid')?.removeFromParent();reg('dryer:lid',dome,'冻干腔透明盖');dome.userData.closedPosition=dome.position.clone()
  const quench=station('quench','干式恒温器',.52,-.08,.28)
  parts.get('quench:slot')?.removeFromParent();parts.delete('quench:slot')
  const quenchSeat=b.cylinder('quench-pullout-seat',.024,.006,a.plastic(0x355650));quenchSeat.position.set(0,.143,.24);quench.add(quenchSeat);reg('quench:slot',quenchSeat,'干式恒温器样品孔');mount('quench:slot',quenchSeat,0,.040,0,.004)
  const quenchCarrier=b.holePlate('quench-carrier-bore',.09,.09,[{x:0,z:0,radius:.012}]);quenchCarrier.scale.z=4;quenchCarrier.position.y=.008;quenchSeat.add(quenchCarrier);for(const x of [-.04,.04])box(quenchSeat,'carrier-leg',.006,.033,.09,x,.015,0,0x8e9ca5)
  parts.get('quench:lid')!.userData.hinged=false;parts.get('quench:lid')!.userData.liftCover=true;parts.get('quench:lid')!.position.y=.220;parts.get('quench:lid')!.userData.closedPosition=parts.get('quench:lid')!.position.clone()
  const dryCover=parts.get('quench:lid')!
  for(const child of [...dryCover.children])child.removeFromParent()
  const coverTop=box(dryCover,'dry-block-cover-top',.18,.006,.17,0,0,.12,0xcddfe8);coverTop.material=b.acrylic()
  for(const x of [-.087,.087]){const wall=box(dryCover,'dry-block-cover-side',.006,.09,.17,x,-.045,.12,0xcddfe8);wall.material=b.acrylic()}
  box(dryCover,'dry-block-cover-handle',.05,.015,.014,0,.011,.12,0x3565ad)
  control(quench,'quench:temperature','终止温度旋钮',new THREE.Vector3(-.10,.115,.132),.012)
  control(quench,'quench:duration','终止时间旋钮',new THREE.Vector3(-.055,.115,.132),.012)
  const filter=b.group('syringe-filtration',scene);filter.position.set(.84,.79,.27);root('filter',filter,'注射器过滤')
  const filterWaste=b.group('analysis-consumable-waste',scene);filterWaste.position.set(1.08,.79,.03);wasteBin(filterWaste,'filter-bin',.17,.12,.12,0xc4ac79);root('filter-waste',filterWaste,'分析区用过的注射器／滤器回收盒')
  const consumables=b.group('filter-consumables-tray',scene);consumables.position.set(.84,.79,.42);box(consumables,'sterile-filter-tray',.25,.006,.045,0,.003,0,0xe1e9e0);root('filter:consumables',consumables,'洁净针式滤器托盘')
  const filterStand=box(filter,'syringe-support-base',.13,.008,.12,0,.004,0,0x5d7770);filterStand.userData.guidanceOnly=true
  box(filter,'support-post',.007,.24,.007,-.055,.12,0,0xa9b6b5)
  box(filter,'support-clamp',.07,.008,.015,-.025,.19,0,0xa9b6b5)
  const syringe=b.cylinder('filter-syringe',.009,.12,a.readableShell('polypropylene'));syringe.position.set(0,.15,0);filter.add(syringe)
  const filterDisk=b.cylinder('filter-luer-coupling',.005,.002,a.plastic(0xe2e2ce));filterDisk.geometry=new THREE.CylinderGeometry(.005,.005,.002,32,1,true);filterDisk.position.set(0,.08,0);filter.add(filterDisk)
  parts.get('filter:slot')?.removeFromParent();parts.delete('filter:slot');reg('filter:slot',filterDisk,'滤膜装配承托点')
  const piston=b.cylinder('syringe-piston',.014,.006,a.plastic(0x5c9389));piston.position.set(0,.23,0);piston.userData.pickBodyHeight=.001;filter.add(piston)
  parts.get('filter:lid')?.removeFromParent();parts.delete('filter:lid')
  reg('filter:start',piston,'按住注射器活塞，压滤样品')
  const pistonRod=b.cylinder('piston-rod',.003,.14,a.plastic(0xcedbd6));pistonRod.position.y=-.07;piston.add(pistonRod)
  const syringeLiquid=b.cylinder('syringe-liquid',.007,.10,a.plastic(0xd7bd65));syringeLiquid.position.y=.145;filter.add(syringeLiquid)
  const receiver=b.cylinder('filtrate-receiver-seat',.014,.003,a.plastic(0x527a70));receiver.position.y=.013;filter.add(receiver);reg('filter:receiver',receiver,'滤液接收瓶位');mount('filter:receiver',filter,0,.015,0,.015)
  const filterStream=b.cylinder('filtrate-stream',.001,1,a.plastic(0xd7bd65));filterStream.position.y=.068;filter.add(filterStream);filterStream.visible=false
  models.assemblies.r2.filter.visible=false;models.assemblies.r2.heaterBlock.visible=false
  models.assemblies.analysis.prep.visible=false;models.assemblies.analysis.quench.visible=false
  models.assemblies.analysis.hplc.visible=false
  const hplc=b.group('modular-bench-hplc',scene);hplc.position.set(1.55,.79,.12);root('hplc',hplc,'模块化 HPLC 与抽屉式自动进样器')
  for(const x of [-.175,.175])box(hplc,'sampler-side',.025,.18,.32,x,.09,0,0xc5d2ce)
  box(hplc,'sampler-back',.36,.18,.02,0,.09,-.15,0x425e58)
  box(hplc,'sampler-roof',.38,.018,.32,0,.18,0,0xc5d2ce)
  for(let i=0;i<2;i++){box(hplc,'lc-module',.38,.105,.32,0,.245+i*.12,0,0xc5d2ce);box(hplc,'module-indicator',.07,.012,.003,-.11,.25+i*.12,.162,0x3a7e70)}
  for(const [i,title] of ['输液泵','柱箱 / UV 检测器'].entries()){screen(hplc,'hplc:module-'+i,.23,.042,new THREE.Vector3(.015,.245+i*.12,.164));textFor('hplc:module-'+i,title)}
  box(hplc,'solvent-tray',.38,.015,.32,0,.43,0,0xa2bdb3)
  for(let i=0;i<2;i++){const bottle=b.vessel('mobile-phase-'+i,'bottle',.03,.11,'',false,{appearance:'glass',closure:'screw',clarity:true});bottle.group.position.set(-.09+i*.18,.44,0);hplc.add(bottle.group);const liquid=createProfileLiquid({profile:bottle.profile,assets:a,key:'mobile-phase-'+i,color:0xa9c5ce});liquid.setFraction(.55);bottle.group.add(liquid.anchor);solventLiquids.push(liquid);const start=new THREE.Vector3(-.09+i*.18,.56,0);hplc.add(b.pipe('solvent-line-'+i,new THREE.CubicBezierCurve3(start,start.clone().add(new THREE.Vector3(0,.05,.07)),new THREE.Vector3(-.17,.40,.18),new THREE.Vector3(-.12+i*.02,.25,.17)),.0009,a.plastic(0xd6e3df),24))}
  // Keep manufacturer's model and add an accessible sampler and terminal at bench height.
  const tray=b.group('autosampler-tray',scene);tray.position.set(1.55,.82,.17);const samplerHoles=Array.from({length:24},(_,i)=>({x:-.10+(i%6)*.04,z:-.06+Math.floor(i/6)*.04,radius:.0067}));const samplerPlate=b.holePlate('autosampler-wells',.27,.20,samplerHoles);samplerPlate.position.y=.025;tray.add(samplerPlate);box(tray,'autosampler-bottom',.27,.006,.20,0,.003,0,0x576977);for(const x of [-.13,.13])box(tray,'autosampler-wall',.006,.025,.20,x,.014,0,0x8095a0);root('hplc:tray',tray,'自动进样盘');for(const [i,h]of samplerHoles.entries())mount('sampler:'+i,tray,h.x,.033,h.z,.006)
  const hplcLid=box(scene,'autosampler-drawer-front',.32,.12,.015,1.55,.87,.28,0xb4cbc3);root('hplc:lid',hplcLid,'进样器盖')
  hplcLid.userData.closedPosition=hplcLid.position.clone();hplcLid.userData.drawer=true
  for(let i=0;i<24;i++){const hole=new THREE.Mesh(new THREE.TorusGeometry(.0105,.001,8,20),a.plastic(0x293c3b));hole.rotation.x=Math.PI/2;hole.position.set(-.10+(i%6)*.04,.034,-.06+Math.floor(i/6)*.04);tray.add(hole)}
  const samplerNeedle=b.cylinder('autosampler-needle',.001,.075,a.metal());samplerNeedle.position.set(1.55,1.02,.16);scene.add(samplerNeedle)
  const terminal=b.group('hplc-terminal',scene);terminal.position.set(1.94,.79,.26)
  box(terminal,'terminal-foot',.36,.025,.12,0,.0125,.015,0x38584f);box(terminal,'terminal-neck',.045,.055,.028,0,.05,0,0x38584f)
  box(terminal,'terminal-case',.36,.23,.04,0,.15,0,0x294d49)
  const hScreen=screen(terminal,'hplc:display',.33,.19,new THREE.Vector3(0,.15,.023));reg('hplc:screen',hScreen,'查看 HPLC 示意结果')
  box(terminal,'terminal-keyboard',.30,.008,.09,0,.019,.105,0xb6c9c1)
  const methodKey=box(terminal,'terminal-method-key',.065,.006,.028,-.085,.026,.12,0x526f66);reg('hplc:dial',methodKey,'在工作站核对采集方法')
  const startKey=box(terminal,'terminal-acquisition-key',.065,.006,.028,.085,.026,.12,0x287964);reg('hplc:start',startKey,'在工作站启动采集')
  roots.set('terminal',terminal);disposables.push(terminal)
  // Model reference: Bruker SampleCase, with an accessible carousel and a separate console.
  const nmr=b.group('nmr-autosampler',scene);nmr.position.set(-1.08,.785,-.22)
  const magnet=b.cylinder('shielded-nmr-magnet',.22,.83,a.plastic(0xdce6e3));magnet.position.set(0,.78,0);magnet.geometry=new THREE.CylinderGeometry(.22,.22,.83,64,1,true);nmr.add(magnet)
  const magnetTop=new THREE.Mesh(new THREE.RingGeometry(.016,.22,64),a.plastic(0xdce6e3));magnetTop.rotation.x=-Math.PI/2;magnetTop.position.y=1.195;nmr.add(magnetTop)
  const bore=new THREE.Mesh(new THREE.CylinderGeometry(.016,.016,.20,32,1,true),a.plastic(0x223b36));bore.position.set(0,1.095,0);nmr.add(bore)
  for(const x of [-.16,.16])for(const z of [-.13,.13])box(nmr,'magnet-leg',.040,.36,.04,x,.18,z,0x607974)
  box(nmr,'sampler-housing',.34,.23,.25,.035,1.23,.04,0x52726d)
  const carousel=b.cylinder('samplecase-carousel',.108,.022,a.plastic(0xc1d4cf));carousel.position.set(.03,1.16,.177);nmr.add(carousel)
  for(let i=0;i<12;i++){const angle=i*Math.PI/6;const well=b.cylinder('carousel-well',.007,.003,a.plastic(0x314843));well.position.set(.03+.079*Math.sin(angle),1.172,.177+.079*Math.cos(angle));nmr.add(well);reg('nmr:slot:'+i,well,'核磁自动进样器 '+(i+1)+' 号孔');mount('nmr:slot:'+i,nmr,well.position.x,1.182,well.position.z,1.175)}
  const nmrSeat=b.cylinder('nmr-front-seat',.009,.004,a.plastic(0x3d6058));nmrSeat.position.set(.03,1.174,.256);nmr.add(nmrSeat)
  reg('nmr:slot',nmrSeat,'核磁管进样孔');mount('nmr:slot',nmr,.03,1.182,.256,1.175)
  root('nmr',nmr,'核磁共振仪与自动进样器')
  const nmrControl=b.group('nmr-control-console',scene);nmrControl.position.set(-.69,.79,.18)
  box(nmrControl,'console-base',.24,.024,.15,0,.012,0,0x516e68)
  const nmrReadout=screen(nmrControl,'nmr:display',.24,.13,new THREE.Vector3(0,.205,.022))
  box(nmrControl,'console-column',.04,.18,.032,0,.106,-.008,0x607974)
  reg('nmr:screen',nmrReadout,'查看核磁读数')
  control(nmrControl,'nmr:start','提交核磁采集',new THREE.Vector3(.08,.052,.074),.017)
  root('nmr-console',nmrControl,'核磁仪控制台')
  const nmrTube=b.group('nmr-glass-tube',scene);nmrTube.position.set(-.61,.793,.24)
  const nmrGlass=new THREE.Mesh(new THREE.CylinderGeometry(.0025,.0025,.178,32,1,true),a.readableShell('glass'))
  nmrGlass.position.y=.089;nmrTube.add(nmrGlass)
  const nmrFill=b.cylinder('nmr-sample-fill',.0021,.040,a.plastic(0xdfc16d));nmrFill.position.y=.021;nmrTube.add(nmrFill)
  const nmrCap=b.cylinder('nmr_tube_cap',.0035,.012,a.plastic(0x244f48));nmrCap.position.y=.180;nmrTube.add(nmrCap)
  nmrTube.userData.pickBodyHeight=.10
  root('nmr:tube',nmrTube,'同一批产物的核磁管',true);cap('nmr:tube',nmrTube);nmrTube.userData.mouthHeight=.178;nmrTube.userData.bodyHeight=.178
  const nmrBottom=b.cylinder('nmr-closed-bottom',.0025,.001,a.readableShell('glass'));nmrBottom.position.y=.0005;nmrTube.add(nmrBottom)
  const wipe=box(scene,'nmr-clean-wipe',.008,.018,.0005,-1.49,.548,1.55,0xecebdd);wipe.rotation.x=Math.PI/2;root('nmr:wipe',wipe,'清洁核磁管外壁的擦拭材料')
  const nmrBatchTubes=new Map<string,THREE.Object3D>()
  function syncNmrBatch(s:RouteSession){
    const ids=new Set(s.nmrSamples?.map(item=>item.id)??[])
    for(const [id,obj] of nmrBatchTubes)if(!ids.has(id)){
      obj.removeFromParent();parts.delete(id);roots.delete(id);home.delete(id);nmrBatchTubes.delete(id)
    }
    for(const [index,item] of (s.nmrSamples??[]).entries()){
      if(nmrBatchTubes.has(item.id))continue
      const tube=nmrTube.clone(true)
      root(item.id,tube,item.label+' · 核磁管',true)
      tube.position.set(-.84+index*.07,.793,.24);home.set(item.id,tube.position.clone())
      nmrBatchTubes.set(item.id,tube)
    }
    if(s.nmrSamples?.length)nmrTube.visible=false
  }
  box(room,'nmr-console-worktop',.57,.038,.35,-.66,.771,.15,0x405d5d)
  for(const x of [-.88,-.44])for(const z of [.03,.27])box(room,'nmr-console-leg',.028,.74,.028,x,.37,z,0x6b827d)
  const balance=station('balance','分析天平',.52,-.08,.26)
  const pan=b.cylinder('balance-pan',.065,.008,a.metal());pan.position.y=.17;balance.add(pan);reg('balance:pan',pan,'天平称盘')
  const wind=b.group('balance-windshield',balance);wind.position.y=.16
  for(const x of [-.115,.115]){const wall=box(wind,'balance-glass-side',.003,.17,.19,x,.085,0,0xc1dbd4);wall.material=b.acrylic()}
  for(const z of [-.095,.095]){const wall=box(wind,'balance-glass-end',.23,.17,.003,0,.085,z,0xc1dbd4);wall.material=b.acrylic()}
  const roof=box(wind,'balance-glass-roof',.23,.003,.19,0,.17,0,0xc1dbd4);roof.material=b.acrylic()
  mount('balance:pan',pan,0,.004,0,.004)
  reg('balance:lid',wind,'天平防风罩');wind.userData.closedPosition=wind.position.clone();wind.userData.liftCover=true
  control(balance,'balance:tare','天平去皮键',new THREE.Vector3(.085,.025,.132),.014)
  const boat=b.group('weighing-boat',scene)
  boat.position.set(2.27,.790,.45)
  box(boat,'boat-bottom',.072,.003,.052,0,.002,0,0xf4ead4)
  for(const z of [-.027,.027])box(boat,'boat-side',.076,.017,.002,0,.008,z,0xf4ead4).rotation.x=Math.sign(z)*.22
  box(boat,'boat-back',.003,.014,.052,-.037,.008,0,0xf4ead4)
  box(boat,'boat-pour-edge',.009,.003,.022,.039,.003,0,0xf4ead4)
  root('boat',boat,'称量舟',true)
  const spoon=b.group('spatula',scene);spoon.position.set(2.62,.80,.42)
  box(spoon,'spatula-handle',.008,.006,.13,0,0,0,0xa9bcb6)
  const spoonHead=b.cylinder('spoon-head',.008,.004,a.metal());spoonHead.position.z=.07;spoon.add(spoonHead)
  root('spatula',spoon,'药匙：取固体并调整称量',true)
  const spatulaRest=b.group('spatula-rest',scene);spatulaRest.position.set(2.62,.79,.42);box(spatulaRest,'spatula-rest-base',.055,.012,.16,0,.006,0,0xc5d2c4);root('spatula-rest',spatulaRest,'药匙专用支座');mount('spatula-rest',spatulaRest,0,.015,0,.015)
  const solidStock=b.vessel('solid-quercetin-stock','bottle',.026,.075,'槲皮素 · 固体',false,{appearance:'glass',closure:'screw',clarity:true})
  solidStock.group.position.set(2.72,.79,.31);root('solid:quercetin',solidStock.group,'槲皮素固体试剂瓶');cap('solid:quercetin',solidStock.group);solidStock.group.userData.mouthHeight=.077
  const stockSolid=b.cylinder('quercetin-stock-solid',.022,.018,a.plastic(0xd5b84f));stockSolid.position.y=.016;solidStock.group.add(stockSolid)
  const powder=new THREE.Mesh(new THREE.IcosahedronGeometry(.019,2),a.plastic(0xd5b84f));powder.scale.y=.30;powder.position.y=.012;boat.add(powder);powder.visible=false
  const granules=Array.from({length:36},()=>{const grain=new THREE.Mesh(new THREE.IcosahedronGeometry(.0022,0),powder.material);grain.visible=false;scene.add(grain);return grain})
  const hidePour=()=>{boat.visible=false;boat.rotation.z=0;powder.visible=false;for(const grain of granules)grain.visible=false}
  const mouthPosition=new THREE.Vector3()
  const separator=station('separator','萃取分相器',.52,-.08,.28)
  const separatingTube=b.cylinder('separating-tube',.035,.17,a.readableShell('glass'));separatingTube.position.y=.25;separator.add(separatingTube)
  parts.get('separator:slot')?.removeFromParent();parts.delete('separator:slot');reg('separator:slot',separatingTube,'分相器上口')
  const lowerLayer=b.cylinder('lower-phase',.031,.065,a.plastic(0xd8c46b));lowerLayer.position.y=.19;separator.add(lowerLayer)
  const upperLayer=b.cylinder('upper-phase',.031,.055,a.readableShell('glass'));upperLayer.position.y=.25;separator.add(upperLayer)
  const tlc=b.group('tlc-panel-only',scene);root('tlc',tlc,'TLC按钮示意');tlc.visible=false
  const lcms=station('lcms','LC-MS质谱',.52,-.08,.40)
  const lcmsScreen=screen(lcms,'lcms:result',.19,.065,new THREE.Vector3(-.04,.09,.126));reg('lcms:screen',lcmsScreen,'查看LC-MS质荷比')
  textFor('lcms:result','负离子模式\n标准品 / 样品')
  const od=station('od600','紫外可见分光光度计',.52,-.08,.30)
  // Cary 60 reference layout: optical housing alongside a covered cuvette chamber.
  for(const child of [...od.children])if(/case|foot|slot|well/.test(child.name))child.removeFromParent()
  box(od,'uv-optical-housing',.16,.15,.23,-.075,.085,0,0xe2e8e4)
  box(od,'uv-chamber-body',.15,.14,.23,.080,.080,0,0xd0dbd7)
  const opticalSeat=box(od,'uv-square-cell-slot',.029,.004,.029,.065,.151,.018,0x253d38)
  reg('od600:slot',opticalSeat,'10 mm 光程比色皿定位槽')
  const opticalWindow=box(od,'uv-light-path',.004,.015,.016,.046,.177,.018,0x172e29)
  opticalWindow.userData.guidanceOnly=true
  control(od,'od600:zero','空白校正',new THREE.Vector3(-.09,.065,.132),.016)
  const odScreen=screen(od,'od600:result',.14,.06,new THREE.Vector3(-.03,.09,.126));reg('od600:screen',odScreen,'记录OD600')
  textFor('od600:result','OD600\n待测')
  for(const id of ['separator:lid']){parts.get(id)?.removeFromParent();parts.delete(id)}
  const blank=box(scene,'od-blank',.025,.05,.025,-.12,.81,.36,0xd7e5df);root('od:blank',blank,'空白比色皿',true)
  const cuvetteRest=box(scene,'od-cuvette-rest',.04,.008,.04,.20,.79,.36,0x6e9990);root('od:cuvette-rest',cuvetteRest,'比色皿归位座')
  const cuvette=box(scene,'od-cuvette',.025,.05,.025,.20,.81,.36,0xe6d68a);root('od:cuvette',cuvette,'样品比色皿',true)
  const sampleRest=box(scene,'uv-sample-rest',.04,.008,.04,.28,.79,.36,0x6e9990)
  root('od:sample-rest',sampleRest,'样品比色皿底座')
  mount('od:sample-rest',sampleRest,0,.008,0,.008)
  mount('od:cuvette-rest',cuvetteRest,0,.008,0,.008)
  mount('od600:slot',od,.065,.158,.018,.154)
  for(const [id,x] of [['od:blank',2.58],['od:cuvette-rest',2.58],['od:cuvette',2.65],['od:sample-rest',2.65]] as const){
    const obj=roots.get(id)!
    obj.position.set(x,.795,.36);home.set(id,obj.position.clone())
  }
  const standard=b.vessel('isoquercitrin-standard','tube',.0057,.029,'异槲皮苷标准品',false,{appearance:'glass',closure:'screw',clarity:true})
  standard.group.position.set(1.18,.79,.40);root('standard:isoquercitrin',standard.group,'异槲皮苷标准品',true);standard.group.userData.mouthHeight=.0324;standard.group.userData.pickBodyHeight=.022;cap('standard:isoquercitrin',standard.group)
  const quercetinStandard=b.vessel('quercetin-identity-standard','tube',.0057,.029,'槲皮素标准品',false,{appearance:'glass',closure:'screw',clarity:true})
  quercetinStandard.group.position.set(1.05,.79,.40)
  root('niu:quercetin-standard',quercetinStandard.group,'槲皮素标准品',true)
  quercetinStandard.group.userData.pickBodyHeight=.022
  const vialRack=b.group('independent-vial-rack',scene);vialRack.position.set(1.18,.79,.30)
  box(vialRack,'vial-rack-base',.29,.006,.19,0,.003,0,0x8ca6b3);const vialHoles=Array.from({length:24},(_,i)=>({x:-.09+(i%6)*.035,z:-.06+Math.floor(i/6)*.04,radius:.0067}));const vialPlate=b.holePlate('vial-rack-wells',.29,.19,vialHoles);vialPlate.position.y=.026;vialRack.add(vialPlate);for(const x of [-.137,.137])box(vialRack,'vial-rack-wall',.008,.026,.19,x,.013,0,0x8ca6b3);root('vial-rack',vialRack,'独立进样瓶编号架')
  box(vialRack,'product-bottle-flat-rest',.13,.008,.08,.21,.004,.055,0x8ca6b3)
  // Every instrument has a stable bench location; no overlapping interchangeable boxes.
  const stations:Array<[THREE.Object3D,number,number]>=[
    [vortex,.12,.31],[centrifuge,1.48,-.22],[quench,1.16,-.25],[dryer,2.02,-.22],
    [filter,.91,.27],[balance,2.47,.25],[separator,2.05,.23],[tlc,2.30,-.18],
    [lcms,3.45,-.18],[od,2.85,.25]]
  for(const [obj,x,z] of stations){obj.position.set(x,.79,z);home.set(obj.userData.directId,obj.position.clone())}
  new GLTFLoader().load(import.meta.env.BASE_URL+'models/bench-instruments.glb',gltf=>{
    if(disposed)return
    for(const [id,parent] of [['centrifuge',centrifuge],['vortex',vortex],['lcms',lcms],['balance',balance]] as const){
      const body=gltf.scene.getObjectByName(id+'-body')
      if(body){parent.add(body);const old=parent.getObjectByName(id+'-case');if(old)old.visible=false}
    }
  },undefined,()=>{})
  refineBenchModels(b,{r1:models.assemblies.r1.mixer,r2:models.assemblies.r2.waterBath,shaker:models.assemblies.shake.shaker,filter,syringe,piston,filterDisk,hplc,vortex,quench,common})
  const comparisonSamples=b.group('comparison-samples',scene)
  type ComparisonSample={id:string;owner?:string;index?:number;role?:string;physicalId?:string;capOpen?:boolean;label:string;volume:number;flask?:boolean;location?:string;running?:string;route?:string;ready?:boolean;step?:string;separateTemperature?:boolean;chemicalLiquid?:boolean}
  const comparisonVials=new Map<string,{object:THREE.Object3D;rendered:THREE.Object3D;liquid:ReturnType<typeof createProfileLiquid>;state:ComparisonSample;created:number}>()
  const sampleStickers=new Map<string,THREE.Mesh>()
  const courseRackMarkers=new Map<string,THREE.Mesh>()
  let courseFrame:ComparisonSample[]=[],courseRun='',courseCreation=0
  const courseRack=b.group('course-reaction-rack',scene);courseRack.position.set(.52,.79,.22)
  const courseHoles=Array.from({length:20},(_,i)=>({x:-.09+(i%5)*.045,z:-.06+Math.floor(i/5)*.04,radius:microRack.holeRadius}))
  const coursePlate=b.holePlate('course-reaction-rack-bores',.25,.19,courseHoles);coursePlate.position.y=microRack.plateY;courseRack.add(coursePlate)
  box(courseRack,'course-rack-base',.25,.005,.19,0,.003,0,0xb4c9bf)
  for(const x of [-.115,.115])box(courseRack,'course-rack-support',.009,.036,.17,x,.023,0,0xb4c9bf)
  courseRack.visible=false
  const courseRest=new THREE.Mesh(new THREE.TorusGeometry(microRack.holeRadius+.0002,.0002,8,32),a.metal());courseRest.rotation.x=Math.PI/2;courseRest.visible=false;scene.add(courseRest)
  let courseRestBound=false
  const courseLargeRack=b.group('course-large-tube-rack',scene);courseLargeRack.position.set(.12,.79,.56)
  const largeHoles=Array.from({length:6},(_,index)=>({x:-.085+(index%3)*.085,z:-.045+Math.floor(index/3)*.09,radius:largeRack.holeRadius}))
  const largePlate=b.holePlate('course-large-rack-drilled',.28,.18,largeHoles);largePlate.position.y=largeRack.plateY;courseLargeRack.add(largePlate)
  box(courseLargeRack,'course-large-rack-base',.28,.006,.18,0,.003,0,0xb4c9bf)
  for(const x of [-.13,.13])box(courseLargeRack,'large-rack-support',.009,.042,.16,x,.027,0,0xb4c9bf)
  courseLargeRack.visible=false
  const frontWorkbench=b.group('flask-sample-worktop',scene);box(frontWorkbench,'flask-worktop',1.8,.04,.36,.2,.767,.57,0x405d5d);for(const x of [-.65,1.05])for(const z of [.42,.72])box(frontWorkbench,'sample-worktop-leg',.035,.74,.035,x,.37,z,0x6b827d);frontWorkbench.visible=false
  const additionalLargeRacks=new Map<number,THREE.Object3D>()
  const additionalVialRacks=new Map<number,THREE.Object3D>()
  const vialBench=b.group('batch-vial-worktop',scene);box(vialBench,'vial-table-surface',.70,.04,.45,1.38,.767,.60,0x405d5d);vialBench.visible=false
  const parallelEquipment=new Map<number,THREE.Object3D>()
  const batchBench=b.group('parallel-workbench',scene)
  box(batchBench,'batch-worktop',2.0,.045,1.10,.20,.767,-1.15,0x405d5d)
  for(const x of [-.72,1.12])for(const z of [-1.64,-.67])box(batchBench,'batch-bench-leg',.04,.74,.04,x,.37,z,0x6b827d)
  batchBench.visible=false
  function batchEquipment(bank:number){
    if(!parallelEquipment.has(bank)){
      const original=roots.get('equipment')
      if(!original)return undefined
      const copy=original.clone(true)
      copy.position.set(-.50+((bank-1)%3)*.64,.79,-.92-Math.floor((bank-1)/3)*.46)
      comparisonSamples.add(copy);parallelEquipment.set(bank,copy)
    }
    const copy=parallelEquipment.get(bank)!
    copy.visible=true
    return copy
  }
  const commonCameraFrame=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}))
  commonCameraFrame.name='common-preparation-camera-bounds';commonCameraFrame.userData.guidanceOnly=true
  scene.add(commonCameraFrame);parts.set('course:camera-frame',commonCameraFrame)
  function setComparisonSamples(samples:ComparisonSample[],runId?:string,commonPreparation=false) {
    commonFramingActive=commonPreparation
    if((runId??'')!==courseRun){
      for(const view of comparisonVials.values()){view.liquid.dispose();view.object.removeFromParent()}
      comparisonVials.clear()
      for(const sticker of sampleStickers.values())sticker.removeFromParent()
      sampleStickers.clear()
      for(const marker of courseRackMarkers.values())marker.removeFromParent()
      courseRackMarkers.clear()
      for(const copy of parallelEquipment.values())copy.removeFromParent()
      parallelEquipment.clear();courseRun=runId??''
    }
    courseFrame=samples
  }
  function sampleWorldPosition(sample:ComparisonSample):THREE.Vector3 {
    const index=sample.index??0,actual=sample.physicalId?roots.get(sample.physicalId):undefined
    const state=session?physical(session):undefined
    const location=actual?(state?.locations[sample.physicalId!]??sample.location):sample.location
    if(sample.role==='stock'&&sample.route==='chem-acid')return new THREE.Vector3(-.64+(index%5)*.08,.79,-.32+Math.floor(index/5)*.09)
    if(sample.role==='stock')return new THREE.Vector3(-.45+(index%4)*.07,.825,-.31-Math.floor(index/4)*.07)
    if(sample.route==='chem-acid'&&actual)return actual.getWorldPosition(new THREE.Vector3())
    if(sample.route==='chem-synthesis'){
      if(sample.role!=='reaction'&&sample.id.endsWith(':product:0'))return vialRack.localToWorld(new THREE.Vector3(.18+Math.floor(index/2)*.05,.008,.055))
      if(sample.role!=='reaction')return vialRack.localToWorld(new THREE.Vector3(-.09+(index%6)*.035,.006,-.06+Math.floor(index/6)*.04))
      if(actual)return actual.getWorldPosition(new THREE.Vector3())
      return new THREE.Vector3(-.78+(index%3)*.10,.82,.34)
    }
    if(sample.role==='reaction'&&location==='equipment:slot'){
      let bank=0,point:THREE.Vector3,carrier:THREE.Object3D|undefined
      if(sample.route==='R1'){
        const seats=[[0,0],[-.075,-.044],[-.075,.044],[0,-.044],[0,.044],[.075,-.044],[.075,.044]]
        bank=sample.separateTemperature?index:Math.floor(index/7)
        const equipment=bank?batchEquipment(bank):roots.get('equipment')
        carrier=equipment?.getObjectByName(models.assemblies.r1.mixer.tray.name)
        const seat=seats[sample.separateTemperature?0:index%7];point=new THREE.Vector3(seat[0],-.027,seat[1])
      }else if(sample.route==='R3'){
        bank=Math.floor(index/4)
        const equipment=bank?batchEquipment(bank):roots.get('equipment')
        carrier=equipment?.getObjectByName(models.assemblies.shake.shaker.tray.name)
        const slot=index%4;point=new THREE.Vector3(slot%2?.10:-.10,.004,slot<2?-.07:.07)
      }else{
        bank=Math.floor(index/2)
        const equipment=bank?batchEquipment(bank):roots.get('equipment')
        carrier=equipment?.getObjectByName('R2_bath_carrier');point=new THREE.Vector3(index%2?.07:-.07,-.090,0)
      }
      if(carrier){
        if(actual&&sample.physicalId==='reaction')mount('equipment:slot',carrier,point.x,point.y+(sample.route==='R3'?.09:sample.route==='R2'?.11:.05),point.z,point.y)
        const view=comparisonVials.get(sample.id)
        if(view)view.object.userData.batchSeat={owner:carrier,point:point.clone()}
        return carrier.localToWorld(point)
      }
    }
    // The active vessel is positioned by the physical operation. A course alias must not
    // pull it back into its rack while it is at the vortex or another live station.
    if(actual&&location&&!['rack','bench','vial-rack','reaction-home'].includes(location)&&!location.startsWith('rack:')&&!location.startsWith('vial-rack:'))return actual.getWorldPosition(new THREE.Vector3())
    if(sample.role==='reaction'){
      if(sample.flask)return new THREE.Vector3(-.44+(index%5)*.16,.79,.30+Math.floor(index/5)*.18)
      if(sample.route==='R2'){
        const hole=largeHoles[index%6],bank=Math.floor(index/6)
        let owner:THREE.Object3D=courseLargeRack
        if(bank){
          if(!additionalLargeRacks.has(bank)){const copy=cloneAppearance(courseLargeRack);copy.position.copy(courseLargeRack.position).add(new THREE.Vector3(.32*bank,0,0));scene.add(copy);additionalLargeRacks.set(bank,copy)}
          owner=additionalLargeRacks.get(bank)!;owner.visible=true
        }
        const position=owner.localToWorld(new THREE.Vector3(hole.x,largeRack.bottomY,hole.z))
        if(actual&&sample.physicalId==='reaction')mount('reaction-home',owner,hole.x,largeRack.plateY+largeRack.plateThickness,hole.z,largeRack.bottomY)
        return position
      }
      const hole=courseHoles[index%20]
      const position=courseRack.localToWorld(new THREE.Vector3(hole.x,microRack.bottomY,hole.z))
      if(actual&&sample.physicalId==='reaction')mount('reaction-home',courseRack,hole.x,microRack.plateY+microRack.plateThickness,hole.z,microRack.bottomY)
      return position
    }
    if(actual&&location&&!['rack','bench','vial-rack','reaction-home'].includes(location)&&!location.startsWith('rack:')&&!location.startsWith('vial-rack:'))return actual.getWorldPosition(new THREE.Vector3())
    let owner=sample.role==='vial'?vialRack:roots.get('rack')!
    const capacity=sample.role==='vial'?24:20,bank=Math.floor(index/capacity),seatIndex=index%capacity
    if(sample.role==='vial'&&bank>0){
      if(!additionalVialRacks.has(bank)){const copy=cloneAppearance(vialRack);copy.position.copy(vialRack.position).add(new THREE.Vector3(.36*bank,0,.36));scene.add(copy);additionalVialRacks.set(bank,copy)}
      owner=additionalVialRacks.get(bank)!;owner.visible=true;vialBench.visible=true
    }
    const cols=sample.role==='vial'?6:5,spacing=sample.role==='vial'?.035:.045
    return owner.localToWorld(new THREE.Vector3(-.09+(seatIndex%cols)*spacing,sample.role==='vial'?.006:.009,-.06+Math.floor(seatIndex/cols)*.04))
  }
  const courseCapacity=(sample:ComparisonSample)=>sample.role==='reaction'?
    sample.route==='R3'?250000:sample.route==='R2'?15000:sample.route==='chem-acid'?6000:1500:1500
  function courseLiquid(view:{state:ComparisonSample;rendered:THREE.Object3D;object:THREE.Object3D;liquid:ReturnType<typeof createProfileLiquid>}){
    return view.rendered!==view.object&&view.state.physicalId?fluids.get(view.state.physicalId)??view.liquid:view.liquid
  }
  function applyComparisonSamples(visibilityOnly=false){
    if(!courseFrame.length){comparisonSamples.visible=false;courseRack.visible=false;courseLargeRack.visible=false;frontWorkbench.visible=false;courseRest.visible=false;if(courseRestBound){reg('reaction-home',reactionHome,'反应容器支座');courseRestBound=false}return}
    if(!visibilityOnly)for(const rack of additionalLargeRacks.values())rack.visible=false
    let hasFlask=false,hasSmall=false
    for(const sample of courseFrame){
      let view=comparisonVials.get(sample.id)
      if(!view){
        const vial=sample.role==='vial',large=sample.role==='reaction'&&sample.flask,acidStock=sample.role==='stock'&&sample.route==='chem-acid',product=sample.route==='chem-synthesis'&&sample.id.endsWith(':product:0')
        const vessel=b.vessel('course-'+sample.id,acidStock||product?'bottle':large?'flask':'tube',acidStock?.025:product?.014:large?.045:vial?.0057:.009,acidStock?.10:product?.068:large?.15:vial?.029:.055,sample.label,false,{appearance:large||vial||acidStock?'glass':'polypropylene',closure:large?'cloth':vial||acidStock?'screw':'hinged',clarity:true})
        const round=sample.route==='chem-synthesis'&&sample.role==='reaction'
        const copyReaction=sample.role==='reaction'&&sample.route!=='chem-acid'&&sample.route!=='chem-synthesis'
        const object=round?cloneAppearance(roots.get('chem:flask')!):copyReaction?cloneAppearance(roots.get('reaction')!):vessel.group
        if(copyReaction&&!object.getObjectByName(roots.get('reaction')!.name+'_cap')){
          const originalCap=parts.get('reaction:cap')
          if(originalCap){const closure=cloneAppearance(originalCap);closure.name='course_reaction_cap';closure.position.copy(originalCap.userData.closedPosition??new THREE.Vector3(0,Number(object.userData.bodyHeight)||.055,0));closure.rotation.copy(originalCap.userData.closedRotation??new THREE.Euler());object.add(closure)}
        }
        const liquid=createProfileLiquid({profile:copyReaction?(models.liquids.get(modeFor(route!))!.profile!):round?[{y:-.024,radius:.010},{y:-.020,radius:.018},{y:0,radius:.026},{y:.020,radius:.018},{y:.024,radius:.010}]:vessel.profile,assets:a,key:'course-'+sample.id,color:0xd7b950})
        object.position.set(0,0,0);object.rotation.set(0,0,0);object.add(liquid.anchor);comparisonSamples.add(object)
        if(round){const support=new THREE.Mesh(new THREE.TorusGeometry(.019,.0025,12,32),a.metal());support.rotation.x=Math.PI/2;support.position.y=-.018;object.add(support)}
        view={object,rendered:object,liquid,state:sample,created:++courseCreation};comparisonVials.set(sample.id,view)
      }
      view.state=sample
      if(sample.role==='reaction'&&sample.route==='R1'&&!courseRackMarkers.has(sample.id)){
        const index=sample.index??0,hole=courseHoles[index%20]
        const marker=b.planeLabel(courseRack,'rack-sample-id-'+sample.id,{title:sample.owner??sample.id},.026,.010,new THREE.Vector3(hole.x,microRack.plateY+microRack.plateThickness+.0003,hole.z+.014))
        marker.rotation.x=-Math.PI/2;courseRackMarkers.set(sample.id,marker)
      }
      if(sample.route==='chem-synthesis'&&sample.role==='reaction')view.object.traverse(child=>{if(['chemical-solution','liquid-surface'].includes(child.name))child.visible=!!sample.chemicalLiquid})
      const live=sample.physicalId?roots.get(sample.physicalId):undefined
      view.rendered=live??view.object
      let sticker=sampleStickers.get(sample.id)
      if(!sticker){
        const round=sample.route==='chem-synthesis'&&sample.role==='reaction',large=!!sample.flask,bigTube=sample.role==='reaction'&&sample.route==='R2',microReaction=sample.role==='reaction'&&sample.route==='R1',radius=Number(view.rendered.userData.bodyRadius)||(sample.role==='vial'?.0057:.009)
        sticker=b.planeLabel(view.rendered,'course-number-'+sample.id,{title:sample.owner??sample.id,subtitle:sample.role==='reaction'?sample.label.split(' · ').slice(1).join(' · '):sample.role==='sample'?'取样管':sample.role==='stock'?'本组酶液':'进样瓶'},round?.024:large?.045:bigTube?.016:microReaction?.012:.012,round?.011:large?.025:bigTube?.020:.010,new THREE.Vector3(0,round?.007:large?.075:bigTube?.078:microReaction?.035:sample.role==='vial'?.019:.035,round?.027:large?.047:radius+.0006))
        sampleStickers.set(sample.id,sticker)
      }
      if(sticker.parent!==view.rendered)view.rendered.add(sticker)
      sticker.visible=true
      if(!visibilityOnly){
        delete view.object.userData.batchSeat
        const position=sampleWorldPosition(sample)
        if(live){
          if(live!==down?.object&&live!==actionAnimation?.obj&&!(sample.physicalId==='reaction'&&physical(session!).dock))live.position.copy(position)
          if(sample.physicalId)home.set(sample.physicalId,position.clone())
          view.object.position.copy(position)
        }else view.object.position.copy(position)
        view.liquid.setFraction(sample.role==='stock'?.60:sample.step?.startsWith('study:')&&sample.step!=='study:prepare'?.45:Math.min(.85,sample.volume/courseCapacity(sample)))
        view.object.traverse(child=>{
          if(/_cap_hinge$/.test(child.name))child.rotation.z=sample.capOpen?-1.9:0
          if(/_cap$/.test(child.name)){const height=Number(view!.object.userData.bodyHeight);if(height){child.position.set(sample.capOpen?.025:0,height+(sample.capOpen?.012:0),0);child.rotation.set(0,sample.capOpen?1.2:0,0)}}
        })
      }
      view.object.visible=!live;view.rendered.visible=true
      if(live){
        fades.delete(live);live.userData.fadeValue=1;live.userData.fadeTarget=1
        live.traverse(child=>{if(child instanceof THREE.Mesh)for(const material of Array.isArray(child.material)?child.material:[child.material]){
          const base=baseOpacities.get(material);if(base){material.opacity=base.opacity;material.transparent=base.transparent;material.depthWrite=base.depthWrite}
        }})
        if(sample.physicalId&&parts.get(sample.physicalId+':cap')?.parent===scene)parts.get(sample.physicalId+':cap')!.visible=true
      }
      if(sample.role==='reaction'){hasFlask ||= !!sample.flask;hasSmall ||= !sample.flask&&sample.route!=='chem-acid'}
      if(sample.location==='equipment:slot')showObject(roots.get('equipment')!,true)
    }
    const sharedRack=hasSmall&&(session?.routeId==='R1'||session?.routeId==='R2')
    courseRest.visible=sharedRack;courseRest.scale.setScalar(session?.routeId==='R2'?largeRack.holeRadius/(microRack.holeRadius+.0002):1)
    if(sharedRack){
      const point=mountWorld('reaction-home')
      if(point){courseRest.position.copy(point);if(session?.routeId==='R1')courseRest.position.y=courseRack.getWorldPosition(new THREE.Vector3()).y+microRack.plateY+microRack.plateThickness}
      reg('reaction-home',courseRest,'本组反应管的编号孔位');courseRestBound=true
      showObject(reactionHome,false);reactionHome.visible=false
    }
    courseLargeRack.visible=hasSmall&&session?.routeId==='R2'
    courseRack.visible=hasSmall&&session?.routeId==='R1'
    frontWorkbench.visible=hasFlask&&session?.routeId==='R3'||hasSmall&&session?.routeId==='R2'
    batchBench.visible=[...parallelEquipment.values()].some(copy=>copy.visible)
    comparisonSamples.visible=true
  }
  const batchStream=b.cylinder('course-batch-stream',.001,.035,a.plastic(0xd7b950));batchStream.visible=false;scene.add(batchStream)
  let coursePlayback:{start:number;duration:number;actions:CourseBatchAction[];resolve:()=>void;tool:THREE.Object3D|null;solid:THREE.Object3D|null;caps:Map<THREE.Object3D,{position:THREE.Vector3;rotation:THREE.Euler}>;originals:Map<string,THREE.Vector3>}|null=null
  function cloneAppearance(object:THREE.Object3D):THREE.Object3D{
    const clone=object instanceof THREE.Mesh?new THREE.Mesh(object.geometry,object.material):new THREE.Group()
    clone.userData={bodyHeight:object.userData.bodyHeight,bodyRadius:object.userData.bodyRadius,operationAnchors:object.userData.operationAnchors};clone.name=object.name;clone.position.copy(object.position);clone.quaternion.copy(object.quaternion);clone.scale.copy(object.scale);clone.visible=object.visible
    for(const child of object.children)if(!child.name.includes('label')&&!child.name.startsWith('course-number-')&&child.name!=='liquid_anchor')clone.add(cloneAppearance(child))
    return clone
  }
  function finishCoursePlayback(){
    const playback=coursePlayback;if(!playback)return
    playback.tool?.removeFromParent();playback.solid?.removeFromParent()
    batchStream.visible=false;granules.forEach(grain=>grain.visible=false)
    for(const [cap,pose] of playback.caps){cap.position.copy(pose.position);cap.rotation.copy(pose.rotation)}
    for(const [id,position] of playback.originals){const view=comparisonVials.get(id);if(view){view.rendered.position.copy(position);view.rendered.rotation.z=0}}
    coursePlayback=null;controls.enabled=true;lastFocus='';cameraDeferred=true;callbacks.hover('本轮其余样品已按标签完成操作');playback.resolve()
  }
  async function playCourseBatch(actions:CourseBatchAction[],title:string){
    if(!actions.length)return
    if(coursePlayback)finishCoursePlayback()
    const original=roots.get('tool:'+(actions.find(action=>action.tool)?.tool??'P20'))
    const tool=actions.some(action=>action.kind==='transfer'||action.kind==='assay')&&original?cloneAppearance(original):null
    const solid=actions.some(action=>action.kind==='solid')?cloneAppearance(boat):null
    if(solid){solid.visible=true;scene.add(solid)}
    if(tool){tool.position.set(0,1.10,.20);scene.add(tool)}
    const originals=new Map(actions.flatMap(action=>[action.id,...(action.sourceViewId?[action.sourceViewId]:[])].flatMap(id=>{const view=comparisonVials.get(id);return view?[[id,view.rendered.position.clone()] as [string,THREE.Vector3]]:[]})))
    const focus=actions.map(action=>comparisonVials.get(action.id)?.rendered).filter((obj):obj is THREE.Object3D=>!!obj)
    const bounds=new THREE.Box3()
    for(const obj of focus)bounds.expandByObject(obj)
    if(!bounds.isEmpty()){
      // Include the aspirate/withdrawal height of the pipette rather than
      // centring only the small tube mouths and clipping the instrument top.
      bounds.max.y+=.32;bounds.expandByScalar(.025)
      commonCameraFrame.position.copy(bounds.getCenter(new THREE.Vector3()));commonCameraFrame.scale.copy(bounds.getSize(new THREE.Vector3()));commonCameraFrame.updateMatrixWorld(true)
      cameraHoldUntil=0;fly(['course:camera-frame'],false,[])
    }
    callbacks.hover(title+' · 依次完成各组操作（时间压缩）')
    controls.enabled=false
    await new Promise<void>(resolve=>{
      coursePlayback={start:sceneNow(),duration:matchMedia('(prefers-reduced-motion: reduce)').matches?1:3800,actions,resolve,tool,solid,caps:new Map(),originals}
    })
  }
  function animateCoursePlayback(){
    const playback=coursePlayback;if(!playback)return
    const total=Math.min(1,(sceneNow()-playback.start)/playback.duration)
    const at=Math.min(playback.actions.length-1,Math.floor(total*playback.actions.length)),phase=total*playback.actions.length-at
    for(const [index,action] of playback.actions.entries()){
      const view=comparisonVials.get(action.id);if(!view)continue
      const fraction=index<at?1:index===at?Math.max(0,Math.min(1,(phase-.55)/.28)):0
      courseLiquid(view).setFraction(Math.min(.85,(action.from+(action.to-action.from)*fraction)/courseCapacity(view.state)))
      const sourceView=action.sourceViewId?comparisonVials.get(action.sourceViewId):undefined
      if(sourceView&&action.sourceFrom!==undefined){
        courseLiquid(sourceView).setFraction(Math.min(.85,((action.sourceFrom??0)+((action.sourceTo??0)-(action.sourceFrom??0))*fraction)/courseCapacity(sourceView.state)))
      }
      if(index!==at)continue
      const openCap=(object:THREE.Object3D|undefined,explicit?:THREE.Object3D)=>{
        if(!object)return
        let cap=explicit
        if(!cap)object.traverse(child=>{if(!cap&&/_cap_hinge$|_cap$|_cloth_stop$/.test(child.name))cap=child})
        if(!cap)return
        if(!playback.caps.has(cap))playback.caps.set(cap,{position:cap.position.clone(),rotation:cap.rotation.clone()})
        const pose=playback.caps.get(cap)!
        if(phase<.93){
          if(/hinge/.test(cap.name))cap.rotation.z=-1.9
          else cap.position.copy(pose.position).add(new THREE.Vector3(.035,.025,0))
        }else {cap.position.copy(pose.position);cap.rotation.copy(pose.rotation)}
      }
      if(['transfer','assay','solid','pour','filter'].includes(action.kind??'')){
        openCap(view.rendered,view.state.physicalId?parts.get(view.state.physicalId+':cap'):undefined)
        if(sourceView)openCap(sourceView.rendered,sourceView.state.physicalId?parts.get(sourceView.state.physicalId+':cap'):undefined)
        else if(action.source)openCap(roots.get(action.source),parts.get(action.source+':cap'))
      }
      if(action.kind==='move'&&action.location){
        const from=action.fromPosition?new THREE.Vector3().fromArray(action.fromPosition):playback.originals.get(action.id)!,to=action.toPosition?new THREE.Vector3().fromArray(action.toPosition):sampleWorldPosition({...view.state,physicalId:undefined,location:action.location})
        view.rendered.position.copy(from).lerp(to,phase).add(new THREE.Vector3(0,.10*Math.sin(Math.PI*phase),0))
        callbacks.hover(action.label+' · '+(phase<.5?'移动本组样品':'放入对应位置'))
      }else if(action.kind==='filter'||action.kind==='pour'){
        const destination=action.kind==='filter'?operationPoint('filter:receiver'):playback.originals.get(action.id)!
        const origin=playback.originals.get(action.id)!
        const move=Math.min(1,phase/.25,Math.max(0,(1-phase)/.18))
        view.rendered.position.copy(origin).lerp(destination,move)
        if(sourceView){
          const sourceOrigin=playback.originals.get(action.sourceViewId!)!
          const mouth=destination.clone().add(new THREE.Vector3(action.kind==='filter'?-.025:-.02,action.kind==='filter'?.22:.09,0))
          sourceView.rendered.position.copy(sourceOrigin).lerp(mouth,move)
          sourceView.rendered.rotation.z=-.65*Math.sin(Math.PI*phase)
        }
        batchStream.visible=phase>.40&&phase<.78
        batchStream.position.copy(destination).add(new THREE.Vector3(0,action.kind==='filter'?.065:.058,0))
        callbacks.hover(action.label+' · 独立收集到本组进样瓶')
      }else if(action.kind==='solid'&&playback.solid){
        const target=view.rendered.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(-.035,.17,0))
        playback.solid.position.copy(target).add(new THREE.Vector3(-.10*(1-Math.sin(Math.PI*phase)),0,0))
        playback.solid.rotation.z=-.8*Math.sin(Math.PI*phase)
        batchStream.visible=false
        for(const [grainIndex,grain] of granules.entries()){
          const fall=(phase-.40)*3.5-grainIndex*.025
          grain.visible=fall>0&&fall<.55
          if(grain.visible){
            grain.position.copy(target).add(new THREE.Vector3(.028+.002*Math.sin(grainIndex),.015-.45*fall*fall,.002*Math.cos(grainIndex)))
          }
        }
        callbacks.hover(action.label+' · 按本组投料质量加入槲皮素')
      }else if((action.kind==='transfer'||action.kind==='assay')&&playback.tool){
        if(action.kind==='assay')view.liquid.setFraction(.45*fraction)
        const target=view.rendered.getWorldPosition(new THREE.Vector3());target.y+=Number(view.rendered.userData.bodyHeight)||(view.state.flask?.16:.055)
        const source=action.source?roots.get(action.source):undefined
        const sourceFill=sourceView?courseLiquid(sourceView).getSnapshot():action.source?fluids.get(action.source)?.getSnapshot():undefined
        const sourceMouth=sourceView?sourceView.rendered.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,sourceFill?sourceFill.bottomY+sourceFill.height-.001:.045,0)):
          source?source.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,sourceFill?sourceFill.bottomY+sourceFill.height-.001:.08,0)):target.clone().add(new THREE.Vector3(-.14,0,0))
        const aboveSource=sourceMouth.clone().add(new THREE.Vector3(0,.14,0)),aboveTarget=target.clone().add(new THREE.Vector3(0,.14,0))
        const tip=phase<.25?aboveSource.clone().lerp(sourceMouth,Math.sin(Math.PI*phase/.25)):
          phase<.50?aboveSource.clone().lerp(aboveTarget,(phase-.25)/.25):
          aboveTarget.clone().lerp(target,Math.sin(Math.PI*(phase-.50)/.50))
        const micro=action.tool!=='P5'&&action.tool!=='P10'
        playback.tool.position.copy(tip).add(new THREE.Vector3(0,micro?.041:.009,0));playback.tool.rotation.set(0,0,0)
        const installed=playback.tool.getObjectByName('course-batch-clean-tip')
        if(!installed&&micro){
          const tipShape=b.cylinder('course-batch-clean-tip',.0025,.034,a.readableShell('polypropylene'))
          tipShape.position.y=-.024;playback.tool.add(tipShape)
        }else if(installed)installed.visible=phase>.04&&phase<.95
        callbacks.hover(action.label+' · '+(phase<.08?(micro?'换用洁净枪头':'换用洁净移液管'):phase<.25?'取对应试剂':phase<.50?'移至本组样品':'加入本组样品'))
      }else callbacks.hover(action.label+' · 按本组方案完成操作')
    }
    if(total===1)finishCoursePlayback()
  }
  let reagentRoots:THREE.Object3D[]=[]
  const modeFor=(r:LabRoute):RouteMode=>r.id==='R1'?'R1_standard':r.id==='R2'?'R2_hydrolysis':'R3_shake_flask'
  function rebuild(r:LabRoute) {
    for(const [id,obj]of parts)if(id.endsWith(':cap')&&obj.userData.owner){delete obj.userData.looseCapRestPoint;obj.userData.owner.add(obj);obj.position.copy(obj.userData.closedPosition);obj.rotation.copy(obj.userData.closedRotation)}
    for(const id of ['reaction','equipment']){const old=roots.get(id);if(old){old.visible=false;fades.delete(old);delete old.userData.fadeTarget;delete old.userData.fadeValue}}
    for(const old of [models.assemblies.r1.mixer.root,models.assemblies.r2.waterBath,models.assemblies.shake.shaker.root]){old.visible=false;fades.delete(old);delete old.userData.fadeTarget;delete old.userData.fadeValue}
    for(const obj of reagentRoots){obj.removeFromParent();const id=obj.userData.directId;roots.delete(id);parts.delete(id);parts.delete(id+':cap')}
    reagentRoots=[]
    for(const [key,f] of fluids){if(key!=='reaction'){f.dispose();fluids.delete(key)}}
    for(const [key,obj] of [...roots])if(key.startsWith('sample:')||key.startsWith('vial:')||key.startsWith('filter:membrane:')){obj.removeFromParent();roots.delete(key);parts.delete(key);parts.delete(key+':cap')}
    for(const child of [...reactionHome.children])child.removeFromParent()
    const standRadius=r.id==='R1'?.007:r.id==='R2'?.010:.055
    const standPlate=b.holePlate('reaction-rest-'+r.id,r.id==='R3'?.14:.09,r.id==='R3'?.14:.09,[{x:0,z:0,radius:standRadius}]);standPlate.position.y=r.id==='R3'?.008:.03;reactionHome.add(standPlate)
    box(reactionHome,'rest-base',r.id==='R3'?.14:.09,.006,r.id==='R3'?.14:.09,0,.003,0,0x879eac);for(const x of (r.id==='R3'?[-.064,.064]:[-.039,.039]))box(reactionHome,'rest-leg',.008,.03,.08,x,.016,0,0x879eac)
    mount('reaction-home',reactionHome,0,r.id==='R3'?.016:.038,0,.008)
    const mode=modeFor(r);models.layout.applyMode(mode);models.assemblies.analysis.hplc.visible=false;common.reagentTray.visible=false
    const standardFill=createProfileLiquid({profile:standard.profile,assets:a,key:'standard-'+r.id,color:0xe4dba1});standard.group.add(standardFill.anchor);fluids.set('standard:isoquercitrin',standardFill)
    models.assemblies.r2.filter.visible=false;models.assemblies.r2.heaterBlock.visible=false
    models.assemblies.analysis.prep.visible=false;models.assemblies.analysis.quench.visible=false
    models.assemblies.analysis.injectionTray.visible=false
    const react=models.layout.object(mode,'reaction')!;root('reaction',react,'反应容器',true);react.userData.pickBodyHeight=r.id==='R1'?.025:r.id==='R2'?.055:.07;react.userData.mouthHeight=r.id==='R1'?.048:r.id==='R2'?.108:.15;react.visible=true;react.position.set(.02,.80,.20);home.set('reaction',react.position.clone());cap('reaction',react)
    const equipment=models.layout.object(mode,'equipment')!;root('equipment',equipment,'反应设备');equipment.visible=true
    equipment.position.set(.45,.79,-.24);home.set('equipment',equipment.position.clone())
    // Existing equipment is a bench-top assembly with a local origin.
    const oldControls=equipment.getObjectByName('direct-controls');oldControls?.removeFromParent()
    const ctl=b.group('direct-controls',equipment)
    if(r.id==='R3'){ctl.position.z=.070;box(ctl,'shaker-control-panel',.44,.054,.004,0,.038,.132,0x294441)}
    screen(ctl,'equipment:display:'+r.id,r.id==='R3'?.14:.16,r.id==='R3'?.035:.045,new THREE.Vector3(r.id==='R3'?-.065:-.03,r.id==='R3'?.038:.06,.135))
    control(ctl,'equipment:dial','设备参数旋钮',new THREE.Vector3(.075,r.id==='R3'?.038:.06,r.id==='R3'?.140:.15),r.id==='R3'?.017:.020)
    control(ctl,'equipment:start','设备启动键',new THREE.Vector3(r.id==='R3'?.155:.125,r.id==='R3'?.038:.06,r.id==='R3'?.140:.15),r.id==='R3'?.012:.014)
    let slot:THREE.Object3D
    if(r.id==='R3') {
      const tray=models.assemblies.shake.shaker.tray;tray.getObjectByName('R3-direct-well-seat')?.removeFromParent()
      const seat=b.cylinder('R3-direct-well-seat',.055,.005,a.plastic(0x355650));seat.position.y=.001;tray.add(seat);slot=seat
    }else if(r.id==='R2') {
      slot=equipment.getObjectByName('R2_bath_support')!
    }else {const block=models.assemblies.r1.mixer.tray;block.getObjectByName('reaction-seat')?.removeFromParent();slot=b.cylinder('reaction-seat',.007,.002,a.metal(0x50626d));slot.position.y=-.028;block.add(slot)}
    reg('equipment:slot',slot,'放入设备孔位')
    if(r.id==='R1')mount('equipment:slot',models.assemblies.r1.mixer.tray,0,.008,0,-.027)
    else if(r.id==='R2')mount('equipment:slot',equipment.getObjectByName('R2_bath_carrier')!,-.07,.025,0,-.090)
    else mount('equipment:slot',models.assemblies.shake.shaker.tray,-.10,.094,-.07,.004)
    slot.userData.pickPoint=r.id==='R2'?new THREE.Vector3(-.07,0,0):new THREE.Vector3()
    const lid=r.id==='R3'?equipment.getObjectByName('R3_shaker_door_hinge')!:b.group('equipment-hinged-lid',ctl);if(r.id!=='R3'){lid.position.set(0,r.id==='R1'?.180:.195,-.12);lid.userData.hinged=true;const hinge=b.cylinder('lid-hinge-pin',.006,r.id==='R2'?.34:.29,a.metal());hinge.position.set(0,0,0);hinge.rotation.z=Math.PI/2;lid.add(hinge);lid.userData.pickPoint=new THREE.Vector3(.08,.007,.12);box(lid,'device-cover',r.id==='R2'?.36:.31,.012,.24,0,0,.12,0xb3cbc3)}if(r.id!=='R3'){box(lid,'cover-insulation',r.id==='R2'?.32:.27,.007,.20,0,-.011,.12,0x546574);box(lid,'cover-grip',.075,.016,.016,0,.015,.21,0x486c90);for(const x of [-.12,.12])box(lid,'cover-hinge-bracket',.022,.026,.018,x,0,.012,0x8f9da7)}reg('equipment:lid',lid,'设备盖／门');lid.userData.closedPosition??=lid.position.clone();if(r.id==='R3')lid.userData.swingDoor=true
    fluids.get('reaction')?.dispose()
    const liquidTarget=models.liquids.get(mode)!
    const fill=createProfileLiquid({profile:liquidTarget.profile!,assets:a,key:'direct-reaction-'+r.id,color:0xd7b950})
    react.add(fill.anchor);fluids.set('reaction',fill)
    buildStocks(r)
    buildSampleVials(session?.analysisSamples?.map(item=>item.id)??r.hplc.results.map(result=>'sample:'+result.sample))
    centrifuge.visible=r.id==='R3';dryer.visible=r.id==='R2';quench.visible=r.id==='R2';balance.visible=r.id==='R3'
    boat.visible=r.id==='R3';spoon.visible=r.id==='R3';powder.visible=false
    vortex.visible=true;filter.visible=true
  }
  function buildStocks(r:LabRoute){
    const defs=new Map<string,{title:string;enzyme:boolean;amount:string}>()
    for(const step of r.steps)if(step.kind==='transfer'&&step.source.startsWith('reagent:')) {
      const title=step.title.replace(/^加入|^补水至.*$|^甲醇.*$|^分份萃取/g,'') || (step.source.includes('water')?'纯水':step.source.includes('extractant')?'乙酸乙酯':'甲醇')
      defs.set(step.source,{title:step.source.includes('methanol')?'甲醇':step.source.includes('extractant')?'乙酸乙酯':title,enzyme:!!step.cold,amount:step.reference})
    }
    let e=0,k=0
    for(const [id,def] of defs) {
      const v=b.vessel('direct-stock-'+r.id+'-'+id.slice(8),def.enzyme?'tube':'bottle',def.enzyme?.011:.028,def.enzyme?.05:.12,def.title,false,{appearance:def.enzyme?'polypropylene':'glass',closure:def.enzyme?'hinged':'screw',clarity:true,capColor:def.enzyme?0x8ca4af:0x3565ad})
      v.group.position.set(def.enzyme?-.485+e++*.085:-.30+(k++%4)*.12,def.enzyme?.807:.79,def.enzyme?-.347:-.10+Math.floor((k-1)/4)*.14)
      scene.add(v.group);root(id,v.group,def.title,true);v.group.userData.pickBodyHeight=def.enzyme?.045:.06;v.group.userData.mouthHeight=def.enzyme?.052:.122;cap(id,v.group);reagentRoots.push(v.group)
      const concentration=def.amount.split('；').find(part=>part.includes('母液'))??''
      const stockLabel=v.group.getObjectByName(v.group.name+'_label') as THREE.Mesh|undefined
      if(stockLabel)stockLabel.material=a.labelMaterial({title:def.title,subtitle:concentration,footer:''})
      const liquid=createProfileLiquid({profile:v.profile,assets:a,key:'stock-'+id+'-'+r.id,color:/querc|rutin/.test(id)?0xd3b64c:0x89b7ba});if(!def.enzyme&&!/querc|rutin|cells|medium/.test(id)){liquid.body.material.opacity=.45;liquid.body.material.depthWrite=false;liquid.surface.material.opacity=.55;liquid.setColor(0xc6dfe3,true)}liquid.setFraction(.65);v.group.add(liquid.anchor);fluids.set(id,liquid)
    }
  }
  function buildSampleVials(ids:string[],secondIds:string[]=[]){
    for(const [index,id] of ids.entries()) {
      if(!id.startsWith('chem:')){
      const v=b.vessel('direct-'+id,'tube',.009,.055,reagentName(id.replace(/^vial:/,'')),false,{appearance:'polypropylene',closure:'hinged',clarity:true})
      mountObject(v.group,'rack:'+index);scene.add(v.group);root(id,v.group,reagentName(id.replace(/^vial:/,'')),true);v.group.userData.pickBodyHeight=.027;v.group.userData.mouthHeight=.057;cap(id,v.group)
      const fill=createProfileLiquid({profile:v.profile,assets:a,key:id,color:0xd7bd65});v.group.add(fill.anchor);fluids.set(id,fill)
      }
      const vialId='vial:'+id,vial=b.vessel('direct-'+vialId,'tube',.0057,.029,reagentName(id.replace(/^vial:/,''))+' 进样瓶',false,{appearance:'glass',closure:'screw',clarity:true})
      vial.group.position.set(1.105+(index%6)*.035,.82,.30+Math.floor(index/6)*.035);scene.add(vial.group);root(vialId,vial.group,reagentName(id.replace(/^vial:/,''))+'进样瓶',true);vial.group.userData.pickBodyHeight=.022;vial.group.userData.mouthHeight=.0324;cap(vialId,vial.group)
      const septum=b.cylinder('vial-septum-'+index,.004,.001,a.plastic(0xd6d6cc))
      const closure=parts.get(vialId+':cap')!
      septum.position.y=.0025;closure.add(septum)
      const vialFill=createProfileLiquid({profile:vial.profile,assets:a,key:vialId,color:0xd7bd65});vial.group.add(vialFill.anchor);fluids.set(vialId,vialFill)
      const membraneId='filter:membrane:'+id,membrane=b.cylinder('direct-'+membraneId,.0175,.008,a.plastic(0xe4e1ce));const inlet=b.cylinder('filter-male-inlet',.0025,.006,a.plastic(0xe4e1ce));inlet.position.y=.007;membrane.add(inlet);const outlet=b.cylinder('filter-outlet',.002,.010,a.plastic(0xe4e1ce));outlet.position.y=-.009;membrane.add(outlet);membrane.userData.pickPoint=new THREE.Vector3(0,0,.013);membrane.position.set(.10+index*.055,.80,.38);root(membraneId,membrane,reagentName(id.replace(/^vial:/,''))+'独立滤膜',true)
    }
    for(const [index,id] of secondIds.entries()){
      const label=reagentName(ids[index])+' · 槲皮素分析'
      const vial=b.vessel('direct-'+id,'tube',.0057,.029,label,false,{appearance:'glass',closure:'screw',clarity:true})
      scene.add(vial.group);root(id,vial.group,label,true);vial.group.userData.pickBodyHeight=.022;vial.group.userData.mouthHeight=.0324;cap(id,vial.group)
      const fill=createProfileLiquid({profile:vial.profile,assets:a,key:id,color:0xd7bd65});vial.group.add(fill.anchor);fluids.set(id,fill)
      // Both analytical methods receive independent numbered wells below.
    }
    for(const child of [...vialRack.children])if(child.name.startsWith('vial-number-seat')){child.removeFromParent();parts.delete(child.userData.directId)}
    const allVials=[...ids.map(id=>'vial:'+id),...secondIds]
    for(const [index,id] of allVials.entries()) {
      const bank=Math.floor(index/24),slot=index%24
      let owner:THREE.Object3D=vialRack
      if(bank){
        if(!additionalVialRacks.has(bank)){
          const copy=cloneAppearance(vialRack)
          for(const child of [...copy.children])if(child.name.startsWith('vial-number-seat'))child.removeFromParent()
          copy.position.copy(vialRack.position).add(new THREE.Vector3(.36*bank,0,.36));scene.add(copy);additionalVialRacks.set(bank,copy)
        }
        owner=additionalVialRacks.get(bank)!;owner.visible=true;vialBench.visible=true
      }
      const x=-.09+(slot%6)*.035,z=-.06+Math.floor(slot/6)*.04
      const seat=b.cylinder('vial-number-seat-'+index,.010,.002,a.plastic(0x527a70));seat.position.set(x,.007,z);owner.add(seat)
      reg('vial-rack:'+id,seat,reagentName(id.replace(/^vial:/,''))+'独立编号瓶位');mount('vial-rack:'+id,owner,x,.034,z,.006)
    }
  }
  function buildChemAssets(r:LabRoute,s:RouteSession){
    for(const obj of reagentRoots){obj.removeFromParent();const id=obj.userData.directId;roots.delete(id);parts.delete(id);parts.delete(id+':cap')}
    reagentRoots=[]
    for(const [id,fill] of fluids){fill.dispose();fluids.delete(id)}
    for(const [id,obj] of [...roots])if(id.startsWith('sample:')||id.startsWith('vial:')||id.startsWith('filter:membrane:')||id.startsWith('aliquot:')||id==='acid-balance'||id==='standard:rutin'||id==='standard:quercetin'){
      parts.get(id+':cap')?.removeFromParent();obj.removeFromParent();roots.delete(id);parts.delete(id);parts.delete(id+':cap')
    }
    if(r.id==='chem-synthesis'){
      buildSampleVials(['chem:product'])
      const obj=roots.get('chem:product')!
      obj.userData.mouthHeight=.069;obj.userData.bodyHeight=.067
      const fill=createProfileLiquid({profile:[{y:.006,radius:.010},{y:.013,radius:.012},{y:.060,radius:.012}],assets:a,key:'chem-product-9',color:0xd7bc64})
      obj.add(fill.anchor);fluids.set('chem:product',fill)
      for(const [id,mouth,radius,capacity] of [['reagent:cd3od',.060,.008,1500],['chem:nmr:prep',.055,.006,1000]] as const){const vessel=roots.get(id)!;vessel.userData.mouthHeight=mouth;vessel.userData.bodyHeight=mouth;vessel.userData.capacityUl=capacity;const liquid=createProfileLiquid({profile:[{y:.002,radius:radius*.85},{y:.006,radius},{y:mouth-.005,radius}],assets:a,key:id,color:id==='reagent:cd3od'?0xb9d5cf:0xdfc77b});vessel.add(liquid.anchor);fluids.set(id,liquid)}
      return
    }
    buildStocks(r)
    buildSampleVials(sampleIds(s),acidSecondVialIds(s))
    for(const id of sampleIds(s)){
      const obj=roots.get(id)!
      obj.userData.mouthHeight=.127;obj.userData.bodyHeight=.128
      const fill=createProfileLiquid({profile:[{y:.007,radius:.008},{y:.02,radius:.010},{y:.116,radius:.011}],assets:a,key:id,color:0xd7bc64})
      obj.add(fill.anchor);fluids.set(id,fill)
    }
    for(const [index,id] of [...sampleIds(s).map(id=>'aliquot:'+id),'acid-balance'].entries()){
      const name=id==='acid-balance'?'配平管':reagentName(id)+' 离心份'
      const v=b.vessel(id,'tube',.0065,.039,name,false,{appearance:'polypropylene',closure:'hinged',clarity:true})
      const seat=mountWorld('rack:'+(id==='acid-balance'?15:index))!
      v.group.position.copy(seat);root(id,v.group,name,true)
      v.group.userData.pickBodyHeight=.020;v.group.userData.mouthHeight=.041;cap(id,v.group)
      const fill=createProfileLiquid({profile:v.profile,assets:a,key:id,color:id==='acid-balance'?0xacc9ce:0xd7bd65})
      v.group.add(fill.anchor);fluids.set(id,fill)
    }
    for(const [index,name] of ['芦丁','槲皮素'].entries()){
      const id=index===0?'standard:rutin':'standard:quercetin'
      const v=b.vessel(id,'tube',.0057,.029,name+'标准品',false,{appearance:'glass',closure:'screw',clarity:true})
      v.group.position.set(1.08+index*.055,.798,.42);root(id,v.group,name+'标准品',true)
      v.group.userData.pickBodyHeight=.022
      const fill=createProfileLiquid({profile:v.profile,assets:a,key:id,color:0xe4dba1})
      v.group.add(fill.anchor);fluids.set(id,fill)
    }
    const isoFill=createProfileLiquid({profile:standard.profile,assets:a,key:'standard-acid',color:0xe4dba1})
    standard.group.add(isoFill.anchor);fluids.set('standard:isoquercitrin',isoFill)
  }
  function samplerIndex(s:RouteSession,id:string){
    if(s.routeId==='chem-acid'){
      if(id==='standard:rutin'||id==='standard:quercetin')return 0
      if(id==='standard:isoquercitrin')return 1
      if(id.startsWith('vial:quercetin:'))return Math.max(0,acidSecondVialIds(s).indexOf(id))+1
      return Math.max(0,vialIds(s).indexOf(id))+2
    }
    if(id==='standard:isoquercitrin')return 0
    if(id==='niu:quercetin-standard')return 1
    return Math.max(0,vialIds(s).indexOf(id))+(s.routeId==='R3'?2:1)
  }
  let activeZone='prep', visibilityZone=''
  const zoneObjects=new Set<string>()
  const fades=new Map<THREE.Object3D,{from:number;to:number;start:number}>()
  const baseOpacities=new Map<THREE.Material,{opacity:number;transparent:boolean;depthWrite:boolean}>()
  function showObject(object:THREE.Object3D,show:boolean){
    object.userData.presentationVisible=show
    const target=show?1:0
    if(object.userData.fadeTarget===target){object.visible=show||fades.has(object);return}
    object.userData.fadeTarget=target
    object.traverse(child=>{if(!(child instanceof THREE.Mesh))return
      if(!child.userData.fadeMaterial){child.material=Array.isArray(child.material)?child.material.map(m=>m.clone()):child.material.clone();child.userData.fadeMaterial=true;child.userData.independentHighlight=true}
      for(const m of Array.isArray(child.material)?child.material:[child.material])if(!baseOpacities.has(m))baseOpacities.set(m,{opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite})
    })
    const from=object.userData.fadeValue??(object.visible?1:0)
    if(Math.abs(from-target)<1e-7){object.userData.fadeValue=target;object.visible=show;fades.delete(object);return}
    object.visible=true;fades.set(object,{from,to:target,start:sceneNow()})
  }
  function arrangeStep(s:RouteSession){
    const step=currentStep(s)
    if(s.routeId==='chem-synthesis'){
      activeZone=/sample|identify|report/.test(step.id)?'analysis':'reaction'
      const support=roots.get('tool-rack')!
      support.position.set(-2.03,.55,1.78);home.set('tool-rack',support.position.clone())
      const box=roots.get('tipbox')!
      box.position.set(-2.20,.55,1.73);home.set('tipbox',box.position.clone())
      const waste=roots.get('waste')!
      waste.position.set(-1.89,.55,1.77);home.set('waste',waste.position.clone())
      vialRack.position.set(-1.51,.55,1.69);home.set('vial-rack',vialRack.position.clone())
      home.set('tool:P20',new THREE.Vector3(-2.08,.565,1.78));home.set('tool:P200',new THREE.Vector3(-1.99,.565,1.78))
      scene.updateMatrixWorld(true);return
    }
    vialRack.position.set(1.18,.79,.30);home.set('vial-rack',vialRack.position.clone())
    if(s.routeId==='chem-acid'){
      activeZone=/spin|filter|lc-|report/.test(step.id)?'analysis':/prime|rutin|prepare/.test(step.id)?'prep':'reaction'
      const centrifugeRack=roots.get('rack')!
      centrifugeRack.position.set(1.92,.785,-.12);home.set('rack',centrifugeRack.position.clone())
      const holder=roots.get('glass-tool-rack')!
      holder.position.set(-2.18,.553,1.77);home.set('glass-tool-rack',holder.position.clone())
      for(const [index,id] of ['P5','P10'].entries())home.set('tool:'+id,new THREE.Vector3(-2.215+index*.07,.583,1.77))
      for(const obj of reagentRoots)home.set(obj.userData.directId,new THREE.Vector3(-2.28,.553,1.54))
      for(const [index,id] of sampleIds(s).entries())home.set('filter:membrane:'+id,new THREE.Vector3(.75+index*.045,.81,.42))
      scene.updateMatrixWorld(true)
      return
    }
    activeZone=/filter|hplc|tlc|lcms|report|analysis-handoff/.test(step.id)||step.kind==='hplc'||step.kind==='report'?'analysis':/sample|quench|heat|place|mix|enzyme|incubat|culture|convert|feed|prewarm/.test(step.id)||step.kind==='timeline'||step.kind==='settings'||step.kind==='mass'?'reaction':'prep'
    const put=(id:string,x:number,z:number,y=.79)=>{const obj=roots.get(id);if(!obj)return;obj.position.set(x,y,z);home.set(id,obj.position.clone())}
    put('tipbox',-.33,-.015);put('tool-rack',-.27,.25);put('glass-tool-rack',-.64,.26);put('waste',-.57,.02)
    put('ice',-.35,-.30);put('enzyme-rest',-.05,.12)
    put('reaction-home',.52,.20)
    const reactionHome=home.get('reaction')!;reactionHome.set(.52,.80,.20)
    put('rack',.88,.06,.785)
    for(const [i,obj]of reagentRoots.entries()){
      const id=obj.userData.directId,isCold=obj.userData.bodyHeight<.08
      const pos=isCold?roots.get('ice')!.position.clone().add(new THREE.Vector3(id.endsWith('sus')?0:-.085,.032,-.047)):new THREE.Vector3(-.08+(i%4)*.105,.79,-.18-Math.floor(i/4)*.16)
      
      home.set(id,pos)
    }
    for(const [i,id]of (['P20','P200','P5','P10'] as ToolId[]).entries())home.set('tool:'+id,new THREE.Vector3(i<2?-.315+(i*.09):-.675+(i-2)*.07,i<2?.802:.82,i<2?.25:.26))
    for(const [i,id]of sampleIds(s).entries())home.set('filter:membrane:'+id,new THREE.Vector3(.75+i*.045,.81,.42))
    for(const [i,id]of sampleIds(s).entries())home.set(id,mountWorld('rack:'+i)!.add(new THREE.Vector3(0,-.039,0)))
    scene.updateMatrixWorld(true)
  }
  function stepVisibility(s:RouteSession){
    if(visibilityZone.startsWith(route!.id+':')&&(actionAnimation||panelMotion||sceneNow()<cameraHoldUntil||physical(s).busyUntil)){
      for(const obj of roots.values())if(obj.userData.fadeTarget!==undefined)obj.visible=obj.userData.fadeTarget===1||fades.has(obj)
      return
    }
    const step=currentStep(s),want=instruction(s),p=physical(s)
    if(s.routeId==='chem-synthesis'){
      const keep=new Set([want.source,want.target??'','chem:flask'])
      if(s.planId!=='scheme-2002'&&step.id==='chem-a-6'&&p.cursor<9)
        for(const id of ['chem:separation','chem:sep-stopper','chem:sep-valve','chem:sep-upper'])keep.add(id)
      if(['chem-a-isolate','chem-a-6','chem-a-9'].includes(step.id))
        for(const id of ['chem:column-valve','chem:column-feed','chem:fraction-rack','chem:fraction:product'])keep.add(id)
      if(s.planId==='scheme-2002'&&step.id==='chem-a-9')for(const {id} of chemicalStation.parts)if(id.startsWith('chem:pd:'))keep.add(id)
      if(s.planId==='scheme-2002')for(const [id,obj] of roots)if(id.startsWith('chem:feed:')&&obj.userData.feedApplicable)keep.add(id)
      if(step.id==='chem-a-isolate'){
        if(p.processed['chem:a:solid'])keep.add('chem:crystal-dish')
        if(want.source==='balance:tare'||want.target==='balance:pan'||p.locations['chem:crystal-dish']==='balance:pan')keep.add('balance')
      }
      if(step.kind==='transfer')for(const id of [step.source,transferTarget(s),'chem:product','vial:chem:product','vial-rack','tool:P200','tool-rack','tipbox','waste'])keep.add(id)
      if(step.id.startsWith('chem-a-nmr-'))for(const id of ['chem:nmr:prep','reagent:cd3od','nmr:tube',...(step.id==='chem-a-nmr-mix'?['vortex']:[])])keep.add(id)
      if(step.id==='chem-a-nmr'||step.id==='chem-a-identify'){
        for(const id of ['nmr','nmr-console','vial:chem:product','vial-rack'])keep.add(id)
        if(p.processed['nmr:tube'])keep.add('nmr:tube')
        for(const item of s.nmrSamples??[])keep.add(item.id)
      }
      for(const [id,obj] of roots)showObject(obj,keep.has(id)||id==='nmr-console'&&[...keep].some(key=>key.startsWith('nmr:'))||[...keep].some(key=>key.startsWith(id+':')))
      return
    }
    if(s.routeId==='chem-acid'){
      const acidSample=want.source.startsWith('syringe-fill:')?want.source.slice(13):want.source.replace(/:cap$/,'')
      const keep=new Set<string>([acidSample,want.target??'',...want.focus,...step.focus])
      if(step.kind==='transfer')for(const id of [step.source,transferTarget(s),'tool:'+step.tool,toolSpecs[step.tool].micro?'tool-rack':'glass-tool-rack',...(toolSpecs[step.tool].micro?['tipbox','waste']:[])])keep.add(id)
      if(/load|start|wait|sample|spin/.test(step.id))sampleIds(s).forEach(id=>keep.add(id))
      if(step.id==='chem-b-spin')for(const id of ['centrifuge',...extraCentrifuges.map((_,index)=>'centrifuge:bank:'+(index+1)),'rack',...Object.keys(p.volumes).filter(id=>id.startsWith('aliquot:')||id==='acid-balance')])keep.add(id)
      if(step.id==='chem-b-filter'){
        for(const id of ['filter','filter:consumables','filter-waste','vial-rack','rack',...sampleIds(s).map(id=>'aliquot:'+id),...vialIds(s),...sampleIds(s).map(id=>'filter:membrane:'+id)])keep.add(id)
      }
      if(step.id.startsWith('chem-b-lc')){
        const second=step.id==='chem-b-lc-quercetin'&&p.cursor>0
        for(const id of ['hplc','terminal','hplc:tray','hplc:lid','vial-rack',...(second?acidSecondVialIds(s):vialIds(s)),...p.loaded])keep.add(id)
      }
      for(const [id,obj] of roots){
        if(id.startsWith('chem:tube:')&&!sampleIds(s).includes(id)){fades.delete(obj);delete obj.userData.fadeTarget;obj.visible=false;obj.userData.presentationVisible=false;continue}
        const show=keep.has(id)||[...keep].some(key=>key.startsWith(id+':'))||(id==='terminal'&&keep.has('hplc'))
        showObject(obj,show)
      }
      return
    }
    const keep=new Set<string>([want.source,want.target??'',...want.focus])
    if(step.kind==='transfer'){
      for(const id of [step.source,transferTarget(s),'tool:'+step.tool,toolSpecs[step.tool].micro?'tool-rack':'glass-tool-rack','tipbox','waste'])keep.add(id)
      if(step.cold){keep.add('ice');keep.add('enzyme-rest')}
    }
    if(activeZone==='reaction'){if(step.kind!=='transfer'||p.locations.reaction==='equipment:slot'||want.source.startsWith('equipment:'))keep.add('equipment');keep.add('reaction');keep.add('reaction-home');keep.add('rack')}
    if(activeZone==='prep'){keep.add('reaction');keep.add('reaction-home');keep.add('ice');for(const obj of reagentRoots)keep.add(obj.userData.directId)}
    if(/filter|prepare/.test(step.id)){keep.add('filter');keep.add('filter:consumables');keep.add('filter-waste');keep.add('rack');keep.add('vial-rack');for(const id of sampleIds(s)){keep.add(id);keep.add('vial:'+id);keep.add('filter:membrane:'+id)}}
    if(step.id==='niu-peak-run'){for(const id of ['hplc','terminal','hplc:tray','hplc:lid','vial-rack','vial:sample:BSCG','standard:isoquercitrin','niu:quercetin-standard'])keep.add(id)}
    if(step.kind==='mass')for(const id of ['balance','boat','spatula','spatula-rest','solid:quercetin','reaction','reaction-home'])keep.add(id)
    if(step.kind==='hplc'||step.kind==='report'){
      for(const id of ['hplc','hplc:tray','hplc:lid','terminal','standard:isoquercitrin','vial-rack',...vialIds(s)])keep.add(id)
      if(s.routeId==='R3')keep.add('niu:quercetin-standard')
    }
    if(step.id.includes('quench')){keep.add('quench');for(const id of sampleIds(s))keep.add(id)}
    if(step.id==='study:run'&&s.planId?.startsWith('zhang-'))
      for(const id of ['od600','od:blank','od:cuvette','od:cuvette-rest','od:sample-rest'])keep.add(id)
    if(step.id==='r2-tlc'){keep.add('rack');keep.add('vial-rack');for(const id of sampleIds(s))keep.add(id)}
    for(const id of [...keep]){const obj=parts.get(id);for(let parent=obj?.parent;parent;parent=parent.parent)if(parent.userData.directId)keep.add(parent.userData.directId);const location=p.locations[id];if(location)keep.add(location)}
    const zoneKey=route!.id+':'+activeZone
    if(visibilityZone!==zoneKey){zoneObjects.clear();visibilityZone=zoneKey}
    for(const id of keep)zoneObjects.add(id)
    for(const [id,obj]of roots){
      const show=!id.startsWith('tlc')&&(zoneObjects.has(id)||[...zoneObjects].some(k=>k.startsWith(id+':')))
      showObject(obj,show)
    }
    for(const id of sampleIds(s))if(roots.get(id)?.visible)roots.get('rack')!.visible=true
    // Attached caps inherit owner visibility; unrelated stock is stored out of view.
  }
  function operationFocus():string[] {
    if(session&&['hplc:start','hplc:screen'].includes(instruction(session).source))
      return ['hplc:tray','hplc:lid','terminal']

    if(session&&session.routeId==='chem-acid'&&currentStep(session).id==='chem-b-spin'&&['centrifuge:start','centrifuge:lid'].includes(instruction(session).source))
      return ['centrifuge',...extraCentrifuges.filter(entry=>entry.root.visible).map((_,index)=>'centrifuge:bank:'+(index+1))]

    if(!session)return ['reaction','tipbox']
    const step=currentStep(session),want=instruction(session)
    if(session.routeId==='chem-acid'){
      if(want.source==='notebook')return ['chem:rack','chem:bath']
      if(want.source.startsWith('hplc:'))return [want.source,...(want.source==='hplc:lid'?['hplc:tray']:['terminal'])]
      if(want.kind==='panel'&&!parts.has(want.source))return step.focus
      const ids=[want.source,want.target].filter((id):id is string=>!!id&&parts.has(id))
      if(step.kind==='transfer'&&(want.source.startsWith('tool:')||want.kind==='adjust'))return ['tool:'+step.tool,...(want.target?[want.target]:physical(session).dock?[physical(session).dock!]:[])]
      return ids.length?ids:step.focus
    }
    if(session.routeId==='chem-synthesis'&&step.kind==='transfer'){
      if(want.source.endsWith(':cap'))return [want.source,want.source.slice(0,-4)]
      const target=want.target??physical(session).dock
      return ['tool:P200',...(target?[target]:want.source.startsWith('tool:')?[]:[want.source])]
    }
    // A loose cap and its owner are the active work area, even when the next
    // handoff uses an instrument on a different bench. Do not frame that whole room.
    if(want.source.endsWith(':cap'))return [want.source,want.source.slice(0,-4)]
    if(session.routeId==='chem-synthesis'&&step.id==='chem-a-nmr'){
      if(want.source==='nmr:wipe')return ['nmr:tube','nmr:wipe']
      if(want.source==='a-nmr-prepare')return ['vial:chem:product','nmr:tube']
      if(want.source==='nmr:tube')return ['nmr:tube','nmr:slot']
    }
    if(session.routeId==='chem-synthesis'&&session.planId!=='scheme-2002'&&step.id==='chem-a-6'&&physical(session).cursor<9)
      return ['chem:separation','chem:sep-stopper','chem:sep-valve','chem:sep-upper']
    if(chemistryActive()&&chemicalStation.diagnostics().workup.visible&&want.kind==='panel')return chemicalStation.diagnostics().workup.filterVisible?['chem:filtration']:['chem:rotavap','chem:rotavap-bath']
    if(chemistryActive()){
      const ids=[want.source,want.target,...step.focus].filter((id):id is string=>!!id&&id!=='chem:hood'&&parts.has(id)&&objectIsVisible(parts.get(id)!))
      return ids.length?ids:['chem:hood']
    }
    if(step.id==='study:run'&&session.planId?.startsWith('zhang-'))
      return ['od600','od:blank','od:cuvette',...(want.target?[want.target]:[])]
    if(step.id==='r2-tlc')return ['rack',...sampleIds(session)]
    if(want.source==='notebook')return ['reaction','tipbox',step.kind==='transfer'?'tool:'+step.tool:'tool:P20']
    if(want.source.startsWith('quench:'))return ['quench',...sampleIds(session).filter(id=>physical(session!).locations[id]==='quench:slot')]
    if(want.source.startsWith('vortex:'))return ['vortex',...[...roots].filter(([id])=>physical(session!).locations[id]==='vortex').map(([id])=>id)]
    if(want.source.startsWith('equipment:'))return ['equipment',...(physical(session).locations.reaction==='equipment:slot'?['reaction']:[])]
    if(want.source==='hplc:start'||want.source==='hplc:screen')return ['hplc','terminal']
    const ids=[want.source,...(want.target?[want.target]:[])].filter(id=>parts.has(id))
    if(want.source==='mass-confirm')return ['balance','boat']
    if(want.source==='glass-volume'&&step.kind==='transfer')return ['tool:'+step.tool]
    if(want.kind==='panel'||!ids.length)return step.kind==='settings'||step.kind==='timeline'?['equipment','reaction']:step.id.includes('hplc')?['hplc:tray','terminal']:step.id.includes('filter')?['filter',...sampleIds(session)]:['reaction','equipment']
    if(step.kind==='transfer'){
      if(isPipetteButton(want.source)||want.kind==='adjust')return ['tool:'+step.tool,...(physical(session).dock?[physical(session).dock!]:[step.source,transferTarget(session)])]
      if(want.kind==='tap'&&want.source.startsWith('tool:'))return [want.source,toolSpecs[step.tool].micro?'tipbox':'glass-tool-rack']
    }
    if(want.source.endsWith(':cap'))return [want.source.slice(0,-4),want.source]
    if(want.source==='filter:start')return ['filter','filter:start',...vialIds(session).filter(id=>physical(session!).locations[id]==='filter:receiver')]
    if(want.source==='hplc:lid')return ['hplc:tray','hplc:lid']
    if(want.source==='equipment:lid')return ['equipment','reaction']
    return ids
  }
  function physicalSolids(exclude?:THREE.Object3D):Solid[]{
    const solids:Solid[]=[]
    scene.traverse(object=>{
      if(!(object instanceof THREE.Mesh)||!objectIsVisible(object)||object.userData.guidanceOnly||object===exclude||exclude&&isChild(object,exclude))return
      if(exclude&&object.parent?.userData.owner===exclude)return
      if(/liquid|solution|water-surface|stream|grain|marker|label|shadow|halo|highlight|well-number|floor-seam/i.test(object.name))return
      if(object.geometry instanceof THREE.PlaneGeometry)return
      const bounds=new THREE.Box3().setFromObject(object),size=bounds.getSize(new THREE.Vector3())
      if(Math.max(size.x,size.y,size.z)<.008||Math.min(size.x,size.y,size.z)<.001)return
      solids.push({box:bounds,object})
    })
    return solids
  }
  let transportBlocks=0,transportFailure:unknown=null
  function objectPath(obj:THREE.Object3D,from:THREE.Vector3,to:THREE.Vector3,entryDirection:'above'|'below'|'front'='above',targetId?:string):THREE.Vector3[]|null {
    const parent=obj.parent;if(!parent)return null
    const saved=obj.position.clone()
    obj.position.copy(from);obj.updateWorldMatrix(true,true)
    const origin=obj.getWorldPosition(new THREE.Vector3()),shape=new THREE.Box3().setFromObject(obj)
    const end=parent.localToWorld(to.clone())
    const ports:THREE.Vector3[]=[]
    if(obj.userData.directId?.endsWith(':cap')&&!obj.name.includes('hinge')){const height=Math.max(shape.max.y,end.y+shape.max.y-origin.y)+.10;ports.push(new THREE.Vector3(origin.x,height,origin.z),new THREE.Vector3(end.x,height,end.z))}
    if(targetId==='equipment:slot'&&session?.routeId==='R3'){const equipment=roots.get('equipment')!.getWorldPosition(new THREE.Vector3());ports.push(new THREE.Vector3(end.x,0,equipment.z+.205+.10),new THREE.Vector3(end.x,0,.60),new THREE.Vector3(origin.x,0,.60))}
    if(targetId==='filter-waste'){const rim=new THREE.Box3().setFromObject(filterWaste).max.y;ports.push(new THREE.Vector3(end.x,rim-(shape.min.y-origin.y)+.012,end.z))}
    if((obj.userData.directId==='nmr:tube'||obj.userData.directId?.startsWith('nmr:batch:'))&&targetId?.startsWith('nmr:slot')&&origin.z>1.3){
      // A long tube prepared inside the hood first leaves through the open sash.
      // It then passes around the side before rising to the external carousel.
      // Every connecting edge still uses the full-shell collision check below.
      const top=new THREE.Box3().setFromObject(chemicalStation.group.getObjectByName('hood-worktop')!),front=top.max.z+.08
      ports.push(new THREE.Vector3(origin.x,origin.y,front),new THREE.Vector3(end.x,origin.y,front),new THREE.Vector3(end.x,end.y+.06,front),new THREE.Vector3(end.x,end.y+.06,end.z))
    }
    const gasFlask=obj.userData.directId==='chem:flask'&&session?.planId==='scheme-2002'&&currentStep(session).id==='chem-a-9'
    const path=transportPath(origin,end,shape,physicalSolids(obj),(reason,solids)=>{transportFailure={id:obj.userData.directId,reason,from:origin.toArray(),to:end.toArray(),shape:[shape.min.toArray(),shape.max.toArray()],blockers:solids.map(s=>({name:s.object?.name,bounds:[s.box.min.toArray(),s.box.max.toArray()]}))}},targetId==='equipment:slot'&&session?.routeId==='R3'||gasFlask&&targetId==='chem:stir-seat'?'front':entryDirection,ports,obj.userData.directId?.startsWith('filter:membrane:')&&physical(session!).locations[obj.userData.directId]==='filter:slot'?'below':obj.userData.directId==='reaction'&&session?.routeId==='R3'&&physical(session).locations.reaction==='equipment:slot'||gasFlask&&physical(session!).locations['chem:flask']==='chem:stir-seat'?'front':obj.userData.directId==='chem:pd:receiver'?'surface':'above')
    obj.position.copy(saved);obj.updateWorldMatrix(true,true)
    return path
  }
  function dropPose(obj:THREE.Object3D,source:string,target:string):THREE.Vector3 {
    const saved=obj.position.clone(),rotation=obj.rotation.clone(),seat=obj.userData.seat
    if(source.startsWith('tool:'))dockTool(obj,source.slice(5) as ToolId,target)
    else {
      const id=target==='rack'?'rack:'+Math.max(0,sampleIds(session!).indexOf(source)):target==='enzyme-rest'?'enzyme-rest:'+(source.endsWith('sus')?1:0):target==='hplc:tray'?'sampler:'+samplerIndex(session!,source):target
      if(!mountObject(obj,id))obj.position.copy(target==='ice'?home.get(source)!:operationPoint(target))
      if(target==='filter-waste'){const n=Math.max(0,sampleIds(session!).indexOf(source.replace('filter:membrane:','')));obj.position.copy(filterWaste.localToWorld(new THREE.Vector3(-.05+(n%3)*.05,.018+Math.floor(n/6)*.026,-.025+(Math.floor(n/3)%2)*.05)))}
      if(source==='boat'&&target==='reaction')obj.position.copy(operationPoint('reaction')).add(new THREE.Vector3(-.04,.025,0))
      if(source==='spatula'&&target==='solid:quercetin')obj.position.copy(operationPoint(target)).add(new THREE.Vector3(0,.005,-.07))
    }
    const to=obj.position.clone();obj.position.copy(saved);obj.rotation.copy(rotation)
    if(seat===undefined)delete obj.userData.seat;else obj.userData.seat=seat
    return to
  }
  function dropClear(obj:THREE.Object3D,source:string,target:string):boolean {
    transportFailure=null;const path=objectPath(obj,obj.position,dropPose(obj,source,target),target==='filter:slot'?'below':'above',target)
    if(!path){delete obj.userData.validatedMotionPath;transportBlocks++;callbacks.hover('移动通道被实体遮挡，请检查上盖和装载位置。')}else obj.userData.validatedMotionPath=path
    return !!path
  }
  let panelCameraBounds:THREE.Box3[]=[]
  let obstacleFrame=-1, obstacleBoxes:THREE.Box3[]=[]
  let lastSafeCamera:THREE.Vector3|null=null, cameraCuts=0, cameraBlocks=0
  function cameraObstacles():THREE.Box3[]{
    if(obstacleFrame===frame)return obstacleBoxes
    obstacleFrame=frame;obstacleBoxes=[]
    scene.updateMatrixWorld(true)
    // Discover visible physical meshes, including chemical devices, NMR and room
    // panels. Labels, guidance and liquid surfaces are not solid obstructions.
    obstacleBoxes=[...physicalSolids().map(({box})=>box.expandByScalar(cameraClearance)),...panelCameraBounds.map(box=>box.clone().expandByScalar(cameraClearance))]
    return obstacleBoxes
  }
  function cameraBlocked(point:THREE.Vector3):boolean {
    return cameraObstacles().some(bounds=>bounds.containsPoint(point))
  }
  function cameraPath(from:THREE.Vector3,to:THREE.Vector3):THREE.Vector3[]|null {
    return safeCameraPath(from,to,cameraObstacles())
  }
  function relocateCamera(position:THREE.Vector3,target:THREE.Vector3){
    // Invalid starts or disconnected free space use an exterior cut with a fade.
    // No interpolation through an instrument, even while the canvas is fading.
    canvas.animate([{opacity:0},{opacity:1}],{duration:240});cameraCuts++;lastSafeCamera=position.clone()
    camera.position.copy(position);controls.target.copy(target);cameraFlight=null
    controls.enableDamping=false;controls.update();controls.enableDamping=true
  }
  function pointOnCameraPath(path:THREE.Vector3[],progress:number):THREE.Vector3 {
    const lengths=path.slice(1).map((point,index)=>point.distanceTo(path[index]))
    let distance=progress*lengths.reduce((sum,length)=>sum+length,0)
    for(let i=0;i<lengths.length;i++){
      if(distance<=lengths[i])return path[i].clone().lerp(path[i+1],lengths[i]>0?distance/lengths[i]:1)
      distance-=lengths[i]
    }
    return path.at(-1)!.clone()
  }
  function contactClear(id:string,from:THREE.Vector3):boolean {
    const object=parts.get(id);if(!object||!objectIsVisible(object))return false
    const point=projected(object).unproject(camera)
    const direction=point.clone().sub(from),length=direction.length()
    const check=new THREE.Raycaster(from,direction.normalize(),0,Math.max(0,length-.015));check.camera=camera
    // Fixtures such as the hood are registered as parts, not movable roots.
    // Use the complete visible scene so a labelled contact cannot see through a wall.
    const first=check.intersectObjects(scene.children,true).find(h=>h.object instanceof THREE.Mesh&&isSelectableHit(h))
    return !first||first.object===object||isChild(first.object,object)
  }
  function fly(ids:string[],overview=false,contactIds?:string[]) {
    if(actionAnimation||panelMotion||down||sceneNow()<cameraHoldUntil||session&&physical(session).busyUntil){cameraDeferred=true;return}
    scene.updateMatrixWorld(true);obstacleFrame=-1
    const bounds=new THREE.Box3()
    for(const id of [...new Set(ids)]){const obj=parts.get(id)??roots.get(id);if(obj&&objectIsVisible(obj)){bounds.union(new THREE.Box3().setFromObject(obj));bounds.expandByPoint(operationPoint(id))}}
    if(bounds.isEmpty())return
    if(ids.some(id=>id.startsWith('chem:sep'))){
      const center=parts.get('chem:separation')!.getWorldPosition(new THREE.Vector3())
      bounds.expandByPoint(center.clone().add(new THREE.Vector3(-.18,-.29,-.07)))
      bounds.expandByPoint(center.clone().add(new THREE.Vector3(.18,.42,.24)))
    }
    bounds.expandByScalar(.012)
    const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3())
    const width=canvas.clientWidth,height=canvas.clientHeight,{left,right,top,bottom}=cameraViewport(width,height)
    const safeW=Math.max(120,right-left),safeH=Math.max(100,bottom-top),tan=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))
    const frontAccess=route?.id==='R3'&&session&&physical(session).locations.reaction==='equipment:slot'
    const corners:Array<THREE.Vector3>=[]
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])corners.push(new THREE.Vector3(x,y,z))
    const want=session?instruction(session):null,contacts=contactIds??(want?[want.source,...(want.target?[want.target]:[])].filter(id=>parts.has(id)):[])
    const fits=(cam:THREE.Camera)=>corners.every(v=>{const p=v.clone().project(cam),x=(p.x+1)*width/2,y=(1-p.y)*height/2;return p.z<1&&x>=left&&x<=right&&y>=top&&y<=bottom})
    if(!overview&&fits(camera)&&!cameraBlocked(camera.position)&&contacts.every(id=>contactClear(id,camera.position))){
      const projectedCorners=corners.map(v=>v.clone().project(camera))
      const coverage=Math.max((Math.max(...projectedCorners.map(p=>p.x))-Math.min(...projectedCorners.map(p=>p.x)))*width/(2*safeW),(Math.max(...projectedCorners.map(p=>p.y))-Math.min(...projectedCorners.map(p=>p.y)))*height/(2*safeH))
      if(coverage>.45)return
    }
    let best:{position:THREE.Vector3;target:THREE.Vector3;score:number}|null=null
    for(const direction of [[.18,frontAccess?.28:.85,1],[-.55,.65,1],[.6,.65,1],[.1,1.5,1],[0,.28,1]]){
      const dir=new THREE.Vector3(...direction).normalize(),rightV=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),dir).normalize(),upV=new THREE.Vector3().crossVectors(dir,rightV).normalize()
      let distance=overview?2.2:Math.max(.18,Math.max(size.x,size.y,size.z)/(2*tan)*.65)
      const target=new THREE.Vector3(),testCamera=camera.clone()
      for(let i=0;i<50;i++){
        const ndcX=((left+safeW/2)/width)*2-1,ndcY=1-((top+safeH/2)/height)*2
        target.copy(center).addScaledVector(rightV,-ndcX*distance*tan*camera.aspect).addScaledVector(upV,-ndcY*distance*tan)
        testCamera.position.copy(target).addScaledVector(dir,distance);testCamera.lookAt(target);testCamera.updateMatrixWorld()
        if(fits(testCamera)&&!cameraBlocked(testCamera.position))break
        distance*=1.055
      }
      const occluded=contacts.filter(id=>!contactClear(id,testCamera.position)).length
      const score=(fits(testCamera)?0:10000)+occluded*1000+distance+testCamera.position.distanceTo(camera.position)*.08
      if(!cameraBlocked(testCamera.position)&&(!best||score<best.score))best={position:testCamera.position.clone(),target:target.clone(),score}
      if(occluded===0&&fits(testCamera))break
    }
    if(best){
      const path=cameraPath(camera.position,best.position)
      if(path)cameraFlight={from:camera.position.clone(),to:best.position,fromTarget:controls.target.clone(),target:best.target,start:sceneNow(),path}
      else relocateCamera(best.position,best.target)
    }
  }
  function startPanelMotion(kind:string){
    panelCameraBounds=[]
    if(kind.startsWith('syringe-fill:')){
      const id=kind.slice(13),obj=roots.get(id),origin=home.get(id)
      if(obj&&origin){
        // Reserve the complete rotating vessel envelope before the pouring motion.
        // The sin(pi*t) translation stays on this segment; a pivot-centred sphere
        // encloses every rotation, rather than checking just the starting pose.
        const pivot=obj.getWorldPosition(new THREE.Vector3()),shape=new THREE.Box3().setFromObject(obj)
        let radius=0
        for(const x of [shape.min.x,shape.max.x])for(const y of [shape.min.y,shape.max.y])for(const z of [shape.min.z,shape.max.z])radius=Math.max(radius,pivot.distanceTo(new THREE.Vector3(x,y,z)))
        const pour=operationPoint('filter').add(new THREE.Vector3(-.025,.04,0))
        panelCameraBounds=[new THREE.Box3().setFromPoints([origin,pour]).expandByScalar(radius+.002)]
        obstacleFrame=-1
        if(cameraBlocked(camera.position)){
          // Choose an exterior shot before the vessel moves, then fade into it.
          // A camera path cannot be played concurrently through a future pour.
          cameraHoldUntil=0;fly(['filter',id],false,[])
          if(cameraFlight)relocateCamera(cameraFlight.to,cameraFlight.target)
        }
      }
    }
    cameraFlight=null;cameraHoldUntil=sceneNow()+3900;panelMotion={kind,start:sceneNow()};cameraDeferred=true
  }
  function pdPourClear(obj:THREE.Object3D):boolean {
    if(!session)return true
    const want=instruction(session)
    if(!want.motion)return true
    obj.updateWorldMatrix(true,true);chemicalStation.group.updateWorldMatrix(true,true)
    const localShape=new THREE.Box3().setFromObject(obj).applyMatrix4(obj.matrixWorld.clone().invert())
    const recipe=chemicalStation.pourRecipe(want.motion,want.source)
    const sweeps=pdPourSweeps(localShape,recipe.frame,96,recipe.pivot,recipe.mouth)
    const solids=physicalSolids(obj),blocked=solids.filter(s=>sweeps.some(box=>box.intersectsBox(s.box)))
    if(blocked.length){transportBlocks++;transportFailure={id:obj.userData.directId,reason:want.motion,blockers:blocked.map(s=>s.object?.name)};callbacks.hover('倒液所需空间被实体遮挡，本步保持原状。');return false}
    panelCameraBounds=[sweeps.reduce((a,b)=>a.union(b),new THREE.Box3())];obstacleFrame=-1
    if(cameraBlocked(camera.position)){
      cameraHoldUntil=0;fly([want.source,want.motion==='reagent-pour'?'chem:flask':want.motion==='resin-filter-pour'?'chem:filtration':want.motion==='column-pour'?'chem:column-feed':'chem:pd:funnel'],false,[])
      if(cameraFlight)relocateCamera(cameraFlight.to,cameraFlight.target)
      if(cameraBlocked(camera.position)){panelCameraBounds=[];obstacleFrame=-1;callbacks.hover('当前机位不能完整观察倒液，请重新聚焦。');return false}
    }
    return true
  }
  function fractionFor(id:string,volumes:Record<string,number>):number {
    if(id==='reagent:cd3od')return Math.min(.84,(volumes[id]??0)/1500)
    if(id==='chem:nmr:prep')return Math.min(.84,(volumes[id]??0)/1000)
    if(id==='chem:product')return Math.min(.84,(volumes[id]??0)/2000)
    if(id.startsWith('chem:tube:'))return Math.min(.84,(volumes[id]??0)/10000)
    if(id.startsWith('standard:'))return Math.min(.85,(volumes[id]??500)/1500)
    if(id==='reaction')return Math.min(.92,(volumes.reaction??0)/(route!.id==='R1'?1500:route!.id==='R2'?15000:250000))
    if(id.startsWith('sample:')||id.startsWith('vial:'))return Math.min(.85,(volumes[id]??0)/1500)
    return Math.max(.03,.65*(volumes[id]??100000)/100000)
  }
  function beginActionAnimation(obj:THREE.Object3D,fromPosition:THREE.Vector3,fromRotation:THREE.Euler,kind:string,targetId:string|undefined,stepId:string,beforeVolumes:Record<string,number>,settling=false) {
    // Dedicated separating-funnel motion owns these transforms throughout the action.
    if(['chem:sep-mix','chem:sep-pour'].includes(obj.userData.directId)||kind==='hold'&&session&&physical(session).pending?.motion)return
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
    if(!obj.parent)return
    if(obj.userData.motionStartWorld){fromPosition=obj.parent.worldToLocal(obj.userData.motionStartWorld.clone());delete obj.userData.motionStartWorld}
    cameraFlight=null
    const duration=targetId==='waste'?1700:targetId==='tipbox'?1900:settling?220:stepId==='r3-inoculum'?2200:kind==='drop'?1500:kind==='hold'?2200:/:cap$|:lid$/.test(obj.userData.directId??'')?400:220
    cameraDeferred=true
    cameraHoldUntil=sceneNow()+duration+resultPause()
    actionAnimation={obj,fromPosition,toPosition:obj.position.clone(),fromRotation,toRotation:obj.rotation.clone(),start:sceneNow(),duration,kind,targetId,stepId,settling,pourAfter:obj.userData.directId==='boat'&&targetId==='reaction'&&stepId==='r3-feed',fluidFrom:[...fluids.keys()].map(id=>[id,fractionFor(id,beforeVolumes)]),fluidTo:[...fluids.keys()].map(id=>[id,fractionFor(id,physical(session!).volumes)])}
    if(kind==='drop'&&obj.userData.movable||obj.userData.directId?.endsWith(':cap')&&!obj.name.includes('hinge')){
      actionAnimation.motionPath=obj.userData.validatedMotionPath??objectPath(obj,fromPosition,actionAnimation.toPosition,targetId==='filter:slot'?'below':'above',targetId)??undefined;delete obj.userData.validatedMotionPath
      if(actionAnimation.motionPath){const length=actionAnimation.motionPath.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(actionAnimation!.motionPath![i]),0);actionAnimation.duration=Math.max(duration,length*750);cameraHoldUntil=sceneNow()+actionAnimation.duration+resultPause()}
    }
    obj.position.copy(fromPosition);obj.rotation.copy(fromRotation);controls.enabled=false
    const id=obj.userData.directId??'',tip=toolTips.get(id.replace('tool:',''))
    if(targetId==='tipbox'&&tip)tip.visible=false
    if(targetId==='waste'&&tip) {
      tip.visible=true
      const falling=tip.clone();falling.visible=false;scene.add(falling);actionAnimation.fallingTip=falling
      const last=wasteTipsStored(resourceState(physical(session!)))-1;if(usedTips[last])usedTips[last].visible=false
    }
    if(id.includes(':plunger')){
      actionAnimation.tool=roots.get('tool:'+session!.selectedTool)
      actionAnimation.aspirating=!session!.cycleDispensed
      if(session!.cycleDispensed&&actionAnimation.tool)dockTool(actionAnimation.tool,session!.selectedTool,transferTarget(session!))
      actionAnimation.toolBase=actionAnimation.tool?.position.clone()
    }
  }
  function animationText(a:NonNullable<typeof actionAnimation>,t:number):string {
    let phases:string[]
    if(a.targetId==='tipbox')phases=['对准洁净枪头','下压安装','到位停顿','抬起移液器']
    else if(a.targetId==='waste')phases=['移至废弃盒','停顿','退下旧枪头','枪头落盒']
    else if(a.stepId==='r3-inoculum')phases=['无菌接近瓶口','种子液转移','液量稳定停顿','退出并准备关盖']
    else if(a.kind==='hold'&&a.obj.userData.directId?.includes('plunger'))phases=['柱塞受力','缓慢吸液／排液','液柱稳定停顿','释放并退出']
    else if(a.obj.userData.directId==='centrifuge:start')phases=['转子加速','稳定离心','减速','完全停止后开盖']
    else if(a.kind==='drop')phases=['接近真实操作点','接触停顿','位置稳定','退出']
    else phases=['准备','动作发生','状态稳定','完成']
    return phases[t<.3?0:t<.58?1:t<.8?2:3]
  }
  function equipmentVisibility(analysis:boolean,_detection:boolean) {
    const id=currentStep(session!).id,rid=route!.id
    for(const key of ['equipment','reaction','reaction-home']){const obj=roots.get(key);if(obj)obj.visible=true}
    for(const key of ['hplc','hplc:tray','hplc:lid','terminal'])roots.get(key)!.visible=analysis
    common.reagentTray.visible=false;vortex.visible=true;filter.visible=rid!=='R3';filterWaste.visible=rid!=='R3';centrifuge.visible=false;balance.visible=false
    quench.visible=rid==='R2';dryer.visible=false;separator.visible=false;tlc.visible=false;lcms.visible=false;od.visible=false
    boat.visible=false;spoon.visible=false
    for(const key of ['tipbox','waste','tool-rack','glass-tool-rack','ice','enzyme-rest','rack'])roots.get(key)!.visible=true
    roots.get('standard:isoquercitrin')!.visible=true
    for(const key of ['od:blank','od:cuvette-rest','od:sample-rest','od:cuvette'])roots.get(key)!.visible=false
    vialRack.visible=true
    for(const [key,obj] of roots)if(key.startsWith('filter:membrane:'))obj.visible=id.includes('filter')||id.includes('prepare')
    for(const tool of ['P20','P200','P5','P10'] as ToolId[])roots.get('tool:'+tool)!.visible=true
  }
  function operationPoint(id:string):THREE.Vector3 {
    const obj=parts.get(id)??roots.get(id)
    if(!obj)return mountWorld(id)??new THREE.Vector3()
    if(id==='ice'&&session){const source=roots.get(instruction(session).source);if(source){const origin=home.get(instruction(session).source)!;return origin.clone().add(new THREE.Vector3(0,source.userData.bodyHeight??.05,0))}}
    if(id==='enzyme-rest'&&session)return mountWorld('enzyme-rest:'+(instruction(session).source.endsWith('sus')?1:0))!
    if(id==='rack'&&session){const i=Math.max(0,sampleIds(session).indexOf(instruction(session).source));return mountWorld('rack:'+i)!}
    if(id==='hplc:tray'&&session){const source=instruction(session).source,i=samplerIndex(session,source);return mountWorld('sampler:'+i)!}
    const mounted=mountWorld(id);if(mounted)return mounted
    if(obj.userData.mouthHeight){obj.updateWorldMatrix(true,false);return new THREE.Vector3(0,obj.userData.mouthHeight,0).applyMatrix4(obj.matrixWorld)}
    if(id==='waste'){const p=physical(session!),count=wasteTipsStored(resourceState(p)),i=Math.min(wasteTipCapacity-1,Math.max(0,count-(p.released&&p.dock==='waste'?1:0))),seat=wasteTipSeat(i);return obj.localToWorld(new THREE.Vector3(seat[0],.103,seat[2]))}
    if(id==='tipbox'){const used=session?cleanTipsUsed(resourceState(physical(session))):0,index=Math.min(cleanTipCapacity-1,Math.max(0,used-(session?.tipAttached&&physical(session).dock==='tipbox'?1:0)));return obj.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(-.09+(index%6)*.036,.064,-.05+Math.floor(index/6)*.033))}
    if(id==='filter:slot')return filterDisk.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.004,0))
    if(id==='filter')return syringe.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.07,0))
    const slot=parts.get(id+':slot');if(slot&&id!=='equipment')return new THREE.Box3().setFromObject(slot).getCenter(new THREE.Vector3())
    if(id==='vortex'){const bounds=new THREE.Box3().setFromObject(cup),center=bounds.getCenter(new THREE.Vector3());center.y=bounds.max.y;return center}
    const bounds=new THREE.Box3().setFromObject(obj),center=bounds.getCenter(new THREE.Vector3())
    if(id.endsWith(':slot')||id.startsWith('centrifuge:slot:')||id.startsWith('vial-rack:')||id.startsWith('glass-tool-rack:')||id==='hplc:tray')center.y=bounds.max.y
    return center
  }
  function toolWorkPoint(obj:THREE.Object3D):THREE.Vector3 {
    obj.updateWorldMatrix(true,false)
    const id=obj.userData.directId??''
    return new THREE.Vector3(0,/^tool:P(20|200)$/.test(id)?-.041:-.009,0).applyMatrix4(obj.matrixWorld)
  }
  function targetRadius(id:string):number {
    if(id==='waste'||id==='tipbox')return snapRadius
    if(id.startsWith('centrifuge:slot:')||id.startsWith('rack:'))return 24
    if(id==='reaction'||id.startsWith('sample:')||id.startsWith('vial:')||id.startsWith('reagent:'))return 20
    return 18
  }
  function targetAccessible(id:string,exclude?:THREE.Object3D):boolean {
    const p=operationPoint(id).project(camera),rect=canvas.getBoundingClientRect()
    const x=rect.left+(p.x+1)*rect.width/2,y=rect.top+(1-p.y)*rect.height/2
    if(mounts.has(id)){
      const point=operationPoint(id),from=camera.position.clone(),delta=point.clone().sub(from),distance=delta.length()
      const check=new THREE.Raycaster(from,delta.normalize(),0,Math.max(0,distance-.015));check.camera=camera
      return !check.intersectObjects(scene.children,true).some(h=>h.object instanceof THREE.Mesh&&isSelectableHit(h)&&h.object!==exclude&&!(exclude&&isChild(h.object,exclude))&&h.object!==parts.get(id)&&!h.object.userData.guidanceOnly)
    }
    if(id.startsWith('chem:'))return objectIsVisible(parts.get(id)!)
    if(session?.routeId==='chem-acid'&&id.startsWith('centrifuge:slot:'))return !!physical(session).caps['centrifuge:lid']
    if(session?.routeId==='chem-acid'&&id.startsWith('rack:'))return true
    return [[0,0],[-5,0],[5,0],[0,-5],[0,5]].some(([dx,dy])=>{const obj=hit(x+dx,y+dy,exclude);return !obj||obj.userData.directId===id||(mounts.has(id)&&obj.userData.directId===id.split(':')[0])||(id==='enzyme-rest'&&obj.userData.directId==='enzyme-rest')||(id==='filter:slot'&&obj.userData.directId==='filter')})
  }
  function dockTool(obj:THREE.Object3D,id:ToolId,dock:string) {
    const inShaker=route?.id==='R3'&&dock==='reaction'&&physical(session!).locations.reaction==='equipment:slot'
    const rotation=new THREE.Euler(inShaker?.82:0,0,0)
    const tipOffset=new THREE.Vector3(0,toolSpecs[id].micro?-.041:-.009,0).applyEuler(rotation)
    const point=operationPoint(dock)
    const fill=fluids.get(dock),step=session?currentStep(session):null
    if(fill&&step?.kind==='transfer'&&dock===step.source){fill.anchor.updateWorldMatrix(true,true);point.y=fill.surface.getWorldPosition(new THREE.Vector3()).y-.003}
    else {
      point.y+=dock==='waste'?.08:dock==='tipbox'?.055:-.01
      if(!toolSpecs[id].micro&&step?.kind==='transfer'&&dock===transferTarget(session!)){
        point.x+=dock.startsWith('sample:')?.007:route?.id==='R3'?.018:.009
      }
    }
    obj.position.copy(point).add(new THREE.Vector3(0,0,inShaker?.16:0)).sub(tipOffset);obj.rotation.copy(rotation)
  }
  const outline=new THREE.BoxHelper(new THREE.Object3D(),0x00cfff);outline.material.transparent=true;outline.material.opacity=1;outline.material.depthTest=false;outline.renderOrder=90;scene.add(outline);outline.visible=false
  const markerCanvas=document.createElement('canvas');markerCanvas.width=128;markerCanvas.height=128
  const markerContext=markerCanvas.getContext('2d')!;markerContext.strokeStyle='#fff';markerContext.lineWidth=8;markerContext.beginPath();markerContext.arc(64,64,42,0,Math.PI*2);markerContext.stroke();markerContext.fillStyle='#fff';markerContext.beginPath();markerContext.arc(64,64,7,0,Math.PI*2);markerContext.fill()
  const sourceMarker=new THREE.Sprite(new THREE.SpriteMaterial({color:0x00cfff,transparent:true,opacity:.8,depthTest:false,depthWrite:false}));sourceMarker.scale.setScalar(.009);scene.add(sourceMarker)
  const markerTexture=new THREE.CanvasTexture(markerCanvas);sourceMarker.material.map=markerTexture;sourceMarker.material.needsUpdate=true
  const targetMarker=new THREE.Sprite(new THREE.SpriteMaterial({map:markerTexture,color:0xffb000,transparent:true,depthWrite:false,depthTest:false}));targetMarker.visible=false;scene.add(targetMarker)
  const snapRadius=24
  const transferStream=b.cylinder('transfer-stream',.0012,.035,a.plastic(0xd8bd55));transferStream.visible=false;scene.add(transferStream)
  function showPipetteFill(id:ToolId,volume:number,progress:number){
    const spec=toolSpecs[id],liquid=toolLiquid.get(id)!
    const fraction=THREE.MathUtils.clamp(volume/spec.maxUl,0,1)
    liquid.visible=progress>.001&&fraction>0
    if(spec.micro){
      liquid.scale.y=Math.max(.001,progress*Math.cbrt(fraction))
      liquid.position.y=-.039+.014*liquid.scale.y
    }else{
      liquid.scale.y=.1+progress*fraction
      liquid.position.y=.005+.10*liquid.scale.y
    }
  }
  function capRestPoint(owner:THREE.Object3D,cap:THREE.Object3D):THREE.Vector3|null {
    if(cap.userData.looseCapRestPoint)return cap.userData.looseCapRestPoint.clone()
    owner.updateWorldMatrix(true,false);cap.updateWorldMatrix(true,true)
    const source=owner.getWorldPosition(new THREE.Vector3()),origin=cap.getWorldPosition(new THREE.Vector3()),shape=new THREE.Box3().setFromObject(cap)
    const inHood=source.x<-1&&source.z>1.2,worktop=chemicalStation.group.getObjectByName('hood-worktop')!
    const benchHeight=inHood?new THREE.Box3().setFromObject(worktop).max.y:.789
    const y=benchHeight-(shape.min.y-origin.y)+.0005
    const positions=[[-.064,.054],[0,.085],[.064,.058],[-.080,.118],[.085,.125],[0,.155],[-.13,.18],[.12,.19]].map(([x,z])=>new THREE.Vector3(source.x+x,y,Math.min(inHood?1.84:.45,source.z+z)))
    if(inHood)for(const z of [1.84,1.815])for(let i=0;i<21;i++)positions.push(new THREE.Vector3(-2.28+i*.048,y,z))
    const occupied=physicalSolids(cap).map(s=>s.box)
    for(const point of positions){
      const footprint=shape.clone().translate(point.clone().sub(origin));footprint.min.add(new THREE.Vector3(-.002,-.0003,-.002));footprint.max.add(new THREE.Vector3(.002,.0003,.002))
      if(occupied.every(bounds=>!bounds.intersectsBox(footprint)))return point
    }
    return null
  }
  function capMotionClear(cap:THREE.Object3D):boolean {
    if(!session||!cap.userData.directId?.endsWith(':cap')||cap.name.includes('hinge'))return true
    const owner=roots.get(cap.userData.directId.slice(0,-4));if(!owner||!cap.parent)return false
    const want=instruction(session),opening=want.text.includes('打开')?true:want.text.includes('盖')?false:!physical(session).caps[owner.userData.directId]
    const target=opening?capRestPoint(owner,cap):owner.localToWorld((cap.userData.closedPosition as THREE.Vector3).clone())
    if(!target){callbacks.hover('没有可用的瓶盖放置区，请先清理台面。');return false}
    const path=objectPath(cap,cap.position,cap.parent.worldToLocal(target.clone()))
    if(!path){callbacks.hover('瓶盖移动通道被实体遮挡，保持本步状态。');return false}
    cap.userData.validatedMotionPath=path
    if(opening)cap.userData.looseCapRestPoint=target.clone()
    return true
  }
  let acidAssetKey=''
  function sync(r:LabRoute,s:RouteSession) {
    if(zoneExplorer.active&&route!==r)zoneExplorer.close()
    const assetKey=sampleIds(s).join('|')+'|'+(s.nmrSamples??[]).map(item=>item.id).join('|')
    const changed=route!==r||forceRebuild||acidAssetKey!==assetKey
    acidAssetKey=assetKey;forceRebuild=false;route=r;session=s
    if(changed){presentationVersion++;lastFocus=''}
    chemicalStation.group.visible=chemistryActive()
    const acid=r.id==='chem-acid',chemical=isChemistry(r.id)
    if(chemical){
      chemicalStation.update(s,physical(s))
      for(const {id,object,floor} of chemicalStation.parts){const seat=mounts.get(id);if(seat&&id==='chem:feed:pour-seat'){seat.point.copy(object.position);seat.floor=object.position.y+(floor??0)}}
      if(acid)for(const {id,object} of chemicalStation.parts){const seat=mounts.get(id);if(seat&&/^chem:(rack|bath):[^:]+$/.test(id)){seat.point.x=object.position.x;seat.point.z=object.position.z}}
      if(changed)buildChemAssets(r,s)
    }
    else{
      for(const {id,object,movable} of chemicalStation.parts)if(movable){object.visible=false;clearSeat(object);zoneObjects.delete(id)}
      if(changed)rebuild(r)
    }
    syncNmrBatch(s)
    if(acid)centrifugeCapacity(sampleIds(s).length+(sampleIds(s).length%2))
    else extraCentrifuges.forEach(entry=>entry.root.visible=false)
    const p=physical(s),want=instruction(s),step=currentStep(s),transferStep=step.kind==='transfer'?step:null
    if(previouslyRunning&&!p.busyUntil)cameraHoldUntil=Math.max(cameraHoldUntil,sceneNow()+resultPause())
    previouslyRunning=!!p.busyUntil
    const analysis=step.id==='niu-peak-run'||step.id.startsWith('chem-b-lc')||step.kind==='hplc'||step.kind==='report'||(step.id==='r2-filter'&&s.actionIndex===1),detection=/lcms|tlc|od12|od48/.test(step.id)
    equipmentVisibility(analysis,detection)
    arrangeStep(s)
    const resources=resourceState(p),consumed=cleanTipsUsed(resources),discarded=wasteTipsStored(resources)
    tipSlots.forEach((o,i)=>o.visible=i>=consumed);usedTips.forEach((o,i)=>o.visible=i<discarded-(actionAnimation?.targetId==='waste'?1:0))
    for(const obj of reagentRoots)obj.visible=true
    for(const id of [...sampleIds(s),...vialIds(s)]){const obj=roots.get(id);if(obj)obj.visible=true}
    roots.get('rack')!.visible=[...sampleIds(s),...vialIds(s)].some(id=>roots.get(id)?.visible)
    tray.position.z=p.caps['hplc:lid']?.37:.17
    quenchSeat.position.z=0
    scene.updateMatrixWorld(true)
    for(const [id,obj] of roots) {
      if(!obj.userData.movable)continue
      if(!id.startsWith('tool:'))obj.rotation.set(0,0,0)
      const location=p.locations[id]
      clearSeat(obj)
      if(id==='chem:flask'&&!location){mountObject(obj,'chem:flask-rest');continue}
      if(id==='chem:crystal-dish'){
        obj.position.copy(location==='balance:pan'?
          obj.parent!.worldToLocal(pan.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.004,0))):
          home.get('chem:crystal-dish')!.clone())
        continue
      }
      if(id.startsWith('chem:tube:')&&!location){mountObject(obj,'chem:rack:'+id.split(':').at(-1));continue}
      if(id==='reaction'&&!location){mountObject(obj,'reaction-home');continue}
      if(id.startsWith('sample:')&&(!location||location==='rack')){mountObject(obj,'rack:'+Math.max(0,sampleIds(s).indexOf(id)));continue}
      if(id.startsWith('vial:')&&(!location||location.startsWith('vial-rack:'))){mountObject(obj,'vial-rack:'+id);continue}
      if(location==='hplc:tray'){mountObject(obj,'sampler:'+samplerIndex(s,id));continue}
      if(location==='enzyme-rest'){mountObject(obj,'enzyme-rest:'+(id.endsWith('sus')?1:0));continue}
      if(location&&mountObject(obj,location))continue
      if(id==='boat'&&location==='reaction'){obj.position.copy(operationPoint('reaction')).add(new THREE.Vector3(-.04,.025,0));continue}
      if(id==='spatula'&&location==='solid:quercetin'){obj.position.copy(operationPoint(location)).add(new THREE.Vector3(0,.005,-.07));continue}
      if(location==='filter-waste'){
        const n=Math.max(0,sampleIds(s).indexOf(id.replace('filter:membrane:','')))
        obj.position.copy(filterWaste.localToWorld(new THREE.Vector3(-.05+(n%3)*.05,.018+Math.floor(n/6)*.026,-.025+(Math.floor(n/3)%2)*.05)));continue
      }
      if(location==='filter:slot'){obj.position.copy(filterDisk.getWorldPosition(new THREE.Vector3()));continue}
      if(location==='ice'&&home.has(id)){obj.position.copy(home.get(id)!);continue}
      const anchor=location?parts.get(location):undefined
      if(anchor&& !id.startsWith('tool:')) {
        const box=new THREE.Box3().setFromObject(anchor),center=box.getCenter(new THREE.Vector3())
        const n=id.startsWith('sample:')?Math.max(0,sampleIds(s).indexOf(id)):id.startsWith('vial:')?Math.max(0,vialIds(s).indexOf(id)):0
        const filtering=location==='filter'&&id.startsWith('sample:'),centrifugeLocated=location?.startsWith('centrifuge:slot:'),vialRackLocated=location?.startsWith('vial-rack:'),standardOffset=id==='standard:isoquercitrin'&&(location==='lcms:slot'||location==='hplc:tray')?-.08:0
        obj.position.set(center.x+standardOffset+(location==='enzyme-rest'?(id.endsWith('sus')?.035:-.035):filtering?-.055:(centrifugeLocated||vialRackLocated||location==='filter:receiver'||location==='filter:slot')?0:(id.startsWith('sample:')||id.startsWith('vial:'))?(n-(sampleIds(s).length-1)/2)*.04:0),box.max.y+(location==='equipment:slot'&&id==='reaction'?(r.id==='R2'?-.07:-.015):filtering?.07:.008),center.z)
        if(id.startsWith('sample:')||id.startsWith('vial:'))obj.rotation.z=filtering?-.48:0
      } else if(home.has(id)&&!id.startsWith('tool:')) obj.position.copy(home.get(id)!)
    }
    for(const [id,obj] of parts)if(id.endsWith(':cap')||id.endsWith(':lid')) {
      const capOpen=id.endsWith(':cap')?p.caps[id.slice(0,-4)]:p.caps[id]
      obj.userData.closedRotation??=obj.rotation.clone()
      const closed=obj.userData.closedPosition as THREE.Vector3|undefined
      if(closed)obj.position.copy(closed)
      obj.rotation.copy(obj.userData.closedRotation)
      if(id.endsWith(':cap')){
        const owner=roots.get(id.slice(0,-4))!
        if(obj.name.includes('hinge')){if(capOpen)obj.rotation.z=-1.9}
        else if(capOpen){
          if(obj.parent!==scene)scene.attach(obj)
          const rest=capRestPoint(owner,obj);if(rest){obj.userData.looseCapRestPoint=rest.clone();obj.position.copy(rest)}obj.rotation.set(0,0,0)
        }else {delete obj.userData.looseCapRestPoint;if(obj.parent!==owner)owner.add(obj);if(closed)obj.position.copy(closed)}
      }else if(obj.userData.swingDoor)obj.rotation.set(0,capOpen?-1.7:0,0)
      else if(capOpen){if(obj.userData.liftCover)obj.position.add(new THREE.Vector3(0,.05,-.24));else if(obj.userData.hinged)obj.rotation.x=-1.85;else obj.position.add(obj.userData.drawer?new THREE.Vector3(0,0,.20):new THREE.Vector3(0,0,-.12))}
    }
    filterDisk.visible=!Object.entries(p.locations).some(([id,location])=>id.startsWith('filter:membrane:')&&location==='filter:slot')
    tray.position.z=p.caps['hplc:lid']?.37:.17
    samplerNeedle.visible=analysis
    for(const [id,fill] of fluids)fill.setFraction(fractionFor(id,p.volumes))
    applyComparisonSamples()
    for(const id of ['P20','P200','P5','P10'] as ToolId[]) {
      const obj=roots.get('tool:'+id)!,active=id===s.selectedTool
      const plunger=parts.get('tool:'+id+':plunger');if(plunger)plunger.position.y=plunger.userData.restY-(active&&transferStep&&p.dock===transferStep.source&&!s.aspirated?.004:0)
      const tip=toolTips.get(id);if(tip)tip.visible=active&&s.tipAttached
      const volume=Number(s.volumeText||0)*(toolSpecs[id].micro?1:1000)
      showPipetteFill(id,volume,active&&s.aspirated&&!s.cycleDispensed?1:0)
      if(toolSpecs[id].micro)textFor('tool:'+id+':display',id+'\n'+(active?s.volumeText||'0':'0')+' μL')
      if(active&&p.dock) dockTool(obj,id,p.dock)
      else if(active&&s.cycleDispensed&&!p.released&&transferStep){dockTool(obj,id,transferTarget(s));obj.position.y+=.06}
      else if(active&&p.toolReady&&p.held){obj.position.set(chemical?-2.05:-.10,chemical?.68:toolSpecs[id].micro?.94:.93,chemical?1.79:.22);obj.rotation.set(0,0,0)}
      else{obj.position.copy(home.get('tool:'+id)!);obj.rotation.set(0,0,0)}
    }
    const f=currentField(s)
    textFor('equipment:display:'+r.id,f&&step.kind==='settings'?f.label+'\n'+fieldValue(s)+' '+f.unit:(p.busyUntil?'运行中':'反应设备')+'\n'+r.shortName)
    textFor('nmr:display',p.processed['nmr:tube']?.includes('核磁采集完成')?'核磁采集完成\n糖的信号 δ '+synthesisPlan(s.planId).nmr:'核磁自动进样\n等待样品')
    textFor('tlc:result',want.source==='tlc:screen'?'标准品 / 样品\n斑点比对完成':'TLC\n点样 · 展开 · 显色')
    textFor('lcms:result',want.source==='lcms:screen'?(r.id==='R3'?'m/z 301.02 / 463.07\n未知信号单独记录':'m/z 463\n目标物身份支持'):'负离子模式\n标准品 / 样品')
    const uvChoice=s.planId?.startsWith('zhang-')?zhangChoice(s.planId):undefined
    textFor('od600:result',uvChoice?'405 nm\n'+(p.processed['uv:measured']?(uvChoice.exact===false?'约 ':'')+uvChoice.value+'% 相对酶活':p.processed['uv:blank']?'空白已校正':'请先测空白'):'OD600\n待测')
    textFor('hplc:display',acid?'HPLC-UV\n'+(acidAnalysis.find(item=>item.id===step.id)?.title??'样品分析'):step.kind==='hplc'&&f?f.label+'\n'+fieldValue(s)+' '+f.unit:s.hplcStage==='results'?'HPLC COMPLETE\n教学示意信号 · 点击查看':'HPLC\n'+r.hplc.instrument)
    const solidOnBalance=p.locations['chem:crystal-dish']==='balance:pan'
    textFor('balance:display','称量 / g\n'+(solidOnBalance?'1.6200':s.massText||'0.0000'))
    textFor('quench:display','设定 '+(p.fields['quench:temperature']??100)+' °C\n'+(p.busyUntil&&p.pending?.source==='quench:start'?'加热中':(p.fields['quench:duration']??30)+' min · 程序'))
    textFor('centrifuge:display',acid?'10000 rpm · 10 min\n'+(p.pending?.source==='centrifuge:start'?'运行中':'停止'):(p.fields['centrifuge:rcf']??0)+' ×g\n'+(p.fields['centrifuge:duration']??0)+' min')
    quenchSeat.position.z=0
    syringe.position.y=.15;piston.position.y=.235+.10*Math.min(1,(p.volumes.syringe??0)/1000);syringeLiquid.visible=(p.volumes.syringe??0)>0;filterDisk.visible=![...Object.values(p.locations)].includes('filter:slot')
    powder.visible=Number(s.massText)>0;powder.scale.set(.7+Number(s.massText),.2+Number(s.massText)*.3,.7+Number(s.massText))
    // Names live in the HUD; remove floating legacy label planes and duplicate screens.
    scene.traverse(obj=>{if(/label|_setpoint$|_control_knob$|HPLC_screen/.test(obj.name))obj.visible=obj.name.startsWith('direct-stock-')&&obj.name.endsWith('_label')})
    for(const item of labels)if(item.key.includes('label')||item.key.startsWith('tool:')||item.key==='vortex:display')item.mesh.visible=false
    stepVisibility(s)
    applyComparisonSamples(true)
    for(const [id,obj]of parts)if(id.endsWith(':cap')&&obj.parent===scene)obj.visible=!!roots.get(id.slice(0,-4))?.visible
    highlightInstruction(r,s)
  }
  function highlightInstruction(r:LabRoute,s:RouteSession){
    const want=instruction(s),step=currentStep(s),p=physical(s)
    const obj=parts.get(want.source);outline.visible=!!obj&&objectIsVisible(obj)&&!s.complete
    if(obj)outline.setFromObject(obj)
    if(highlighted!==obj){
      for(const [material,original]of highlightMaterials){const m=material as THREE.MeshStandardMaterial;m.emissive.copy(original.emissive);m.emissiveIntensity=original.intensity}
      highlightMaterials.clear();highlighted=obj??null
      obj?.traverse(child=>{if(!(child instanceof THREE.Mesh)||child.userData.guidanceOnly)return
        if(!child.userData.independentHighlight){child.material=Array.isArray(child.material)?child.material.map(m=>m.clone()):child.material.clone();child.userData.independentHighlight=true}
        for(const material of (Array.isArray(child.material)?child.material:[child.material]))if('emissive' in material){const m=material as THREE.MeshStandardMaterial;highlightMaterials.set(m,{emissive:m.emissive.clone(),intensity:m.emissiveIntensity});m.emissive.setHex(0x00a8e0);m.emissiveIntensity=.6}
      })
    }
    const target=want.target?parts.get(want.target):undefined
    targetMarker.visible=!!target&&objectIsVisible(target)&&!s.complete
    targetMarker.material.color.setHex(0xffb000)
    if(target)targetMarker.position.copy(operationPoint(want.target!))
    const focusKey=r.id+':'+step.id+':'+want.source+':'+want.target+':'+(want.target==='waste'?'waste':want.kind==='adjust'?'adjust':p.dock&&p.dock!=='tipbox'&&p.dock!=='waste'||s.aspirated||s.cycleDispensed?'pipetting':'operation')
    if(lastFocus!==focusKey) {
      const focus=operationFocus()
      fly(focus);lastFocus=focusKey
    }
  }
  const ray=new THREE.Raycaster(),mouse=new THREE.Vector2()
  function hit(x:number,y:number,exclude?:THREE.Object3D):THREE.Object3D|null {
    const rect=canvas.getBoundingClientRect();mouse.set((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1)
    ray.setFromCamera(mouse,camera)
    if(!exclude&&session){
      const object=parts.get(instruction(session).source)
      if(object&&objectIsVisible(object)){
        const p=projected(object),px=rect.left+(p.x+1)*rect.width/2,py=rect.top+(1-p.y)*rect.height/2
        const tolerance=matchMedia('(pointer:coarse)').matches?22:15
        if(p.z<1&&Math.hypot(x-px,y-py)<=tolerance&&contactClear(instruction(session).source,camera.position))return object
      }
    }
    for(const h of ray.intersectObjects([...roots.values(),...parts.values()],true)) {
      let obj:THREE.Object3D|null=h.object
      if(exclude&&(obj===exclude||isChild(obj,exclude)))continue
      if(!isSelectableHit(h)||obj.userData.guidanceOnly)continue
      while(obj&&!obj.userData.directId)obj=obj.parent
      if(obj&&obj.userData.presentationVisible===false)continue
      if(obj&&parts.get(obj.userData.directId)===obj)return obj
    }
    return null
  }
  function isChild(obj:THREE.Object3D,parent:THREE.Object3D):boolean {let p=obj.parent;while(p){if(p===parent)return true;p=p.parent}return false}
  let down:{object:THREE.Object3D;id:string;x:number;y:number;time:number;position:THREE.Vector3;drag:boolean;adjusted:boolean}|null=null
  const dragPlane=new THREE.Plane(),dragOffset=new THREE.Vector3(),world=new THREE.Vector3()
  const projected=(obj:THREE.Object3D)=>{
    const id=obj.userData.directId as string
    if(obj.userData.seat&&obj.userData.mouthHeight){obj.updateWorldMatrix(true,false);return obj.localToWorld(new THREE.Vector3(0,obj.userData.bodyHeight-.002,0)).project(camera)}
    const mountPoint=mountWorld(id);const p=mountPoint?mountPoint:obj.userData.pickPoint?(obj.userData.pickPoint as THREE.Vector3).clone().applyMatrix4(obj.matrixWorld):obj.userData.pickBodyHeight?new THREE.Vector3(0,obj.userData.pickBodyHeight,0).applyMatrix4(obj.matrixWorld):/^tool:P(20|200)$/.test(id)?new THREE.Vector3(0,.10,.02).applyMatrix4(obj.matrixWorld):/^tool:P(5|10)$/.test(id)?new THREE.Vector3(0,.26,0).applyMatrix4(obj.matrixWorld):new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3())
    return p.project(camera)
  }
  function pointerDown(e:PointerEvent) {
    if(zoneExplorer.active){if(e.button===0)zoneExplorer.pick(e.clientX,e.clientY);return}
    if(actionAnimation||automaticBusy||panelMotion||procedureRunning)return
    if(e.button!==0){cameraFlight=null;return}
    let obj=hit(e.clientX,e.clientY);if(!obj)return
    if(session){const want=instruction(session),owner=parts.get(want.source);if((want.kind==='drop'||want.kind==='hold')&&owner&&(obj===owner||isChild(obj,owner)))obj=owner;if(want.kind==='tap'&&owner&&want.source.startsWith('tool:')&&!want.source.includes(':plunger')&&(obj===owner||isChild(obj,owner)))obj=owner}
    if(session){const expected=parts.get(instruction(session).source);if(expected&&obj!==expected&&!isChild(obj,expected)){callbacks.hover('当前请操作：'+instruction(session).text);return}}
    cameraFlight=null;controls.enabled=false
    down={object:obj,id:obj.userData.directId,x:e.clientX,y:e.clientY,time:sceneNow(),position:obj.position.clone(),drag:false,adjusted:false}
    if(isPipetteButton(down.id))pressPipetteButton(obj,1)
    const transfer=session?currentStep(session):null
    if(transfer?.kind==='transfer'&&session&&!session.aspirated&&toolSpecs[session.selectedTool].micro&&instruction(session).target===transfer.source){
      const button=parts.get(down.id+':plunger')
      if(button)pressPipetteButton(button,1)
    }
    dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0,1,0),obj.getWorldPosition(world))
    if(ray.ray.intersectPlane(dragPlane,world))dragOffset.copy(obj.getWorldPosition(new THREE.Vector3())).sub(world)
    canvas.setPointerCapture(e.pointerId)
  }
  function pointerMove(e:PointerEvent) {
    if(zoneExplorer.active)return
    if(!down){const obj=hit(e.clientX,e.clientY),want=session?instruction(session):null
      const destination=want?.kind==='drop'&&obj?.userData.directId===want.target
      canvas.style.cursor=destination?'copy':obj?'grab':'default';callbacks.hover(destination?'已对准 '+obj?.userData.directLabel+' · 按住物体拖至此处，变绿后松开':obj?.userData.directLabel??'');return}
    if(!session)return
    const want=instruction(session),dx=e.clientX-down.x,dy=e.clientY-down.y
    if(want.kind==='hold')return
    if(want.kind==='adjust'&&down.id===want.source) {
      if(Math.abs(dx-dy)>3) {
        callbacks.intent({kind:'adjust',source:down.id,delta:Math.round((dx-dy)/3)*adjustmentScale(session,down.id)*(e.shiftKey?.1:1)})
        down.x=e.clientX;down.y=e.clientY;down.adjusted=true
      }
      return
    }
    if(Math.hypot(dx,dy)>=5&&!down.object.userData.movable&&!/:cap$|:lid$/.test(down.id)){let parent=down.object.parent;while(parent&&!parent.userData.movable)parent=parent.parent;if(parent){down.object.position.copy(down.position);down.object=parent;down.id=parent.userData.directId;down.position=parent.position.clone();dragOffset.set(0,0,0);dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0,1,0),parent.getWorldPosition(new THREE.Vector3()))}}
    if(!down.object.userData.movable||Math.hypot(dx,dy)<5&&!down.drag)return
    down.drag=true
    const expected=session?instruction(session).target:undefined,target=expected?parts.get(expected):undefined
    if(target&&objectIsVisible(target)) {
      const work=toolWorkPoint(down.object).project(camera),p=operationPoint(expected!).project(camera),rect=canvas.getBoundingClientRect()
      const near=Math.min(Math.hypot((work.x-p.x)*rect.width/2,(work.y-p.y)*rect.height/2),Math.hypot(e.clientX-(rect.left+(p.x+1)*rect.width/2),e.clientY-(rect.top+(1-p.y)*rect.height/2)))<targetRadius(expected!)
      targetMarker.material.color.setHex(near?0x42d392:0xe7b94f);canvas.style.cursor=near?'copy':'grab'
    }
    const rect=canvas.getBoundingClientRect();mouse.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1)
    ray.setFromCamera(mouse,camera)
    if(ray.ray.intersectPlane(dragPlane,world)){
      const previous=down.object.position.clone(),pos=world.clone().add(dragOffset);down.object.parent?.worldToLocal(pos)
      pos.y=chemistryActive()?down.position.y+.095:Math.max(down.position.y+.04,.99)
      const path=objectPath(down.object,previous,pos)
      if(path){const length=path.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(path[i]),0);down.object.position.copy(down.object.parent!.worldToLocal(pointOnPath(path,Math.min(1,.05/Math.max(.001,length)))))}
      else {transportBlocks++;callbacks.hover('此处有实体阻挡，保持在安全位置。')}
    }
  }
  function previewHeldOperation(now:number){
    if(!down||!session)return
    const want=instruction(session)
    if(want.kind!=='hold'||want.source!==down.id)return
    const progress=Math.min(1,(now-down.time)/holdDuration(down.id))
    callbacks.hover('按住操作件 '+Math.round(progress*100)+'%'+(progress===1?' · 松开完成当前动作':''))
    if(physical(session).locations[down.id]==='vortex'){
      down.object.position.y=down.position.y-.001*progress
      down.object.position.x=down.position.x+Math.sin(now*.035)*.001
      down.object.rotation.z=Math.sin(now*.035)*.012
      callbacks.hover('触压混匀中 · 松开即停')
      return
    }
    if(down.id==='reaction'){
      down.object.position.y=down.position.y+.045*Math.min(1,progress*2)
      down.object.rotation.z=Math.sin((now-down.time)*.008)*.55
      return
    }
    const step=currentStep(session)
    if(!isPipetteButton(down.id)||step.kind!=='transfer')return
    const p=physical(session),spec=toolSpecs[session.selectedTool]
    const volume=Number(session.volumeText||0)*(spec.micro?1:1000)
    const aspirating=!session.aspirated,container=aspirating?step.source:transferTarget(session)
    const volumes={...p.volumes}
    volumes[container]=(volumes[container]??(aspirating&&container.startsWith('reagent:')?100000:0))+(aspirating?-1:1)*volume*progress
    fluids.get(container)?.setFraction(fractionFor(container,volumes))
    const filled=aspirating?progress:1-Math.min(1,progress/(spec.micro?.72:1))
    showPipetteFill(session.selectedTool,volume,filled)
    const stop=spec.micro?(aspirating?1-progress:1+smooth((progress-.60)/.22)):1
    pressPipetteButton(down.object,stop)
    if(spec.micro&&!aspirating){
      const tool=roots.get('tool:'+session.selectedTool)!
      dockTool(tool,session.selectedTool,container);tool.position.y+=.06*smooth((progress-.82)/.18)
      callbacks.hover(progress<.62?'第一档 · 沿内壁排液':progress<.84?'第二档 · 排尽残液':'保持柱塞按下并退出')
    }
    if(!spec.micro)callbacks.hover('管内液量 '+(filled*volume/1000).toFixed(2)+' mL'+(progress===1?' · 松开按键':' · 观察液柱'))
  }
  function pointerUp(e:PointerEvent) {
    if(zoneExplorer.active)return
    if(!down)return
    const d=down,releasePosition=down.object.position.clone();down=null;controls.enabled=true
    if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId)
    if(d.adjusted)return
    let target:THREE.Object3D|null=null
    if(d.drag) {
      target=hit(e.clientX,e.clientY,d.object)
      // Small screen-space tolerance only near the actual expected contact point.
      const want=session?instruction(session):null,expected=want?.target?parts.get(want.target):undefined
      if(expected&&objectIsVisible(expected)) {
        const work=toolWorkPoint(d.object).project(camera),p=operationPoint(want!.target!).project(camera),rect=canvas.getBoundingClientRect()
        const distance=Math.hypot((work.x-p.x)*rect.width/2,(work.y-p.y)*rect.height/2)
        const pointerDistance=Math.hypot(e.clientX-(rect.left+(p.x+1)*rect.width/2),e.clientY-(rect.top+(1-p.y)*rect.height/2))
        if(Math.min(distance,pointerDistance)<targetRadius(want!.target!)&&targetAccessible(want!.target!,d.object))target=expected
      }
    }
    const kind=d.drag?'drop':session&&instruction(session).kind==='hold'&&sceneNow()-d.time>=holdDuration(d.id)?'hold':'tap'
    d.object.position.copy(d.position)
    lastIntent={kind,source:d.id,target:target?.userData.directId}
    if(d.id.endsWith(':cap'))d.object.userData.motionStartWorld=d.object.getWorldPosition(new THREE.Vector3())
    if(kind==='tap'&&!capMotionClear(d.object)){d.object.position.copy(d.position);return}
    if(kind==='hold'&&!pdPourClear(d.object))return
    const previousHold=cameraHoldUntil
    cameraFlight=null;cameraHoldUntil=sceneNow()+resultPause()
    if(kind==='drop')d.object.position.copy(releasePosition)
    if(kind==='drop'&&target?.userData.directId!==instruction(session!).target){d.object.position.copy(d.position);cameraHoldUntil=previousHold;callbacks.hover('此处不是当前目标，请对准高亮操作口。');if(route&&session)sync(route,session);return}
    if(kind==='drop'&&target&&!dropClear(d.object,d.id,target.userData.directId)){d.object.position.copy(d.position);if(route&&session)sync(route,session);return}
    d.object.position.copy(d.position)
    const beforeVolumes={...physical(session!).volumes},stepId=session?currentStep(session).id:'',fromRotation=d.object.rotation.clone(),accepted=callbacks.intent({kind,source:d.id,target:target?.userData.directId})
    if(!accepted){cameraHoldUntil=previousHold;cameraDeferred=false}
    if(route&&session)sync(route,session)
    const manualHold=kind==='hold'&&(isPipetteButton(d.id)||d.id==='reaction'||physical(session!).locations[d.id]==='vortex')
    if(accepted&&!manualHold)beginActionAnimation(d.object,d.drag?releasePosition:d.position,fromRotation,kind,target?.userData.directId,stepId,beforeVolumes,d.drag)
  }
  function cancel() {
    if(zoneExplorer.active)return
    if(down){down.object.position.copy(down.position);down=null;callbacks.hover('')}
    controls.enabled=true
    if(route&&session)sync(route,session)
  }
  function wheel(e:WheelEvent) {
    if(zoneExplorer.active)return
    if(!session)return
    const obj=hit(e.clientX,e.clientY),want=instruction(session)
    if(obj&&want.kind==='adjust'&&want.source===obj.userData.directId){
      e.preventDefault();e.stopImmediatePropagation()
      callbacks.intent({kind:'adjust',source:want.source,delta:-Math.sign(e.deltaY)*adjustmentScale(session,want.source)*(e.shiftKey?.1:1)})
    }
  }
  function dblclick(e:MouseEvent){if(zoneExplorer.active)return;const obj=hit(e.clientX,e.clientY);if(obj)fly([obj.userData.directId])}
  canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove)
  canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',cancel)
  canvas.addEventListener('wheel',wheel,{capture:true,passive:false});canvas.addEventListener('dblclick',dblclick)
  const resize=()=>{if(sceneHidden()){resizePending=true;return}const rect=canvas.parentElement!.getBoundingClientRect();renderer.setSize(rect.width,rect.height,false);camera.aspect=rect.width/Math.max(1,rect.height);camera.updateProjectionMatrix();resizePending=true}
  const observer=new ResizeObserver(resize);observer.observe(canvas.parentElement!);resize()
  camera.position.set(.1,1.7,2.3);controls.target.set(.1,.85,0);controls.update()
  // A separate presentation scene clones existing models; no live sample is moved.
  const zoneExplorer=createZoneExplorer(canvas,{
    note(zone){return session?.routeId==='R2'&&zone==='analysis'?'。本路线 TLC 展开/显色与完整冻干目前仍为资料交接，尚未完整实体化。':''},
    sources(zone){
      if(!route||!session)return []
      const stocks=reagentRoots.map(object=>({id:String(object.userData.directId),label:String(object.userData.directLabel)}))
      if(session.routeId==='chem-synthesis'){
        for(const {id,label,movable} of chemicalStation.parts)if(movable&&/^chem:feed:[^:]+$/.test(id))stocks.push({id,label})
        stocks.push({id:'reagent:cd3od',label:'氘代甲醇（核磁制样溶剂）'})
      }
      const tools=route.steps.flatMap(step=>step.kind==='transfer'?[step.tool]:[])
      return zoneInventory(session.routeId,stocks,tools)[zone].map(entry=>{
        const id=entry.source??entry.id
        const object=id==='@first-vial'?(parts.get(vialIds(session!)[0])??[...roots].find(([key])=>key.startsWith('vial:'))?.[1]):id==='filter:consumables'?[...parts].find(([key])=>key.startsWith('filter:membrane:'))?.[1]:id.startsWith('@')?chemicalStation.group.getObjectByName(id.slice(1)):parts.get(id)??roots.get(id)??(id==='reaction'?parts.get(sampleIds(session!)[0]):undefined)
        return {...entry,object}
      })
    },
    normalize(original,copy){const base=baseOpacities.get(original);if(base){copy.opacity=base.opacity;copy.transparent=base.transparent;copy.depthWrite=base.depthWrite}},
    active(value){controls.enabled=!value;canvas.style.cursor='default';callbacks.hover('')},
    resume(){lastFocus='';if(route&&session)sync(route,session);if(commonFramingActive)fly(['course:camera-frame']);else fly(operationFocus())},
  })
  let qualityFrameStamp=performance.now()
  renderer.setAnimationLoop(()=>{
    if(disposed)return
    if(sceneHidden()){qualityFrameStamp=performance.now();return}
    const frameNow=performance.now()
    adaptiveQuality.recordFrame(frameNow-qualityFrameStamp)
    qualityFrameStamp=frameNow
    if(!zoneExplorer.active&&resizePending&&!down&&!actionAnimation&&!panelMotion&&!coursePlayback&&session){resizePending=false;fly(commonFramingActive?['course:camera-frame']:operationFocus())}
    if(session?.routeId==='chem-acid'){
      const state=physical(session)
      chemicalStation.bathTray.position.x=state.clock<1200&&(state.pending?.source==='chem:bath-start'||currentStep(session).id==='chem-b-wait')?Math.sin(sceneNow()*.01257)*.013:0
      for(const id of sampleIds(session)){
        const obj=roots.get(id)
        if(obj&&state.locations[id]?.startsWith('chem:bath:')&&!down&&(!actionAnimation||actionAnimation.obj!==obj))mountObject(obj,state.locations[id])
      }
    }
    if(chemistryActive()&&session?.routeId==='chem-synthesis'){
      const p=physical(session);chemicalStation.update(session,p)
      if(session.planId==='scheme-2002'){const height=(p.volumes['nmr:tube']??0)*1e-9/(Math.PI*.0021**2);nmrFill.visible=height>0;nmrFill.scale.y=Math.max(.001,height/.040);nmrFill.position.y=.001+height/2}
      if(p.pending?.source==='nmr:wipe'){const t=1-Math.max(0,Math.min(1,(p.busyUntil-Date.now())/2500));wipe.rotation.set(0,0,0);wipe.position.copy(nmrTube.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0,.02+.14*Math.sin(Math.PI*t),.00275))}
      else{wipe.position.copy(home.get('nmr:wipe')!);wipe.rotation.set(Math.PI/2,0,0)}
    }
    if(!panelMotion&&panelCameraBounds.length&&session&&!physical(session).pending?.motion){panelCameraBounds=[];obstacleFrame=-1}
    if(chemistryActive()&&session?.routeId==='chem-synthesis')chemicalStation.animate(physical(session).fields['deac:stirring']===1||physical(session).fields['h2:stirring']===1||/chem-a-(wait|stop)/.test(currentStep(session).id)&&physical(session).locations['chem:flask']==='chem:stir-seat'&&!physical(session).events.some(event=>event.step==='chem-a-stop'&&event.source==='chem:stir-start'),.016)
    if(actionAnimation) {
      const a=actionAnimation,t=Math.min(1,(sceneNow()-a.start)/a.duration)
      let u=t<.48?t/.48*.78:t<.7?.78:.78+(t-.7)/.3*.22
      u=u*u*(3-2*u);a.obj.position.lerpVectors(a.fromPosition,a.toPosition,u)
      a.obj.rotation.set(THREE.MathUtils.lerp(a.fromRotation.x,a.toRotation.x,u),THREE.MathUtils.lerp(a.fromRotation.y,a.toRotation.y,u),THREE.MathUtils.lerp(a.fromRotation.z,a.toRotation.z,u))
      // Loose caps follow the prevalidated full-shell transport path.
      const isTool=/^tool:P/.test(a.obj.userData.directId??'')
      if(a.kind==='drop'&&!a.motionPath&&!isTool&&!a.settling){const clearance=Math.max(a.fromPosition.y,a.toPosition.y)+.12;if(t<.25){a.obj.position.copy(a.fromPosition);a.obj.position.y=THREE.MathUtils.lerp(a.fromPosition.y,clearance,smooth(t/.25))}else if(t<.7){a.obj.position.lerpVectors(a.fromPosition,a.toPosition,smooth((t-.25)/.45));a.obj.position.y=clearance}else{a.obj.position.copy(a.toPosition);a.obj.position.y=THREE.MathUtils.lerp(clearance,a.toPosition.y,smooth((t-.7)/.3))}}
      if(a.kind==='drop'&&isTool){
        const move=smooth(t/.6)
        if(a.motionPath)a.obj.position.copy(a.obj.parent!.worldToLocal(pointOnPath(a.motionPath,move)))
        else {a.obj.position.lerpVectors(a.fromPosition,a.toPosition,move);a.obj.position.y+=Math.sin(Math.PI*move)*.10}
        if(a.targetId==='tipbox'){
          // The nozzle presses into the rack; the installed tip lifts clear.
          const press=t<.65?0:t<.8?smooth((t-.65)/.15):1-smooth((t-.8)/.2)
          a.obj.position.y-=.094*press
          const tip=toolTips.get(session!.selectedTool);if(tip)tip.visible=t>=.8
        }
        if(a.targetId==='waste'){
          const tip=toolTips.get(session!.selectedTool),ejector=a.obj.userData.ejector as THREE.Object3D|undefined
          if(ejector)ejector.position.y=.018-(t>.65&&t<.85?.008:0)
          if(t>=.72&&a.fallingTip){
            if(!a.releasePoint){a.obj.updateWorldMatrix(true,true);a.releasePoint=tip!.getWorldPosition(new THREE.Vector3());a.fallingTip.quaternion.copy(tip!.getWorldQuaternion(new THREE.Quaternion()))}
            if(tip)tip.visible=false
            a.fallingTip.visible=true
            const fall=(t-.72)*a.duration/1000
            a.fallingTip.rotation.set(0,0,Math.min(1,fall/.10)*Math.PI/2)
            a.fallingTip.position.copy(a.releasePoint);a.fallingTip.position.y=Math.max(waste.getWorldPosition(new THREE.Vector3()).y+wasteTipSeat(Math.max(0,wasteTipsStored(resourceState(physical(session!)))-1))[1],a.releasePoint.y-.5*9.81*fall*fall)
          }
        }
      }
      if(a.motionPath&&!isTool)a.obj.position.copy(a.obj.parent!.worldToLocal(pointOnPath(a.motionPath,smooth(t))))
      if(a.tool){
        const plunge=a.aspirating?.004*(1-smooth((t-.18)/.6)):(.004*smooth(t/.45)+.004*smooth((t-.45)/.2))*(1-smooth((t-.9)/.1))
        pressPipetteButton(a.obj,isGlassButton(a.obj.userData.directId)?Math.sin(Math.PI*t):plunge/.004)
        const selected=session!.selectedTool
        const volume=Number(session!.volumeText||0)*(toolSpecs[selected].micro?1:1000)
        const filled=a.aspirating?smooth((t-.18)/.6):1-smooth(t/.65)
        showPipetteFill(selected,volume,filled)
        if(a.toolBase){a.tool.position.copy(a.toolBase);if(!a.aspirating)a.tool.position.y+=.06*smooth((t-.72)/.18)}
      }else if(a.kind==='hold'&&a.obj.userData.directId!=='filter:start'){a.obj.position.y-=Math.sin(Math.PI*t)*.002;if(a.obj.userData.directId==='reagent:rutin')a.obj.rotation.z=Math.sin(t*Math.PI*6)*.10;if(a.obj.userData.directId==='reaction'){a.obj.position.y+=.055*Math.sin(Math.PI*t);a.obj.rotation.z=.65*Math.sin(t*Math.PI*4)}}
      callbacks.hover(animationText(a,t))
      for(const [id,from] of a.fluidFrom){const to=a.fluidTo.find(([key])=>key===id)?.[1]??from;fluids.get(id)?.setFraction(from+(to-from)*smooth((t-.18)/.6))}
      transferStream.visible=false
      if(t===1){if(a.fallingTip)a.fallingTip.removeFromParent();transferStream.visible=false;actionAnimation=null;controls.enabled=true;callbacks.hover('');if(route&&session)sync(route,session);if(a.pourAfter){panelMotion={kind:'add-substrate',start:sceneNow()};cameraHoldUntil=sceneNow()+3900}}
    }
    if(cameraFlight) {
      const t=Math.min(1,(sceneNow()-cameraFlight.start)/(matchMedia('(prefers-reduced-motion: reduce)').matches?1:1200)),ease=t*t*(3-2*t)
      camera.position.copy(pointOnCameraPath(cameraFlight.path,ease));controls.target.lerpVectors(cameraFlight.fromTarget,cameraFlight.target,ease)
      if(t===1)cameraFlight=null
    }
    previewHeldOperation(sceneNow())
    const beforeOrbit=lastSafeCamera?.clone()??camera.position.clone()
    controls.update()
    const safe=constrainCamera(beforeOrbit,camera.position,cameraObstacles())
    if(safe.distanceToSquared(camera.position)>1e-12){
      cameraBlocks++;camera.position.copy(safe);controls.enableDamping=false;controls.update();controls.enableDamping=true
      camera.position.copy(safe)
    }
    if(!cameraBlocked(camera.position))lastSafeCamera=camera.position.clone()
    outline.update()
    if(targetMarker.visible){const distance=camera.position.distanceTo(targetMarker.position),scale=distance*2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/Math.max(1,canvas.clientHeight)*34;targetMarker.scale.setScalar(scale)}
    const running=session?physical(session).pending?.source:null
    if(running==='nmr:start'&&session){
      const ids=session.nmrSamples?.map(item=>item.id)??['nmr:tube']
      const elapsed=Math.max(0,Math.min(.99999,1-(physical(session).busyUntil-Date.now())/2500))
      const selected=Math.floor(elapsed*ids.length),phase=elapsed*ids.length-selected
      carousel.rotation.y=0
      for(const [index,id] of ids.entries()){
        const tube=roots.get(id);if(!tube)continue
        mountObject(tube,session.nmrSamples?.length?'nmr:slot:'+index:'nmr:slot:0')
        if(index===selected){
          const parked=tube.position.clone(),raised=parked.clone().add(new THREE.Vector3(0,.20,0))
          const overBore=new THREE.Vector3(nmr.position.x,nmr.position.y+1.30,nmr.position.z)
          const inserted=overBore.clone().add(new THREE.Vector3(0,-.25,0))
          if(phase<.15)tube.position.lerpVectors(parked,raised,phase/.15)
          else if(phase<.30)tube.position.lerpVectors(raised,overBore,(phase-.15)/.15)
          else if(phase<.45)tube.position.lerpVectors(overBore,inserted,(phase-.30)/.15)
          else if(phase<.65)tube.position.copy(inserted)
          else if(phase<.78)tube.position.lerpVectors(inserted,overBore,(phase-.65)/.13)
          else if(phase<.90)tube.position.lerpVectors(overBore,raised,(phase-.78)/.12)
          else tube.position.lerpVectors(raised,parked,(phase-.90)/.10)
        }
      }
    }
    const vortexPressed=!!down&&!!session&&instruction(session).kind==='hold'&&physical(session).locations[down.id]==='vortex'
    cup.position.x=vortexPressed?Math.sin(sceneNow()*.03)*.001:0
    if(vortexPressed&&session)for(const [id,obj]of roots)if(physical(session).locations[id]==='vortex'){obj.position.x=vortex.position.x+cup.position.x;obj.rotation.z=Math.sin(sceneNow()*.035)*.012}
    rotor.rotation.y=running==='centrifuge:start'?sceneNow()*.005:0
    extraCentrifuges.forEach((entry,index)=>{entry.root.position.copy(centrifuge.position).add(new THREE.Vector3(.97*(index+1),0,0));entry.rotor.rotation.copy(rotor.rotation);entry.lid.position.copy(parts.get('centrifuge:lid')!.position);entry.lid.rotation.copy(parts.get('centrifuge:lid')!.rotation)})
    if(session?.routeId==='chem-acid'){
      for(const [id,location] of Object.entries(physical(session).locations)){
        const tube=roots.get(id)
        if(tube&&location.startsWith('centrifuge:slot:')&&tube!==down?.object&&tube!==actionAnimation?.obj)mountObject(tube,location)
      }
    }
    // The needle moves above each vial before descending through its septum.
    const queue=session?(session.routeId==='chem-acid'?physical(session).loaded:['standard:isoquercitrin',...(session.routeId==='R3'?['niu:quercetin-standard']:[]),...physical(session).loaded]):[]
    if(running==='hplc:start'&&session&&queue.length){
      const elapsed=Math.max(0,Math.min(.9999,1-(physical(session).busyUntil-Date.now())/2500))
      const index=Math.floor(elapsed*queue.length),phase=elapsed*queue.length-index
      const target=roots.get(queue[index])
      if(target){
        const point=target.getWorldPosition(new THREE.Vector3())
        const capHeight=target.userData.mouthHeight??(Number(target.userData.bodyHeight)*1.115||.0324)
        samplerNeedle.position.set(point.x,point.y+capHeight+.060,point.z)
        const descent=Math.max(0,Math.min(1,(phase-.2)/.2,(.9-phase)/.2))
        const fill=fluids.get(queue[index])?.getSnapshot()
        const tipY=point.y+Math.max(.002,Math.min(capHeight-.005,fill?fill.bottomY+fill.height-.001:.004))
        samplerNeedle.position.y=THREE.MathUtils.lerp(samplerNeedle.position.y,tipY+.0375,descent)
      }
    }else samplerNeedle.position.set(1.55,1.02,.16)
    filterStream.visible=running==='filter:start'
    if(running==='filter:start'){const t=Math.min(1,(Date.now()-(physical(session!).busyUntil-2500))/2500);const remaining=Math.max(0,(physical(session!).volumes.syringe??0)/1000*(1-t));piston.position.y=.235+.10*remaining;syringeLiquid.scale.y=Math.max(.001,remaining);syringeLiquid.position.y=.095+.05*remaining;const id=sampleIds(session!)[physical(session!).fields.filterSample??0];const receiving=fluids.get('vial:'+id);receiving?.setFraction(t*(physical(session!).volumes.syringe??0)/1500)
      const vial=roots.get('vial:'+id)
      if(vial){
        const start=filter.localToWorld(new THREE.Vector3(0,.065,0)),end=receiving?.surface.getWorldPosition(new THREE.Vector3())??vial.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.006,0))
        end.y=Math.max(vial.getWorldPosition(new THREE.Vector3()).y+.004,end.y)
        const a=filter.worldToLocal(start),b=filter.worldToLocal(end),delta=b.clone().sub(a)
        filterStream.position.copy(a).add(b).multiplyScalar(.5);filterStream.scale.y=delta.length();filterStream.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize())
      }
    }
    else {const fraction=Math.min(1,(session?physical(session).volumes.syringe??0:0)/1000);syringeLiquid.scale.y=Math.max(.001,fraction);syringeLiquid.position.y=.095+.05*fraction;piston.position.y=.235+.10*fraction}
    const shaker=models.assemblies.shake.shaker.tray
    const shaking=route?.id==='R3'&&(running==='equipment:start'||panelMotion?.kind==='clock')
    shaker.position.x=shaking?Math.sin(sceneNow()*.008)*.004:0;shaker.position.z=shaking?Math.cos(sceneNow()*.008)*.004:0
    if(route?.id==='R3')for(const copy of parallelEquipment.values()){
      const carrier=copy.getObjectByName(models.assemblies.shake.shaker.tray.name)
      if(carrier){carrier.position.x=shaker.position.x;carrier.position.z=shaker.position.z}
    }
    for(const view of comparisonVials.values()){
      const seat=view.object.userData.batchSeat
      if(seat&&view.rendered===view.object)view.object.position.copy(seat.owner.localToWorld(seat.point.clone()))
    }
    if(shaking&&session&&physical(session).locations.reaction==='equipment:slot'){const react=roots.get('reaction')!;mountObject(react,'equipment:slot')}
    if(panelMotion){
      const t=Math.min(1,(sceneNow()-panelMotion.start)/3500)
      if(panelMotion.kind.startsWith('syringe-fill:')){fluids.get(panelMotion.kind.slice(13))?.setFraction(pourStartFraction*(1-smooth((t-.25)/.50)));piston.visible=t>.8;const fraction=(physical(session!).volumes.syringe??0)/1000*smooth((t-.25)/.50);syringeLiquid.visible=fraction>0;syringeLiquid.scale.y=Math.max(.001,fraction);syringeLiquid.position.y=.095+.05*fraction;const obj=roots.get(panelMotion.kind.slice(13));if(obj){const origin=home.get(panelMotion.kind.slice(13))!;const pour=operationPoint('filter').add(new THREE.Vector3(-.025,.04,0));obj.position.copy(origin).lerp(pour,Math.sin(Math.PI*t));obj.rotation.z=-.9*Math.sin(Math.PI*t)}}
      if(panelMotion.kind==='add-substrate'){
        if(!boat.parent)scene.add(boat)
        const mouth=operationPoint('reaction');mouthPosition.copy(mouth)
        const approach=smooth(t/.25)*(1-smooth((t-.79)/.21))
        const tilt=smooth((t-.25)/.16)*(1-smooth((t-.68)/.14))
        const angle=-.96*tilt,edge=.038
        boat.visible=true
        boat.traverse(child=>{if(child instanceof THREE.Mesh&&child!==powder){for(const mat of Array.isArray(child.material)?child.material:[child.material]){mat.opacity=1;mat.transparent=false;mat.depthWrite=true}}})
        boat.position.copy(mouth).add(new THREE.Vector3(-.115*(1-approach)-edge*Math.cos(angle),.040+.014*(1-approach)-edge*Math.sin(angle),0))
        boat.rotation.z=angle
        powder.visible=t<.66;powder.material.opacity=1;powder.material.transparent=false;powder.scale.setScalar(Math.max(.02,1-smooth((t-.43)/.22)));powder.scale.y*=.30
        for(const [index,grain] of granules.entries()){
          const elapsed=(t-.40-index*.006)*3.5
          grain.visible=elapsed>0&&elapsed<.12
          if(grain.visible){grain.position.copy(mouthPosition).add(new THREE.Vector3(Math.sin(index*2.4)*.004,.040-4.9*elapsed*elapsed,Math.cos(index*2.4)*.004))}
        }
        callbacks.hover(t<.36?'称量舟靠近瓶口':t<.66?'槲皮素粉末落入摇瓶':'移开称量舟，准备盖好摇瓶')
      }
      if(t===1){piston.visible=true;panelMotion=null;panelCameraBounds=[];obstacleFrame=-1;hidePour();if(route&&session)sync(route,session)}
    }
    if(++frame%30===0)models.updateQuality(camera)
    for(const fluid of [...fluids.values(),...solventLiquids])fluid.updatePlane()
    sourceMarker.visible=outline.visible&&!actionAnimation&&!panelMotion
    for(const [object,fade]of fades){
      if(object===boat&&panelMotion?.kind==='add-substrate')continue
      const progress=Math.min(1,(sceneNow()-fade.start)/400),value=THREE.MathUtils.lerp(fade.from,fade.to,smooth(progress))
      object.userData.fadeValue=value
      object.traverse(child=>{if(!(child instanceof THREE.Mesh))return;for(const m of Array.isArray(child.material)?child.material:[child.material]){const base=baseOpacities.get(m);if(base){m.opacity=base.opacity*value;m.transparent=base.transparent||value<1;m.depthWrite=base.depthWrite&&value>.999}}})
      if(progress===1){object.visible=fade.to===1;fades.delete(object)}
    }
    for(const [id,capObject] of parts){
      if(!id.endsWith(':cap')||capObject.parent!==scene)continue
      const owner=roots.get(id.slice(0,-4))
      capObject.visible=!!owner?.visible
      const fadeValue=owner?.userData.fadeValue??1
      capObject.traverse(child=>{
        if(!(child instanceof THREE.Mesh))return
        for(const material of Array.isArray(child.material)?child.material:[child.material]){
          const base=baseOpacities.get(material)
          if(base){material.opacity=base.opacity*fadeValue;material.transparent=base.transparent||fadeValue<1;material.depthWrite=base.depthWrite&&fadeValue>.999}
        }
      })
    }
    if(sourceMarker.visible&&highlighted){const bounds=new THREE.Box3().setFromObject(highlighted);sourceMarker.position.copy(bounds.getCenter(new THREE.Vector3()));sourceMarker.position.y=bounds.max.y+.018;const pulse=.008*(1+.18*Math.sin(sceneNow()*.006));sourceMarker.scale.setScalar(pulse)}
    if(cameraDeferred&&!actionAnimation&&!panelMotion&&(!session||!physical(session).busyUntil)&&sceneNow()>cameraHoldUntil){cameraDeferred=false;if(pendingZone){const zone=pendingZone;pendingZone=null;showZone(zone)}else{if(session&&route)sync(route,session);fly(commonFramingActive?['course:camera-frame']:operationFocus())}}
    animateCoursePlayback()
    if(!zoneExplorer.render(renderer))renderer.render(scene,camera)
  })
  function showZone(zone:string){
    if(!['prep','reaction','analysis'].includes(zone)||!session)return
    if(procedureRunning)stopProcedure=true // Resume inspection explicitly after browsing, at an action boundary.
    if(actionAnimation||panelMotion||down||automaticBusy||procedureRunning||coursePlayback||physical(session).busyUntil||sceneNow()<cameraHoldUntil){
      pendingZone=zone;cameraDeferred=true;callbacks.hover('当前动作完成后打开区域器材介绍');return
    }
    cameraFlight=null;cameraDeferred=false;pendingZone=null
    zoneExplorer.open(zone as LabZone)
  }

  return {
    sync,
    setComparisonSamples,
    playCourseBatch,
    positionForCourseLocation(id:string,location?:string){
      const view=comparisonVials.get(id);if(!view)return undefined
      const seat=location?mounts.get(location):undefined
      if(seat)return seat.owner.localToWorld(new THREE.Vector3(seat.point.x,seat.floor,seat.point.z)).toArray()
      return sampleWorldPosition({...view.state,physicalId:undefined,location}).toArray()
    },
    captureCoursePositions(){return Object.fromEntries([...comparisonVials].map(([id,view])=>[id,view.rendered.getWorldPosition(new THREE.Vector3()).toArray()]))},
    async playCourseSwitch(positions:Record<string,number[]>){
      const actions:CourseBatchAction[]=[]
      for(const [id,view] of comparisonVials){
        const from=positions[id],to=view.rendered.getWorldPosition(new THREE.Vector3())
        if(from&&to.distanceTo(new THREE.Vector3().fromArray(from))>.04)actions.push({id,label:view.state.label+' · 移至本组操作位置',kind:'move',location:'bench',fromPosition:from,toPosition:to.toArray(),from:view.state.volume,to:view.state.volume})
      }
      if(actions.length)await playCourseBatch(actions,'更换操作样品，其他样品保留在原位')
    },
    focusCourseSamples(force=false){
      const points=[...comparisonVials.values()].filter(view=>view.state.role==='reaction').map(view=>view.rendered.getWorldPosition(new THREE.Vector3()))
      if(!points.length)return
      const key=[...comparisonVials.values()].filter(view=>view.state.role==='reaction').map(view=>view.state.id).join('|')+'|'+Math.round(canvas.clientWidth)+'x'+Math.round(canvas.clientHeight)
      if(!force&&key===lastCommonFrame)return
      if(down||actionAnimation||panelMotion||coursePlayback)return
      lastCommonFrame=key;commonFrameCount++
      const bounds=new THREE.Box3()
      for(const view of comparisonVials.values())if(view.state.role==='reaction')bounds.union(new THREE.Box3().setFromObject(view.rendered))
      bounds.expandByScalar(.025)
      commonCameraFrame.position.copy(bounds.getCenter(new THREE.Vector3()))
      commonCameraFrame.scale.copy(bounds.getSize(new THREE.Vector3()))
      commonCameraFrame.updateMatrixWorld(true)
      fly(['course:camera-frame'])
    },
    focusCourseSample(owner:string){const view=[...comparisonVials.values()].find(view=>view.state.owner===owner&&view.state.role==='reaction');if(view){const bounds=new THREE.Box3().setFromObject(view.rendered).expandByScalar(.025);commonCameraFrame.position.copy(bounds.getCenter(new THREE.Vector3()));commonCameraFrame.scale.copy(bounds.getSize(new THREE.Vector3()));commonCameraFrame.updateMatrixWorld(true);fly(['course:camera-frame'],false,[])}},
    preparePanelAction(kind:string){if(chemistryActive()&&/a-workup:(layers|resin-filter|celite|evaporate|concentrate)|a-protect-dry/.test(kind))fly(['chem:workup']);if(kind.startsWith('syringe-fill:'))pourStartFraction=fluids.get(kind.slice(13))?.getSnapshot().fraction??0},
    skipAnimation(){
      if(coursePlayback)finishCoursePlayback()
      if(actionAnimation){
        const action=actionAnimation
        action.obj.position.copy(action.toPosition)
        action.obj.rotation.copy(action.toRotation)
        action.fallingTip?.removeFromParent()
        for(const [id,fraction]of action.fluidTo)fluids.get(id)?.setFraction(fraction)
        actionAnimation=null
      }
      panelMotion=null;panelCameraBounds=[];obstacleFrame=-1;piston.visible=true;hidePour()
      cameraHoldUntil=0;lastFocus=''
      if(route&&session){sync(route,session);cameraHoldUntil=0;cameraDeferred=false;if(!pendingZone)fly(operationFocus())}
      if(pendingZone&&(!session||!physical(session).busyUntil)){const zone=pendingZone;pendingZone=null;showZone(zone)}
      if(cameraFlight){camera.position.copy(cameraFlight.to);controls.target.copy(cameraFlight.target);cameraFlight=null}
      for(const [object,fade]of fades){
        object.visible=fade.to===1;object.userData.fadeValue=fade.to
        object.traverse(child=>{if(!(child instanceof THREE.Mesh))return;for(const m of Array.isArray(child.material)?child.material:[child.material]){
          const base=baseOpacities.get(m)
          if(base){m.opacity=base.opacity*fade.to;m.transparent=base.transparent||fade.to<1;m.depthWrite=base.depthWrite&&fade.to===1}
        }})
      }
      fades.clear();cameraDeferred=false;cameraHoldUntil=0;controls.enabled=true
      controls.enableDamping=false;controls.update();controls.enableDamping=true
      camera.updateMatrixWorld(true);scene.updateMatrixWorld(true)
    },
    stopProcedure(){stopProcedure=true},
    async playInspectionStep(prepare:()=>void){
      if(!session||procedureRunning||session.complete)return false
      const current=session,stepId=currentStep(current).id,started=current.started,version=presentationVersion,token=++procedureToken
      procedureRunning=true;stopProcedure=false
      try{
        for(let count=0;count<220;count++){
          while((actionAnimation||panelMotion||physical(current).busyUntil||cameraDeferred||cameraFlight||sceneNow()<cameraHoldUntil)&&!disposed&&!stopProcedure&&version===presentationVersion)await new Promise(resolve=>setTimeout(resolve,60))
          if(disposed||stopProcedure||version!==presentationVersion)return false
          if(current.complete||currentStep(current).id!==stepId||current.started!==started)return true
          const want=instruction(current),step=currentStep(current)
          prepare()
          const obj=parts.get(want.source),position=obj?.position.clone(),rotation=obj?.rotation.clone(),volumes={...physical(current).volumes}
          if(want.kind==='adjust'&&step.kind==='transfer'){
            const actual=Number(current.volumeText||0)*(toolSpecs[current.selectedTool].micro?1:1000)
            if(!callbacks.intent({kind:'adjust',source:want.source,delta:step.expectedUl-actual}))return false
          }
          if(obj?.userData.directId?.endsWith(':cap')){if(!capMotionClear(obj))return false;obj.userData.motionStartWorld=obj.getWorldPosition(new THREE.Vector3())}
          if(want.source.startsWith('syringe-fill:'))pourStartFraction=fluids.get(want.source.slice(13))?.getSnapshot().fraction??0
          if(want.kind==='drop'&&obj&&want.target&&!dropClear(obj,want.source,want.target))return false
          if(want.kind==='hold'&&obj&&!pdPourClear(obj))return false
          const pour=want.source==='add-substrate'||want.source.startsWith('syringe-fill:')&&current.routeId!=='chem-acid'
          if(pour&&!matchMedia('(prefers-reduced-motion: reduce)').matches)startPanelMotion(want.source)
          if(!callbacks.intent({kind:want.kind==='adjust'?'tap':want.kind,source:want.source,target:want.target})){if(pour){panelMotion=null;hidePour()}return false}
          const event=physical(current).events.at(-1)
          if(event?.source===want.source)event.method='inspect'
          if(!pour&&obj&&position&&rotation)beginActionAnimation(obj,position,rotation,want.kind,want.target,stepId,volumes)
          await new Promise(resolve=>setTimeout(resolve,100))
        }
        return false
      }finally{if(token===procedureToken)procedureRunning=false}
    },
    async playBatchCycle(){
      if(!session)return false
      const step=currentStep(session);if(step.kind!=='transfer')return false
      stopProcedure=false
      const initial=session.repetition,id=step.id,version=presentationVersion;automaticBusy=true;controls.enabled=false
      try{
        for(let i=0;i<40;i++){
          if(disposed||version!==presentationVersion||stopProcedure||currentStep(session).id!==id||session.repetition>initial&&!session.cycleDispensed)break
          const want=instruction(session)
          if(want.kind==='adjust'){
            const actual=Number(session.volumeText||0)*(toolSpecs[session.selectedTool].micro?1:1000)
            callbacks.intent({kind:'adjust',source:want.source,delta:step.expectedUl-actual})
          }
          const obj=parts.get(want.source),position=obj?.position.clone(),rotation=obj?.rotation.clone(),volumes={...physical(session).volumes}
          if(obj?.userData.directId?.endsWith(':cap')){if(!capMotionClear(obj))return false;obj.userData.motionStartWorld=obj.getWorldPosition(new THREE.Vector3())}
          if(want.kind==='drop'&&obj&&want.target&&!dropClear(obj,want.source,want.target))return false
          const accepted=callbacks.intent({kind:want.kind==='adjust'?'tap':want.kind,source:want.source,target:want.target})
          if(!accepted)break
          if(obj&&position&&rotation)beginActionAnimation(obj,position,rotation,want.kind,want.target,id,volumes)
          while(actionAnimation&&version===presentationVersion)await new Promise(resolve=>setTimeout(resolve,40))
          await new Promise(resolve=>setTimeout(resolve,80))
        }
      }finally{if(version===presentationVersion){automaticBusy=false;controls.enabled=true}}
      return !stopProcedure&&version===presentationVersion
    },
    resetPresentation(){zoneExplorer.close();lastCommonFrame='';pendingZone=null;presentationVersion++;procedureRunning=false;automaticBusy=false;previouslyRunning=false;for(const [object]of fades){object.visible=object.userData.fadeTarget===1}fades.clear();for(const object of roots.values()){delete object.userData.fadeTarget;delete object.userData.fadeValue;object.traverse(child=>{if(!(child instanceof THREE.Mesh))return;for(const m of Array.isArray(child.material)?child.material:[child.material]){const base=baseOpacities.get(m);if(base){m.opacity=base.opacity;m.transparent=base.transparent;m.depthWrite=base.depthWrite}}})}zoneObjects.clear();visibilityZone='';cameraHoldUntil=0;cameraDeferred=false;stopProcedure=true;piston.visible=true;actionAnimation?.fallingTip?.removeFromParent();actionAnimation=null;panelMotion=null;panelCameraBounds=[];obstacleFrame=-1;cameraFlight=null;hidePour();cancel();rotor.rotation.set(0,0,0);cup.position.x=0;piston.position.y=.23;transferStream.visible=false;filterStream.visible=false;boat.rotation.set(0,0,0);models.assemblies.shake.shaker.tray.position.x=0;models.assemblies.shake.shaker.tray.position.z=0;lastFocus=''},
    rebuildOnNextSync(){forceRebuild=true},
    playPanelAction(kind:string){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;startPanelMotion(kind)},
    focusZone:showZone,
    get zoneBrowsing(){return zoneExplorer.active},
    cancelInteraction(){zoneExplorer.close();if(pendingZone){pendingZone=null;cameraDeferred=false}cancel();if(route&&session)sync(route,session)},
    focusCurrent(){zoneExplorer.close();if(pendingZone){pendingZone=null;cameraDeferred=false}if(commonFramingActive){fly(['course:camera-frame']);return}if(session&&route){lastFocus='';sync(route,session)}},
    overview(){zoneExplorer.close();if(pendingZone){pendingZone=null;cameraDeferred=false}if(chemistryActive()){fly(['chem:hood'],true);return}fly(['tool:P20','tipbox','reaction','equipment',...reagentRoots.map(o=>o.userData.directId)],true)},
    motionDiagnostics(){return {time:sceneNow(),camera:camera.position.toArray(),cameraCollision:cameraBlocked(camera.position),interacting:!!down,moving:!!cameraFlight||cameraDeferred||sceneNow()<cameraHoldUntil,animating:!!actionAnimation||!!panelMotion||!!coursePlayback,procedureRunning,transportBlocks,transportFailure,active:actionAnimation?{id:actionAnimation.obj.userData.directId,position:actionAnimation.obj.getWorldPosition(new THREE.Vector3()).toArray(),path:actionAnimation.motionPath?.map(p=>p.toArray()),fraction:Math.min(1,(sceneNow()-actionAnimation.start)/actionAnimation.duration)}:null}},
    diagnostics(){
      const rect=canvas.getBoundingClientRect(),targetId=session?instruction(session).target:undefined
      const projectedTarget=targetId?operationPoint(targetId).project(camera):undefined
      const hitStack=targetId&&projectedTarget?(()=>{mouse.set(projectedTarget.x,projectedTarget.y);ray.setFromCamera(mouse,camera);return ray.intersectObjects([...roots.values(),...parts.values()],true).filter(h=>isSelectableHit(h)).slice(0,8).map(h=>({name:h.object.name,id:h.object.userData.directId??''}))})():[]
      const dropTarget=targetId&&projectedTarget?{id:targetId,x:rect.left+(projectedTarget.x+1)*rect.width/2,y:rect.top+(1-projectedTarget.y)*rect.height/2,radius:targetRadius(targetId),visible:objectIsVisible(parts.get(targetId)!)}:null
      const equipment=roots.get('equipment'),tool=roots.get('tool:'+session!.selectedTool),roof=equipment?.getObjectByName('R3_shaker_roof'),door=equipment?.getObjectByName('R3_shaker_door_hinge')
      const docking=route?.id==='R3'&&physical(session!).dock==='reaction'&&physical(session!).locations.reaction==='equipment:slot'
      const toolRoofCollision=!!(docking&&tool&&roof&&new THREE.Box3().setFromObject(tool).intersectsBox(new THREE.Box3().setFromObject(roof)))
      const toolDoorCollision=!!(docking&&tool&&door&&new THREE.Box3().setFromObject(tool).intersectsBox(new THREE.Box3().setFromObject(door)))
      const actionFrame=operationFocus().flatMap(id=>{
        const obj=parts.get(id);if(!obj||!objectIsVisible(obj))return []
        const bounds=new THREE.Box3().setFromObject(obj),points=[]
        for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])points.push(new THREE.Vector3(x,y,z).project(camera))
        return [{id,left:Math.min(...points.map(p=>(p.x+1)*rect.width/2)),right:Math.max(...points.map(p=>(p.x+1)*rect.width/2)),top:Math.min(...points.map(p=>(1-p.y)*rect.height/2)),bottom:Math.max(...points.map(p=>(1-p.y)*rect.height/2))}]
      })
      // Include standalone active vessels and aliases, not only comparison views.
      // Dedupe by rendered object identity: an alias must not collide with itself.
      const vesselObjects=new Map<THREE.Object3D,string>()
      for(const [id,obj] of roots)if(/^(reaction$|sample:|aliquot:|vial:|chem:product$|chem:flask$|chem:tube:|standard:|acid-balance$|nmr:tube)/.test(id)&&objectIsVisible(obj))vesselObjects.set(obj,id)
      for(const [id,view]of comparisonVials)if(objectIsVisible(view.rendered)&&!vesselObjects.has(view.rendered))vesselObjects.set(view.rendered,id)
      const vessels=[...vesselObjects].map(([object,id])=>({id,object,box:new THREE.Box3().setFromObject(object)}))
      const vesselClearance:Array<{a:string;b:string;overlap:number[]}>=[]
      for(let i=0;i<vessels.length;i++)for(let j=i+1;j<vessels.length;j++){
        const a=vessels[i],b=vessels[j]
        if(a.object===b.object)continue
        const overlap=a.box.clone().intersect(b.box).getSize(new THREE.Vector3())
        if(Math.min(overlap.x,overlap.y,overlap.z)>.002)vesselClearance.push({a:a.id,b:b.id,overlap:overlap.toArray()})
      }
      return {zoneExplorer:zoneExplorer.diagnostics(),consumableState:session?{...resourceState(physical(session)),cleanVisible:tipSlots.filter(o=>o.visible).length,wasteVisible:usedTips.filter(o=>o.visible).length,falling:actionAnimation?.fallingTip?.visible?actionAnimation.fallingTip.getWorldPosition(new THREE.Vector3()).toArray():null,retained:usedTips.filter(o=>o.visible).map(o=>o.getWorldPosition(new THREE.Vector3()).toArray()),binOrigin:waste.getWorldPosition(new THREE.Vector3()).toArray()}:null,commonFrameCount,vesselClearance,vesselDiagnosticCount:vessels.length,largeRackCount:1+[...additionalLargeRacks.values()].filter(rack=>rack.visible).length,chemical:chemicalStation.diagnostics(),coursePlayback:coursePlayback?{phase:(sceneNow()-coursePlayback.start)/coursePlayback.duration,count:coursePlayback.actions.length}:null,comparisonSamples:[...comparisonVials].map(([id,view])=>({id,position:view.rendered.getWorldPosition(new THREE.Vector3()).toArray(),location:view.state.location,visible:objectIsVisible(view.rendered),volume:view.state.volume,role:view.state.role,owner:view.state.owner,created:view.created})),parallelEquipment:[...parallelEquipment].map(([bank,obj])=>({bank,visible:objectIsVisible(obj),position:obj.position.toArray()})),nmrBatch:[...nmrBatchTubes].map(([id,obj])=>({id,position:obj.position.toArray(),visible:objectIsVisible(obj)})),centrifugeBanks:1+extraCentrifuges.filter(entry=>entry.root.visible).length,interacting:!!down,contactVisibility:session?[instruction(session).source,instruction(session).target].filter((id):id is string=>!!id&&parts.has(id)).map(id=>({id,clear:contactClear(id,camera.position)})):[],presentationVersion,cameraCollision:cameraBlocked(camera.position),transportBlocks,transportFailure,cameraSafety:{clearance:cameraClearance,obstacles:cameraObstacles().length,cuts:cameraCuts,blocks:cameraBlocks,path:cameraFlight?.path.map(p=>p.toArray())},fading:fades.size,procedureRunning,pour:{visible:boat.visible,grains:granules.filter(grain=>grain.visible).length},cameraLocked:!!down||!!actionAnimation||!!panelMotion||sceneNow()<cameraHoldUntil,highlight:highlighted?.userData.directId,filterAnimation:{pistonY:piston.position.y,liquidScale:syringeLiquid.scale.y},activeZone,seats:[...roots].filter(([,o])=>o.userData.seat).map(([id,o])=>({id,seat:o.userData.seat,position:o.position.toArray(),expected:(()=>{const m=mounts.get(o.userData.seat)!;return m.owner.localToWorld(new THREE.Vector3(m.point.x,m.floor,m.point.z)).toArray()})()})),motors:{vortex:cup.position.x,rotor:rotor.rotation.y,shaker:models.assemblies.shake.shaker.tray.position.toArray()},presentation:[...parts].filter(([id])=>/lid$|cap$|start$|^reaction$|^vial:|^sample:|^tool:P(20|200|5|10)$/.test(id)).map(([id,o])=>({id,position:o.getWorldPosition(new THREE.Vector3()).toArray(),rotation:o.rotation.toArray()})),actionFrame,liquidClipping:renderer.localClippingEnabled,liquids:[...fluids].map(([id,f])=>({id,...f.getSnapshot()})),blenderLoaded,lastIntent,toolRoofCollision,toolDoorCollision,camera:camera.position.toArray(),target:controls.target.toArray(),moving:!!cameraFlight||cameraDeferred||sceneNow()<cameraHoldUntil,animating:!!actionAnimation||!!panelMotion||!!coursePlayback,batching:automaticBusy,drawCalls:renderer.info.render.calls,snapRadius,dropTarget,hitStack,
        parts:[...parts].map(([id,obj])=>{const p=projected(obj);return{id,x:rect.left+(p.x+1)*rect.width/2,y:rect.top+(1-p.y)*rect.height/2,world:obj.getWorldPosition(new THREE.Vector3()).toArray(),bounds:new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()).toArray(),visible:objectIsVisible(obj)&&Math.abs(p.x)<1&&Math.abs(p.y)<1&&p.z<1}})}
    },
    dispose(){
      zoneExplorer.dispose();disposed=true;actionAnimation=null;renderer.setAnimationLoop(null);observer.disconnect();visibilityObserver.disconnect();document.removeEventListener('visibilitychange',onVisibilityChange);controls.dispose()
      canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointermove',pointerMove);canvas.removeEventListener('pointerup',pointerUp);canvas.removeEventListener('pointercancel',cancel);canvas.removeEventListener('wheel',wheel,true);canvas.removeEventListener('dblclick',dblclick)
      markerTexture.dispose();targetMarker.material.dispose()
      for(const f of [...fluids.values(),...solventLiquids])f.dispose()
      for(const l of labels){l.texture.dispose();l.mesh.geometry.dispose();(l.mesh.material as THREE.Material).dispose()}
      chemicalStation.dispose();models.dispose();renderer.dispose()
    },
  }
}

