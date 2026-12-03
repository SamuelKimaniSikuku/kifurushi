const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {dashboardOverview,requestAge}=require('../lib/dashboardOverview.ts');
const {trackingStage}=require('../lib/parcelTracking.ts');
const base={id:'incoming',status:'requested',requesterId:'other',requestAvailability:'available',role:'traveler',updatedAt:'2026-12-03T08:00:00Z'};

test('overview separates incoming and outgoing requests, excluding closed and unavailable conversations',()=>{
  const view=dashboardOverview([base,
    {...base,id:'outgoing',requesterId:'me'},
    {...base,id:'old',updatedAt:'2026-12-01T08:00:00Z'},
    {...base,id:'unknown',requestAvailability:'unknown'},
    {...base,id:'archived',chatClosed:true},
    {...base,id:'booked',requestAvailability:'booked_elsewhere'},
    {...base,id:'unavailable',requestAvailability:'unavailable'},
    {...base,id:'cancelled',status:'cancelled'},
  ],'me');
  assert.deepEqual(view.requests.map(m=>m.id),['old','incoming','unknown']);
  assert.deepEqual(view.sent.map(m=>m.id),['outgoing']);
  assert.equal(view.parcels.length,0);
});

test('accepted parcels appear as actual journeys, with held parcels first even after closing the chat',()=>{
  const view=dashboardOverview([
    {...base,id:'waiting',status:'accepted'},
    {...base,id:'collected',status:'accepted',journey:[{stage:'collected',createdAt:'2026-12-03T10:00:00Z'}]},
    {...base,id:'held',status:'accepted',chatClosed:true,journeyHeld:true},
    {...base,id:'done',status:'accepted',trackingReceipt:'received'},
    {...base,id:'released',status:'released'},
  ],'me');
  assert.deepEqual(view.parcels.map(m=>[m.id,trackingStage(m)]),[['held','problem'],['collected','collected'],['waiting','accepted']]);
  assert.equal(view.requests.length,0);
});

test('empty dashboard has no invented activity',()=>{
  assert.deepEqual(dashboardOverview([],'me'),{requests:[],sent:[],parcels:[]});
});


test('request age uses the original date, handles missing dates and clamps clock skew',()=>{
  const now=Date.parse('2026-12-03T08:00:00Z');
  assert.deepEqual(requestAge('2026-12-01T08:00:00Z',now),{value:2,unit:'day'});
  assert.deepEqual(requestAge('2026-12-03T06:00:00Z',now),{value:2,unit:'hour'});
  assert.deepEqual(requestAge('2026-12-04T08:00:00Z',now),{value:0,unit:'hour'});
  assert.equal(requestAge(undefined,now),null);
  assert.equal(requestAge('invalid',now),null);
});
