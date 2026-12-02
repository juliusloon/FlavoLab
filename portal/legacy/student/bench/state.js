import {BENCH_ENGINE as E} from './engine.js';

// The host's run.benchV53 is the only persisted instrument state.
export function validBenchState(value, route) {
  if(value==null)return true; // Records created before TASK-064.
  try {
    if(JSON.stringify(value).length>180000||value.schema!==2||value.route!==route||!E.routes[route])return false;
    const base=E.fresh(route);
    for(const [key,original] of Object.entries(base)) {
      if(typeof original==='boolean'&&typeof value[key]!=='boolean')return false;
      if(typeof original==='string'&&(typeof value[key]!=='string'||value[key].length>2000))return false;
    }
    if(!['outlet','rack','vessel','reactor','processing','dryer','cooler','filtration','spectro','hplc','waste','pipette','tools'].includes(value.selected))return false;
    if(!['rack','bench','reactor','termination','cooling','processing','dryer','filtration','samples','hplc'].includes(value.location))return false;
    if(!['idle','loaded','prefreeze','primary','secondary','complete'].includes(value.dryStage))return false;
    if(!E.routes[route].menu.includes(value.selectedReagent))return false;
    if(!value.settings||typeof value.settings.configured!=='boolean')return false;
    if(value.settings.configured&&(!Number.isFinite(value.settings.temp)||value.settings.temp < -20||value.settings.temp>150||!Number.isFinite(value.settings.duration)||value.settings.duration<=0||value.settings.duration>10000))return false;
    if(!value.added||Array.isArray(value.added)||Object.entries(value.added).some(([id,item])=>!E.reagents[id]||!item||item.amount!==null&&(!Number.isFinite(item.amount)||item.amount<=0)||typeof item.unit!=='string'||item.unit.length>80))return false;
    if(!Array.isArray(value.logs)||value.logs.length>300||value.logs.some(row=>!row||['at','action','detail','kind'].some(k=>typeof row[k]!=='string'||row[k].length>6000)))return false;
    if(!Array.isArray(value.observations)||value.observations.length||value.quantitativeResult!==null)return false;
    if(!Number.isInteger(value.caseIndex)||value.caseIndex<0||value.caseIndex>=E.routes[route].cases.length)return false;
    if(value.pipette&&(!['batch','dose'].includes(value.pipette.kind)||!Array.isArray(value.pipette.names)||value.pipette.names.some(n=>typeof n!=='string')||!(value.pipette.kind==='batch'?['base','catalyst','feed'].includes(value.pipette.id):E.reagents[value.pipette.id])))return false;
    if(value.lastBatch&&(!Array.isArray(value.lastBatch.items)||value.lastBatch.items.length>10||value.lastBatch.items.some(x=>!E.reagents[x.id]||!Number.isFinite(x.amount))))return false;
    return true;
  } catch {return false;}
}

export function assemblyReady(s) {
  if(!s)return false;
  const p=E.routes[s.route];
  return s.ready&&[...p.base,...p.enzymes].every(id=>Object.hasOwn(s.added,id));
}

export function rewindBench(s) {
  const fresh=E.fresh(s.route),p=E.routes[s.route];
  fresh.ready=s.ready;fresh.location=s.ready?'bench':'rack';
  fresh.added=Object.fromEntries([...p.base,...p.enzymes].filter(id=>s.added[id]).map(id=>[id,structuredClone(s.added[id])]));
  fresh.logs=[...s.logs];fresh.notes=s.notes;
  E.log(fresh,'上游方案修改，重新演练','保留配置组分与历史操作；设备条件、反应和下游样品重新开始。');
  return fresh;
}
