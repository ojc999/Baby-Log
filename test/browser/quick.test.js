// The one-tap shortcuts on the home screen, and the timed milestones under More. In a real
// browser because what can go wrong is a tap: landing on the wrong time, landing twice, or
// pushing the logging tiles off the first screen of a small phone.
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path'),url=require('url');
const ROOT=path.resolve(__dirname,'..','..');
const SHOTS=process.env.SHOTS||path.join(require('os').tmpdir(),'baby-log-shots');
fs.mkdirSync(SHOTS,{recursive:true});
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(url.parse(q.url).pathname);if(p==='/')p='/index.html';
  const f=path.join(ROOT,p); if(!f.startsWith(ROOT)||!fs.existsSync(f)){r.writeHead(404);return r.end('no');}
  r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});r.end(fs.readFileSync(f));});
const NOW=new Date('2026-11-11T06:00:00Z');   // 14:00 Singapore
let fail=0;
const t=(n,got,want)=>{const ok=String(got)===String(want);if(!ok)fail++;
  console.log((ok?'ok   ':'FAIL ')+n+' -> '+got+(ok?'':'   expected: '+want));};

async function open_(b, w, h) {
  const ctx=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,
    deviceScaleFactor:2,timezoneId:'Asia/Singapore'});
  await ctx.addInitScript(()=>{
    localStorage.setItem('babylog.cfg.v2',JSON.stringify(
      {who:'Des',device:'des',repo:'me/d',branch:'main',token:''}));
    // One of each kind the home screen has a card for, so it is at its tallest.
    const mk=(ts,type,subtype,value,unit)=>({ms:Date.parse(ts),ts,sender:'Des',type,subtype,
      value:value||null,unit:unit||'',note:'',raw:type,msg_id:ts,dur_min:null,ml_l:null,
      ml_r:null,pump_dev:'',added:'',own:true,device:'des'});
    localStorage.setItem('babylog.entries.v2',JSON.stringify([
      mk('2026-11-11T09:00:00+08:00','nappy','big'),
      mk('2026-11-11T10:00:00+08:00','pump','',80,'ml'),
      mk('2026-11-11T11:00:00+08:00','feed','formula',90,'ml'),
      mk('2026-11-11T12:00:00+08:00','sleep','start')]));
  });
  const page=await ctx.newPage();
  await page.clock.install({time:NOW});
  await page.goto('http://localhost:8971/',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(500);
  return page;
}
const last=page=>page.evaluate(()=>{const r=entries[entries.length-1];
  return [r.type,r.subtype,r.value,r.unit,hhmm(r.ms)].join('|');});
const count=page=>page.evaluate(()=>live().length);

(async()=>{
  await new Promise(r=>srv.listen(8971,r));
  const b=await chromium.launch();

  console.log('--- everything you log with is on the first screen ---');
  for (const [w,h] of [[375,667],[393,852],[412,915]]) {
    const p=await open_(b,w,h);
    const m=await p.evaluate(()=>{
      const tabs=document.querySelector('.tabs').getBoundingClientRect().top;
      const bs=[...document.querySelectorAll('#quick button')].map(x=>x.getBoundingClientRect());
      const tl=[...document.querySelectorAll('.tile')].map(x=>x.getBoundingClientRect());
      return {q:bs.length, row:new Set(bs.map(r=>Math.round(r.top))).size,
        minW:Math.min(...bs.map(r=>r.width)), minH:Math.min(...bs.map(r=>r.height)),
        clipped:[...document.querySelectorAll('#quick button')].filter(x=>x.scrollWidth>x.clientWidth).length,
        quickIn:Math.max(...bs.map(r=>r.bottom))<=tabs,
        tileTop:Math.max(...tl.map(r=>r.top+44))<=tabs, wide:document.documentElement.scrollWidth-innerWidth};});
    console.log('   '+w+'x'+h+':',JSON.stringify(m));
    t('four shortcuts on one row at '+w, m.q+'/'+m.row, '4/1');
    t('each big enough to hit', m.minW>=44&&m.minH>=44, true);
    t('no label cut off', m.clipped, 0);
    t('all on screen without scrolling', m.quickIn, true);
    t('and every tile can still be tapped without scrolling', m.tileTop, true);
    t('nothing scrolls sideways', m.wide<=0, true);
    await p.screenshot({path:`${SHOTS}/quick-${w}.png`});
    await p.context().close();
  }

  console.log('--- one tap each ---');
  let page=await open_(b,393,852);
  const before=await count(page);
  await page.click('[data-quick="0"]'); await page.waitForTimeout(200);
  t('120 ml of EBM, now', await last(page), 'feed|expressed|120|ml|14:00');
  t('the toast names it', /Expressed milk 120 ml/.test(await page.textContent('#toast-txt')), true);
  await page.click('[data-quick="0"]'); await page.waitForTimeout(100);
  t('a bounced second tap is not a second bottle', await count(page), before+1);
  await page.click('#toast-act'); await page.waitForTimeout(300);
  t('Undo takes it back', await count(page), before);
  await page.clock.runFor(60000);
  await page.click('[data-quick="0"]'); await page.waitForTimeout(100);
  t('a later tap does log', await count(page), before+1);
  await page.clock.runFor(60000);
  await page.click('[data-quick="1"]'); await page.waitForTimeout(100);
  t('no poop', (await last(page)).slice(0,11), 'nappy|none|');
  await page.clock.runFor(60000);
  t('he is asleep to begin with', await page.textContent('#state-lbl'), 'Asleep');
  await page.click('[data-quick="2"]'); await page.waitForTimeout(100);
  t('awake changes the header', await page.textContent('#state-lbl'), 'Awake');
  await page.clock.runFor(60000);
  await page.click('[data-quick="3"]'); await page.waitForTimeout(100);
  t('and asleep changes it back', await page.textContent('#state-lbl'), 'Asleep');

  console.log('--- "now" means now, even with a time armed on another page ---');
  await page.click('[data-go="feed"]'); await page.waitForTimeout(150);
  await page.click('#when [data-off="30"]');
  await page.click('#cat-back'); await page.waitForTimeout(150);
  await page.clock.runFor(60000);
  await page.click('[data-quick="1"]'); await page.waitForTimeout(100);
  t('logged at the clock, not half an hour ago', await page.evaluate(()=>
     Date.now()-Math.max(...live().filter(r=>r.type==='nappy').map(r=>r.ms))<5000), true);

  console.log('--- milestones, under More ---');
  t('no tummy time tile', await page.isVisible('[data-go="tummy"]'), false);
  await page.click('[data-go="more"]'); await page.waitForTimeout(200);
  await page.screenshot({path:`${SHOTS}/more-393.png`, fullPage:true});
  t('no tummy time button either', /tummy/i.test(await page.textContent('#cat-body')), false);
  await page.click('[data-sheet="headup"]'); await page.waitForTimeout(200);
  await page.click('#sheet [data-preset="30"]');
  await page.click('#sheet-save'); await page.waitForTimeout(200);
  t('head up is logged in seconds', (await last(page)).slice(0,24), 'milestone|headup|30|sec|');
  t('and reads back in words', /Held head up 30 sec/.test(await page.textContent('#cat-recent')), true);
  await page.click('[data-sheet="sit"]'); await page.waitForTimeout(200);
  await page.click('#sheet-save'); await page.waitForTimeout(200);
  t('so is sitting', (await last(page)).slice(0,14), 'milestone|sit|');
  await page.click('[data-prefill="milestone "]'); await page.waitForTimeout(100);
  t('anything else goes in as words', await page.inputValue('#free'), 'milestone ');
  await page.context().close();

  await b.close(); srv.close();
  console.log(fail?'\n======== '+fail+' FAILURES ========':'\n======== ALL PASS ========');
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
