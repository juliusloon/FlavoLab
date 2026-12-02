import {getInteractionDiagnostics} from './interaction/interactionDiagnostics.ts'
import {getLiquidDiagnostics} from './scene/liquidDiagnostics.ts'
// Application composition only. Scene geometry and camera ownership stay in main.ts.
import type { SceneAdapter } from './lab/sceneAdapter.ts'
import type { WorkbenchContext, ReagentLot } from './lab/types.ts'
import { createLabStore } from './lab/store.ts'
import { createTeachingReagentLots } from './lab/reagents.ts'
import { createTimelineScheduler } from './lab/timelineScheduler.ts'
import { readLocalLab, createLocalPersistence, type LocalStoragePort } from './lab/localPersistence.ts'
import { mountPracticalHud } from './ui/practicalHud.ts'

export function createLabApplication(sceneAdapter:SceneAdapter, viewport:HTMLElement = document.createElement('main')){
  let storage:LocalStoragePort|null=null
  try{storage=window.localStorage}catch{/* Browser policies can deny storage; downloads still work. */}
  const saved=readLocalLab(storage)
  const store=createLabStore(saved.restored?.accepted?{initialState:saved.raw}:{reagentLots:createTeachingReagentLots()})
  if(!store.getSnapshot().runs.length)store.createRun('R1_standard')
  let context:WorkbenchContext|null=saved.restored?.context??null
  const persistence=createLocalPersistence({store,storage,getContext:()=>context,initialStatus:saved.status})
  const workbench=mountPracticalHud({
    viewport,
    store,sceneAdapter,reagentLots:structuredClone(store.getSnapshot().reagentLots) as ReagentLot[],
    initialContext:context,persistence,onContextChange(next){context=next;persistence.scheduleSave()},
  })
  const scheduler=createTimelineScheduler(store,()=>performance.now())
  const timer=window.setInterval(()=>scheduler.tick(),100)
  const visibility=()=>scheduler.setBackgroundHidden(document.hidden)
  document.addEventListener('visibilitychange',visibility)
  visibility()
  const labDebug=Object.freeze({getInteractionDiagnostics,getSnapshot:()=>store.getSnapshot(),getLiquidDiagnostics:(containerId:string)=>getLiquidDiagnostics(containerId,store.getSnapshot())})
  if(import.meta.env.DEV)Object.defineProperty(window,'labDebug',{value:labDebug,writable:false,configurable:true})
  let disposed=false
  return{
    dispose(){
      if(disposed)return
      disposed=true
      // Flush visible monotonic time before saving. Restore always pauses instead
      // of charging the wall time between this flush and the next page load.
      scheduler.tick()
      persistence.saveNow()
      window.clearInterval(timer);document.removeEventListener('visibilitychange',visibility)
      scheduler.dispose();persistence.dispose();workbench.dispose()
      if(window.labDebug===labDebug)Reflect.deleteProperty(window,'labDebug')
    },
  }
}
