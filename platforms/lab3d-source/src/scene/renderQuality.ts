import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
// 环境由几何体/灯光生成，不使用外部 HDR 或模型。
export function configureLaboratoryRenderer(renderer:THREE.WebGLRenderer,scene:THREE.Scene){
  renderer.localClippingEnabled=true
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=0.9
  renderer.outputColorSpace=THREE.SRGBColorSpace
  renderer.transmissionResolutionScale=0.5
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap
  const environment=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer)
  const target=pmrem.fromScene(environment,0.04,0.1,100)
  scene.environment=target.texture;scene.environmentIntensity=0.55
  environment.dispose();pmrem.dispose()
  const ceiling=()=>Math.min(window.devicePixelRatio,1.25)
  const adaptive=createAdaptivePixelRatio(renderer,Math.max(0.9,ceiling()),ceiling)
  return{
    pixelRatio:adaptive.pixelRatio,
    recordFrame:adaptive.recordFrame,
    dispose(){scene.environment=null;target.dispose()},
  }
}
// 共享的自适应像素比策略：120 帧窗口，均值 >20ms 降 0.2
// （下限 0.75）；连续 4 个窗口均值 <14ms 升 0.1，直至上限。
export function createAdaptivePixelRatio(renderer:THREE.WebGLRenderer,initialScale:number,maxScale:()=>number){
  let scale=initialScale,frameMs=0,frames=0,recovery=0
  renderer.setPixelRatio(scale)
  return{
    pixelRatio:()=>scale,
    recordFrame(deltaMs:number):boolean{
      if(!Number.isFinite(deltaMs)||deltaMs<=0||deltaMs>250)return false
      frameMs+=deltaMs;frames++
      if(frames<120)return false
      const mean=frameMs/frames;frameMs=0;frames=0
      let next=scale
      if(mean>20){next=Math.max(0.75,scale-0.2);recovery=0}
      else if(mean<14&&++recovery>=4){next=Math.max(0.9,Math.min(maxScale(),scale+0.1));recovery=0}
      if(Math.abs(next-scale)<0.01)return false
      scale=next;renderer.setPixelRatio(scale);renderer.shadowMap.enabled=true
      return true
    },
  }
}
