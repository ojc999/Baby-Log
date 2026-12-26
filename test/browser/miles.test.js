// The milestones screen and his age in the header. What can go wrong: an age from the wrong
// day or none at all on a phone that never held the birth weight, a tick filed on the wrong
// date, a repaint shutting the date box, and a header too full for a small phone.
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path'),url=require('url');
const ROOT=path.resolve(__dirname,'..','..');
const SHOTS=process.env.SHOTS||path.join(require('os').tmpdir(),'baby-log-shots');
fs.mkdirSync(SHOTS,{recursive:true});
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(url.parse(q.url).pathname);if(p==='/')p='/index.html';
  const f=path.join(ROOT,p); if(!f.startsWith(ROOT)||!fs.existsSync(f)){r.writeHead(404);return r.end('no');}
  r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});r.end(fs.readFileSync(f));});
const NOW=new Date('2026-04-20T06:00:00Z');
let fail=0;
const t=(n,got,want)=>{const ok=String(got)===String(want);if(!ok)fail++;
  console.log((ok?'ok   ':'FAIL ')+n+' -> '+got+(ok?'':'   expected: '+want));};
const row=(ts,v,note,sub)=>({ts,sender:'Des',type:'measure',subtype:sub||'weight',value:v,unit:sub?'cm':'kg',
  note:note||'',raw:'weight',msg_id:(sub||'w')+ts,dur_min:null,ml_l:null,ml_r:null,pump_dev:'',added:''});
// Synthetic. The birth weight is only in the repo, in a file neither phone wrote.
const REPO={
  'data/events/2026-01-10/dictated.jsonl':[row('2026-01-10T08:00:00+08:00',3.0,'At birth.'),row('2026-01-10T08:00:00+08:00',50,'At birth.','length')],
  'data/events/2026-02-10/simon.jsonl':[row('2026-02-10T10:00:00+08:00',4.2),
    {...row('2026-02-10T09:00:00+08:00',null,'First bath he enjoyed'),type:'milestone',subtype:'',unit:'',msg_id:'words'}]};
const ev=(ts,type,subtype,value,unit,note)=>({...row(ts,value===undefined?null:value,note),type,subtype,unit:unit||'',raw:type,msg_id:type+subtype+ts});
const HERE=[ev('2026-04-18T10:00:00+08:00','milestone','headup',30,'sec'),
  ev('2026-04-20T11:30:00+08:00','feed','expressed',120,'ml'),
  ev('2026-04-20T12:55:00+08:00','sleep','end')];

async function open_(b,o){
  const ctx=await b.newContext({viewport:{width:o.w||393,height:o.h||852},isMobile:true,hasTouch:true,
    deviceScaleFactor:2,timezoneId:'Asia/Singapore',colorScheme:o.scheme||'light'});
  await ctx.route('https://api.github.com/**',route=>{
    const p=decodeURIComponent(new URL(route.request().url()).pathname.replace('/repos/me/d/contents/',''));
    const js=(st,x)=>route.fulfill({status:st,contentType:'application/json',body:JSON.stringify(x)});
    if(o.down) return js(500,{message:'down'});
    if(/\/branches\//.test(p)) return js(200,{name:'main'});
    if(p==='data/events') return js(200,Object.keys(REPO).map(k=>k.split('/')[2]).map(d=>({type:'dir',name:d,path:'data/events/'+d})));
    if(REPO[p]) return js(200,{sha:'s'+p.length,path:p,content:Buffer.from(REPO[p].map(r=>JSON.stringify(r)).join('\n')+'\n').toString('base64')});
    const kids=Object.keys(REPO).filter(k=>k.startsWith(p+'/'));
    return kids.length?js(200,kids.map(k=>({type:'file',name:k.split('/').pop(),path:k,sha:'s'}))):js(404,{message:'Not Found'});
  });
  await ctx.addInitScript(({rows,token})=>{
    if(localStorage.getItem('babylog.cfg.v2')) return;
    localStorage.setItem('babylog.cfg.v2',JSON.stringify({who:'Des',device:'des',repo:'me/d',branch:'main',token}));
    localStorage.setItem('babylog.entries.v2',JSON.stringify(rows.map(r=>({...r,ms:Date.parse(r.ts),own:true,device:'des'}))));
  },{rows:o.rows||HERE,token:o.token===undefined?'t':o.token});
  const page=await ctx.newPage();
  page.errs=[]; page.on('pageerror',e=>page.errs.push(String(e)));
  await page.clock.install({time:NOW});
  await page.goto('http://localhost:8973/',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(400);
  return page;
}

const tabs=p=>p.evaluate(()=>[...document.querySelectorAll('[data-msview]')].map(h=>h.textContent).join());
const list=async(p,v)=>{await p.click(`[data-msview="${v}"]`);return p.evaluate(()=>[...document.querySelectorAll('#ms-lists .ms strong')].map(x=>x.textContent));};

(async()=>{
  await new Promise(r=>srv.listen(8973,r));
  const b=await chromium.launch();

  console.log('--- his age, on a phone that never held the birth weight ---');
  let page=await open_(b,{});
  await page.waitForTimeout(600);
  t('found in the repo, without opening anything', await page.evaluate(()=>$('age').innerText.replace(/\s+/g,' ')), '14 wk 2 d 3 months');
  t('only the first two days were read for it', await page.evaluate(()=>entries.filter(r=>r.type==='measure').length), 3);
  for (const n of ['sum','pump','baby','set','log']) {
    await page.click('#tab-'+n); await page.waitForTimeout(80);
    t('on screen on '+n, await page.isVisible('#age'), true);
  }
  await page.screenshot({path:`${SHOTS}/miles-home.png`});

  console.log('--- the screen ---');
  await page.click('#age'); await page.waitForTimeout(1000);
  t('a tap on the age opens it', await page.isVisible('#pane-miles'), true);
  t('three lists, counted', await tabs(page), 'Coming up 11,Achieved 1,Not ticked 9');
  t('it opens on what is coming up', await page.getAttribute('[data-msview="next"]','aria-pressed'), 'true');
  t('the past ones end where his age is', (await list(page,'past')).pop(), 'Head up 45 degrees');
  t('and what is next starts there', (await list(page,'next'))[0], 'Hands together');
  t('one written in words, fetched from the repo, is among the achieved', (await list(page,'seen')).join(), 'First bath he enjoyed');
  t('so is the longest timed', /held head up 30 sec/.test(await page.textContent('#ms-lists')), true);
  t('the check that is open', /3 to 5 months, open now/.test(await page.textContent('#ms-now')), true);

  console.log('--- ticking ---');
  await page.click('[data-msview="past"]');
  await page.click('[data-ms="smile"]');
  await page.fill('#ms-date','2026-02-20');
  await page.evaluate(()=>render());
  t('the ten-second repaint leaves the date alone', await page.inputValue('#ms-date'), '2026-02-20');
  await page.click('[data-mswhen="date"]'); await page.waitForTimeout(150);
  t('filed on the day he first did it', await page.evaluate(()=>{const r=entries.find(r=>r.subtype==='smile');return daySG(r.ms)+' '+r.own+' '+!!dirty['2026-02-20'];}), '2026-02-20 true true');
  await list(page,'seen');
  t('with his age then', /Smiles back\s*20 Feb 2026, at 5 wk 6 d/.test(await page.evaluate(()=>[...document.querySelectorAll('#ms-lists .ms')].map(x=>x.querySelector('.ms-b').innerText.replace(/\n+/g,' ')).join(' / '))), true);
  await list(page,'past');
  await page.click('[data-ms="face"]'); await page.click('[data-mswhen="unsure"]'); await page.waitForTimeout(150);
  await list(page,'seen');
  t('not sure when reads as "by"', /Looks at your face.{0,3}by 20 Apr 2026/.test(await page.evaluate(()=>document.querySelector('#ms-lists').innerText.replace(/\n+/g,' '))), true);
  await list(page,'next');
  await page.click('[data-ms="rolls"]'); await page.click('[data-mswhen="today"]'); await page.waitForTimeout(150);
  t('today: newest first', (await list(page,'seen'))[0], 'Rolls over');
  await page.screenshot({path:`${SHOTS}/miles-393.png`});
  await page.click('#ms-lists [data-del]'); await page.waitForTimeout(150);
  t('undone, it goes back to coming up', (await list(page,'next')).includes('Rolls over'), true);
  await page.click('#ms-later summary');
  t('further ahead opens', await page.isVisible('[data-ms="walks"]'), true);

  console.log('--- ways in and back ---');
  await page.click('#miles-back');
  t('back to the Log it was opened from', await page.isVisible('#pane-home'), true);
  await page.click('[data-go="more"]'); await page.click('[data-miles]'); await page.waitForTimeout(100);
  t('More opens it', await page.isVisible('#pane-miles'), true);
  await page.click('#miles-back');
  t('and back is More', await page.isVisible('#pane-cat'), true);
  await page.click('#age'); await page.click('#tab-log'); await page.click('#tab-baby');
  t('leaving by a tab puts it away', await page.evaluate(()=>[$('pane-miles').hidden,$('pane-baby').hidden].join()), 'true,false');
  t('the Baby tab names what is next', /Coming up: hands together/.test(await page.textContent('#baby-miles')), true);
  await page.click('#go-miles');
  t('and opens it', await page.isVisible('#pane-miles'), true);
  await page.click('#tab-baby');
  t('the Baby tab closes it', await page.isVisible('#baby-miles'), true);
  t('nothing threw', page.errs.join()||'none', 'none');
  await page.context().close();

  console.log('--- without a birth date ---');
  page=await open_(b,{token:''});
  t('the header asks for one', await page.evaluate(()=>$('age').innerText.replace(/\s+/g,' ')), 'Age set it');
  await page.click('#age');
  t('nothing is called late', await tabs(page), 'Coming up 0,Achieved 0');
  await page.fill('#ms-dob','2026-01-10'); await page.waitForTimeout(150);
  t('typed, it fills in both', await page.evaluate(()=>$('age').querySelector('b').textContent)+' '+await tabs(page), '14 wk 2 d Coming up 11,Achieved 0,Not ticked 9');
  await page.context().close();

  console.log('--- fits, and can be read ---');
  for (const [w,h,scheme] of [[375,667,'light'],[430,932,'dark']]) {
    page=await open_(b,{w,h,scheme});
    await page.waitForTimeout(500);
    /* The fullest header there is: a long time awake, and three-figure weeks. */
    const hd=await page.evaluate(()=>{const keep=[$('age').innerHTML,$('state-dur').textContent];
      $('state-dur').textContent='10h 45m'; $('age').innerHTML='<b>104 wk 6 d</b><small>24 months</small>';
      const k=[...document.querySelector('.state-main').children].map(x=>x.getBoundingClientRect());
      const o={over:document.querySelector('.state').scrollWidth-innerWidth,h:$('age').offsetHeight,bar:document.querySelector('.state').offsetHeight,
        apart:k.slice(1).every((r,i)=>r.left>=k[i].right-1),lines:$('state-dur').offsetHeight};
      $('age').innerHTML=keep[0]; $('state-dur').textContent=keep[1]; return o;});
    console.log('   '+w,JSON.stringify(hd));
    t('header holds at its fullest', hd.over<=0&&hd.apart&&hd.lines<40&&hd.h>=44&&hd.bar<=62, true);
    await page.click('#age'); await page.waitForTimeout(700);
    await page.screenshot({path:`${SHOTS}/miles-next-${w}.png`});
    await page.click('[data-msview="past"]'); await page.click('[data-ms="smile"]');
    const m=await page.evaluate(()=>{
      const lum=c=>{const v=c.match(/[\d.]+/g).slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]};
      const bg=lum(getComputedStyle(document.body).backgroundColor), cr=e=>{const a=lum(getComputedStyle(e).color);return (Math.max(a,bg)+.05)/(Math.min(a,bg)+.05)};
      const p=$('pane-miles');
      return {over:p.scrollWidth-p.clientWidth, text:Math.min(cr(document.querySelector('.ms-b em')),cr(document.querySelector('.age small')),cr(document.querySelector('#ms-src a'))),
        small:[...p.querySelectorAll('button,input,summary')].filter(x=>x.offsetParent&&x.id!=='miles-back'&&x.getBoundingClientRect().height<44).map(x=>x.className||x.id).join()};});
    console.log('   '+w+' '+scheme,JSON.stringify(m));
    t('nothing off the side', m.over<=0, true);
    t('text 4.5:1', m.text>=4.5, true);
    t('controls big enough to tap', m.small||'all', 'all');
    await page.screenshot({path:`${SHOTS}/miles-${w}-${scheme}.png`});
    await page.context().close();
  }
  await b.close(); srv.close();
  console.log(fail?'\n======== '+fail+' FAILURES ========':'\n======== ALL PASS ========');
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
