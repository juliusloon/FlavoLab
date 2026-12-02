import { reactive } from 'vue'
import { readNotebookNote } from './courseNotebook.js'
import { comparisonById } from './courseJourney.js'
import { PAPER_GUIDES } from './notebookGuides.js'

const standard = { 'r1-a':'r1-a-map-standard','r1-b':'r1-b-standard',r2:'r2-standard',r3:'r3-standard' }
const apiPath = '/api/course-grade'
const evaluations = reactive({})
const inFlight = new Map()
const workflowVersion = 'course-28.v2'
const totalVersion = 'course-100.v3'
const portfolioVersion = 'course-65.v4'

export const gradedTask = (route, id) => typeof id === 'string' && standard[route] === id
export const gradeOf = id => evaluations[id] || {}
export const usesWorkflowGrade = record => [workflowVersion,totalVersion,portfolioVersion].includes(record?.grading?.version)
export const usesPortfolioGrade = record => record?.grading?.version===portfolioVersion
export const eligiblePortfolioGrade = record => [totalVersion,portfolioVersion].includes(record?.grading?.version)
export const foundationPercent = value => Number((value*100/65).toFixed(2))
const randomHex = size => Array.from(crypto.getRandomValues(new Uint8Array(size)),byte=>byte.toString(16).padStart(2,'0')).join('')

export function gradeDisplay(data) {
  if (!data?.score) return null
  if (data.version===portfolioVersion) return {label:'基础评分',total:foundationPercent(data.score.total),max:100}
  if (data.final) return {label:'正式成绩',total:data.final.total,max:100}
  if (data.version===totalVersion && data.written!=null) {
    return {label:'综合评分',total:data.score.total+data.written,max:100,status:'待教师确认'}
  }
  return {label:'基础评分',total:data.score.total,max:data.score.max,historical:data.version!==totalVersion}
}

export function preparationCitation(record) {
  const question = PAPER_GUIDES[record?.plan.routeId]?.questions.find(question => question.id === record.grading?.preparation?.citation)
  return question ? `PDF 第 ${question.anchor.page} 页 · ${question.anchor.location}` : ''
}

export async function requestGrade(data) {
  const response = await fetch(apiPath,{ method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data),
    signal:AbortSignal.timeout(15000) })
  const payload = await response.json()
  if (!response.ok) throw Error(payload.error || '评分服务暂不可用。')
  return payload
}
const request = requestGrade

export function gradeDraft(route) {
  try { return JSON.parse(localStorage.getItem('flavoglycolab.grade.draft.'+route) || '{}') }
  catch { return {} }
}

export function saveGradeDraft(route, draft) {
  localStorage.setItem('flavoglycolab.grade.draft.'+route,JSON.stringify(draft))
}

export function newGrade(plan) {
  if (!gradedTask(plan.routeId,plan.taskId)) return undefined
  const token = randomHex(32)
  localStorage.setItem('flavoglycolab.grade.key.'+plan.runId,token)
  const preparation = gradeDraft(plan.routeId).workflow
  return { version:portfolioVersion, preparation:{
    reason:preparation?.reason?.trim() || '', citation:preparation?.citation || '', focus:preparation?.focus ?? null,
  } }
}

export function courseCredentials({create=false}={}) {
  const key='flavoglycolab.grade.course.v1'
  const saved=localStorage.getItem(key)
  if (saved) return JSON.parse(saved)
  if (!create) return null
  const credentials={courseId:randomHex(16),token:randomHex(32)}
  localStorage.setItem(key,JSON.stringify(credentials))
  return credentials
}

export function runCredential(runId) {
  return {runId,token:localStorage.getItem('flavoglycolab.grade.key.'+runId)}
}

function openAnswers(record) {
  const route = record.plan.routeId
  const key = 'run:'+record.plan.runId+':'
  const answers = {...record.grading.openAnswers}
  const cited = question => readNotebookNote(key+'qa-reference:'+route+':'+question)?.answer || ''
  if (route==='r2' && !answers[15]) answers[15] = cited('enzyme-roles')
  const structure = readNotebookNote(key+'structure') || cited('structure')
  const results = readNotebookNote(key+'results') || record.conclusion?.reason
  if (results) answers[22] = results
  if (structure) answers[23] = structure
  const pairId = record.plan.context?.inquiryId
  const pair = readNotebookNote(key+'pairEvidence') || (pairId ? comparisonById(pairId)?.notes?.conclusion : '')
  if (pair) answers[25] = pair
  for (const step of [24,26]) {
    const answer = readNotebookNote(key+'grade-report:'+step)
    if (answer) answers[step]=answer
  }
  return answers
}

function update(id, patch) { evaluations[id]={...evaluations[id],...patch} }
const attempts = new Map()

function poll(credentials, count=0) {
  const id = credentials.runId
  if (attempts.has(id) || count >= 40) return
  attempts.set(id,setTimeout(async()=>{
    attempts.delete(id)
    try {
      const result = await request({ action:'read', ...credentials })
      update(id,{ data:result })
      if (result.aiStatus==='queued') poll(credentials,count+1)
    } catch { if (gradeOf(id).data?.aiStatus==='queued') poll(credentials,count+1) }
  },5000))
}

export function syncGrade(record, {refresh=false}={}) {
  if (!record?.grading) return Promise.resolve()
  const id = record.plan.runId
  if (inFlight.has(id)) return inFlight.get(id).then(()=>{
    const state = gradeOf(id)
    if (refresh || (record.result && !state.data?.score && !state.error)) return syncGrade(record,{refresh})
  })
  if (!refresh && gradeOf(id).data?.score) return Promise.resolve()
  const token = localStorage.getItem('flavoglycolab.grade.key.'+id)
  if (!token) { update(id,{error:'当前浏览器没有本轮评分凭据。'}); return Promise.resolve() }
  const credentials = {runId:id,token}
  const workflow = usesWorkflowGrade(record)
  update(id,{ pending:true,error:'' })
  const work = (async()=>{
    const gradeInput = workflow
      ? {version:record.grading.version,preparation:record.grading.preparation}
      : {answers:record.grading.answers}
    const registered = await request({action:'register',...credentials,plan:record.plan,...gradeInput})
    if (workflow && registered.version !== record.grading.version) throw Error('本轮评分版本暂不可用。')
    if (!record.result) { update(id,{data:registered}); return }
    if (registered.final || !refresh && registered.score) {
      update(id,{ data:registered })
      if (registered.aiStatus==='queued') poll(credentials)
      return
    }
    const {completionId,routeId,taskId,catalogVersion,operationRevision,methodId,samplingPlanId,samples,batches} = record.result
    const result = {completionId,routeId,taskId,catalogVersion,operationRevision,methodId,samplingPlanId,samples,
      batches:batches?.map(batch=>({id:batch.id,automatic:batch.automatic,events:batch.events}))}
    const analysis = workflow
      ? {analysis:{text:record.conclusion?.reason,evidenceKey:record.conclusion?.evidence?.[0]}}
      : {openAnswers:openAnswers(record)}
    const response = await request({action:'complete',...credentials,result,...analysis,retry:refresh})
    update(id,{data:response})
    if (response.aiStatus==='queued') poll(credentials)
  })().catch(error=>update(id,{error:error.message || '评分暂不可用，可稍后重试。'})).finally(()=>{
    inFlight.delete(id);update(id,{pending:false})
  })
  inFlight.set(id,work)
  return work
}

function teacherRequest(action, runId, assessment) {
  const token = localStorage.getItem('flavoglycolab.grade.key.'+runId)
  if (!token) throw Error('请在这轮实验所在的浏览器打开评阅稿。')
  return request({action,runId,token,...assessment})
}

export async function openTeacherGrade(runId, teacherCode) {
  await teacherRequest('teacher-view',runId,{teacherCode})
}

export async function finalizeGrade(runId, assessment) {
  const data = await teacherRequest('finalize',runId,assessment)
  update(runId,{data,error:''})
  return data.final
}
