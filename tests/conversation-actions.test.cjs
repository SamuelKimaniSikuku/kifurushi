const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {cancellationOption}=require('../lib/conversationActions.ts');
const {inboxMatches}=require('../lib/inbox.ts');
const {filterTrackedParcels,trackingStage}=require('../lib/parcelTracking.ts');
const base={id:'a',status:'accepted',role:'traveler',counterpartyName:'Sample Sender',route:'Paris → Nairobi',updatedAt:'2026-12-03T08:00:00Z'};
test('closing a chat moves it to History without hiding its active delivery',()=>{
 const match={...base,chatClosed:true,journey:[{stage:'collected',createdAt:'2026-12-03T09:00:00Z'}]};
 assert.deepEqual(inboxMatches([match],{},'active',''),[]);
 assert.deepEqual(inboxMatches([match],{},'history','Sample'),[match]);
 assert.deepEqual(filterTrackedParcels([match],'moving'),[match]);
 assert.equal(trackingStage(match),'collected');
 assert.deepEqual(inboxMatches([{...match,chatClosed:false}],{},'active','').map(m=>m.id),['a']);
});
test('only the traveller can offer to correct an accidental collection',()=>{
 assert.equal(cancellationOption(base),'ordinary');
 const collected={...base,journey:[{stage:'collected'}]};
 assert.equal(cancellationOption(collected),'collection_correction');
 assert.equal(cancellationOption({...collected,role:'sender'}),null);
 for(const change of [{journey:[{stage:'in_transit'}]},{journey:[{stage:'arrived'}]},{journeyHeld:true},{trackingReceipt:'received'},{receiptOutcome:'not_received'},{status:'picked_up'},{status:'in_transit'},{status:'delivered'},{status:'cancelled'}])
  assert.equal(cancellationOption({...base,...change}),null);
});
test('a cancelled collection stays in History and no longer appears in transit',()=>{
 const match={...base,status:'cancelled',journey:[{stage:'collected'}]};
 assert.equal(trackingStage(match),'closed');
 assert.deepEqual(filterTrackedParcels([match],'moving'),[]);
 assert.equal(inboxMatches([match],{},'history','').length,1);
});
