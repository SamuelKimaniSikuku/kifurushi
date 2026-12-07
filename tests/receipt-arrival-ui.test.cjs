const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
let language='en';
function load(relative){
 const filename=path.resolve(__dirname,'..',relative),mod={exports:{}};
 const source=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
 const localRequire=id=>{
  if(id==='@/lib/i18n')return {useLang:()=>({lang:language})};
  if(id==='@/lib/trust')return {};
  if(id==='./PlatformReviewInvitation')return {__esModule:true,default:({userId})=>React.createElement('a',{href:'/review','data-member':userId},'Review Kifurushi')};
  if(id==='./EvidencePhotos')return {__esModule:true,default:()=>null};
  if(id.startsWith('@/lib/locales/'))return load(id.replace('@/','')+'.ts');
  return require(id);
 };
 new Function('require','module','exports',source)(localRequire,mod,mod.exports);
 return mod.exports;
}
const DeliveryProblem=load('components/DeliveryProblem.tsx').default;
const {receiptCopy}=load('lib/locales/receipt.ts');
function render(canConfirmDelivery,extra={}){
 return renderToStaticMarkup(React.createElement(DeliveryProblem,{
  match:{id:'local-fixture',role:'sender',status:'accepted',canReportReceipt:true,canConfirmDelivery,...extra},
  myUserId:'sender',
  handover:false,onHold:()=>{},onChanged:()=>{},
  children:({status,reportControl})=>React.createElement('div',null,status,reportControl)
 }));
}
for(const lang of ['en','fr','sw']){
 test(`${lang}: sender sees why receipt is locked, while complaints stay enabled`,()=>{
  language=lang;
  for(const flag of [false,undefined]){
   const html=render(flag),buttons=[...html.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)];
   assert.ok(html.includes(receiptCopy[lang].waitingForArrival));
   assert.match(buttons.find(b=>b[2]===receiptCopy[lang].received)[1],/ disabled=""/);
   for(const outcome of ['missing_items','not_received'])assert.doesNotMatch(buttons.find(b=>b[2]===receiptCopy[lang][outcome])[1],/ disabled=""/);
  }
 });
 test(`${lang}: server-confirmed arrival unlocks full receipt`,()=>{
  language=lang;
  const html=render(true),button=[...html.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)].find(b=>b[2]===receiptCopy[lang].received);
  assert.doesNotMatch(button[1],/ disabled=""/);
  assert.ok(!html.includes(receiptCopy[lang].waitingForArrival));
 });
}

test('optional app review appears after sender receipt, never as a condition to complete',()=>{
 language='en';
 for(const receiptOutcome of [undefined,'missing_items','not_received'])assert.doesNotMatch(render(true,{receiptOutcome}),/href="\/review"/);
 assert.match(render(true,{receiptOutcome:'received'}),/href="\/review" data-member="sender"/);
 assert.match(render(false,{status:'released'}),/href="\/review"/);
 assert.doesNotMatch(render(true,{role:'traveler',receiptOutcome:'received'}),/href="\/review"/);
});
