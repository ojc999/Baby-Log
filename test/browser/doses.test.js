// Doses of simeticone and vitamin D, counted per day. The question behind this
// screen is "how many has he had today", so the number has to be on the Summary tab where
// the day's figures are, not buried on a tab you open once a week.
//
// Vitamin D is a daily: its card shows from midnight, amber, because a day without it is a
// missed dose rather than a quiet day. Simeticone is as-needed, so its card appears only
// once a dose has gone in. The seven-day table gains a column per addition the week
// actually had, which is also the width risk this file watches - two extra columns on a
// 320px phone is the narrowest this screen has ever had to be.
const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path'),url=require('url');
const ROOT=path.resolve(__dirname,'..','..');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(url.parse(q.url).pathname);if(p==='/')p='/index.html';
  const f=path.join(ROOT,p); if(!f.startsWith(ROOT)||!fs.existsSync(f)){r.writeHead(404);return r.end('no');}
  r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});r.end(fs.readFileSync(f));});
const NOW=new Date('2026-11-11T06:00:00Z');   // 14:00 Singapore, 11 Nov
let fail=0;
const t=(n,got,want)=>{const ok=String(got)===String(want);if(!ok)fail++;
  console.log((ok?'ok   ':'FAIL ')+n+' -> '+got+(ok?'':'   expected: '+want));};
// A missing card must read as a clean failure, not a TypeError that kills the run before
// anything else is checked - a crash reports nothing about the other twenty assertions.
const cards=async page=>{
  const o = await page.evaluate(()=>{const o={};
    document.querySelectorAll('#sum-today .lcard').forEach(c=>{
      const dd=c.querySelector('dd'),sm=c.querySelector('small');
      o[c.querySelector('dt').textContent]=[dd.textContent.replace(sm.textContent,''),sm.textContent];});
    return o;});
  return new Proxy(o, {get:(t,k)=> k in t ? t[k] : ['(no such card)','(no such card)']});
};
const weekRow=(page,day)=>page.evaluate(d=>{
  for(const tr of document.querySelectorAll('#sum-week tr'))
    if((tr.cells[0]||{}).textContent===d) return [...tr.cells].map(c=>c.textContent);
  return null;},day);
const weekHead=page=>page.evaluate(()=>
  [...document.querySelectorAll('#sum-week tr:first-child th')].map(h=>h.textContent));
// By column name, not by position: the dose columns come and go, so counting from either
// end of a row silently reads the wrong figure the moment a week has simeticone in it.
const weekCell=(page,day,head)=>page.evaluate(([d,h])=>{
  const hs=[...document.querySelectorAll('#sum-week tr:first-child th')].map(x=>x.textContent);
  const i=hs.indexOf(h);
  if(i<0) return '(no such column: '+hs.join(',')+')';
  for(const tr of document.querySelectorAll('#sum-week tr'))
    if((tr.cells[0]||{}).textContent===d)
      return tr.cells[i] ? tr.cells[i].textContent : '(no such cell)';
  return '(no such day)';},[day,head]);

// addInitScript serialises the function, so it cannot see anything from this scope:
// the rows have to travel as an argument or they arrive as an empty page.
const seed = rows => {
  const mk=(ts,type,subtype,value,unit,added)=>({ms:Date.parse(ts),ts,sender:'Des',type,subtype,
    value:value===undefined?null:value,unit:unit||'',note:'',raw:type,msg_id:ts+type+subtype+(added||''),
    dur_min:null,ml_l:null,ml_r:null,pump_dev:'',added:added||'',own:true,device:'des'});
  localStorage.setItem('babylog.cfg.v2',JSON.stringify(
    {who:'Des',device:'des',repo:'me/d',branch:'main',token:''}));
  localStorage.setItem('babylog.entries.v2',JSON.stringify(rows.map(a=>mk(...a))));
};

async function open_(b, rows, width) {
  const ctx=await b.newContext({viewport:{width:width||375,height:667},isMobile:true,timezoneId:'Asia/Singapore'});
  await ctx.addInitScript(seed, rows);
  const page=await ctx.newPage();
  await page.clock.install({time:NOW});
  await page.goto('http://localhost:8966/',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(600);
  await page.click('#tab-sum'); await page.waitForTimeout(500);
  return page;
}

(async()=>{
  await new Promise(r=>srv.listen(8966,r));
  const b=await chromium.launch();

  console.log('--- a day with doses in it ---');
  let page = await open_(b, [
    ['2026-11-11T07:00:00+08:00','feed','formula',90,'ml','simeticone'],
    ['2026-11-11T10:00:00+08:00','feed','expressed',60,'ml','biogaia+simeticone'],
    ['2026-11-11T13:00:00+08:00','feed','formula',80,'ml','simeticone'],
    ['2026-11-11T11:00:00+08:00','feed','breast',20,'min',''],
    // yesterday, so the week column has something to vary against
    ['2026-11-10T09:00:00+08:00','feed','formula',90,'ml','simeticone'],
    ['2026-11-09T09:00:00+08:00','feed','formula',90,'ml','']
  ]);
  const c = await cards(page);
  console.log('   cards:', JSON.stringify(c));
  t('simeticone is counted for the day', c['Simeticone'][0], '3');
  t('as doses, not millilitres', c['Simeticone'][1], '3 doses');
  t('the feeds card is unchanged by any of it', c['Feeds'][0], '4');
  t('and no card for BioGaia, which is not given any more', c['BioGaia'][0], '(no such card)');
  t('no two cards share a name', await page.evaluate(()=>{
     const n=[...document.querySelectorAll('#sum-today .lcard')].map(c=>c.querySelector('dt').textContent);
     return n.length - new Set(n).size;}), 0);
  t('a retired option counted on old feeds says where it was',
     c['BioGaia in feeds'][1], '1 dose');

  console.log('--- and the days behind it ---');
  const head = await weekHead(page);
  t('the week table gains a column', head.join(','), 'Day,Feeds,EBM,Fml,Nappy,Poo,Slept,Sim');
  t('today reads three', (await weekRow(page,'11 Nov')).pop(), '3');
  t('yesterday one', (await weekRow(page,'10 Nov')).pop(), '1');
  t('a day with feeds but no doses reads as a dash', (await weekRow(page,'9 Nov')).pop(), '—');
  t('and the note says what the column is',
     /<b>Sim<\/b> is simeticone, counted one to a feed/
       .test(await page.evaluate(()=>document.getElementById('sum-weeknote').innerHTML)), true);
  t('and names only the column that is there', /vitamin D/
       .test(await page.textContent('#sum-weeknote')), false);
  t('a day with nothing at all still spans the right width', await page.evaluate(()=>{
     for(const tr of document.querySelectorAll('#sum-week tr'))
       if(/nothing logged/.test(tr.textContent)) return tr.cells[1].getAttribute('colspan');
     return 'no empty day';}), '7');
  await page.context().close();

  console.log('--- a week with none: no column, no clutter ---');
  page = await open_(b, [
    ['2026-11-11T07:00:00+08:00','feed','formula',90,'ml',''],
    ['2026-11-11T10:00:00+08:00','feed','breast',20,'min','']
  ]);
  const c2 = await cards(page);
  t('no card for something that was not given', c2['Simeticone'][0], '(no such card)');
  t('and no column either',
     (await weekHead(page)).join(','), 'Day,Feeds,EBM,Fml,Nappy,Poo,Slept');
  t('the empty-day span narrows to match', await page.evaluate(()=>{
     for(const tr of document.querySelectorAll('#sum-week tr'))
       if(/nothing logged/.test(tr.textContent)) return tr.cells[1].getAttribute('colspan');
     return 'no empty day';}), '6');
  t('and the note does not explain a column that is not there',
     /is simeticone/.test(await page.textContent('#sum-weeknote')), false);
  // Vitamin D is the one addition whose absence is itself the finding.
  t('vitamin D shows anyway, because a day without it is a missed dose',
     c2['Vitamin D'][0], 'not yet');
  t('and says how to give it', c2['Vitamin D'][1], 'give it with a milk feed');
  t('amber while it is owed', await page.evaluate(()=>{
     for(const c of document.querySelectorAll('#sum-today .lcard'))
       if(c.querySelector('dt').textContent==='Vitamin D') return c.classList.contains('stale');
     return 'no card';}), true);
  await page.context().close();

  console.log('--- vitamin D, once it has gone into a feed ---');
  page = await open_(b, [
    ['2026-11-11T07:00:00+08:00','feed','formula',90,'ml','simeticone+vitd'],
    ['2026-11-11T13:00:00+08:00','feed','formula',80,'ml','simeticone'],
    ['2026-11-10T09:00:00+08:00','feed','formula',90,'ml','vitd']
  ], 320);
  const c4 = await cards(page);
  console.log('   cards:', JSON.stringify(c4));
  t('it is counted like any other dose', c4['Vitamin D'][0], '1');
  t('and reads as a dose, not millilitres', c4['Vitamin D'][1], '1 dose');
  t('no longer amber once it is in', await page.evaluate(()=>{
     for(const c of document.querySelectorAll('#sum-today .lcard'))
       if(c.querySelector('dt').textContent==='Vitamin D') return c.classList.contains('stale');
     return 'no card';}), false);
  t('still no two cards sharing a name', await page.evaluate(()=>{
     const n=[...document.querySelectorAll('#sum-today .lcard')].map(c=>c.querySelector('dt').textContent);
     return n.length - new Set(n).size;}), 0);
  t('the table carries a column for each, in picker order',
     (await weekHead(page)).join(','), 'Day,Feeds,EBM,Fml,Nappy,Poo,Slept,Sim,VitD');
  t('today reads two simeticone and one vitamin D',
     (await weekRow(page,'11 Nov')).slice(-2).join('/'), '2/1');
  t('yesterday the other way round', (await weekRow(page,'10 Nov')).slice(-2).join('/'), '—/1');
  t('the note names both columns',
     /<b>Sim<\/b> is simeticone, <b>VitD<\/b> is vitamin D, counted one to a feed/
       .test(await page.evaluate(()=>document.getElementById('sum-weeknote').innerHTML)), true);
  t('and an empty day spans both', await page.evaluate(()=>{
     for(const tr of document.querySelectorAll('#sum-week tr'))
       if(/nothing logged/.test(tr.textContent)) return tr.cells[1].getAttribute('colspan');
     return 'no empty day';}), '8');
  // Nine columns is the widest this table ever gets. It was already too wide for a
  // 320px phone at seven, and `.wrap` scrolls sideways for exactly that - but the page
  // behind it must not move, or every tab goes with it. Measured at 320 (iPhone SE,
  // first generation), then at the two sizes a phone in use today actually is.
  const fitted = await page.evaluate(()=>{
    const tb=document.getElementById('sum-week');
    return {tbl:tb.scrollWidth, box:tb.parentElement.clientWidth,
            scrolls:tb.parentElement.scrollWidth > tb.parentElement.clientWidth,
            page:document.documentElement.scrollWidth, win:window.innerWidth};});
  console.log('   width at 320px:', JSON.stringify(fitted));
  t('at 320px the table scrolls inside its own box', fitted.scrolls, true);
  t('and the page behind it does not move', fitted.page <= fitted.win, true);
  await page.context().close();

  // A day at its widest in every column at once. Three-figure volumes on BOTH milk
  // columns, a dozen feeds and nappies, and a night in double-figure hours - a four-figure
  // daily volume is not physiologically possible for an infant, so seeding one would have
  // made the table fail a test no real day could set. Seeded rather than assumed, because
  // the column that overflows is always the one nobody pictured.
  const widest = [
    ['2026-11-10T20:00:00+08:00','sleep','start'],
    ['2026-11-11T08:20:00+08:00','sleep','end'],       // runs through midnight
    ['2026-11-10T09:00:00+08:00','feed','formula',90,'ml','vitd']
  ];
  for (let i = 0; i < 6; i++) {
    widest.push(['2026-11-11T0' + (i % 10) + ':' + (10 + i) + ':00+08:00',
                 'feed','expressed',95,'ml','simeticone' + (i ? '' : '+vitd')]);
    widest.push(['2026-11-11T1' + (i % 10) + ':' + (10 + i) + ':00+08:00',
                 'feed','formula',95,'ml','']);
    widest.push(['2026-11-11T0' + (i % 10) + ':' + (20 + i) + ':00+08:00','nappy',
                 i < 3 ? 'small' : 'big']);
    widest.push(['2026-11-11T1' + (i % 10) + ':' + (40 + i) + ':00+08:00','nappy','none']);
  }
  // 375 is an iPhone SE, 390 a 13/14, 393 a 15/16, 430 a Pro Max. A 360pt phone (the
  // discontinued 12/13 mini) and the 320pt first-generation SE scroll the table instead:
  // the nine columns need 336px and a 360pt phone's box is 328. Eight more pixels were
  // available by heading the column "Poo" rather than "Dirty", and were not taken - the
  // card on the same screen says DIRTY, and two words for one thing reads as two measures.
  for (const w of [375, 390, 393, 430]) {
    page = await open_(b, widest, w);
    const fit = await page.evaluate(()=>{
      const tb=document.getElementById('sum-week');
      return {cols:tb.querySelectorAll('tr:first-child th').length,
              scrolls:tb.parentElement.scrollWidth > tb.parentElement.clientWidth,
              page:document.documentElement.scrollWidth, win:window.innerWidth};});
    console.log('   at '+w+'px:', JSON.stringify(fit));
    t('all nine columns are on screen at '+w+'px, no swiping',
       fit.cols+'/'+fit.scrolls, '9/false');
    t('and the page does not scroll sideways at '+w+'px', fit.page <= fit.win, true);
    // The today marker is what made room: under the date, not beside it.
    t('the row for today still says so at '+w+'px', await page.evaluate(()=>{
       const tr=document.querySelector('#sum-week tr.today');
       return tr ? getComputedStyle(tr.cells[0],'::after').content : 'no today row';}),
       '"today"');
    await page.context().close();
  }

  console.log('--- the day\'s milk, split by what it was ---');
  page = await open_(b, [
    ['2026-11-11T07:00:00+08:00','feed','expressed',80,'ml',''],
    ['2026-11-11T10:00:00+08:00','feed','expressed',60,'ml',''],
    ['2026-11-11T13:00:00+08:00','feed','formula',95,'ml',''],
    ['2026-11-11T16:00:00+08:00','feed','breast',18,'min',''],
    // the night before, logged across midnight
    ['2026-11-10T21:30:00+08:00','sleep','start'],
    ['2026-11-11T05:10:00+08:00','sleep','end'],
    ['2026-11-10T09:00:00+08:00','feed','formula',90,'ml','']
  ]);
  const cm = await cards(page);
  console.log('   cards:', JSON.stringify(cm));
  t('her milk has a card of its own', cm['EBM'][0], '140');
  t('and says it is what he drank', cm['EBM'][1], 'ml he drank');
  t('formula has its own', cm['Formula'][0], '95');
  t('the feeds card still carries the total', cm['Feeds'][1], '235 ml + 18 min');
  t('and still counts the breastfeed as a feed', cm['Feeds'][0], '4');
  t('no two cards share a name', await page.evaluate(()=>{
     const n=[...document.querySelectorAll('#sum-today .lcard')].map(c=>c.querySelector('dt').textContent);
     return n.length - new Set(n).size;}), 0);

  console.log('--- the night across midnight lands on both days ---');
  // It used to count as nothing on either, and mark both as having a missed entry.
  t('today holds the part after midnight', cm['Slept'][0], '5h 10m');
  t('as its longest stretch', cm['Slept'][1], 'longest 5h 10m');
  t('and no gap is claimed, because nothing was missed',
     (await page.textContent('#sum-gaps')||'').trim(), '');
  t('yesterday holds the part before midnight',
     await weekCell(page,'10 Nov','Slept'), '2h 30m');
  t('with no asterisk on either day',
     /\*/.test((await weekRow(page,'11 Nov')).join('')+(await weekRow(page,'10 Nov')).join('')), false);

  console.log('--- and the seven-day table splits them too ---');
  const h2 = await weekHead(page);
  t('a column each, no combined ml', h2.join(','), 'Day,Feeds,EBM,Fml,Nappy,Poo,Slept');
  t('today reads her milk then formula',
     (await weekCell(page,'11 Nov','EBM'))+'/'+(await weekCell(page,'11 Nov','Fml')), '140/95');
  t('a day with only formula shows a dash for hers',
     (await weekCell(page,'10 Nov','EBM'))+'/'+(await weekCell(page,'10 Nov','Fml')), '—/90');
  t('and the note says which is which',
     /<b>EBM<\/b> is her milk, <b>Fml<\/b> formula/
       .test(await page.evaluate(()=>document.getElementById('sum-weeknote').innerHTML)), true);
  t('and that the night is split across the two days',
     /counts the night across midnight/.test(await page.textContent('#sum-weeknote')), true);
  await page.context().close();

  console.log('--- a retired Bottle row is named, never folded into either ---');
  page = await open_(b, [
    ['2026-11-11T07:00:00+08:00','feed','expressed',80,'ml',''],
    ['2026-11-11T10:00:00+08:00','feed','bottle',50,'ml','']
  ]);
  const cb = await cards(page);
  t('it gets a card saying what is not known',
     cb['Bottle, kind not recorded'][0], '50');
  t('her milk is not quietly inflated by it', cb['EBM'][0], '80');
  t('nor is formula', cb['Formula'][0], '0');
  t('the table marks the day rather than hiding it',
     /\?/.test(await weekCell(page,'11 Nov','Fml')), true);
  t('and the note explains the mark',
     /retired Bottle button/.test(await page.textContent('#sum-weeknote')), true);
  await page.context().close();

  console.log('--- nappies, asked by how much came out ---');
  page = await open_(b, [
    ['2026-11-11T07:00:00+08:00','nappy','none'],
    ['2026-11-11T09:00:00+08:00','nappy','small'],
    ['2026-11-11T12:00:00+08:00','nappy','small'],
    ['2026-11-11T15:00:00+08:00','nappy','big'],
    // one from before the buttons changed: a poop whose size nobody recorded
    ['2026-11-11T17:00:00+08:00','nappy','dirty'],
    ['2026-11-10T09:00:00+08:00','nappy','none'],
    ['2026-11-10T11:00:00+08:00','nappy','big']
  ]);
  const cn = await cards(page);
  console.log('   cards:', JSON.stringify(cn));
  t('every change is counted', cn['Nappies'][0], '5');
  t('poops among them, under either naming', cn['Poops'][0], '4');
  t('and the sizes are named, with the unsized one said to be unsized',
     cn['Poops'][1], '2 small · 1 big · 1 not sized');
  t('no Wet card survives the change', cn['Wet'][0], '(no such card)');
  t('nor a Dirty one', cn['Dirty'][0], '(no such card)');
  t('no two cards share a name', await page.evaluate(()=>{
     const n=[...document.querySelectorAll('#sum-today .lcard')].map(c=>c.querySelector('dt').textContent);
     return n.length - new Set(n).size;}), 0);

  t('the table counts the changes', await weekCell(page,'11 Nov','Nappy'), '5');
  t('and reads small over big, marked where a size is missing',
     await weekCell(page,'11 Nov','Poo'), '2/1?');
  t('a fully sized day carries no mark', await weekCell(page,'10 Nov','Poo'), '0/1');
  t('and the note says what the column is',
     /<b>Poo<\/b> is small\/big/
       .test(await page.evaluate(()=>document.getElementById('sum-weeknote').innerHTML)), true);

  console.log('--- a day of poops nobody sized reads as a count, not as 0/0 ---');
  await page.context().close();
  page = await open_(b, [
    ['2026-11-11T09:00:00+08:00','nappy','dirty'],
    ['2026-11-11T14:00:00+08:00','nappy','both'],
    ['2026-11-11T18:00:00+08:00','nappy','wet']
  ]);
  const co = await cards(page);
  t('the retired rows still count as changes', co['Nappies'][0], '3');
  t('and as poops', co['Poops'][0], '2');
  t('without being given a size', co['Poops'][1], '2 not sized');
  t('the table says the count and marks it', await weekCell(page,'11 Nov','Poo'), '2?');

  console.log('--- the buttons the page offers ---');
  await page.click('#tab-log'); await page.waitForTimeout(300);
  await page.click('[data-go="nappy"]'); await page.waitForTimeout(400);
  const napBtns = await page.evaluate(()=>
    [...document.querySelectorAll('#cat-body [data-ev]')].map(e=>e.dataset.ev+'='+e.textContent.trim()));
  console.log('   buttons:', JSON.stringify(napBtns));
  t('three, by how much came out',
     napBtns.join(' | '), 'nappy:none=No poop | nappy:small=Small poop | nappy:big=Big poop');
  await page.click('[data-ev="nappy:big"]'); await page.waitForTimeout(600);
  t('tapping one logs it under its own subtype', await page.evaluate(()=>
     entries.filter(r=>r.type==='nappy'&&r.subtype==='big').length), 1);
  t('and the toast names it', /Big poop/.test(await page.textContent('#toast-txt')||''), true);
  await page.context().close();

  console.log('--- an undone feed takes its dose with it ---');
  page = await open_(b, [
    ['2026-11-11T07:00:00+08:00','feed','formula',90,'ml','simeticone'],
    ['2026-11-11T10:00:00+08:00','feed','formula',90,'ml','simeticone']
  ]);
  t('two to begin with', (await cards(page))['Simeticone'][0], '2');
  await page.evaluate(()=>{
    const r = entries.filter(x=>x.added==='simeticone')[0];
    undo(r.msg_id); renderSummary();});
  await page.waitForTimeout(300);
  t('one once a feed is struck out', (await cards(page))['Simeticone'][0], '1');

  console.log('--- the page that offers them says what it offers ---');
  // Found by looking at the screen, not by a test: the Feed page still read "Simeticone
  // and BioGaia" for a while after BioGaia moved off the picker. Prose goes stale quietly,
  // so this checks the hint against the list the chips are actually drawn from.
  await page.click('#tab-log'); await page.waitForTimeout(300);
  await page.click('[data-go="feed"]'); await page.waitForTimeout(400);
  const hint = (await page.textContent('#cat-body .info')||'').replace(/\s+/g,' ');
  console.log('   hint:', hint);
  const offered = await page.evaluate(()=>ADDS.map(a=>a[1]));
  t('the hint names every addition the pickers offer',
     offered.filter(l=>!new RegExp(l,'i').test(hint)).join(',')
       .replace(/^$/,'none missing'), 'none missing');
  t('and names nothing it does not offer', /BioGaia/.test(hint), false);

  console.log('--- BioGaia is gone from the app, and a bath is just a bath ---');
  await page.click('#tab-log'); await page.waitForTimeout(300);
  await page.click('[data-go="more"]'); await page.waitForTimeout(400);
  t('no button for it under More',
     await page.isVisible('[data-ev="med:biogaia"]'), false);
  await page.evaluate(()=>{const b=[...document.querySelectorAll('#cat-body [data-ev]')]
    .find(e=>e.dataset.ev==='hygiene:bath'); b.click();});
  await page.waitForTimeout(500);
  const tx = (await page.textContent('#toast-txt')||'').replace(/\s+/g,' ');
  t('logging a bath no longer asks for it', /BioGaia/.test(tx), false);
  t('it just says the bath was logged', /Bath at \d\d:\d\d/.test(tx), true);
  // The toast's third shape went with the reminder. Undo is the only button it has again,
  // and that is the one that must not have broken on the way out.
  t('and the button is Undo again', (await page.textContent('#toast-act')).trim(), 'Undo');
  await page.click('#toast-act'); await page.waitForTimeout(500);
  t('which still undoes the entry', await page.evaluate(()=>
     JSON.parse(localStorage.getItem('babylog.entries.v2'))
       .filter(r=>r.type==='deleted').length), 2);
  t('and nothing logged a dose of it', await page.evaluate(()=>
     JSON.parse(localStorage.getItem('babylog.entries.v2'))
       .some(r=>r.subtype==='biogaia'||/biogaia/.test(r.added||''))), false);

  await page.click('#tab-sum'); await page.waitForTimeout(500);
  const c3 = await cards(page);
  t('and no card asking for it', c3['BioGaia'][0], '(no such card)');
  t('and the word is nowhere on the Summary',
     /biogaia/i.test(await page.textContent('#pane-sum')||''), false);

  console.log('--- the home screen: last change and last poop are different questions ---');
  // Last bath is gone and so is the old Last wet. `Last nappy` is not that card back:
  // since nappies are logged by how much came out, `Last poop` moves only when there was
  // poop, so without this one nothing said when he was last changed at all - and the HA
  // widget, which counts any nappy, disagreed with the app, which counted only poops.
  await page.evaluate(()=>{
    const mk=(ts,type,subtype)=>({ms:Date.parse(ts),ts,sender:'Des',type,subtype,value:null,
      unit:'',note:'',raw:type,msg_id:'b-'+ts,dur_min:null,ml_l:null,ml_r:null,pump_dev:'',
      added:'',own:true,device:'des'});
    entries.push(mk('2026-11-11T06:00:00+08:00','hygiene','bath'));
    entries.push(mk('2026-11-11T08:30:00+08:00','bath',''));      // the retired bot's shape
    entries.push(mk('2026-11-11T07:15:00+08:00','nappy','wet'));
    // A big poop, then a later change with nothing in it. The two cards must now show
    // different times - that divergence is the entire reason the second card exists.
    entries.push(mk('2026-11-11T09:00:00+08:00','nappy','big'));
    entries.push(mk('2026-11-11T11:40:00+08:00','nappy','none'));
    entries.sort((a,b)=>a.ms-b.ms); saveEntries(); render();});
  await page.click('#tab-log'); await page.waitForTimeout(500);
  const home = await page.evaluate(()=>
    [...document.querySelectorAll('#lastgrid .lcard')].map(c=>c.querySelector('dt').textContent));
  console.log('   home cards:', JSON.stringify(home));
  t('no Last wet card', home.includes('Last wet'), false);
  t('no Last bath card', home.includes('Last bath'), false);
  t('the four readouts, in reading order',
     home.join(','), 'Last feed,Last nappy,Last poop');
  const hcard=async lbl=>page.evaluate(l=>{
    for(const c of document.querySelectorAll('#lastgrid .lcard'))
      if(c.querySelector('dt').textContent===l){
        const dd=c.querySelector('dd'), sm=c.querySelector('small');
        return [dd.textContent.replace(sm.textContent,'').trim(), sm.textContent.trim(),
                c.classList.contains('stale')];
      }
    return ['(no such card)','(no such card)',false];}, lbl);
  const cNap = await hcard('Last nappy'), cPoo = await hcard('Last poop');
  console.log('   Last nappy:', JSON.stringify(cNap), ' Last poop:', JSON.stringify(cPoo));
  t('Last nappy takes the newest change, whatever was in it', cNap[1], 'No poop · 11:40');
  t('Last poop stays on the last one that had poop in it', cPoo[1], 'big · 09:00');
  t('so the two cards genuinely differ', cNap[1] === cPoo[1], false);
  t('and each says what it was, so the gap explains itself',
     /No poop/.test(cNap[1]) && /big/.test(cPoo[1]), true);

  // A poop logged under the retired buttons carries no size. The card must say so rather
  // than defaulting to one - the same rule the Summary and the week table follow.
  await page.evaluate(()=>{
    const ts='2026-11-11T13:00:00+08:00';
    entries.push({ms:Date.parse(ts),ts,sender:'Des',type:'nappy',subtype:'dirty',value:null,
      unit:'',note:'',raw:'dirty',msg_id:'old-poo',dur_min:null,ml_l:null,ml_r:null,
      pump_dev:'',added:'',own:true,device:'des'});
    entries.sort((a,b)=>a.ms-b.ms); saveEntries(); render();});
  await page.waitForTimeout(300);
  const cPoo2 = await hcard('Last poop');
  t('a retired poop is named unsized, never guessed at', cPoo2[1], 'size not recorded · 13:00');
  t('and it still counts as the last change too', (await hcard('Last nappy'))[1],
     'Dirty nappy · 13:00');

  t('and the wet nappy is still logged', await page.evaluate(()=>
     entries.filter(r=>r.type==='nappy'&&r.subtype==='wet').length), 1);
  // `wet` is a retired button. The row is still a nappy change and still counted as one,
  // alongside the big and the no-poop seeded above it: three changes on the day.
  t('and still counted on the Summary', await page.evaluate(()=>{
     render();
     for(const c of document.querySelectorAll('#sum-today .lcard'))
       if(c.querySelector('dt').textContent==='Nappies') return c.querySelector('dd').textContent;
     return 'no card';}).then(s=>s.replace('changed','')), '3');

  console.log('--- the whole story counts them over the record ---');
  await page.click('#tab-sum'); await page.waitForTimeout(400);   // #go-stats lives here
  // A row from the days BioGaia was still being given, seeded directly because nothing in
  // the app can write one now. The archive holds none, so nothing counts them any more -
  // but one must not break the screen or be quietly folded into another total either.
  // Pushed onto the live array rather than written to storage and reloaded: the seed runs
  // again on every navigation, so a reload would put the page back to its opening rows and
  // quietly undo the strike-out this file just proved.
  await page.evaluate(()=>{
    const ts='2026-11-02T19:30:00+08:00';
    entries.push({ms:Date.parse(ts),ts,sender:'Des',type:'med',subtype:'biogaia',value:null,
      unit:'',note:'',raw:'biogaia',msg_id:'old-biogaia',dur_min:null,ml_l:null,ml_r:null,
      pump_dev:'',added:'',own:true,device:'des'});
    entries.sort((a,b)=>a.ms-b.ms); saveEntries(); render();});
  await page.waitForTimeout(400);
  await page.click('#go-stats'); await page.waitForTimeout(1200);
  const odd = (await page.textContent('#stats-odd')).replace(/\s+/g,' ');
  console.log('   fact:', (odd.match(/[^.]*Simeticone[^.]*\./)||[''])[0].trim());
  t('a lifetime dose count is there', /1 dose of Simeticone in a feed/.test(odd), true);
  t('and the whole story says nothing about BioGaia', /biogaia/i.test(odd), false);
  t('nor does the rest of that screen',
     /biogaia/i.test(await page.textContent('#pane-stats')||''), false);
  // The seeded row is still in the record and still readable - it is just not totalled.
  t('the row itself is still there and still named', await page.evaluate(()=>{
     const r = entries.find(x=>x.msg_id==='old-biogaia');
     return r ? label(r) : 'row gone';}), 'BioGaia');

  await b.close(); srv.close();
  console.log(fail?'\n======== '+fail+' FAILURES ========':'\n======== ALL PASS ========');
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
