const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,f);
let signedIn=true,fail=false,write;
const client={auth:{getSession:async()=>({data:{session:signedIn?{user:{id:'traveller'}}:null}})},from(table){write={table,filters:{}};const q={update(v){write.values=v;return q;},eq(k,v){write.filters[k]=v;return q;},select(v){write.columns=v;return q;},single:async()=>fail?{error:new Error('Access denied')}:{data:{space_kg:11,remaining_kg:1}}};return q;}};
const load=Module._load;
Module._load=function(r,p,i){if(r==='./supabase'&&p?.filename.endsWith('/lib/db.ts'))return {supabase:client};return load.call(this,r,p,i);};
const {updateTripCapacity}=require('../lib/db.ts');
const {tripCapacitySchema}=require('../lib/validation.ts');
const {capacityForAcceptance}=require('../lib/tripCapacity.ts');
Module._load=load;
test('extra capacity preserves booked weight and rounds up only to the stored precision',()=>{
 assert.equal(capacityForAcceptance(10,0,.05),10.1);
 assert.equal(capacityForAcceptance(10,.02,.05),10.1);
 assert.equal(capacityForAcceptance(10,0,.1),10.1);
 assert.equal(capacityForAcceptance(10,1,1.05),10.1);
 assert.equal(capacityForAcceptance(10,1,.05),10);
 for(const args of [[46,0,.05],[null,0,.05],[10,null,.05],[10,0,null],[10,11,1],[10,0,Infinity],[10,0,-1]])assert.equal(capacityForAcceptance(...args),null);
});
test('capacity edits only the owner total; reservation columns are never written',async()=>{
 assert.deepEqual(await updateTripCapacity('trip',11),{totalKg:11,remainingKg:1});
 assert.deepEqual(write,{table:'trips',values:{space_kg:11},filters:{id:'trip',traveler_id:'traveller'},columns:'space_kg, remaining_kg'});
});
test('capacity respects the stored precision and advertised range',()=>{
 for(const v of ['',0,-1,46.1,10.05,NaN,Infinity])assert(!tripCapacitySchema.safeParse(v).success);
 for(const v of [.5,10,10.1,46])assert(tripCapacitySchema.safeParse(v).success);
});
test('signed-out and denied changes fail without pretending capacity was saved',async()=>{
 signedIn=false;write=null;await assert.rejects(updateTripCapacity('trip',11));assert.equal(write,null);
 signedIn=true;fail=true;await assert.rejects(updateTripCapacity('trip',11),/Access denied/);fail=false;
});
