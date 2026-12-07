type Reader=()=>Record<string,unknown>
let read:Reader=()=>({available:false})
export function registerInteractionDiagnostics(reader:Reader){
 read=reader
 return()=>{if(read===reader)read=()=>({available:false})}
}
export function getInteractionDiagnostics():Readonly<Record<string,unknown>>{
 const copy=structuredClone(read())
 function freeze(value:unknown){
  if(value&&typeof value==='object'){
   Object.values(value).forEach(freeze)
   Object.freeze(value)
  }
 }
 freeze(copy)
 return copy
}
