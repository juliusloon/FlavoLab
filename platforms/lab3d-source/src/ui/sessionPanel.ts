import { manualText, savedTimeText } from './language.ts'
import type { LabStore, WorkbenchContext } from '../lab/types.ts'
import type { LocalPersistenceController } from '../lab/localPersistence.ts'
import { serializeLabState } from '../lab/persistence.ts'

export function mountSessionPanel(options:{
  host:HTMLElement;store:LabStore;getContext:()=>WorkbenchContext|null;persistence?:LocalPersistenceController
}):{setContext(runId:string):void;dispose():void}{
  const {host,store,persistence}=options
  const abort=new AbortController()
  let runId=''
  host.setAttribute('aria-label','本地保存与实验摘要')
  host.innerHTML='<h2>保存与实验摘要</h2><p data-save-status role="status" aria-live="polite"></p>'+
    '<p class="muted">可保存操作记录及待补充资料；摘要分别标明配制、文献、教学、实测和预测数据。刷新后计时暂停，离线时间不计入。</p>'+
    '<button type="button" data-save-local>保存实验记录到本浏览器</button>'+
    '<button type="button" data-export-summary>生成并查看当前实验摘要</button>'+
    '<button type="button" data-download-summary disabled>下载实验摘要文件</button>'+
    '<button type="button" data-download-session>下载完整实验记录文件</button>'+
    '<details data-summary-details><summary>实验摘要文件内容（含问题与定量条件）</summary>'+
    '<textarea data-summary-json aria-label="实验摘要文件内容" rows="12" readonly></textarea></details>'+
    '<p data-export-status role="status" aria-live="polite"></p>'
  let summaryJson='',summaryRunId=''
  function update():void{
    const state=persistence?.getStatus()
    host.querySelector('[data-save-status]')!.textContent=state?
      manualText(state.message)+(state.savedAt?' 保存时间：'+savedTimeText(state.savedAt):''):'当前未启用自动保存，请下载完整实验记录。'
    host.querySelector<HTMLButtonElement>('[data-save-local]')!.disabled=!persistence
  }
  function download(name:string,text:string):void{
    const url=URL.createObjectURL(new Blob([text],{type:'application/json;charset=utf-8'}))
    const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove()
    // Firefox consumes the URL asynchronously. Abort cleanup revokes any URL
    // still alive when the panel unloads.
    const release=()=>URL.revokeObjectURL(url)
    const timer=window.setTimeout(()=>{release();abort.signal.removeEventListener('abort',onAbort)},1000)
    const onAbort=()=>{window.clearTimeout(timer);release()}
    abort.signal.addEventListener('abort',onAbort,{once:true})
  }
  host.addEventListener('click',event=>{
    const button=event.target instanceof Element?event.target.closest<HTMLButtonElement>('button'):null
    if(!button||button.disabled)return
    const message=host.querySelector('[data-export-status]')!
    try{
      if(button.hasAttribute('data-save-local'))persistence?.saveNow(true)
      if(button.hasAttribute('data-export-summary')){
        const summary=store.exportRunSummary(runId)
        summaryJson=JSON.stringify(summary,null,2);summaryRunId=runId
        host.querySelector<HTMLTextAreaElement>('[data-summary-json]')!.value=summaryJson
        host.querySelector<HTMLDetailsElement>('[data-summary-details]')!.open=true
        host.querySelector<HTMLButtonElement>('[data-download-summary]')!.disabled=false
        message.textContent='已生成第 '+summary.identity.revision+' 次修订的实验摘要；缺失结果标为未确定，待依据补齐后计算。'
      }
      if(button.hasAttribute('data-download-summary')&&summaryRunId===runId)download('experiment-'+runId+'.json',summaryJson)
      if(button.hasAttribute('data-download-session'))download('lab-session.json',JSON.stringify(serializeLabState(store.getSnapshot(),options.getContext()),null,2))
    }catch(error){message.textContent='⛔ 导出失败：'+(error instanceof Error?manualText(error.message):'请核对实验记录后重试')}
  },{signal:abort.signal})
  const unsubscribe=persistence?.subscribe(update)
  update()
  return{setContext(nextRunId){
    if(runId!==nextRunId){
      runId=nextRunId;summaryJson='';summaryRunId=''
      host.querySelector<HTMLTextAreaElement>('[data-summary-json]')!.value=''
      host.querySelector<HTMLButtonElement>('[data-download-summary]')!.disabled=true
      host.querySelector('[data-export-status]')!.textContent=''
    }
  },dispose(){abort.abort();unsubscribe?.();host.replaceChildren()}}
}
