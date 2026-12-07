import type {SceneOutcome} from './inSceneTypes.ts'
import type {OperationBinding,OperationPlan,PlannedAction,DemoRequest} from './choreographyTypes.ts'
import type {DeepReadonly,LabSnapshot} from '../lab/types.ts'
export type OperationMode='manual'|'auto'
export type PlaybackStatus='idle'|'running'|'waiting'|'demo'|'completed'|'stopped'|'blocked'
export interface PlaybackSnapshot {mode:OperationMode;status:PlaybackStatus;speed:1|2;index:number;total:number;label:string;message:string}
export function aborted(){
 const error=new Error('操作已停止')
 error.name='AbortError'
 return error
}
export function delayAction(ms:number,signal:AbortSignal):Promise<void>{
 return new Promise((resolve,reject)=>{
  if(signal.aborted){
   reject(aborted())
   return
  }
  const abort=()=>{
   clearTimeout(timer)
   signal.removeEventListener('abort',abort)
   reject(aborted())
  }
  const timer=setTimeout(()=>{
   signal.removeEventListener('abort',abort)
   resolve()
  },ms)
  signal.addEventListener('abort',abort,{once:true})
 })
}
export function historySinceReset(s:DeepReadonly<LabSnapshot>,runId:string){
 const resetIndex=s.operationHistory.findLastIndex(o=>o.action.runId===runId&&o.action.type==='run.reset')
 return s.operationHistory.slice(resetIndex+1)
}
/** 仅负责顺序编排。perform 端口与手动操作共用同一意图通道；演示绝不调用它。 */
export function createOperationOrchestrator(options:{
 binding():OperationBinding
 perform(action:Exclude<PlannedAction,{kind:'wait_sample'}>):SceneOutcome
 sampleReady(sampleId:string):boolean
 waitVisual(signal:AbortSignal):Promise<void>
 demo(request:DemoRequest,signal:AbortSignal):Promise<void>
 cancelVisual():void
 setVisualSpeed(speed:1|2):void
 onChange():void
 onReject(message:string,ruleId?:string):void
 pause?(ms:number,signal:AbortSignal):Promise<void>
}){
 let state:PlaybackSnapshot={mode:'manual',status:'idle',speed:1,index:0,total:0,label:'',message:''}
 let active:AbortController|null=null
 let expected:OperationBinding|null=null
 let own=false
 let disposed=false
 const busy=()=>!!active
 const notify=()=>{if(!disposed)options.onChange()}
 const pause=options.pause??delayAction
 function stop(message='已停止后续动作；已接受的操作保留。'){
  if(!active)return
  const old=active
  active=null
  expected=null
  old.abort()
  options.cancelVisual()
  options.setVisualSpeed(1)
  state={...state,status:'stopped',message}
  notify()
 }
 function observe(){
  if(!active||!expected)return
  const next=options.binding()
  if(own){
   expected=next
   return
  }
  if(next.scope!==expected.scope||next.stage!==expected.stage)stop('实验、组别、方案或步骤已切换，后续动作已停止。')
 }
 async function start(plan:OperationPlan,demo=false):Promise<boolean>{
  if(disposed||busy())return false
  if(!demo&&(plan.blockedReason||!plan.actions.length)){
   state={...state,status:'blocked',message:plan.blockedReason??'当前没有可自动执行的动作。'}
   options.onReject(state.message)
   notify()
   return false
  }
  const current=options.binding()
  if(current.scope!==plan.binding.scope||current.stage!==plan.binding.stage){
   options.onReject('当前任务已更新，请重新选择自动动作。')
   return false
  }
  const controller=new AbortController()
  active=controller
  expected=current
  state={...state,status:demo?'demo':'running',index:0,total:demo?1:plan.actions.length,label:demo?plan.demo.label:plan.label,message:demo?'动作演示·不计入实验':''}
  options.setVisualSpeed(state.speed)
  notify()
  const ensure=()=>{
   observe()
   if(controller.signal.aborted||active!==controller)throw aborted()
  }
  try{
   if(demo){
    await options.demo(plan.demo,controller.signal)
    ensure()
    state={...state,index:1}
   }
   else for(const [index,action]of plan.actions.entries()){
    ensure()
    state={...state,index,status:action.kind==='wait_sample'?'waiting':'running',label:action.label,message:action.kind==='wait_sample'?'等待实际处理计时；停止后可手动核对计时设置。':''}
    notify()
    if(action.kind==='wait_sample'){
     while(!options.sampleReady(action.sampleId)){
      ensure()
      await pause(200,controller.signal)
     }
    }else{
     let result:SceneOutcome
     own=true
     try{
      result=options.perform(action)
      expected=options.binding()
     }finally{own=false}
     if(!result.accepted){
      state={...state,status:'blocked',message:result.message}
      options.onReject(result.message,result.ruleIds[0])
      notify()
      return false
     }
     ensure()
     await options.waitVisual(controller.signal)
    }
    ensure()
    state={...state,index:index+1}
    notify()
    await pause(250/state.speed,controller.signal)
   }
   ensure()
   state={...state,status:'completed',message:demo?'演示已结束，未计入实验。':'辅助动作已结束；实验进度以成功操作记录为准。'}
   notify()
   return true
  }catch(error){
   if(!controller.signal.aborted){
    state={...state,status:'blocked',message:error instanceof Error?error.message:'动作未完成，请停止后手动核对。'}
    options.onReject(state.message)
    notify()
   }
   return false
  }finally{
   if(active===controller){
    active=null
    expected=null
    options.cancelVisual()
    options.setVisualSpeed(1)
    notify()
   }
  }
 }
 return{
  start,observe,stop,isBusy:busy,getSnapshot:()=>({...state}),
  setMode(mode:OperationMode){
   stop()
   state={...state,mode}
   notify()
  },
  setSpeed(speed:1|2){
   state={...state,speed}
   if(active)options.setVisualSpeed(speed)
   notify()
  },
  dispose(){
   stop()
   disposed=true
  },
 }
}
