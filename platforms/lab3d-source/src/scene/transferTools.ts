import * as THREE from 'three'
import type {RenderAssets} from './renderAssets.ts'
import {pipetteModelForVolume,pipetteModelLabel,transferToolLabel,type TransferTool} from '../interaction/transferPreparation.ts'
/** One presented transfer tool at a time, all share the existing semantic id "pipette". */
export function createTransferTools(scene:THREE.Scene,assets:RenderAssets){
 const root=new THREE.Group();root.name='large_volume_transfer_tool';root.userData.entityId='pipette';root.visible=false;scene.add(root)
 const graduated=new THREE.Group(),dispenser=new THREE.Group();root.add(graduated,dispenser)
 const tube=new THREE.Mesh(assets.geometry('graduated-transfer-glass',()=>new THREE.CylinderGeometry(.006,.004,.22,24)),assets.readableShell('glass'));tube.position.y=.10;graduated.add(tube)
 const bulb=new THREE.Mesh(assets.geometry('graduated-transfer-bulb',()=>new THREE.SphereGeometry(.022,24,16)),assets.plastic(0x426d83));bulb.position.y=.24;graduated.add(bulb)
 const neck=new THREE.Mesh(assets.geometry('graduated-transfer-nozzle',()=>new THREE.CylinderGeometry(.004,.001,.025,16)),assets.plastic(0x9cbdc7));neck.position.y=-.022;graduated.add(neck)
 const body=new THREE.Mesh(assets.geometry('teaching-dosing-body',()=>new THREE.CylinderGeometry(.04,.045,.12,32)),assets.plastic(0x4d7481));body.position.y=.06;dispenser.add(body)
 const head=new THREE.Mesh(assets.geometry('teaching-dosing-head',()=>new THREE.BoxGeometry(.11,.025,.045)),assets.plastic(0xc6d9d9));head.position.set(.025,.13,0);dispenser.add(head)
 const spout=new THREE.Mesh(assets.geometry('teaching-dosing-spout',()=>new THREE.CylinderGeometry(.005,.003,.06,16)),assets.metal());spout.position.set(.07,.10,0);dispenser.add(spout)
 const display=new THREE.Mesh(assets.geometry('transfer-tool-display',()=>new THREE.PlaneGeometry(.11,.055)),assets.labelMaterial({title:'移液／加液工具',subtitle:'教学模式',footer:'非实测'}));display.name='pipette_label_0';display.position.set(.075,.18,.026);display.userData.guidanceOnly=true;root.add(display)
 let mode:TransferTool='micropipette'
 return{
  sync(next:TransferTool,near:THREE.Object3D|null,volumeUl?:number|null){
   mode=next;root.visible=next!=='micropipette'&&!!near
   graduated.visible=next==='graduated_pipette';dispenser.visible=next==='teaching_dispenser'
   if(near&&root.visible){near.updateWorldMatrix(true,false);const p=near.getWorldPosition(new THREE.Vector3());root.position.set(p.x-.22,p.y,p.z+.14)}
   root.userData.label=next==='teaching_dispenser'?transferToolLabel(next):pipetteModelLabel(pipetteModelForVolume(volumeUl??null));root.userData.operationAnchors={tip:next==='teaching_dispenser'?{x:.07,y:.07,z:0}:{x:0,y:-.034,z:0}}
  },
  object:()=>mode==='micropipette'?null:root,
  dispose(){root.removeFromParent()},
 }
}
