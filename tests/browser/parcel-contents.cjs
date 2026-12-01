// Real app pages with sample API responses; never writes to the live service.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const base=process.env.KIFURUSHI_TEST_BASE || 'http://127.0.0.1:3119';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
 page.setDefaultTimeout(12000);const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',tid='33333333-3333-4333-8333-333333333333',pid='44444444-4444-4444-8444-444444444444';
 const user={id:uid,aud:'authenticated',role:'authenticated',email:'contents-test@example.invalid',user_metadata:{full_name:'Sample Sender'},app_metadata:{provider:'email'}};
 const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'test-only'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
 const session={access_token:token,refresh_token:'test-only',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
 await context.addInitScript(({session})=>{localStorage.setItem('sb-bltaaidjhpkmwnsprenu-auth-token',JSON.stringify(session));localStorage.setItem('kifurushi.lang','en');},{session});
 const future=new Date(Date.now()+14*86400000).toISOString().slice(0,10);
 const trip={id:tid,traveler_id:other,from_country:'FR',from_city:'Paris',to_country:'KE',to_city:'Nairobi',depart_date:future,space_kg:2,remaining_kg:0,booked_kg:2,price_per_kg:10,categories:['certificates'],created_at:new Date().toISOString(),profile:{id:other,full_name:'Sample Traveller',id_verified:true,rating:null,deliveries_completed:0}};
 let failSave=false,showTrip=false,showParcel=false;
 const parcel={id:pid,sender_id:other,from_country:'FR',from_city:'Paris',to_country:'KE',to_city:'Nairobi',needed_by:future,weight_kg:0.05,description:'One birth certificate in an envelope',item_count:1,package_type:'envelope',weight_kind:'measured',budget_usd:10,categories:['certificates'],created_at:new Date().toISOString(),profile:{id:other,full_name:'Sample Sender',id_verified:false,rating:null}};
 await page.route('https://bltaaidjhpkmwnsprenu.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;let data=[];
  if(path==='/auth/v1/token')data=session;
  else if(path==='/auth/v1/user')data=user;
  else if(path==='/rest/v1/memberships')data={status:'active',plan:'yearly',provider:'trial',created_at:new Date().toISOString(),current_period_end:'infinity'};
  else if(path==='/rest/v1/profiles')data={id:uid,full_name:'Sample Sender'};
  else if(path==='/rest/v1/rpc/save_parcel'){
   if(failSave)return route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({message:'Temporary save failure'})});
   writes.push({type:'parcel',body:req.postDataJSON()});data=pid;
  }
  else if(path==='/rest/v1/trips' && req.method()==='POST'){writes.push({type:'trip',body:req.postDataJSON()});data={id:tid};}
  else if(path==='/rest/v1/trips'){assert(!url.searchParams.has('remaining_kg'),'full trips must not be excluded');data=showTrip?[trip]:[];}
  else if(path==='/rest/v1/parcels')data=showParcel?[parcel]:[];
  else if(path==='/rest/v1/matches' && req.method()==='POST'){writes.push({type:'match',body:req.postDataJSON()});data={id:'match'};}
  else if(path.startsWith('/rest/v1/rpc/'))data=false;
  else if(path==='/rest/v1/verifications'||path==='/rest/v1/contact_details')data=null;
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.route('**/*',route=>{
  const host=new URL(route.request().url()).hostname;
  return host===new URL(base).hostname||host==='bltaaidjhpkmwnsprenu.supabase.co'?route.fallback():route.abort();
 });
 await page.goto(base+'/post/parcel');await page.locator('#description').waitFor();
 assert.equal(await page.locator('#fromCountry').isVisible(),false);
 assert.equal(await page.locator('#weightKg').inputValue(),'');assert.equal(await page.locator('#budgetUsd').inputValue(),'');
 await page.getByRole('button',{name:'1 certificate Envelope',exact:true}).click();
 assert.equal(await page.locator('#description').inputValue(),'1 certificate');
 assert.equal(await page.locator('#packageType').inputValue(),'envelope');
 await page.getByLabel('Weight unit',{exact:true}).selectOption('g');await page.locator('#weightKg').fill('50');await page.getByLabel('How was the weight found?').selectOption('measured');
 await page.locator('#description').fill('One birth certificate in an envelope');
 await page.getByText('More details (optional)',{exact:true}).click();await page.locator('#itemCount').fill('1');
 await page.getByRole('button',{name:'📜 Certificates',exact:true}).click();
 await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByText('Choose at least one item type.',{exact:true}).waitFor();assert.equal(writes.length,0);
 // Validation must survive the touched-field effect, not flash for one render.
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 assert(await page.getByText('Choose at least one item type.',{exact:true}).isVisible());
 // Suggestions require an explicit choice; they never silently classify a parcel.
 assert.equal(await page.getByRole('button',{name:'📜 Certificates',exact:true}).getAttribute('aria-pressed'),'false');
 await page.getByRole('button',{name:'Use these types',exact:true}).click();
 await page.getByRole('button',{name:'Continue',exact:true}).click();
 await page.locator('#fromCountry').selectOption('FR');await page.locator('#fromCity').fill('Paris');await page.locator('#toCountry').selectOption('KE');await page.locator('#toCity').fill('Nairobi');await page.locator('#neededBy').fill(future);await page.locator('#budgetUsd').fill('10');
 await page.screenshot({path:'/private/tmp/kifurushi-journey-route-mobile.png',fullPage:true});
 await page.getByRole('button',{name:'Continue',exact:true}).click();await page.locator('#parcel-declaration input[type=checkbox]').check();
 // Reloading restores text only after the member chooses to continue. Safety confirmation resets.
 await page.reload();await page.getByRole('button',{name:'Continue draft',exact:true}).click();
 assert.equal(await page.locator('#description').inputValue(),'One birth certificate in an envelope');
 assert.equal(await page.locator('#fromCountry').inputValue(),'FR');
 assert.equal(await page.locator('#parcel-declaration input[type=checkbox]').isChecked(),false);
 await page.locator('#parcel-declaration input[type=checkbox]').check();
 await page.screenshot({path:'/private/tmp/kifurushi-journey-review-mobile.png',fullPage:true});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 failSave=true;await page.locator('button[type=submit]').click();await page.getByText('Temporary save failure',{exact:true}).waitFor();assert.equal(await page.locator('#description').inputValue(),'One birth certificate in an envelope');
 failSave=false;await page.locator('button[type=submit]').click();await page.waitForURL('**/dashboard/listings?**');
 assert.equal(await page.evaluate(uid=>localStorage.getItem('kifurushi.parcel-draft.v1.'+uid),uid),null);
 const saved=writes.find(x=>x.type==='parcel').body;assert.equal(saved.p_parcel.weightKg,0.05);assert.equal(saved.p_parcel.itemCount,1);assert.equal(saved.p_parcel.packageType,'envelope');assert.equal(saved.p_parcel.weightKind,'measured');assert.deepEqual(saved.p_parcel.categories,['certificates']);assert.deepEqual(saved.p_photo_paths,[]);
 // A name example chooses explicit packaging; editing it never leaves a guessed item count.
 await page.goto(base+'/post/parcel');await page.getByRole('button',{name:'3 dresses Bag',exact:true}).waitFor();
 await page.getByRole('button',{name:'3 dresses Bag',exact:true}).click();
 assert.equal(await page.locator('#packageType').inputValue(),'bag');
 await page.locator('#description').fill('4 dresses in a shopping bag');assert.equal(await page.locator('#itemCount').inputValue(),'');
 await page.locator('#packageType').selectOption('not_sure');assert.equal(await page.locator('#packageType').inputValue(),'not_sure');await page.locator('#packageType').selectOption('bag');
 await page.setViewportSize({width:320,height:568});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:'/private/tmp/kifurushi-journey-parcel-mobile.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'/private/tmp/kifurushi-journey-parcel-desktop.png',fullPage:true});
 await page.getByRole('button',{name:'Continue',exact:true}).click();
 await page.locator('#fromCountry').selectOption('FR');await page.locator('#fromCity').fill('Paris');await page.locator('#toCountry').selectOption('KE');await page.locator('#toCity').fill('Nairobi');await page.locator('#neededBy').fill(future);await page.locator('#budgetUsd').fill('20');
 await page.getByRole('button',{name:'Continue',exact:true}).click();await page.locator('#parcel-declaration input[type=checkbox]').check();
 await page.getByRole('button',{name:'Edit',exact:true}).first().click();await page.locator('#description').fill('4 dresses');
 await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByRole('button',{name:'Continue',exact:true}).click();assert(!await page.locator('#parcel-declaration input[type=checkbox]').isChecked());
 await page.locator('#parcel-declaration input[type=checkbox]').check();await page.locator('button[type=submit]').click();await page.waitForURL('**/dashboard/listings?**');
 const bag=writes.filter(x=>x.type==='parcel')[1].body;assert.equal(bag.p_parcel.packageType,'bag');assert.equal(bag.p_parcel.description,'4 dresses');assert.equal(bag.p_parcel.itemCount,null);assert.equal(bag.p_parcel.weightKg,null);assert.deepEqual(bag.p_parcel.categories,['clothing']);
 await page.goto(base+'/post/trip');await page.locator('#cats').waitFor();assert.equal(await page.locator('#cats button[aria-pressed=true]').count(),0);
 await page.getByRole('button',{name:'🔒 Certificates only',exact:true}).click();assert.equal(await page.locator('#cats button[aria-pressed=true]').count(),1);
 await page.locator('#fromCountry').selectOption('FR');await page.locator('#fromCity').fill('Paris');await page.locator('#toCountry').selectOption('KE');await page.locator('#toCity').fill('Nairobi');await page.locator('#departDate').fill(future);
 await page.setViewportSize({width:1440,height:1000});await page.locator('#cats').scrollIntoViewIfNeeded();await page.screenshot({path:'/private/tmp/kifurushi-trip-desktop.png',animations:'disabled'});
 await page.locator('button[type=submit]').click();await page.waitForURL('**/dashboard/listings?**');assert.deepEqual(writes.find(x=>x.type==='trip').body.categories,['certificates']);
 // Direct request explicitly rejects mixed goods before creating a parcel.
 showTrip=true;await page.goto(base+'/trips');await page.getByText('Space to confirm',{exact:true}).waitFor();await page.getByRole('button',{name:'Request this traveller',exact:true}).click();
 const dialog=page.getByRole('dialog');await dialog.waitFor();await dialog.getByText('You can still send a request. The traveller must confirm extra space before accepting.',{exact:true}).waitFor();
 assert.equal(await dialog.getByRole('button',{name:'3 dresses Bag',exact:true}).count(),0);
 await dialog.getByRole('button',{name:'1 certificate Envelope',exact:true}).click();assert(await dialog.getByRole('radio',{name:'Envelope',exact:true}).isChecked());
 await dialog.getByRole('button',{name:'👕 Clothing',exact:true}).click();
 await dialog.getByText(/These items do not fit/).waitFor();assert(await dialog.locator('button[type=submit]').isDisabled());
 await dialog.getByRole('button',{name:'👕 Clothing',exact:true}).click();assert(!await dialog.locator('button[type=submit]').isDisabled());
 await page.setViewportSize({width:320,height:568});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'/private/tmp/kifurushi-certificates-request-mobile.png',fullPage:true});
 await dialog.locator('#q-weight').fill('0.05');await dialog.locator('#q-budget').fill('10');await dialog.getByRole('checkbox').check();
 await dialog.locator('button[type=submit]').click();await dialog.waitFor({state:'hidden'});assert(writes.some(x=>x.type==='match'&&x.body.trip_id===tid));assert.equal(trip.remaining_kg,0);assert.equal(trip.booked_kg,2);
 // Public card keeps content primary, uses grams, and does not display document photos.
 showParcel=true;await page.goto(base+'/parcels');await page.getByRole('heading',{name:parcel.description,exact:true}).waitFor();await page.getByText('50 g',{exact:true}).waitFor();await page.getByText('Envelope',{exact:true}).waitFor();await page.screenshot({path:'/private/tmp/kifurushi-parcel-card.png',fullPage:true});
 await page.addInitScript(()=>localStorage.removeItem('sb-bltaaidjhpkmwnsprenu-auth-token'));await page.goto(base+'/trips');await page.getByText('Space to confirm',{exact:true}).waitFor();await page.getByRole('button',{name:'Request this traveller',exact:true}).click();await page.waitForURL('**/auth?**');
 assert.deepEqual(errors,[]);console.log('PASS: editable parcel examples, bag selection, preview, unchanged unknown weight/count, contents re-confirmation, parcel posting, failed-save draft, restricted quick requests and small-screen cards; all writes mocked.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
