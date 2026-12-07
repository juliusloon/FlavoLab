export interface VolumePreset {volumeUl:number;enabled:boolean;reason?:string}
export interface VolumeControlModel {value:number|null;presets:VolumePreset[];values:number[];min:number|null;max:number|null;suggested:number|null;disabled:boolean;reason:string}
export function volumeControlModel(input:{value:number|null;presets:readonly VolumePreset[];remaining?:number|null;suggested?:number|null;pending:boolean;enabled:boolean}):VolumeControlModel{
 const presets=input.presets.filter(p=>Number.isFinite(p.volumeUl)&&p.volumeUl>0).map(p=>({...p,enabled:p.enabled&&input.enabled&&!input.pending&&(input.remaining==null||p.volumeUl<=input.remaining+1e-8)}))
 const values=[...new Set(presets.filter(p=>p.enabled).map(p=>p.volumeUl))].sort((a,b)=>a-b)
 return{
  value:input.value,
  presets,
  values,
  min:values[0]??null,
  max:values.at(-1)??null,
  suggested:input.suggested!=null&&values.includes(input.suggested)?input.suggested:null,
  disabled:!values.length,
  reason:input.pending?'已吸液，请先排液或弃液。':!input.enabled?'请先开始原位操作练习。':!values.length?'当前没有可用量程，请核对试剂、计划余量与容器。':''
 }
}
export function resolveVolumeInput(model:VolumeControlModel,text:string):{accepted:boolean;value:number|null;message:string}{
 const value=text.trim()===''?NaN:Number(text)
 const range=model.min===null?'当前无可用档位':'可用范围 '+model.min+'–'+model.max+' μL'
 const suggestion=model.suggested===null?'':'；建议 '+model.suggested+' μL'
 if(model.disabled)return{accepted:false,value:null,message:model.reason}
 if(!Number.isFinite(value)||value<model.min!||value>model.max!)return{accepted:false,value:null,message:'请输入有效移液量；'+range+suggestion+'。'}
 const exact=model.presets.find(p=>p.volumeUl===value)
 if(exact&&!exact.enabled)return{accepted:false,value:null,message:(exact.reason||'该档位当前不可用')+'；'+range+suggestion+'。'}
 const nearest=model.values.reduce((best,v)=>Math.abs(v-value)<Math.abs(best-value)?v:best,model.values[0])
 return{accepted:true,value:nearest,message:nearest===value?'拟设定 '+nearest+' μL':'已吸附至可用档位 '+nearest+' μL'}
}
export function stepVolume(model:VolumeControlModel,direction:-1|1):number|null{
 if(model.disabled)return null
 const current=model.value
 if(current===null)return direction>0?model.min:model.max
 return(direction>0?model.values.find(v=>v>current):model.values.findLast(v=>v<current))??current
}
