import type * as THREE from 'three'
import {renderedCameraBounds} from './cameraBounds.ts'
/** 仅原始可渲染对象；不合成桌面贴片，也不移动模型。 */
export function createContextCloseup(resolve:(id:string)=>THREE.Object3D|null){
 return{
  objects(id:string){
   const root=resolve(id);if(!root)return[]
   const target=id==='pipette'?root.getObjectByName('pipette_1')??root:root
   const box=renderedCameraBounds([target]);if(box.isEmpty())return[]
   return[target]
  },
  dispose(){},
 }
}
