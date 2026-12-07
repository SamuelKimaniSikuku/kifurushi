const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const escapeHtml=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function harness(rows,opts={}){
 const sent=[],calls=[];
 const ctx={exports:{},encodeURIComponent,Promise,setTimeout:fn=>fn(),escapeHtml,sendTrackedEmail:async(_admin,input)=>{
  sent.push(input);if(opts.throwRecipient===input.recipientId)throw Error('provider unavailable');
  return opts.failRecipient!==input.recipientId;
 }};
 const source=fs.readFileSync('supabase/functions/_shared/delivery-review-emails.ts','utf8').replace(/^import .*\n/gm,'');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,ctx);
 const admin={rpc:async(name,args)=>{
  calls.push({name,args});
  if(!args)return {data:rows,error:opts.listError?Error('query failed'):null};
  return {data:opts.suppressed===args.p_recipient_id?[]:rows.filter(r=>r.match_id===args.p_match_id&&r.recipient_id===args.p_recipient_id),error:opts.recheckError?Error('query failed'):null};
 }};
 return {...ctx.exports,admin,sent,calls};
}
const sender={match_id:'delivery-123',recipient_id:'sender',recipient_email:'sender@example.invalid',subject_name:'Alex',subject_role:'traveller',route:'Paris → Nairobi',lang:'en'};
const traveller={...sender,recipient_id:'traveller',recipient_email:'traveller@example.invalid',subject_name:'Sam',subject_role:'sender'};
test('both participants get the exact peer review link, including the confirming sender',async()=>{
 const h=harness([sender,traveller]);const result=await h.sendDeliveryReviewEmails(h.admin);
 assert.equal(result.sent,2);assert.equal(result.failed,0);
 assert.equal(h.sent[0].to,sender.recipient_email);assert.equal(h.sent[1].to,traveller.recipient_email);
 assert.match(h.sent[0].html,/Alex, your traveller/);assert.match(h.sent[1].html,/Sam, your parcel sender/);
 for(const m of h.sent){assert.match(m.html,/dashboard#review-delivery-123/);assert.doesNotMatch(m.html,/kifurushiapp\.com\/review"|with the code/);assert.match(m.html,/1–5 stars/);assert.match(m.html,/optional/);assert.equal(m.kind,'delivery_review');assert.notEqual(m.reminder,true);}
 assert.equal(h.sent[0].key,'delivery-followup/delivery-123/review/sender');
});
test('already reviewed or no longer completed bookings are rechecked and skipped independently',async()=>{
 const h=harness([sender,traveller],{suppressed:'sender'});await h.sendDeliveryReviewEmails(h.admin);
 assert.equal(h.sent.length,1);assert.equal(h.sent[0].recipientId,'traveller');
 assert.equal(h.calls[1].args.p_match_id,sender.match_id);assert.equal(h.calls[1].args.p_recipient_id,sender.recipient_id);
});
test('failure for one person does not stop the other; retries keep the same notification key',async()=>{
 for(const opts of [{failRecipient:'sender'},{throwRecipient:'sender'}]){
  const h=harness([sender,traveller],opts);const result=await h.sendDeliveryReviewEmails(h.admin);
  assert.equal(result.sent,1);assert.equal(result.failed,1);assert.equal(h.sent.length,2);
  const retry=harness([sender]);await retry.sendDeliveryReviewEmails(retry.admin);assert.equal(retry.sent[0].key,h.sent[0].key);
 }
});
test('failed eligibility queries never send and empty invitations do nothing',async()=>{
 const h=harness([sender],{listError:true});await assert.rejects(h.sendDeliveryReviewEmails(h.admin),/query failed/);assert.equal(h.sent.length,0);
 const r=harness([sender],{recheckError:true});assert.equal((await r.sendDeliveryReviewEmails(r.admin)).failed,1);assert.equal(r.sent.length,0);
 const empty=harness([]);assert.equal((await empty.sendDeliveryReviewEmails(empty.admin)).sent,0);
});
test('all languages ask for honest peer feedback and escape member supplied text',()=>{
 const h=harness([]);
 for(const lang of ['en','fr','sw','unknown'])for(const subject_role of ['sender','traveller']){
  const m=h.deliveryReviewEmail({...sender,lang,subject_role,subject_name:'<img src=x>',route:'<script> & route'});
  assert.match(m.html,/&lt;img/);assert.match(m.html,/&lt;script&gt; &amp; route/);assert.doesNotMatch(m.html,/<img|<script|undefined/);
  assert.match(m.html,/dashboard#review-delivery-123/);
 }
});
