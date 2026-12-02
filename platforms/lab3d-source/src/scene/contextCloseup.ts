import type * as THREE from 'three'
import {renderedCameraBounds} from './cameraBounds.ts'
/** Original renderable objects only. No synthetic table patch and no model relocation. */
export function createContextCloseup(_scene:THREE.Scene,resolve:(id:string)=>THREE.Object3D|null){
 return{
  objects(id:string,_mode:string){
   const root=resolve(id);if(!root)return[]
   const target=id==='pipette'?root.getObjectByName('pipette_1')??root:root
   const box=renderedCameraBounds([target]);if(box.isEmpty())return[]
   return[target]
  },
  dispose(){},
 }
}
