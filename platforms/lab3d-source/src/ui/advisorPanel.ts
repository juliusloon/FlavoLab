import { manualText } from './language.ts'
import type { ValidationIssue, LabActionObservation, DeepReadonly } from '../lab/types.ts'
import type { AdvisorContext, AdvisorReply, AdvisorReadOnlyStore, AdvisorTriggerIntent, AdvisorValidationObservation } from '../advisor/types.ts'
import { buildAdvisorContext, advisorContextKey } from '../advisor/context.ts'
import { createAdvisorClient, StaleAdvisorReplyError, validateAdvisorReply } from '../advisor/client.ts'
import { createAdvisorTriggers } from '../advisor/triggers.ts'

const reasons={
  offline:'离线模式',proxy_unavailable:'在线导师暂不可用，使用离线规则',timeout:'在线回复超时，使用离线规则',
  invalid_response:'在线回复依据不足，使用离线规则',proxy_configuration:'在线导师尚未启用',
}
export function mountAdvisorPanel(options:{
  host:HTMLElement
  store:AdvisorReadOnlyStore
  highlightObject:(name:string|null)=>void
  onNavigate:(actionId:string)=>void
  proxyUrl?:string
}):{
  setContext(runId:string,groupId:string):void
  observeValidation(event:AdvisorValidationObservation):void
  dispose():void
}{
  const {host,store}=options
  host.id='advisor-panel'
  host.setAttribute('aria-label','实验操作提示')
  const abort=new AbortController()
  const triggers=createAdvisorTriggers()
  const client=createAdvisorClient({proxyUrl:options.proxyUrl,baseUrl:window.location.href,
    getCurrentRunRevision:id=>store.getSnapshot().runs.find(r=>r.id===id)?.revision??null})
  let runId='',groupId='',requestCounter=0,token=0,disposed=false,pending=false
  let controller:AbortController|null=null
  let reply:AdvisorReply|null=null,replyContext:AdvisorContext|null=null
  let pendingKey='',message='',idleInvitation=false,queuedInvitation=false
  let pendingType:AdvisorContext['triggerType']='user_help'
  let ownsHighlight=false
  const questions=new Map<string,string>()
  const latestIssues=new Map<string,ValidationIssue[]>()
  const now=()=>performance.now()
  function context(type:AdvisorContext['triggerType'],requestId='advisor-readonly-context'):AdvisorContext{
    return buildAdvisorContext({snapshot:store.getSnapshot(),runId,groupId,requestId,triggerType:type,
      recentActions:triggers.getRecentActions(runId),blockingIssues:latestIssues.get(runId)??[],
      studentQuestion:type==='user_help'||type==='concept_conflict'?questions.get(runId):undefined})
  }
  function cancel():void{
    token++;controller?.abort();controller=null;pending=false;pendingKey=''
  }
  function isCurrent(previous:AdvisorContext):boolean{
    if(previous.runId!==runId||store.getSnapshot().runs.find(r=>r.id===runId)?.revision!==previous.runRevision)return false
    return advisorContextKey(previous)===advisorContextKey(context(previous.triggerType))
  }
  function render():void{
    if(disposed||!runId||!store.getSnapshot().runs.some(r=>r.id===runId)){host.replaceChildren();return}
    const policy=triggers.getPolicy()
    host.innerHTML=`<h2>实验操作提示</h2>
      <p data-advisor-mode></p>
      <p class="muted">提示用于辅助核对实验条件；加样、取样和完成操作仍须由本人确认。</p>
      <form data-advisor-help><label>学生问题（可选）<textarea data-advisor-question rows="2" maxlength="500" placeholder="例如：缺少标曲时能否得到浓度？"></textarea></label>
        <button type="submit" data-advisor-request>获取操作提示</button><button type="button" data-advisor-cancel>取消等待</button></form>
      <p role="status" aria-live="polite" data-advisor-status></p>
      <div class="notice" data-advisor-hint-box hidden><strong data-advisor-source></strong><p data-advisor-hint></p>
        <button type="button" data-advisor-navigate>查看建议步骤</button>
        <details><summary>提示依据</summary><ul data-advisor-evidence></ul></details></div>
      <p class="notice" data-advisor-invitation hidden>需要帮助时可选择“获取操作提示”；当前实验继续按计划进行。</p>
      <details><summary>辅助提示设置</summary>
        <form data-advisor-settings>
          <label class="check"><input type="checkbox" name="idleEnabled">长时间未操作时显示提示邀请</label>
          <div class="grid"><label>未操作时长（秒）<input name="idleSeconds" type="number" min="10" step="1" required></label>
          <label>重复提示间隔（秒）<input name="cooldownSeconds" type="number" min="0" step="1" required></label></div>
          <button type="submit">保存提示设置</button>
        </form>
      </details>`
    const field=host.querySelector<HTMLTextAreaElement>('[data-advisor-question]')!
    field.value=questions.get(runId)??''
    host.querySelector<HTMLInputElement>('[name=idleEnabled]')!.checked=policy.idleEnabled
    host.querySelector<HTMLInputElement>('[name=idleSeconds]')!.value=String(policy.idleMs/1000)
    host.querySelector<HTMLInputElement>('[name=cooldownSeconds]')!.value=String(policy.cooldownMs/1000)
    host.querySelector<HTMLButtonElement>('[data-advisor-request]')!.disabled=pending
    host.querySelector<HTMLButtonElement>('[data-advisor-cancel]')!.disabled=!pending
    const mode=host.querySelector('[data-advisor-mode]')!
    mode.textContent=reply?.delivery?.mode==='ai'?'AI提示 · 请结合当前实验记录核对':
      reply?.delivery?.mode==='rule'?'规则提示 · '+reasons[reply.delivery.reason??'offline']:
      client.proxyConfigured?'在线导师已启用；暂未获得回复时使用规则提示':
      '规则提示 · '+(options.proxyUrl?.trim()?'在线导师尚未启用':'离线模式')
    host.querySelector('[data-advisor-status]')!.textContent=pending?'正在请求提示，时钟、加样和取样照常运行。':message
    host.querySelector<HTMLElement>('[data-advisor-invitation]')!.hidden=!idleInvitation&&!queuedInvitation
    if(reply&&replyContext&&isCurrent(replyContext)){
      host.querySelector<HTMLElement>('[data-advisor-hint-box]')!.hidden=false
      host.querySelector('[data-advisor-source]')!.textContent=reply.delivery?.mode==='ai'?'AI提示':'规则提示'
      host.querySelector('[data-advisor-hint]')!.textContent=manualText(reply.hintText)
      const action=replyContext.allowedNextActions.find(a=>a.id===reply!.suggestedActionId)
      const navigate=host.querySelector<HTMLButtonElement>('[data-advisor-navigate]')!
      navigate.disabled=!action&&!reply.focusTargetId
      if(action)navigate.textContent='查看建议步骤：'+manualText(action.label)
      const list=host.querySelector('[data-advisor-evidence]')!
      for(const id of reply.evidenceIds){
        const evidence=replyContext.evidenceCards.find(e=>e.id===id)
        if(evidence){const item=document.createElement('li');item.textContent=manualText(evidence.text)+' · '+(evidence.source.startsWith('业务校验器')?'实验条件核验':manualText(evidence.source));list.appendChild(item)}
      }
    }
  }
  async function request(intent:AdvisorTriggerIntent):Promise<void>{
    if(disposed||intent.runId!==runId)return
    if(intent.inviteOnly){idleInvitation=true;render();return}
    if(pending){queuedInvitation=true;return}
    idleInvitation=false;queuedInvitation=false
    const captured=context(intent.triggerType,'advisor-'+ ++requestCounter+'-'+now())
    const ownToken=++token
    controller=new AbortController();const signal=controller.signal
    if(ownsHighlight){options.highlightObject(null);ownsHighlight=false}
    pending=true;pendingType=intent.triggerType;pendingKey=advisorContextKey(captured);message='';reply=null;replyContext=null;render()
    try{
      const received=await client.requestHint(captured,signal)
      if(disposed||ownToken!==token||!isCurrent(captured))return
      const checked=validateAdvisorReply({
        hintText:received.hintText,focusTargetId:received.focusTargetId,suggestedActionId:received.suggestedActionId,
        relatedRuleIds:received.relatedRuleIds,evidenceIds:received.evidenceIds,responseType:received.responseType,
      },context(captured.triggerType))
      if(!checked.valid)return
      reply=received;replyContext=captured
      message=received.delivery?.mode==='ai'?'提示仅供操作核对，实验条件仍须符合本方案要求。':'当前显示离线规则提示。'
    }catch(error){
      if(disposed||ownToken!==token)return
      message=error instanceof StaleAdvisorReplyError?'实验记录已更新，请重新获取适用的提示。':
        error instanceof DOMException&&error.name==='AbortError'?'提示等待已取消。':'提示暂不可用，请查看当前操作所列的待补充条件。'
    }finally{
      if(ownToken===token){pending=false;controller=null;pendingKey='';render()}
    }
  }
  function checkState():void{
    if(!runId||!store.getSnapshot().runs.some(r=>r.id===runId))return
    let changed=false
    if(pending&&pendingKey!==advisorContextKey(context(pendingType))){
      cancel();message='实验状态已更新，旧请求已取消。';changed=true
    }
    if(replyContext&&!isCurrent(replyContext)){
      if(ownsHighlight){options.highlightObject(null);ownsHighlight=false}
      reply=null;replyContext=null;message='实验状态已更新，旧提示已移除。';changed=true
    }
    if(changed)render()
  }
  function observeAction(event:DeepReadonly<LabActionObservation>):void{
    if(event.replayed)return
    if(!event.accepted)latestIssues.set(event.runId,structuredClone(event.issues) as ValidationIssue[])
    else latestIssues.delete(event.runId)
    const selected=event.runId===runId
    const evidence=selected?buildAdvisorContext({snapshot:store.getSnapshot(),runId,groupId,requestId:'advisor-trigger-check',
      triggerType:'evidence_gap',recentActions:[...triggers.getRecentActions(runId),event],
      blockingIssues:latestIssues.get(runId)??[]}).blockingRules:[]
    const intent=triggers.observeAction(event,now(),evidence)
    if(selected){checkState();if(intent&&!document.hidden)void request(intent)}
  }
  const unsubscribe=store.subscribe(checkState)
  const unsubscribeActions=store.subscribeActions(observeAction)
  const activity=():void=>{if(runId){triggers.noteActivity(runId,now());if(idleInvitation){
    idleInvitation=false
    const invitation=host.querySelector<HTMLElement>('[data-advisor-invitation]')
    if(invitation)invitation.hidden=!queuedInvitation
  }}}
  window.addEventListener('pointerdown',activity,{passive:true,signal:abort.signal})
  window.addEventListener('keydown',activity,{signal:abort.signal})
  const idleTimer=window.setInterval(()=>{
    if(!disposed&&runId&&!document.hidden){
      const intent=triggers.pollIdle(runId,now())
      if(intent){idleInvitation=true;render()}
    }
  },1000)
  host.addEventListener('input',event=>{
    if(event.target instanceof HTMLTextAreaElement&&event.target.hasAttribute('data-advisor-question'))questions.set(runId,event.target.value.slice(0,500))
  },{signal:abort.signal})
  host.addEventListener('submit',event=>{
    event.preventDefault()
    const form=event.target
    if(!(form instanceof HTMLFormElement))return
    if(form.hasAttribute('data-advisor-help')){
      const current=context('user_help')
      const intent=triggers.userHelp(current,now())
      if(intent)void request(intent)
      else{message='该问题刚提供过提示，请先核对已有建议，稍后可再次获取。';render()}
    }
    if(form.hasAttribute('data-advisor-settings')){
      const data=new FormData(form)
      try{
        triggers.configure({idleEnabled:data.has('idleEnabled'),idleMs:Number(data.get('idleSeconds'))*1000,
          cooldownMs:Number(data.get('cooldownSeconds'))*1000})
        triggers.noteActivity(runId,now());idleInvitation=false;message='提示设置已保存。'
      }catch{message='未操作时长须不少于10秒，重复提示间隔须为非负数。'}
      render()
    }
  },{signal:abort.signal})
  host.addEventListener('click',event=>{
    const button=event.target instanceof Element?event.target.closest<HTMLButtonElement>('button'):null
    if(!button||button.disabled)return
    if(button.hasAttribute('data-advisor-cancel')){cancel();message='已取消等待，实验操作照常进行。';render()}
    if(button.hasAttribute('data-advisor-navigate')&&reply&&replyContext){
      if(!isCurrent(replyContext)){reply=null;replyContext=null;message='该提示已不适用于当前记录，请重新获取。';render();return}
      const current=context(replyContext.triggerType)
      const checked=validateAdvisorReply({hintText:reply.hintText,focusTargetId:reply.focusTargetId,
        suggestedActionId:reply.suggestedActionId,relatedRuleIds:reply.relatedRuleIds,evidenceIds:reply.evidenceIds,
        responseType:reply.responseType},current)
      if(!checked.valid){message='当前实验条件已变化，请重新获取提示。';render();return}
      if(reply.focusTargetId){options.highlightObject(reply.focusTargetId);ownsHighlight=true}
      if(reply.suggestedActionId)options.onNavigate(reply.suggestedActionId)
    }
  },{signal:abort.signal})
  return{
    setContext(nextRunId,nextGroupId){
      if(runId!==nextRunId||groupId!==nextGroupId){
        cancel();if(ownsHighlight){options.highlightObject(null);ownsHighlight=false};reply=null;replyContext=null;message='';idleInvitation=false;queuedInvitation=false
        runId=nextRunId;groupId=nextGroupId
        triggers.noteActivity(runId,now());render()
      }else checkState()
    },
    observeValidation(event){
      if(event.runId!==runId)return
      latestIssues.set(event.runId,event.issues.filter(i=>i.severity==='block'))
      const intent=triggers.observeValidation(event,now())
      checkState()
      if(intent&&!document.hidden)void request(intent)
    },
    dispose(){disposed=true;cancel();if(ownsHighlight)options.highlightObject(null);abort.abort();unsubscribe();unsubscribeActions();window.clearInterval(idleTimer);host.replaceChildren()},
  }
}
