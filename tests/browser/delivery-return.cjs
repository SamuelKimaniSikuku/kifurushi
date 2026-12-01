// Exercise the real production build with intercepted sample API responses only.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const base=process.env.KIFURUSHI_TEST_BASE || 'http://127.0.0.1:3119';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
 const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
 const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',mid='33333333-3333-4333-8333-333333333333',pid='44444444-4444-4444-8444-444444444444';
 const user={id:uid,aud:'authenticated',role:'authenticated',email:'return-test@example.invalid',factors:[{id:'test-factor',factor_type:'totp',status:'verified'}],user_metadata:{full_name:'Sample Sender'},app_metadata:{provider:'email'}};
 const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',aal:'aal2',exp:Math.floor(Date.now()/1000)+3600},'test-only'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
 const session={access_token:token,refresh_token:'test-only',expires_in:3600,token_type:'bearer',user};
 let offers=[],adminMode=false,failMetrics=false;
 let status='accepted',role='sender',held=false,outcome=null,inspections=[],messages=[],failMessage=false,missing=false,otpRedirect=null;
 await page.route('https://bltaaidjhpkmwnsprenu.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;let data=[];
  const rejected=message=>route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({message})});
  if(path==='/auth/v1/token')data=session;
  else if(path==='/auth/v1/user')data=user;
  else if(path==='/auth/v1/otp'){otpRedirect=url.searchParams.get('redirect_to');assert.equal(req.postDataJSON().create_user,false);data={};}
  else if(path==='/rest/v1/matches')data=missing?[]:[{id:mid,trip_id:'test-trip',parcel_id:pid,requester_id:other,status,updated_at:new Date().toISOString(),code_hash:null,trip:{from_city:'Paris',to_city:'Nairobi',traveler_id:role==='traveler'?uid:other,remaining_kg:9,profile:{id:role==='traveler'?uid:other,full_name:'Sample Traveller'}},parcel:{sender_id:role==='sender'?uid:other,weight_kg:1,profile:{id:role==='sender'?uid:other,full_name:'Sample Sender'}}}];
  else if(path==='/rest/v1/rpc/is_admin')data=adminMode;
  else if(path==='/rest/v1/rpc/admin_matching_metrics')data={parcels:10,trips:5,requests:8,replied:7,bookings:6,emails_sent:12,emails_visited:4,unanswered:1,expired_parcels:0};
  else if(path==='/rest/v1/rpc/admin_delivery_engagement'){if(failMetrics)return rejected('Access denied');data={requests:8,accepted:6,agreed:5,collected:3,received:2,reviewed:1,whatsapp_opened:4,whatsapp_returned:2,awaiting_reply:1,awaiting_agreement:1,awaiting_collection:2,awaiting_receipt:1,awaiting_review:1,issues:0};}
  else if(path==='/rest/v1/rpc/delivery_offers_for_match')data=offers;
  else if(path==='/rest/v1/rpc/delivery_booking_summary')data={contents:'Clothing',weight_kg:1,depart_date:'2026-12-15',needed_by:'2026-12-20',offers};
  else if(path==='/rest/v1/rpc/record_delivery_engagement'){writes.push({engagement:req.postDataJSON()});data=null;}
  else if(path==='/rest/v1/rpc/propose_delivery_offer'){
   if(failMessage)return rejected('Temporary failure');
   const body=req.postDataJSON();offers=offers.map(o=>o.status==='pending'?{...o,status:'superseded'}:o);
   offers.unshift({id:body.p_id,match_id:mid,proposer_id:uid,amount:body.p_amount,currency:body.p_currency,handover:body.p_handover,collection_date:body.p_collection_date,delivery_date:body.p_delivery_date,weight_kg:1,status:'pending',created_at:new Date().toISOString()});data=offers;writes.push(body);
  }
  else if(path==='/rest/v1/rpc/advance_match'){assert.equal(status,'accepted');assert.equal(offers.length,0);status='escrow_paid';writes.push({prepare:req.postDataJSON()});data={id:mid,status};}
  else if(path==='/rest/v1/rpc/respond_delivery_offer'){
   const body=req.postDataJSON();offers=offers.map(o=>o.id===body.p_offer?{...o,status:body.p_accept?'accepted':'declined',responder_id:uid,responded_at:new Date().toISOString()}:o);if(body.p_accept)status='escrow_paid';data=offers;writes.push(body);
  }
  else if(path==='/rest/v1/rpc/my_delivery_feedback')data=missing?[]:[{match_id:mid,can_review:status==='released',can_report_receipt:role==='sender'&&!['requested','declined'].includes(status),outcome,request_availability:'available'}];
  else if(path==='/rest/v1/rpc/my_delivery_report')data={on_hold:held,my_verified:true,partner_verified:true,report:held?{id:'issue',status:'open'}:null};
  else if(path==='/rest/v1/rpc/match_contact')data='+33600000000';
  else if(path==='/rest/v1/parcel_declarations'){
   data={parcel_id:pid,version:1,items:[{description:'Clothing'}],photo_paths:[],declared_value_usd:null,declared_at:new Date().toISOString()};
   if(url.searchParams.get('parcel_id')?.startsWith('in.'))data=[data];
  }
  else if(path==='/rest/v1/match_inspections')data=inspections;
  else if(path==='/rest/v1/match_safety_refusals')data=url.searchParams.get('match_id')?.startsWith('in.')?[]:null;
  else if(path==='/rest/v1/messages'){
   if(req.method()==='POST'){
    if(failMessage)return rejected('Temporary failure');
    const body=req.postDataJSON();messages.push({id:'msg'+messages.length,...body,created_at:new Date().toISOString()});writes.push(body);data=null;
   }else data=messages;
  }
  else if(path==='/rest/v1/rpc/record_delivery_feedback'){
   outcome=req.postDataJSON().p_outcome;writes.push({receipt:outcome});if(outcome==='received')status='released';data=null;
  }
  else if(path==='/rest/v1/profiles')data={id:uid,full_name:'Sample Sender'};
  else if(path==='/rest/v1/memberships'||path==='/rest/v1/verifications'||path==='/rest/v1/contact_details')data=null;
  else if(path.startsWith('/rest/v1/rpc/'))data=false;
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 // Block every non-local external request beyond the mocked API (no real email or telemetry).
 await page.route('**/*',async route=>{
  const host=new URL(route.request().url()).hostname;
  if(host===new URL(base).hostname||host==='bltaaidjhpkmwnsprenu.supabase.co')return route.fallback();
  return route.abort();
 });
 const target='/dashboard?via=whatsapp#delivery-'+mid;
 await page.goto(base+target);
 await page.waitForURL('**/auth?**');
 assert.equal(new URL(page.url()).searchParams.get('next'),target);
 await page.getByLabel('Email',{exact:true}).fill(user.email);
 await page.getByLabel('Password',{exact:true}).fill('test-password');
 await page.locator('button[type=submit]').click();
 await page.getByRole('tab',{name:'Delivery details',exact:true}).waitFor();
 await page.waitForFunction(()=>document.querySelector('[role=tab][aria-selected=true]')?.textContent==='Delivery details');
 assert.equal(new URL(page.url()).hash,'#delivery-'+mid);
 const panel=page.locator('#details-panel-'+mid);
 await panel.getByText('Clothing',{exact:true}).waitFor();
 await page.getByRole('tab',{name:'Messages',exact:true}).click();
 await page.locator('section[aria-label="Booking summary"]').getByText('More options',{exact:true}).click();
 const wa=page.getByRole('link',{name:'WhatsApp',exact:true});await wa.waitFor();
 await page.screenshot({path:'/private/tmp/kifurushi-booking-card-mobile.png',fullPage:true});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.match(new URL(await wa.getAttribute('href')).searchParams.get('text'),new RegExp('#delivery-'+mid));
 // WhatsApp opens directly, with the private booking link included. Copy also preserves the target.
 await context.grantPermissions(['clipboard-read','clipboard-write']);
 await page.getByRole('button',{name:'Copy booking link',exact:true}).click();await page.getByText('Booking link copied',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://www.kifurushiapp.com'+target);
 assert.equal(await page.getByRole('dialog',{name:'Keep your booking details together',exact:true}).count(),0);
 await page.getByRole('button',{name:'Add details (optional)',exact:true}).click();
 // Offers preserve failed drafts and require the other participant's acceptance.
 await page.getByLabel('Total carrying fee',{exact:true}).fill('30');
 const pickup=new Date(Date.now()+86400000).toISOString().slice(0,10),arrival=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
 await page.getByText('Add handover details (optional)',{exact:true}).click();
 await page.getByLabel('Collection date (optional)',{exact:true}).fill(pickup);
 await page.getByLabel('Delivery date (optional)',{exact:true}).fill(arrival);
 await page.getByLabel('Collection and delivery arrangements',{exact:true}).fill('Collect on Friday in Paris; deliver to Nairobi.');
 await page.getByRole('button',{name:'Airport pickup',exact:true}).click();
 assert.equal(await page.getByLabel('Collection and delivery arrangements',{exact:true}).inputValue(),'Airport pickup\nCollect on Friday in Paris; deliver to Nairobi.');
 await page.getByRole('button',{name:'Meet in town',exact:true}).click();
 assert.equal(await page.getByLabel('Collection and delivery arrangements',{exact:true}).inputValue(),'Meet in town\nCollect on Friday in Paris; deliver to Nairobi.');
 failMessage=true;await page.getByRole('button',{name:'Send offer',exact:true}).click();
 await page.getByRole('alert').filter({hasText:'Could not update the offer'}).waitFor();
 assert.equal(await page.getByLabel('Total carrying fee',{exact:true}).inputValue(),'30');
 failMessage=false;await page.getByRole('button',{name:'Send offer',exact:true}).click();
 await page.getByText('Price offer',{exact:true}).first().waitFor();
 assert.equal(status,'accepted');const offersWritten=writes.filter(x=>x.p_amount!==undefined);assert.equal(offersWritten.length,1);assert.equal(offersWritten[0].p_amount,30);assert.equal(offersWritten[0].p_handover,'Meet in town\nCollect on Friday in Paris; deliver to Nairobi.');assert.equal(offersWritten[0].p_collection_date,pickup);assert.equal(offersWritten[0].p_delivery_date,arrival);assert(writes.some(x=>x.engagement?.p_kind==='whatsapp_returned'));
 assert.equal(await page.getByRole('button',{name:'Accept this price',exact:true}).count(),0);
 // A received counteroffer exposes the agreement actions.
 offers=[{...offers[0],id:'counteroffer',proposer_id:other,amount:32},...offers.map(o=>({...o,status:'superseded'}))];
 await page.reload();await page.locator('section[aria-label="Booking summary"]').getByText('More options',{exact:true}).click();await page.getByRole('button',{name:'Booking details',exact:true}).click();await page.getByRole('button',{name:'Accept this price',exact:true}).waitFor();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:'/private/tmp/kifurushi-offer-mobile.png',fullPage:true});
 await page.setViewportSize({width:320,height:568});
 await page.getByRole('button',{name:'Suggest another price',exact:true}).click();
 await page.getByLabel('Total carrying fee',{exact:true}).fill('31');
 const dialog=page.getByRole('dialog',{name:'Booking summary',exact:true});
 const bounds=await dialog.boundingBox();assert(bounds.y>=0&&bounds.y+bounds.height<=568&&bounds.width<=320);
 await page.screenshot({path:'/private/tmp/kifurushi-offer-small-phone.png',fullPage:false});
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:'Accept this price',exact:true}).click();
 await page.getByText('Price agreed',{exact:true}).first().waitFor();assert.equal(status,'escrow_paid');
 assert.equal(await page.getByRole('button',{name:'Suggest another price',exact:true}).count(),0);
 // Same conversation can move from chat to delivery after opening a return link.
 await page.goto(base+target);await panel.waitFor({state:'visible'});
 // Magic-link query retains destination when Supabase consumes/replaces its hash.
 await page.goto(base+'/dashboard?returnTo='+encodeURIComponent(target));
 await panel.waitFor({state:'visible'});await page.waitForURL('**#delivery-'+mid);
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'/private/tmp/kifurushi-return-desktop.png',fullPage:true});
 await page.getByRole('tab',{name:'Messages',exact:true}).click();
 await page.screenshot({path:'/private/tmp/kifurushi-booking-card-desktop.png',fullPage:true});
 await page.setViewportSize({width:320,height:568});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:'/private/tmp/kifurushi-booking-card-small-phone.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1000});
 // Sender receipt prompts remain truthful and don't silently confirm delivery.
 status='delivered';await page.reload();await page.getByRole('tab',{name:'Delivery details',exact:true}).click();await panel.getByRole('button',{name:'Everything received',exact:true}).waitFor();
 await page.getByRole('tab',{name:'Messages',exact:true}).click();
 await page.getByRole('link',{name:'Has the parcel arrived?',exact:true}).click();
 await panel.getByRole('button',{name:'Everything received',exact:true}).click();
 assert.equal(status,'delivered');await panel.getByRole('button',{name:'Save receipt',exact:true}).click();
 await panel.getByText('Delivery feedback saved: Everything received',{exact:true}).waitFor();assert.equal(status,'released');
 await page.getByRole('tab',{name:'Messages',exact:true}).click();
 assert.equal(await page.getByRole('link',{name:'Leave a review',exact:true}).getAttribute('href'),'#review-'+mid);
 // Held deliveries prompt support and cannot encourage collection.
 status='escrow_paid';outcome=null;held=true;await page.reload();
 await page.getByRole('link',{name:'View delivery issue',exact:true}).waitFor();
 assert.equal(await page.getByRole('link',{name:'Confirm collection',exact:true}).count(),0);
 // A missing/other-account booking never silently selects an unrelated conversation.
 missing=true;await page.goto(base+target);await page.reload();
 await page.getByRole('alert').filter({hasText:'This delivery isn’t available for this account'}).waitFor();
 // Accepting ends the booking step. Extra details can be omitted entirely.
 missing=false;held=false;outcome=null;status='accepted';role='traveler';offers=[];await page.goto(base+target);await page.reload();
 await page.getByText('Parcel accepted',{exact:true}).waitFor();assert.equal(await page.getByRole('dialog',{name:'Booking summary',exact:true}).isVisible(),false);
 await page.locator('section[aria-label="Booking summary"]').getByText('More options',{exact:true}).click();await page.getByRole('button',{name:'Add details (optional)',exact:true}).click();
 const simple=page.getByRole('dialog',{name:'Booking summary',exact:true});await simple.waitFor();
 assert(!await simple.getByLabel('Collection date (optional)',{exact:true}).isVisible());
 await page.setViewportSize({width:320,height:700});await simple.screenshot({path:'/private/tmp/kifurushi-simple-booking-mobile.png'});assert(await simple.evaluate(el=>el.scrollWidth<=el.clientWidth));
 await page.setViewportSize({width:1440,height:1000});await simple.screenshot({path:'/private/tmp/kifurushi-simple-booking-desktop.png'});
 await simple.getByLabel('Total carrying fee',{exact:true}).fill('10');await simple.getByRole('button',{name:'Send offer',exact:true}).click();await simple.waitFor({state:'hidden'});
 const feeOnly=writes.filter(x=>x.p_amount===10).at(-1);assert.equal(feeOnly.p_handover,'Collection and delivery to arrange in Messages.');assert.equal(feeOnly.p_collection_date,null);assert.equal(feeOnly.p_delivery_date,null);assert.equal(status,'accepted');
 offers=[];await page.reload();await page.getByRole('button',{name:'Check parcel at handover',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[aria-selected=\"true\"]')?.textContent?.includes('Delivery details')||document.getElementById('details-panel-33333333-3333-4333-8333-333333333333')?.offsetHeight>0);assert.equal(status,'escrow_paid');assert(writes.some(x=>x.prepare));assert.equal(offers.length,0);
 // Administrator reporting stays readable on both screen sizes and recovers from failures.
 adminMode=true;missing=false;await page.goto(base+'/admin/matching');
 await page.getByRole('heading',{name:'From request to delivery',exact:true}).waitFor();
 await page.getByText('WhatsApp links opened',{exact:true}).waitFor();
 await page.screenshot({path:'/private/tmp/kifurushi-activity-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const activity=page.locator('section[aria-labelledby="delivery-activity-title"]');
 await activity.scrollIntoViewIfNeeded();
 await activity.screenshot({path:'/private/tmp/kifurushi-activity-mobile.png'});
 failMetrics=true;await page.getByRole('button',{name:'Refresh',exact:true}).click();await page.getByRole('alert').filter({hasText:'Could not load delivery activity'}).waitFor();
 failMetrics=false;await page.getByRole('button',{name:'Refresh',exact:true}).click();await page.getByRole('alert').filter({hasText:'Could not load delivery activity'}).waitFor({state:'hidden'});
 // Magic-link request points to the return-aware URL; test API intercept prevents actual sending.
 await page.evaluate(()=>localStorage.clear());
 await page.goto(base+'/auth?mode=signin&next='+encodeURIComponent(target));
 await page.getByLabel('Email',{exact:true}).fill(user.email);
 await page.getByRole('button',{name:/email.*sign.in link|send.*sign.in link/i}).click();
 assert.equal(new URL(otpRedirect).searchParams.get('returnTo'),target);
 await page.goto(base+'/');
 const guide=page.locator('#how-it-works');
 await guide.getByRole('button',{name:'I’m travelling',exact:true}).click();
 await guide.getByRole('heading',{name:'Deliver and earn',exact:true}).waitFor();
 await guide.screenshot({path:'/private/tmp/kifurushi-guide-desktop.png'});
 await page.setViewportSize({width:390,height:844});
 await guide.getByRole('button',{name:'I’m sending a parcel',exact:true}).click();
 await guide.getByRole('heading',{name:'Confirm receipt',exact:true}).waitFor();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);
 console.log('PASS: mobile/desktop return links, password + email sign-in, price offers, counteroffer acceptance, receipt confirmation, review, holds and wrong-account handling; no live sends.');
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
