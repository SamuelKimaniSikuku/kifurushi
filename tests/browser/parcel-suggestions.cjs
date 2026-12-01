// Exercise recommendations and recovery with intercepted sample responses only.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const base=process.env.KIFURUSHI_TEST_BASE||'http://127.0.0.1:3119';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
 page.setDefaultTimeout(15000);const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',pid='44444444-4444-4444-8444-444444444444',mid='55555555-5555-4555-8555-555555555555';
 const user={id:uid,aud:'authenticated',role:'authenticated',email:'suggestions@example.invalid',user_metadata:{full_name:'Sample Sender'},app_metadata:{provider:'email'}};
 const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'test-only'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
 const session={access_token:token,refresh_token:'test-only',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
 await context.addInitScript(({session})=>{localStorage.setItem('sb-bltaaidjhpkmwnsprenu-auth-token',JSON.stringify(session));localStorage.setItem('kifurushi.lang','en');},{session});
 const future=new Date(Date.now()+14*86400000).toISOString().slice(0,10),created=new Date().toISOString();
 let trips=[0,1,2,3].map((n)=>({id:`33333333-3333-4333-8333-33333333333${n}`,traveler_id:other,from_country:'FR',from_city:n===2?'Lyon':'Paris',to_country:'KE',to_city:'Nairobi',depart_date:future,space_kg:2,remaining_kg:n===3?0:2,booked_kg:n===3?2:0,price_per_kg:10+n,categories:['certificates'],created_at:created,profile:{id:other,full_name:`Sample Traveller ${n+1}`,id_verified:n===0,rating:null,deliveries_completed:0},notes:n===0?'Airport pickup only.':''}));
 const parcel={id:pid,status:'open',sender_id:uid,from_country:'FR',from_city:'Paris',to_country:'KE',to_city:'Nairobi',needed_by:future,weight_kg:.3,description:'A certificate',item_count:1,package_type:'envelope',weight_kind:'measured',budget_usd:10,categories:['certificates'],created_at:created,profile:{id:uid,full_name:'Sample Sender'}};
 let matches=[],failRequest=false;
 await page.route('https://bltaaidjhpkmwnsprenu.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;let data=[];
  if(path==='/auth/v1/user')data=user;
  else if(path==='/auth/v1/token')data=session;
  else if(path==='/rest/v1/profiles')data=parcel.profile;
  else if(path==='/rest/v1/memberships')data={status:'active',plan:'yearly',provider:'trial',current_period_end:'infinity'};
  else if(path==='/rest/v1/trips')data=url.searchParams.has('traveler_id')?[]:trips;
  else if(path==='/rest/v1/parcels')data=url.searchParams.get('select')==='id'?[]:[parcel];
  else if(path==='/rest/v1/matches'){
   if(req.method()==='POST'){
    if(failRequest)return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({message:'Availability changed. Please try another traveller.'})});
    const body=req.postDataJSON();writes.push(body);const trip=trips.find(t=>t.id===body.trip_id);matches=[{id:mid,trip_id:trip.id,parcel_id:pid,requester_id:uid,status:'requested',updated_at:created,trip:{...trip},parcel}];data={id:mid};
   }else data=matches;
  }
  else if(path==='/rest/v1/rpc/my_delivery_feedback')data=matches.map(m=>({match_id:m.id,request_availability:'available',can_review:false,can_report_receipt:false}));
  else if(path==='/rest/v1/rpc/delivery_booking_summary')data={contents:parcel.description,weight_kg:parcel.weight_kg,depart_date:future,needed_by:future,offers:[]};
  else if(path==='/rest/v1/rpc/my_delivery_report')data={on_hold:false,my_verified:true,partner_verified:true,report:null};
  else if(path==='/rest/v1/verifications'||path==='/rest/v1/contact_details')data=null;
  else if(path.startsWith('/rest/v1/rpc/'))data=false;
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.route('**/*',route=>[new URL(base).hostname,'bltaaidjhpkmwnsprenu.supabase.co'].includes(new URL(route.request().url()).hostname)?route.fallback():route.abort());
 const listing=base+'/dashboard/listings?kind=parcel&id='+pid+'&posted=1';
 await page.goto(listing);await page.getByRole('heading',{name:'Travellers who may fit',exact:true}).waitFor();
 assert.equal(await page.locator('article').count(),3);assert.equal(writes.length,0);
 const first=page.locator('article').first();await first.getByText('USD 3.00',{exact:true}).waitFor();await first.getByText('Accepts your item types',{exact:true}).waitFor();await first.getByText('Airport pickup only.',{exact:true}).waitFor();
 await page.setViewportSize({width:320,height:700});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'/private/tmp/kifurushi-suggestions-mobile.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'/private/tmp/kifurushi-suggestions-desktop.png',fullPage:true});
 await page.getByRole('button',{name:'Show more travellers (1)',exact:true}).click();assert.equal(await page.locator('article').count(),4);await page.getByText('Extra space needs confirmation',{exact:true}).waitFor();
 failRequest=true;await first.getByRole('button',{name:'Send request',exact:true}).click();await page.getByRole('alert').filter({hasText:'Availability changed'}).waitFor();assert.equal(writes.length,0);
 failRequest=false;await first.getByRole('button',{name:'Send request',exact:true}).click();await page.waitForURL('**/dashboard#messages-'+mid);assert.equal(writes.length,1);assert.equal(writes[0].parcel_id,pid);
 await page.goto(listing);await first.getByRole('button',{name:'Open conversation',exact:true}).click();await page.waitForURL('**/dashboard#messages-'+mid);assert.equal(writes.length,1);
 matches=[];parcel.weight_kg=null;await page.goto(listing);await first.getByText('Weight to agree',{exact:true}).waitFor();assert.equal(await first.getByText('USD 0.00',{exact:true}).count(),0);
 trips=[];await page.reload();await page.getByRole('heading',{name:'No suitable traveller yet',exact:true}).waitFor();await page.getByText(/Keep this parcel open/).waitFor();assert.equal(await page.getByRole('button',{name:'Send request',exact:true}).count(),0);
 await page.goto(base+'/post/parcel?fromCountry=FR&toCountry=KE');await page.locator('#description').fill('A private draft');
 await page.reload();await page.getByRole('button',{name:'Start a new parcel',exact:true}).click();assert.equal(await page.locator('#description').inputValue(),'');assert.equal(await page.locator('#fromCountry').inputValue(),'FR');
 // A different member's draft is not restored; unavailable browser storage does not block the form.
 await page.evaluate(({uid})=>{localStorage.removeItem('kifurushi.parcel-draft.v1.'+uid);localStorage.setItem('kifurushi.parcel-draft.v1.someone-else',JSON.stringify({form:{description:'Private'}}));},{uid});
 await page.goto(base+'/post/parcel');assert.equal(await page.getByRole('button',{name:'Continue draft',exact:true}).count(),0);
 await page.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.startsWith('kifurushi.parcel-draft.'))throw new Error('Storage disabled');return original.call(this,key,value);};});
 await page.reload();await page.locator('#description').fill('Certificate');await page.getByText(/Draft could not be saved on this device/).waitFor();assert(!(await page.getByRole('button',{name:'Continue',exact:true}).isDisabled()));
 assert.deepEqual(errors,[]);console.log('PASS: top-three recommendations, genuine estimates and fit reasons, full-trip requests, request failures, reopening without duplicate requests, no-match help, unknown weight, draft discard/account isolation/storage failure. All writes mocked.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
