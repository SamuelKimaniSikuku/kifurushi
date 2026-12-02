const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {platformReviewSchema}=require('../lib/platformReviews.ts');
const {platformReviewEmail}=require('../supabase/functions/_shared/platform-review-copy.ts');
test('stars alone are enough; consent is independent of rating and comment',()=>{
 for(const rating of [1,2,3,4,5]) assert.ok(platformReviewSchema.safeParse({rating,comment:'',featureConsent:false}).success);
 assert.equal(platformReviewSchema.parse({rating:1,comment:'  Needs work  ',featureConsent:false}).comment,'Needs work');
 for(const rating of [0,6,1.5,'5',null])assert.equal(platformReviewSchema.safeParse({rating,comment:'',featureConsent:false}).success,false);
 assert.equal(platformReviewSchema.safeParse({rating:5,comment:'a'.repeat(301),featureConsent:true}).success,false);
});
test('all reminder languages explain platform feedback and open the short review link',()=>{
 for(const lang of ['en','fr','sw','unknown']){
  const m=platformReviewEmail(lang);assert.ok(m.subject.length);assert.match(m.html,/href="https:\/\/www.kifurushiapp.com\/review"/);assert.doesNotMatch(m.html,/mailto:|\/dashboard/);
 }
 assert.match(platformReviewEmail('en').html,/one-time reminder/);
});
function harness(seed,opts={}){
 const sent=[];const ctx={exports:{},Set,platformReviewEmail,sendTrackedEmail:async(a,input)=>{sent.push(input);return !opts.failed;}};
 const source=fs.readFileSync('supabase/functions/_shared/platform-review-followups.ts','utf8').replace(/^import .*\n/gm,'');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,ctx);
 const admin={rpc:async(name,args)=>({data:args?(opts.reviewed?[]:seed.filter(r=>r.recipient_id===args.p_user_id)):seed,error:args&&opts.readError?Error('Read failed'):null}),auth:{admin:{getUserById:async id=>({data:{user:{email:opts.alias?'member+test@example.invalid':id+'@example.invalid'}},error:null})}}};
 return {...ctx.exports,sent,admin};
}
const row={recipient_id:'member',match_id:'delivery',lang:'en'};
test('one reminder per member, shared cooldown, stable retry key across deliveries',async()=>{
 const h=harness([row,{...row,match_id:'other'}]);const seen=new Set();await h.sendPlatformReviewFollowups(h.admin,seen,false);assert.equal(h.sent.length,1);assert.equal(h.sent[0].key,'platform-review-reminder/member');assert.equal(h.sent[0].reminder,true);await h.sendPlatformReviewFollowups(h.admin,seen,false);assert.equal(h.sent.length,1);
});
test('submitted reviews, lookup failures and test accounts never get a reminder',async()=>{
 for(const opts of [{reviewed:true},{alias:true}]){const h=harness([row],opts);await h.sendPlatformReviewFollowups(h.admin,new Set(),false);assert.equal(h.sent.length,0);}
 const h=harness([row],{readError:true});await assert.rejects(h.sendPlatformReviewFollowups(h.admin,new Set(),false),/Read failed/);assert.equal(h.sent.length,0);
});
test('preview sends nothing, failed sends remain retryable and already-notified people are skipped',async()=>{
 let h=harness([row]);const result=await h.sendPlatformReviewFollowups(h.admin,new Set(),true);assert.equal(result.sent,0);assert.equal(result.planned.platform_review,1);assert.equal(h.sent.length,0);
 h=harness([row],{failed:true});const seen=new Set();await h.sendPlatformReviewFollowups(h.admin,seen,false);assert.equal(seen.size,0);
 h=harness([row]);await h.sendPlatformReviewFollowups(h.admin,new Set(['member']),false);assert.equal(h.sent.length,0);
});
