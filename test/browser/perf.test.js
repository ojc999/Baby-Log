// Why this file exists.
//
// The Summary tab took 2.8 seconds to draw on an iPhone at two thousand entries, and the
// Log tab 0.4s. Nothing was broken: every number was right, every test passed, and the
// cause was invisible to all of them. `sgParts()` built a fresh `Intl.DateTimeFormat` on
// every call, and `daySG()` - which goes through it - is called once per row inside the
// twenty-one full-record filters the seven-day table runs. That is roughly sixty thousand
// formatter constructions to draw one screen, and it got worse every day the archive grew.
//
// A wall-clock assertion alone would be flaky, so the real check here counts how many
// times the page constructs a formatter during one render. That is deterministic: it was
// tens of thousands, it should be a handful. The timing check sits beside it as a coarse
// backstop with generous headroom.
const { webkit, chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path'),url=require('url');
const ROOT=path.resolve(__dirname,'..','..');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(url.parse(q.url).pathname);if(p==='/')p='/index.html';
  const f=path.join(ROOT,p); if(!f.startsWith(ROOT)||!fs.existsSync(f)){r.writeHead(404);return r.end('no');}
  r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});r.end(fs.readFileSync(f));});
let fail=0;
const t=(n,got,want)=>{const ok=String(got)===String(want);if(!ok)fail++;
  console.log((ok?'ok   ':'FAIL ')+n+' -> '+got+(ok?'':'   expected: '+want));};
const ok=(n,cond,detail)=>{if(!cond)fail++;
  console.log((cond?'ok   ':'FAIL ')+n+(detail!==undefined?' -> '+detail:''));};

// Synthetic rows at the shape and volume of a real archive. No real entries.
const seed = n => {
  const rows=[]; const day0=Date.parse('2026-10-05T08:00:00+08:00'); let i=0;
  while(rows.length<n){
    const d=Math.floor(i/28), ms=day0+d*86400000+(i%28)*2700000;
    const mk=(type,subtype,value,unit,extra)=>Object.assign({ms,ts:new Date(ms).toISOString().replace('Z','+08:00'),
      sender:'A',type,subtype,value:value===undefined?null:value,unit:unit||'',note:'',raw:type,
      msg_id:'m'+i,dur_min:null,ml_l:null,ml_r:null,pump_dev:'',added:'',own:true,device:'a'},extra||{});
    const k=i%7;
    if(k<3) rows.push(mk('feed', k===0?'formula':(k===1?'expressed':'breast'), k===2?18:95, k===2?'min':'ml'));
    else if(k===3) rows.push(mk('nappy', i%3===0?'none':(i%3===1?'small':'big')));
    else if(k===4) rows.push(mk('pump','',90,'ml',{ml_l:40,ml_r:50,pump_dev:'spectra'}));
    else if(k===5) rows.push(mk('sleep','start'));
    else rows.push(mk('sleep','end'));
    i++;
  }
  localStorage.setItem('babylog.cfg.v2',JSON.stringify({who:'A',device:'a',repo:'me/d',branch:'main',token:''}));
  localStorage.setItem('babylog.entries.v2',JSON.stringify(rows));
};

const ROWS = 2000;          // about seventy days in; the archive passed this in December
const MAX_FORMATTERS = 20;  // was ~46,000
const MAX_PARTS = 400;      // was ~46,000; a warm cache should need almost none
const MAX_MS = 600;         // was ~2,800 on WebKit; generous so a slow runner is not flaky

(async()=>{
  await new Promise(r=>srv.listen(8993,r));
  for (const [name, E] of [['webkit', webkit], ['chromium', chromium]]) {
    let b;
    try { b = await E.launch(); }
    catch (e) {
      console.log('\n--- ' + name + ': engine not installed, skipped (npx playwright install ' + name + ') ---');
      continue;
    }
    console.log('\n--- ' + name + ', ' + ROWS + ' entries ---');
    const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,timezoneId:'Asia/Singapore'});
    await ctx.addInitScript(seed, ROWS);
    const page=await ctx.newPage();
    await page.goto('http://localhost:8993/',{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(600);

    const r = await page.evaluate(()=>{
      // Count formatter constructions across one Summary render.
      const Real = Intl.DateTimeFormat;
      let built = 0;
      // eslint-disable-next-line no-global-assign
      Intl.DateTimeFormat = function(...a){ built++; return new Real(...a); };
      Intl.DateTimeFormat.prototype = Real.prototype;
      // And count the conversions themselves. Hoisting the formatter fixes `built`;
      // only the day cache fixes this one, and it is the larger number of the two.
      const realParts = Real.prototype.formatToParts;
      let parts = 0;
      Real.prototype.formatToParts = function(...a){ parts++; return realParts.apply(this, a); };
      const t0 = performance.now();
      renderSummary();
      const ms = performance.now() - t0;
      Intl.DateTimeFormat = Real;
      Real.prototype.formatToParts = realParts;

      // The cache must not be lying: recompute every row's day from scratch and compare.
      const cached = entries.map(e => daySG(e.ms));
      dayCache = {}; dayCacheN = 0;
      const fresh = entries.map(e => daySG(e.ms));
      let drift = 0;
      for (let i = 0; i < cached.length; i++) if (cached[i] !== fresh[i]) drift++;

      // And distinct timestamps must still get distinct answers.
      const spread = new Set(entries.map(e => daySG(e.ms))).size;
      return { built, parts, ms: Math.round(ms), rows: entries.length, drift, spread };
    });

    console.log('   formatters built: %d | date conversions: %d | render: %dms | distinct days: %d',
                r.built, r.parts, r.ms, r.spread);
    t(name + ': the archive is the size we think', r.rows, ROWS);
    ok(name + ': one Summary render builds a handful of formatters, not thousands',
       r.built <= MAX_FORMATTERS, r.built + ' (limit ' + MAX_FORMATTERS + ')');
    ok(name + ': and barely converts a date, because the day cache holds',
       r.parts <= MAX_PARTS, r.parts + ' (limit ' + MAX_PARTS + ')');
    ok(name + ': and finishes well inside a second',
       r.ms <= MAX_MS, r.ms + 'ms (limit ' + MAX_MS + 'ms)');
    t(name + ': the day cache agrees with recomputing from scratch', r.drift, 0);
    ok(name + ': distinct timestamps still map to distinct days',
       r.spread > 50, r.spread + ' days');
    await ctx.close();
    await b.close();
  }
  srv.close();
  console.log(fail ? '\n======== ' + fail + ' FAILURES ========' : '\n======== ALL PASS ========');
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
