// Exercise the real dashboard with synthetic accounts. All external traffic is intercepted.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const base=process.env.KIFURUSHI_TEST_BASE||'http://127.0.0.1:3123';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
  const uid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
  const id=n=>`33333333-3333-4333-8333-${String(n).padStart(12,'0')}`;
  const user={id:uid,aud:'authenticated',role:'authenticated',email:'sample@example.invalid',user_metadata:{full_name:'Sample Traveller'},app_metadata:{provider:'email'}};
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600},'test-only'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
  const session={access_token:token,refresh_token:'test-only',expires_in:3600,token_type:'bearer',user};
  let records=[
   {id:id(1),status:'requested',title:'Snacks',name:'Sample Sender With A Long Family Name',route:'Nairobi → Paris'},
   {id:id(2),status:'requested',title:'Birth certificate',name:'Alex',outgoing:true},
   {id:id(3),status:'accepted',title:'Certificate',name:'Emmanuel',stage:'collected'},
   {id:id(4),status:'accepted',title:'Clothes and shoes',name:'Olive',stage:'in_transit'},
   {id:id(5),status:'accepted',title:'Two bottles',name:'Angel'},
   {id:id(6),status:'released',title:'Delivered parcel',name:'Avery'},
  ];
  const messages=[{id:id(90),match_id:id(3),sender_id:other,body:'Where is my parcel?',created_at:'2026-12-03T09:00:00Z',sender:{full_name:'Emmanuel'}},{id:id(91),match_id:id(4),sender_id:uid,body:'My own message',created_at:'2026-12-03T09:00:00Z',sender:{full_name:'Sample Traveller'}}];
  let fakeVersion=null;
  await page.route('**/api/app-version', route=>fakeVersion===null?route.fallback():route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:fakeVersion})}));
  const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
  await page.route('https://bltaaidjhpkmwnsprenu.supabase.co/**',async route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;let data=[];
   if(req.method()!=='GET')writes.push(path);
   if(path==='/rest/v1/messages'){
    data=messages.filter(m=>(!url.searchParams.has('match_id')||url.searchParams.get('match_id')==='eq.'+m.match_id)&&(!url.searchParams.has('sender_id')||url.searchParams.get('sender_id')!=='neq.'+m.sender_id));
   }else if(path==='/auth/v1/token')data=session;
   else if(path==='/auth/v1/user')data=user;
   else if(path==='/rest/v1/matches')data=records.map(m=>({id:m.id,trip_id:'test-trip',parcel_id:m.id,requester_id:m.outgoing?uid:other,status:m.status,created_at:new Date(Date.now()-2*86400000).toISOString(),updated_at:'2026-12-03T08:00:00Z',code_hash:null,trip:{from_city:'Paris',to_city:'Nairobi',traveler_id:uid,remaining_kg:9,profile:{id:uid,full_name:'Sample Traveller'}},parcel:{sender_id:other,weight_kg:1,profile:{id:other,full_name:m.name}}}));
   else if(path==='/rest/v1/rpc/my_parcel_tracking')data=records.map(m=>({match_id:m.id,title:m.title,route:m.route||'Paris → Nairobi',role:m.role||'traveler',partner_id:other,partner_name:m.name,traveler_verified:m.verified!==false,receipt:null,held:!!m.held,journey:m.stage?[{stage:m.stage,createdAt:'2026-12-03T08:00:00Z'}]:[]}));
   else if(path==='/rest/v1/rpc/my_closed_conversations')data=records.filter(m=>m.closed).map(m=>m.id);
   else if(path==='/rest/v1/rpc/my_delivery_feedback')data=records.map(m=>({match_id:m.id,can_review:m.status==='released',can_report_receipt:!!m.receiptAllowed,outcome:null,request_availability:m.availability||'available'}));
   else if(path==='/rest/v1/rpc/my_delivery_report')data={on_hold:false,my_verified:true,partner_verified:true,report:null};
   else if(path==='/rest/v1/rpc/delivery_booking_summary')data={contents:'Certificate',weight_kg:1,offers:[]};
   else if(path==='/rest/v1/rpc/match_contact')data=null;
   else if(path==='/rest/v1/parcel_declarations')data=url.searchParams.get('parcel_id')?.startsWith('in.')?[]:null;
   else if(path==='/rest/v1/match_safety_refusals')data=url.searchParams.get('match_id')?.startsWith('in.')?[]:null;
   else if(path==='/rest/v1/profiles')data={id:uid,full_name:'Sample Traveller'};
   else if(path==='/rest/v1/memberships')data={status:'active',plan:'monthly',provider:'stripe',created_at:'2026-01-01',current_period_end:'infinity'};
   else if(['/rest/v1/verifications','/rest/v1/contact_details','/rest/v1/platform_reviews'].includes(path))data=null;
   else if(path.startsWith('/rest/v1/rpc/'))data=false;
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
  });
  await page.route('**/*',async route=>{
   const host=new URL(route.request().url()).hostname;
   if(host===new URL(base).hostname||host==='bltaaidjhpkmwnsprenu.supabase.co')return route.fallback();
   return route.abort();
  });
  await page.goto(base+'/dashboard#overview');await page.waitForURL('**/auth?**');
  await page.getByLabel('Email',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill('test-password');
  await page.locator('button[type=submit]').click();
  const overview=page.getByTestId('dashboard-overview');await overview.getByRole('heading',{name:'Requests to answer 1',exact:true}).waitFor();
  const requests=overview.getByRole('region',{name:'Requests to answer 1'}),parcels=overview.getByRole('region',{name:'Your parcels 3'});
  assert.equal(await requests.getByRole('listitem').count(),2);
  assert.equal(await parcels.getByRole('listitem').count(),3);
  await overview.getByText('Waiting for Alex to accept',{exact:true}).waitFor();
  await overview.getByText(/Sent (yesterday|2 days ago)/).waitFor();
  await parcels.getByRole('listitem').filter({hasText:'Certificate'}).getByText('Unread message',{exact:true}).waitFor();
  assert.equal(await parcels.getByRole('listitem').filter({hasText:'Clothes and shoes'}).getByText('Unread message',{exact:true}).count(),0);
  await parcels.getByText('Collected',{exact:true}).waitFor();await parcels.getByText('In transit',{exact:true}).waitFor();
  assert.equal(await parcels.getByText('Delivered parcel',{exact:true}).count(),0);
  await overview.getByRole('link',{name:'Review Kifurushi',exact:true}).waitFor();
  await page.waitForFunction(()=>window.scrollY===0);
  await page.screenshot({path:'/private/tmp/kifurushi-dashboard-desktop.png',fullPage:true});
  assert.match(await page.getByRole('heading',{level:1}).evaluate(e=>getComputedStyle(e).fontFamily),/Sora/);
  assert.match(await page.locator('body').evaluate(e=>getComputedStyle(e).fontFamily),/Inter/);
  for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:900});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow at ${width}px`);
   if(width===390){
    const hero=page.locator('main').getByRole('link',{name:'Post a trip',exact:true});
    await page.waitForFunction(()=>document.querySelector('main a[href="/post/trip"]').getBoundingClientRect().width>150);
    assert((await hero.boundingBox()).width>150);
    const help=page.getByRole('button',{name:'Help me get started',exact:true});
    assert((await help.boundingBox()).width<60);
   }
   if(width===390)await page.screenshot({path:'/private/tmp/kifurushi-dashboard-mobile.png',fullPage:true});
  }
  // Reading this thread clears the same badge on the dashboard and in navigation.
  await parcels.getByRole('listitem').filter({hasText:'Certificate'}).getByRole('link',{name:'Open chat Unread message',exact:true}).click();
  await page.getByRole('tabpanel',{name:/^Messages/}).getByText('Where is my parcel?',{exact:true}).waitFor();
  await page.locator('nav[aria-label="Dashboard sections"]').getByRole('link',{name:'Dashboard',exact:true}).click();
  await overview.waitFor();
  assert.equal(await parcels.getByText('Unread message',{exact:true}).count(),0);
  await requests.getByRole('link',{name:'Reply',exact:true}).click();
  assert.equal(new URL(page.url()).hash,'#messages-'+id(1));
  await page.getByRole('tabpanel',{name:'Messages',exact:true}).waitFor();
  await overview.waitFor({state:'hidden'});
  await page.goto(base+'/dashboard#overview');await overview.waitFor();
  await overview.getByRole('link',{name:'Review request',exact:true}).click();
  assert.equal(new URL(page.url()).hash,'#delivery-'+id(1));
  await page.getByRole('tabpanel',{name:'Delivery details',exact:true}).waitFor();
  await page.goto(base+'/dashboard#overview');await overview.waitFor();
  await overview.getByRole('region',{name:'Your parcels 3'}).getByRole('link',{name:'View all',exact:true}).click();
  await page.getByRole('heading',{name:'Track parcels',exact:true,level:2}).waitFor();
  assert.equal(new URL(page.url()).hash,'#tracking');
  await page.goBack();await overview.waitFor();
  await parcels.getByRole('listitem').filter({hasText:'Certificate'}).getByRole('link',{name:'Mark in transit',exact:true}).click();
  assert.equal(new URL(page.url()).hash,'#delivery-'+id(3));
  await page.getByRole('button',{name:'Mark in transit',exact:true}).waitFor();
  // A new release never reloads automatically, and a draft gets a choice before refresh.
  fakeVersion='a'.repeat(40);
  await page.goto(base+'/dashboard#messages-'+id(3));await page.reload();
  const notice=page.getByRole('complementary',{name:'New version available',exact:true});
  await notice.waitFor();
  await page.setViewportSize({width:320,height:900});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'refresh notice overflows on mobile');
  const draft=page.getByRole('textbox',{name:'Message Emmanuel',exact:true});
  await draft.fill('Draft message kept while deciding whether to refresh');
  await notice.getByRole('button',{name:'Refresh',exact:true}).click();
  await notice.getByText('You have entered information on this page. Refreshing may clear it.',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.inbox-main').getBoundingClientRect().top>=document.querySelector('.app-version-notice').getBoundingClientRect().bottom);
  await page.screenshot({path:'/private/tmp/kifurushi-refresh-draft.png',fullPage:false});
  await notice.getByRole('button',{name:'Keep editing',exact:true}).click();
  assert.equal(await draft.inputValue(),'Draft message kept while deciding whether to refresh');
  await notice.getByRole('button',{name:'Later',exact:true}).click();
  await notice.waitFor({state:'hidden'});
  assert.equal(await draft.inputValue(),'Draft message kept while deciding whether to refresh');
  // A refresh without edited fields reloads this exact booking and keeps its hash.
  await page.reload();await notice.waitFor();
  fakeVersion=null;
  await Promise.all([page.waitForNavigation(),notice.getByRole('button',{name:'Refresh',exact:true}).click()]);
  await page.getByRole('textbox',{name:'Message Emmanuel',exact:true}).waitFor();
  assert.equal(new URL(page.url()).hash,'#messages-'+id(3));
  await notice.waitFor({state:'hidden'});
  // More than three requests remain reachable; unresolved deliveries survive chat archiving.
  records=[...Array.from({length:5},(_,i)=>({id:id(i+10),status:'requested',name:'Sender '+i,title:'Documents'})),{id:id(20),status:'accepted',name:'Case',title:'Parcel under review',held:true,closed:true}];
  await page.goto(base+'/dashboard#overview');await page.reload();
  await overview.getByRole('heading',{name:'Requests to answer 5',exact:true}).waitFor();
  assert.equal(await overview.getByRole('region',{name:'Requests to answer 5'}).getByRole('listitem').count(),3);
  assert.equal(await overview.getByRole('link',{name:'See all 5 requests',exact:true}).getAttribute('href'),'#deliveries');
  await overview.getByText('Problem reported',{exact:true}).waitFor();
  await overview.getByRole('navigation',{name:'Your account',exact:true}).getByRole('link',{name:'Account settings',exact:true}).click();
  assert.equal(new URL(page.url()).hash,'#account');
  await overview.waitFor({state:'hidden'});
  await page.goto(base+'/dashboard#overview');await overview.waitFor();
  await overview.getByRole('navigation',{name:'Your account',exact:true}).getByRole('link',{name:'Reviews',exact:true}).click();
  assert.equal(new URL(page.url()).hash,'#ratings');
  await page.goto(base+'/dashboard#overview');
  records=[{id:id(30),status:'accepted',name:'Sender',title:'Ready to collect'},
   {id:id(31),status:'accepted',role:'sender',name:'Traveller',title:'Arrived parcel',stage:'arrived',receiptAllowed:true},
   {id:id(32),status:'accepted',name:'Unverified',title:'Verification needed',stage:'collected',verified:false}];
  await page.reload();await overview.waitFor();
  await overview.getByRole('link',{name:'I’ve collected the parcel',exact:true}).waitFor();
  await overview.getByRole('link',{name:'Confirm receipt',exact:true}).click();
  await page.getByRole('button',{name:'Everything received',exact:true}).waitFor();
  await page.goto(base+'/dashboard#overview');await overview.waitFor();
  assert.equal(await overview.getByRole('link',{name:'Verify your identity to update the journey',exact:true}).getAttribute('href'),'/verify?next='+encodeURIComponent('/dashboard#delivery-'+id(32)));
  records=[];await page.reload();
  await overview.getByText('No requests waiting for your reply',{exact:true}).waitFor();
  await overview.getByText('No active parcels yet',{exact:true}).waitFor();
  assert.equal(await overview.getByRole('link',{name:'Find a traveller',exact:true}).getAttribute('href'),'/trips');
  assert.equal(await overview.getByRole('link',{name:'Find a parcel to carry',exact:true}).getAttribute('href'),'/parcels');
  assert.equal(await overview.getByRole('link',{name:'Review Kifurushi',exact:true}).count(),0);
  await page.screenshot({path:'/private/tmp/kifurushi-dashboard-empty.png',fullPage:true});
  for(const [lang,title] of [['fr','Demandes à traiter'],['sw','Maombi ya kujibu']]){
   await page.evaluate(lang=>localStorage.setItem('kifurushi.lang',lang),lang);await page.setViewportSize({width:320,height:900});await page.reload();
   await overview.getByRole('heading',{name:title,exact:true}).waitFor();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow in ${lang}`);
  }
  assert.deepEqual(errors,[]);
  assert.equal(writes.some(p=>/cancel_booking|report_parcel_journey|set_conversation_closed|send_message/.test(p)),false);
  console.log('PASS: shared unread/read state and update notice with protected draft; request/parcel overview, exact chat and journey links, back navigation, overflow at 320–1280px, original fonts, empty/full/held cases and EN/FR/SW. No real API writes.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
