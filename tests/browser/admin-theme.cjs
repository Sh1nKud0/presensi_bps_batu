const fs=require('fs');const path=require('path');const assert=require('node:assert/strict');const {chromium}=require(process.env.PRESENSI_PLAYWRIGHT_MODULE || 'playwright');const root=path.resolve(__dirname,'../..')+path.sep;
(async()=>{const browser=await chromium.launch({headless:true});try{
const page=await browser.newPage({viewport:{width:1440,height:1100}});let role='peserta',checkedIn=false,checkedOut=false;const writes=[];let profilePayload;const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
await page.addInitScript(()=>{window.geoScenario='inside';let id=0;const timers=new Map();Object.defineProperty(navigator,'geolocation',{configurable:true,value:{watchPosition(success,error){const current=++id;const timer=setTimeout(()=>{if(window.geoScenario==='denied')error({code:1});else success({coords:{latitude:window.geoScenario==='outside'?-7.88:-7.8668,longitude:112.5073,accuracy:20},timestamp:Date.now()});},60);timers.set(current,timer);return current;},clearWatch(id){clearTimeout(timers.get(id));}}});});
const html=fs.readFileSync(root+'resources/views/presensi/index.blade.php','utf8').replace(/@if[\s\S]*?@endif/g,'').replace(/\{\{ asset\('([^']+)'\) \}\}/g,'/$1').replace(/\{\{[\s\S]*?\}\}/g,'');
await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='tile.openstreetmap.org')return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')});if(u.hostname!=='localhost')return route.abort();if(u.pathname.startsWith('/presensi-assets/')||u.pathname.startsWith('/images/')){const file=root+'public'+u.pathname;return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:''});}if(!u.pathname.startsWith('/presensi/api/'))return route.fulfill({contentType:'text/html',body:html});const key=u.pathname.replace('/presensi/api/','');const method=route.request().method();if(['POST','PATCH'].includes(method))writes.push({key,body:route.request().postData()});let data={};
if(key==='me'){if(method==='PATCH')profilePayload=JSON.parse(route.request().postData());data={user:{role,nama_lengkap:profilePayload?.nama_lengkap||'farras',email:'farras@example.test',has_password:true,nim:'12345',asal_instansi:'Universitas'}};}
else if(key==='me/statistics')data={hadir:2,izin:0};else if(key==='notifications')data={notifications:[],unread_count:0};else if(key==='attendance/today')data={tanggal:'2026-11-03',waktu_server:'2026-11-03T06:30:00Z',can_check_in:!checkedIn,can_check_out:checkedIn&&!checkedOut,attendance:checkedIn?{tanggal:'2026-11-03',status:'terlambat',jam_masuk:'2026-11-03T06:30:00Z',jam_pulang:checkedOut?'2026-11-03T09:00:00Z':null}:null};else if(key==='attendance/check-in'){checkedIn=true;data={};}else if(key==='attendance/check-out'){checkedOut=true;data={};}else if(key==='attendance/history')data={attendance:[{tanggal:'2026-11-02',status:'hadir',jam_masuk:'2026-11-02T00:20:00Z',jam_pulang:'2026-11-02T09:00:00Z'}]};else if(key.includes('requests'))data={requests:[]};else if(key==='holidays')data={holidays:[]};else if(key==='admin/rekap')data={participants:[],generated_at:'2026-11-03T08:00:00Z'};else if(key==='admin/participants')data={participants:[]};else if(key==='admin/attendance')data={attendance:[]};return route.fulfill({json:data});});

role='admin';await page.goto('http://localhost/presensi');await page.locator('#tabs button').first().waitFor();
assert.equal(await page.locator('#tabs button').count(),6);
await page.evaluate(()=>document.fonts.ready);
let adminBar;
for(const size of [{width:320,height:720},{width:390,height:736},{width:390,height:844},{width:768,height:1024},{width:1366,height:768}]){
 await page.setViewportSize(size);
 for(const tab of ['home','requests','report','users','holidays','profile']){
  await page.locator('#tabs [data-tab="'+tab+'"]').click();
  await page.waitForFunction(()=>!document.querySelector('#content .loading-panel'));
  assert.equal(await page.locator('#notice.error:not([hidden])').count(),0,'admin tab must render '+tab);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow '+tab);
  assert.equal(await page.locator('body').getAttribute('class').then(s=>s.includes('admin-dashboard')),true);
  const active=page.locator('#tabs button.active');adminBar=await active.evaluate(el=>getComputedStyle(el).backgroundImage);
  assert.ok(adminBar.includes('9, 139, 117')&&adminBar.includes('34, 157, 158'),'original admin colors');
  assert.ok(await page.locator('body').evaluate(el=>getComputedStyle(el).fontFamily.includes('Presensi Inter')));
  if(size.width<=800){
   const nav=await page.locator('.workspace-sidebar').boundingBox(),content=await page.locator('#content').boundingBox();
   assert.ok(content.y+content.height<=nav.y+1,'menu overlaps admin content');
   assert.ok(nav.y+nav.height<=size.height,'admin navigation clipped');
   assert.equal(await page.locator('.presensi-topbar').isVisible(),true,'admin bell stays available');
   for(const button of await page.locator('#tabs button').all()){
    const b=await button.boundingBox();assert.ok(b.x>=0&&b.x+b.width<=size.width&&b.y+b.height<=size.height);
   }
  }
  if(size.width===390&&size.height===844||size.width===1366)await page.screenshot({path:path.join(process.env.TEMP,'presensi-admin-'+tab+'-'+size.width+'.png')});
 }
}
role='peserta';await page.reload();await page.locator('#tabs button.active').waitFor();assert.equal(await page.locator('#tabs button.active').evaluate(el=>getComputedStyle(el).backgroundImage),adminBar,'all roles share admin bar');
assert.deepEqual(errors,[]);console.log('PASS six admin pages across five screen sizes, shared Inter and teal bar, visible notification and reserved mobile navigation.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
