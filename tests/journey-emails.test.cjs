const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
const compile=src=>ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const copyContext={exports:{},encodeURIComponent};
vm.runInNewContext(compile(fs.readFileSync('supabase/functions/_shared/parcel-journey-email.ts','utf8')),copyContext);
const {parcelJourneyEmail}=copyContext.exports;
const escapeHtml=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const row={id:'event',lease:'lease',match_id:'match-123',stage:'collected',recipient_id:'sender',recipient_email:'sender@example.invalid',lang:'en',traveler_name:'Alex',route:'Paris → Nairobi',parcel_label:'One book'};

async function worker({rows=[row],method='POST',secret='secret',configured=true,send=true,claimError=null,finishError=null,body={}}={}){
  let handler;const sent=[],calls=[];
  const admin={rpc:async(name,args)=>{calls.push({name,args});return name==='claim_parcel_journey_emails'?{data:rows,error:claimError}:{error:finishError};}};
  const context={exports:{},Request,Response,console:{error(){}},setTimeout:fn=>fn(),Promise,parcelJourneyEmail,escapeHtml,
    createClient:()=>admin,sendDeliveryReviewEmails:async()=>({sent:0,failed:0}),sendTrackedEmail:async(_admin,input)=>{sent.push(input);return send;},
    Deno:{serve:fn=>handler=fn,env:{get:key=>key==='RESEND_API_KEY'&&!configured?undefined:'secret'}}};
  vm.runInNewContext(compile(fs.readFileSync('supabase/functions/parcel-journey-emails/index.ts','utf8').replace(/^import .*\n/gm,'')),context);
  const response=await handler(new Request('https://example.invalid',{method,headers:{'x-hook-secret':secret},...(method==='POST'?{body:JSON.stringify(body)}:{})}));
  return {response,sent,calls};
}

test('all three progress emails open the exact parcel journey and chat',()=>{
  for(const stage of ['collected','in_transit','arrived']){
    const email=parcelJourneyEmail({...row,stage},escapeHtml);
    assert.match(email.html,/https:\/\/www.kifurushiapp.com\/dashboard#delivery-match-123/);
    assert.match(email.html,/https:\/\/www.kifurushiapp.com\/dashboard#messages-match-123/);
    assert.match(email.html,stage==='arrived'?/>Confirm receipt<\//:/>Track my parcel<\//);
    assert.match(email.html,/One book/);
    assert.doesNotMatch(email.html,/delivery confirmed|payment received|sealed/i);
  }
  assert.match(parcelJourneyEmail({...row,stage:'arrived'},escapeHtml).html,/Confirm receipt only after/);
});
test('sender language is respected and all customer text is escaped',()=>{
  for(const lang of ['en','fr','sw','unknown']){
    const email=parcelJourneyEmail({...row,lang,traveler_name:'<img src=x>',route:'<script>x</script>',parcel_label:'"<a> & book'},escapeHtml);
    assert.doesNotMatch(email.html,/<img|<script|"<a>/);
    assert.match(email.html,/&lt;img/);
    if(lang==='fr')assert.match(email.html,/Suivre mon colis/);
    if(lang==='sw')assert.match(email.html,/Fuatilia kifurushi changu/);
  }
});
test('worker sends only the stored sender and ignores caller-supplied recipient or stage',async()=>{
  const result=await worker({body:{recipient:'attacker@example.invalid',match_id:'other',stage:'arrived'}});
  assert.equal(result.response.status,200);assert.equal(result.sent.length,1);
  assert.equal(result.sent[0].to,row.recipient_email);assert.equal(result.sent[0].recipientId,'sender');
  assert.equal(result.sent[0].key,'journey/match-123/collected/sender');
  assert.equal(result.sent[0].kind,'journey_collected');
  assert.deepEqual(JSON.parse(JSON.stringify(result.calls[1])),{name:'finish_parcel_journey_email',args:{p_id:'event',p_lease:'lease',p_sent:true}});
});
test('provider failures keep the same retry key and mark the queue retryable',async()=>{
  const failed=await worker({send:false}), retried=await worker();
  assert.equal(failed.calls[1].args.p_sent,false);
  assert.equal(failed.sent[0].key,retried.sent[0].key);
  assert.deepEqual(await failed.response.json(),{ok:true,sent:0,failed:1,reviews:{sent:0,failed:0}});
});
test('invalid authentication and missing provider configuration cannot claim or send emails',async()=>{
  for(const [opts,status] of [[{secret:'wrong'},403],[{method:'GET'},405],[{configured:false},503]]){
    const result=await worker(opts);assert.equal(result.response.status,status);assert.equal(result.sent.length,0);assert.equal(result.calls.length,0);
  }
});
test('queue or acknowledgement failure is visible and an empty queue sends nothing',async()=>{
  let result=await worker({claimError:new Error('failed')});assert.equal(result.response.status,503);assert.equal(result.sent.length,0);
  result=await worker({finishError:new Error('failed')});assert.equal(result.response.status,503);
  result=await worker({rows:[]});assert.equal(result.sent.length,0);assert.deepEqual(await result.response.json(),{ok:true,sent:0,failed:0,reviews:{sent:0,failed:0}});
});
