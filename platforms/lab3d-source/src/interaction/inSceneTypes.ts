import type {TransferTool,TransferPreparation} from './transferPreparation.ts'
import type {LiquidBinding} from '../scene/liquidDiagnostics.ts'
import type {LiquidTransferVisual} from './liquidPalette.ts'
import type { SampleProcessingKind, RunPhase } from '../lab/types.ts'
export type SceneCommand='retrieve'|'aspirate'|'dispense'|'discard'|'place'|'reference'|'commit'|'mix'|'audit'|'start'|'pause'|'sample'|'quench'|'complete_quench'|'sample_speed'|'sample_pause'|'process'|'handoff'|'inject'|'pump'|'inoculate'|'scheme'|'event'|'finish'
export type InSceneIntent=({kind:'handling';command:'open'|'close';entityId:string}|{kind:'tool';tool:TransferTool}|{kind:'tip';command:'attach'|'replace'}|{kind:'volume'|'temperature'|'ph'|'rpm'|'page';value:number}|{kind:'command';command:SceneCommand;lotId?:string;sampleId?:string;volumeUl?:number;stepType?:SampleProcessingKind;pumpId?:string;percent?:5|0.5}|{kind:'drop';entityId:string;targetId:string|null})&{contextKey?:string}
export interface SceneOutcome {accepted:boolean;message:string;targetId:string;ruleIds:string[]}
export interface SceneSampleView {binding?:LiquidBinding;dropActions?:Partial<Record<'quench'|'process'|'handoff',ControlAvailability>>;id:string;label:string;status:string;location:string;fraction:number|null;quenchElapsedMs:number;quenchDurationMs:number|null;nextStep:SampleProcessingKind|null}
export interface ControlAvailability {enabled:boolean;reason?:string}
export interface InSceneView {
 preparation?:TransferPreparation
 visualResetKey?:string
 tipVisualId?:string
 pendingLiquid?:LiquidTransferVisual
 tipAttached?:boolean

 controlAvailability?:Partial<Record<SceneCommand|'volume'|'temperature'|'ph'|'rpm',ControlAvailability>>
 volumeChoices?:Array<{volumeUl:number;enabled:boolean;reason:string}>

 guidance?:{enabled:boolean;targetId:string|null;smallStepId:string|null;recommendedLotIds:readonly string[];reducedMotion:boolean}
 deviceStatus?:'proposed'|'saved'|'running'|'paused'|'finished'
 contextKey:string;phase:RunPhase;enabled:boolean;routeMode:string;selectedEntity:string;selectedLotId:string|null;selectedSampleId:string|null
 volumeUl:number|null;volumes:number[];temperatureC:number;ph:number|null;rpm:number|null;pending:boolean;placed:boolean
 retrievedLotIds:string[];samples:SceneSampleView[];duePumpId:string|null;dueEventLotId?:string|null;dueEventType?:string|null;pumpOperation?:{id:string;pumpId:string}|null;report:string
}
export interface SceneButton {id:string;label:string;intent:InSceneIntent;enabled:boolean;reason?:string}
