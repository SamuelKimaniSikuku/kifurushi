const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {trackingStage,nextJourneyStage,filterTrackedParcels,dashboardSection}=require('../lib/parcelTracking.ts');
const base={id:'a',status:'escrow_paid',role:'traveler',updatedAt:'2026-12-01',journey:[]};
test('accepted is not collected; reports progress separately and arrival is not delivered',()=>{
 assert.equal(trackingStage(base),'accepted');assert.equal(nextJourneyStage(base),'collected');
 for(const [stage,next] of [['collected','in_transit'],['in_transit','arrived'],['arrived',null]]){
  const m={...base,journey:[{stage,createdAt:'2026-12-02'}]};assert.equal(trackingStage(m),stage);assert.equal(nextJourneyStage(m),next);assert.equal(m.status,'escrow_paid');
 }
 assert.equal(trackingStage({...base,status:'delivered'}),'arrived');
 assert.equal(trackingStage({...base,status:'released'}),'delivered');
});
test('shared sender receipt completes tracking for both parties and stops traveller reports',()=>{
 for(const role of ['sender','traveler']){
  const m={...base,role,trackingReceipt:'received'};assert.equal(trackingStage(m),'delivered');assert.equal(nextJourneyStage(m),null);
 }
 assert.equal(nextJourneyStage({...base,role:'sender'}),null);
});
test('complaints, holds and closed bookings take precedence over a stale journey',()=>{
 const m={...base,journey:[{stage:'arrived'}]};
 for(const status of ['cancelled','declined'])assert.equal(trackingStage({...m,status}),'closed');
 for(const outcome of ['not_received','missing_items'])assert.equal(trackingStage({...m,trackingReceipt:outcome}),'problem');
 assert.equal(trackingStage({...m,journeyHeld:true}),'problem');assert.equal(nextJourneyStage({...m,journeyHeld:true}),null);
 assert.equal(trackingStage({...m,status:'requested'}),'requested');
});
test('filtering distinguishes requests, accepted, moving, complaints and delivered',()=>{
 const matches=[base,{...base,id:'request',status:'requested'},{...base,id:'moving',journey:[{stage:'collected',createdAt:'2026-12-02'}]},{...base,id:'done',trackingReceipt:'received'},{...base,id:'closed',status:'cancelled'},{...base,id:'held',journeyHeld:true}];
 assert.deepEqual(filterTrackedParcels(matches,'moving').map(m=>m.id),['moving']);
 assert.deepEqual(filterTrackedParcels(matches,'completed').map(m=>m.id),['done']);
 assert.deepEqual(filterTrackedParcels(matches,'active').map(m=>m.id),['moving','a','held']);
});
test('navigation preserves existing direct chat, delivery, review and WhatsApp links',()=>{
 for(const hash of ['#messages-a','#delivery-a','#deliveries','#unread','#chats'])assert.equal(dashboardSection(hash),'deliveries');
 assert.equal(dashboardSection('#tracking'),'tracking');assert.equal(dashboardSection('#in-transit'),'tracking');
 assert.equal(dashboardSection('#review-a'),'ratings');assert.equal(dashboardSection('#whatsapp'),'account');assert.equal(dashboardSection(''),'overview');
});

const {isHistory}=require('../lib/inbox.ts');
test('confirmed receipts move both parties to history, unresolved holds stay active',()=>{
 assert.equal(isHistory({...base,trackingReceipt:'received'}),true);
 assert.equal(isHistory({...base,trackingReceipt:'received',journeyHeld:true}),false);
 assert.equal(isHistory({...base,journey:[{stage:'arrived'}]}),false);
});

test('closed and pending requests never become active parcels because of an old safety hold',()=>{
 const matches=['cancelled','declined','requested'].map(status=>({...base,status,journeyHeld:true}));
 assert.equal(trackingStage(matches[0]),'closed');
 assert.equal(trackingStage(matches[1]),'closed');
 assert.equal(trackingStage(matches[2]),'requested');
 assert.deepEqual(filterTrackedParcels(matches,'active'),[]);
 assert.deepEqual(filterTrackedParcels(matches,'moving'),[]);
});
