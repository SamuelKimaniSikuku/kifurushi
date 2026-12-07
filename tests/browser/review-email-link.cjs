// Only synthetic, intercepted responses. No customer accounts, messages or emails.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const base=process.env.KIFURUSHI_TEST_BASE || 'http://127.0.0.1:3127';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const role of ['sender','traveler']){
   const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
   page.setDefaultTimeout(12000);
   const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',mid='33333333-3333-4333-8333-333333333333',pid='44444444-4444-4444-8444-444444444444';
   const user={id:uid,aud:'authenticated',role:'authenticated',email:'review-test@example.invalid',user_metadata:{full_name:'Test Member'},app_metadata:{provider:'email'}};
   const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'test-only'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
   const session={access_token:token,refresh_token:'test-only',expires_in:3600,token_type:'bearer',user};
   const errors=[],reviews=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname===new URL(base).hostname)return route.continue();
    if(url.hostname!=='bltaaidjhpkmwnsprenu.supabase.co')return route.abort();
    let data=[];const path=url.pathname;
    if(path==='/auth/v1/token')data=session;
    else if(path==='/auth/v1/user')data=user;
    else if(path==='/rest/v1/profiles')data={id:uid,full_name:'Test Member'};
    else if(path==='/rest/v1/memberships'||path==='/rest/v1/verifications'||path==='/rest/v1/contact_details')data=null;
    else if(path==='/rest/v1/matches')data=[{id:mid,trip_id:'trip',parcel_id:pid,requester_id:other,status:'accepted',updated_at:'2026-12-07T10:00:00Z',trip:{from_city:'Paris',to_city:'Nairobi',traveler_id:role==='traveler'?uid:other,remaining_kg:2,profile:{id:role==='traveler'?uid:other,full_name:'Test Traveller'}},parcel:{sender_id:role==='sender'?uid:other,weight_kg:1,profile:{id:role==='sender'?uid:other,full_name:'Test Sender'}}}];
    else if(path==='/rest/v1/rpc/my_delivery_feedback')data=[{match_id:mid,can_review:true,can_report_receipt:false,outcome:role==='sender'?'received':null}];
    else if(path==='/rest/v1/reviews'){
     if(req.method()==='POST'){
      const review=req.postDataJSON();assert.equal(review.author_id,uid);assert.equal(review.subject_id,other);assert.equal(review.match_id,mid);assert.equal(review.rating,4);
      data={...review,id:'review',created_at:new Date().toISOString(),author:{full_name:'Test Member'}};reviews.push(data);
     }else data=reviews;
    }else if(path.startsWith('/rest/v1/rpc/'))data=false;
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
   });
   const target='/dashboard?notice=55555555-5555-4555-8555-555555555555#review-'+mid;
   await page.goto(base+target);await page.waitForURL('**/auth?**');
   assert.equal(new URL(page.url()).searchParams.get('next'),target);
   await page.getByLabel('Email',{exact:true}).fill(user.email);
   await page.getByLabel('Password',{exact:true}).fill('test-only-password');
   await page.locator('button[type=submit]').click();
   const form=page.locator('#review-'+mid);await form.getByText(role==='sender'?'Rate your traveller':'Rate your sender',{exact:true}).waitFor();
   assert.equal(new URL(page.url()).hash,'#review-'+mid);
   await form.getByRole('radio',{name:'4 out of 5 stars',exact:true}).check({force:true});
   await form.getByRole('button',{name:'Share review',exact:true}).click();
   await form.getByText('Thank you — your review has been shared.',{exact:true}).waitFor();
   assert.equal(reviews.length,1);assert.equal(reviews[0].comment,null);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   await context.close();
  }
  console.log('PASS: sender and traveller email links survive sign-in and submit the correct peer review on mobile.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
