// Real local production UI, synthetic users and intercepted API writes only.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const base=process.env.KIFURUSHI_TEST_BASE||'http://127.0.0.1:3123';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
  const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',mid='33333333-3333-4333-8333-333333333333',pid='44444444-4444-4444-8444-444444444444';
  const user={id:uid,aud:'authenticated',role:'authenticated',email:'chat-test@example.invalid',user_metadata:{full_name:'Sample Traveller'},app_metadata:{provider:'email'}};
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'test-only'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
  const session={access_token:token,refresh_token:'test-only',expires_in:3600,token_type:'bearer',user};
  let closed=false,status='accepted',stage='collected',fail=false,cancelWrites=0,closeWrites=0;
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
  await page.route('https://bltaaidjhpkmwnsprenu.supabase.co/**',async route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;let data=[];
   if(path==='/auth/v1/token')data=session;
   else if(path==='/auth/v1/user')data=user;
   else if(path==='/rest/v1/matches')data=[{id:mid,trip_id:'test-trip',parcel_id:pid,requester_id:other,status,updated_at:'2026-12-03T08:00:00Z',code_hash:null,trip:{from_city:'Paris',to_city:'Nairobi',traveler_id:uid,remaining_kg:9,profile:{id:uid,full_name:'Sample Traveller'}},parcel:{sender_id:other,weight_kg:1,profile:{id:other,full_name:'Sample Sender'}}}];
   else if(path==='/rest/v1/rpc/my_parcel_tracking')data=[{match_id:mid,title:'Two bottles',route:'Paris → Nairobi',role:'traveler',partner_id:other,partner_name:'Sample Sender',traveler_verified:true,receipt:null,held:false,journey:stage?[{stage,createdAt:'2026-12-03T08:00:00Z'}]:[]}];
   else if(path==='/rest/v1/rpc/my_closed_conversations')data=closed?[mid]:[];
   else if(path==='/rest/v1/rpc/set_conversation_closed'){
    closeWrites++;assert.equal(req.postDataJSON().p_match,mid);
    if(fail)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Test temporary failure'})});
    closed=req.postDataJSON().p_closed;data=null;
   }
   else if(path==='/rest/v1/rpc/cancel_booking'){
    cancelWrites++;assert.deepEqual(req.postDataJSON(),{p_match:mid,p_reason:'found_someone_else',p_collection_mistake:true});status='cancelled';data={id:mid,status};
   }
   else if(path==='/rest/v1/rpc/delivery_booking_summary')data={contents:'Two bottles',weight_kg:1,offers:[]};
   else if(path==='/rest/v1/rpc/my_delivery_feedback')data=[{match_id:mid,can_review:false,can_report_receipt:false,outcome:null,request_availability:'available'}];
   else if(path==='/rest/v1/rpc/my_delivery_report')data={on_hold:false,my_verified:true,partner_verified:true,report:null};
   else if(path==='/rest/v1/rpc/match_contact')data=null;
   else if(path==='/rest/v1/parcel_declarations'){
    data={parcel_id:pid,version:1,items:[{description:'Two bottles'}],photo_paths:[],declared_at:'2026-12-03T08:00:00Z'};
    if(url.searchParams.get('parcel_id')?.startsWith('in.'))data=[data];
   }
   else if(path==='/rest/v1/match_safety_refusals')data=url.searchParams.get('match_id')?.startsWith('in.')?[]:null;
   else if(path==='/rest/v1/messages')data=[{id:'sample-message',match_id:mid,sender_id:other,body:'Sorry, I found another traveller.',created_at:'2026-12-03T08:05:00Z'}];
   else if(path==='/rest/v1/profiles')data={id:uid,full_name:'Sample Traveller'};
   else if(['/rest/v1/memberships','/rest/v1/verifications','/rest/v1/contact_details'].includes(path))data=null;
   else if(path.startsWith('/rest/v1/rpc/'))data=false;
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
  });
  await page.route('**/*',async route=>{
   const host=new URL(route.request().url()).hostname;
   if(host===new URL(base).hostname||host==='bltaaidjhpkmwnsprenu.supabase.co')return route.fallback();
   return route.abort();
  });
  const target=base+'/dashboard#messages-'+mid;
  await page.goto(target);await page.waitForURL('**/auth?**');
  await page.getByLabel('Email',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill('test-password');
  await page.locator('button[type=submit]').click();
  await page.getByRole('button',{name:'Close chat',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Check parcel at handover',exact:true}).count(),0);
  await page.getByRole('button',{name:'Close chat',exact:true}).click();
  let modal=page.getByRole('dialog',{name:'Close chat',exact:true});await modal.waitFor();
  await modal.getByText('This does not cancel the booking.',{exact:false}).waitFor();
  await modal.getByRole('button',{name:'Go back',exact:true}).click();assert.equal(closeWrites,0);
  await page.getByRole('button',{name:'Close chat',exact:true}).click();fail=true;
  await modal.getByRole('button',{name:'Close chat',exact:true}).click();await modal.getByRole('alert').waitFor();
  assert.equal(closed,false);fail=false;
  await modal.getByRole('button',{name:'Close chat',exact:true}).click();
  await page.getByRole('button',{name:'Reopen chat',exact:true}).waitFor();assert.equal(status,'accepted');
  await page.reload();await page.getByRole('button',{name:'Reopen chat',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'History',exact:true}).getAttribute('aria-pressed'),'true');
  await page.getByRole('button',{name:'Reopen chat',exact:true}).click();await page.getByRole('button',{name:'Close chat',exact:true}).waitFor();
  assert.equal(closed,false);
  await page.getByRole('button',{name:'Cancel booking',exact:true}).click();
  modal=page.getByRole('dialog',{name:'Cancel booking',exact:true});await modal.waitFor();
  assert.equal(await modal.getByRole('button',{name:'Cancel booking',exact:true}).isEnabled(),false);
  await page.screenshot({path:'/private/tmp/kifurushi-cancel-chat-mobile.png',fullPage:true});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await modal.getByLabel('Collection was marked by mistake. I do not have this parcel.',{exact:true}).check();
  await modal.getByRole('button',{name:'Cancel booking',exact:true}).click();
  await page.getByText('Booking cancelled. The conversation is kept in History.',{exact:true}).waitFor();
  assert.equal(cancelWrites,1);assert.equal(status,'cancelled');
  await page.getByRole('tabpanel',{name:'Messages',exact:true}).getByText('Sorry, I found another traveller.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Cancel booking',exact:true}).waitFor({state:'hidden'});
  await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='History'&&b.getAttribute('aria-pressed')==='true'));
  status='accepted';stage='in_transit';await page.setViewportSize({width:1280,height:900});await page.reload();
  await page.getByRole('button',{name:'Close chat',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Cancel booking',exact:true}).count(),0);
  await page.getByRole('button',{name:'Close chat',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Close chat',exact:true}).click();
  await page.getByRole('button',{name:'Reopen chat',exact:true}).waitFor();
  await page.screenshot({path:'/private/tmp/kifurushi-closed-chat-desktop.png',fullPage:true});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS: close/reopen, History persistence, failure retry, preserved messages, cancellation confirmation, in-transit guard, mobile and desktop. No real API writes.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
