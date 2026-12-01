const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText,f);
const original=Module._load;
Module._load=function(request,parent,isMain){if(request==='@/lib/i18n')return {useLang:()=>({lang:'en'})};if(request==='next/link')return {__esModule:true,default:props=>React.createElement('a',props)};if(request.startsWith('@/'))return original.call(this,path.resolve(__dirname,'..',request.slice(2)),parent,isMain);return original.call(this,request,parent,isMain);};
const {guideIds,guideActions,guideHref,readGuide,supportHref}=require('../lib/help.ts');
const {helpCopy}=require('../lib/locales/help.ts');
const {storyDraft,canShareDeliveryStory}=require('../lib/stories.ts');
const {publicCopy}=require('../lib/locales/publicPages.ts');
const AgreedFee=require('../components/AgreedFee.tsx').default;
const input={name:'Alex',role:'traveller',route:'Paris → Nairobi',story:'I carried a small parcel and we met at the agreed place.',consent:true};
test('shared guides resolve only known choices and link directly to the right task',()=>{
 for(const guide of guideIds){assert.equal(readGuide(new URL(guideHref(guide),'https://www.kifurushiapp.com').searchParams.get('guide')),guide);assert.ok(guideActions[guide].startsWith('/'));}
 for(const value of [null,'','https://bad.invalid','account?next=bad','__proto__'])assert.equal(readGuide(value),null);
 for(const lang of ['en','fr','sw'])for(const guide of guideIds){assert.equal(helpCopy[lang][guide+'Steps'].length,3);assert.ok(helpCopy[lang][guide+'Cta']);}
});
test('WhatsApp fallback contains only a localized support greeting, no current page or booking data',()=>{
 for(const lang of ['en','fr','sw']){const url=new URL(supportHref(lang));assert.equal(url.origin,'https://wa.me');assert.equal(url.pathname,'/33623887995');assert.equal(url.searchParams.size,1);assert.ok(url.searchParams.get('text'));assert.doesNotMatch(url.search,/dashboard|booking|email|token/i);}
});
test('story drafts require completed-delivery publication consent and meaningful bounded input',()=>{
 for(const patch of [{consent:false},{role:'admin'},{route:'  '},{story:'Too short'},{name:'x'.repeat(51)},{route:'x'.repeat(101)},{story:'x'.repeat(1201)}])assert.equal(storyDraft({...input,...patch},'en'),null);
 assert.ok(storyDraft({...input,name:''},'en'));
 for(const lang of ['en','fr','sw']){const draft=storyDraft(input,lang);assert.ok(draft.body.includes(publicCopy[lang].consent));assert.ok(draft.body.includes(input.story));assert.ok(draft.body.includes(input.route));}
});
test('email draft safely encodes user text without adding recipients or extra headers',()=>{
 const draft=storyDraft({...input,story:'A completed delivery &bcc=unwanted@example.invalid\nSubject: example + # text'},'en'),url=new URL(draft.href);
 assert.equal(url.protocol,'mailto:');assert.equal(url.pathname,'hello@kifurushiapp.com');assert.deepEqual([...url.searchParams.keys()],['subject','body']);assert.equal(url.searchParams.get('body'),draft.body);
});
test('success-story invitations exclude incomplete, missing and disputed deliveries',()=>{
 assert.equal(canShareDeliveryStory({status:'released',receiptOutcome:'received'}),true);
 assert.equal(canShareDeliveryStory({status:'released'}),true);
 for(const status of ['requested','accepted','in_transit','delivered','cancelled'])assert.equal(canShareDeliveryStory({status,receiptOutcome:'received'}),false);
 for(const receiptOutcome of ['partial','missing','damaged','not_received'])assert.equal(canShareDeliveryStory({status:'released',receiptOutcome}),false);
});
test('fee summary shows only an accepted carrying fee, includes free deliveries and never claims payment',()=>{
 const offer={status:'accepted',currency:'EUR',amount:20};
 const render=(o,lang='en')=>renderToStaticMarkup(React.createElement(AgreedFee,{offer:o,lang}));
 for(const status of ['pending','declined','superseded'])assert.equal(render({...offer,status}),'');
 assert.equal(render(undefined),'');
 for(const lang of ['en','fr','sw']){const html=render(offer,lang);assert.ok(html.includes(helpCopy[lang].senderPays));assert.ok(html.includes(helpCopy[lang].travellerReceives));assert.ok(html.includes(helpCopy[lang].feeNote));}
 assert.equal((render(offer).match(/EUR\s20\.00/g)||[]).length,2);
 assert.equal((render({...offer,amount:0}).match(/EUR\s0\.00/g)||[]).length,2);
});

const GettingStarted=require('../components/GettingStarted.tsx').default;
test('help on an existing form closes back to it without replacing the draft or auth return URL',()=>{
 for(const guide of guideIds){
  const html=renderToStaticMarkup(React.createElement(GettingStarted,{initialGuide:guide,currentTask:guide,onNavigate(){}}));
  assert.match(html,/>Back to my form<\/button>/);
  assert.ok(!html.includes(`href="${guideActions[guide]}"`));
  if(guide==='account')assert.ok(!html.includes('/auth?mode=signin'));
 }
 const shared=renderToStaticMarkup(React.createElement(GettingStarted,{initialGuide:'parcel',shareable:true}));
 assert.match(shared,/href="\/post\/parcel"/);
});
