import {chemicalAnalysisAvailable} from './chemicalAnalysisPreparation.ts'
import {currentField} from './direct.ts'
import {currentRoute} from './session.ts'
import { chemicalOperation } from './chemicalOperations.ts'
import { protectionEvidence } from './chemicalEvidence.ts'
import { acidCases, defaultAcidIds, selectedAcidCases, synthesisPlan, synthesisPlans, synthesisResults, isChemistry } from './chemistry.ts'
import { peiChoice, peiChoices, peiFamilies, niuStrains, zhangChoice, zhangFamilies, zhangStudyOptions } from './exploration.ts'
import { advanceProcedure, buildInspectionSnapshot, prepareInspectionAnswers } from './inspect.ts'
import { teachingFor } from './courseTeaching.ts'
import { explorationEntry, detectionEntry, readyForDetection, batchAdvance, followPreparation } from './courseWorkflow.ts'
import { migrateWorkflow, restoreCourseSession } from './workflowMigration.ts'
import { renderTlcPanel } from './tlcPanel.ts'
import type { CourseBatchAction } from './immersiveScene.ts'
import { createImmersiveScene } from './immersiveScene.ts'
import { currentStep, createRouteSession } from './session.ts'
import { instruction, physical, dispatchPhysical, tickPhysical, fieldValue, canBatch, canRepeatProcedure, skipRepeatedProcedure, acidSecondVialIds } from './direct.ts'
import { purpose } from './guide.ts'
import { checkpoint, recover } from './recovery.ts'
import { benchRoutes, enzymeOptions, feedCases, routeById } from './routes.ts'
import { renderEvidence, stageProgress } from './evidence.ts'
import { analysisSource, chemistryIdentityChart, escapeHtml as esc, renderEnzymeBatch, renderExplorationComparison, renderResults, resultBars, resultTable, simulatedReport } from './charts.ts'
import { catalogVersion, conditionFor, courseRoutes, routeIds, validatePlan } from './courseCatalog.ts'
import type { Plan, Task } from './courseCatalog.ts'
import { createCourseBridge } from './courseBridge.ts'
import { setOverlayInsets } from './hudLayout.ts'
import { showReactionPrinciple } from './principle.ts'
import { createEmbedBridge, parseEmbedConfig } from './embed.ts'
import type { LegacyRouteId, RouteId, RouteSession } from './types.ts'

type ExperimentBatch = {mode:string;active:string;groups:Record<string,RouteSession>}
type BatchRoute='R1'|'R2'|'R3'
const isBatchRoute=(id:RouteId):id is BatchRoute=>id==='R1'||id==='R2'||id==='R3'
const enzymeLabel=(id:string)=>peiChoice(id)?.name??id
const explorationOptions=(route:RouteId)=>route==='R3'?
  [...feedCases.map(item=>({id:item.id,name:item.dose+' g/L'})),...niuStrains,{id:'niu-peaks',name:'标准品与 BSCG 样品'}]:
  route==='R2'?zhangStudyOptions:route==='chem-synthesis'?synthesisPlans.map(item=>({id:item.id,name:item.start})):[]

export function mountStudentLab(): {dispose():void} {
  const inspectMode=new URLSearchParams(window.location.search).get('inspect')==='1'
  const embedConfig=parseEmbedConfig(inspectMode?'':window.location.search)
  // 嵌入模式下按宿主次会话隔离存储键，避免与本机直接访问的进度互相覆盖。
  const courseQuery=new URLSearchParams(location.search)
  const courseMode=embedConfig.enabled&&courseQuery.get('protocol')==='3'
  const hostNavigation=courseMode&&parent!==window&&courseQuery.get('shell')==='portal'
  const courseFinishLabel=hostNavigation&&courseQuery.get('completion')==='score'?'完成实验并查看评分':'查看本轮结果'
  const overlayLayout=hostNavigation&&new URLSearchParams(location.search).get('layout')==='overlay'
  document.body.classList.toggle('portal-bench-overlay',overlayLayout)
  const storageKey=(courseMode?'flavoglycolab.course.v1':location.pathname.startsWith('/course-preview/')?'flavoglycolab.course.preview.standalone':'flavoglycolab.immersive.v4')+(embedConfig.enabled&&embedConfig.sessionId?'.'+embedConfig.sessionId:'')
  const sessions=Object.fromEntries(benchRoutes.map(r=>[r.id,createRouteSession(r.id)])) as Record<RouteId,RouteSession>
  let active:RouteId='chem-synthesis'
  const batches:Partial<Record<BatchRoute,ExperimentBatch>>={}
  let enzymeMode='dose',enzymeDoses=['dose-120'],detailedPractice=false
  let extraCases:string[]=[]
  type CourseGroup={key:string;conditionIds:string[];session:RouteSession;automatic?:boolean}
  type CourseRun={plan:Plan;groups:CourseGroup[];active:string;revision:number;acknowledged?:boolean;peersReady?:boolean;analysisStarted?:boolean;analysisFinished?:boolean;commonPreparationPending?:boolean}
  let course:CourseRun|undefined
  let courseTask:Task|undefined
  try {
    const saved=inspectMode?null:JSON.parse(localStorage.getItem(storageKey)??'null')
    for(const r of benchRoutes) {
      const s=saved?.sessions?.[r.id]
      if(s&&s.routeId===r.id&&Number.isInteger(s.stepIndex)&&s.stepIndex>=0&&s.stepIndex<routeById(r.id,s.planId).steps.length&&Array.isArray(s.log)) {
        sessions[r.id]=Object.assign(createRouteSession(r.id),migrateWorkflow(s))
        physical(sessions[r.id])
      }
    }
    for(const id of ['R1','R2','R3'] as const){
      const batch=(saved?.batches?.[id]??(id==='R1'?saved?.enzymeBatch:undefined)) as ExperimentBatch|undefined
      const plans=id==='R1'?enzymeOptions:explorationOptions(id)
      if(batch?.groups?.[batch.active]&&Object.entries(batch.groups).every(([key,entry])=>entry?.routeId===id&&entry.planId===key&&plans.some(option=>option.id===key)&&Array.isArray(entry.log))){
        for(const entry of Object.values(batch.groups)){migrateWorkflow(entry);physical(entry)}
        batches[id]=batch
      }
    }
    if(batches.R1&&Object.hasOwn(peiFamilies,batches.R1.mode)){enzymeMode=batches.R1.mode;enzymeDoses=Object.keys(batches.R1.groups)}
    if(benchRoutes.some(r=>r.id===saved?.active))active=saved.active
    detailedPractice=saved?.detailedPractice===true
    if(courseMode&&saved?.course?.groups?.length){
      const {plan,task}=validatePlan(saved.course.plan,embedConfig.sessionId)
      course={...saved.course,plan};courseTask=task
      for(const group of course!.groups)restoreCourseSession(group.session)
      active=routeIds[plan.routeId]
    }
  }catch{}
  if(!inspectMode&&!embedConfig.enabled&&!sessions['chem-acid'].caseIds){
    try{
      const previous=JSON.parse(localStorage.getItem('flavoglycolab.task-hub.v1')??'null')
      const old=previous?.states?.['chem-acid']??(previous?.task==='chem-acid'?previous:null)
      if(Array.isArray(old?.selected)){
        const matching=acidCases.filter(item=>old.selected.includes(item.id)).map(item=>item.id)
        if(matching.length)sessions['chem-acid'].caseIds=matching
      }
    }catch{}
  }
  if(embedConfig.route)active=embedConfig.route
  document.body.innerHTML='<main id="immersive-shell">'+
    '<canvas id="lab-canvas" aria-label="可直接操作的三维实验室"></canvas>'+
    '<aside id="lab-rail"><button type="button" data-nav-toggle aria-expanded="true" aria-controls="lab-panels">实验导航</button><nav id="lab-panels" aria-label="实验路线与区域"></nav></aside>'+
    '<aside id="guide" aria-label="实验操作面板">'+
    '<div id="route-label"></div><nav id="work-tabs" aria-label="实验面板"></nav>'+
    '<section id="work-guide"><div id="instruction-content" aria-live="polite"></div><div id="operation-panel" hidden></div></section>'+
    '<article id="record-book" hidden></article></aside>'+
    '<div id="object-hint" aria-live="polite"></div>'+
    '<footer id="navigation">拖动器材到高亮位置 · 右键环顾 · 滚轮靠近 · F 当前操作 · 0 全景 · N 操作记录</footer>'+
    '<div id="graphics-error" hidden>三维场景未能启动，请使用支持 WebGL 2 的浏览器。</div>'+
    '</main>'
  const canvas=document.querySelector<HTMLCanvasElement>('#lab-canvas')!,guide=document.querySelector<HTMLElement>('#guide')!,book=document.querySelector<HTMLElement>('#record-book')!,operationPanel=document.querySelector<HTMLElement>('#operation-panel')!,panels=document.querySelector<HTMLElement>('#lab-panels')!
  const workGuide=document.querySelector<HTMLElement>('#work-guide')!,instructionContent=document.querySelector<HTMLElement>('#instruction-content')!,workTabs=document.querySelector<HTMLElement>('#work-tabs')!
  const rail=document.querySelector<HTMLElement>('#lab-rail')!,navToggle=rail.querySelector<HTMLButtonElement>('[data-nav-toggle]')!
  rail.hidden=hostNavigation
  const modules:Array<{id:string;title:string;routes:Array<{id:RouteId;label:string}>}>=[
    {id:'chemical',title:'R1 化学糖基化',routes:[{id:'chem-synthesis',label:'化学糖基化'}]},
    {id:'acid',title:'R2 化学水解',routes:[{id:'chem-acid',label:'芦丁酸水解'}]},
    {id:'enzymes',title:'R3 双酶糖基化',routes:[{id:'R1',label:'双酶实验'},{id:'R3',label:'拓展 · 工程菌'}]},
    {id:'hydrolysis',title:'R4 单酶水解',routes:[{id:'R2',label:'芦丁酶水解'}]},
  ]
  const lastRoute:Record<string,RouteId>={}
  let tab='operate'
  const activeBatch=()=>isBatchRoute(active)&&!inspectMode&&!embedConfig.enabled?batches[active]:undefined
  const courseGroup=()=>course?.groups.find(group=>group.key===course?.active)
  const s=()=>{const running=courseGroup();if(running)return running.session;const batch=activeBatch();return batch?.groups[batch.active]??sessions[active]}
  const r=()=>currentRoute(s())
  const groupRead=()=>Object.entries(activeBatch()?.groups??{})
  const caseLabel=(id:string)=>active==='R1'?enzymeLabel(id):explorationOptions(active).find(item=>item.id===id)?.name??id
  const groupButtons=()=>groupRead().map(([id,group])=>'<button type="button" data-enz-group="'+id+'" aria-pressed="'+(id===activeBatch()?.active)+'">'+esc(caseLabel(id))+(group.complete?' ✓':'')+'</button>').join('')
  function selectGroup(id:string){
    const batch=activeBatch()
    if(!batch?.groups[id]||batch.active===id)return
    scene?.resetPresentation()
    batch.active=id;tab='operate';guideExpanded=false
    save();render();scene?.skipAnimation()
  }
  let scene:ReturnType<typeof createImmersiveScene>|null=null,saveOK=true,hover='',batchRunning=false,taskVersion=0
  function renderNavigation(){
    panels.innerHTML=(courseMode?'':modules.filter(module=>!embedConfig.route||module.routes.some(entry=>entry.id===embedConfig.route)).map(module=>{
      const selected=module.routes.some(entry=>entry.id===active)
      const children=!courseMode&&selected&&module.routes.length>1&&!embedConfig.route?'<div class="branch-nav">'+module.routes.map(entry=>'<button type="button" data-route="'+entry.id+'" aria-current="'+(active===entry.id?'step':'false')+'">'+entry.label+'</button>').join('')+'</div>':''
      return '<div class="module-nav"><button type="button" data-module="'+module.id+'" data-route="'+(lastRoute[module.id]??module.routes[0].id)+'" aria-current="'+(selected?'true':'false')+'">'+module.title+'</button>'+children+'</div>'
    }).join(''))+'<div id="zones" aria-label="实验地图"><strong>实验地图</strong><button data-zone="prep">配液区</button><button data-zone="reaction">反应区</button><button data-zone="analysis">分析区</button></div>'+(courseMode?'':'<button type="button" data-restart>重新开始本分支</button>')+(embedConfig.enabled?'<button type="button" class="exit-tab" data-exit-host>'+esc(embedConfig.returnLabel)+'</button>':'')
  }
  function selectRoute(id:RouteId){
    if(!sessions[id]||id===active)return
    taskVersion++;batchRunning=false;scene?.resetPresentation()
    active=id;tab='operate';guideExpanded=false;extraCases=[]
    const module=modules.find(item=>item.routes.some(entry=>entry.id===id))
    if(module)lastRoute[module.id]=id
    save();render();renderNavigation()
  }
  // 桥接在 save/render 定义前创建：宿主消息在挂载完成后才到达，闭包引用不存在时序问题。
  const bridge=createEmbedBridge({...embedConfig,enabled:embedConfig.enabled&&!courseMode},{
    getActive:()=>active,
    getSession:()=>sessions[active],
    setRoute:selectRoute,
    resetRoute(id){restartRoute(id)},
    start(){const session=sessions[active];if(!session.started){dispatchPhysical(session,{kind:'tap',source:'notebook'});save();render()}},
  })
  let guideExpanded=false,hudKey=''
  let audio:AudioContext|null=null
  function sound(kind:string){
    try{
      audio??=new AudioContext()
      if(audio.state==='suspended')void audio.resume()
      const osc=audio.createOscillator(),gain=audio.createGain()
      osc.connect(gain)
      gain.connect(audio.destination)
      osc.type='sine'
      osc.frequency.value=kind==='adjust'?740:kind==='drop'?280:540
      gain.gain.setValueAtTime(0.025,audio.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001,audio.currentTime+0.07)
      osc.start()
      osc.stop(audio.currentTime+0.08)
    }catch{}
  }
  const save=()=>{
    if(inspectMode)return
    if(course)course.revision++
    try{localStorage.setItem(storageKey,JSON.stringify(course?{course,detailedPractice}:{active,sessions,batches,detailedPractice}));saveOK=true}
    catch{saveOK=false}
  }
  const courseBridge=courseMode?createCourseBridge(embedConfig.sessionId,{
    load(data){
      const {plan,task}=validatePlan(data,embedConfig.sessionId)
      if(course){
        if(JSON.stringify(course.plan)!==JSON.stringify(plan))throw Error('本轮已开始。请返回实验设计另开一轮。')
        return
      }
      const ordered=[plan.groups.find(g=>g.sampleId===plan.representativeSampleId)!,...plan.groups.filter(g=>g.sampleId!==plan.representativeSampleId)]
      active=routeIds[plan.routeId]
      const grouped=active==='chem-acid'?[ordered]:ordered.map(g=>[g])
      const groups=grouped.map((g,i)=>{
        const session=createRouteSession(active),conditionIds=g.map(item=>item.conditionId)
        if(active==='chem-acid')session.caseIds=conditionIds
        else session.planId=conditionFor(task,conditionIds[0])?.plan
        return {key:'batch-'+(i+1),conditionIds,session}
      })
      course={plan,groups,active:groups[0].key,revision:0,commonPreparationPending:plan.mode==='explore'&&!!explorationEntry(task)}
      courseTask=task
      scene?.resetPresentation()
      scene?.rebuildOnNextSync()
      if(!s().started)dispatchPhysical(s(),{kind:'tap',source:'notebook'})
      tab='operate'
      save();renderNavigation();render()
    },
    state(){
      if(!course)return null
      return {revision:course.revision,stage:currentStep(s()).title,currentBatch:course.active,
        finishedGroups:course.groups.filter(g=>g.session.complete).length,totalGroups:course.groups.length,saved:saveOK}
    },
    complete(){
      if(!course||!courseTask||!saveOK||course.groups.some(g=>!g.session.complete))return null
      const {plan,groups}=course,task=courseTask
      return {completionId:plan.runId+'-complete',routeId:plan.routeId,taskId:plan.taskId,catalogVersion:plan.catalogVersion,...(plan.operationRevision?{operationRevision:plan.operationRevision}:{}),methodId:plan.methodId,samplingPlanId:plan.samplingPlanId,
        samples:plan.groups.map(item=>{
          const g=groups.find(group=>group.conditionIds.includes(item.conditionId))!
          const condition=conditionFor(task,item.conditionId)!
          return {...item,label:condition.label,batchId:g.key,operation:item.sampleId===plan.representativeSampleId?'manual':'batch',
            readings:condition.readings,...(active==='chem-synthesis'?{identity:synthesisPlan(g.session.planId).product,prediction:physical(g.session).processed['chem:a:prediction']?.[0]}:{})}
        }),
        batches:groups.map(g=>({id:g.key,automatic:!!g.automatic,events:physical(g.session).events,log:g.session.log})),figures:courseFigures(plan.routeId),
        observations:groups.flatMap(g=>g.session.log.filter(entry=>entry.kind==='result').map(entry=>({batchId:g.key,text:entry.text}))),
        samplePreparation:groups.map(g=>({batchId:g.key,entries:Object.entries(physical(g.session).processed).filter(([key])=>/^(chem:a:|feed:|deac:|h2:|pd:|column:|nmr:)/.test(key)||key==='sep:retained').map(([operation,materials])=>({operation,materials}))}))}
    },
    acknowledge(id){if(course&&id===course.plan.runId+'-complete'&&!course.acknowledged){course.acknowledged=true;save()}},
    acknowledged:()=>!!course?.acknowledged,
    catalogVersion,routes:courseRoutes.map(route=>route.id),
    navigation:hostNavigation?{zone:openZone,exit:saveAndExit}:undefined,
    layout:overlayLayout?insets=>{if(setOverlayInsets(insets))refocusAfterResize()}:undefined,
  }):null
  function courseFigures(id:string){
    if(id==='r1-a'&&course?.groups.some(group=>group.session.planId==='scheme-2002'))return []
    if(id==='r1-a')return (course?.groups??[]).map(group=>{
      const plan=synthesisPlan(group.session.planId)
      return {asset:'reference-figures/R1-A-'+plan.position[0]+'位.png',title:plan.product+'的合成与中间体结构',role:'reference'}
    })
    if(id==='r1-b')return [
      {asset:'reference-figures/R1-B-水解.png',title:'芦丁与两种水解产物的分子结构',role:'reference'},
      {asset:'reference-figures/R1-B-酸试剂.png',title:'三种酸的结构',role:'reference'},
    ]
    return id==='r3'&&courseTask?.methodId==='zhang-hplc'?[{asset:'reference-figures/r2-zhang-fig4-hplc.png',title:'标准品和 0、30、90 min 色谱',role:'reference'}]:
      id==='r2-extension'&&courseTask?.methodId==='niu-hplc'?[
        {asset:'reference-figures/r3-niu-fig2-lcms.png',title:'标准品与 BSCG 样品的色谱和质谱',role:'reference'},
        ...(courseTask.samplingPlanId==='niu-48h'?[{asset:'reference-figures/r3-niu-fig5-feed.png',title:'BS400G 五档投料对比',role:'reference'}]:[]),
      ]:[]
  }
  function commonPreparationText(){
    const id=course?.plan.taskId
    if(id==='r2-dose')return '每管加入：500 mM 磷酸盐缓冲液 10 μL、12.5 mM 槲皮素/DMSO 母液 10 μL、1 M 蔗糖 20 μL、5 mM UDP 5 μL、1400 mU/mL AtUGT78D2 5 μL。共 50 μL。GmSUS 尚未加入；加入后分别补水至 100 μL。'
    if(id==='r1-b-acids')return '各管加入同批 1 mg/mL 芦丁甲醇储液 1 mL；原母液由 100 mg 芦丁溶于甲醇并定容至 100 mL。酸液尚未加入；下一步按组别加入预稀释酸液，最后补水至 5 mL。'
    if(id==='r1-a-compare')return '各组从槲皮素开始，分别领取本组投料。这里仅准备原料与反应器皿，尚未发生保护反应。请在下一步按各组方案加入保护试剂。'
    if(id==='r2-extension-feed')return '用本系列培养基、BS400G 种子液完成培养与转化前准备。各摇瓶保留独立编号；槲皮素尚未加入，下一步按组别称量投料。'
    return '按本系列配方完成改变条件之前的共同操作。具体试剂与用量记入操作记录；改变的试剂仍需按各组标签加入。'
  }
  async function prepareCommon(){
    if(!course||!courseTask||!course.commonPreparationPending||batchRunning)return
    const prepared=course.groups.map(group=>({group,next:batchAdvance(group.session,draft=>currentStep(draft).id===explorationEntry(courseTask!,draft.planId))}))
    // 酸水解各组共用同一实体流程，但每支管必须装入本组自己的分装液。
    if(active==='chem-acid')for(const {group,next} of prepared){
      const pp=physical(next)
      for(const id of group.conditionIds.slice(1)){
        const own={...createRouteSession('chem-acid'),caseIds:[id]}
        const aliquot=batchAdvance(own,draft=>currentStep(draft).id==='chem-b-prime')
        const ap=physical(aliquot),tube='chem:tube:'+id
        pp.volumes[tube]=ap.volumes[tube]??0
        pp.caps[tube]=ap.caps[tube]??true
        pp.transfers??=[]
        pp.transfers.push(...(ap.transfers??[]))
        pp.events.push(...ap.events)
      }
    }
    const actions=prepared.flatMap<CourseBatchAction>(({group,next})=>{
      const pp=physical(group.session),np=physical(next)
      return course!.plan.groups.filter(item=>group.conditionIds.includes(item.conditionId)).flatMap(item=>{
        const vessel=active==='chem-acid'?'chem:tube:'+item.conditionId:'reaction'
        const transfers=(np.transfers??[]).slice((pp.transfers??[]).length).filter(transfer=>transfer.target===vessel)
        let volume=pp.volumes[vessel]??0
        if(!transfers.length)return [{id:item.sampleId+':reaction',label:item.sampleId+' · 准备本组原料',kind:'move',from:volume,to:np.volumes[vessel]??0}]
        return transfers.map(transfer=>{
          const amount=transfer.volume,from=volume;volume+=amount
          return {id:item.sampleId+':reaction',label:item.sampleId+' · '+(routeById(active,group.session.planId).steps.find(step=>step.id===transfer.step)?.title??'加入试剂')+' '+amount+' μL',kind:'transfer',source:transfer.source,tool:active==='chem-acid'?'P5':'P20',from,to:volume}
        })
      })
    })
    batchRunning=true;operationPanel.querySelectorAll('button').forEach(button=>button.disabled=true)
    try{
      await scene?.playCourseBatch(actions,'准备本轮共同组分')
      for(const {group,next} of prepared){group.session=next;next.log.push({kind:'action',text:commonPreparationText()})}
      course.commonPreparationPending=false
    }finally{batchRunning=false;save();render()}
  }
  function coursePreparationTarget(){
    if(!course||course.commonPreparationPending)return undefined
    const targets:Record<string,string>={
      'r2-synthase':'r1-sus','r2-standard':'r1-ugt','r2-donor':'r1-udp','r2-dose':'r1-sus','r2-ugt':'r1-ugt',
      'r2-temperature':'r1-conditions','r2-buffer':'r1-buffer','r2-solvent':'r1-dmso-variation','r2-substrate':'r1-quercetin',
      'r2-extension-standard':'r3-inoculum','r2-extension-feed':'r3-inoculum',
      'r3-standard':'r2-prewarm','r3-time':'r2-prewarm',
    }
    const state=physical(s()),step=currentStep(s())
    if(!s().started||s().needsReset||s().aspirated||s().cycleDispensed||state.busyUntil)return undefined
    if(course.plan.taskId==='r2-fed'&&s().stepIndex>r().steps.findIndex(step=>step.id==='fed-feed-30')&&s().stepIndex<r().steps.findIndex(step=>step.id==='r1-sample'))return 'r1-sample'
    if(['r3-standard','r3-time'].includes(course.plan.taskId)){
      if(step.id==='r2-sample0'&&s().sampleCount===0&&!state.cursor)return 'r2-sample60'
      if(step.id==='r2-wait240'&&s().sampleCount===2)return 'r2-hplc'
    }
    const target=targets[course.plan.taskId]
    const next=r().steps.findIndex(step=>step.id===target)
    return s().stepIndex<next?target:undefined
  }
  function switchCourseGroup(key:string){
    if(!course||batchRunning||!course.groups.some(g=>g.key===key)||physical(s()).busyUntil)return
    if(!isChemistry(active)&&!course.analysisFinished){const group=course.groups.find(group=>group.key===key)!;const item=course.plan.groups.find(item=>group.conditionIds.includes(item.conditionId))!;scene?.focusCourseSample(item.sampleId);return}
    const positions=scene?.captureCoursePositions()
    course.active=key;scene?.resetPresentation();scene?.rebuildOnNextSync()
    tab='operate';save();render()
    if(positions)void scene?.playCourseSwitch(positions)
  }
  async function prepareCoursePeers(){
    if(!course)return
    if(batchRunning)return
    const prepared=course.groups.filter(group=>group!==courseGroup()&&!readyForDetection(group.session)).map(group=>({
      group,next:batchAdvance(group.session,draft=>currentStep(draft).id===detectionEntry(draft))}))
    batchRunning=true
    operationPanel.querySelectorAll('button').forEach(button=>button.disabled=true)
    try{
      await scene?.playCourseBatch(prepared.map(({group})=>{
        const item=course!.plan.groups.find(item=>group.conditionIds.includes(item.conditionId))!
        return {id:item.sampleId+':reaction',label:item.sampleId+' · 按本组路线完成制备',kind:'move',from:0,to:0}
      }),'按各组路线完成制备，分别收集产物')
      for(const {group,next} of prepared){group.session=next;group.automatic=true}
    }finally{batchRunning=false;save();render()}
  }
  function beginCourseAnalysis(){
    if(!course||!course.groups.every(g=>readyForDetection(g.session)))return
    const representative=course.groups.find(g=>g.conditionIds.includes(course!.plan.groups.find(p=>p.sampleId===course!.plan.representativeSampleId)!.conditionId))!
    course.active=representative.key
    if(active==='chem-synthesis'){
      if(representative.session.planId==='scheme-2002')delete representative.session.nmrSamples
      else representative.session.nmrSamples=course.plan.groups.map(item=>({id:'nmr:batch:'+item.sampleId,label:item.sampleId+' · 待鉴定样品'}))
    }else if(active!=='chem-acid'){
      const samples:Array<{id:string;label:string}>=[]
      for(const group of course.groups){
        const item=course.plan.groups.find(item=>group.conditionIds.includes(item.conditionId))!
        const pp=physical(group.session)
        const original=routeById(active,group.session.planId).hplc.results.map(row=>'sample:'+row.sample)
        for(const id of original){
          const copy='sample:'+item.sampleId+':'+id.slice(7)
          samples.push({id:copy,label:item.sampleId+' · '+conditionFor(courseTask!,item.conditionId)!.label+' · '+id.slice(7)})
          const target=physical(representative.session)
          target.volumes[copy]=pp.volumes[id]??0
          target.volumes['vial:'+copy]=pp.volumes['vial:'+id]??0
          target.processed['vial:'+copy]=[...(pp.processed['vial:'+id]??[])]
          target.caps['vial:'+copy]=false
        }
      }
      // 光学测定每份样品独占一只比色皿；色谱测定共用一条进样队列。
      representative.session.analysisSamples=samples.length?samples:course.plan.groups.map(item=>({id:'sample:'+item.sampleId,label:item.sampleId+' · '+conditionFor(courseTask!,item.conditionId)!.label}))
    }
    course.analysisStarted=true
    scene?.resetPresentation();scene?.rebuildOnNextSync();save();render()
  }
  function finishSharedAcquisition(){
    if(!course?.analysisStarted||course.analysisFinished)return
    const identity=active==='chem-synthesis',step=currentStep(s())
    if(identity?step.id!=='chem-a-identify':step.kind!=='report')return
    for(const group of course.groups){
      if(group===courseGroup())continue
      group.session=batchAdvance(group.session,draft=>identity?currentStep(draft).id==='chem-a-identify':currentStep(draft).kind==='report')
      group.session.log.push({kind:'action',text:identity?'本组核磁管已在同批队列中采集，等待判读。':'本组进样瓶已随整批队列检测，读数已保存。'})
    }
    course.analysisFinished=true
  }
  function finishCourseBatch(){
    if(!course)return
    if(!s().complete&&!dispatchPhysical(s(),{kind:'tap',source:'notebook'}))throw Error(s().message)
    // 未经查看判读的谱图绝不能转成已提交的学生答案。
    const remaining=course.groups.find(g=>!g.session.complete)
    if(remaining){
      if(active==='chem-synthesis'){switchCourseGroup(remaining.key);return}
      if(!course.analysisFinished)throw Error('请先完成本轮样品检测。')
      for(const group of course.groups)if(!group.session.complete)dispatchPhysical(group.session,{kind:'tap',source:'notebook'})
    }
    save();render()
  }
  function restartRoute(id:RouteId){
    if(id!==active){sessions[id]=createRouteSession(id);physical(sessions[id]);save();return}
    taskVersion++
    batchRunning=false
    scene?.resetPresentation()
    scene?.rebuildOnNextSync()
    const previous=sessions[id]
    if(isBatchRoute(id))delete batches[id]
    extraCases=[]
    sessions[id]=createRouteSession(id)
    sessions[id].planId=previous.planId
    sessions[id].caseIds=previous.caseIds
    physical(sessions[id])
    if(embedConfig.enabled)dispatchPhysical(sessions[id],{kind:'tap',source:'notebook'})
    tab='operate'
    save();render()
  }
  function skipCurrentPresentation(){
    scene?.skipAnimation()
    const state=physical(s())
    if(state.busyUntil)tickPhysical(s(),state.busyUntil)
    save();render()
    scene?.skipAnimation()
  }
  function chemicalResults():string{
    const plan=synthesisPlan(s().planId)
    if(active==='chem-synthesis'){
      if(s().planId==='scheme-2002')return simulatedReport(resultTable(['本步结果','文献报告值'],[['糖基化中间体分离收率','54%'],['脱保护后分离收率（非总收率）','86%'],['糖异头氢 / 偶合常数','δ 5.23 ppm / J = 7.7 Hz'],['ESI-MS [M+H]⁺','465']])+'<p>数据来自 Bouktaib 2002 的异槲皮素分支；未提供全路线总收率。未展开的操作量不以 2011 版数据补值。</p>')
      return simulatedReport(resultTable(['分离出的样品','该步分离收率'],synthesisResults(plan.id))+
        '<p>'+esc(plan.product)+'。'+(plan.position==='7-O'?'从还未保护 3 位的起点算起，累计分离收率约 ':'从所选受保护起始物算起，累计分离收率约 ')+plan.total+'%。</p>'+
        chemistryIdentityChart(plan.mass,plan.nmr,plan.coupling,plan.ion,plan.solvent)+analysisSource(r(),['Kajjout 与 Rolando 2011 · '+plan.figure+'，表 1–2。']))
    }
    const selected=selectedAcidCases(s())
    const value=(label:string)=>parseFloat(label.replace('约 ',''))
    const best=[...selected].sort((a,b)=>value(b.target)-value(a.target))[0]
    const plots=(name:string,key:'target'|'quercetin')=>resultBars(name,selected.map(item=>({label:item.name,value:value(item[key]),display:item[key]})),'%')
    return simulatedReport(resultTable(['酸条件','异槲皮苷得率','槲皮素得率'],selected.map(item=>[item.name,item.target,item.quercetin]))+
      plots('异槲皮苷得率','target')+plots('槲皮素得率','quercetin')+
      '<p>'+esc(selected.length>1?'所选组中，'+best.name+' 的异槲皮苷得率最高（'+best.target+'）。':'本组可比较保留葡萄糖的异槲皮苷与脱糖后得到的槲皮素。')+'</p>'+
      analysisSource(r(),['Wang 2011 · 图 2；约值按坐标读取。0.5% 硫酸组的槲皮素采用正文和图 2B 的 2.15%。']))
  }
  function planMarkup():string {
    let controls=''
    const peers=(items:Array<{id:string;name:string}>,current:string)=>items.some(item=>item.id!==current)?
      '<details class="plan-options"><summary>加入同批对照</summary>'+items.filter(item=>item.id!==current).map(item=>'<label><input type="checkbox" data-extra-case="'+esc(item.id)+'" '+(extraCases.includes(item.id)?'checked':'')+'> '+esc(item.name)+'</label>').join('')+'</details>':''
    const option=(id:string,name:string,selected:string)=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(name)+'</option>'
    if(activeBatch())controls='<p>本组方案 · '+esc(caseLabel(activeBatch()!.active))+'</p>'
    else if(active==='R1'){
      controls='<label class="plan-options">实验任务<select data-enz-mode>'+Object.entries(peiFamilies).map(([id,name])=>option(id,name,enzymeMode)).join('')+'</select></label>'+
        '<fieldset class="plan-options"><legend>选择一组或多组</legend>'+peiChoices.filter(item=>item.family===enzymeMode).map(item=>'<label><input type="checkbox" data-enz-dose="'+item.id+'" '+(enzymeDoses.includes(item.id)?'checked':'')+'> '+esc(item.name)+'</label>').join('')+'</fieldset>'
    }else if(active==='chem-acid'){
      controls='<p>每批可选 1–5 组，分别占用水浴孔位。</p>'+['磷酸','硫酸','盐酸'].map(acid=>'<fieldset class="plan-options"><legend>'+acid+'</legend>'+
        acidCases.filter(item=>item.name.endsWith(acid)).sort((a,b)=>parseFloat(a.name)-parseFloat(b.name)).map(item=>'<label><input type="checkbox" data-acid-case="'+item.id+'" '+((s().caseIds??defaultAcidIds).includes(item.id)?'checked':'')+'> '+esc(item.name)+'</label>').join('')+'</fieldset>').join('')
    }else if(active==='R3'){
      const current=s().planId??'feed-8'
      const grouped=(name:string,items:Array<{id:string;name:string}>)=>'<optgroup label="'+name+'">'+items.map(item=>option(item.id,item.name,current)).join('')+'</optgroup>'
      controls='<label class="plan-options">选择探究任务<select data-plan-choice>'+
        grouped('BS400G · 比较槲皮素投料',feedCases.map(item=>({id:item.id,name:item.dose+' g/L'})))+
        grouped('比较预配菌株',niuStrains)+grouped('分析样品', [{id:'niu-peaks',name:'标准品与 BSCG 样品'}])+'</select></label>'+
        peers(current.startsWith('feed-')?feedCases.map(item=>({id:item.id,name:item.dose+' g/L'})):current.startsWith('strain-')?niuStrains:[],current)
    }else if(active==='R2'){
      const current=s().planId??''
      controls='<label class="plan-options">实验任务<select data-plan-choice>'+option('','芦丁水解 · 定量时间过程',current)+option('zhang-peaks','标准品与 0、30、90 分钟色谱',current)+
        Object.entries(zhangFamilies).filter(([id])=>id!=='wang-enzyme').map(([id,name])=>'<optgroup label="'+esc(name)+'">'+zhangStudyOptions.filter(item=>'family' in item&&item.family===id).map(item=>option(item.id,item.name,current)).join('')+'</optgroup>').join('')+'</select></label>'+peers(zhangStudyOptions.filter(item=>'family' in item&&item.family===zhangChoice(current)?.family),current)
    }else if(active==='chem-synthesis'){
      controls='<label class="plan-options">选择槲皮素保护方式<select data-plan-choice>'+explorationOptions(active).map(item=>option(item.id,item.name,synthesisPlan(s().planId).id)).join('')+'</select></label>'
    }
    return '<p>'+esc(r().principle)+'</p>'+controls+'<button type="button" data-panel-action="start-plan">开始实验</button>'
  }
  const tabs=[['operate','当前操作'],['record','操作记录'],['results','结果'],['evidence','文献']].filter(([id])=>!courseMode||id!=='results')
  function renderPanel(){
    workGuide.hidden=tab!=='operate';book.hidden=tab==='operate';canvas.style.pointerEvents=tab==='operate'?'':'none'
    workTabs.innerHTML=tabs.map(([id,label])=>'<button type="button" data-work-tab="'+id+'" '+(id==='record'?'data-record ':'')+'aria-pressed="'+(id===tab)+'">'+label+'</button>').join('')
    if(tab==='operate')return
    const st=currentStep(s())
    let content=''
    if(tab==='record'){
      const plan=enzymeOptions.find(option=>option.id===s().planId)?.name
      content='<h2>当前步骤</h2><p>'+esc(s().complete?'实验已完成':st.title)+'</p>'+(plan?'<p>'+esc(plan)+'</p>':'')+'<details><summary>查看完整实验流程</summary><ol>'+r().steps.map((step,i)=>'<li class="'+(i===s().stepIndex?'current':'')+'">'+esc(step.title)+'</li>').join('')+'</ol></details><h2>操作记录</h2>'+(s().log.length?'<ol>'+s().log.map(entry=>'<li>'+esc(entry.text)+'</li>').join('')+'</ol>':'<p>开始实验后，操作会逐步记录。</p>')
    }else if(tab==='results'){
      const batch=activeBatch()
      const ready=isChemistry(active)?s().complete:s().hplcStage==='results'||s().complete
      content=batch&&active!=='R1'?renderExplorationComparison(r(),groupRead().map(([id,group])=>({id,name:caseLabel(id),complete:group.complete}))):batch?renderEnzymeBatch(r(),groupRead().map(([id,group])=>({id,name:enzymeLabel(id),result:group.complete?routeById('R1',id).hplc.results.at(-1):undefined})),batch.mode):ready?(isChemistry(active)?chemicalResults():renderResults(r(),s().planId)):'<h2>结果</h2><p>完成当前实验步骤后，结果会出现在这里。</p>'
    }else if(isChemistry(active)){
      const extra=active==='chem-synthesis'?'<h3>Bouktaib 2002 · 独立案例</h3><p>保护的糖基化中间体分离收率为 54%。H-1″ 与 C-3 的 HMBC 相关支持 3-O 连接。正离子 ESI-MS 的 465 和 479 分别对应异槲皮苷及其葡萄糖醛酸苷。</p><p><a href="https://doi.org/10.1016/S0040-4039(02)01264-9" target="_blank" rel="noopener">查看 Bouktaib 2002</a></p>':'<p><a href="https://academicjournals.org/journal/AJB/article-full-text-pdf/A85320B27141#page=3" target="_blank" rel="noopener">查看酸水解原始图 2 和两套分析方法</a></p>'
      content='<h2>补充阅读</h2><p>'+esc(r().principle)+'</p><p>'+esc(st.reference)+'</p>'+extra
    }else content=renderEvidence(active as LegacyRouteId)
    const ready=activeBatch()?groupRead().every(([,group])=>group.complete):s().complete
    const source=tab==='results'?'':'<p class="citation"><a href="https://doi.org/'+esc(r().doi)+'" target="_blank" rel="noopener">'+esc(r().citation)+'</a></p>'
    book.innerHTML=content+source+(tab==='results'&&ready?'<button type="button" class="return-operation" data-save-report>保存报告</button> ':'')+'<button type="button" class="return-operation" data-return-operation>返回操作</button>'
  }
  function showBook(next='record'){tab=next;renderPanel();scene?.focusCurrent()}
  function pendingComparisonSamples(){
    if(!course||course.commonPreparationPending||course.analysisStarted||isChemistry(active)||!s().started)return []
    const step=currentStep(s())
    return course.groups.filter(group=>{
      if(group===courseGroup()||readyForDetection(group.session))return false
      const index=routeById(active,group.session.planId).steps.findIndex(item=>item.id===step.id)
      return index>=0&&group.session.stepIndex<index
    })
  }
  async function advanceComparisonSamples(){
    if(!course||batchRunning)return
    const pending=pendingComparisonSamples()
    if(!pending.length)return
    const prepared=pending.map(group=>({group,next:followPreparation(group.session,s())}))
    const step=r().steps[Math.max(0,s().stepIndex-1)]
    batchRunning=true
    operationPanel.querySelectorAll('button').forEach(button=>button.disabled=true)
    const actions=prepared.flatMap<CourseBatchAction>(({group,next})=>{
      const item=course!.plan.groups.find(item=>group.conditionIds.includes(item.conditionId))!
      const owner=item.sampleId,pp=physical(group.session),np=physical(next)
      const sourceKey=(id:string)=>id==='reaction'?owner+':reaction':id.startsWith('sample:')?owner+':aliquot:'+id:undefined
      const transfers=(np.transfers??[]).slice((pp.transfers??[]).length)
      if(transfers.length)return transfers.map(transfer=>({
        id:sourceKey(transfer.target)??owner+':reaction',label:owner+' · '+conditionFor(courseTask!,item.conditionId)!.label,
        kind:'transfer',source:transfer.source.startsWith('reagent:')?transfer.source:undefined,sourceViewId:course!.plan.taskId==='r2-synthase'&&transfer.source==='reagent:sus'?owner+':stock':sourceKey(transfer.source),
        tool:routeById(active,group.session.planId).steps.find(item=>item.id===transfer.step&&item.kind==='transfer')?.kind==='transfer'?
          (routeById(active,group.session.planId).steps.find(item=>item.id===transfer.step) as {tool:string}).tool:undefined,
        from:pp.volumes[transfer.target]??0,to:np.volumes[transfer.target]??0,
        sourceFrom:pp.volumes[transfer.source]??0,sourceTo:np.volumes[transfer.source]??0,
      }))
      const filtered=routeById(active,group.session.planId).hplc.results.flatMap(row=>{
        const id='sample:'+row.sample,vial='vial:'+id
        return (np.volumes[vial]??0)>(pp.volumes[vial]??0)?[{
          id:owner+':vial:'+id,label:owner+' · '+(active==='R3'?'制备进样液':'使用本组独立滤器过滤'),
          kind:active==='R3'?'pour':'filter',sourceViewId:owner+':aliquot:'+id,
          from:pp.volumes[vial]??0,to:np.volumes[vial]??0,sourceFrom:pp.volumes[id]??0,sourceTo:np.volumes[id]??0,
        }]:[]
      })
      if(filtered.length)return filtered
      return [{id:owner+':reaction',label:owner+' · '+conditionFor(courseTask!,item.conditionId)!.label,
        kind:step.kind==='mass'?'solid':step.id==='study:prepare'?'assay':'move',location:np.locations.reaction??'bench',
        from:pp.volumes.reaction??0,to:np.volumes.reaction??0}]
    })
    try{
      await scene?.playCourseBatch(actions,step.title)
      for(const {group,next} of prepared){group.session=next;group.automatic=true}
      course.peersReady=true
      s().log.push({kind:'action',text:'本轮其余 '+pending.length+' 组已完成“'+step.title+'”，样品编号保持不变。'})
    }finally{batchRunning=false;save();render()}
  }
  function courseSceneSamples(){
    if(!course)return []
    const all=course.plan.groups
    return all.flatMap((item,index)=>{
      const group=course!.groups.find(group=>group.conditionIds.includes(item.conditionId))!
      const pp=physical(group.session),label=item.sampleId+' · '+conditionFor(courseTask!,item.conditionId)!.label
      const selected=group===courseGroup(),acid=active==='chem-acid'
      const reaction=acid?'chem:tube:'+item.conditionId:active==='chem-synthesis'?'chem:flask':'reaction'
      const common={owner:item.sampleId,index,label,route:active,chemicalLiquid:active==='chem-synthesis'&&!!(pp.processed['chem:a:2']&&!pp.processed['sep:loaded']||pp.processed['chem:a:crude']&&!pp.processed['chem:a:column']),separateTemperature:course!.plan.taskId==='r2-temperature',step:currentStep(group.session).id}
      const views=[{...common,id:item.sampleId+':reaction',role:'reaction',physicalId:selected?reaction:undefined,flask:active==='R3'||active==='chem-synthesis',
        volume:pp.volumes[reaction]??0,location:pp.locations[reaction]??'bench',capOpen:!!pp.caps[reaction]}]
      if(active==='chem-synthesis'&&chemicalAnalysisAvailable(group.session)){
        for(const [part,physicalId] of ['chem:product','vial:chem:product'].entries()){
          views.push({...common,id:item.sampleId+':product:'+part,role:'vial',physicalId:selected?physicalId:undefined,index:2*index+part,
            flask:false,volume:pp.volumes[physicalId]??0,location:pp.locations[physicalId]??'vial-rack',capOpen:!!pp.caps[physicalId]})
        }
      }
      if(acid){
        views.push({...common,id:item.sampleId+':stock',label:label+' · 预配酸液（加入后达到本组酸条件）',role:'stock',physicalId:undefined,index,flask:false,
          volume:0,location:'bench',capOpen:false})
      }
      if(course!.plan.taskId==='r2-synthase'){
        views.push({...common,id:item.sampleId+':stock',role:'stock',physicalId:undefined,index,flask:false,
          volume:0,location:'ice',capOpen:false})
      }
      const originals=acid?[reaction]:routeById(active,group.session.planId).hplc.results.map(row=>'sample:'+row.sample)
      for(const [sampleIndex,id] of originals.entries()){
        const alias=course!.analysisStarted&&!acid?'sample:'+item.sampleId+':'+id.slice(7):id
        const physicalId=(course!.analysisStarted&&!acid)||selected?alias:undefined
        if(active==='chem-synthesis')continue
        const source=acid?'aliquot:'+id:id
        views.push({...common,id:item.sampleId+':aliquot:'+id,role:'sample',physicalId:acid?source:physicalId,
          index:index*originals.length+sampleIndex,flask:false,volume:pp.volumes[source]??0,location:pp.locations[source]??'rack',capOpen:!!pp.caps[source]})
        views.push({...common,id:item.sampleId+':vial:'+id,role:'vial',physicalId:acid?'vial:'+id:physicalId?'vial:'+physicalId:undefined,
          index:index*originals.length+sampleIndex,flask:false,volume:pp.volumes['vial:'+id]??0,location:pp.locations['vial:'+id]??'vial-rack',capOpen:!!pp.caps['vial:'+id]})
      }
      if(acid)for(const [sampleIndex,id] of acidSecondVialIds(group.session).entries()){
        if(!id.endsWith(':'+item.conditionId))continue
        views.push({...common,id:item.sampleId+':second-vial',role:'vial',physicalId:id,index:all.length+sampleIndex,flask:false,
          volume:pp.volumes[id]??0,location:pp.locations[id]??'vial-rack',capOpen:!!pp.caps[id]})
      }
      return views
    })
  }
  function render(){
    if(course&&!course.commonPreparationPending&&!course.analysisStarted&&!isChemistry(active)&&s().stepIndex>0){
      const previous=r().steps[s().stepIndex-1]
      if(previous.kind==='timeline'||previous.kind==='settings'){
        for(const group of course.groups.filter(group=>group!==courseGroup()&&currentStep(group.session).id===previous.id)){
          const own=currentStep(group.session)
          const same=previous.kind==='timeline'||own.kind==='settings'&&JSON.stringify(own.fields.map(field=>field.expected))===JSON.stringify(previous.fields.map(field=>field.expected))
          if(same){group.session=followPreparation(group.session,s());group.automatic=true}
        }
      }
    }
    finishSharedAcquisition()
    checkpoint(s())
    const st=currentStep(s()),want=instruction(s())
    const key=active+':'+s().planId+':'+st.id+':'+want.source+':'+want.target+':'+want.kind
    if(key!==hudKey){guideExpanded=detailedPractice;hudKey=key}
    const stage=stageProgress(active,st.id),progress=s().complete?100:s().started?Math.round(s().stepIndex/r().steps.length*100):0
    const plan=enzymeOptions.find(option=>active==='R1'&&option.id===s().planId)
    const feed=active==='R3'?feedCases.find(item=>item.id===(s().planId??'feed-8')):undefined
    const currentItem=course?.plan.groups.find(item=>courseGroup()!.conditionIds.includes(item.conditionId))
    const sampleLabel=course&&currentItem?currentItem.sampleId+' · '+conditionFor(courseTask!,currentItem.conditionId)!.label:undefined
    document.querySelector('#route-label')!.innerHTML='<strong>'+esc(r().shortName)+'</strong><small>'+esc(inspectMode?'开发快照 · 不保存':saveOK?(sampleLabel??plan?.name??(feed?'投料 '+feed.dose+' g/L':'进度已保存')):'保存失败，请检查浏览器存储')+'</small>'+(activeBatch()?'<div class="group-switch" aria-label="同批实验组">'+groupButtons()+'</div>':'')
    if(course&&course.plan.groups.length>1){
      const list='<div class="course-sample-switch" aria-label="本轮样品">'+course.groups.map(group=>{
        const items=course!.plan.groups.filter(item=>group.conditionIds.includes(item.conditionId))
        const status=group.session.complete?'已完成':readyForDetection(group.session)?course!.analysisFinished?'待判读':'待检测':'制备中'
        return '<button type="button" data-course-group="'+group.key+'" aria-pressed="'+(group.key===course!.active)+'">'+
          esc(items.length>1?'本轮 '+items.length+' 支反应管':items[0].sampleId)+' · '+status+'</button>'
      }).join('')+'</div>'
      document.querySelector('#route-label')!.innerHTML+=course.groups.length>6?'<details class="sample-switch-menu"><summary>查看所选 '+course.plan.groups.length+' 组样品</summary>'+list+'</details>':list
    }
    let readout=''
    if(want.kind==='adjust')readout=st.kind==='transfer'?(s().volumeText||'0')+(['P5','P10'].includes(s().selectedTool)?' mL':' μL'):want.source==='spatula'?(s().massText||'0')+' g':String(physical(s()).fields[want.source]??fieldValue(s()))
    const formula='formula' in st?st.formula:''
    const batchAvailable=canBatch(s())
    const coursePeers=pendingComparisonSamples().length>0
    const preparePeers=activeBatch()&&['r1-mix','r3-place'].includes(st.id)&&groupRead().some(([,group])=>!group.started)
    operationPanel.hidden=!preparePeers&&s().started&&!s().complete&&st.kind!=='report'&&!canRepeatProcedure(s())&&want.kind!=='panel'&&want.kind!=='adjust'&&!batchAvailable
    operationPanel.classList.toggle('tlc-panel',st.id==='r2-tlc')
    operationPanel.innerHTML=''
    if(courseMode&&!course)operationPanel.innerHTML='<p>正在读取本轮方案…</p>'
    else if(courseMode&&!saveOK&&s().complete)operationPanel.innerHTML='<button type="button" data-panel-action="return-course">重试保存</button>'
    else if(course&&s().complete)operationPanel.innerHTML=course.groups.some(g=>!g.session.complete)?
      '<button type="button" data-panel-action="complete-course">处理其余样品</button>':
      '<button type="button" data-panel-action="return-course">'+courseFinishLabel+'</button>'
    else if(course?.commonPreparationPending){
      operationPanel.hidden=false
      operationPanel.innerHTML='<h2>准备本轮样品</h2><p>所有选中的样品均已摆上实验台，目前尚未完成共同配液。</p><p>'+esc(commonPreparationText())+'</p><button data-panel-action="prepare-common">简短展示共同准备</button>'
    }
    else if(coursePeers){
      operationPanel.hidden=false
      const previous=r().steps[Math.max(0,s().stepIndex-1)]
      operationPanel.innerHTML='<h2>完成本轮其余样品</h2><p>手动组已完成“'+esc(previous.title)+'”。其余 '+pendingComparisonSamples().length+' 组按各自标签完成同一步骤，然后一起继续。</p><button data-panel-action="course-peers">简短展示其余组 · '+esc(previous.title)+'</button>'
    }
    else if(course&&!course.analysisStarted&&currentStep(s()).id===detectionEntry(s())){
      const ready=course.groups.filter(g=>readyForDetection(g.session)).length
      operationPanel.hidden=false
      operationPanel.innerHTML='<h2>本组样品已准备好</h2><p>已准备 '+ready+' / '+course.groups.length+' 组。'+
        (active==='chem-synthesis'?'可切换到另一组继续制备。所有样品准备好后，分别装入编号核磁管，集中提交采集。':'所有组准备好后，统一设置检测方法，按样品编号依次测定。')+'</p>'+
        (ready<course.groups.length?'<button data-panel-action="prepare-course-samples">完成其余样品的制备</button>':'<button data-panel-action="begin-course-analysis">'+(active==='chem-synthesis'?'装载本轮核磁管':'检测本轮全部样品')+'</button>')
    }
    else if(!s().started)operationPanel.innerHTML=planMarkup()+(!embedConfig.enabled&&!inspectMode?'<p><a href="./design.html">打开实验设计页</a></p>':'')
    else if(s().complete)operationPanel.innerHTML='<button type="button" data-panel-action="open-results">查看结果</button>'
    else if(st.kind==='report')operationPanel.innerHTML=course?
      '<button type="button" data-panel-action="complete-course">'+(active==='chem-synthesis'&&course.groups.some(g=>g!==courseGroup()&&!g.session.complete)?'保存判断并查看下一样品':courseFinishLabel)+'</button>':
      '<button type="button" data-panel-action="complete-report">完成实验并查看结果</button>'
    else if(batchAvailable&&st.kind==='transfer')operationPanel.innerHTML='<h2>重复操作</h2><p>首次手动循环已完成。剩余 '+String(st.repetitions-s().repetition)+' 次将按相同工具、体积、耗材和样品顺序执行，并逐次记录。</p><button type="button" data-panel-action="batch">跳到下一个手动操作</button>'
    else if(want.kind==='adjust'){
      const isVolume=st.kind==='transfer',isMass=st.kind==='mass',unit=isVolume?(['P5','P10'].includes(s().selectedTool)?'mL':'μL'):isMass?'g':want.source==='chem:temperature'?'°C':currentField(s())?.unit||''
      operationPanel.innerHTML='<h2>'+ (isVolume?'设置移液量':isMass?'称量读数':'设备设定读数')+'</h2><p>可操作模型旋钮，也可精确输入；确认前允许修改。</p><label class="numeric-field">当前读数 / '+unit+'<input type="number" step="any" data-number-value value="'+esc(isVolume?s().volumeText:isMass?s().massText:String(physical(s()).fields[want.source]??0))+'"></label><button data-panel-action="confirm-number">确认读数</button>'
    }
    else if(want.source==='a-protected-evidence'||want.source==='a-protected3-evidence'){
      if(s().planId==='scheme-2002'){
        operationPanel.innerHTML='<h2>本组分离保护物</h2><p>先观察已分离中间体，再预测糖基化位置。以下是路线图结构参照，不是本组实测谱图。</p><img class="intermediate-structure" src="./molecules/protected-ketal.svg" alt="路线图中的保护物结构参照"><button data-panel-action="'+want.source+'">保存结构观察</button>'
      }else{
        const evidence=protectionEvidence(s().planId,want.source==='a-protected-evidence')
        operationPanel.innerHTML='<h2>本步分离样品的结构鉴定</h2><p>核磁溶剂：'+esc(evidence.solvent)+'。¹H NMR 峰表：'+esc(evidence.peaks)+'</p><p>'+esc(evidence.note)+'</p><details><summary>展开结构参照与完整表征位置</summary><figure><img class="intermediate-structure" src="./molecules/'+evidence.structure+'.svg" alt="保护产物结构参照"><figcaption>'+esc(evidence.name)+'</figcaption></figure><p>Kajjout 与 Rolando 2011 · '+esc(evidence.section)+'。峰表为原文记录，不是重建的实测原始谱。</p><a href="https://doi.org/10.1016/j.tet.2011.03.110" target="_blank" rel="noopener">查看完整表征来源</a></details><button data-panel-action="'+want.source+'">保存本步鉴定记录</button>'
      }
      }
    else if(want.source==='sep-keep'){
      operationPanel.innerHTML='<h2>选择保留的有机相</h2><p>两层已分别收集。本步使用'+(synthesisPlan(s().planId).position==='7-O'?'二氯甲烷':'乙酸乙酯')+'萃取。根据溶剂与水的密度关系，选择下一步干燥、浓缩所用的液相。</p><label>保留哪一相<select data-setting="phase"><option value="">请选择</option><option value="upper" '+(s().settingText.phase==='upper'?'selected':'')+'>上层液</option><option value="lower" '+(s().settingText.phase==='lower'?'selected':'')+'>下层液</option></select></label><button data-panel-action="sep-keep">保留所选液相</button>'
    }
    else if(want.source==='a-prediction'){
      operationPanel.innerHTML='<p>'+esc(synthesisPlan(s().planId).start)+'。判断糖可能接在哪个未受保护的羟基上。</p>'+
        '<label class="plan-options">预测的连接位置<select data-setting="prediction"><option value="">请选择</option>'+
        ['3-O','5-O','7-O','尚不能判断'].map(value=>'<option '+(s().settingText.prediction===value?'selected':'')+'>'+value+'</option>').join('')+
        '</select></label><button type="button" data-panel-action="a-prediction">记录预测</button>'
    }
    else if(want.source==='a-identity'){
      const select=(key:string,question:string,values:string[])=>'<label class="plan-options">'+question+'<select data-setting="'+key+'"><option value="">请选择</option>'+values.map(value=>'<option '+(s().settingText[key]===value?'selected':'')+'>'+value+'</option>').join('')+'</select></label>'
      const sample=synthesisPlan(s().planId)
      const hint='<p>将本组谱图与相同溶剂下的参照比较。异头氢偶合常数用于辅助判断糖苷键构型；高分辨质谱用于核对分子组成，不能单独区分连接位置。</p><p>核磁给出的糖异头氢信号为 δ '+esc(sample.nmr)+' ppm'+(sample.coupling?'，偶合常数 J = '+esc(sample.coupling)+' Hz':'')+'。用图中参照信号对照。</p>'+
        resultTable(['参照结构','糖的异头氢 δ（ppm）','核磁溶剂'],synthesisPlans.map(item=>[item.position,item.nmr,item.solvent]))
      operationPanel.innerHTML='<h2>判断产物结构</h2>'+(s().planId==='scheme-2002'?'<p>以下为文献参照，演练没有生成本次谱图。</p><dl><dt>连接位置：中间体 HMBC</dt><dd>H-1″（δ 5.77）与 C-3（δ 136.29）的长程相关支持 3-O 连接；这是中间体证据。</dd><dt>端基构型：最终产物 ¹H NMR</dt><dd>Bouktaib 2002 注 32：CD₃OD 中 H-1″ δ 5.23，J = 7.7 Hz。结合该 D-葡萄吡喃糖苷的椅式构象，较大的邻位偶合支持轴向 H-1″/H-2″，从而支持 β 构型。不能仅凭化学位移判断 α/β。</dd><dt>分子质量：ESI-MS</dt><dd>m/z 465，[M+H]⁺，与目标分子质量相符；不能单独区分 3-O/5-O/7-O 或 α/β，也不是高分辨分子式证明。</dd></dl>':hint)+select('position','糖的连接位置',['3-O','5-O','7-O'])+select('anomer','糖苷键构型',['α','β'])+
        (sample.mass?'<p>'+(s().planId==='scheme-2002'?'ESI-MS ':'高分辨质谱 ')+esc(sample.ion)+' 的读数为 '+esc(sample.mass)+'。</p>'+select('ion','质荷比 m/z',(s().planId==='scheme-2002'?['465','479']:['465.1036','465.1040','479','487.0848'])):'')+
        '<button data-panel-action="a-identity">提交结构判断</button>'
    }
    else if(st.id==='r2-tlc'){operationPanel.innerHTML='<div class="tlc-content">'+renderTlcPanel(s())+'</div><button data-panel-action="'+want.source+'">'+esc(want.text)+'</button>'}
    else if(want.kind==='panel') {
      const fields=st.kind==='settings'||st.kind==='hplc'?st.fields:want.source==='quench:settings'?[{label:'终止温度',expected:100,unit:'°C',teaching:false},{label:'终止时长',expected:30,unit:'min',teaching:false}]:want.source==='centrifuge:settings'?[{label:'离心力',expected:12000,unit:'×g',teaching:true},{label:'离心时长',expected:5,unit:'min',teaching:true}]:[]
      operationPanel.innerHTML='<h2>'+(want.source==='settings'?'条件与方法':want.source==='clock'?'反应与取样时间':'当前操作')+'</h2>'+(fields.length?'<dl>'+fields.map(f=>'<div><dt>'+esc(f.label)+(f.teaching?' <span>教学设定</span>':' <span>本轮条件</span>')+'</dt><dd>'+('key' in f?'<input aria-label="'+esc(f.label)+'" type="number" step="any" data-setting="'+esc(f.key)+'" value="'+esc(s().settingText[String(f.key)]??String(f.expected))+'">':f.expected)+' '+esc(f.unit)+'</dd></div>').join('')+'</dl>':want.source==='clock'?'<p>仅推进教学时间，不会自动取样或完成下一动作。</p>':'<p>'+esc(want.detail||st.instruction)+'</p>'+(st.teaching?'<p class="teaching">'+esc(st.teaching)+'</p>':''))+'<button type="button" data-panel-action="'+want.source+'">'+esc(want.text)+'</button>'
    }
    if(course&&!course.commonPreparationPending&&!coursePeers&&!(readyForDetection(s())&&!course.analysisStarted)&&s().started&&!s().complete&&st.kind!=='report'&&want.kind!=='panel'&&want.kind!=='adjust'&&!physical(s()).busyUntil){
      operationPanel.hidden=false
      operationPanel.innerHTML+='<button type="button" class="keyboard-operation" data-panel-action="apply-current">'+esc(want.text)+'</button>'
    }
    if(active==='chem-synthesis'&&want.kind==='panel'&&!course?.commonPreparationPending){
      const details=chemicalOperation(s().planId,want.source)
      if(details.length){operationPanel.hidden=false;operationPanel.insertAdjacentHTML('afterbegin','<section class="chemical-operation"><h2>本步试剂与操作</h2><ol>'+details.map(text=>'<li>'+esc(text)+'</li>').join('')+'</ol></section>')}
      if(s().planId==='scheme-2002'&&want.source==='a-map-deprotect')operationPanel.innerHTML+='<details><summary>查看原论文路线图与本步说明</summary><figure><img class="intermediate-structure" src="./reference-figures/r1-bouktaib2002-scheme1.png" alt="Bouktaib 2002 原论文 Scheme 1"><figcaption>原图涉及葡萄糖苷及葡萄糖醛酸苷。当前引用正文制备异槲皮素的分支；图中最下方化合物 4 不作为本轮目标产物。图片保留原样。</figcaption></figure></details>'
    }
    const fastForward=coursePeers?undefined:coursePreparationTarget()
    if(fastForward){
      operationPanel.hidden=false
      const summary=fastForward==='r2-sample60'?'按计划处理起始样品，然后停在 60 min 取样。':
        fastForward==='r2-hplc'?'取 240 min 样品并独立终止。制备全部进样液后停在 HPLC。':''
      operationPanel.innerHTML+=(summary?'<p>'+summary+'</p>':'')+'<button type="button" data-panel-action="course-prep">跳到下一个手动操作</button>'
    }
    if(preparePeers)operationPanel.innerHTML+='<button type="button" data-panel-action="prepare-peers">按方案批量配好其余组</button>'
    if(!course?.commonPreparationPending&&!coursePeers&&canRepeatProcedure(s())&&!batchAvailable&&!fastForward)operationPanel.innerHTML+='<div class="procedure-controls"><p>其余样品按同样步骤处理，分别记录。</p><button data-panel-action="procedure">跳到下一个手动操作</button></div>'
    guide.classList.toggle('expanded',guideExpanded)
    const teaching=course?.plan.mode==='explore'?teachingFor(course.plan.taskId):undefined
    instructionContent.innerHTML='<div class="guide-meta"><span>'+
      (!s().started?'开始前引导':s().complete?'实验完成':stage.title+' · '+stage.index+' / '+stage.total)+
      '</span><span>'+
      progress+
      '%</span></div><div class="progress"><i style="width:'+
      progress+
      '%"></i></div><h1>'+
      esc(course?.commonPreparationPending?'准备共同试剂':courseMode&&!course?'等待读取实验方案':!s().started?'选择方案':s().complete?'实验已完成':st.title)+
      '</h1><div class="next-action"><span class="pulse-dot"></span><strong>'+
      esc(course?.commonPreparationPending?'先准备各组共同试剂，再加入本轮改变的试剂':courseMode&&!course?'等待当前任务载入样品与条件':want.text)+
      '</strong></div><p class="gesture">'+
      esc(course?.commonPreparationPending?'点击下方按钮准备各组共同试剂':(!s().started||s().complete||st.kind==='report')?'按面板按钮继续':({tap:'点击蓝色高亮部件',drop:'拖至金色目标，变绿后松开',hold:want.source.endsWith('-aspirate')||want.source.endsWith('-dispense')?'按住约 1 秒，液柱到位后松开':'按住至少 0.3 秒，再松开',adjust:'调节读数并确认',panel:'按面板提示完成本步'}[want.kind]))+
      '</p><div id="playback-controls"><button type="button" data-principle>看反应原理</button><button data-playback="skip" disabled>跳过动画</button><button data-playback="stop" hidden>本次完成后停止</button><button data-guide-details aria-expanded="'+
      guideExpanded+
      '">'+
      (guideExpanded?'收起详细操作':'查看详细操作')+
      '</button></div>'+
      (s().messageKind==='error'?'<div class="feedback error">'+esc(s().message)+'</div>':'')+
      '<div class="guide-details" '+
      (guideExpanded?'':'hidden')+
      '><p class="gesture">'+
      esc(want.detail||st.instruction)+
      '</p>'+
      (readout?'<div class="readout">当前读数 <b>'+esc(readout)+'</b></div>':'')+
      (formula?'<p class="formula">'+esc(formula)+'</p>':'')+
      '<p class="purpose">'+
      esc('目的：'+purpose(st))+
      '</p><div class="feedback '+
      s().messageKind+
      '">'+
      esc(s().message)+
      '</div><div class="recovery-actions"><button data-recover="current">重做本步</button><button data-recover="previous">返回上一步</button></div><p class="guide-foot">蓝色为当前部件，金色为目标 · F 近看 · N 操作记录</p></div>'
    if(course){
      const entries=course.plan.groups.map(item=>{
        const group=course!.groups.find(g=>g.conditionIds.includes(item.conditionId))!
        return '<li><strong>'+esc(item.sampleId+' · '+conditionFor(courseTask!,item.conditionId)!.label)+'</strong><span>'+esc(group.session.complete?'检测完成':currentStep(group.session).title)+'</span></li>'
      }).join('')
      instructionContent.innerHTML+='<details class="sample-ledger"><summary>本轮样品 · '+course.plan.groups.length+' 组</summary><ol>'+entries+'</ol></details>'+
        (teaching?'<details class="task-context"><summary>本轮比较与操作安排</summary><p><b>改变：</b>'+esc(teaching.change)+'</p><p><b>保持相同：</b>'+esc(teaching.same)+'</p><p>'+esc(teaching.operation)+'</p></details>':'')
    }
    renderPanel()
    scene?.setComparisonSamples(courseSceneSamples(),course?.plan.runId,!!course?.commonPreparationPending)
    scene?.sync(r(),s())
    if(course?.commonPreparationPending)scene?.focusCourseSamples()
    bridge?.notify();courseBridge?.notify()
  }
  try{
    scene=createImmersiveScene(canvas,{
      intent(value){if(course?.commonPreparationPending||batchRunning||pendingComparisonSamples().length||courseMode&&!course)return false;const accepted=dispatchPhysical(s(),value);if(accepted)sound(value.kind);save();render();return accepted},
      hover(text){if(hover!==text){hover=text;document.querySelector('#object-hint')!.textContent=text}},
    })
  }catch(error){document.querySelector<HTMLElement>('#graphics-error')!.hidden=false;bridge?.fail('三维场景初始化失败');console.error(error)}
  const abort=new AbortController()
  if(inspectMode){
    const inspector=document.createElement('aside')
    inspector.id='development-inspector'
    inspector.innerHTML='<strong>开发检查 · 不保存学生进度</strong><label>路线 <select data-inspect-route></select></label><label>案例 <select data-inspect-plan></select></label><label>步骤 <select data-inspect-step></select></label><button data-inspect-load>载入步骤快照</button><button data-inspect-play>自动完成本步 →</button><span data-inspect-message></span>'
    document.body.append(inspector)
    const routeSelect=inspector.querySelector<HTMLSelectElement>('[data-inspect-route]')!
    const stepSelect=inspector.querySelector<HTMLSelectElement>('[data-inspect-step]')!
    routeSelect.innerHTML=benchRoutes.map(route=>'<option value="'+route.id+'">'+esc(route.shortName)+'</option>').join('')
    const inspectPlan=inspector.querySelector<HTMLSelectElement>('[data-inspect-plan]')!
    const updatePlans=()=>{
      const choices=routeSelect.value==='R1'?enzymeOptions:routeSelect.value==='chem-acid'?acidCases:explorationOptions(routeSelect.value as RouteId)
      inspectPlan.innerHTML='<option value="">默认方案</option>'+choices.map(item=>'<option value="'+item.id+'">'+esc(item.name)+'</option>').join('')
    }
    const updateSteps=()=>{const route=routeById(routeSelect.value,inspectPlan.value);stepSelect.innerHTML=route.steps.map((step,index)=>'<option value="'+index+'">'+(index+1)+' · '+esc(step.title)+'</option>').join('')}
    const play=inspector.querySelector<HTMLButtonElement>('[data-inspect-play]')!
    const message=inspector.querySelector<HTMLElement>('[data-inspect-message]')!
    play.addEventListener('click',async()=>{
      if(!scene)return
      if(scene.diagnostics().procedureRunning){scene.stopProcedure();return}
      if(s().complete){message.textContent='当前实验已完成';return}
      const version=taskVersion
      showBook('operate')
      play.textContent='暂停自动播放'
      message.textContent='正在播放当前步骤'
      try{
        const advanced=await scene.playInspectionStep(()=>prepareInspectionAnswers(s()))
        if(version!==taskVersion)return
        if(routeSelect.value===active)stepSelect.value=String(s().stepIndex)
        if(s().complete)showBook('results')
        message.textContent=advanced?'已到下一步':s().messageKind==='error'?s().message:'播放已暂停'
      }finally{play.textContent='自动完成本步 →'}
    },{signal:abort.signal})
    routeSelect.value=active;updatePlans();updateSteps()
    routeSelect.addEventListener('change',()=>{updatePlans();updateSteps()},{signal:abort.signal})
    inspectPlan.addEventListener('change',updateSteps,{signal:abort.signal})
    inspector.querySelector('[data-inspect-load]')!.addEventListener('click',()=>{
      try{
        const id=routeSelect.value as RouteId,index=Number(stepSelect.value)
        const prepared=buildInspectionSnapshot(id,index,id==='chem-acid'?{caseIds:inspectPlan.value?[inspectPlan.value]:undefined}:{planId:inspectPlan.value||undefined})
        taskVersion++;batchRunning=false;scene?.resetPresentation();scene?.rebuildOnNextSync()
        sessions[id]=prepared;active=id;tab='operate';renderNavigation();render();scene?.focusCurrent()
        inspector.querySelector<HTMLElement>('[data-inspect-message]')!.textContent='已载入独立快照'
      }catch(error){inspector.querySelector<HTMLElement>('[data-inspect-message]')!.textContent=String(error)}
    },{signal:abort.signal})
  }
  workTabs.addEventListener('click',event=>{
    const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-work-tab]')
    if(button?.dataset.workTab)showBook(button.dataset.workTab)
  },{signal:abort.signal})
  book.addEventListener('click',event=>{
    const target=event.target as HTMLElement
    const enlarged=target.closest<HTMLButtonElement>('[data-result-image]')
    if(enlarged?.dataset.resultImage){
      const dialog=document.createElement('dialog');dialog.className='result-lightbox'
      const close=document.createElement('button');close.type='button';close.textContent='关闭'
      const image=document.createElement('img');image.src=enlarged.dataset.resultImage;image.alt=enlarged.querySelector('img')?.alt??''
      dialog.append(close,image);document.body.append(dialog)
      close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>dialog.remove(),{once:true})
      dialog.showModal();return
    }
    if(target.closest('[data-return-operation]'))showBook('operate')
    if(target.closest('[data-save-report]')){
      const section=book.querySelector('.results-block')
      if(!section)return
      const logs=groupRead().length?groupRead():[[r().shortName,s()] as const]
      const body=section.outerHTML+logs.map(([label,group])=>'<h2>'+esc(caseLabel(label))+'</h2><ol>'+group.log.map(entry=>'<li>'+esc(entry.text)+'</li>').join('')+'</ol>').join('')
      const file=new Blob(['<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><title>'+esc(r().shortName)+'</title><style>body{max-width:820px;margin:32px auto;padding:0 16px;font:16px/1.7 system-ui;color:#163d33}th,td{border-bottom:1px solid #c7ded5;padding:8px 14px;text-align:left}figure{margin:16px 0}figure img,figure svg{max-width:100%}.result-bars li{display:grid;grid-template-columns:10em 1fr 8em;gap:8px;align-items:center}.result-bars li div{height:10px;background:#e3ece5}.result-bars i{display:block;height:100%;background:#26725f}</style><h1>'+esc(r().shortName)+'</h1>'+body+'</html>'],{type:'text/html;charset=utf-8'})
      const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download=r().shortName+' 实验报告.html';link.click()
      setTimeout(()=>URL.revokeObjectURL(url),1000)
    }
  },{signal:abort.signal})
  document.querySelector('#route-label')!.addEventListener('click',event=>{
    const courseKey=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-course-group]')?.dataset.courseGroup
    if(courseKey){switchCourseGroup(courseKey);return}
    const id=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-enz-group]')?.dataset.enzGroup
    if(id)selectGroup(id)
  },{signal:abort.signal})
  operationPanel.addEventListener('click',async event=>{
    if(scene?.zoneBrowsing)return
    if(batchRunning||scene?.diagnostics().procedureRunning)return
    const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-panel-action]');if(!button)return
    if(button.dataset.panelAction==='prepare-common'){await prepareCommon();return}
    if(course?.commonPreparationPending)return
    if(button.dataset.panelAction==='prepare-course-samples'){if(scene?.diagnostics().animating)return;try{void prepareCoursePeers().catch(error=>{s().message=String(error);s().messageKind='error';render()})}catch(error){s().message=String(error);s().messageKind='error';render()}return}
    if(button.dataset.panelAction==='begin-course-analysis'){beginCourseAnalysis();return}
    if(button.dataset.panelAction==='apply-current'){
      if(batchRunning||pendingComparisonSamples().length)return
      const want=instruction(s())
      if(want.kind==='panel'||want.kind==='adjust'||physical(s()).busyUntil)return
      if(dispatchPhysical(s(),{kind:want.kind,source:want.source,target:want.target}))sound(want.kind)
      save();render();return
    }
    if(button.dataset.panelAction==='course-peers'){
      if(scene?.diagnostics().animating||physical(s()).busyUntil)return
      void advanceComparisonSamples().catch(error=>{s().message=String(error);s().messageKind='error';render()})
      return
    }
    if(button.dataset.panelAction==='course-prep'){
      const target=coursePreparationTarget()
      if(!target)return
      try{
        const current=s(),originalEvents=physical(current).events.length
        const advanced=advanceProcedure(current,draft=>currentStep(draft).id===target)
        physical(advanced).events.slice(originalEvents).forEach(event=>{event.method='batch'})
        const summary=target==='r2-sample60'?'起始样品已单独取出并终止。':
          target==='r2-hplc'?'已取 240 min 样品并独立终止，各样品已分别制备为进样液。':'前面的配液已按本组方案完成。'
        advanced.message=summary+'请按当前提示继续。'
        advanced.log.push({kind:'action',text:summary})
        courseGroup()!.session=advanced
        scene?.resetPresentation()
      }catch(error){s().message=String(error);s().messageKind='error'}
      save();render();return
    }
    if(button.dataset.panelAction==='complete-course'){
      try{finishCourseBatch()}catch(error){s().message=error instanceof Error?error.message:'其余样品未完成。请重试。';s().messageKind='error';save();render()}
      return
    }
    if(button.dataset.panelAction==='return-course'){save();courseBridge?.retry();return}
    if(button.dataset.panelAction==='start-plan'){
      if(active==='chem-acid'&&(s().caseIds?.length===0||(s().caseIds?.length??0)>5)){s().message='每批请选择 1–5 个酸条件。';s().messageKind='error';render();return}
      if(active==='R1'&&!inspectMode&&!embedConfig.enabled&&!batches.R1){
        const ids=enzymeDoses
        if(!ids.length){s().message='请至少选择一个条件。';s().messageKind='error';render();return}
        batches.R1={mode:enzymeMode,active:ids[0],groups:Object.fromEntries(ids.map(id=>[id,{...createRouteSession('R1'),planId:id}]))}
      }
      if((active==='R2'||active==='R3')&&!inspectMode&&!embedConfig.enabled&&!activeBatch()&&extraCases.length){
        const ids=[s().planId??'feed-8',...extraCases]
        batches[active]={mode:'comparison',active:ids[0],groups:Object.fromEntries(ids.map(id=>[id,{...createRouteSession(active),planId:id}]))}
        extraCases=[]
      }
      dispatchPhysical(s(),{kind:'tap',source:'notebook'});save();render();return
    }
    if(button.dataset.panelAction==='prepare-peers'){
      const batch=activeBatch()
      const checkpointId=currentStep(s()).id
      if(!batch||!['r1-mix','r3-place'].includes(checkpointId))return
      const prepared:Record<string,RouteSession>={}
      for(const [id,group] of groupRead())if(!group.started){
        const mix=routeById(active,id).steps.findIndex(step=>step.id===checkpointId)
        const draft=buildInspectionSnapshot(active,mix,{planId:id})
        draft.log.pop()
        draft.log.forEach(entry=>{entry.text='批量模拟 · '+entry.text})
        physical(draft).events.forEach(event=>{event.method='batch'})
        draft.log.push({kind:'action',text:'批量模拟 · 已按该组方案配液'})
        prepared[id]=draft
      }
      Object.assign(batch.groups,prepared);save();render();return
    }
    if(button.dataset.panelAction==='complete-report'){
      dispatchPhysical(s(),{kind:'tap',source:'notebook'});save();render()
      const remaining=groupRead().find(([,group])=>!group.complete)
      if(remaining)selectGroup(remaining[0])
      else showBook('results')
      return
    }
    if(button.dataset.panelAction==='open-results'){showBook('results');return}
    if(button.dataset.panelAction==='procedure'||button.dataset.panelAction==='batch'){
      const original=s(),draft=structuredClone(original)
      if(!skipRepeatedProcedure(draft)){render();return}
      if(course&&active==='chem-acid'){
        const before=physical(original),after=physical(draft),views=courseSceneSamples()
        const actions:CourseBatchAction[]=[]
        for(const view of views){
          const id=view.physicalId;if(!id)continue
          const from=before.volumes[id]??0,to=after.volumes[id]??0
          if(to>from&&view.role==='reaction'){
            const rutin=from<1000?1000-from:0
            if(rutin)actions.push({id:view.id,label:view.label+' · 加入芦丁储液',kind:'transfer',source:'reagent:acid-rutin',tool:'P5',from,to:from+rutin})
            const acid=conditionFor(courseTask!,course!.plan.groups.find(item=>item.sampleId===view.owner)!.conditionId)!
            const acidVolume=parseFloat(acid.label)/10*5000
            const start=from+rutin
            if(start<1000+acidVolume)actions.push({id:view.id,label:view.label+' · 加入本组预稀释酸液',kind:'transfer',sourceViewId:view.owner+':stock',tool:'P5',from:start,to:1000+acidVolume})
            if(to>1000+acidVolume)actions.push({id:view.id,label:view.label+' · 补水至 5 mL',kind:'transfer',source:'reagent:water',tool:'P5',from:Math.max(start,1000+acidVolume),to})
          }else if(to>from&&view.role==='vial'){
            const source=views.find(candidate=>candidate.owner===view.owner&&candidate.role==='sample')
            actions.push({id:view.id,label:view.label+' · 使用独立洁净滤器',kind:'filter',sourceViewId:source?.id,from,to,
              sourceFrom:source?before.volumes[source.physicalId!]??0:0,sourceTo:source?after.volumes[source.physicalId!]??0:0})
          }else if(before.locations[id]!==after.locations[id]){
            const position=scene?.positionForCourseLocation(view.id,after.locations[id])
            actions.push({id:view.id,label:view.label+' · 移入对应位置',kind:'move',location:after.locations[id]??'rack',toPosition:position,from,to})
          }
        }
        batchRunning=true
        operationPanel.querySelectorAll('button').forEach(button=>button.disabled=true)
        try{await scene?.playCourseBatch(actions,currentStep(original).title);Object.assign(original,draft)}
        finally{batchRunning=false;save();render()}
      }else {Object.assign(original,draft);scene?.resetPresentation();save();render();scene?.skipAnimation()}
      return
    }
    if(scene?.diagnostics().animating)return
    if(button.dataset.panelAction==='recover-step'){scene?.resetPresentation();recover(s());save();render();return}
    const want=instruction(s());if(button.dataset.panelAction==='confirm-number'){dispatchPhysical(s(),{kind:'tap',source:want.source});save();render();return}if(want.kind!=='panel')return
    scene?.preparePanelAction(want.source)
    const acidBefore=active==='chem-acid'&&['acid-prime','acid-top-up'].includes(want.source)?structuredClone(physical(s()).volumes):null
    const accepted=dispatchPhysical(s(),{kind:'panel',source:want.source})
    if(accepted&&(want.source==='boat'&&want.target==='reaction'||active==='chem-synthesis'&&/a-workup:(layers|resin-filter|celite|evaporate|concentrate)|a-protect-dry/.test(want.source)||active!=='chem-acid'&&want.source.startsWith('syringe-fill:')))scene?.playPanelAction(want.source==='boat'?'add-substrate':want.source)
    save();render()
    if(accepted&&acidBefore&&course){
      const item=course.plan.groups.find(item=>courseGroup()!.conditionIds.includes(item.conditionId))!,id='chem:tube:'+item.conditionId
      batchRunning=true
      try{await scene?.playCourseBatch([{id:item.sampleId+':reaction',label:item.sampleId+' · '+(want.source==='acid-prime'?'加入本组预稀释酸液':'补水至 5 mL'),kind:'transfer',sourceViewId:want.source==='acid-prime'?item.sampleId+':stock':undefined,source:want.source==='acid-top-up'?'reagent:water':undefined,tool:'P5',from:acidBefore[id]??0,to:physical(s()).volumes[id]??0}],want.text)}finally{batchRunning=false;render()}
    }
    if(accepted&&(want.source==='clock'||want.source==='chem-time'))scene?.skipAnimation()
  },{signal:abort.signal})
  operationPanel.addEventListener('input',event=>{
    if(scene?.zoneBrowsing)return
    const input=event.target as HTMLInputElement
    if(input.hasAttribute('data-extra-case'))extraCases=[...operationPanel.querySelectorAll<HTMLInputElement>('[data-extra-case]:checked')].map(box=>box.dataset.extraCase!)
    else if(input.hasAttribute('data-enz-mode')){enzymeMode=input.value;enzymeDoses=peiChoices.filter(item=>item.family===enzymeMode&&(enzymeMode==='control'||item.id==='dose-120')).map(item=>item.id);render()}
    else if(input.hasAttribute('data-enz-dose'))enzymeDoses=[...operationPanel.querySelectorAll<HTMLInputElement>('[data-enz-dose]:checked')].map(box=>box.dataset.enzDose!)
    else if(input.hasAttribute('data-blank-choice')){s().planId=input.checked?'enzyme-blank':undefined;scene?.sync(r(),s())}
    else if(input.hasAttribute('data-acid-case')){
      s().caseIds=[...operationPanel.querySelectorAll<HTMLInputElement>('[data-acid-case]:checked')].map(box=>box.dataset.acidCase!)
    }else if(input.hasAttribute('data-plan-choice')){s().planId=input.value||undefined;extraCases=[];render()}
    else if(input.dataset.setting)s().settingText[input.dataset.setting]=input.value
    else if(input.hasAttribute('data-number-value')){
      if(currentStep(s()).kind==='transfer')s().volumeText=input.value
      else if(currentStep(s()).kind==='mass')s().massText=input.value
      else physical(s()).fields[instruction(s()).source]=Number(input.value)
      scene?.sync(r(),s())
    }
    save()
  },{signal:abort.signal})
  guide.addEventListener('click',event=>{
    if((event.target as HTMLElement).closest('[data-principle]')){showReactionPrinciple(active,s().planId,!!physical(s()).processed['chem:a:identified']);return}
    if((event.target as HTMLElement).closest('[data-guide-details]')){guideExpanded=!guideExpanded;detailedPractice=guideExpanded;save();guide.classList.toggle('expanded',guideExpanded);const content=guide.querySelector<HTMLElement>('.guide-details');if(content)content.hidden=!guideExpanded;const toggle=guide.querySelector<HTMLElement>('[data-guide-details]')!;toggle.setAttribute('aria-expanded',String(guideExpanded));toggle.textContent=guideExpanded?'收起详细操作':'查看详细操作';if(course?.commonPreparationPending)scene?.focusCourseSamples();else scene?.focusCurrent();return}
    const playback=(event.target as HTMLElement).closest<HTMLElement>('[data-playback]')?.dataset.playback
    if(playback==='skip'){skipCurrentPresentation();return}
    if(playback==='stop'){scene?.stopProcedure();return}
    const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-recover]')
    if(!button||batchRunning)return
    scene?.resetPresentation()
    recover(s(),button.dataset.recover==='previous');save();render();scene?.focusCurrent()
  },{signal:abort.signal})
  function openZone(id:string){
    scene?.focusZone(id)
    bridge?.zone(id)
  }
  function saveAndExit(){
    save()
    if(saveOK){bridge?.exit();courseBridge?.exit()}
    else{render();courseBridge?.exitBlocked()}
  }
  function setNavOpen(open:boolean){
    rail.classList.toggle('rail-closed',!open);navToggle.setAttribute('aria-expanded',String(open));if(!scene?.zoneBrowsing)scene?.focusCurrent()
  }
  setNavOpen(!matchMedia('(max-width: 600px)').matches)
  navToggle.addEventListener('click',()=>setNavOpen(rail.classList.contains('rail-closed')),{signal:abort.signal})
  panels.addEventListener('click',event=>{
    const button=(event.target as HTMLElement).closest<HTMLButtonElement>('button');if(!button)return
    if(button.hasAttribute('data-exit-host')){saveAndExit();return}
    if(button.hasAttribute('data-restart')){
      if(window.confirm('重新开始「'+r().shortName+'」？'))restartRoute(active)
      return
    }
    if(button.dataset.zone){openZone(button.dataset.zone);return}
    const id=button.dataset.route as RouteId|undefined
    if(id){
      selectRoute(id)
      if(matchMedia('(max-width: 600px)').matches)setNavOpen(false)
    }
  },{signal:abort.signal})
  window.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||(event.target as HTMLElement).matches('input,select,textarea'))return
    if(document.querySelector('dialog[open]'))return
    if(event.key==='Escape'){showBook('operate');scene?.cancelInteraction();return}
    if(event.key.toLowerCase()==='n'){showBook(tab==='record'?'operate':'record');return}
    if(tab!=='operate')return
    if(event.key.toLowerCase()==='f')scene?.focusCurrent()
    if(event.key==='0')scene?.overview()
  },{signal:abort.signal})
  function refocusAfterResize(){
    if(scene?.zoneBrowsing)return
    if(course?.commonPreparationPending)scene?.focusCourseSamples(true)
    else scene?.focusCurrent()
  }
  window.addEventListener('resize',refocusAfterResize,{signal:abort.signal})
  window.addEventListener('pagehide',save,{signal:abort.signal})
  const ticker=setInterval(()=>{
    if(tickPhysical(s())){save();render()}
    const d=scene?.diagnostics()
    for(const button of operationPanel.querySelectorAll<HTMLButtonElement>('[data-panel-action=course-peers],[data-panel-action=prepare-course-samples]'))button.disabled=batchRunning||!!d?.animating||!!physical(s()).busyUntil
    const controls=document.querySelector<HTMLElement>('#playback-controls')
    if(!controls)return
    const skip=controls.querySelector<HTMLButtonElement>('[data-playback="skip"]')!
    skip.disabled=!(d?.animating||d?.moving||physical(s()).busyUntil)
    skip.textContent=physical(s()).busyUntil?'跳过本次等待':d?.animating?'跳过动画':d?.moving?'跳过切换':'跳过动画'
    controls.querySelector<HTMLElement>('[data-playback="stop"]')!.hidden=!d?.procedureRunning&&!d?.batching
  },150)
  Object.defineProperty(window,'studentLabDebug',{configurable:true,value:Object.freeze({
    getSnapshot:()=>structuredClone(s()),getCourse:()=>course?structuredClone(course):null,getRoute:r,getInstruction:()=>instruction(s()),getSceneDiagnostics:()=>scene?.diagnostics(),getMotionDiagnostics:()=>scene?.motionDiagnostics(),
  })})
  // 嵌入模式自动开始当前路线，宿主平台不再重复引导“点击开始”。
  if(embedConfig.enabled&&!courseMode&&!s().started){dispatchPhysical(s(),{kind:'tap',source:'notebook'});save()}
  const initialModule=modules.find(item=>item.routes.some(entry=>entry.id===active))
  if(initialModule)lastRoute[initialModule.id]=active
  renderNavigation();render()
  return {dispose(){clearInterval(ticker);courseBridge?.dispose();abort.abort();void audio?.close();scene?.dispose();Object.defineProperty(window,'studentLabDebug',{value:undefined,configurable:true})}}
}
