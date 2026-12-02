import {transferToolLabel} from './transferPreparation.ts'
import type {GuideState} from '../teaching/steps.ts'
import type {InSceneIntent,InSceneView,SceneCommand} from './inSceneTypes.ts'
import type {PresentedControl} from './presentationPort.ts'
import {guideDisabledReason,guideVolumeText,presentedControlLabel} from '../ui/language.ts'

/** One render-independent list for 3D hit targets and equivalent text buttons. */
export function getPresentedControls(view:InSceneView,page=0):PresentedControl[]{
 if(!view.enabled)return[]
 const result:PresentedControl[]=[],editing=['assembling','configuring'].includes(view.phase)
 const command=(command:SceneCommand,extra:Partial<Extract<InSceneIntent,{kind:'command'}>>={}):InSceneIntent=>({kind:'command',command,...extra,contextKey:view.contextKey})
 function add(id:string,label:string,ownerId:string,intent:InSceneIntent,enabled=true,reason='请先完成当前任务的准备事项。'){
  const name=intent.kind==='command'?intent.command:intent.kind
  const availability=intent.kind==='drop'||intent.kind==='page'?undefined:view.controlAvailability?.[name as SceneCommand|'volume'|'temperature'|'ph'|'rpm']
  const choice=intent.kind==='volume'?view.volumeChoices?.find(c=>c.volumeUl===intent.value):undefined
  const allowed=enabled&&(availability?.enabled??true)&&(choice?.enabled??true)
  const disabledReason=allowed?undefined:guideDisabledReason(availability?.enabled===false?availability.reason:choice?.enabled===false?choice.reason:reason)
  result.push({id,label:presentedControlLabel(id,label),ownerId,intent,enabled:allowed,reason:disabledReason,disabledReason,emphasized:view.guidance?.smallStepId===name})
 }
 add('temperature-plus','温度＋','equipment',{kind:'temperature',value:view.temperatureC+1,contextKey:view.contextKey},editing&&view.temperatureC<100,'请在配制阶段调整温度，范围为10–100°C。')
 add('temperature-minus','温度−','equipment',{kind:'temperature',value:view.temperatureC-1,contextKey:view.contextKey},editing&&view.temperatureC>10,'请在配制阶段调整温度，范围为10–100°C。')
 add('device-reference','选择文献设定','equipment',command('reference'),editing)
 add('device-save','确认设备设定','equipment',command('commit'),editing&&view.placed,'请先完成加样与混匀，再将容器放入设备。')
 add('device-start','启动恒温设备','equipment',command('start'),view.phase==='ready','请先通过各组启动审核。')
 add('device-pause','暂停／继续实验','equipment',command('pause'),view.phase==='running','请先完成准备并启动实验。')
 if(view.routeMode==='R3_fermenter')for(const kind of ['ph','rpm'] as const)for(const direction of [-1,1]){
  const value=(kind==='ph'?view.ph??6.5:view.rpm??300)+direction*(kind==='ph'?.1:25)
  add('equivalent-'+kind+'-'+direction,(kind==='ph'?'pH':'转速')+(direction>0?'＋':'−'),'equipment',{kind,value,contextKey:view.contextKey},editing&&value>=(kind==='ph'?6:100)&&value<=(kind==='ph'?8:1200),'请在配制阶段核对设备的可调范围。')
 }
 add('hplc-inject','进样并核对分析资格','hplc',command('inject'),view.samples.some(s=>s.id===view.selectedSampleId&&s.location==='hplc'),'请先按编号交接处理完成的样品。')
 for(let i=0;i<3;i++){const id='R3_peristaltic_pump_'+i;add('pump-'+i,'启动蠕动泵','feed-system',command('pump',{pumpId:id}),view.duePumpId===id,'当前没有与此泵及本组对应的到期补料任务。')}
 if(editing){
  const owner=view.selectedEntity==='tip-box'?'tip-box':'pipette'
  if((view.preparation?.tool??'micropipette')==='micropipette')add('pipette-tip',view.tipAttached?'更换枪头':'装枪头',owner,{kind:'tip',command:view.tipAttached?'replace':'attach',contextKey:view.contextKey},!view.pending,'请先排液或弃液，再更换枪头。')
  const choices=(view.volumeChoices??view.volumes.map(volumeUl=>({volumeUl,enabled:true,reason:''}))).filter(c=>c.enabled).map(c=>c.volumeUl)
  const index=choices.indexOf(view.volumeUl??-1)
  if(choices.length)for(const direction of [-1,1])add('pipette-range-'+(direction>0?'up':'down'),direction>0?'量程＋':'量程−','pipette',{kind:'volume',value:choices[(index+direction+choices.length)%choices.length],contextKey:view.contextKey},!view.pending,'已吸液，请先排液或弃液。')
 }
 if(editing&&view.preparation){
  const ids=[...new Set(['reaction',...(view.selectedLotId?['reagent:'+view.selectedLotId]:[])])]
  for(const entityId of ids){
   const open=view.preparation.openEntityIds.includes(entityId),label=entityId==='reaction'?'反应容器':'试剂'
   add('cap-'+entityId,entityId==='reaction'&&view.routeMode==='R3_fermenter'?(open?'断开':'连接')+'教学加液口':(open?'关闭':'打开')+label+'盖',entityId,{kind:'handling',command:open?'close':'open',entityId,contextKey:view.contextKey})
  }
  add('tool-current',transferToolLabel(view.preparation.tool),'pipette',{kind:'tool',tool:view.preparation.tool,contextKey:view.contextKey},!view.pending,'请先排液或弃液，再更换工具。')
 }
 const selected=view.selectedEntity
 if(editing&&(selected==='pipette'||selected.startsWith('reagent:'))){
  const choices=view.volumeChoices??view.volumes.map(volumeUl=>({volumeUl,enabled:true,reason:''}))
  for(const c of choices)add('model-volume-'+c.volumeUl,c.volumeUl+' μL',selected,{kind:'volume',value:c.volumeUl,contextKey:view.contextKey},c.enabled&&!view.pending,c.reason||'请先排液或弃液。')
 }
 const popup=(id:string,label:string,intent:InSceneIntent,enabled=true,reason?:string)=>add('popup-'+id,label,selected,intent,enabled,reason)
 if(selected==='pipette')add('pipette-volume-editor','设置移液量','pipette',{kind:'page',value:0,contextKey:view.contextKey},editing&&!view.pending,'请先排液或弃液。')
 if(selected==='pipette'){
  popup('pipette-aspirate',view.volumeUl===null?'先选择量程':'吸液 '+guideVolumeText(view.volumeUl),command('aspirate'),editing&&!view.pending&&view.volumeUl!==null,view.pending?'已吸液，请先排液或弃液。':'请先为当前试剂选择量程。')
  popup('pipette-dispense','排液入反应管',command('dispense'),editing&&view.pending,'请先选择量程并吸液。')
  popup('pipette-discard','弃液（不扣库存）',command('discard'),view.pending,'移液器尚无待排液操作。')
 }else if(selected.startsWith('reagent:')){
  if(view.routeMode.startsWith('R1_')&&view.guidance?.smallStepId==='retrieve'&&!view.retrievedLotIds.includes(selected.slice(8)))popup('source-retrieve','从冰盒取用',command('retrieve',{lotId:selected.slice(8)}),editing)
  if(view.dueEventLotId===selected.slice(8))popup('source-event','执行到期计划',command('event',{lotId:selected.slice(8)}))
  popup('source-aspirate',view.volumeUl===null?'先选择量程':'吸液 '+guideVolumeText(view.volumeUl),command('aspirate',{lotId:selected.slice(8)}),editing&&!view.pending&&view.volumeUl!==null,view.pending?'已吸液，请先排液或弃液。':'请先为当前试剂选择量程。')
 }else if(selected==='reaction'){
  if(editing){
   popup('reaction-mix','混匀',command('mix'))
   popup('reaction-place','放入当前设备',command('place'))
   popup('reaction-audit','检查启动',command('audit'))
   if(view.routeMode==='R2_hydrolysis'){popup('scheme-5','5%方案',command('scheme',{percent:5}));popup('scheme-05','0.5%方案',command('scheme',{percent:.5}))}
  }
  if(view.phase==='running'){
   for(const volumeUl of [10,20,100])popup('collect-'+volumeUl,'取样 '+guideVolumeText(volumeUl),command('sample',{volumeUl}))
   if(view.dueEventType==='sample'||view.dueEventType==='endpoint')popup('execute-event','执行到期计划',command('event'))
   popup('finish-run','记录反应结束',command('finish'))
  }
 }else if(selected==='equipment'&&view.routeMode==='R3_fermenter')popup('fixed-place','确认装配就位',command('place'),editing&&!view.placed)
 else if(selected==='inoculation')popup('record-inoculation','记录本组接种',command('inoculate'),editing)
 const sample=selected.startsWith('sample:')?view.samples.find(s=>'sample:'+s.id===selected):null
 if(sample){
  if(sample.status==='collected')popup('sample-quench','开始终止',command('quench',{sampleId:sample.id}))
  if(sample.status==='quenching'){
   popup('sample-speed','处理120倍速',command('sample_speed',{sampleId:sample.id}))
   popup('sample-pause','暂停／继续',command('sample_pause',{sampleId:sample.id}))
   popup('sample-complete','确认终止完成',command('complete_quench',{sampleId:sample.id}),sample.quenchDurationMs!==null&&sample.quenchElapsedMs>=sample.quenchDurationMs,'请等待样品终止处理计时完成。')
  }
  if(['quenched','processing'].includes(sample.status)&&sample.nextStep)popup('process-next','记录'+({extraction:'提取',freeze_dry:'冻干',methanol_reconstitution:'甲醇复溶',filter_0_45um:'0.45μm过滤',custom_processing:'前处理'})[sample.nextStep],command('process',{sampleId:sample.id,stepType:sample.nextStep}))
  if(sample.location==='hplc')popup('sample-inject','进样并核对分析资格',command('inject',{sampleId:sample.id}))
 }
 // Keep page in the presentation API so native and text refreshes share the same context.
 void page
 return result
}

/** The task card resolves the same command and guard as the model control. */
export function presentGuideControls(guide:GuideState,view:InSceneView):GuideState{
 const action=guide.primaryAction
 if(!action||!view.enabled)return guide
 const commands:Record<string,SceneCommand>={equipment:'commit',review:'audit',start:'start',mix:'mix',inoculate:'inoculate'}
 const name=action.intent.kind==='scene'?action.intent.intent.command:action.intent.kind==='hud'?commands[action.intent.command]:undefined
 const control=getPresentedControls(view).find(c=>c.intent.kind==='command'&&c.intent.command===name)
 if(!control||control.intent.kind!=='command')return guide
 return {...guide,primaryAction:{...action,label:control.label,enabled:action.enabled&&control.enabled,disabledReason:!control.enabled?control.reason:action.disabledReason,intent:{kind:'scene',intent:control.intent}}}
}

/** Only called from a classified body click, never a drag/control/selection notification. */
export function pipetteBodyPickIntent(_view:InSceneView,_guided:boolean):Extract<InSceneIntent,{kind:'tip'}>|null{
 // A body click selects apparatus; only its explicit cap/tip/control action changes preparation.
 return null
}
