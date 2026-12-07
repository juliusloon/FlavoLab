import type {ContainerLedger,DeepReadonly,RunPhase} from '../lab/types.ts'
/** 仅取当前权威余额：已知空容器为 0；未知绝不借用旧的输入总量。 */
export function visualFill(ledger:DeepReadonly<ContainerLedger>|undefined,_phase:RunPhase):number|null{
 if(!ledger||!Number.isFinite(ledger.capacityUl)||ledger.capacityUl<=0)return null
 const volume=ledger.nominalVolumeUl
 if(volume.status!=='known'||volume.value===null||!Number.isFinite(volume.value)||volume.value<0||volume.value>ledger.capacityUl)return null
 return volume.value/ledger.capacityUl
}
