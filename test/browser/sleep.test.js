// The sleep chart on the Summary, and the time since the last pump and latch on the Pump
// tab. Both are worked out on screen from rows logged for other reasons, so what is checked
// is that they agree with those rows. Synthetic data, pinned clock.
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..','..');
const SHOTS=process.env.SHOTS||require('os').tmpdir();
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,q.url==='/'?'index.html':q.url.slice(1).split('?')[0]);
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}
  r.writeHead(200,{'Content-Type':/\.js$/.test(f)?'text/javascript':'text/html; charset=utf-8'});r.end(fs.readFileSync(f));});
const NOW=new Date('2026-11-20T06:00:00Z');            // 14:00 in Singapore
let n=0; const row=(day,time,type,subtype,value,unit,note)=>{const ts=`2026-11-${day}T${time}:00+08:00`;
  return {ts,ms:Date.parse(ts),sender:'Des',type,subtype:subtype||'',value:value||null,unit:unit||'',note:note||'',raw:'x',
    msg_id:'s'+(++n),dur_min:null,ml_l:null,ml_r:null,pump_dev:'',added:'',own:true,device:'des'};};
const rows=[
  row('17','08:00','sleep','start'),row('17','10:00','sleep','end'),row('17','11:00','sleep','end'),   // a missed start
  row('18','09:00','sleep','start'),row('18','11:00','sleep','end'),
  row('18','22:00','sleep','start'),row('19','04:00','sleep','end'),                                   // across midnight
  row('19','13:00','sleep','start'),row('19','13:05','sleep','end'),                                   // a sliver
  row('19','22:00','sleep','start'),row('20','05:00','sleep','end'),
  row('20','08:00','pump','',80,'ml'),row('20','11:30','feed','breast',10,'min','left'),
  row('20','12:00','pump','',60,'ml'),
  row('20','13:00','sleep','start')                                                                    // still asleep
];
let fail=0;
const t=(name,got,want)=>{const ok=String(got)===String(want);if(!ok)fail++;console.log((ok?'ok   ':'FAIL ')+name+' -> '+got+(ok?'':'   expected: '+want));};
(async()=>{
  await new Promise(r=>srv.listen(8931,r));
  const b=await chromium.launch();
  const ctx=await b.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true,timezoneId:'Asia/Singapore'});
  await ctx.addInitScript(d=>{localStorage.setItem('babylog.entries.v2',d);
    localStorage.setItem('babylog.cfg.v2',JSON.stringify({dob:'2026-09-01',who:'S',device:'des',repo:'',branch:'main',token:''}));},JSON.stringify(rows));
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.clock.install({time:NOW}); await p.goto('http://localhost:8931/'); await p.waitForTimeout(300);
  const tile=await p.textContent('#tile-sleep');
  await p.click('#tab-sum'); await p.waitForTimeout(300);

  console.log('--- the chart ---');
  const chart=await p.evaluate(()=>[...document.querySelectorAll('#sum-sleep .sl:not(.ax)')].map(r=>({d:r.children[0].textContent,
    n:r.children[2].textContent,b:[...r.querySelectorAll('button')].map(x=>[parseFloat(x.style.left),parseFloat(x.style.width)].join())})));
  t('two weeks, newest first',chart.length+' '+chart[0].d+' '+chart[13].d,'14 20 Nov 7 Nov');
  t('a night is split at midnight: ten to twelve on one day',chart[2].b[1],'91.67,8.33');
  t('and midnight to four on the next',chart[1].b[0],'0,16.67');
  t('a sleep still going on is drawn up to now',chart[0].b[1],'54.17,4.17');
  t('and counted: 5h plus 1h so far',chart[0].n,'6h 0m');
  t('the home tile gives the same figure',tile,'6h 0m today');
  t('a missed entry is marked',chart[3].n,'2h 0m*');
  t('a day with nothing says so',chart[4].n,'—');
  const note=await p.textContent('#sum-sleepnote');
  // 18 Nov: 2h day, 2h night. 19 Nov: 5m day, 6h night. 17 and today are left out.
  t('the averages use the two whole days only',/Average: 4h 0m at night .* and 1h 3m in the day, over 2 full days/.test(note),true);
  t('the longest is measured whole, not cut at midnight',/Longest: 7h 0m, from 22:00 on 19 Nov/.test(note),true);
  t('a sleep in progress is not reported as missed',await p.textContent('#sum-gaps'),'');
  const box=await p.evaluate(()=>{const r=document.querySelectorAll('#sum-sleep .t')[1];r.scrollIntoView({block:'center'});const q=r.getBoundingClientRect();return [q.left,q.width,q.top+q.height/2];});
  await p.touchscreen.tap(box[0]+box[1]*0.58,box[2]); await p.waitForTimeout(100);
  t('a tap beside a sliver still reads it out',await p.textContent('#toast-txt'),'19 Nov: 13:00 to 13:05, 5m');
  const con=await p.evaluate(()=>{const L=c=>{const v=c.match(/\d+/g).slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4)});return .2126*v[0]+.7152*v[1]+.0722*v[2];};
    const cs=getComputedStyle(document.documentElement),d=document.createElement('i');document.body.append(d);
    const g=v=>{d.style.color=cs.getPropertyValue(v);return L(getComputedStyle(d).color)};
    const a=g('--night'),bb=g('--line');return (Math.max(a,bb)+.05)/(Math.min(a,bb)+.05);});
  t('a bar stands out from the shaded night (3:1 or better)',con>=3,true);
  await p.locator('#sum-sleep').scrollIntoViewIfNeeded();
  await p.screenshot({path:`${SHOTS}/sleep-chart.png`});

  console.log('--- time since the last pump and latch ---');
  await p.click('#tab-pump'); await p.waitForTimeout(300);
  t('shown on the form for a session now',await p.textContent('#pm-since'),'2h 0m after pump · 2h 30m after latch (left)');
  await p.fill('#pm-time','11:45'); await p.dispatchEvent('#pm-time','change');
  t('and it follows the time being entered',await p.textContent('#pm-since'),'3h 45m after pump · 15m after latch (left)');
  const list=(await p.textContent('#pump-rows')).replace(/\s+/g,' ');
  t('the noon session says so too',/4h 0m after pump · 30m after latch \(left\)/.test(list),true);
  t('nothing of it is stored',await p.evaluate(()=>/after (pump|latch)/.test(localStorage.getItem('babylog.entries.v2'))),false);
  t('no errors',errs.filter(e=>!/ServiceWorker/.test(e)).join(),'');
  await b.close();srv.close();
  console.log(fail?'\n======== '+fail+' FAILURES ========':'\n======== ALL PASS ========');process.exit(fail?1:0);
})();
