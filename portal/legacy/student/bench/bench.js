import {BENCH_ENGINE as E} from './engine.js';
import {LAB_SCENE} from './scene.js';
import {LAB_MOTION} from './motion.js';
import {LAB_TEACHING} from './teaching.js';
import {createInstrumentPanels} from './panels.js';
import {escapeHTML as esc} from '../ui.js';

export function mountBench(host,{snapshot,route,stage,onChange,onLearning,panel='equipment',reducedMotion=false,plan=null}) {
  const root=host,shell=host,events=new AbortController();
  let alive=true;
  if(reducedMotion)shell.classList.add('reduce-motion');
  const $=s=>root.querySelector(s);
  let state=structuredClone(snapshot||E.fresh(route)),noticeTimer=null,drag=null,ignoreClick=false,busy=false,lastInspector=null;
  const p=()=>E.routes[state.route];
  state.pipette??=null;
  state.cooled??=Boolean(state.extracted||state.dried||state.processed);state.cooling??=false;
  state.dryStage??=state.dried?'complete':'idle';state.drying??=false;
  if(['balance','centrifuge'].includes(state.selected))state.selected='outlet';
  if(state.route==='R2'&&state.location==='processing'&&!state.cooled)state.location='termination';
  delete state.weighing;
  const plannedAmounts=()=>{
    if(!plan)return {};
    if(state.route==='R1')return {quercetin:Number(plan.concentration),ugt:Number(plan.ugtActivity)||70,sus:Number(plan.susActivity)||120,dmso10:Number(plan.dmso)||10};
    if(state.route==='R2')return {rutin:Number(plan.concentration),rham:Number(plan.enzymeActivity)/1000||1.2,dmso5:Number(plan.dmso)||5};
    return {qfeed:Number(plan.concentration)};
  };
  const plannedDevice=()=>!plan?null:{temp:Number(plan.temperature),duration:state.route==='R3'?(state.grown?Number(plan.duration)/60:12):Number(plan.duration)};
  const panels=createInstrumentPanels(state,{targetName,plannedAmounts,plannedDevice}),quantity=panels.quantity;
  function save(){if(!alive)return;onChange(structuredClone(state));}
  function message(text,type='success'){const el=$('#bench-feedback');el.textContent=text;el.className=type==='success'?'':type;el.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>el.hidden=true,type==='error'?7500:5200);}
  function select(object){if(busy)return;showPanel('equipment');state.selected=object;save();updateScene();renderInspector();}
  function action(type,args={},after){
    if(!alive)return false;
    try{
      if(type==='start'&&stage!==3)throw Error('请先完成体系配置、实验方案及对应主线任务，再到第4部分启动操作。');
      if(type==='start'&&plan){
        const expected=plannedDevice();
        if(state.settings.temp!==expected.temp||state.settings.duration!==expected.duration)throw Error('设备设置与确认计划不一致，请使用计划值；如需改变，回笔记本填写偏差原因并重新确认。');
        for(const [id,value] of Object.entries(plannedAmounts())){
          if(state.route==='R3'&&!state.grown)continue;
          if(state.added[id]?.amount!==value)throw Error('已加组分与确认计划不同，请回笔记本修订计划并记录偏差后重新配制。');
        }
      }
      E.act(state,type,args);
      if(after)after();
      save();
      update();
      message(state.logs.at(-1)?.action+'。');
      return true;
    }catch(error){
      E.log(state,'操作核对',error.message,'check');
      save();
      updateSummary();
      message(error.message,'error');
      return false;
    }
  }
  function targetName(){if(!state.ready)return '尚未取用';if(state.location==='bench')return state.sampleTaken?'工作位 · 已取样':'中央工作位';return {rack:'容器架',reactor:p().device,termination:'恒温水浴 · 终止加热',cooling:'冷却位',processing:'前处理托盘',dryer:'真空冷冻干燥机',filtration:'针式过滤收集瓶',samples:'样品架 S01',hplc:'分析设备 S01'}[state.location]||'中央工作位';}
  function start(){drawScene();bindScene();update();}
  function update(){renderSteps();updateScene();updateSummary();renderInspector();}

  function renderSteps(){const next=E.current(state);$('#next-number').textContent=typeof next.number==='number'?String(next.number).padStart(2,'0'):next.number;$('#next-title').textContent=next.title;$('#next-copy').textContent=next.copy;}
  function updateSummary(){$('#vessel-status').textContent=targetName();$('#clock-status').textContent=state.clock;$('#sample-status').textContent=state.submitted?'S01 · 已交接，待数据':state.racked?'S01 · 样品架':state.sampleTaken?'S01 · 处理中':'尚未建立';const vessel=$('#vessel-object');if(vessel){const hidden=!state.ready||state.location==='samples';vessel.setAttribute('aria-hidden',String(hidden));vessel.setAttribute('tabindex',hidden?'-1':'0');}}
  function drawScene(){$('#lab-scene').innerHTML=LAB_SCENE.render(state,p());drawVessel();}
  function drawVessel(){
    const isFlask=state.route==='R3',isBig=state.route==='R2';
    $('#vessel-drawing').innerHTML=isFlask?`<ellipse cx="0" cy="91" rx="42" ry="10" fill="#9db99c22"/><path d="M-13-10H13V15L43 73Q47 91 25 94H-25Q-47 91-43 73L-13 15Z" fill="url(#glass)" stroke="#89b3c8" stroke-width="1.8"/><path id="vessel-liquid" class="vessel-liquid" d="M-25 58H25L37 79Q39 87 23 88H-23Q-39 87-37 79Z" fill="#d4b66a" opacity=".75"/><path class="vessel-cap" d="M-17-14H17V-3H-17Z" fill="#429ec6"/><rect x="-25" y="47" width="50" height="24" rx="2" fill="#fbfdf7" stroke="#d7e3cf"/><text text-anchor="middle" x="0" y="62" font-size="10" fill="#366482">${state.route} · E01</text>`:`<ellipse cx="0" cy="94" rx="${isBig?29:24}" ry="8" fill="#9db99c22"/><path d="M-${isBig?23:18}-8H${isBig?23:18}V69Q${isBig?23:18} 94 0 94Q-${isBig?23:18} 94-${isBig?23:18} 69Z" fill="url(#glass)" stroke="#89b3c8" stroke-width="1.8"/><path id="vessel-liquid" class="vessel-liquid" d="M-${isBig?20:15} 65H${isBig?20:15}V70Q${isBig?20:15} 89 0 89Q-${isBig?20:15} 89-${isBig?20:15} 70Z" fill="#d4b66a" opacity=".75"/><rect class="vessel-cap" x="-${isBig?28:22}" y="-17" width="${isBig?56:44}" height="13" rx="3" fill="#2e94bf"/><rect x="-${isBig?31:27}" y="31" width="${isBig?62:54}" height="28" rx="2" fill="#fbfdf7" stroke="#d7e3cf"/><text text-anchor="middle" x="0" y="44" font-size="9" fill="#366482">${isBig?(state.extracted?'前处理瓶 S01':'10 mL容器'):'反应管'}</text><text text-anchor="middle" x="0" y="54" font-size="8" fill="#66846b">${state.route} · E01</text>`;
  }
  function updateScene(){
    drawVessel();const next=E.current(state);
    root.querySelectorAll('#lab-scene [data-object]').forEach(el=>{el.classList.toggle('selected',el.dataset.object===state.selected);el.classList.toggle('target',el.dataset.object===next.object);});
    const pos=LAB_SCENE.positions(state.route)[state.location]||[533,407,.78];
    const vessel=$('#vessel-object');vessel.setAttribute('transform',`translate(${pos[0]} ${pos[1]}) scale(${pos[2]})`);
    vessel.style.opacity=state.ready&&state.location!=='samples'?'1':'0';vessel.style.pointerEvents=state.ready&&state.location!=='samples'?'auto':'none';
    $('#vessel-caption').textContent=state.sampleTaken?'S01 · '+(state.dried&&!state.redissolved?'干燥物示意':'计划样品'):p().vessel;
    $('#rack-sample').setAttribute('visibility',state.racked&&!state.submitted?'visible':'hidden');$('#empty-tubes').style.opacity=state.ready?'.5':'1';
    const req=[...p().base,...p().enzymes],fill=req.filter(id=>state.added[id]).length/req.length,liquid=$('#vessel-liquid');liquid.style.opacity=String(.15+fill*.65);
    liquid.style.fill=state.dried&&!state.redissolved?'#eee5ca':state.dryStage==='prefreeze'?'#c9eaf6':'#d4b66a';
    $('#device-temperature').textContent=state.route==='R2'&&(state.location==='termination'||state.heating||state.terminated)?(state.heating?'100 °C · 30m':state.terminated?'100 °C · 已停':'待设终止条件'):state.settings.configured?`${state.settings.temp} °C`:state.grown?'待设转化条件':'未设参数';
    $('#device-led').style.fill=state.running||state.heating?'#63b57d':state.finished?'#accb98':'#c7d7ba';
    root.querySelector('[data-object=reactor]').classList.toggle('device-running',state.running||state.heating);
    $('#pipette-object').setAttribute('transform',state.pipette?'translate(555 330)':'translate(314 272)');$('#pipette-liquid').setAttribute('opacity',state.pipette?'1':'0');
    $('#single-reagent-label').textContent=E.reagents[state.selectedReagent]?.name||'单项试剂瓶';
    $('#reactor-heat').classList.toggle('active',state.heating||state.running&&state.route!=='R3'&&Number(state.settings.temp)>=30);
    $('#vessel-drawing').classList.toggle('shaking',state.running&&state.route==='R3');
    if($('#dryer-lcd')){$('#dryer-lcd').textContent={idle:'待装样',loaded:'已装样 · 示意',prefreeze:'预冻示意',primary:'一次干燥 · 升华',secondary:'二次干燥 · 解吸',complete:'流程已演练'}[state.dryStage];$('#vacuum-flow').classList.toggle('active',['primary','secondary'].includes(state.dryStage));root.querySelector('[data-object=dryer]').classList.toggle('drying',state.drying);$('#filtered-liquid').setAttribute('opacity',state.filtered?'.8':'0');root.querySelector('[data-object=cooler]').classList.toggle('cooling',state.cooling);}
  }

  function renderInspector(){const selected=state.selected;$('#inspector-content').innerHTML=panels.render(selected);
    $('#transfer-progress').hidden=!['outlet','pipette','tools'].includes(selected)||!$('#transfer-progress').children.length;
    if(lastInspector!==state.selected){$('.bench-inspector-body').scrollTop=0;lastInspector=state.selected;}
    if(state.running||state.finished){for(const id of ['device-temp','device-duration','fill-device-reference'])if($('#'+id))$('#'+id).disabled=true;const saveButton=$('#inspector-content [data-bench-action=configure]');if(saveButton)saveButton.disabled=true;}
    $('#reagent-select')?.addEventListener('change',e=>{state.selectedReagent=e.target.value;save();const mat=E.reagents[state.selectedReagent],input=$('#reagent-amount'),field=input.closest('.field');input.value=mat.ref===null?'':String(plannedAmounts()[state.selectedReagent]??mat.ref);input.placeholder=mat.ref===null?'可留空，标记文献未说明':'输入数值';field.querySelector('span').textContent=['methanol','resolvent'].includes(state.selectedReagent)?'拟加入量':mat.unit.includes('教学素材')?'取用份数':'目标终浓度 / 活力';field.querySelector('.unit-input span').textContent=mat.unit;$('#single-reagent-label').textContent=mat.name;$('#single-quantity').textContent=quantity(state.selectedReagent,mat.ref);$('#inspector-content .single-dose .field-hint').textContent=mat.role+(mat.ref===null?'；缺少复溶体积时不回算浓度。':'');});$('#case-select')?.addEventListener('change',e=>{state.caseIndex=Number(e.target.value);const c=p().cases[state.caseIndex];E.log(state,'查看独立文献案例',c.source,'browse');save();updateSummary();$('#inspector-content .metric').innerHTML=esc(c.value)+'<small>'+esc(c.unit)+'</small>';$('#inspector-content .source-note').innerHTML=esc(c.note)+'<br>来源：'+esc(c.source);});$('#fill-device-reference')?.addEventListener('click',()=>{$('#device-temp').value=String(plannedDevice()?.temp??p().temp);$('#device-duration').value=String(plannedDevice()?.duration??(state.route==='R3'&&!state.grown?12:p().duration));E.log(state,'加载设备参考',p().paper,'browse');save();updateSummary();});$('#reagent-amount')?.addEventListener('input',()=>{$('#single-quantity').textContent=quantity(state.selectedReagent,$('#reagent-amount').value);});$('#device-temp')?.addEventListener('input',()=>{$('#device-temperature').textContent=($('#device-temp').value||'—')+' °C（拟设）';});$('#heat-temp')?.addEventListener('input',()=>{$('#device-temperature').textContent=($('#heat-temp').value||'—')+' °C';});
  }
  function doseArgs(){return {id:state.selectedReagent,amount:$('#reagent-amount')?.value??E.reagents[state.selectedReagent].ref};}
  function sourceArgs(source){return source==='single'?{kind:'dose',...doseArgs()}:{kind:'batch',id:source,amounts:plannedAmounts()};}
  function transferItems(type,args){
    const a=type==='dispense-loaded'?state.pipette:args;
    const batch=type==='batch'||(type==='aspirate'||type==='dispense-loaded')&&a?.kind==='batch';
    return batch?(E.batches(state).find(b=>b.id===a.id)?.remaining||[]).map(id=>({id,amount:a.amounts?.[id]??E.reagents[id].ref})):[{id:a?.id,amount:a?.amount??E.reagents[a?.id]?.ref}];
  }
  function confirmQuantity(items){return new Promise(resolve=>{
    const dialog=document.createElement('dialog');dialog.className='dose-dialog';
    const known=items.length===1&&(items[0].id==='methanol'||items[0].id==='rham'&&Number(items[0].amount)===1.2);
    const target=items[0].id==='methanol'?400:200;
    dialog.innerHTML=`<h2>核对本次加样</h2><p>${esc(p().volume)} · 先核对用量，再开始取用。</p><ul>${items.map(x=>`<li><b>${esc(E.reagents[x.id].name)}</b><br>${esc(quantity(x.id,x.amount))}</li>`).join('')}</ul>${known?`<label class="field">设置移取体积（μL）<input id="transfer-volume" type="number" min="0" step="any" placeholder="输入本次移取量"></label><p role="alert" class="dose-error"></p>`:'<p>此清单列出各组分用量；一个动作合并表示逐项加入，不表示将所有试剂同时吸入一个吸头。</p>'}<div class="inline-pair"><button class="button full-btn secondary" data-dose-cancel>返回</button><button class="button full-btn primary" data-dose-confirm>确认用量，开始取用</button></div>`;
    const close=value=>{dialog.close();dialog.remove();resolve(value);};events.signal.addEventListener('abort',()=>close(false),{once:true});
    dialog.addEventListener('cancel',e=>{e.preventDefault();close(false);});
    dialog.querySelector('[data-dose-cancel]').onclick=()=>close(false);
    dialog.querySelector('[data-dose-confirm]').onclick=()=>{if(known&&Number(dialog.querySelector('input').value)!==target){dialog.querySelector('.dose-error').textContent=`请核对文献用量：本次应移取 ${target} μL。`;return;}close(true);};
    if(known){
      const input=dialog.querySelector('#transfer-volume'),field=input.closest('.field');
      field.insertAdjacentHTML('beforebegin',`<div class="dose-meter"><div><span>文献用量</span><strong>${target} μL</strong></div><label for="volume-slider">拖动调节移取体积</label><input id="volume-slider" type="range" min="0" max="${target*1.5}" step="${target/40}" value="0" aria-label="调节移取体积"><progress id="volume-meter" max="${target*1.5}" value="0"></progress><div class="meter-scale"><span>0 μL</span><output id="volume-readout">已设置 0 μL</output><span>${target*1.5} μL</span></div></div>`);
      const slider=dialog.querySelector('#volume-slider'),meter=dialog.querySelector('#volume-meter'),out=dialog.querySelector('#volume-readout');
      const sync=x=>{meter.value=Number(x)||0;out.textContent='已设置 '+(Number(x)||0)+' μL';};
      slider.oninput=()=>{input.value=slider.value;sync(slider.value);dialog.querySelector('.dose-error').textContent='';};
      input.addEventListener('input',()=>{slider.value=input.value;sync(input.value);});
      field.classList.add('exact-volume');
    }
    shell.append(dialog);dialog.showModal();
    dialog.querySelector('input')?.addEventListener('input',()=>dialog.querySelector('.dose-error').textContent='');
  });}
  function startTransferProgress(items){
    const box=$('#transfer-progress');box.hidden=false;box.innerHTML=`<div class="transfer-heading"><h3>本次加样</h3><span id="transfer-phase">准备取用</span></div>${items.map((x,i)=>{const m=LAB_TEACHING.measure(state.route,x.id,x.amount);return `<div class="transfer-item"><div class="transfer-item-head"><b>${esc(E.reagents[x.id].name)}</b><output data-transfer-value="${i}">${m?'0 / '+m.value+' '+m.unit:'操作进度 0%'}</output></div><progress data-transfer-bar="${i}" max="100" value="0" aria-label="${esc(E.reagents[x.id].name)}操作进度"></progress><small>${esc(m?.label||'文献未说明体积，本次学习操作顺序')}</small></div>`;}).join('')}<p class="progress-note">进度条表示虚拟操作进度，用量按本次加样清单展示。</p>`;
  }
  function updateTransferProgress(items,phase,fraction){
    const value=Math.max(0,Math.min(1,fraction));$('#transfer-phase').textContent=phase==='aspirate'?(value===1?'已取用，等待加入':'正在取用'):value===1?'加入完成':'正在加入';
    items.forEach((x,i)=>{const m=LAB_TEACHING.measure(state.route,x.id,x.amount),bar=$(`[data-transfer-bar="${i}"]`),out=$(`[data-transfer-value="${i}"]`);if(!bar)return;bar.value=value*100;out.textContent=m?`${Number((m.value*value).toPrecision(4))} / ${m.value} ${m.unit}`:`操作进度 ${Math.round(value*100)}%`;});
  }
  async function animatedAction(type,args={},after,mode){
    if(busy){message('当前器具动作尚未完成，请稍候。','warn');return;}
    try{E.act(JSON.parse(JSON.stringify(state)),type,args);}catch{action(type,args);return;}
    busy=true;const items=mode==='filter'?[]:transferItems(type,args);if(items.length&&type!=='dispense-loaded'&&!await confirmQuantity(items)){busy=false;return;}if(!alive)return;if(items.length){startTransferProgress(items);$('#transfer-progress').scrollIntoView({block:'start',behavior:'smooth'});}shell.classList.add('is-animating');$('#lab-scene').setAttribute('aria-busy','true');
    const loaded=state.pipette,src=type==='batch'?args.id:type==='aspirate'?(args.kind==='batch'?args.id:'single'):type==='dispense-loaded'?(loaded.kind==='batch'?loaded.id:'single'):'single';
    try{
      if(mode==='filter')await LAB_MOTION.filter($('#lab-scene'),text=>message(text));
      else await LAB_MOTION.transfer($('#lab-scene'),{
        sourceId:['base','catalyst'].includes(src)?src:'single',
        source:({base:[137,377],catalyst:[366,310],single:[211,367]})[src]||[211,367],
        dest:state.location==='processing'?[800,407]:[533,401],
        mode:type==='aspirate'?'aspirate':type==='dispense-loaded'?'dispense':'both',
        solid:args.id==='feed'||args.id==='qfeed'||(loaded?.id==='feed'),
        title:args.id==='feed'||args.id==='qfeed'?'外加槲皮素 · 按投料浓度加入':type==='aspirate'?'取液示意 · 尚未加入反应容器':'取液 / 排液 · 瓶组操作合并示意',
        onStage:text=>message(text),
        reducedMotion,
        onProgress:(phase,value)=>{if(alive)updateTransferProgress(items,phase,value);}
      });
      if(!alive)return;
      if(action(type,args,()=>{if(items.length)state.logs.at(-1).detail+='；用量核对：'+items.map(x=>E.reagents[x.id].name+' '+quantity(x.id,x.amount)).join('；');if(after)after();})&&(type==='batch'||type==='dispense-loaded'&&loaded?.kind==='batch'))message('本次共加入'+state.lastBatch.items.length+'项：'+state.lastBatch.items.map(x=>E.reagents[x.id].name+'：'+quantity(x.id,x.amount)).join('；')+'。完整清单已保存。');
    }finally{busy=false;shell.classList.remove('is-animating');$('#lab-scene').removeAttribute('aria-busy');}
  }
  function dropAction(kind,source,target){
    const dest=target?.dataset.source?'source':target?.dataset.drop||target?.dataset.object;
    if(kind==='source'&&(dest==='vessel'||dest==='bench')){const a=sourceArgs(source.dataset.source);animatedAction(a.kind,a,()=>state.selected='outlet');return;}
    if(kind==='pipette'){
      if(dest==='source'){animatedAction('aspirate',sourceArgs(target.dataset.source),()=>state.selected='pipette');return;}
      if(dest==='vessel'||dest==='bench'){animatedAction('dispense-loaded',{},()=>state.selected='pipette');return;}
      if(dest==='waste'){action('pipette-clear',{},()=>state.selected='pipette');return;}
    }
    if(kind==='container'&&dest==='bench'&&!state.ready){action('take',{},()=>state.selected='outlet');return;}
    if(kind==='sample'&&dest==='hplc'){action('send',{},()=>state.selected='hplc');return;}
    if(kind==='vessel'){
      if(dest==='reactor'){action(state.route==='R2'&&state.finished?'processing-place':'move',{},()=>state.selected='reactor');return;}
      if(dest==='bench'){action('return-bench',{},()=>{state.selected=state.finished&&state.route==='R1'?'outlet':'vessel';if(state.finished&&state.route==='R1')state.selectedReagent='methanol';if(state.route==='R3'&&state.grown&&!state.finished)state.selectedReagent='qfeed';});return;}
      if(dest==='processing'){action('prep-place',{},()=>state.selected='processing');return;}
      if(dest==='cooler'){action('cool-start',{},()=>state.selected='cooler');return;}
      if(dest==='dryer'){action('dry-load',{},()=>state.selected='dryer');return;}
      if(dest==='filtration'){animatedAction('filter',{},()=>state.selected='filtration','filter');return;}
      if(dest==='rack'){action('rack',{},()=>state.selected='rack');return;}
    }
    message('此处不适合当前操作。试剂瓶与移液器放到反应容器；样品按路线移到水浴、冷却位、前处理托盘、真空冷冻干燥机或过滤组件。','warn');
  }
  function hitTarget(x,y){const target=document.elementFromPoint(x,y)?.closest('[data-source],[data-object],[data-drop]');return target&&root.contains(target)?target:null;}
  function bindScene(){const svg=$('#lab-scene');
    const pick=e=>{if((ignoreClick&&e.type==='click')||busy)return;const source=e.target.closest('[data-source]');if(source){state.sourceFocus=source.dataset.source;select('outlet');return;}const item=e.target.closest('[data-object]');if(item)select(item.dataset.object);};
    svg.addEventListener('click',pick);svg.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(e);}});
    svg.addEventListener('dragstart',event=>event.preventDefault());
    svg.addEventListener('pointerdown',e=>{if(busy||e.button!==0)return;const source=e.target.closest('[data-drag]');if(!source)return;if(source.dataset.drag==='vessel'&&!state.ready)return;e.preventDefault();source.focus({preventScroll:true});drag={x:e.clientX,y:e.clientY,moved:false,source,kind:source.dataset.drag,clone:null};});
    function cleanup(){if(!drag)return;drag.source.style.opacity='';drag.source.style.pointerEvents='';drag.clone?.remove();root.querySelectorAll('.drop-hover').forEach(x=>x.classList.remove('drop-hover'));$('#drag-ghost').hidden=true;}
    window.addEventListener('pointermove',e=>{if(!drag)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>7)drag.moved=true;if(!drag.moved)return;e.preventDefault();
      if(!drag.clone){
        const clone=drag.source.cloneNode(true);
        clone.removeAttribute('transform');
        clone.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
        clone.removeAttribute('id');
        clone.querySelectorAll('[data-object],[data-source],[data-drag]').forEach(el=>{el.removeAttribute('data-object');el.removeAttribute('data-source');el.removeAttribute('data-drag');});
        clone.removeAttribute('data-object');
        clone.removeAttribute('data-source');
        clone.removeAttribute('data-drag');
        clone.setAttribute('aria-hidden','true');
        clone.classList.add('drag-copy');
        clone.style.pointerEvents='none';
        drag.box=drag.source.getBBox();
        svg.append(clone);
        drag.clone=clone;
        drag.source.style.opacity='.25';
        drag.source.style.pointerEvents='none';
      }
      const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse()),box=drag.box;drag.clone.setAttribute('transform',`translate(${point.x-box.x-box.width/2} ${point.y-box.y-box.height/2})`);
      root.querySelectorAll('.drop-hover').forEach(x=>x.classList.remove('drop-hover'));const target=hitTarget(e.clientX,e.clientY);if(target)target.classList.add('drop-hover');
    },{passive:false,signal:events.signal});
    window.addEventListener('pointerup',e=>{if(!drag)return;const done=drag,target=hitTarget(e.clientX,e.clientY);cleanup();drag=null;if(done.moved){ignoreClick=true;setTimeout(()=>ignoreClick=false,300);dropAction(done.kind,done.source,target);}},{signal:events.signal});window.addEventListener('pointercancel',()=>{cleanup();drag=null;},{signal:events.signal});
  }
  function perform(command){
    if(busy){message('请等待当前操作动画完成。','warn');return;}
    if(command.startsWith('batch-')){animatedAction('batch',{id:command.slice(6),amounts:plannedAmounts()},()=>state.selected='outlet');return;}
    if(command==='dose'){animatedAction('dose',doseArgs());return;}
    if(command==='aspirate'){const source=$('#pipette-source')?.value||E.batches(state).find(b=>b.remaining.length)?.id||'single';animatedAction('aspirate',sourceArgs(source),()=>state.selected='pipette');return;}
    if(command==='dispense-loaded'){animatedAction(command,{},()=>state.selected='pipette');return;}
    if(command==='filter'){animatedAction('filter',{},()=>state.selected='filtration','filter');return;}
    if(command==='configure'){const ok=action('configure',{temp:$('#device-temp').value,duration:$('#device-duration').value});if(ok){const ref=state.route==='R3'&&!state.grown?12:p().duration;if(state.settings.temp!==p().temp||state.settings.duration!==ref)message('已保存不同于文献的计划条件；其影响需另有证据验证。','warn');}return;}
    if(command==='heat-start'){action(command,{temp:$('#heat-temp').value,duration:$('#heat-duration').value});return;}
    if(command==='select-methanol'){state.selectedReagent='methanol';select('outlet');return;}
    if(['select-processing','select-reactor','select-cooler','select-dryer','select-filtration'].includes(command)){select(command.slice(7));return;}
    if(command==='tlc-info'){showTlc();return;}
    if(command==='select-outlet'){select('outlet');return;}
    if(command==='select-resolvent'){state.selectedReagent='resolvent';select('outlet');return;}
    const after={
      'processing-place':()=>state.selected='reactor',
      'cool-start':()=>state.selected='cooler',
      'cool-finish':()=>state.selected='cooler',
      'prep-place':()=>state.selected='processing',
      'dry-load':()=>state.selected='dryer',
      'dry-next':()=>state.selected='dryer',
      take:()=>{
        state.selected=state.finished?'processing':'outlet';
        if(state.route==='R1'&&state.finished){state.selected='outlet';state.selectedReagent='methanol';}
        if(state.route==='R3'&&state.grown&&!state.finished)state.selectedReagent='qfeed';
      },
      move:()=>state.selected='reactor',
      finish:()=>state.selected='vessel',
      rack:()=>state.selected='rack',
      send:()=>state.selected='hplc'
    }[command];
    action(command,{},after);
  }
  function showPanel(name){
    for(const button of root.querySelectorAll('[data-panel]'))button.setAttribute('aria-pressed',String(button.dataset.panel===name));
    root.querySelectorAll('[data-bench-panel]').forEach(el=>el.hidden=el.dataset.benchPanel!==name);
    $('.bench-inspector-body').scrollTop=0;
  }
  function drawer(title,body){$('#bench-drawer-title').textContent=title;$('#bench-drawer-body').innerHTML=body;if(!$('#bench-drawer').open)$('#bench-drawer').showModal();}
  function showTlc(){drawer('薄层色谱（TLC） · R2分析步骤',`<svg viewBox="0 0 600 160" role="img" aria-label="TLC点样、展开、显色步骤示意，未显示测得斑点"><g fill="#edf6fa" stroke="#9cb8c9"><rect x="20" y="20" width="100" height="120"/><rect x="217" y="10" width="145" height="135"/><rect x="242" y="30" width="95" height="95"/><path d="M217 119h145"/><rect x="455" y="20" width="110" height="120"/></g><g fill="#295369" font-size="14"><text x="32" y="77">样品与标准品</text><text x="38" y="104">分别点样</text><text x="249" y="73">展开缸</text><text x="247" y="100">移动相上行</text><text x="468" y="77">喷雾显色</text><text x="469" y="104">加热观察</text><text x="151" y="85">→</text><text x="393" y="85">→</text></g></svg><ol><li>硅胶G板上分别点标准品和样品。</li><li>乙酸乙酯/甲醇/水 = 30:5:4展开。</li><li>10%硫酸乙醇液显色后，110°C加热5 min。</li><li>比对有来源的斑点；当前图仅解释设备和顺序，没有生成实测斑点。</li></ol><p>来源：Zhang 2015，期刊页1259。TLC显色加热与反应终止的100°C、30 min是两种不同操作。</p>`);}
  root.addEventListener('click',event=>{
    if(event.target.closest('.bench-lesson,.bench-plan'))return;
    const tab=event.target.closest('[data-panel]');
    if(tab){
      if(tab.dataset.panel==='learning'&&onLearning)onLearning();
      else showPanel(tab.dataset.panel);
      return;
    }
    const control=event.target.closest('[data-command]');
    if(control){
      if(control.dataset.command==='close-drawer')$('#bench-drawer').close();
      return;
    }
    const operation=event.target.closest('[data-bench-action]');
    if(operation){perform(operation.dataset.benchAction);return;}
    const object=event.target.closest('[data-locate]');
    if(object)select(object.dataset.locate);
  },{signal:events.signal});
  $('#locate-next').onclick=()=>select(E.current(state).object);
  start();showPanel(panel);
  return {select,showPanel,destroy(){alive=false;events.abort();clearTimeout(noticeTimer);root.querySelectorAll('*').forEach(el=>el.getAnimations?.().forEach(a=>a.cancel()));root.querySelectorAll('dialog[open]').forEach(el=>el.close());}};
}
