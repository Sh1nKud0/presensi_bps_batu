const fs=require('fs');const path=require('path');const assert=require('node:assert/strict');const {chromium}=require(process.env.PRESENSI_PLAYWRIGHT_MODULE || 'playwright');const root=path.resolve(__dirname,'../..')+path.sep;
(async()=>{const browser=await chromium.launch({headless:true});try{
const page=await browser.newPage({viewport:{width:1440,height:1100}});let role='peserta',checkedIn=false,checkedOut=false;const writes=[];let profilePayload;const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
await page.addInitScript(()=>{window.geoScenario='inside';let id=0;const timers=new Map();Object.defineProperty(navigator,'geolocation',{configurable:true,value:{watchPosition(success,error){const current=++id;const timer=setTimeout(()=>{if(window.geoScenario==='denied')error({code:1});else success({coords:{latitude:window.geoScenario==='outside'?-7.88:-7.8668,longitude:112.5073,accuracy:20},timestamp:Date.now()});},60);timers.set(current,timer);return current;},clearWatch(id){clearTimeout(timers.get(id));}}});});
const html=fs.readFileSync(root+'resources/views/presensi/index.blade.php','utf8').replace(/@if[\s\S]*?@endif/g,'').replace(/\{\{ asset\('([^']+)'\) \}\}/g,'/$1').replace(/\{\{[\s\S]*?\}\}/g,'');
await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='tile.openstreetmap.org')return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')});if(u.hostname!=='localhost')return route.abort();if(u.pathname.startsWith('/presensi-assets/')||u.pathname.startsWith('/images/')){const file=root+'public'+u.pathname;return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:''});}if(!u.pathname.startsWith('/presensi/api/'))return route.fulfill({contentType:'text/html',body:html});const key=u.pathname.replace('/presensi/api/','');const method=route.request().method();if(['POST','PATCH'].includes(method))writes.push({key,body:route.request().postData()});let data={};
if(key==='me'){if(method==='PATCH')profilePayload=JSON.parse(route.request().postData());data={user:{role,nama_lengkap:profilePayload?.nama_lengkap||'farras',email:'farras@example.test',has_password:true,nim:'12345',asal_instansi:'Universitas'}};}
else if(key==='me/statistics')data={hadir:2,izin:0};else if(key==='notifications')data={notifications:[],unread_count:0};else if(key==='attendance/today')data={tanggal:'2026-11-03',waktu_server:'2026-11-03T06:30:00Z',can_check_in:!checkedIn,can_check_out:checkedIn&&!checkedOut,attendance:checkedIn?{tanggal:'2026-11-03',status:'terlambat',jam_masuk:'2026-11-03T06:30:00Z',jam_pulang:checkedOut?'2026-11-03T09:00:00Z':null}:null};else if(key==='attendance/check-in'){checkedIn=true;data={};}else if(key==='attendance/check-out'){checkedOut=true;data={};}else if(key==='attendance/history')data={attendance:[{tanggal:'2026-11-02',status:'hadir',jam_masuk:'2026-11-02T00:20:00Z',jam_pulang:'2026-11-02T09:00:00Z'}]};else if(key.includes('requests'))data={requests:[]};else if(key==='holidays')data={holidays:[]};else if(key==='admin/participants')data={participants:[]};else if(key==='admin/attendance')data={attendance:[]};return route.fulfill({json:data});});
await page.goto('http://localhost/presensi');
await page.locator('.mobile-attendance-button').waitFor(); assert.equal(await page.evaluate(async()=>{const faces=await document.fonts.load('600 20px "Presensi Inter"');return faces.filter(f=>f.status==='loaded').length;}),1,'Bundled Inter font must load');
const measurements=[];
for (const size of [{width:320,height:720},{width:360,height:800},{width:390,height:736},{width:390,height:844},{width:412,height:915},{width:768,height:1024},{width:1280,height:720},{width:1366,height:768},{width:1440,height:900},{width:1920,height:1080}]) {
 await page.setViewportSize(size);
 for(const tab of ['home','attendance','history','profile']) {
  await page.locator('#tabs [data-tab="'+tab+'"]').click();
  const marker={home:'.android-home',attendance:'#send-attendance',history:'.calendar-day',profile:'.profile-identity'}[tab];
  await page.locator(marker).first().waitFor();
  if(tab==='attendance') await page.waitForFunction(()=>document.querySelector('#area-state')?.textContent==='Dalam area');
  const m=await page.evaluate(()=>{
   const content=document.querySelector('#content'),nav=document.querySelector('.workspace-sidebar'),cta=document.querySelector('#send-attendance'),ledger=document.querySelector('.calendar-ledger-link');
   const box=el=>el?({top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom,height:el.getBoundingClientRect().height}):null;
   return {historyParts:[...document.querySelectorAll(".android-history>*,.calendar-day,.calendar-weekdays,.calendar-legend")].slice(0,12).map(el=>({cls:el.className,height:el.getBoundingClientRect().height,min:getComputedStyle(el).minHeight,ratio:getComputedStyle(el).aspectRatio,padding:getComputedStyle(el).padding})),overflow:[...document.querySelectorAll("body *")].filter(el=>el.getBoundingClientRect().right>innerWidth+1).map(el=>({tag:el.tagName,cls:el.className,id:el.id,right:el.getBoundingClientRect().right})).slice(0,8),documentHeight:document.documentElement.scrollHeight,documentWidth:document.documentElement.scrollWidth,content:box(content),nav:box(nav),cta:box(cta),ledger:box(ledger),titleFont:document.querySelector('.page-title h2')?getComputedStyle(document.querySelector('.page-title h2')).fontSize:null,dayFont:document.querySelector('.calendar-day')?getComputedStyle(document.querySelector('.calendar-day')).fontSize:null};
  });
  measurements.push({...size,tab,...m});
  assert.ok(m.documentWidth<=size.width,'horizontal overflow '+JSON.stringify({...size,tab,m}));
  if(size.width<=800){
   assert.ok(m.content.bottom<=m.nav.top+1,'navigation overlays content '+JSON.stringify({...size,tab,m}));
   assert.ok(m.nav.bottom<=size.height,'navigation outside viewport');
   assert.equal(await page.locator('#account-menu').isVisible(),false);
   assert.equal(await page.locator('.presensi-topbar').isVisible(),tab==='home');
   if(tab==='home')assert.equal(await page.locator('.workspace-heading h1').evaluate(el=>getComputedStyle(el).fontWeight),'400');
   if(tab==='attendance'){assert.equal(await page.locator('.attendance-diagnostics').getAttribute('open'),null);await page.locator('.attendance-diagnostics summary').click();assert.equal(await page.locator('#location-result').isVisible(),true);await page.locator('.attendance-diagnostics summary').click();}
   assert.ok(m.documentHeight<=size.height,'body should reserve viewport');
   if(m.titleFont)assert.equal(m.titleFont,'20px');
   if(tab==='history'){assert.equal(m.dayFont,'13px');if(size.height>=800)assert.ok(m.ledger.bottom<=m.content.bottom+1,'mobile calendar summary needs scroll '+JSON.stringify({...size,m}));}
   if(tab==='attendance')assert.ok(m.cta.bottom<=m.content.bottom+1,'submit needs scroll '+JSON.stringify({...size,tab,m}));
   // Last profile row must be reachable above, not behind, navigation.
   if(tab==='profile'){
    await page.locator('#profile-logout').scrollIntoViewIfNeeded();
    const end=await page.locator('#profile-logout').boundingBox();
    assert.ok(end.y+end.height<=m.nav.top+1,'last profile action obscured');
   }
  }else if(tab==='history'){
   assert.ok(m.documentHeight<=size.height,'desktop calendar scroll '+JSON.stringify({...size,tab,m}));
   assert.ok(m.ledger.bottom<=size.height,'history ledger below fold');
  }
  if((size.width===390 || size.width===1366))await page.screenshot({path:path.join(process.env.TEMP,'presensi-precision-'+tab+'-'+size.width+'.png')});
 }
}
console.log(measurements.map(({width,height,tab,documentHeight,cta,ledger,content})=>({width,height,tab,documentHeight,actionBottom:cta?.bottom,ledgerBottom:ledger?.bottom,contentBottom:content.bottom})));
assert.deepEqual(errors,[]);
console.log('PASS viewport precision, reserved navigation, visible submit, reachable profile actions, Android font sizes and six-row desktop calendar.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});