import * as THREE from 'three'
export function createLiveScreen(width=512,height=256,theme:'dark'|'light'='dark'){
 const canvas=typeof document==='undefined'?null:document.createElement('canvas')
 if(canvas){canvas.width=width;canvas.height=height}
 const ctx=canvas?.getContext('2d')??null,texture=canvas?new THREE.CanvasTexture(canvas):null
 if(texture){texture.colorSpace=THREE.SRGBColorSpace;texture.userData.procedural=true}
 const material=new THREE.MeshBasicMaterial({map:texture,color:texture?0xffffff:theme==='light'?0xeaf2ed:0x17372c,toneMapped:false,side:THREE.DoubleSide})
 let signature='',disposed=false
 function update(lines:readonly string[],warning=false){
  const key=JSON.stringify([lines,warning]);if(disposed||key===signature)return
  signature=key;material.userData.text=[...lines].slice(0,4)
  if(!ctx||!canvas||!texture)return
  ctx.fillStyle=warning?'#602c2c':theme==='light'?'#edf4ee':'#153831';ctx.fillRect(0,0,width,height)
  ctx.strokeStyle=warning?'#e6a0a0':theme==='light'?'#6b8277':'#83b7a1';ctx.lineWidth=3;ctx.strokeRect(4,4,width-8,height-8)
  const shown=lines.slice(0,4),row=height/Math.max(2,shown.length)
  shown.forEach((line,i)=>{let font=Math.min(width*(i===0?0.16:0.085),row*0.52);do{ctx.font='600 '+font+'px "Microsoft YaHei",sans-serif';if(ctx.measureText(line).width<width-30)break;font-=2}while(font>15)
   ctx.fillStyle=warning?'#fff0ed':theme==='light'?'#183d2e':i===0?'#f1fff6':'#aed0bf';ctx.fillText(line,16,row*(i+0.72))
  })
  texture.needsUpdate=true
 }
 return{material,texture,update,getText:()=>signature,dispose(){if(disposed)return;disposed=true;texture?.dispose();material.dispose()}}
}
