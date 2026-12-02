import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
// The environment is generated from geometry/lights, not an external HDR or model.
export function configureLaboratoryRenderer(renderer:THREE.WebGLRenderer,scene:THREE.Scene){
  renderer.localClippingEnabled=true
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.9
  renderer.outputColorSpace=THREE.SRGBColorSpace
  renderer.transmissionResolutionScale=.5
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap
  const environment=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer)
  const target=pmrem.fromScene(environment,.04,.1,100)
  scene.environment=target.texture;scene.environmentIntensity=.55
  environment.dispose();pmrem.dispose()
  const ceiling=()=>Math.min(window.devicePixelRatio,1.25)
  const adaptive=createAdaptivePixelRatio(renderer,Math.max(.9,ceiling()),ceiling)
  return{
    pixelRatio:adaptive.pixelRatio,
    recordFrame:adaptive.recordFrame,
    dispose(){scene.environment=null;target.dispose()},
  }
}
// Shared adaptive pixel-ratio policy: 120-frame windows, >20ms mean steps down by .2
// (floor .75), <14ms mean for 4 consecutive windows steps up by .1 toward the ceiling.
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
      if(mean>20){next=Math.max(.75,scale-.2);recovery=0}
      else if(mean<14&&++recovery>=4){next=Math.max(.9,Math.min(maxScale(),scale+.1));recovery=0}
      if(Math.abs(next-scale)<.01)return false
      scale=next;renderer.setPixelRatio(scale);renderer.shadowMap.enabled=true
      return true
    },
  }
}
