import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitLinearCalibration, createCalibrationPolicy } from '../src/lab/calibration.ts'
import {
  quantifyInjection, backCalculateReaction, analysisValue, evaluateAnalysisCapabilities,
  validateRawChromatogramImport, buildSignalSegments, validateAnalysisForReport,
  latestCalibration, latestSignal, buildProcessingLedger, processingDependencyFingerprint, refreshAnalysisStaleness,
} from '../src/lab/analysis.ts'
import { renderAnalysisReview } from '../src/ui/practicalPanels.ts'
import { createLabStore } from '../src/lab/store.ts'
import { createTeachingReagentLots } from '../src/lab/reagents.ts'
import { emptyProcessingParameters } from '../src/lab/sampleProtocols.ts'

const points = [0,0.5,1,1.5,2].map(concentrationMm => ({ concentrationMm, peakArea: 1000*concentrationMm+50 }))
function calibration(overrides = {}) {
  const fit = fitLinearCalibration(points, createCalibrationPolicy())
  return { id:'teaching-cal', analyteId:'analyte', methodId:'method', points,
    slope:fit.slope, intercept:fit.intercept, rSquared:fit.rSquared, validRangeMm:fit.validRangeMm,
    approvalStatus:'approved', sourceKind:'teaching_fixture', version:1,
    peakAreaUnit:'mAU*min', concentrationUnit:'mM', policy:createCalibrationPolicy(),
    sourceReference:'Synthetic teaching fixture A=1000C+50, not literature/measurement', ...overrides }
}
function raw(sampleId = 'sample', overrides = {}) {
  return { schemaVersion:1, id:'teaching-raw', sampleId, methodId:'method', sourceKind:'teaching_fixture',
    sourceReference:'Explicit synthetic import test, not student measurement',
    timeUnit:'min', signalUnit:'mAU', peakAreaUnit:'mAU*min', maxContinuousGap:null,
    segments:[], peaks:[{ id:'peak', analyteId:'analyte', retentionTime:null,
      startTime:null, endTime:null, peakArea:1300, integrationSource:'manual_import',
      integrationEvidenceRef:'Explicit arithmetic peak area 1300; no invented chromatogram' }], ...overrides }
}
function known(n, unit='fold') { return { ...analysisValue(n,'teaching_fixture'), unit } }
function proof(overrides = {}) {
  return { id:'explicit-processing', sampleId:'sample', analyteId:'analyte', version:1, complete:true,
    approvalStatus:'approved', sourceKind:'teaching_fixture',
    dilutionSteps:[{ id:'dilution', factor:known(5), evidenceRef:'explicit-volume-record' }],
    recoverySteps:[], lossModel:'no_loss_operations', blockers:[], ...overrides }
}
function currentAnalysisReview(document) {
  const runId='analysis-review-run', groupId='analysis-review-group'
  return renderAnalysisReview({
    runs:[{id:runId,routeMode:'R1_standard'}],
    samples:[{id:document.sampleId,runId,groupId,location:'hplc'}],
    rawChromatograms:[document],calibrations:[],analysisResults:[],
  },{runId,groupId})
}

test('explicit teaching A=1000C+50, area1300 gives 1.25mM, unrounded internally', () => {
  const fit = fitLinearCalibration(points, createCalibrationPolicy())
  assert.equal(fit.valid,true)
  assert.ok(Math.abs(fit.slope-1000)<1e-10)
  assert.ok(Math.abs(fit.intercept-50)<1e-10)
  assert.ok(Math.abs(fit.rSquared-1)<1e-14)
  const result = quantifyInjection(1300,calibration())
  assert.equal(result.status,'known')
  assert.ok(Math.abs(result.value-1.25)<1e-12)
  assert.equal(result.kind,'teaching_fixture')
  assert.equal(result.unit,'mM')
})
test('missing curve/area and draft curve yield null, not zero', () => {
  assert.equal(quantifyInjection(1300,null).value,null)
  assert.ok(quantifyInjection(1300,null).reasonCodes.includes('calibration.missing'))
  assert.equal(quantifyInjection(null,calibration()).value,null)
  assert.equal(quantifyInjection(1300,calibration({approvalStatus:'draft'})).value,null)
})
test('negative inverse, out-of-range and invalid numbers produce quality issues without clipping', () => {
  for (const [area,reason] of [[0,'analysis.negative_backcalculation'],[5000,'analysis.out_of_calibration_range'],
    [NaN,'analysis.invalid_peak_area'],[Infinity,'analysis.invalid_peak_area'],[-1,'analysis.invalid_peak_area']]) {
    const result=quantifyInjection(area,calibration())
    assert.equal(result.value,null)
    assert.equal(result.status,'invalid')
    assert.ok(result.reasonCodes.includes(reason))
  }
})
test('point count, distinct levels, degeneracy, slope and numeric types are checked', () => {
  for (const p of [
    points.slice(0,2),
    [{concentrationMm:1,peakArea:1},{concentrationMm:1,peakArea:2},{concentrationMm:1,peakArea:3}],
    [{concentrationMm:0,peakArea:5},{concentrationMm:1,peakArea:5},{concentrationMm:2,peakArea:5}],
    [{concentrationMm:0,peakArea:2000},{concentrationMm:1,peakArea:1000},{concentrationMm:2,peakArea:0}],
    [{concentrationMm:'0',peakArea:50},...points.slice(1)],
    [{concentrationMm:-1,peakArea:50},...points.slice(1)],
    [{concentrationMm:0,peakArea:Infinity},...points.slice(1)],
    [{concentrationMm:1,peakArea:1},{concentrationMm:1+1e-15,peakArea:2},{concentrationMm:1+2e-15,peakArea:3}],
  ]) assert.equal(fitLinearCalibration(p,createCalibrationPolicy()).valid,false)
})
test('review thresholds come from explicit configuration', () => {
  const noisy=[{concentrationMm:0,peakArea:60},{concentrationMm:1,peakArea:1030},
    {concentrationMm:2,peakArea:2100},{concentrationMm:3,peakArea:3000}]
  assert.equal(fitLinearCalibration(noisy,createCalibrationPolicy({minRSquared:1})).valid,false)
  assert.equal(fitLinearCalibration(noisy,createCalibrationPolicy({minRSquared:0.9})).valid,true)
  assert.equal(fitLinearCalibration(points,createCalibrationPolicy({minPoints:1})).valid,false)
  assert.equal(fitLinearCalibration(points,createCalibrationPolicy({minRSquared:NaN})).valid,false)
})
test('forged coefficients or calibration range beyond standards are rejected', () => {
  assert.equal(quantifyInjection(1300,calibration({slope:500})).value,null)
  assert.equal(quantifyInjection(1300,calibration({validRangeMm:[0,100]})).value,null)
})
test('explicit dilution and verified recovery are separate, unknown recovery is never one', () => {
  const injection=quantifyInjection(1300,calibration())
  assert.ok(Math.abs(backCalculateReaction(injection,proof()).value-6.25)<1e-12)
  const complete=proof({lossModel:'validated_recovery',recoverySteps:[
    {id:'extraction', recoveryFraction:known(0.8,'fraction'), evidenceRef:'verified-recovery-test-record'}]})
  assert.ok(Math.abs(backCalculateReaction(injection,complete).value-7.8125)<1e-12)
  for (const ledger of [
    null, proof({complete:false}), proof({lossModel:'unknown'}), proof({dilutionSteps:[]}),
    proof({lossModel:'validated_recovery'}),
    proof({dilutionSteps:[{id:'dilution',factor:known(5),evidenceRef:''}]}),
    proof({lossModel:'validated_recovery',recoverySteps:[{id:'r',recoveryFraction:known(null,'fraction'),evidenceRef:'record'}]}),
  ]) assert.equal(backCalculateReaction(injection,ledger).value,null)
  assert.equal(backCalculateReaction({...injection,status:'stale',value:null},proof()).status,'stale')
})
test('strict raw import rejects type/unit/association-field errors without silently dropping them', () => {
  for (const doc of [
    {...raw(),timeUnit:'hours'}, {...raw(),peakAreaUnit:'mAU*s'}, {...raw(),sampleId:''},
    {...raw(),methodId:7}, {...raw(),sourceKind:'prediction'}, {...raw(),maxContinuousGap:0},
    {...raw(),segments:[{id:'x',points:[{retentionTime:0,signal:'2'}]}]},
    {...raw(),segments:[{id:'x',points:[{retentionTime:1,signal:2},{retentionTime:0,signal:3}]}]},
    {...raw(),segments:[{id:'x',points:[{retentionTime:0,signal:NaN}]}]},
    {...raw(),concentration:1.25}, {...raw(),peaks:[{...raw().peaks[0],peakArea:-1}]},
  ]) {
    const parsed=validateRawChromatogramImport(doc)
    assert.equal(parsed.document,null)
    assert.ok(parsed.issues.length>0)
  }
  assert.ok(validateRawChromatogramImport(raw()).document)
})
test('null gaps, acquisition boundaries and undocumented intervals are never joined', () => {
  const doc=raw('sample',{maxContinuousGap:2,segments:[
    {id:'s1',points:[{retentionTime:0,signal:0},{retentionTime:1,signal:3},
      {retentionTime:10,signal:4},{retentionTime:11,signal:null},{retentionTime:12,signal:5}]},
    {id:'s2',points:[{retentionTime:13,signal:7},{retentionTime:14,signal:2}]},
  ]})
  assert.ok(validateRawChromatogramImport(doc).document)
  assert.deepEqual(buildSignalSegments(doc).map(p=>p.map(x=>x.retentionTime)),[[0,1],[10],[12],[13,14]])
  assert.ok(buildSignalSegments({...doc,maxContinuousGap:null}).every(p=>p.length===1))
  const svg=currentAnalysisReview(doc)
  assert.equal((svg.match(/<polyline\b/g)??[]).length,2)
  assert.ok(!svg.includes('blur'))
  assert.ok(!currentAnalysisReview({...doc,maxContinuousGap:null}).includes('polyline'))
})
test('no raw points means no chromatogram is invented, even when peak area exists', () => {
  assert.ok(!currentAnalysisReview(raw()).includes('<svg'))
})

let serial=0
function send(store,runId,type,payload,id='analysis-test-'+ ++serial) {
  return store.dispatch({id,type,runId,payload,expectedRevision:store.getSnapshot().runs.find(r=>r.id===runId).revision})
}
function ok(result){assert.equal(result.accepted,true,JSON.stringify(result.issues));return result}
function setup(mode='R1_standard') {
  const store=createLabStore({reagentLots:createTeachingReagentLots()})
  const run=store.createRun(mode,'teaching_fixture')
  ok(send(store,run.id,'run.transition',{nextPhase:'assembling'}))
  for(const groupId of run.groupIds){
    const c=store.getSnapshot().containers.find(c=>c.groupId===groupId)
    const lot=store.getSnapshot().reagentLots.find(l=>l.id==='teaching-water')
    ok(send(store,run.id,'ledger.add',{containerId:c.id,lotId:lot.id,volumeUl:100,
      expectedLedgerRevision:c.revision,expectedStockVolumeUl:lot.availableVolumeUl}))
    ok(send(store,run.id,'ledger.mix',{containerId:c.id}))
    ok(send(store,run.id,'group.prepare',{groupId,preparation:{
      containerReady:true,substratePresent:true,conditionsConfigured:true,
      enzymePresent:!mode.startsWith('R3_')&&groupId.endsWith('complete'),
      cellsPresent:mode.startsWith('R3_')&&groupId.endsWith('complete'),
    }}))
  }
  ok(send(store,run.id,'run.transition',{nextPhase:'configuring'}))
  ok(send(store,run.id,'run.transition',{nextPhase:'ready'}))
  ok(send(store,run.id,'run.transition',{nextPhase:'running'}))
  const source=store.getSnapshot().containers.find(c=>c.runId===run.id)
  const planId='sample-plan-'+ ++serial
  ok(send(store,run.id,'sample.plan',{sourceContainerId:source.id,samplingMode:'serial',volumeUl:mode==='R1_standard'?100:20,plannedAtMs:null,capacityUl:2000},planId))
  const sampleId='sample:'+planId
  ok(send(store,run.id,'sample.collect',{sampleId}))
  ok(send(store,run.id,'sample.startQuench',{sampleId,protocolId:mode==='R1_standard'?'r1_standard_methanol':'unknown',
    methanolLotId:mode==='R1_standard'?'teaching-methanol':null,methanolVolumeUl:mode==='R1_standard'?400:null}))
  ok(send(store,run.id,'sample.completeQuench',{sampleId}))
  if(mode!=='R1_standard')ok(send(store,run.id,'sample.process',{sampleId,stepType:'custom_processing',parameters:emptyProcessingParameters()}))
  ok(send(store,run.id,'sample.ready',{sampleId}))
  ok(send(store,run.id,'sample.handoff',{sampleId}))
  return{store,run,sampleId}
}
function calDoc(overrides={}){
  const c=calibration()
  return{id:c.id,analyteId:c.analyteId,methodId:c.methodId,points:c.points,sourceKind:c.sourceKind,
    sourceReference:c.sourceReference,peakAreaUnit:c.peakAreaUnit,concentrationUnit:c.concentrationUnit,policy:c.policy,...overrides}
}
function saveCal(store,run,overrides={}){
  const doc=calDoc(overrides)
  ok(send(store,run.id,'calibration.save',{document:doc,expectedVersion:latestCalibration(structuredClone(store.getSnapshot()),doc.id)?.version??null}))
  return latestCalibration(structuredClone(store.getSnapshot()),doc.id)
}
function approve(store,run,id='teaching-cal'){
  const c=latestCalibration(structuredClone(store.getSnapshot()),id)
  ok(send(store,run.id,'calibration.approve',{calibrationId:id,expectedVersion:c.version}))
}
function importRaw(store,run,sampleId,overrides={}){
  const doc=raw(sampleId,overrides)
  ok(send(store,run.id,'analysis.importSignal',{document:doc,expectedVersion:latestSignal(structuredClone(store.getSnapshot()),doc.id)?.version??null}))
}
function calculate(store,run,calibrationId='teaching-cal'){
  ok(send(store,run.id,'analysis.calculate',{signalId:'teaching-raw',peakId:'peak',calibrationId}))
  return store.getSnapshot().analysisResults.at(-1)
}

test('Store quantifies explicit teaching peak without inventing raw signal; fixture barred from student report',()=>{
  const{store,run,sampleId}=setup()
  importRaw(store,run,sampleId)
  saveCal(store,run);approve(store,run)
  const result=calculate(store,run)
  assert.ok(Math.abs(result.injectionResult.value-1.25)<1e-12)
  assert.ok(Math.abs(result.reactionResult.value-6.25)<1e-10)
  assert.equal(result.capabilities.canShowSignal,false)
  assert.equal(result.capabilities.canShowPeakArea,true)
  assert.equal(result.dataChannel,'teaching_fixture')
  assert.equal(result.capabilities.canCalculateYield,false)
  assert.ok(validateAnalysisForReport(structuredClone(store.getSnapshot()),structuredClone(result)).some(i=>i.ruleId==='report.non_student_data'))
})
test('raw signal remains visible when curve is absent; recorded concentration is null',()=>{
  const{store,run,sampleId}=setup()
  importRaw(store,run,sampleId,{segments:[{id:'explicit-test-segment',points:[
    {retentionTime:0,signal:0},{retentionTime:1,signal:2}]}]})
  const result=calculate(store,run,null)
  assert.equal(result.capabilities.canShowSignal,true)
  assert.equal(result.injectionResult.value,null)
  assert.ok(result.injectionResult.reasonCodes.includes('calibration.missing'))
  assert.ok(currentAnalysisReview(structuredClone(store.getSnapshot().rawChromatograms[0])).includes('<svg'))
})
test('curve without sample signal can be stored and approved independently',()=>{
  const store=createLabStore()
  const run=store.createRun('R1_standard','teaching_fixture')
  const c=saveCal(store,run);approve(store,run)
  assert.equal(store.getSnapshot().rawChromatograms.length,0)
  assert.equal(store.getSnapshot().analysisResults.length,0)
  const caps=evaluateAnalysisCapabilities({sample:null,signal:null,peakId:null,
    calibration:latestCalibration(structuredClone(store.getSnapshot()),c.id),processingLedger:null,
    handedOff:false,currentSampleLedgerRevision:null})
  assert.equal(caps.canQuantifyInjection,false)
})
test('calibration change makes old results stale/null until reapproved and recalculated',()=>{
  const{store,run,sampleId}=setup()
  importRaw(store,run,sampleId);saveCal(store,run);approve(store,run)
  const old=calculate(store,run)
  saveCal(store,run,{points:points.map(p=>({...p,peakArea:2000*p.concentrationMm+50}))})
  const stale=store.getSnapshot().analysisResults.find(r=>r.id===old.id)
  assert.equal(stale.status,'stale')
  assert.equal(stale.injectionResult.value,null)
  assert.equal(stale.injectionResult.status,'stale')
  assert.ok(Math.abs(stale.priorValuesMm.injection-1.25)<1e-12)
  assert.ok(validateAnalysisForReport(structuredClone(store.getSnapshot()),structuredClone(stale)).some(i=>i.ruleId==='report.analysis_stale_or_missing'))
  const draft=calculate(store,run)
  assert.equal(draft.injectionResult.value,null)
  approve(store,run)
  const result=calculate(store,run)
  assert.ok(Math.abs(result.injectionResult.value-0.625)<1e-12)
  assert.equal(result.status,'current')
  assert.equal(store.getSnapshot().calibrations.length,4)
})
test('missing pretreatment blocks reaction back-calculation separately from injection quantification',()=>{
  const{store,run,sampleId}=setup('R3_shake_flask')
  importRaw(store,run,sampleId);saveCal(store,run);approve(store,run)
  const result=calculate(store,run)
  assert.equal(result.capabilities.canQuantifyInjection,true)
  assert.ok(Math.abs(result.injectionResult.value-1.25)<1e-12)
  assert.equal(result.capabilities.canBackCalculateReaction,false)
  assert.equal(result.reactionResult.value,null)
  const proof=buildProcessingLedger(structuredClone(store.getSnapshot()),sampleId,'analyte')
  assert.equal(proof.lossModel,'unknown')
  assert.equal(proof.complete,false)
})
test('raw version changes invalidate old calculation while raw history is retained',()=>{
  const{store,run,sampleId}=setup()
  importRaw(store,run,sampleId);saveCal(store,run);approve(store,run)
  const old=calculate(store,run)
  importRaw(store,run,sampleId,{peaks:[{...raw().peaks[0],peakArea:1050}]})
  assert.equal(store.getSnapshot().analysisResults.find(r=>r.id===old.id).status,'stale')
  assert.equal(store.getSnapshot().rawChromatograms.length,2)
  const result=calculate(store,run)
  assert.ok(Math.abs(result.injectionResult.value-1)<1e-12)
})
test('invalid imports, wrong sample association and stale revisions leave Store unchanged',()=>{
  const{store,run,sampleId}=setup()
  for(const doc of [raw('missing-sample'),raw(sampleId,{peakAreaUnit:'AU*min'}),
    raw(sampleId,{sourceKind:'observation'}),raw(sampleId,{sampleId:2})]){
    const before=store.getSnapshot()
    assert.equal(send(store,run.id,'analysis.importSignal',{document:doc,expectedVersion:null}).accepted,false)
    assert.deepEqual(store.getSnapshot(),before)
  }
  saveCal(store,run)
  const before=store.getSnapshot()
  assert.equal(send(store,run.id,'calibration.save',{document:calDoc(),expectedVersion:99}).accepted,false)
  assert.deepEqual(store.getSnapshot(),before)
})
test('bad-fit numeric calibration is preserved invalid, cannot be approved',()=>{
  const{store,run}=setup()
  saveCal(store,run,{points:points.slice(0,2)})
  const c=latestCalibration(structuredClone(store.getSnapshot()),'teaching-cal')
  assert.equal(c.approvalStatus,'invalid')
  const before=store.getSnapshot()
  assert.equal(send(store,run.id,'calibration.approve',{calibrationId:c.id,expectedVersion:c.version}).accepted,false)
  assert.deepEqual(store.getSnapshot(),before)
})
test('method/analyte/units/provenance mismatches lock concentration but not signal',()=>{
  const{store,run,sampleId}=setup()
  importRaw(store,run,sampleId,{segments:[{id:'s',points:[{retentionTime:0,signal:1}]}]})
  const c=saveCal(store,run,{methodId:'other-method'});approve(store,run,c.id)
  const result=calculate(store,run)
  assert.equal(result.capabilities.canShowSignal,true)
  assert.equal(result.capabilities.canQuantifyInjection,false)
  assert.equal(result.injectionResult.value,null)
  assert.ok(result.capabilities.blockers.some(i=>i.ruleId==='analysis.method_analyte_mismatch'))
})
test('evidence gaps can be recorded with no supplied signal/calibration and create no fake data',()=>{
  const store=createLabStore()
  const run=store.createRun('R1_standard')
  ok(send(store,run.id,'analysis.gap',{sampleId:null,category:'signal',description:'课程未提供原始色谱，等待数据。'}))
  assert.equal(store.getSnapshot().analysisEvidenceGaps.length,1)
  assert.equal(store.getSnapshot().rawChromatograms.length,0)
  assert.equal(store.getSnapshot().calibrations.length,0)
  assert.equal(store.getSnapshot().analysisResults.length,0)
})
test('dependency fingerprint detects preparation changes, report guard rechecks them',()=>{
  const{store,run,sampleId}=setup()
  importRaw(store,run,sampleId);saveCal(store,run);approve(store,run)
  const result=calculate(store,run)
  const state=structuredClone(store.getSnapshot())
  const before=processingDependencyFingerprint(state,sampleId)
  state.sampleLedgers.find(l=>l.id===state.samples.find(s=>s.id===sampleId).ledgerId).revision++
  assert.notEqual(processingDependencyFingerprint(state,sampleId),before)
  refreshAnalysisStaleness(state)
  assert.equal(state.analysisResults.find(r=>r.id===result.id).status,'stale')
  assert.equal(state.analysisResults.find(r=>r.id===result.id).reactionResult.value,null)
})
test('no unsolicited purity, yield, chromatogram or kinetic results are created',()=>{
  const{store,run,sampleId}=setup()
  importRaw(store,run,sampleId);saveCal(store,run);approve(store,run)
  const result=calculate(store,run)
  for(const field of ['purity','yield','kineticCurve','generatedChromatogram'])assert.equal(Object.hasOwn(result,field),false)
  assert.ok(result.capabilities.blockers.some(i=>i.ruleId==='analysis.yield_basis_missing'))
})

test('mixed teaching/literature processing evidence cannot masquerade as student observation',()=>{
  const injection={...analysisValue(1.25,'observation')}
  assert.equal(backCalculateReaction(injection,proof()).value,null)
  const nested=proof({sourceKind:'nominal'})
  assert.equal(backCalculateReaction(injection,nested).value,null)
  const explicit={...nested,dilutionSteps:[{id:'d',factor:{...known(5),kind:'nominal'},evidenceRef:'actual-volume-record'}]}
  assert.equal(backCalculateReaction(injection,explicit).value,6.25)
})
test('processing association is checked separately, preserving injection eligibility',()=>{
  const{store,run,sampleId}=setup()
  importRaw(store,run,sampleId);saveCal(store,run);approve(store,run)
  const snapshot=structuredClone(store.getSnapshot())
  const sample=snapshot.samples.find(s=>s.id===sampleId)
  const signal=latestSignal(snapshot,'teaching-raw')
  const processing=buildProcessingLedger(snapshot,sampleId,'analyte')
  processing.sampleId='different-sample'
  const caps=evaluateAnalysisCapabilities({sample,signal,peakId:'peak',
    calibration:latestCalibration(snapshot,'teaching-cal'),processingLedger:processing,handedOff:true,
    currentSampleLedgerRevision:snapshot.sampleLedgers.find(l=>l.id===sample.ledgerId).revision})
  assert.equal(caps.canQuantifyInjection,true)
  assert.equal(caps.canBackCalculateReaction,false)
  assert.ok(caps.blockers.some(i=>i.ruleId==='analysis.processing_association'))
})
test('report guard checks actual dependency provenance, not a forged channel label',()=>{
  const{store,run,sampleId}=setup()
  importRaw(store,run,sampleId);saveCal(store,run);approve(store,run)
  const result=structuredClone(calculate(store,run))
  result.dataChannel='student_measurement';result.injectionResult.kind='observation'
  assert.ok(validateAnalysisForReport(structuredClone(store.getSnapshot()),result).some(i=>i.ruleId==='report.non_student_data'))
})
test('SVG positions stay finite for finite extreme signals and flat acquisition times',()=>{
  const doc=raw('sample',{maxContinuousGap:1,segments:[{id:'extreme',points:[
    {retentionTime:0,signal:-1e308},{retentionTime:1,signal:1e308}]}]})
  assert.ok(validateRawChromatogramImport(doc).document)
  const svg=currentAnalysisReview(doc)
  assert.ok(!svg.includes('NaN'))
  assert.ok(!svg.includes('Infinity'))
  const flat=currentAnalysisReview(raw('sample',{segments:[{id:'one',points:[{retentionTime:1e308,signal:1e308}]}]}))
  assert.ok(!flat.includes('NaN'))
  assert.ok(!flat.includes('Infinity'))
})

test('missing handoff or treatment evidence is independent of valid injection quantification',()=>{
  const{store,run,sampleId}=setup('R3_shake_flask')
  importRaw(store,run,sampleId);saveCal(store,run);approve(store,run)
  const state=structuredClone(store.getSnapshot())
  const sample=state.samples.find(s=>s.id===sampleId)
  const signal=latestSignal(state,'teaching-raw')
  const caps=evaluateAnalysisCapabilities({sample,signal,peakId:'peak',calibration:latestCalibration(state,'teaching-cal'),
    processingLedger:null,handedOff:false,currentSampleLedgerRevision:signal.sampleLedgerRevisionAtImport})
  assert.equal(caps.canQuantifyInjection,true)
  assert.equal(caps.canBackCalculateReaction,false)
  assert.ok(caps.blockers.some(i=>i.ruleId==='analysis.handoff_missing'&&i.severity==='warning'))
})
test('missing-curve injection reasons do not falsely attribute failure to pretreatment',()=>{
  const{store,run,sampleId}=setup('R3_shake_flask')
  importRaw(store,run,sampleId)
  const result=calculate(store,run,null)
  assert.equal(result.injectionResult.value,null)
  assert.ok(result.injectionResult.reasonCodes.includes('calibration.missing'))
  assert.ok(!result.injectionResult.reasonCodes.some(code=>code.startsWith('sample.')||code.startsWith('analysis.processing')))
  assert.equal(result.reactionResult.value,null)
})
