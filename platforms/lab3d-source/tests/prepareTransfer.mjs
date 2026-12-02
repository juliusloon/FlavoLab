import assert from 'node:assert/strict'
/** Explicitly prepare fixture apparatus via public session intents; never edits Store or balances. */
export function prepareTransfer(session,lotId=session.getView().selectedLotId){
 const view=session.getView();if(!view.enabled||view.pending||!['assembling','configuring'].includes(view.phase))return
 const ok=r=>assert.equal(r.accepted,true,r.message)
 if(!view.tipAttached||view.preparation?.tipSourceLotId&&view.preparation.tipSourceLotId!==lotId)ok(session.perform({kind:'tip',command:view.tipAttached?'replace':'attach'}))
 for(const entityId of ['reaction',...(lotId?['reagent:'+lotId]:[])])if(!session.getView().preparation?.openEntityIds.includes(entityId))ok(session.perform({kind:'handling',command:'open',entityId}))
}
