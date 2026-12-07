import * as THREE from 'three'
export function createPumpFlow(root:THREE.Object3D){
 const original=new Map<THREE.Mesh,THREE.Material|THREE.Material[]>(),materials:THREE.MeshStandardMaterial[]=[]
 const canvas=typeof document==='undefined'?null:document.createElement('canvas')
 if(canvas){canvas.width=64;canvas.height=8;const c=canvas.getContext('2d');if(c){c.fillStyle='#d9f1e8';c.fillRect(0,0,64,8);c.fillStyle='#329e8b';for(let x=0;x<64;x+=16)c.fillRect(x,0,8,8)}}
 const texture=canvas?new THREE.CanvasTexture(canvas):null
 if(texture){texture.wrapS=THREE.RepeatWrapping;texture.repeat.set(12,1);texture.colorSpace=THREE.SRGBColorSpace}
 let remaining=0
 function stop(){for(const [mesh,material]of original)mesh.material=material;original.clear();materials.forEach(m=>m.dispose());materials.length=0;remaining=0}
 return{play(pumpId:string){stop();const i=/R3_peristaltic_pump_([0-2])$/.exec(pumpId)?.[1];if(i===undefined)return
  for(const name of ['R3_feed_to_pump_','R3_pump_to_tank_']){
   const line=root.getObjectByName(name+i)
   if(!(line instanceof THREE.Mesh))continue
   original.set(line,line.material);const m=new THREE.MeshStandardMaterial({map:texture,color:0x8ad4c0,roughness:0.25,emissive:0x174c43,emissiveIntensity:0.3});line.material=m;materials.push(m)
  }
  remaining=4
 },update(delta:number){if(!Number.isFinite(delta)||delta<0)return;if(remaining>0){remaining-=Math.min(delta,0.1);if(texture)texture.offset.x-=Math.min(delta,0.1)*0.7;if(remaining<=0)stop()}},stop,dispose(){stop();texture?.dispose()}}
}
