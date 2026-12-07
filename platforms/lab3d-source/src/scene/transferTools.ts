import * as THREE from 'three'
import type {RenderAssets} from './renderAssets.ts'
import {pipetteModelForVolume,pipetteModelLabel,transferToolLabel,type TransferTool} from '../interaction/transferPreparation.ts'
/** 同一时刻只呈现一件转移工具，全部沿用既有语义 id "pipette"。 */
export function createTransferTools(scene:THREE.Scene,assets:RenderAssets){
 const root=new THREE.Group();root.name='large_volume_transfer_tool';root.userData.entityId='pipette';root.visible=false;scene.add(root)
 const graduated=new THREE.Group(),dispenser=new THREE.Group();root.add(graduated,dispenser)
 const tube=new THREE.Mesh(assets.geometry('graduated-transfer-glass',()=>new THREE.CylinderGeometry(0.006,0.004,0.22,24)),assets.readableShell('glass'));tube.position.y=0.10;graduated.add(tube)
 const bulb=new THREE.Mesh(assets.geometry('graduated-transfer-bulb',()=>new THREE.SphereGeometry(0.022,24,16)),assets.plastic(0x426d83));bulb.position.y=0.24;graduated.add(bulb)
 const neck=new THREE.Mesh(assets.geometry('graduated-transfer-nozzle',()=>new THREE.CylinderGeometry(0.004,0.001,0.025,16)),assets.plastic(0x9cbdc7));neck.position.y=-0.022;graduated.add(neck)
 const body=new THREE.Mesh(assets.geometry('teaching-dosing-body',()=>new THREE.CylinderGeometry(0.04,0.045,0.12,32)),assets.plastic(0x4d7481));body.position.y=0.06;dispenser.add(body)
 const head=new THREE.Mesh(assets.geometry('teaching-dosing-head',()=>new THREE.BoxGeometry(0.11,0.025,0.045)),assets.plastic(0xc6d9d9));head.position.set(0.025,0.13,0);dispenser.add(head)
 const spout=new THREE.Mesh(assets.geometry('teaching-dosing-spout',()=>new THREE.CylinderGeometry(0.005,0.003,0.06,16)),assets.metal());spout.position.set(0.07,0.10,0);dispenser.add(spout)
 const display=new THREE.Mesh(assets.geometry('transfer-tool-display',()=>new THREE.PlaneGeometry(0.11,0.055)),assets.labelMaterial({title:'移液／加液工具',subtitle:'教学模式',footer:'非实测'}));display.name='pipette_label_0';display.position.set(0.075,0.18,0.026);display.userData.guidanceOnly=true;root.add(display)
 let mode:TransferTool='micropipette'
 return{
  sync(next:TransferTool,near:THREE.Object3D|null,volumeUl?:number|null){
   mode=next;root.visible=next!=='micropipette'&&!!near
   graduated.visible=next==='graduated_pipette';dispenser.visible=next==='teaching_dispenser'
   if(near&&root.visible){near.updateWorldMatrix(true,false);const p=near.getWorldPosition(new THREE.Vector3());root.position.set(p.x-0.22,p.y,p.z+0.14)}
   root.userData.label=next==='teaching_dispenser'?transferToolLabel(next):pipetteModelLabel(pipetteModelForVolume(volumeUl??null));root.userData.operationAnchors={tip:next==='teaching_dispenser'?{x:0.07,y:0.07,z:0}:{x:0,y:-0.034,z:0}}
  },
  object:()=>mode==='micropipette'?null:root,
  dispose(){root.removeFromParent()},
 }
}
