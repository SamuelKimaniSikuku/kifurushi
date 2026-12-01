// Real pages with intercepted sample responses only. No live customer writes.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const base=process.env.KIFURUSHI_TEST_BASE||'http://127.0.0.1:3119';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
 page.setDefaultTimeout(15000);const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',tid='33333333-3333-4333-8333-333333333333',pid='44444444-4444-4444-8444-444444444444';
 const user={id:uid,aud:'authenticated',role:'authenticated',email:'offer-test@example.invalid',user_metadata:{full_name:'Test Traveller'},app_metadata:{provider:'email'}};
 const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'test-only'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
 const session={access_token:token,refresh_token:'test-only',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
 await context.addInitScript(({session})=>{localStorage.setItem('sb-bltaaidjhpkmwnsprenu-auth-token',JSON.stringify(session));localStorage.setItem('kifurushi.lang','en');},{session});
 const future=new Date(Date.now()+14*86400000).toISOString().slice(0,10);
 const trip={id:tid,traveler_id:uid,from_country:'KE',from_city:'Nairobi',to_country:'FR',to_city:'Paris',depart_date:future,space_kg:10,remaining_kg:0,booked_kg:10,price_per_kg:9,categories:['documents','food'],created_at:new Date().toISOString(),profile:{id:uid,full_name:'Test Traveller'}};
 const parcel={id:pid,sender_id:other,from_country:'KE',from_city:'Nairobi',to_country:'FR',to_city:'Paris',needed_by:future,weight_kg:null,description:'Birth certificate',budget_usd:20,categories:['other'],created_at:new Date().toISOString(),profile:{id:other,full_name:'Test Sender'}};
 await page.route('https://bltaaidjhpkmwnsprenu.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;let data=[];
  if(path==='/auth/v1/user')data=user;
  else if(path==='/auth/v1/token')data=session;
  else if(path==='/rest/v1/profiles')data={id:uid,full_name:'Test Traveller'};
  else if(path==='/rest/v1/memberships')data={status:'active',plan:'yearly',provider:'trial',current_period_end:'infinity'};
  else if(path==='/rest/v1/trips'){
   if(req.method()==='PATCH'){assert.equal(url.searchParams.get('id'),'eq.'+tid);writes.push({type:'trip',body:req.postDataJSON()});Object.assign(trip,req.postDataJSON());data=null;}
   else if(url.searchParams.get('select')?.includes('date:depart_date'))data=[{id:tid,from_country:trip.from_country,to_country:trip.to_country,date:trip.depart_date,kg:trip.remaining_kg,categories:trip.categories}];
   else data=url.searchParams.has('id')?trip:[trip];
  }
  else if(path==='/rest/v1/parcels')data=[parcel];
  else if(path==='/rest/v1/matches'&&req.method()==='POST'){writes.push({type:'match',body:req.postDataJSON()});data={id:'match'};}
  else if(path==='/rest/v1/verifications'||path==='/rest/v1/contact_details')data=null;
  else if(path.startsWith('/rest/v1/rpc/'))data=false;
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.route('**/*',route=>[new URL(base).hostname,'bltaaidjhpkmwnsprenu.supabase.co'].includes(new URL(route.request().url()).hostname)?route.fallback():route.abort());
 const offer=()=>page.getByRole('button',{name:'Offer to carry this',exact:true});
 await page.goto(base+'/parcels');await offer().click();
 const dialog=page.getByRole('dialog',{name:'Check the parcel’s item type',exact:true});await dialog.waitFor();
 await dialog.getByText('Parcel listed as: 📦 Other',{exact:true}).waitFor();await dialog.getByText(/Your trip accepts:.*Documents.*Packaged food/).waitFor();assert.equal(writes.length,0);
 await page.setViewportSize({width:320,height:700});assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));await dialog.screenshot({path:'/private/tmp/kifurushi-offer-recovery-mobile.png'});
 await page.setViewportSize({width:1440,height:1000});await dialog.screenshot({path:'/private/tmp/kifurushi-offer-recovery-desktop.png'});
 await dialog.getByRole('button',{name:'Close',exact:true}).click();assert.equal(writes.length,0);
 await offer().click();const edit=dialog.getByRole('link',{name:'Edit items I can carry',exact:true});
 const href=new URL(await edit.getAttribute('href'),base);assert.equal(href.searchParams.get('edit'),tid);assert.equal(href.searchParams.get('next'),'/parcels?open='+pid);assert.equal(href.hash,'#cats');
 await edit.click();await page.locator('#cats button[aria-pressed=true]').first().waitFor();
 assert.equal(await page.getByRole('button',{name:'📄 Documents',exact:true}).getAttribute('aria-pressed'),'true');
 await page.getByRole('button',{name:'📦 Other',exact:true}).click();await page.locator('button[type=submit]').click();await page.waitForURL('**/parcels?open='+pid);
 assert.deepEqual(trip.categories,['documents','food','other']);assert.equal(writes.filter(w=>w.type==='match').length,0);assert.equal(trip.space_kg,10);
 await offer().click();await page.getByText(/Offer sent to Test Sender/).waitFor();assert.equal(writes.filter(w=>w.type==='match').length,1);assert.equal(writes.at(-1).body.trip_id,tid);assert.equal(writes.at(-1).body.parcel_id,pid);
 // A certificates-only trip still rejects mixed items and supports actual certificates.
 trip.categories=['certificates'];parcel.categories=['certificates','clothing'];await page.reload();await offer().click();await dialog.waitFor();assert.equal(writes.filter(w=>w.type==='match').length,1);await dialog.getByRole('button',{name:'Close',exact:true}).click();
 parcel.categories=['certificates'];await page.reload();await offer().click();await page.getByText(/Offer sent to Test Sender/).waitFor();assert.equal(writes.filter(w=>w.type==='match').length,2);
 // Route/date checks still send an unsuitable trip to the prefilled post form.
 trip.depart_date='2020-01-01';await page.reload();await offer().click();await page.waitForURL('**/post/trip?**');assert.equal(new URL(page.url()).searchParams.get('fromCountry'),'KE');assert.equal(writes.filter(w=>w.type==='match').length,2);
 assert.deepEqual(errors,[]);console.log('PASS: category explanation, cancellation without writes, desktop/mobile layout, explicit trip edit, return to parcel, full-trip offer, certificates-only guard and date fallback. All writes mocked.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
