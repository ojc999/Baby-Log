// The weight and height charts behind Summary, Growth. What can go wrong is not the drawing but what it
// stands on: an age counted from the wrong day, a weighing that never arrived from the repo,
// a dot plotted off its line, or a percentile more exact than the source it came from.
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
  'data/events/2026-02-10/simon.jsonl':[row('2026-02-10T10:00:00+08:00',4.2)]};
const HERE=[row('2026-03-10T10:00:00+08:00',5.3),row('2026-04-10T10:00:00+08:00',6.24),
  row('2026-04-10T10:05:00+08:00',60,'','length')];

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
  await page.goto('http://localhost:8972/',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(400);
  await page.click('#tab-baby'); await page.waitForTimeout(200);
  return page;
}
const table=p=>p.evaluate(()=>[...document.querySelectorAll('#growth-rows tr')].slice(1).map(r=>[...r.cells].map(c=>c.textContent).join('|')));

(async()=>{
  await new Promise(r=>srv.listen(8972,r));
  const b=await chromium.launch();

  console.log('--- from the Growth section, with the whole record behind it ---');
  let page=await open_(b,{});
  await page.click('#go-growth'); await page.waitForTimeout(1200);
  t('it opens over the Baby tab', await page.evaluate(()=>[$('pane-growth').hidden,$('pane-baby').hidden].join()), 'false,true');
  let rows=await table(page); console.log('   ',JSON.stringify(rows));
  t('all four weighings, two of them fetched from the repo', rows.length, 4);
  t('date of birth taken from the weight noted at birth', await page.inputValue('#growth-dob'), '2026-01-10');
  t('birth is day nought, just under the 50th line', rows[3], '10 Jan|0 days|3|25th–50th');
  t('the newest: 90 days', rows[0], '10 Apr|12 wk 6 d|6.24|50th–75th');
  t('and the sentence above the chart agrees', /6\.24 kg.*50th–75th percentile/.test(await page.textContent('#growth-now')), true);
  t('it says where the lines come from', /National Healthcare Group Polyclinics/.test(await page.textContent('#growth-src')), true);

  console.log('--- the drawing agrees with the figures ---');
  const g=await page.evaluate(()=>{
    const L=[...document.querySelectorAll('.pc')].map(l=>l.getAttribute('points').split(' ').map(p=>p.split(',').map(Number)));
    const D=[...document.querySelectorAll('.dot')].map(d=>[+d.getAttribute('cx'),+d.getAttribute('cy')]);
    const at=(l,x)=>{for(let i=1;i<l.length;i++) if(x<=l[i][0]) return l[i-1][1]+(l[i][1]-l[i-1][1])*(x-l[i-1][0])/(l[i][0]-l[i-1][0]);};
    return {lines:L.length,dots:D.length,
      above:D.map(d=>L.filter(l=>at(l,d[0])>d[1]).length).join(),
      labels:[...document.querySelectorAll('.gchart text')].map(x=>x.textContent).filter(x=>/^\d+(th|rd)$/.test(x)).join()};});
  t('seven lines, labelled', g.lines+':'+g.labels, '7:3rd,10th,25th,50th,75th,90th,97th');
  t('a dot for each weighing', g.dots, 4);
  const want=await page.evaluate(()=>growthPoints(birthDay().day,'weight').map(p=>linesAt(SG_BOYS_WEIGHT,p.m).filter(k=>k<p.v).length).join());
  t('and each dot sits between the lines the table names', g.above, want);
  t('it opens on six months at this age', await page.getAttribute('[data-gspan="6"]','aria-pressed'), 'true');
  await page.screenshot({path:`${SHOTS}/growth-393.png`});
  await page.click('[data-gspan="24"]'); await page.waitForTimeout(150);
  t('and can be widened', await page.getAttribute('[data-gspan="24"]','aria-pressed'), 'true');
  await page.screenshot({path:`${SHOTS}/growth-24.png`});

  console.log('--- height, on the same screen ---');
  await page.click('[data-gspan="6"]');
  await page.click('[data-gkind="height"]'); await page.waitForTimeout(150);
  rows=await table(page); console.log('   ',JSON.stringify(rows));
  t('heights only, no weight among them', rows.join(' / '), '10 Apr|12 wk 6 d|60|25th–50th / 10 Jan|0 days|50|50th–75th');
  t('titled, and in centimetres', await page.evaluate(()=>$('growth-title').textContent+'|'+
     /height in cm/.test(document.querySelector('.gchart').textContent)+'|'+/60 cm/.test($('growth-now').textContent)), 'Height for age|true|true');
  t('nothing on the screen still says weight', await page.evaluate(()=>
     ['growth-now','growth-chart','growth-every','growth-src','growth-note'].some(i=>/weigh|kg/i.test($(i).textContent))), false);
  await page.screenshot({path:`${SHOTS}/growth-height.png`});
  await page.click('[data-gspan="24"]'); await page.waitForTimeout(150);
  t('labels still apart at 24 months', await page.evaluate(()=>{
     const ys=[...document.querySelectorAll('.gchart text')].filter(x=>/^\d+(th|rd)$/.test(x.textContent)).map(x=>x.getBoundingClientRect().top).sort((a,b)=>a-b);
     return Math.min(...ys.slice(1).map((y,i)=>y-ys[i]))>=10;}), true);
  await page.click('[data-gkind="weight"]'); await page.waitForTimeout(150);
  t('and back to weight', (await table(page)).length, 4);

  console.log('--- the date of birth can be put right ---');
  await page.fill('#growth-dob','2026-01-12'); await page.waitForTimeout(200);
  rows=await table(page);
  t('ages move with it, and a weight before birth is left off', rows[0].split('|')[1]+' '+rows.length, '12 wk 4 d 3');
  await page.reload(); await page.waitForTimeout(400);
  t('and it is remembered', await page.evaluate(()=>cfg.dob), '2026-01-12');
  t('but it never leaves the phone as an entry', await page.evaluate(()=>entries.some(r=>JSON.stringify(r).includes('dob'))), false);
  t('nothing threw', page.errs.join()||'none', 'none');
  await page.context().close();

  console.log('--- the way back ---');
  page=await open_(b,{});
  await page.click('#go-growth'); await page.waitForTimeout(300);
  await page.click('#growth-back'); await page.waitForTimeout(150);
  t('Back returns to the Baby tab', await page.isVisible('#baby-growth'), true);
  await page.click('#go-growth'); await page.click('#tab-baby'); await page.waitForTimeout(150);
  t('so does the Baby tab', await page.isVisible('#baby-growth'), true);
  await page.click('#tab-sum'); await page.click('#go-stats'); await page.waitForTimeout(200);
  t('and the whole story still opens on its own', await page.evaluate(()=>[$('pane-stats').hidden,$('pane-growth').hidden].join()), 'false,true');
  await page.context().close();

  console.log('--- when something is missing it says so ---');
  page=await open_(b,{token:''});
  await page.click('#go-growth'); await page.waitForTimeout(300);
  t('no birth date: no chart, and a request for one', await page.evaluate(()=>
     !document.querySelector('.gchart')&&/date of birth/.test($('growth-now').textContent)), true);
  await page.fill('#growth-dob','2026-01-10'); await page.waitForTimeout(200);
  t('typing one draws it', await page.isVisible('.gchart'), true);
  await page.context().close();
  page=await open_(b,{down:true,rows:[row('2026-01-10T08:00:00+08:00',3.0,'At birth'),...HERE]});
  await page.click('#go-growth'); await page.waitForTimeout(800);
  t('a repo it cannot read is said to be unread', /may be missing/.test(await page.textContent('#growth-note')), true);
  await page.context().close();

  console.log('--- fits, and can be read, on both sizes and both themes ---');
  for (const [w,h,scheme] of [[375,667,'light'],[430,932,'dark']]) {
    page=await open_(b,{w,h,scheme});
    await page.click('#go-growth'); await page.waitForTimeout(900);
    const m=await page.evaluate(()=>{
      const lum=c=>{const v=c.match(/[\d.]+/g).slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]};
      const bg=lum(getComputedStyle(document.body).backgroundColor);
      const cr=c=>{const a=lum(c);return (Math.max(a,bg)+.05)/(Math.min(a,bg)+.05)};
      const p=$('pane-growth'), tx=[...document.querySelectorAll('.gchart text')];
      const box=document.querySelector('.gchart').getBoundingClientRect();
      const ys=tx.filter(x=>/^\d+(th|rd)$/.test(x.textContent)).map(x=>x.getBoundingClientRect().top).sort((a,b)=>a-b);
      return {over:p.scrollWidth-p.clientWidth, cut:tx.filter(x=>{const r=x.getBoundingClientRect();return r.right>box.right+1||r.left<box.left-1}).length,
        gap:Math.min(...ys.slice(1).map((y,i)=>y-ys[i])),
        text:cr(getComputedStyle(tx[0]).fill), line:cr(getComputedStyle(document.querySelector('.pc')).stroke),
        dot:cr(getComputedStyle(document.querySelector('.dot')).fill), link:cr(getComputedStyle(document.querySelector('#growth-src a')).color),
        small:[...p.querySelectorAll('button,input')].filter(x=>x.offsetParent&&x.id!=='growth-back'&&x.getBoundingClientRect().height<44).length};});
    console.log('   '+w+' '+scheme,JSON.stringify(m));
    t('nothing off the side or cut off', m.over<=0&&m.cut===0, true);
    t('percentile labels do not overlap', m.gap>=10, true);
    t('text 4.5:1, lines and dots 3:1', m.text>=4.5&&m.link>=4.5&&m.line>=3&&m.dot>=3, true);
    t('controls big enough to tap', m.small, 0);
    await page.screenshot({path:`${SHOTS}/growth-${w}-${scheme}.png`});
    await page.context().close();
  }
  await b.close(); srv.close();
  console.log(fail?'\n======== '+fail+' FAILURES ========':'\n======== ALL PASS ========');
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
