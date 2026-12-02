import {readInquiry,attachInquiry,renderInquiry} from './inquiry.js'
const root=document.querySelector('#course')
const params=new URLSearchParams(location.search)
const catalog=await fetch('./course-catalog.json').then(response=>{
  if(!response.ok)throw Error('实验目录未载入')
  return response.json()
}).catch(()=>null)
if(!catalog){
  root.innerHTML='<header><h1>实验目录加载失败</h1></header><p><button type="button">重新加载</button></p>'
  root.querySelector('button').onclick=()=>location.reload()
  throw Error('实验目录未载入')
}
const {catalogVersion,routes}=catalog
const archiveTasks=catalog.tasks
const tasks=archiveTasks.filter(task=>Object.hasOwn(catalog.studentInvestigations,task.id)).map(task=>({...task,optional:false,groups:task.groups.filter(g=>!catalog.studentInvestigations[task.id]||catalog.studentInvestigations[task.id].includes(g.id))}))
const lookup=id=>tasks.find(task=>task.id===id)||archiveTasks.find(task=>task.id===id)
const key=id=>'flavoglycolab.course.host.v1.'+id
const selectedRoute=params.get('route')||lookup(params.get('task'))?.route||'r1-a'
const queryRun=params.get('run')
const modules=[{id:'chemical',title:'R1 化学糖基化',routes:['r1-a']},{id:'acid',title:'R2 化学水解',routes:['r1-b']},{id:'enzymes',title:'R3 双酶糖基化',routes:['r2','r2-extension']},{id:'hydrolysis',title:'R4 单酶水解',routes:['r3']}]
const moduleFor=route=>modules.find(module=>module.routes.includes(route))
const comparisonFor=route=>route==='r1-b'||route==='r3'?'hydrolysis':route==='r2-extension'?'biocatalysis':'glycosylation'
const comparisonRoutes={glycosylation:['r1-a','r2'],hydrolysis:['r1-b','r3'],biocatalysis:['r2','r2-extension']}
const operationStart={'r1-a-compare':'从不同保护反应开始。点击按钮领取各组槲皮素后，各组分别制备、分离和鉴定中间体。','r1-b-acids':'从配入各组酸液开始，共同水浴后处理全部所选样品。','r2-dose':'先点击共同配液，查看各管已加入的试剂与体积。随后手动加入本组 GmSUS，其余组按各自用量批量加入。','r2-donor':'从加入糖供体开始，各组采用供体比较系列的完整配方。','r2-extension-feed':'点击按钮展示共同培养与转化前准备，再手动加入本组槲皮素，其余组按标签批量投料。','r2-extension-strains':'共同培养基已准备，从接种所选菌株开始。','r2-extension-strain-pair':'共同培养基已准备，从分别接种两株种子液开始。'}
function records(){
 const list=[]
 try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith('flavoglycolab.course.host.v1.')){try{const x=JSON.parse(localStorage.getItem(k));if(x?.plan)list.push(x)}catch{/* preserve valid records when one old entry is damaged */}}}}catch{}
 return list.sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))
}
const standardRecord=route=>records().find(record=>record.result&&record.plan.routeId===route&&record.plan.mode==='standard'&&record.plan.catalogVersion===catalogVersion)

const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char])
const option=(value,label,selected)=>'<option value="'+escape(value)+'"'+(value===selected?' selected':'')+'>'+escape(label)+'</option>'
const runLink=(page,id)=>'./'+page+'.html?run='+encodeURIComponent(id)
const moleculeName={rutin:'芦丁',quercetin:'槲皮素',hesperidin:'橙皮苷',naringin:'柚皮苷',pnprha:'对硝基苯基 α-L-鼠李糖苷','protected-ketal':'3′、4′ 位缩酮保护的槲皮素','protected-benzyl':'3、7、3′、4′ 位苄基保护的槲皮素','protected-ketal-benzyl':'3′、4′ 位缩酮保护且 3 位苄基保护的槲皮素'}
function comparisonNote(task,groups){
 if(groups.length<2)return ''
 if(task.id==='r1-b-acids'){
  const acids=new Set(groups.map(group=>group.label.replace(/^[\d.]+%\s*/,'')))
  const concentrations=new Set(groups.map(group=>parseFloat(group.label)))
  return acids.size>1&&concentrations.size>1?'所选组同时改变了酸种与浓度。本轮可以比较整套酸条件；单独判断酸种作用时，应另看标称浓度相同的组。':
   acids.size>1?'所选组标称浓度相同，可以在本轮条件下比较酸种。':'所选组使用同一种酸，可以比较酸浓度对两种产物的影响。'
 }
 if(task.id==='r2-buffer'){
  const buffers=new Set(groups.map(group=>group.label.split(' pH ')[0])),ph=new Set(groups.map(group=>group.label.split(' pH ')[1]))
  return buffers.size>1&&ph.size>1?'所选组同时改变缓冲液种类和 pH。优先找相同 pH 或相同缓冲液的成对样品，再解释各因素。':buffers.size>1?'所选组 pH 相同，可比较缓冲液种类。':'所选组缓冲液相同，可比较 pH。'
 }
 return ''
}
function read(id){try{return JSON.parse(localStorage.getItem(key(id))||'null')}catch{return null}}
function write(record){
  localStorage.setItem(key(record.plan.runId),JSON.stringify({...record,updatedAt:new Date().toISOString()}))
  attachInquiry(record.plan)
  try{localStorage.setItem('flavoglycolab.course.host.latest',record.plan.runId)}catch{}
}
function draft(task,ids,representative,goal){
  const groups=ids.map((conditionId,index)=>({conditionId,sampleId:'B'+String(index+1).padStart(2,'0')}))
  return {runId:crypto.randomUUID?.()??('run-'+Date.now()+'-'+Math.random().toString(36).slice(2)),routeId:task.route,taskId:task.id,mode:task.mode,catalogVersion,
    context:{comparisonId:params.get('comparison')||comparisonFor(task.route),parentRunId:params.get('from')||undefined,inquiryId:readInquiry(params.get('inquiry')||read(queryRun)?.plan.context?.inquiryId)?.id},goal,groups,representativeSampleId:groups.find(group=>group.conditionId===representative).sampleId,methodId:task.methodId,samplingPlanId:task.samplingPlanId}
}
function setError(message){const status=root.querySelector('[role=status]');status.textContent=message;status.classList.add('error')}
function design(){
  let lastRun
  try{lastRun=localStorage.getItem('flavoglycolab.course.host.latest')}catch{}
  const prior=queryRun?read(queryRun):(!params.has('task')&&!params.has('route')?read(lastRun):null)
  let task=lookup(params.get('task'))||lookup(prior?.plan.taskId)||lookup('r1-a-standard')
  if(!tasks.some(t=>t.id===task.id)&&!prior)task=tasks.find(t=>t.route===task.route&&t.mode==='standard')
  if(task.route!==selectedRoute&&!prior)task=tasks.find(t=>t.route===selectedRoute&&!t.optional&&t.mode==='standard')||task
  let checked=new Set(prior?.plan.groups.map(g=>g.conditionId)??(task.mode==='standard'||task.id==='r3-time'?[task.groups[0].id]:[]))
  let representative=prior?.plan.groups.find(g=>g.sampleId===prior?.plan.representativeSampleId)?.conditionId
  let metric=prior?.plan.goal?.metric||''
  let minimum=prior?.plan.goal?.minimum??''
  function render(){
    const metrics=Array.from(new Map(task.groups.flatMap(g=>g.readings).map(r=>[r.metric,r])).values())
      .filter(r=>!task.route.startsWith('r1-a')||r.metric==='yield-0')
    const standard=task.mode==='standard'
    const structureTask=task.route==='r1-a'
    const teaching=task.teaching
    const explanation=teaching?.purpose??task.common
    if(!metrics.some(r=>r.metric===metric))metric=metrics[0]?.metric||''
    const goalMarkup=standard?'':task.id==='r3-time'?'<fieldset><legend>本轮要判断什么</legend><p>'+escape(teaching.result)+'</p><p>比较 60 min 和 240 min 的异槲皮苷浓度与等待时间。</p><details><summary>有浓度要求时填写（选填）</summary><label>所需异槲皮苷浓度（mM）<input name="minimum" type="number" step="any" value="'+escape(minimum)+'"></label></details></fieldset>':structureTask?'<fieldset><legend>本轮要判断什么</legend><p>先分离并查看保护产物的鉴定记录，再判断哪些羟基仍可反应，预测并检验糖基连接位置。</p></fieldset>':
      '<fieldset><legend>本轮要判断什么</legend><p>'+escape(teaching?.result||task.title)+'</p>'+
      (metrics.length===1?'<p>本轮比较 '+escape(metrics[0].label)+'（'+escape(metrics[0].unit)+'）。各组按同一取样安排测定。</p>':'<p>'+escape(task.route==='r1-b'?'同时观察异槲皮苷得率与槲皮素得率，判断目标糖苷的保留及进一步水解。':task.route==='r2-extension'?'同时观察异槲皮苷浓度和剩余槲皮素；摩尔占比用于辅助解释产物分布。':'按本任务规定的检测指标比较各组。')+'</p>')+
      '<details><summary>按达标要求作选择</summary><label>需要达到的值'+(metrics[0]?'（'+escape(metrics.find(r=>r.metric===metric)?.unit)+'）':'')+
      '<input name="minimum" type="number" step="any" value="'+escape(minimum)+'"></label></details></fieldset>'
    if(!metrics.some(r=>r.metric===metric))metric=metrics[0]?.metric||''
    const available=task.groups.filter(g=>checked.has(g.id))
    const module=moduleFor(task.route),sameRoute=tasks.filter(t=>t.route===task.route)
    const reusable=task.id==='r3-time'?standardRecord('r3'):null
    if(!available.some(g=>g.id===representative))representative=available[0]?.id
    root.innerHTML='<header><p>异槲皮苷智造实验室 · 三维实验</p><h1>实验准备</h1><p>四条主路线与工程菌拓展。先完成所需标准实验，再从改变条件的操作开展探究。</p></header><p><a href="./design.html">选择跨路线比较任务</a>'+(params.get('inquiry')?' · <a href="./design.html?inquiry='+escape(params.get('inquiry'))+'">返回本次比较进度</a>':'')+'</p>'+ 
      (prior&&(prior.result||prior.plan.catalogVersion===catalogVersion)?'<p><a href="'+(prior.result?runLink('results',prior.plan.runId):runLink('design',prior.plan.runId)+'&bench=1')+'">'+(prior.result?'查看上次结果':'继续上次实验')+'</a></p>':'')+
      '<form><nav class="module-picker" aria-label="实验分类">'+modules.map(item=>'<button type="button" data-module-pick="'+item.id+'" aria-pressed="'+(item.id===module.id)+'">'+escape(item.title)+'<small>'+item.routes.map(id=>escape(routes.find(route=>route.id===id)?.label.replace(/^R[1-4](?:-[AB])?\s*/,''))).join(' / ')+'</small></button>').join('')+'</nav><div class="grid"><label>实验分支<select name="route">'+routes.filter(route=>module.routes.includes(route.id)).map(route=>option(route.id,route.label,task.route)).join('')+'</select></label>'+
      '<label>本次任务<select name="task">'+sameRoute.filter(t=>!t.optional).map(t=>option(t.id,(t.mode==='standard'?'标准实验 · ':'探究 · ')+t.title,task.id)).join('')+(sameRoute.some(t=>t.optional)?'<optgroup label="更多条件实验与选修">'+sameRoute.filter(t=>t.optional).map(t=>option(t.id,t.title,task.id)).join('')+'</optgroup>':'')+'</select></label></div>'+
      '<section class="card"><h2>'+(standard?'本次实验':'为什么做这轮实验')+'</h2><p>'+escape(standard?task.common:explanation)+'</p><details><summary>查看底物结构</summary>'+
      (teaching?.structures??[task.route==='r1-b'||task.route==='r3'?'rutin':'quercetin']).map(id=>'<figure class="substrate-structure"><img class="figure" src="./molecules/'+escape(id)+'.svg" alt="'+escape(moleculeName[id]||id)+'"><figcaption>'+escape(moleculeName[id]||id)+'</figcaption></figure>').join('')+'</details></section>'+goalMarkup+
      (standard?'':'<section class="card"><h2>从哪里开始</h2><p>'+escape(operationStart[task.id]||teaching?.operation)+'</p><h2>各组相同</h2><p>'+escape(teaching?.same||task.common)+'</p><p>仅手动操作你指定的一组。其他选中样品也在实验台上，批量完成同类操作后一起继续。</p></section>')+
      (reusable?'<section class="card reuse-record"><h2>已有这两个时点的检测结果</h2><p>标准实验已取得 60 min 与 240 min 的结果，可直接比较产物增量和等待时间，无需重新配液。</p><a class="action-link" href="'+runLink('results',reusable.plan.runId)+'&analysis=time">使用已有结果选择反应终点</a></section>':'')+
      (task.id==='r3-time'?'<section class="card"><h2>本轮取样安排</h2><p>'+escape(teaching.operation)+'</p><p>起始样品已准备好。保留主反应，分别收集 60 min 和 240 min 样品。</p></section>':standard?'<section class="card"><h2>实验内容</h2><p>'+escape(task.groups[0].label)+'</p><p>按提示完成制备、反应、样品处理和检测，保存本次实验结果。</p></section>':'<fieldset><legend>选择本轮实验组</legend>'+(teaching?'<p>本轮改变：'+escape(teaching.change)+'</p>':'')+task.groups.map(g=>'<label class="option"><input name="group" type="checkbox" '+(g.id==='dmso-3'?'disabled ':'')+'value="'+escape(g.id)+'"'+(checked.has(g.id)?' checked':'')+'> '+escape(g.label)+(g.id==='dmso-3'?'（读图参考，不用于新配样）':'')+'</label>').join('')+'</fieldset>'+
      '<section class="card"><h2>开做前看一眼</h2><p>已选 '+available.length+' 组。'+(available.length===1?'这组可以说明该配方的结果。':'')+'</p>'+
      (comparisonNote(task,available)?'<p class="comparison-note">'+escape(comparisonNote(task,available))+'</p>':'')+
      (available.length>1?'<label>手动操作哪一组 <select name="representative">'+available.map(g=>option(g.id,g.label,representative)).join('')+'</select></label>':available.length?'<p>按提示操作本组样品。</p>':'<p>先选至少一组。</p>')+'</section>')+
      '<p role="status" class="status"></p><div class="actions"><button class="primary" type="submit"'+(!available.length?' disabled':'')+'>开始实验</button></div></form>'
  }
  root.addEventListener('click',event=>{
    const picked=event.target.closest('[data-module-pick]')?.dataset.modulePick
    if(!picked)return
    const module=modules.find(item=>item.id===picked)
    task=tasks.find(item=>item.route===module.routes[0]&&item.mode==='standard')
    checked=new Set([task.groups[0].id]);representative=undefined;metric='';minimum='';render()
  })
  root.addEventListener('change',event=>{
    const {name,value}=event.target
    if(name==='minimum'){minimum=value;return}
    if(name==='metric'){metric=value;minimum=''}
    if(name==='representative'){representative=value;return}
    if(name==='group'){event.target.checked?checked.add(value):checked.delete(value)}
    if(name==='route'||name==='task'){
      task=name==='task'?lookup(value):tasks.find(t=>t.route===value&&t.mode==='standard'&&!t.optional)
      checked=new Set(task.mode==='standard'||task.id==='r3-time'?[task.groups[0].id]:[]);representative=undefined;metric='';minimum=''
    }
    render()
  })
  root.addEventListener('submit',event=>{
    event.preventDefault()
    if(task.mode==='standard'){checked=new Set([task.groups[0].id]);representative=task.groups[0].id}
    if(task.id==='r3-time'){const saved=standardRecord('r3');if(saved){location.href=runLink('results',saved.plan.runId)+'&analysis=time';return}setError('请先完成 R3 标准实验，取得两个取样时点的结果。');return}
    if(task.mode==='explore'&&!standardRecord(task.route)){setError('请先完成本路线标准实验，熟悉制备与检测后再探究。');return}
    if(task.mode==='explore'&&task.id!=='r3-time'&&checked.size<2){setError('请选择至少两组，形成可以解释的比较。');return}
    if(!checked.size||!representative)return
    const ids=task.groups.filter(g=>checked.has(g.id)).map(g=>g.id)
    const plan=draft(task,ids,representative,{metric,minimum:minimum===''?undefined:Number(minimum)})
    try{write({plan});location.href=runLink('design',plan.runId)+'&bench=1'}catch{setError('草稿保存失败。请检查浏览器存储后重试。')}
  })
  render()
}
function bench(){
  const record=read(queryRun)
  if(!record){design();return}
  if(record.result){location.replace(runLink('results',record.plan.runId));return}
  root.className='bench-page'
  root.innerHTML='<div class="bench-top"><a href="'+runLink('design',record.plan.runId)+'">保存并返回实验准备</a><p role="status">正在载入实验台…</p><button type="button" data-save hidden>重试保存</button><button type="button" data-reload hidden>重新载入实验台</button></div>'
  const frame=document.createElement('iframe')
  frame.title='全屏 3D 实验台'
  frame.src='./index.html?embed=1&protocol=3&session='+encodeURIComponent(record.plan.runId)
  let pending=null
  const post=message=>frame.contentWindow?.postMessage({source:'fgl-host',version:3,runId:record.plan.runId,...message},location.origin)
  const retry=root.querySelector('[data-save]')
  const reload=root.querySelector('[data-reload]')
  const loadingTimeout=setTimeout(()=>{
    setError('实验台加载时间较长。草稿已保存，可以重新载入。')
    reload.hidden=false
  },15000)
  reload.onclick=()=>location.reload()
  function accept(){
    if(!pending)return
    const expected=new Map(record.plan.groups.map(g=>[g.sampleId,g.conditionId]))
    const samples=pending.samples
    if(pending.catalogVersion!==record.plan.catalogVersion||pending.routeId!==record.plan.routeId||pending.taskId!==record.plan.taskId||
       !Array.isArray(samples)||samples.length!==expected.size||new Set(samples.map(s=>s.sampleId)).size!==expected.size||
       samples.some(s=>expected.get(s.sampleId)!==s.conditionId)){
      setError('结果与本轮样品不一致。请保留页面并返回实验设计。');return
    }
    try{write({...record,result:pending})}catch{setError('结果尚未保存。请检查浏览器存储后重试。');retry.hidden=false;return}
    post({type:'fgl:saved',completionId:pending.completionId})
    location.replace(runLink('results',record.plan.runId))
  }
  retry.onclick=accept
  window.addEventListener('message',event=>{
    const data=event.data
    if(event.origin!==location.origin||event.source!==frame.contentWindow||data?.source!=='fgl-lab3d'||data.version!==3||data.runId!==record.plan.runId)return
    if(data.type==='fgl:ready'){
      clearTimeout(loadingTimeout)
      if(data.catalogVersion!==record.plan.catalogVersion){
        setError('实验台与本轮方案版本不一致。请返回实验设计。')
        return
      }
      reload.hidden=true
      post({...record.plan,type:'fgl:load-run'})
    }
    if(data.type==='fgl:progress'){
      const status=root.querySelector('[role=status]')
      status.classList.toggle('error',!data.saved)
      status.textContent=data.saved?'本轮操作已保存':'本轮操作尚未保存'
    }
    if(data.type==='fgl:error')setError(data.message)
    if(data.type==='fgl:exit')location.href=runLink('design',record.plan.runId)
    if(data.type==='fgl:complete'){pending=data;accept()}
  })
  root.append(frame)
}
function results(){
  const record=read(queryRun)
  if(!record?.result){
    root.innerHTML='<header><h1>实验结果</h1></header><p>完成检测后，本轮读数会显示在这里。</p><p><a href="'+(record?runLink('design',record.plan.runId)+'&bench=1':'./design.html')+'">'+(record?'继续实验':'开始实验')+'</a></p>'
    return
  }
  const {plan,result}=record
  const analysisTime=params.get('analysis')==='time'&&plan.routeId==='r3'
  const task=lookup(analysisTime?'r3-time':plan.taskId),standard=plan.mode==='standard'&&!analysisTime
  const conclusion=analysisTime?record.analyses?.time:record.conclusion
  const metrics=Array.from(new Map(result.samples.flatMap(s=>s.readings).map(r=>[r.metric+':'+(r.time??''),r])).entries())
  const standardReferences=[]
  try{
    for(let i=0;i<localStorage.length;i++){
      const storedKey=localStorage.key(i)
      if(!storedKey?.startsWith('flavoglycolab.course.host.v1.'))continue
      const saved=JSON.parse(localStorage.getItem(storedKey))
      if(!saved?.result||saved.plan.mode!=='standard'||saved.plan.runId===plan.runId||
         saved.plan.routeId!==plan.routeId||saved.plan.methodId!==plan.methodId||saved.plan.samplingPlanId!==plan.samplingPlanId)continue
      for(const sample of saved.result.samples){
        if(task?.groups.some(group=>group.id===sample.conditionId))
          standardReferences.push({...sample,sourceRun:saved.plan.runId})
      }
    }
  }catch{}
  const analysisHint=task?.teaching?.result??'记录本次反应和检测结果。'
  const hasIdentity=result.samples.some(sample=>sample.identity)
  const initial=conclusion??{evidence:[]}
  const evidence=new Set(initial.evidence)
  const expectedReading=task?.groups.flatMap(g=>g.readings).find(r=>r.metric===plan.goal?.metric)
  const goalText=expectedReading?'本轮比较'+expectedReading.label+(plan.goal.minimum===undefined?'':'，最低要求 '+plan.goal.minimum+' '+expectedReading.unit)+'。':''
  const cell=(sample,id)=>{
    const r=sample.readings.find(r=>r.metric+':'+(r.time??'')===id)
    if(!r)return '未提供'
    const identifier=sample.sampleId+':'+id
    return '<button type="button" data-evidence="'+escape(identifier)+'" aria-pressed="'+evidence.has(identifier)+'">'+
      (r.precision==='read-from-figure'?'约 ':'')+escape(r.value)+'</button>'
  }
  const timeLabel=time=>!time?'':time>=720&&time%60===0?(time/60)+' h · ':time+' min · '
  const chart=metrics.filter(([,r])=>r.metric===plan.goal?.metric)
  const chartRows=result.samples.flatMap(sample=>chart.flatMap(([id])=>{
    const reading=sample.readings.find(r=>r.metric+':'+(r.time??'')===id)
    return reading?[{label:sample.label+(chart.length>1?' · '+timeLabel(reading.time).replace(/ · $/,''):''),...reading}]:[]
  }))
  const selectedNote=comparisonNote(task,result.samples)
  const maximum=Math.max(0,...chartRows.map(r=>r.value))
  const chartMarkup=chartRows.length>1&&maximum>0?'<figure class="comparison"><figcaption>'+escape(expectedReading.label)+'对比</figcaption><ol>'+
    chartRows.map(r=>'<li><span>'+escape(r.label)+'</span><meter min="0" max="'+maximum+'" value="'+r.value+'"></meter><span>'+
      (r.precision==='read-from-figure'?'约 ':'')+escape(r.value+' '+r.unit)+'</span></li>').join('')+'</ol></figure>':''
  const doseComparison=task?.id==='r2-dose'?(()=>{
    const base=result.samples.find(sample=>sample.conditionId==='dose-120')??standardReferences.find(sample=>sample.conditionId==='dose-120')
    const top=result.samples.find(sample=>sample.conditionId==='dose-240')
    if(!base||!top)return ''
    const b=base.readings.find(r=>r.metric==='product'),t=top.readings.find(r=>r.metric==='product')
    if(!b||!t)return ''
    const gain=Number((t.value-b.value).toFixed(3)),increase=Number((100*gain/b.value).toFixed(1))
    return '<section class="card"><h2>怎样理解增加再生酶用量</h2><p>同一系列中，GmSUS 从 120 增至 240 mU/mL，用量增加 100%；30 min 异槲皮苷由 '+escape(b.value)+' 增至 '+escape(t.value)+' mM，增加 '+gain+' mM（约 '+increase+'%）。</p><p>先判断你更看重较高的产物浓度，还是较少的酶活投入，再引用读数推荐条件。标准实验采用的配方可以作为参照；本轮不要求得到相同选择。</p><p>仅凭这组终点读数，不能判断差异是否显著，也不能直接计算生产成本。</p></section>'
  })():''
  const comparisonId=plan.context?.comparisonId||comparisonFor(plan.routeId)
  const related=(comparisonRoutes[comparisonId]||[]).filter(id=>id!==plan.routeId)
  const inquiry=readInquiry(plan.context?.inquiryId)
  const continuation=(inquiry?'<section class="card"><h2>继续本次跨路线比较</h2><p>本轮条件、检测结果与路线内探究记录均保留在本次任务中。</p><a class="action-link" href="./design.html?inquiry='+escape(inquiry.id)+'">查看待完成的实验</a><a class="action-link" href="./results.html?inquiry='+escape(inquiry.id)+'">比较制备方案</a><a class="action-link" href="./design.html?route='+plan.routeId+'&inquiry='+escape(inquiry.id)+'&from='+plan.runId+'">继续本路线探究</a></section>':'')+'<section class="card"><h2>下一步</h2><div class="actions">'+(inquiry?[]:related).map(id=>{
    const other=standardRecord(id),label=routes.find(route=>route.id===id)?.label||id
    return '<a class="action-link" href="'+(other?runLink('results',other.plan.runId):'./design.html?route='+encodeURIComponent(id)+'&comparison='+encodeURIComponent(comparisonId))+'">'+(other?'查看':'继续 ')+escape(label)+(other?'的标准实验结果':'')+'</a>'
  }).join('')+'<a class="action-link" href="./design.html?route='+encodeURIComponent(plan.routeId)+'&from='+encodeURIComponent(plan.runId)+'">返回本路线选择探究</a><a href="./design.html">返回实验准备</a></div><p>跨路线比较时，先确认目标产物，再分别解释分离收率、反应液浓度和反应时间。不同口径的数值不直接排名。</p></section>'
  const preparation=result.samplePreparation?.length?'<details class="card"><summary>查看制备与分离记录</summary>'+result.samplePreparation.map(batch=>'<h3>'+escape(batch.batchId)+'</h3><ol>'+batch.entries.map(entry=>'<li>'+entry.materials.map(escape).join(' · ')+'</li>').join('')+'</ol>').join('')+'</details>':''
  const timeComparison=task?.id==='r3-time'?(()=>{
    const values=result.samples[0]?.readings.filter(reading=>reading.metric==='product')??[]
    const early=values.find(reading=>reading.time===60),late=values.find(reading=>reading.time===240)
    if(!early||!late)return ''
    const gain=Number((late.value-early.value).toFixed(3)),increase=Number((gain/early.value*100).toFixed(1))
    return '<section class="card"><h2>延长反应带来了多少变化</h2><p>反应由 60 min 延长至 240 min，增加等待 180 min。异槲皮苷由 '+early.value+' 增至 '+late.value+' mM，增加 '+gain+' mM（约 '+increase+'%）。</p><p>结合所需浓度、产物增量和等待时间选择终点，并说明适用目标。</p></section>'
  })():''
  root.innerHTML='<header><p><a href="./design.html?route='+encodeURIComponent(plan.routeId)+'">返回实验设计</a></p><h1>'+escape(task?.mode==='explore'?task.title+' · 结果':'标准实验结果')+'</h1><p>'+escape(task?.title||'实验记录')+' · '+result.samples.length+' 组</p>'+(analysisTime?'<p>沿用已完成标准实验的检测记录，本次进行终点选择分析，没有新增反应样品。</p>':'')+'</header>'+ 
    '<section class="card"><h2>条件和读数</h2><p>'+escape(goalText)+'点击读数，把它加入你的证据。</p>'+(selectedNote?'<p class="comparison-note">'+escape(selectedNote)+'</p>':'')+'<div class="table-wrap"><table><thead><tr><th scope="col">样品</th>'+(hasIdentity?'<th scope="col">鉴定结果</th>':'')+metrics.map(([,r])=>'<th scope="col">'+escape(timeLabel(r.time)+r.label+'（'+r.unit+'）')+'</th>').join('')+
    '</tr></thead><tbody>'+result.samples.map(sample=>'<tr><th scope="row">'+escape(sample.sampleId+' · '+sample.label)+'</th>'+(hasIdentity?'<td>'+escape(sample.identity)+(sample.operation==='manual'&&sample.prediction?'<br><small>实验前预测 '+escape(sample.prediction)+'</small>':'')+'</td>':'')+metrics.map(([id])=>'<td>'+cell(sample,id)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+chartMarkup+'</section>'+doseComparison+timeComparison+preparation+
    (standardReferences.length?'<details class="card"><summary>查看本人可比的标准实验记录</summary>'+standardReferences.map(sample=>
      '<p>'+escape(sample.label)+' · 原轮次 '+escape(sample.sourceRun)+'</p><ul>'+sample.readings.map(reading=>
      '<li>'+escape(reading.label+' '+reading.value+' '+reading.unit)+'</li>').join('')+'</ul>').join('')+'</details>':'')+
    '<form><fieldset><legend>'+(standard?'记录本次实验':'根据读数作出判断')+'</legend><p>'+escape(standard?'本次操作和检测读数已保存。可以补充观察，随后保存实验报告。':task?.teaching?.prompt??(result.samples.length===1?'这套配方得到了什么结果？':'哪一组符合你设定的目标？'))+'</p>'+
    (standard||task?.id==='r3-time'?'<input type="hidden" name="choice" value="'+escape(result.samples[0].conditionId)+'">':'<label>我推荐 <select name="choice"><option value="">请选择</option>'+result.samples.map(g=>option(g.conditionId,g.label,initial.choice)).join('')+option('none','本轮没有达到目标的组',initial.choice)+'</select></label>')+
    (task?.id==='r3-time'?'<p><label>选择反应终点 <select name="endpoint">'+option('','请选择',String(initial.endpoint??''))+option('60','60 min',String(initial.endpoint??''))+option('240','240 min',String(initial.endpoint??''))+option('neither','两个时点都未达到目标',String(initial.endpoint??''))+'</select></label></p>':'')+
    (standard?'':'<p>'+escape(analysisHint)+'</p>')+'<p><label>'+(standard?'观察与备注（选填）':'我的判断及适用条件')+' <textarea name="conclusion" '+(standard?'':'required')+' placeholder="'+(standard?'可记录反应现象或操作中需要注意的地方。':'我推荐……；与……相比，读数由……变为……；这一选择适用于……。')+'">'+escape(initial.text)+'</textarea></label></p></fieldset>'+
    '<p role="status" class="status"></p><div class="actions"><button class="primary">'+(standard?'保存实验报告':'提交结论')+'</button><button type="button" id="export-report"'+(conclusion?'':' hidden')+'>导出实验报告</button><span id="next-task"></span></div></form>'+
    continuation+(result.figures?.length?'<section class="card"><h2>补充图谱与结构参照</h2><p>以下保留原研究的样品与时点；本轮实际选择的条件和读数见上表。</p>'+result.figures.map(figure=>'<details><summary>'+escape(figure.title)+'</summary><a href="'+escape(figure.asset)+'" target="_blank" rel="noopener"><img class="figure" src="'+escape(figure.asset)+'" alt="'+escape(figure.title)+'"></a></details>').join('')+'</section>':'')
  root.addEventListener('click',event=>{
    const button=event.target.closest('[data-evidence]')
    if(!button)return
    const id=button.dataset.evidence
    evidence.has(id)?evidence.delete(id):evidence.add(id)
    button.setAttribute('aria-pressed',String(evidence.has(id)))
  })
  function afterSave(choice){
    const next=lookup(task?.groups.find(group=>group.id===choice)?.nextTask)
    root.querySelector('#next-task').innerHTML=next?'<a href="./design.html?task='+encodeURIComponent(next.id)+'">'+escape(next.title)+'</a>':''
  }
  const supplementary=document.createElement('details');supplementary.className='card';supplementary.innerHTML='<summary>原研究中的其他条件与数据（补充阅读）</summary><p>保留各独立系列的条件、检测方法和数值口径；不把不同系列拼成一套配方，也不要求逐项重复操作。</p><div data-supplement>展开后加载…</div>';root.append(supplementary)
  supplementary.addEventListener('toggle',async()=>{if(!supplementary.open||supplementary.dataset.loaded)return;const box=supplementary.querySelector('[data-supplement]');try{const data=await fetch('./course-supplement.json').then(r=>{if(!r.ok)throw Error();return r.json()});box.innerHTML=data.filter(item=>item.route===plan.routeId).map(item=>'<details><summary>'+escape(item.title)+'</summary><p>'+escape(item.common)+'</p>'+item.groups.map(group=>'<h3>'+escape(group.label)+'</h3><ul>'+group.readings.map(reading=>'<li>'+escape(reading.label+'：'+(reading.precision==='read-from-figure'?'约 ':'')+reading.value+' '+reading.unit+(reading.time?'；'+reading.time+' min':'')+'。来源：'+reading.source)+'</li>').join('')+'</ul>').join('')+'</details>').join('');supplementary.dataset.loaded='true'}catch{box.textContent='补充数据加载失败，收起后可重试。'}})
  const exportButton=root.querySelector('#export-report')
  exportButton.onclick=()=>{
    const saved=read(plan.runId)
    if(!saved?.conclusion&&!saved?.analyses?.time)return
    const url=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)],{type:'application/json;charset=utf-8'}))
    const link=document.createElement('a');link.href=url;link.download=plan.runId+'.json';link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  if(conclusion)afterSave(conclusion.choice)
  root.querySelector('form').addEventListener('submit',event=>{
    event.preventDefault()
    const data=new FormData(event.target),choice=data.get('choice'),text=String(data.get('conclusion')||'').trim()
    const endpoint=data.get('endpoint')||undefined
    if(!standard&&(!choice||!text||!evidence.size||task?.id==='r3-time'&&!endpoint)){
      setError(task?.id==='r3-time'?'请选择方案和反应终点，点击至少一项读数，再写明理由。':'请选择条件，点击至少一项读数，再写明理由。');return
    }
    try{const next={choice,endpoint,text,evidence:[...evidence]};write(analysisTime?{...record,analyses:{...record.analyses,time:next}}:{...record,conclusion:next})}catch{setError('结论保存失败，请重试。');return}
    const status=root.querySelector('[role=status]');status.classList.remove('error');status.textContent='本轮结论已保存。'
    exportButton.hidden=false
    afterSave(choice)
  })
}
if(!queryRun&&((params.has('inquiry')&&!params.has('route')&&!params.has('task'))||root.dataset.page!=='results'&&!params.has('route')&&!params.has('task')&&!params.has('bench')))renderInquiry({root,params,routes,read,escape,report:root.dataset.page==='results'})
else if(root.dataset.page==='results')results()
else if(params.get('bench')==='1')bench()
else design()
