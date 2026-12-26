// Sync when GitHub is having a bad day. A fifty-day re-push stopped at the first refusal,
// oldest day first, so today's entries sat behind October and the strip read "sync failed".
// The stub is as strict about shas as the real API. Synthetic data, pinned clock.
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..','..');
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,q.url.split('?')[0]==='/'?'index.html':q.url.slice(1).split('?')[0]);
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}
  r.writeHead(200,{'Content-Type':/\.js$/.test(f)?'text/javascript':'text/html; charset=utf-8'});r.end(fs.readFileSync(f));});
const NOW=new Date('2026-11-19T18:00:00Z');                 // 02:00 on 20 Nov in Singapore
let fail=0; const t=(n,got,want)=>{const ok=String(got)===String(want);if(!ok)fail++;
  console.log((ok?'ok   ':'FAIL ')+n+' -> '+got+(ok?'':'   expected: '+want));};
const row=(day,id,time)=>({ts:`2026-11-${day}T${time||'01:00'}:00+08:00`,sender:'Simon',type:'nappy',subtype:'none',value:null,unit:'',note:'',raw:'x',
  msg_id:id,dur_min:null,ml_l:null,ml_r:null,pump_dev:'',added:''});
const days=['11','12','13','14','15','16','17','18','19','20'];
const file=d=>`data/events/2026-11-${d}/simon.jsonl`;
(async()=>{
  await new Promise(r=>srv.listen(8933,r)); const b=await chromium.launch();
  async function phone(repo,hook,dirty){
    const log=[]; let sha=0;
    const ctx=await b.newContext({viewport:{width:375,height:667},timezoneId:'Asia/Singapore'});
    await ctx.route('https://api.github.com/**',async route=>{
      const q=route.request(),p=decodeURIComponent(new URL(q.url()).pathname.replace('/repos/me/d/contents/','')),m=q.method();
      log.push(m+' '+p);
      const say=(status,o)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(o)});
      const h=await hook(m,p,log); if(h==='drop')return route.abort(); if(h)return say(h,{message:'stub says '+h});
      if(m==='PUT'){const x=JSON.parse(q.postData()),cur=repo[p]; if((cur&&x.sha!==cur.sha)||(!cur&&x.sha))return say(422,{message:'sha'});
        repo[p]={content:x.content,sha:'n'+(++sha)}; return say(200,{content:{sha:repo[p].sha}});}
      if(repo[p])return say(200,repo[p]);
      const kids=Object.keys(repo).filter(k=>k.startsWith(p+'/')); if(!kids.length)return say(404,{message:'Not Found'});
      return say(200,kids.map(k=>({type:'file',name:k.split('/').pop(),path:k,sha:repo[k].sha})));});
    await ctx.addInitScript(([rows,d])=>{ if(localStorage.getItem('babylog.cfg.v2'))return;
      localStorage.setItem('babylog.cfg.v2',JSON.stringify({dob:'2026-01-01',who:'Simon',device:'simon',repo:'me/d',branch:'main',token:'t'}));
      localStorage.setItem('babylog.dirty.v2',JSON.stringify(d));
      localStorage.setItem('babylog.entries.v2',JSON.stringify(rows.map(r=>Object.assign({ms:Date.parse(r.ts),own:true,device:'simon'},r))));},
      [days.map(d=>row(d,'m'+d)),dirty||{}]);
    const page=await ctx.newPage(); await page.clock.install({time:NOW}); await page.goto('http://localhost:8933/'); await page.waitForTimeout(400);
    return {ctx,page,log};
  }
  const run=async(p,s)=>{for(let i=0;i<s;i++){await p.clock.runFor(1000);await p.waitForTimeout(25);}};
  const enc=r=>Buffer.from(JSON.stringify(r)+'\n').toString('base64');
  const all=()=>Object.fromEntries(days.map(d=>['2026-11-'+d,true]));

  console.log('--- refusals and dropped requests part-way through ---');
  { const repo={}; const bad={[file('17')]:[409,409,409],[file('15')]:[502],[file('13')]:['drop','drop']};
    const P=await phone(repo,(m,p)=>m==='PUT'&&bad[p]&&bad[p].length?bad[p].shift():0,all());
    await run(P.page,25);
    t('every day arrives without a tap',days.filter(d=>repo[file(d)]).length,10);
    t('today goes first',P.log.filter(x=>/^PUT/.test(x))[0],'PUT '+file('20'));
    t('nothing is left waiting',await P.page.evaluate(()=>dirtyCount()+lastErr),'0');
    await P.ctx.close(); }

  console.log('--- a longer outage mends itself ---');
  { const repo={}; let down=true;
    const P=await phone(repo,(m)=>m==='PUT'&&down?503:0,{'2026-11-20':true});
    await run(P.page,12);
    t('it says so while it lasts',/1 waiting · sync failed/.test(await P.page.textContent('#sync-txt')),true);
    down=false; await run(P.page,45);
    t('then sends it with nobody touching the phone',!!repo[file('20')],true);
    t('and the strip clears',await P.page.isVisible('#sync'),false);
    await P.ctx.close(); }

  console.log('--- a full re-push of days already there writes nothing ---');
  { const repo={}; days.forEach(d=>repo[file(d)]={content:enc(row(d,'m'+d)),sha:'o'+d});
    const extra=row('12','unseen','02:00'); repo[file('12')].content=Buffer.from(JSON.stringify(row('12','m12'))+'\n'+JSON.stringify(extra)+'\n').toString('base64');
    const P=await phone(repo,()=>0);
    await P.page.click('#tab-set'); await P.page.click('#set-push'); await run(P.page,15);
    t('no file was rewritten',days.filter(d=>repo[file(d)].sha!=='o'+d).join(),'');
    t('a row this phone had never seen was taken in, not lost',await P.page.evaluate(()=>entries.some(r=>r.msg_id==='unseen')),true);
    t('nothing is left waiting',await P.page.evaluate(()=>dirtyCount()+lastErr),'0');
    await P.ctx.close(); }

  console.log('--- something logged while a push is in the air ---');
  { const repo={}; let go,held=new Promise(r=>go=r),first=true;
    const P=await phone(repo,async m=>{if(m==='PUT'&&first){first=false;await held;}return 0;},{'2026-11-20':true});
    await P.page.evaluate(()=>{add('nappy','big',null,'','','late');flush();}); go(); await run(P.page,3);
    t('is sent as well',Buffer.from(repo[file('20')].content,'base64').toString().trim().split('\n').length,2);
    await P.ctx.close(); }

  console.log('--- reading the other phone, at two in the morning ---');
  { const her='data/events/2026-11-19/des.jsonl',repo={}; let deny=false;
    const P=await phone(repo,(m,p)=>deny&&m==='GET'?500:0);
    await run(P.page,11);
    repo[her]={content:enc(Object.assign(row('19','hers','23:54'),{sender:'Des'})),sha:'h1'};
    await run(P.page,11);
    t('an entry from before midnight shows within ten seconds',await P.page.evaluate(()=>entries.some(r=>r.msg_id==='hers')),true);
    deny=true; await run(P.page,11);
    t('a read that is refused is said out loud',/Read-back failed: 500/.test(await P.page.evaluate(()=>lastErr)),true);
    deny=false; await run(P.page,11);
    t('and cleared by the next one that works',await P.page.evaluate(()=>lastErr),'');
    await P.ctx.close(); }
  await b.close();srv.close();
  console.log(fail?'\n======== '+fail+' FAILURES ========':'\n======== ALL PASS ========');process.exit(fail?1:0);
})();
