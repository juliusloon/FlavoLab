import {liquidPalette,liquidColorNotice} from '../interaction/liquidPalette.ts'
import * as THREE from 'three'
import { createVolumeTable, heightForVolumeFraction, radiusAtHeight, latheFromProfile, type RadialPoint } from './vesselGeometry.ts'
import type { RenderAssets } from './renderAssets.ts'

export function createProfileLiquid(options:{profile:readonly RadialPoint[];bottomY?:number;color?:THREE.ColorRepresentation;assets?:RenderAssets;key?:string}){
  const table=createVolumeTable(options.profile),anchor=new THREE.Group()
  anchor.name='liquid_anchor';anchor.position.y=options.bottomY??0
  const closed=[{radius:0,y:table.minY},...options.profile] // The separate meniscus closes the top, including a completely full tube.
  const geometry=options.assets?options.assets.geometry('liquid-'+options.key,()=>latheFromProfile(closed,64)):latheFromProfile(closed,64)
  const plane=new THREE.Plane(new THREE.Vector3(0,-1,0),0),localPlane=plane.clone()
  const material=new THREE.MeshPhysicalMaterial({color:options.color??liquidPalette.buffer,metalness:0,roughness:.24,clearcoat:.25,clearcoatRoughness:.2,
    transmission:0,ior:1.33,transparent:true,opacity:.9,depthWrite:true,clippingPlanes:[plane]})
  const body=new THREE.Mesh(geometry,material);body.name='practical_liquid'
  const makeMeniscus=()=>latheFromProfile(Array.from({length:9},(_,i)=>{const r=i/8;return{radius:r,y:-.018*(1-r*r)}}),64)
  const surfaceGeometry=options.assets?options.assets.geometry('meniscus-bowl-v2',makeMeniscus):makeMeniscus()
  const surfaceMaterial=new THREE.MeshPhysicalMaterial({color:options.color??liquidPalette.buffer,metalness:0,roughness:.19,clearcoat:.35,transparent:true,opacity:.94,side:THREE.DoubleSide,depthWrite:true})
  const surface=new THREE.Mesh(surfaceGeometry,surfaceMaterial);surface.name='liquid_meniscus';surface.rotation.x=0
  const rim=new THREE.Mesh(new THREE.RingGeometry(.965,1,64),new THREE.MeshBasicMaterial({color:0xd8edf1,transparent:true,opacity:.38,side:THREE.DoubleSide,depthWrite:false}))
  rim.name='teaching_meniscus_highlight';rim.rotation.x=-Math.PI/2;rim.userData.schematicOnly=true
  anchor.userData.notice=liquidColorNotice
  body.renderOrder=1;surface.renderOrder=2;rim.renderOrder=3
  anchor.add(body,surface,rim)
  const startColor=material.color.clone(),targetColor=material.color.clone();let colorProgress=1
  function setColor(color:THREE.ColorRepresentation,snap=false){const next=new THREE.Color(color);if(next.equals(targetColor)&&!snap)return;startColor.copy(material.color);targetColor.copy(next);colorProgress=snap?1:0;if(snap){material.color.copy(next);surfaceMaterial.color.copy(next)}}
  function updateColor(delta:number,reduced=false){if(disposed||!Number.isFinite(delta)||delta<0)return;colorProgress=reduced?1:Math.min(1,colorProgress+Math.min(delta,.1)/.45);material.color.lerpColors(startColor,targetColor,colorProgress);surfaceMaterial.color.copy(material.color)}
  let current:number|null=null,height=table.minY,disposed=false
  function updatePlane():void{
    if(disposed||current===null)return
    anchor.updateWorldMatrix(true,false)
    localPlane.normal.set(0,-1,0);localPlane.constant=height
    plane.copy(localPlane).applyMatrix4(anchor.matrixWorld)
  }
  function setFraction(fraction:number|null):void{
    if(disposed)return
    current=fraction!==null&&Number.isFinite(fraction)?THREE.MathUtils.clamp(fraction,0,1):null
    const visible=current!==null&&current>0
    body.visible=visible;surface.visible=visible;rim.visible=visible
    anchor.userData.volumeState=current===null?'unknown':current===0?'empty':'contains_liquid'
    body.userData.displayFraction=current
    if(current===null){body.userData.height=null;return}
    height=heightForVolumeFraction(table,current)
    surface.position.y=height
    const radius=Math.max(1e-8,radiusAtHeight(table.points,height))
    surface.scale.set(radius,radius,radius);rim.scale.copy(surface.scale);rim.position.y=height+.00004
    body.userData.displayFraction=current;body.userData.height=height
    updatePlane()
  }
  // Transforms may change after the animation update (drag, tray vibration, HMR).
  // Refresh against the actual world matrix immediately before every draw.
  body.onBeforeRender=updatePlane
  setFraction(null)
  return{anchor,body,surface,table,setFraction,updatePlane,setColor,updateColor,
    getSnapshot:()=>({fraction:current,height,bottomY:anchor.position.y,volume:table.volume,color:'#'+material.color.getHexString(),targetColor:'#'+targetColor.getHexString()}),
    dispose(){if(disposed)return;disposed=true;anchor.removeFromParent();material.dispose();surfaceMaterial.dispose();rim.geometry.dispose();rim.material.dispose();if(!options.assets){geometry.dispose();surfaceGeometry.dispose()}},
  }
}
