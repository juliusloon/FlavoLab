import type { OverlayInsets } from './hudLayout.ts'

type State={revision:number;saved:boolean;[key:string]:unknown}
type Hooks={
  load(data:unknown):void
  state():State|null
  complete():Record<string,unknown>|null
  acknowledge(id:string):void
  acknowledged():boolean
  catalogVersion:string
  routes:string[]
  navigation?: { zone(id: string): void; exit(): void }
  layout?(insets: OverlayInsets): void
}
export function createCourseBridge(runId:string,hooks:Hooks){
  const abort=new AbortController()
  const origin=location.origin
  let loaded=false,lastRevision=-1,completeSent=false
  function post(type:string,payload:Record<string,unknown>={}){
    if(parent!==window)parent.postMessage({source:'fgl-lab3d',version:3,type,runId,...payload},origin)
  }
  function ready(){
    post('fgl:ready',{catalogVersion:hooks.catalogVersion,routes:hooks.routes,...(hooks.navigation?{hostNavigation:true}:{})})
  }
  function notify(){
    if(!loaded)return
    const state=hooks.state()
    if(!state)return
    if(state.revision!==lastRevision){lastRevision=state.revision;post('fgl:progress',state)}
    if(completeSent||hooks.acknowledged())return
    const result=hooks.complete()
    if(result){completeSent=true;post('fgl:complete',result)}
  }
  window.addEventListener('message',event=>{
    if(parent===window||event.source!==parent||event.origin!==origin)return
    const data=event.data
    if(!data||data.source!=='fgl-host'||data.version!==3||data.runId!==runId)return
    try{
      if(data.type==='fgl:request-ready'){
        ready()
      }else if(data.type==='fgl:layout'&&data.insets){
        const {top,bottom,left}=data.insets
        if([top,bottom,left].every(value=>Number.isFinite(value)&&value>=0))hooks.layout?.({top,bottom,left})
      }else if(data.type==='fgl:load-run'){
        hooks.load(data)
        loaded=true
        completeSent=false
        post('fgl:run-loaded',hooks.state()??{})
        notify()
      }else if(data.type==='fgl:zone'&&loaded&&['prep','reaction','analysis'].includes(data.zone)){
        hooks.navigation?.zone(data.zone)
      }else if(data.type==='fgl:save-and-exit'&&loaded){
        hooks.navigation?.exit()
      }else if(data.type==='fgl:saved'&&loaded&&typeof data.completionId==='string')hooks.acknowledge(data.completionId)
    }catch(error){
      post('fgl:error',{message:error instanceof Error?error.message:'无法读取本轮方案。'})
    }
  },{signal:abort.signal})
  queueMicrotask(ready)
  return {
    notify,
    exitBlocked: () => post('fgl:exit-blocked'),
    exit: () => post('fgl:exit', hooks.state() ?? {}),
    retry() {
      completeSent = false
      notify()
      if (hooks.acknowledged()) post('fgl:exit', { completed: true })
    },
    dispose: () => abort.abort(),
  }
}
