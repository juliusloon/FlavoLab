/* 操作动画只表现器具动作；不生成反应观测、移液体积或实测质量。 */
export const LAB_MOTION=(()=>{
  const ns='http://www.w3.org/2000/svg';
  const pipette=`<rect x="-8" y="-71" width="16" height="44" rx="5" fill="#f0f7fc" stroke="#6c9bb4" stroke-width="2"/><rect x="-4" y="-83" width="8" height="13" rx="2" fill="#43acd6"/><rect x="-5" y="-56" width="10" height="13" fill="#c1dfed"/><path d="M-4-27H4L2-4H-2Z" fill="#d6e9f5" stroke="#8db4c8"/><path class="motion-liquid" d="M-2-20H2V-5H-2Z" fill="#50b9e9"/>`;
  function node(svg,html){
    const g=document.createElementNS(ns,'g');
    g.setAttribute('class','motion-layer');
    g.setAttribute('aria-hidden','true');
    g.style.pointerEvents='none';
    g.innerHTML=html;
    svg.append(g);
    return g;
  }
  async function tween(el,frames,ms,onProgress){
    if(!el.isConnected)return;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches||el.getRootNode().querySelector('.reduce-motion'))ms=1;
    const a=el.animate(frames,{duration:ms,easing:'ease-in-out',fill:'forwards'});
    let frame;
    const tick=()=>{
      onProgress?.(Math.min(1,Number(a.currentTime||0)/ms));
      if(a.playState==='running')frame=requestAnimationFrame(tick);
    };
    if(onProgress)tick();
    try{await a.finished;onProgress?.(1);}catch{}finally{cancelAnimationFrame(frame);}
    return a;
  }
  const pos=(x,y)=>`translate(${x}px,${y}px)`;
  async function transfer(svg,{source=[270,385],dest=[533,401],mode='both',title='取液与加入 · 动作示意',solid=false,sourceId='single',onStage=()=>{},onProgress=()=>{}}={}){
    const g=node(svg,`<g class="moving-tool">${solid?'<path d="M-15-65H15L20-55V-17H-20V-55Z" fill="#ad7a4e" stroke="#634d3e"/><rect x="-14" y="-48" width="28" height="19" fill="#fff"/><text x="0" y="-35" text-anchor="middle" font-size="8">底物</text>':pipette}</g><g class="motion-caption"><rect x="370" y="265" width="325" height="33" rx="8" fill="#163d58ee"/><text x="532" y="286" text-anchor="middle" fill="#eefaff" font-size="13">${title}</text></g>`);
    const tool=g.querySelector('.moving-tool'),liquid=g.querySelector('.motion-liquid');
    const capSelector=[mode!=='dispense'?'#source-'+sourceId+' .bottle-cap':'',mode!=='aspirate'?'#vessel-drawing .vessel-cap':''].filter(Boolean).join(',');
    const caps=[...svg.querySelectorAll(capSelector)].map(el=>el.animate([{transform:'translateY(0)'},{transform:'translateY(-15px)'}],{duration:200,fill:'forwards'}));
    try{
      if(mode!=='dispense'){
        onStage(solid?'按所选用量加入槲皮素（示意）':'移液器伸入试剂瓶，演示取液');
        if(liquid)liquid.style.opacity='0';
        await tween(tool,[{transform:pos(source[0],source[1]-66)},{transform:pos(source[0],source[1])}],380);
        onProgress('aspirate',0);
        if(liquid)await tween(liquid,[{opacity:0},{opacity:1}],1000,x=>onProgress('aspirate',x));
      }
      if(mode==='aspirate')await tween(tool,[{transform:pos(source[0],source[1])},{transform:pos(555,393)}],450);
      if(mode!=='aspirate'){
        onStage(solid?'将材料加入当前容器 · 形态示意':'移到当前容器，演示排液');
        await tween(tool,[{transform:pos(mode==='dispense'?555:source[0],mode==='dispense'?395:source[1])},{transform:pos(dest[0],dest[1]-60),offset:0.65},{transform:pos(dest[0],dest[1])}],650);
        onProgress('dispense',0);
        if(solid){await tween(tool,[{transform:pos(dest[0],dest[1])+' rotate(0deg)'},{transform:pos(dest[0],dest[1])+' rotate(35deg)'}],1200,x=>onProgress('dispense',x));}
        else {
          const stream=node(svg,`<path d="M${dest[0]} ${dest[1]}v24" stroke="#6acffa" stroke-width="3" stroke-dasharray="3 4"/><circle cx="${dest[0]}" cy="${dest[1]+20}" r="3" fill="#5fc2e9"/>`);
          if(liquid)await tween(liquid,[{opacity:1},{opacity:0}],1200,x=>onProgress('dispense',x));
          stream.remove();
        }
      }
      await tween(tool,[{opacity:1},{opacity:0}],160);
    }finally{g.remove();for(const cap of caps)cap.cancel();}
  }
  async function filter(svg,onStage=()=>{}){
    onStage('复溶样品转入注射器，推注通过0.45 μm滤器并收集（动作示意）');
    const plunger=svg.querySelector('#filter-plunger'),layer=node(svg,'<path d="M944 459v14" fill="none" stroke="#7dd7f2" stroke-width="3" stroke-dasharray="3 3"/><text x="814" y="391" font-size="12" fill="#e2f5ff">推注过滤 · 不代表纯度测量</text>');
    try{if(plunger)await tween(plunger,[{transform:'translateY(0)'},{transform:'translateY(22px)'}],1100);}finally{if(plunger)plunger.getAnimations().forEach(a=>a.cancel());layer.remove();}
  }
  return {transfer,filter};
})();
