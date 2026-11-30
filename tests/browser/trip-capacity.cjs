// Test the real frontend with sample responses. All customer reads and writes are intercepted.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const base=process.env.KIFURUSHI_TEST_BASE||'http://127.0.0.1:3119';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
 page.setDefaultTimeout(15000);const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const uid='11111111-1111-4111-8111-111111111111',sender='22222222-2222-4222-8222-222222222222',mid='33333333-3333-4333-8333-333333333333',pid='44444444-4444-4444-8444-444444444444',tid='55555555-5555-4555-8555-555555555555';
 const user={id:uid,aud:'authenticated',role:'authenticated',email:'capacity-test@example.invalid',user_metadata:{full_name:'Test Traveller'},app_metadata:{provider:'email'}};
 const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'test-only'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
 const session={access_token:token,refresh_token:'test-only',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
 await context.addInitScript(({session})=>{localStorage.setItem('sb-bltaaidjhpkmwnsprenu-auth-token',JSON.stringify(session));localStorage.setItem('kifurushi.lang','en');},{session});
 let total=10,reserved=10,status='requested',fail=false,role='traveler';
 const future=new Date(Date.now()+14*86400000).toISOString().slice(0,10);
 const trip=()=>({id:tid,traveler_id:uid,from_city:'Paris',to_city:'Nairobi',from_country:'FR',to_country:'KE',depart_date:future,space_kg:total,booked_kg:reserved,remaining_kg:Number((total-reserved).toFixed(3)),status:'open',price_per_kg:10,categories:['documents'],created_at:new Date().toISOString(),profile:{id:uid,full_name:'Test Traveller'}});
 const parcel={id:pid,sender_id:sender,from_country:'FR',to_country:'KE',from_city:'Paris',to_city:'Nairobi',needed_by:future,weight_kg:.05,description:'Certificate',budget_usd:10,status:'open',categories:['certificates'],created_at:new Date().toISOString(),profile:{id:sender,full_name:'Test Sender'}};
 await page.route('https://bltaaidjhpkmwnsprenu.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;let data=[];
  if(path==='/auth/v1/user')data=user;
  else if(path==='/auth/v1/token')data=session;
  else if(path==='/rest/v1/profiles')data={id:uid,full_name:'Test Traveller'};
  else if(path==='/rest/v1/memberships')data={status:'active',plan:'yearly',provider:'trial',current_period_end:'infinity'};
  else if(path==='/rest/v1/trips'){
   if(req.method()==='PATCH'){
    writes.push(req.postDataJSON());assert.equal(url.searchParams.get('traveler_id'),'eq.'+uid);
    if(fail)return route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({message:'Temporary failure'})});
    total=req.postDataJSON().space_kg;data={space_kg:total,remaining_kg:total-reserved};
   }else data=[trip()];
  }
  else if(path==='/rest/v1/parcels')data=url.searchParams.has('sender_id')?[]:[{...parcel,id:'66666666-6666-4666-8666-666666666666',description:'Another certificate'}];
  else if(path==='/rest/v1/matches')data=[{id:mid,trip_id:tid,parcel_id:pid,requester_id:sender,status,updated_at:new Date().toISOString(),code_hash:null,trip:{...trip(),traveler_id:role==='traveler'?uid:sender},parcel:{...parcel,sender_id:role==='sender'?uid:sender}}];
  else if(path==='/rest/v1/rpc/my_delivery_feedback')data=[{match_id:mid,parcel_weight_kg:.05,remaining_kg:Number((total-reserved).toFixed(3)),request_availability:'available',can_review:false,can_report_receipt:false}];
  else if(path==='/rest/v1/rpc/my_delivery_report')data={on_hold:false,my_verified:true,partner_verified:true,report:null};
  else if(path==='/rest/v1/rpc/delivery_booking_summary')data={contents:'Certificate',weight_kg:.05,depart_date:future,needed_by:future,offers:[]};
  else if(path==='/rest/v1/rpc/delivery_offers_for_match')data=[];
  else if(path==='/rest/v1/rpc/respond_match'){assert.equal(req.postDataJSON().p_accept,true);assert(total-reserved>=.05);status='accepted';reserved=10.05;data={id:mid,status};writes.push({accepted:true});}
  else if(path==='/rest/v1/rpc/accept_match_with_capacity'){
   const body=req.postDataJSON();writes.push({combined:body});assert.equal(body.p_match_id,mid);assert(body.p_total_kg>=10.1);
   if(fail)return route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({message:'Temporary failure'})});
   total=body.p_total_kg;reserved=10.05;status='accepted';data={id:mid,status};
  }
  else if(path==='/rest/v1/parcel_declarations')data=url.searchParams.get('parcel_id')?.startsWith('in.')?[]:null;
  else if(path==='/rest/v1/match_safety_refusals'||path==='/rest/v1/contact_details'||path==='/rest/v1/verifications')data=null;
  else if(path.startsWith('/rest/v1/rpc/'))data=false;
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.route('**/*',route=>[new URL(base).hostname,'bltaaidjhpkmwnsprenu.supabase.co'].includes(new URL(route.request().url()).hostname)?route.fallback():route.abort());
 await page.goto(base+'/dashboard#delivery-'+mid);
 const panel=page.locator('#details-panel-'+mid);await panel.getByText('This trip is full.',{exact:false}).waitFor();
 const capacity=panel.getByRole('region',{name:'Your trip capacity'});
 assert(!await panel.getByRole('button',{name:'Accept request',exact:true}).isDisabled());assert.match(await capacity.innerText(),/Reserved\s+10 kg\s+Available\s+0 kg/);
 await capacity.getByRole('button',{name:'Edit capacity',exact:true}).click();
 const input=capacity.getByLabel('Total space you can carry (kg)',{exact:true});await input.fill('9');await capacity.getByRole('button',{name:'Save capacity',exact:true}).click();
 await capacity.getByText('Total capacity cannot be less than the weight already reserved.').waitFor();assert.equal(writes.length,0);
 await input.fill('11');fail=true;await capacity.getByRole('button',{name:'Save capacity',exact:true}).click();await capacity.getByRole('alert').waitFor();assert.equal(await input.inputValue(),'11');
 fail=false;await capacity.getByRole('button',{name:'Save capacity',exact:true}).click();await capacity.getByText('Capacity updated.',{exact:true}).waitFor();
 await page.waitForFunction(()=>!Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Accept request')?.disabled);
 assert.match(await capacity.innerText(),/Total\s+11 kg\s+Reserved\s+10 kg\s+Available\s+1 kg/);
 await page.setViewportSize({width:320,height:700});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await capacity.screenshot({path:'/private/tmp/kifurushi-capacity-mobile.png'});
 await panel.getByRole('button',{name:'Accept request',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[aria-label="Your trip capacity"]')?.textContent.includes('10.05 kg'));
 assert.match(await capacity.innerText(),/Reserved\s+10.05 kg\s+Available\s+0.95 kg/);
 await page.setViewportSize({width:1440,height:1000});await capacity.screenshot({path:'/private/tmp/kifurushi-capacity-desktop.png'});
 await capacity.getByRole('link',{name:'View bookings',exact:true}).click();await page.getByRole('heading',{name:'Parcels for your trip',exact:true}).waitFor();await page.getByRole('heading',{name:'Another certificate',exact:true}).waitFor();
 // Editing from My listings keeps matching available after a booking.
 const listingCapacity=page.getByRole('region',{name:'Your trip capacity'});await listingCapacity.getByRole('button',{name:'Edit capacity',exact:true}).click();await listingCapacity.getByLabel('Total space you can carry (kg)',{exact:true}).fill('12');await listingCapacity.getByRole('button',{name:'Save capacity',exact:true}).click();await listingCapacity.getByText('Capacity updated.',{exact:true}).waitFor();
 assert.equal(total,12);assert(writes.filter(w=>w.space_kg).every(w=>Object.keys(w).length===1));
 // A full trip can now be accepted directly, with explicit confirmation of extra space.
 total=10;reserved=10;status='requested';await page.goto(base+'/dashboard#delivery-'+mid);
 await panel.getByRole('button',{name:'Accept request',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Confirm space for this parcel',exact:true});await dialog.waitFor();
 const confirmed=dialog.getByLabel('Total space you can carry (kg)',{exact:true});assert.equal(await confirmed.inputValue(),'10.1');
 const before=writes.length;await dialog.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(writes.length,before);assert.equal(total,10);assert.equal(status,'requested');
 await panel.getByRole('button',{name:'Accept request',exact:true}).click();await dialog.waitFor();
 await page.setViewportSize({width:320,height:700});await dialog.screenshot({path:'/private/tmp/kifurushi-accept-capacity-mobile.png'});assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
 await page.setViewportSize({width:1440,height:1000});await dialog.screenshot({path:'/private/tmp/kifurushi-accept-capacity-desktop.png'});
 await confirmed.fill('10');await dialog.getByRole('button',{name:'Confirm space and accept',exact:true}).click();await dialog.getByRole('alert').waitFor();assert.equal(writes.length,before);
 await confirmed.fill('10.1');fail=true;await dialog.getByRole('button',{name:'Confirm space and accept',exact:true}).click();await dialog.getByText('Could not confirm acceptance.',{exact:false}).waitFor();assert.equal(total,10);assert.equal(status,'requested');
 fail=false;await dialog.getByRole('button',{name:'Confirm space and accept',exact:true}).click();await dialog.waitFor({state:'hidden'});
 await page.waitForFunction(()=>document.querySelector('[aria-label="Your trip capacity"]')?.textContent.includes('10.05 kg'));
 assert.equal(status,'accepted');assert.equal(total,10.1);assert.match(await capacity.innerText(),/Reserved\s+10.05 kg\s+Available\s+0.05 kg/);
 role='sender';await page.reload();await page.locator('#details-panel-'+mid).waitFor();assert.equal(await page.getByRole('button',{name:'Edit capacity',exact:true}).count(),0);
 assert.deepEqual(errors,[]);console.log('PASS: full-trip acceptance confirmation, cancellation without writes, combined-action retry, capacity editing, ownership, preserved reservations, 50 g acceptance, mobile/desktop and matching. All writes mocked.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
