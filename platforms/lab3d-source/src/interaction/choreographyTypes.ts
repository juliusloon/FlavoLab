import type {InSceneIntent} from './inSceneTypes.ts'
import type {LiquidTransferVisual} from './liquidPalette.ts'
export interface OperationBinding {scope:string;stage:string}
export type PlannedAction=({kind:'select';entityId:string}|{kind:'intent';intent:InSceneIntent}|{kind:'wait_sample';sampleId:string})&{label:string;targetId:string}
export interface DemoRequest {
 kind:'transfer'|'mix'|'place'|'device'|'quench'|'process'|'handoff'|'inoculate'|'sample'
 label:string;sourceId?:string;targetId:string;transfer?:LiquidTransferVisual
}
export interface OperationPlan {binding:OperationBinding;label:string;actions:PlannedAction[];blockedReason:string|null;demo:DemoRequest}
export interface VisualActionPort {
 accept(receipt:import('../scene/operationFeedback.ts').AcceptedVisualReceipt):void
 wait(signal:AbortSignal):Promise<void>
 demo(request:DemoRequest,signal:AbortSignal):Promise<void>
 cancel():void
 setSpeed(speed:1|2):void
}
