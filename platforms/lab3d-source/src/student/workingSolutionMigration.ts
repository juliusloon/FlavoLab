import type {RouteSession} from './types.ts'
import type {Physical} from './direct.ts'
type Saved=RouteSession&{physical?:Physical;checkpoints?:Array<{step:string;state:RouteSession}>;legacyRecipeAudits?:unknown[]}
/** Preserve the old neat-DMSO record. Only an unfinished differing transfer is
 * restored to its starting material balance before the new working solution. */
export function upgradeDmsoWorkingSolution(session:RouteSession){
 const s=session as Saved
 if(s.routeId!=='R1'||s.planId!=='dmso-1'||!s.started)return
 if(s.complete||s.stepIndex>2){s.legacyDmsoRecipe=true;return}
 if(s.stepIndex!==2)return
 const log=[...s.log],history=s.checkpoints,audits=[...(s.legacyRecipeAudits??[]),structuredClone({step:s.stepIndex,volume:s.volumeText,physical:s.physical,log:s.log})]
 const checkpoint=history?.findLast(c=>c.step==='r1-dmso-variation')
 if(checkpoint){Object.assign(s,structuredClone(checkpoint.state));s.checkpoints=history}
 else if(s.physical){
  const p=s.physical,transfers=(p.transfers??[]).filter(t=>t.step==='r1-dmso-variation')
  for(const t of transfers){p.volumes[t.source]=(p.volumes[t.source]??0)+t.volume;p.volumes[t.target]=(p.volumes[t.target]??0)-t.volume}
  if(s.aspirated&&!s.cycleDispensed)p.volumes['reagent:dmso']=(p.volumes['reagent:dmso']??99999)+Number(s.volumeText||1)
  p.transfers=(p.transfers??[]).filter(t=>t.step!=='r1-dmso-variation');p.events=p.events.filter(e=>e.step!=='r1-dmso-variation')
  p.processed.reaction=(p.processed.reaction??[]).filter(t=>t!=='r1-dmso-variation')
  p.key='';p.cursor=0;p.fields={};p.pending=null;p.busyUntil=0;p.held=null;p.dock=null;p.toolReady=false;p.adjusted=false;p.released=false
  p.caps['reagent:dmso']=false;p.caps.reaction=false
 }
 Object.assign(s,{volumeText:'',selectedTool:'P20',retrieved:false,tipAttached:false,opened:false,aspirated:false,cycleDispensed:false,repetition:0,needsReset:false})
 delete s.legacyDmsoRecipe;s.legacyRecipeAudits=audits;s.log=log
 s.log.push({kind:'warning',text:'量程校核：旧版1% DMSO的1 μL纯液操作仅留档。本步恢复至开始，改用50%教学工作液2 μL；补水相应扣减，最终浓度仍为1%。旧动作不计入新配方。'})
 s.message='本步已恢复到开始；旧版记录保留，按50% DMSO工作液重新加样。';s.messageKind='info'
}
