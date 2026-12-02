const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),React=require('react');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText,f);
const original=Module._load;Module._load=function(r,p,i){if(r==='@/lib/i18n')return{useLang:()=>({lang:'en'})};if(r.startsWith('@/'))return original.call(this,path.resolve(__dirname,'..',r.slice(2)),p,i);return original.call(this,r,p,i);};
const {shoppingParcelSchema,acceptsShopping,safeProductUrl,shoppingStage}=require('../lib/shopping.ts');
const {fittingTrips,fittingParcels}=require('../lib/matching.ts');
const {readParcelDraft,emptyParcelForm}=require('../lib/parcelDraft.ts');
const {shoppingCopy}=require('../lib/locales/shopping.ts');
const {ShoppingParcelFields,ShoppingTripFields}=require('../components/ShoppingFields.tsx');
const {renderToStaticMarkup}=require('react-dom/server');
test('online purchases require a real web product link, with no executable protocols or credentials',()=>{
 for(const value of ['javascript:alert(1)','data:text/html,test','file:///etc/passwd','https://alice:secret@example.com/p','https://ex ample.com',''])assert.equal(safeProductUrl(value),false,value);
 for(const value of ['https://shop.example/product?id=123','http://shop.example/p'])assert.equal(safeProductUrl(value),true);
 assert.equal(shoppingParcelSchema.safeParse({purchaseMode:'online_purchase',productUrl:''}).success,false);
 assert.equal(shoppingParcelSchema.safeParse({purchaseMode:'parcel',productUrl:''}).success,true);
});
test('only opted-in travellers before their deadline match an online purchase; normal parcels unchanged',()=>{
 const p={purchaseMode:'online_purchase',senderId:'s',fromCountry:'FR',toCountry:'KE',fromCity:'Paris',toCity:'Nairobi',neededBy:'2027-01-20',categories:['books'],weightKg:1};
 const t={travelerId:'t',fromCountry:'FR',toCountry:'KE',fromCity:'Paris',toCity:'Nairobi',departDate:'2027-01-15',categoriesAccepted:['books'],remainingKg:0};
 assert.equal(acceptsShopping(t,p,'2027-01-01'),false);
 assert.equal(fittingTrips(p,[t],'2027-01-01').length,0);
 const opted={...t,travelerVerified:true,acceptsShopping:true,shoppingReceiveBy:'2027-01-10'};
 assert.equal(fittingTrips(p,[opted],'2027-01-01').length,1);
 for(const travelerVerified of [false,undefined]) {
  const unverified={...opted,travelerVerified};
  assert.equal(fittingTrips(p,[unverified],'2027-01-01').length,0);
  assert.equal(fittingParcels(unverified,[p],'2027-01-01').length,0);
  assert.equal(fittingTrips({...p,purchaseMode:'parcel'},[unverified],'2027-01-01').length,1);
 }
 assert.equal(fittingParcels(opted,[p],'2027-01-01').length,1);
 assert.equal(fittingTrips(p,[opted],'2027-01-11').length,0);
 assert.equal(fittingTrips({...p,purchaseMode:'parcel'},[t],'2027-01-01').length,1);
});
test('order milestones distinguish shop arrival from final delivery',()=>{
 assert.equal(shoppingStage(null,'accepted'),'awaitingAddress');
 assert.equal(shoppingStage({receiving_address:'Private'},'accepted'),'readyToOrder');
 assert.equal(shoppingStage({ordered_at:'now'},'accepted'),'awaitingOrder');
 assert.equal(shoppingStage({received_at:'now'},'accepted'),'received');
 assert.equal(shoppingStage({received_at:'now'},'in_transit'),'onWay');
 assert.equal(shoppingStage({received_at:'now'},'delivered'),'onWay');
 assert.equal(shoppingStage({received_at:'now'},'released'),'delivered');
});
test('old drafts remain compatible and shopping drafts retain their choice and product link',()=>{
 const draft={version:1,savedAt:Date.now(),step:0,form:emptyParcelForm(),details:{itemCount:'',packageType:''},categories:[],weightKind:'estimated'};
 assert.equal(readParcelDraft(JSON.stringify(draft)).shopping.purchaseMode,'parcel');
 const shopping={purchaseMode:'online_purchase',productUrl:'https://shop.example/book'};
 assert.deepEqual(readParcelDraft(JSON.stringify({...draft,shopping})).shopping,shopping);
});
test('posting choices and opt-in are accessible and translated in every supported language',()=>{
 const html=renderToStaticMarkup(React.createElement(ShoppingParcelFields,{mode:'online_purchase',url:'https://shop.example',onMode(){},onUrl(){}}));
 assert.match(html,/type="radio"/);assert.match(html,/Wait for an accepted booking/);assert.match(html,/type="url"/);
 const trip=renderToStaticMarkup(React.createElement(ShoppingTripFields,{enabled:false,date:'',departDate:'',onEnabled(){},onDate(){}}));
 assert.match(trip,/type="checkbox"/);assert.doesNotMatch(trip,/checked=""/);
 for(const lang of ['fr','sw'])for(const key of Object.keys(shoppingCopy.en))assert.ok(shoppingCopy[lang][key],`${lang}.${key}`);
});

const {acceptsOnlinePurchase}=require('../supabase/functions/_shared/shopping.ts');
test('email matching excludes travellers who cannot receive shop deliveries',()=>{for(const t of [{},{accepts_shopping:false},{accepts_shopping:true,shopping_receive_by:'2027-01-01'}])assert.equal(acceptsOnlinePurchase(t,{purchase_mode:'online_purchase'},'2027-01-02'),false);assert.equal(acceptsOnlinePurchase({accepts_shopping:true,shopping_receive_by:'2027-01-03',profile:{id_verified:true}},{purchase_mode:'online_purchase'},'2027-01-02'),true);assert.equal(acceptsOnlinePurchase({},{},'2027-01-02'),true);});

test('online quantity is visible and required while partial trip dates do not crash the form',()=>{
 const Fields=require('../components/ParcelContentsFields.tsx').default;
 const html=renderToStaticMarkup(React.createElement(Fields,{compact:true,itemCountRequired:true,categories:[],onCategories(){},description:'Book',onDescription(){},itemCount:'',packageType:'not_sure',onDetails(){}}));
 assert.match(html,/Number of items/);assert.match(html,/aria-required="true"/);assert.match(html,/<details open/);
 assert.doesNotThrow(()=>renderToStaticMarkup(React.createElement(ShoppingTripFields,{enabled:true,date:'',departDate:'invalid',onEnabled(){},onDate(){}})));
});

test('online purchase notice offers identity verification without claiming email verification is enough',()=>{
 const Notice=require('../components/ShoppingVerificationNotice.tsx').default;
 const traveller=renderToStaticMarkup(React.createElement(Notice));
 assert.match(traveller,/identity-verified/);assert.match(traveller,/href="\/verify"/);assert.match(traveller,/Get verified/);
 const buyer=renderToStaticMarkup(React.createElement(Notice,{traveller:false}));
 assert.match(buyer,/Please wait before buying/);assert.doesNotMatch(buyer,/href="\/verify"/);
});
