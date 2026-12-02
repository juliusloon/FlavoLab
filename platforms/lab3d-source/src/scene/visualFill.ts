import type {ContainerLedger,DeepReadonly,RunPhase} from '../lab/types.ts'
/** Current authoritative balance only. An empty known container is 0; unknown never borrows an old input total. */
export function visualFill(ledger:DeepReadonly<ContainerLedger>|undefined,_phase:RunPhase):number|null{
 if(!ledger||!Number.isFinite(ledger.capacityUl)||ledger.capacityUl<=0)return null
 const volume=ledger.nominalVolumeUl
 if(volume.status!=='known'||volume.value===null||!Number.isFinite(volume.value)||volume.value<0||volume.value>ledger.capacityUl)return null
 return volume.value/ledger.capacityUl
}
