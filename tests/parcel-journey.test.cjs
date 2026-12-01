const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {suggestCategories}=require('../lib/parcelContents.ts');
const {readParcelDraft,parcelDraftKey,emptyParcelForm}=require('../lib/parcelDraft.ts');
const {estimatedCarryingFee,fittingTrips}=require('../lib/matching.ts');
const {chooseHandover}=require('../lib/deliveryOffers.ts');
const {bookingReturnUrl,deliveryWhatsappHref}=require('../lib/deliveryReturn.ts');
test('item suggestions recognise mixed contents and all three languages without treating unknown text as Other',()=>{
 for(const name of ['Birth certificate','un certificat','cheti cha kuzaliwa'])assert.deepEqual(suggestCategories(name),['certificates']);
 assert.deepEqual(suggestCategories('2 dresses and 1 laptop'),['clothing','electronics']);
 assert.deepEqual(suggestCategories('Vêtements et livres'),['clothing','books']);
 assert.deepEqual(suggestCategories('The certificate in the envelope'),['certificates']);
 assert.deepEqual(suggestCategories('Personal things'),[]);
 assert.deepEqual(suggestCategories('certificateholder'),[]);
});
test('drafts reject corrupt, expired, future and invalid data and discard photos or attestations',()=>{
 const now=Date.now(),draft={version:1,savedAt:now,step:2,form:{...emptyParcelForm(),description:'Certificate',weightKg:'0.05'},details:{itemCount:'',packageType:'envelope'},categories:['certificates'],weightKind:'estimated',attested:true,photoPaths:['private/file.jpg']};
 const result=readParcelDraft(JSON.stringify(draft),now);assert.equal(result.form.weightKg,'0.05');assert(!('photoPaths' in result));assert(!('attested' in result));
 assert.equal(readParcelDraft('bad json'),null);assert.equal(readParcelDraft(null),null);
 for(const change of [{savedAt:now-8*86400000},{savedAt:now+1},{step:4},{categories:['invalid']},{form:{description:'missing fields'}}])assert.equal(readParcelDraft(JSON.stringify({...draft,...change}),now),null);
 assert.notEqual(parcelDraftKey('alice'),parcelDraftKey('bob'));
});
test('recommendations rank compatible cities and preserve full-trip options with honest estimates',()=>{
 const p={senderId:'s',fromCountry:'FR',fromCity:'Paris',toCountry:'KE',toCity:'Nairobi',neededBy:'2027-01-10',weightKg:0.3,categories:['certificates']};
 const t={id:'same',travelerId:'t',fromCountry:'FR',fromCity:'PARIS ',toCountry:'KE',toCity:'nairobi',departDate:'2027-01-09',remainingKg:1,pricePerKg:9,categoriesAccepted:['certificates']};
 const full={...t,id:'full',remainingKg:0};const other={...t,id:'other',fromCity:'Lyon'};
 assert.deepEqual(fittingTrips(p,[full,other,t],'2027-01-01').map(t=>t.id),['same','other','full']);
 assert.equal(estimatedCarryingFee(p,t),2.7);assert.equal(estimatedCarryingFee({...p,weightKg:null},t),null);assert.equal(estimatedCarryingFee({...p,weightKg:0.05},t),0.45);
 assert.equal(estimatedCarryingFee(p,{...t,pricePerKg:Infinity}),null);
});
test('handover choices preserve notes and replace only a previous suggestion',()=>{
 const choices=['Airport pickup','Meet in town','Local delivery'];
 assert.equal(chooseHandover('Terminal 2 at 10:00','Airport pickup',choices),'Airport pickup\nTerminal 2 at 10:00');
 assert.equal(chooseHandover('Airport pickup\nCall on arrival','Meet in town',choices),'Meet in town\nCall on arrival');
 assert.equal(chooseHandover('Airport pickup','Airport pickup',choices),'Airport pickup');
});
test('shared booking link targets the exact private booking without including personal details',()=>{
 const link=bookingReturnUrl('booking-1');assert.equal(link,'https://www.kifurushiapp.com/dashboard?via=whatsapp#delivery-booking-1');
 assert(new URL(deliveryWhatsappHref('+33123456789','booking-1','en')).searchParams.get('text').includes(link));
});
