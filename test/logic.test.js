require('./harness.js');
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) { console.error('No <script> block found in index.html'); process.exit(1); }
const src = m[1];
// expose internals for testing
eval(src + '\n;global.__api = {parseMessage, add, undo, entries:()=>entries, setEntries:v=>{entries=v}, dirty:()=>dirty, jsonlFor, mergeForeign, sleepIntervals, daySG, isoSG, hhmm, dur, describe, label, stamp, cfg, setAbs:v=>{absTime=v}, setOff:v=>{offsetMin=v}, CATS, SHEETS, CAT_OF, LABELS, numOrNull, pumpOf, pumpStats, parsePumpNotes, splitTop_, readSession_, dayFromDM_, statsOf, addsJoin, addsSplit, addsWords, takesAdds, ADDS, ADD_DAILY, ADD_SHORT, ADD_WORD, ADD_LABEL, dosesIn, isBath, lastOf, sleepOnDay, milkOf, sgMidnight, isPoo, pooSize, nappiesOf, pooWords, pooCell, unitFor, QUICK, quickLog, SG_BOYS_WEIGHT, SG_BOYS_HEIGHT, linesAt, bandOf, birthDay, growthPoints, ageWords, MILES, CHECKS, milesNow, tickMilestone, ageDays, ageWeeks, ageMonths, addMonths, MS_UNSURE};');
const A = global.__api;
let fail = 0;
const t = (n, got, want) => { const ok = String(got) === String(want); if (!ok) fail++;
  console.log((ok ? 'ok   ' : 'FAIL ') + n + ' -> ' + got + (ok ? '' : '   expected: ' + want)); };

console.log('--- parser: the original 21 cases, against the copy inside index.html ---');
const now = new Date(2026, 9, 15, 3, 0, 0).getTime();
const cases = [
  ['down','sleep/start'],['asleep','sleep/start'],['up','sleep/end'],['woke','sleep/end'],
  ['30ml','feed/bottle 30 ml'],['60 ml formula','feed/formula 60 ml'],['bf 20','feed/breast 20 min'],
  ['latched 15 mins','feed/breast 15 min'],['poo','nappy/dirty'],['pee','nappy/wet'],['both','nappy/both'],
  ['pee + poo','nappy/wet | nappy/dirty'],['3.4kg','measure/weight 3.4 kg'],['head 35cm','measure/head 35 cm'],
  ['50cm','measure/length 50 cm'],['temp 37.8','measure/temp 37.8 C'],
  ['30ml then down','feed/bottle 30 ml | sleep/start'],['no','undo'],['rash on cheek','UNMATCHED']
];
for (const [inp, want] of cases) {
  const r = A.parseMessage(inp, now);
  const got = r.matched ? r.events.map(e => e.type + (e.subtype ? '/' + e.subtype : '') +
    (e.value !== '' ? ' ' + e.value : '') + (e.unit ? ' ' + e.unit : '')).join(' | ') : 'UNMATCHED';
  t(JSON.stringify(inp), got, want);
}
t('"down -20" is 20 min back', Math.round((now - A.parseMessage('down -20', now).events[0].ts)/60000), 20);
t('"up @0214" is 02:14', new Date(A.parseMessage('up @0214', now).events[0].ts).getHours(), 2);

console.log('\n--- the consuming-keyword trap ---');
const nt = A.parseMessage('note why is he not pooping', now);
t('stays one note', nt.events.length, 1);
t('type is note', nt.events[0].type, 'note');
t('no nappy logged', nt.events.map(e=>e.type).includes('nappy'), false);
t('words kept intact', nt.events[0].note, 'why is he not pooping');

console.log('\n--- every catalogue button maps to a known label ---');
let unlabelled = [];
for (const [k, c] of Object.entries(A.CATS))
  for (const g of c.groups) for (const it of g.items) {
    if (it.t !== undefined) { const key = it.t + '/' + it.s;
      if (!A.LABELS[key]) unlabelled.push(key);
      if (!A.CAT_OF[it.t]) unlabelled.push('CAT_OF:' + it.t); }
    if (it.sheet) { const sc = A.SHEETS[it.sheet];
      if (!sc) unlabelled.push('SHEET:' + it.sheet);
      else if (!A.LABELS[sc.t + '/' + sc.s]) unlabelled.push(sc.t + '/' + sc.s); }
  }
t('unlabelled buttons', unlabelled.join(',') || 'none', 'none');

console.log('\n--- tummy time is no longer offered, and its rows still read ---');
t('no category for it', !!A.CATS.tummy, false);
t('no picker either', Object.keys(A.SHEETS).some(k => A.SHEETS[k].t === 'tummy'), false);
t('and nothing on any page logs one', JSON.stringify(A.CATS).indexOf('tummy'), -1);
t('old rows are filed under More', A.CAT_OF.tummy, 'more');
t('an untimed entry describes without minutes',
  A.describe({type:'tummy',subtype:'',value:null,unit:'',note:''}), 'Tummy time');
t('a timed one keeps them',
  A.describe({type:'tummy',subtype:'',value:10,unit:'min',note:''}), 'Tummy time 10 min');
t('and one logged without its minutes can still be given them',
  A.unitFor({type:'tummy',subtype:'',unit:''}), 'min');

console.log('\n--- timed milestones ---');
const mg = A.CATS.more.groups.find(g => g.head === 'Milestones');
t('the checklist, head up, sitting, and anything else in words',
  mg.items.map(i => i.miles ? 'checklist' : i.sheet || i.prefill.trim()).join(','), 'checklist,headup,sit,milestone');
t('held head up reads back with its seconds',
  A.describe({type:'milestone',subtype:'headup',value:30,unit:'sec',note:''}), 'Held head up 30 sec');
t('so does sitting',
  A.describe({type:'milestone',subtype:'sit',value:10,unit:'sec',note:''}), 'Sat up 10 sec');
t('a milestone in words is unchanged',
  A.describe({type:'milestone',subtype:'',value:null,unit:'',note:'first smile'}), 'Milestone');

console.log('\n--- the milestone checklist ---');
const M = A.MILES, mKeys = M.map(m => m[0]);
t('every key once, and none taken by a timed kind', new Set(mKeys.concat(['headup', 'sit', ''])).size, M.length + 3);
t('in age order', M.every((m, i) => !i || m[1] >= M[i - 1][1]), true);
t('every one reads back by name', M.every(m => A.describe({type:'milestone',subtype:m[0],value:null,unit:'',note:''}) === m[2]), true);
// Counted off the booklet's pages, each skill once: how many reach their 9-in-10 age in each span.
const upTo = (a, b) => M.filter(m => m[1] > a && m[1] <= b).length;
t('as many as the booklet has', [upTo(0,3), upTo(3,6), upTo(6,12), upTo(12,24), upTo(24,48)].join(), '9,11,15,16,18');
t('ages as printed', ['smile','head45','rolls','sits','pincer','walks','combine','trike']
  .map(k => M.find(m => m[0] === k)[1]).join(), '1,3,5,7.5,13.5,16,27,41.5');
t('weeks and days', [A.ageWeeks(4), A.ageWeeks(77), A.ageWeeks(81)].join('|'), '0 wk 4 d|11 wk|11 wk 4 d');
t('days across a leap February', A.ageDays('2028-02-28', '2028-03-01'), 2);
t('a month turns on the birthday', [A.ageMonths('2026-01-10','2026-02-09'), A.ageMonths('2026-01-10','2026-02-10'),
  A.ageMonths('2026-11-10','2027-02-10')].join(), '0,1,3');
t('months added', [A.addMonths('2026-11-10', 3), A.addMonths('2026-08-31', 6)].join(), '2027-02-10,2027-02-28');

A.setEntries([]);
const back = n => A.daySG(Date.now() - n * 86400000);
A.cfg.dob = back(80);                                   // 2.6 months
let ms = A.milesNow();
t('nothing ticked: the past ones are asked about', ms.past.map(m => m[1]).every(a => a < 2.7) && ms.past.length, 8);
t('coming up is the next three months', ms.next.every(m => m[1] >= 2.6 && m[1] <= 5.7) && ms.next[0][0], 'head45');
t('and nothing is lost between the lists', ms.past.length + ms.next.length + ms.later.length, M.length);
A.tickMilestone('smile', 'date', back(40));
A.tickMilestone('face', 'unsure');
A.tickMilestone('vocal', 'today');
const by = k => A.entries().find(r => r.subtype === k);
t('a past day is filed on that day, at noon, and says no time was known',
  A.daySG(by('smile').ms) === back(40) && A.hhmm(by('smile').ms) + ' ' + by('smile').note, '12:00 time not recorded');
t('an unknown day says so', by('face').note, A.MS_UNSURE);
t('today needs no note', by('vocal').note, '');
t('a tick carries no number', by('vocal').value, 'null');
ms = A.milesNow();
t('ticked ones leave the list and are on record', ms.past.length + ' ' + ms.seen.length, '5 3');
const n0 = A.entries().length;
A.tickMilestone('rolls', 'date', back(-2)); A.tickMilestone('rolls', 'date', back(81)); A.tickMilestone('rolls', 'date', '');
t('not the future, not before birth, not no date', A.entries().length, n0);
A.add('milestone', 'smile', '', '', '', 'x', Date.now() - 50 * 86400000);
t('both phones ticking one: once, at the earlier date', A.milesNow().seen.filter(r => r.subtype === 'smile').map(r => A.daySG(r.ms)).join(), back(50));
A.undo(by('vocal').msg_id);
t('undone, it is asked about again', A.milesNow().past.some(m => m[0] === 'vocal'), true);
A.add('milestone', 'sit', 20, 'sec', '', 'x'); A.add('milestone', 'sit', 8, 'sec', '', 'x');
ms = A.milesNow();
t('timing him ticks nothing, and the longest is kept', ms.best.sit.value + ' ' + ms.seen.some(r => r.subtype === 'sit'), '20 false');
A.cfg.dob = '';
ms = A.milesNow();
t('no date of birth: nothing is called late', ms.age + ' ' + ms.past.length + ' ' + ms.next.length, 'null 0 0');
A.setEntries([]);

console.log('\n--- the one-tap shortcuts ---');
t('four of them, in the order asked for',
  A.QUICK.map(q => q.t + '/' + q.s).join(','), 'feed/expressed,nappy/none,sleep/end,sleep/start');
t('every one is a kind the app can label and file',
  A.QUICK.every(q => !!A.LABELS[q.t + '/' + q.s] && !!A.CAT_OF[q.t]), true);
A.setEntries([]);
A.setOff(30);                         // armed on a category page, then abandoned
const qNow = Date.now();
A.quickLog(0);
t('one tap, one row', A.entries().length, 1);
t('120 ml of EBM', A.describe(A.entries()[0]), 'Expressed milk 120 ml');
t('the same words the picker would have written', A.entries()[0].raw, 'ebm 120 ml');
t('logged as now, whatever time was armed elsewhere',
  Math.abs(A.entries()[0].ms - qNow) < 5000, true);
A.quickLog(0);
t('a bounced thumb does not make a second bottle', A.entries().length, 1);
A.quickLog(1);
t('but a different button straight after does log', A.entries().length, 2);
t('with no value where there is none', A.entries().find(r => r.type === 'nappy').value, null);
A.setOff(0);
A.setEntries([]);

console.log('\n--- weight for age ---');
const G = A.SG_BOYS_WEIGHT;
for (const [n, g] of [['weight', G], ['height', A.SG_BOYS_HEIGHT]]) {
  t(n + ': seven lines, birth to 24 months, a row a month',
    g.rows.length + ':' + g.rows.every((r, i) => r[0] === i && r.length === g.p.length + 1), '25:true');
  t(n + ': every line rises with age and none cross', g.rows.every((r, i) =>
    r.slice(2).every((v, k) => v > r[k + 1]) &&
    (!i || r.slice(1).every((v, k) => v > g.rows[i - 1][k + 1]))), true);
}
t('height on the 50th at birth, 6, 12 and 24 months, as printed',
  [0, 6, 12, 24].map(m => A.SG_BOYS_HEIGHT.rows[m][4].toFixed(1)).join(), '49.3,67.4,75.1,86.5');
t('the 50th at birth, 6, 12 and 24 months, as printed',
  [0, 6, 12, 24].map(m => G.rows[m][4]).join(), '3.02,7.76,9.32,11.65');
t('halfway between two months is halfway between their figures',
  A.linesAt(G, 6.5)[3].toFixed(3), ((G.rows[6][4] + G.rows[7][4]) / 2).toFixed(3));
t('past the last month there are no lines, not a guess', A.linesAt(G, 24.1), null);
t('and so no percentile', A.bandOf(G, 25, 12), '');
t('a weight on a line belongs to the band above it', A.bandOf(G, 6, 7.76), '50th–75th');
t('below the lowest line', A.bandOf(G, 6, 6.0), 'below 3rd');
t('above the highest', A.bandOf(G, 6, 10), 'above 97th');
A.setEntries([]);
A.add('measure', 'weight', 3, 'kg', 'At birth.', 'w', Date.parse('2026-01-10T23:50:00+08:00'));
A.add('measure', 'weight', 4, 'kg', '', 'w', Date.parse('2026-01-24T00:10:00+08:00'));
t('born on the Singapore day of the weight noted at birth', A.birthDay().day, '2026-01-10');
t('age counted in whole days, not hours', A.growthPoints('2026-01-10', 'weight').map(p => p.days).join(), '0,14');
t('an age reads in weeks at this size', A.ageWords(72), '10 wk 2 d');
A.setEntries([]);

console.log('\n--- the vomit button sits where you look for it ---');
(function () {
  var g = A.CATS.feed.groups;
  var vomitAt = g.findIndex(x => x.items.some(i => i.t === 'vomit'));
  var pumpAt  = g.findIndex(x => x.items.some(i => i.sheet === 'pump'));
  t('it is on the Feed screen', vomitAt > -1, true);
  t('directly after the feed buttons, not below Mum', vomitAt < pumpAt, true);
  t('and full width', g[vomitAt].cols, 1);
  t('it logs its own type, never a feed',
    A.describe({type:'vomit',subtype:'',value:null,unit:'',note:''}), 'Vomit');
  t('which is filed under Feed for reading back', A.CAT_OF.vomit, 'feed');
})();

console.log('\n--- hygiene lives inside More ---');
t('it is no longer a category of its own', !!A.CATS.hygiene, false);
t('its entries route to More', A.CAT_OF.hygiene, 'more');
t("the bot's old bath type goes there too", A.CAT_OF.bath, 'more');
t('and its buttons are offered inside More',
  JSON.stringify(A.CATS.more.groups).indexOf('hygiene') > -1, true);
t('all six survived the move',
  JSON.stringify(A.CATS.more.groups).match(/"t":"hygiene"/g).length, 6);

console.log('\n--- the four tiles on the home screen ---');
t('three categories plus More', Object.keys(A.CATS).join(','), 'sleep,feed,nappy,more');

console.log('\n--- writing, undo, and the export schema ---');
A.cfg.who = 'Simon'; A.cfg.device = 'simon-phone';
A.setEntries([]);
const base = Date.UTC(2026, 9, 1, 11, 30);           // 19:30 SG
A.add('feed', 'bottle', 60, 'ml', '', 'bottle 60 ml', base);
A.add('sleep', 'start', '', '', '', 'asleep now', base + 3600000);
const e3 = A.add('nappy', 'dirty', '', '', '', 'dirty', base + 7200000);
t('three entries', A.entries().length, 3);
t('day marked dirty', !!A.dirty()['2026-10-01'], true);
A.undo(e3.msg_id);
t('undo keeps the row', A.entries().length, 3);
t('undo marks it deleted', A.entries().find(r=>r.msg_id===e3.msg_id).type, 'deleted');

// The archive format's field names and order, as a synthetic row held inline. Deliberately
// not a read of the real archive: that made the suite unrunnable anywhere but one laptop,
// and real entries must never reach this repo. Inline rather than a fixture file because
// .gitignore excludes *.jsonl here on purpose, and that guard should stay absolute.
// Keep in step with docs/background.md §6.
const real = JSON.parse('{"ts":"2026-01-02T03:14:00+08:00","sender":"EXAMPLE","type":"sleep",' +
  '"subtype":"start","value":null,"unit":"","note":"","raw":"asleep now","msg_id":"web-example-0001"}');
// The three fields the pump tab added, appended after msg_id and written onto every row.
const ADDED = ['dur_min','ml_l','ml_r','pump_dev','added'];
const out = A.jsonlFor('2026-10-01').trim().split('\n').map(JSON.parse);
t('export has all three incl deleted', out.length, 3);
t('the original nine come first, in the original order',
  JSON.stringify(Object.keys(out[0]).slice(0, 9)), JSON.stringify(Object.keys(real)));
t('and the added ones come after, in order',
  JSON.stringify(Object.keys(out[0]).slice(9)), JSON.stringify(ADDED));
t('nothing else crept in', Object.keys(out[0]).length, 14);
t('the number ones are null on a row that has no use for them',
  ['dur_min','ml_l','ml_r'].every(k => out[0][k] === null), true);
t('and the text ones are empty strings, not null',
  [out[0].pump_dev, out[0].added].join('|'), '|');
t('ts carries +08:00', /\+08:00$/.test(out[0].ts), true);
t('ts is SG wall clock', out[0].ts, '2026-10-01T19:30:00+08:00');
t('absent value is null', out[1].value, null);
t('no internal fields leak', ['own','ms','device'].some(k => k in out[0]), false);

console.log('\n--- backdating ---');
A.setOff(45); A.setAbs('');
const bd = A.stamp();
t('offset backdates 45 min', Math.round((Date.now() - bd)/60000), 45);
A.setOff(0); A.setAbs('02:14');
t('explicit time gives 02:14 SG', A.hhmm(A.stamp()), '02:14');
t('explicit time is in the past', A.stamp() <= Date.now() + 60000, true);
A.setAbs('');

console.log('\n--- a pull from the other phone replaces only that phone/day ---');
A.setEntries([]);
A.cfg.device = 'simon-phone';
A.add('feed','bottle',60,'ml','','x', Date.UTC(2026,9,1,4,0));
A.mergeForeign('{"ts":"2026-09-30T08:00:00+08:00","sender":"W","type":"nappy","subtype":"wet","value":null,"unit":"","note":"","raw":"pee","msg_id":"w-old"}\n','wife-phone','2026-09-30');
A.mergeForeign('{"ts":"2026-10-01T09:00:00+08:00","sender":"W","type":"feed","subtype":"breast","value":20,"unit":"min","note":"","raw":"bf 20","msg_id":"w-1"}\n','wife-phone','2026-10-01');
t('own + both foreign days kept', A.entries().length, 3);
// re-pull today only: must replace today's wife rows, keep her 30 Sep row
A.mergeForeign('{"ts":"2026-10-01T09:00:00+08:00","sender":"W","type":"feed","subtype":"breast","value":25,"unit":"min","note":"","raw":"bf 25","msg_id":"w-1"}\n{"ts":"2026-10-01T12:00:00+08:00","sender":"W","type":"nappy","subtype":"both","value":null,"unit":"","note":"","raw":"both","msg_id":"w-2"}\n','wife-phone','2026-10-01');
t('re-pull does not duplicate', A.entries().filter(r=>r.msg_id==='w-1').length, 1);
t('re-pull updates the value', A.entries().find(r=>r.msg_id==='w-1').value, 25);
t('her earlier day survives', A.entries().filter(r=>r.msg_id==='w-old').length, 1);
t('our own entry survives', A.entries().filter(r=>r.own).length, 1);
t('export excludes her rows', A.jsonlFor('2026-10-01').trim().split('\n').length, 1);

console.log('\n--- sleep pairing leaves gaps visible ---');
const si = A.sleepIntervals([
  {type:'sleep',subtype:'start',ms:0},{type:'sleep',subtype:'end',ms:90*60000},
  {type:'sleep',subtype:'start',ms:200*60000},
  {type:'sleep',subtype:'start',ms:300*60000},{type:'sleep',subtype:'end',ms:330*60000}
]);
t('pairs', si.pairs.length, 2);
t('unpaired reported', si.unpaired.length, 1);
t('total slept', A.dur(si.pairs.reduce((a,p)=>a+p.ms,0)), '2h 0m');

console.log('\n--- labels for the new hygiene subtypes ---');
for (const s of ['bath','wipe','nails','hair','cord','cream'])
  t('hygiene/'+s, A.label({type:'hygiene',subtype:s}) !== 'hygiene', true);
t('describe adds units', A.describe({type:'feed',subtype:'bottle',value:60,unit:'ml',note:''}), 'Bottle 60 ml');
t('describe adds side', A.describe({type:'feed',subtype:'breast',value:20,unit:'min',note:'left'}), 'Breastfeed 20 min, left');
t('describe temp degree', A.describe({type:'measure',subtype:'temp',value:37.8,unit:'C',note:''}), 'Temperature 37.8°C');

console.log('\n--- the pump tab: a session carries two numbers, not one ---');
A.setEntries([]);
const pbase = Date.UTC(2026, 9, 31, 1, 0);          // 09:00 SG, 31 Oct
const ps = A.add('pump', '', 65, 'ml', '', 'pump 65 ml', pbase, {ml_l: 30, ml_r: 35});
t('the volume is the value', ps.value, 65);
t('each side is its own field', ps.ml_l + '/' + ps.ml_r, '30/35');
t('an empty box is null, not zero', A.add('pump','',40,'ml','','pump 40',pbase+60000,{}).ml_l, null);
t('they survive the export',
  JSON.parse(A.jsonlFor('2026-10-31').trim().split('\n')[0]).ml_l, 30);
// dur_min is no longer collected - the minutes that matter are his at the breast - but it
// stays in the contract so the archive keeps one shape and the rows that have it keep it.
t('pump duration is no longer written', ps.dur_min, null);
t('which machine is its own field, not a subtype',
  A.add('pump','',50,'ml','','p',pbase+120000,{pump_dev:'imani'}).pump_dev, 'imani');
t('so a power pump on the Imani can say both',
  A.describe({type:'pump',subtype:'power',value:50,unit:'ml',note:'',pump_dev:'imani'}),
  'Power pumped 50 ml · Imani');
t('and a hand expression names no machine',
  A.describe({type:'pump',subtype:'hand',value:8,unit:'ml',note:'',pump_dev:''}),
  'Hand expressed 8 ml');
t('but the field is still exported',
  'dur_min' in JSON.parse(A.jsonlFor('2026-10-31').trim().split('\n')[0]), true);
t('and a row that already carries one still reads back',
  A.describe({type:'pump',subtype:'',value:65,unit:'ml',note:'',dur_min:20}),
  'Mum expressed 65 ml in 20 min');
t('describe names the split',
  A.describe({type:'pump',subtype:'',value:65,unit:'ml',note:'',ml_l:30,ml_r:35}),
  'Mum expressed 65 ml (L 30 / R 35)');
t('and leaves out what was not recorded',
  A.describe({type:'pump',subtype:'',value:65,unit:'ml',note:''}), 'Mum expressed 65 ml');
t('hand expression has its own label', A.label({type:'pump',subtype:'hand'}), 'Hand expressed');
t('so does a power pump', A.label({type:'pump',subtype:'power'}), 'Power pumped');
t('an old row with no subtype still reads', A.label({type:'pump',subtype:''}), 'Mum expressed');

console.log('\n--- a day\u2019s pump figures ---');
A.setEntries([]);
A.add('pump', '',      60, 'ml', '', 'p', pbase);
A.add('pump', 'power', 30, 'ml', '', 'p', pbase + 3600000);
A.add('pump', 'hand',  10, 'ml', '', 'p', pbase + 7200000);
A.add('feed', 'breast', 25, 'min', 'left', 'bf', pbase + 1800000);
A.add('feed', 'breast', 15, 'min', 'right', 'bf', pbase + 9000000);
A.add('feed', 'breast', null, '', '', 'bf', pbase + 10800000);   // logged without minutes
A.add('feed', 'expressed', 80, 'ml', '', 'ebm 80', pbase + 5400000);
const st = A.pumpStats('2026-10-31');
t('three sessions', st.n, 3);
t('volumes summed', st.ml, 100);
t('expressed milk he drank is not counted as production', st.ml === 100, true);
t('time at the breast comes from the breastfeeds', st.latchMin, 40);
t('every breastfeed is counted, timed or not', st.latches, 3);
t('and the untimed one is flagged rather than treated as zero', st.untimedLatch, 1);
t('how long she spent at the pump is not among the figures', 'mins' in st, false);
t('a day with nothing is empty, not an error', A.pumpStats('2026-10-30').n, 0);

console.log('\n--- reading up a page of notes ---');
// Synthetic lines in the shape the notebook is written in. Not real records.
const NOW = Date.parse('2026-10-31T18:00:00+08:00');
A.setEntries([]);
const r1 = A.parsePumpNotes('3 Oct: 12mL hand expression', NOW);
t('one day read', r1.days.length, 1);
t('the year is this one', r1.days[0].day, '2026-10-03');
t('hand expression is read as such', r1.days[0].sessions[0].how, 'hand');
t('and its volume', r1.days[0].sessions[0].ml, 12);

const r2 = A.parsePumpNotes('4 Oct: 11mL x2 pump', NOW);
t('"x2" is two pumps in the sitting', r2.days[0].sessions[0].pumps, 2);
t('and twice the volume', r2.days[0].sessions[0].ml, 22);

const r3 = A.parsePumpNotes('5 Oct: 22mL pump (no overnight latch), 33mL (power pump after latching)', NOW);
t('a comma outside brackets splits sessions', r3.days[0].sessions.length, 2);
t('the day total adds up', r3.days[0].ml, 55);
t('power pump is read from inside the bracket', r3.days[0].sessions[1].how, 'power');

const r4 = A.parsePumpNotes('6 Oct: 44mL (2h after feed, 7mL from hand expression)', NOW);
t('a comma inside brackets does not', r4.days[0].sessions.length, 1);
t('a volume inside the bracket is not added to the session', r4.days[0].sessions[0].ml, 44);
t('and does not make it a hand expression', r4.days[0].sessions[0].how, '');
t('the bracket is kept as the note', /7mL from hand expression/.test(r4.days[0].sessions[0].note), true);
t('and the whole line is kept as raw',
  r4.days[0].sessions[0].raw, '44mL (2h after feed, 7mL from hand expression)');

const r5 = A.parsePumpNotes('7 Oct: 21mL + 13mL + 6mL (2h after latching, 11/10mL, 6/7mL, 3/3mL)', NOW);
t('several volumes in one sitting are one session', r5.days[0].sessions.length, 1);
t('summed', r5.days[0].sessions[0].ml, 40);
t('and counted', r5.days[0].sessions[0].pumps, 3);
// one pair per pump, each adding up to its own pump, so the sides account for the sitting
t('left is the sum of the first of each pair', r5.days[0].sessions[0].ml_l, 20);
t('and right the second', r5.days[0].sessions[0].ml_r, 20);

console.log('\n--- the side split is taken only when it accounts for the session ---');
const s1 = A.parsePumpNotes('18 Oct: 61mL (2h after latch, 28/33mL)', NOW).days[0].sessions[0];
t('a single pair that adds up is read as left then right', s1.ml_l + '/' + s1.ml_r, '28/33');
const s2 = A.parsePumpNotes('19 Oct: 71mL (3h after pump, 26/40mL, 5mL from hand expression)', NOW).days[0].sessions[0];
t('a pair that leaves millilitres unaccounted for records no side', s2.ml_l, null);
t('and the session total is still right', s2.ml, 71);
const s3 = A.parsePumpNotes('20 Oct: 66mL + 16mL + 6mL (4h, 36/30mL, 6/10mL, 6mL hand expression)', NOW).days[0].sessions[0];
t('one pair short of the pumps records no side', s3.ml_l, null);
const s4 = A.parsePumpNotes('21 Oct: 41mL (2h after feed, 9mL from hand expression)', NOW).days[0].sessions[0];
t('no pair at all records no side', s4.ml_l, null);

console.log('\n--- which machine ---');
t('an ordinary pump is taken as the Spectra, as she said to assume',
  A.parsePumpNotes('22 Oct: 51mL pump', NOW).days[0].sessions[0].kit, 'spectra');
t('a line naming the other one is read',
  A.parsePumpNotes('23 Oct: 51mL pump (on the Imani)', NOW).days[0].sessions[0].kit, 'imani');
t('a hand expression names no machine',
  A.parsePumpNotes('24 Oct: 7mL hand expression', NOW).days[0].sessions[0].kit, '');
t('a power pump is still a machine', 
  A.parsePumpNotes('25 Oct: 31mL (power pump after latch)', NOW).days[0].sessions[0].kit, 'spectra');

const r6 = A.parsePumpNotes('8 Oct: 23/41mL (2h after latch, 11/30mL)', NOW);
t('an ambiguous reading before the bracket is left unread', r6.days[0].sessions.length, 0);
t('and reported as unread rather than dropped', r6.days[0].unread.length, 1);

const r7 = A.parsePumpNotes('9 Oct: 51mL (3h after pump at 4am), 27mL (power pump)', NOW);
t('a stated time with am/pm is used', A.hhmm(r7.days[0].sessions[0].ms), '04:00');
t('and is not marked as placed', !!r7.days[0].sessions[0].guessed, false);
t('one with no time is placed and says so', !!r7.days[0].sessions[1].guessed, true);
t('sessions come out in time order', r7.days[0].sessions[0].ms < r7.days[0].sessions[1].ms, true);

const r8 = A.parsePumpNotes('10 Oct: 19mL pump (after 6+h from last feed, 19mm flanges)', NOW);
t('a number that is not a time is not read as one', !!r8.days[0].sessions[0].guessed, true);

const r9 = A.parsePumpNotes('Breastfeeding\n11 Oct: 31mL pump,\n17mL pump (power pump after latch)', NOW);
t('a wrapped line belongs to the day above it', r9.days[0].sessions.length, 2);
t('a heading is reported as not a day', r9.unread.length, 1);
t('and does not become an entry', r9.days.length, 1);

const r10 = A.parsePumpNotes('32 Foo: 10mL pump', NOW);
t('a line with no readable date is unread', r10.unread.length, 1);
t('and makes no day', r10.days.length, 0);

const r11 = A.parsePumpNotes('25 Dec: 10mL pump', NOW);
t('a date later in this year belongs to last year', r11.days[0].day, '2025-12-25');

const r12 = A.parsePumpNotes('31 Oct: 15mL pump, 15mL pump, 15mL pump, 15mL pump', NOW);
t('placed times never land in the future',
  r12.days[0].sessions.every(s => s.ms <= NOW), true);

const r14 = A.parsePumpNotes('12 Oct: 18mL pump | midnight latch without top up', NOW);
t('words after the volume are kept when there is no bracket',
  r14.days[0].sessions[0].note, 'midnight latch without top up');
t('and the method word is not repeated in them', /pump/.test(r14.days[0].sessions[0].note), false);

const r15 = A.parsePumpNotes('13 Oct: 29mL (at 11.30pm) | 2 daytime latches', NOW);
t('text after the bracket closes is kept too',
  r15.days[0].sessions[0].note, 'at 11.30pm · 2 daytime latches');
t('and no stray bracket comes with it', /\)/.test(r15.days[0].sessions[0].note), false);
t('the time in it is still read', A.hhmm(r15.days[0].sessions[0].ms), '23:30');

const r16 = A.parsePumpNotes('14 Oct: 33mL (2h after latch, 18/15mL. 44mL after power pumping)', NOW);
t('a volume left in the note is flagged for checking', r16.days[0].sessions[0].stray, '44 ml');
t('but the session that was read is still saved', r16.days[0].sessions[0].ml, 33);
const r17 = A.parsePumpNotes('15 Oct: 36mL (2h after feed, 7mL from hand expression)', NOW);
t('a few ml of hand expression inside a pump is not flagged', r17.days[0].sessions[0].stray, '');
const r18 = A.parsePumpNotes('16 Oct: 41mL (2h after latch, 19/22mL)', NOW);
t('neither is half of a left/right split', r18.days[0].sessions[0].stray, '');

A.setEntries([]);
A.add('pump', '', 50, 'ml', '', 'p', Date.parse('2026-10-20T10:00:00+08:00'), {});
const r13 = A.parsePumpNotes('20 Oct: 60mL pump\n21 Oct: 70mL pump', NOW);
t('a day that already has sessions is marked as such', r13.days[0].had, 1);
t('and one that does not, is not', r13.days[1].had, 0);

console.log('\n--- what goes into a bottle ---');
t('nothing added is an empty string', A.addsJoin({}), '');
t('simeticone is what the pickers offer', A.addsJoin({simeticone:true}), 'simeticone');
t('and it is the only thing they offer', A.ADDS.map(a=>a[0]).join(','), 'simeticone');
// Vitamin D is not given in milk any more. The rows that carry it keep it.
t('a feed that had vitamin D still says so', A.addsWords('simeticone+vitd'), 'Simeticone + Vitamin D');
// Stored joined alphabetically, so a pair has exactly one spelling whichever order the
// chips were tapped in.
t('a pair joins alphabetically', A.addsJoin({vitd:true, simeticone:true}), 'simeticone+vitd');
// A daily is an addition whose absence is a missed dose, so it gets a card from midnight.
// Vitamin D was the only one and has gone. Every daily must be something the pickers still offer, or its card would ask
// for a dose with no chip to log it on.
t('nothing is owed daily now', Object.keys(A.ADD_DAILY).join(','), '');
t('and every daily is still offered', Object.keys(A.ADD_DAILY).every(
  k => A.ADDS.some(a => a[0] === k)), true);
t('every offered addition has a short form for the table',
  A.ADDS.every(a => !!A.ADD_SHORT[a[0]]), true);
t('a word for the sentence under it', A.ADDS.every(a => !!A.ADD_WORD[a[0]]), true);
t('and a label', A.ADDS.every(a => !!A.ADD_LABEL[a[0]]), true);
// BioGaia is not given with a feed any more, so the pickers no longer offer it - but a
// feed logged carrying it keeps the row, reads it back, still counts, and survives being
// corrected. Joining must not filter through the offered list, or Fix would strip it.
t('a retired option is kept when a row already carries it',
  A.addsJoin({biogaia:true}), 'biogaia');
t('and keeps one spelling beside a current one',
  A.addsJoin({simeticone:true, biogaia:true}), 'biogaia+simeticone');
t('whichever order they came in',
  A.addsJoin({biogaia:true, simeticone:true}), 'biogaia+simeticone');
t('but an old row still reads back as a set', JSON.stringify(A.addsSplit('biogaia+simeticone')),
  JSON.stringify({biogaia:true,simeticone:true}));
t('an empty one reads back empty', JSON.stringify(A.addsSplit('')), '{}');
t('and an old row is still shown in words', A.addsWords('biogaia+simeticone'), 'BioGaia + Simeticone');
t('an old row still describes',
  A.describe({type:'feed',subtype:'formula',value:90,unit:'ml',note:'',added:'biogaia'}),
  'Formula 90 ml · with BioGaia');

t('a formula feed can take them', A.takesAdds('feed','formula'), true);
t('so can expressed milk', A.takesAdds('feed','expressed'), true);
t('a breastfeed cannot', A.takesAdds('feed','breast'), false);
t('nor can a nappy', A.takesAdds('nappy','wet'), false);
t('the retired bottle still can, so old rows stay correctable',
  A.takesAdds('feed','bottle'), true);

A.setEntries([]);
const fa = A.add('feed','formula',90,'ml','','formula 90', Date.parse('2026-11-01T10:00:00+08:00'),
                 {added:'biogaia+simeticone'});
t('it is stored as its own field, not in the note', fa.added, 'biogaia+simeticone');
t('and the note is left alone', fa.note, '');
t('it survives the export',
  JSON.parse(A.jsonlFor('2026-11-01').trim().split('\n')[0]).added, 'biogaia+simeticone');
t('describe names what went in',
  A.describe({type:'feed',subtype:'formula',value:90,unit:'ml',note:'',added:'simeticone'}),
  'Formula 90 ml · with Simeticone');
t('and both when both did',
  A.describe({type:'feed',subtype:'expressed',value:60,unit:'ml',note:'',added:'biogaia+simeticone'}),
  'Expressed milk 60 ml · with BioGaia + Simeticone');
t('a feed with nothing added reads as before',
  A.describe({type:'feed',subtype:'formula',value:90,unit:'ml',note:''}), 'Formula 90 ml');

console.log('\n--- counting the doses ---');
const DAY = '2026-11-03T';
const dr = [
  {type:'feed',subtype:'formula',  added:'simeticone'},
  {type:'feed',subtype:'expressed',added:'biogaia+simeticone'},
  {type:'feed',subtype:'formula',  added:'simeticone'},
  {type:'feed',subtype:'breast',   added:''},
  {type:'feed',subtype:'formula'},                       // older row, no field at all
  {type:'nappy',subtype:'wet',     added:''}
];
const dc = A.dosesIn(dr);
t('each feed carrying it counts once', dc.simeticone, 3);
t('a feed carrying both counts for each', dc.biogaia, 1);
t('a feed with nothing added counts for neither', dc.simeticone + dc.biogaia, 4);
t('and a row written before the field existed does not break it', !!A.dosesIn([{type:'feed'}]), true);
t('an empty set counts zero, not undefined', JSON.stringify(A.dosesIn([])),
  JSON.stringify({simeticone:0}));
t('vitamin D on old feeds is still counted', A.dosesIn(
  [{type:'feed',added:'simeticone+vitd'},{type:'feed',added:'vitd'}]).vitd, 2);
t('a retired option is still counted where a row carries it',
  A.dosesIn([{type:'feed',added:'biogaia'}]).biogaia, 1);
// one feed with one dose is one dose, however many times it is counted
t('counting is per feed, not per millilitre',
  A.dosesIn([{type:'feed',added:'simeticone',value:200}]).simeticone, 1);

A.setEntries([]);
A.add('feed','formula',90,'ml','','f', Date.parse(DAY+'08:00:00+08:00'), {added:'simeticone'});
A.add('feed','formula',90,'ml','','f', Date.parse(DAY+'12:00:00+08:00'), {added:'biogaia+simeticone'});
A.add('feed','breast', 20,'min','left','f', Date.parse(DAY+'16:00:00+08:00'));
const sd = A.statsOf();
t('the whole record counts them too', sd.doses.simeticone, 2);
t('and a retired one where it appears', sd.doses.biogaia, 1);
t('an undone feed takes its dose with it', (()=>{
  const last = A.entries().filter(r=>r.added==='biogaia+simeticone')[0];
  A.undo(last.msg_id);
  return A.statsOf().doses.simeticone; })(), 1);

console.log('\n--- BioGaia is gone, down to a label nothing shows ---');
// Off the pickers, off More, off the Summary, out of the whole story. The archive was
// checked and holds no row carrying it, so there is nothing for a counter to count. The
// two dictionary entries stay as a fallback for a row that turns up from the other phone.
t('no button for it anywhere',
  JSON.stringify(A.CATS).indexOf('biogaia') > -1, false);
t('and nothing counts it', 'biogaia' in A.statsOf(), false);
t('but a row that turns up still has a name, not a key',
  A.label({type:'med',subtype:'biogaia'}), 'BioGaia');
t('and still describes', A.describe({type:'med',subtype:'biogaia'}), 'BioGaia');
t('and an old feed carrying it still reads in words',
  A.addsWords('biogaia+simeticone'), 'BioGaia + Simeticone');

A.setEntries([]);
A.add('med','biogaia',null,'','','b', Date.parse('2026-11-01T20:00:00+08:00'));
t('such a row is not counted as a feed', A.statsOf().feeds, 0);
t('nor as anything else with a number', A.statsOf().rows, 1);

console.log('\n--- the night that runs through midnight ---');
// The summaries used to hand sleepIntervals one day's rows at a time, so a sleep from
// 23:10 to 05:40 was a start with no end on one day and an end with no start on the next.
// The longest sleep of the day counted as nothing on BOTH days, and both were marked as
// having a missed entry. Perfect logging read as a data gap.
A.setEntries([]);
A.add('sleep','start',null,'','','down', Date.parse('2026-12-02T23:10:00+08:00'));
A.add('sleep','end',  null,'','','up',   Date.parse('2026-12-03T05:40:00+08:00'));
A.add('sleep','start',null,'','','down', Date.parse('2026-12-03T09:00:00+08:00'));
A.add('sleep','end',  null,'','','up',   Date.parse('2026-12-03T10:30:00+08:00'));
const n1 = A.sleepOnDay('2026-12-02', A.entries());
const n2 = A.sleepOnDay('2026-12-03', A.entries());
t('the evening before midnight counts on that day', A.dur(n1.ms), '50m');
t('and the rest on the next, with the nap', A.dur(n2.ms), '7h 10m');
t('the two halves still add up to the night plus the nap',
  A.dur(n1.ms + n2.ms), '8h 0m');
t('neither day is marked as having missed an entry', n1.unpaired.length + n2.unpaired.length, 0);
t('the longest stretch never exceeds the day it sits under',
  n2.longest <= n2.ms && A.dur(n2.longest), '5h 40m');
t('a day with sleep running through it has parts to show', n1.parts, 1);

// A genuinely missed entry must still be visible, and on the day it is missing from.
A.setEntries([]);
A.add('sleep','start',null,'','','down', Date.parse('2026-12-02T14:00:00+08:00'));
A.add('sleep','start',null,'','','down', Date.parse('2026-12-03T14:00:00+08:00'));
A.add('sleep','end',  null,'','','up',   Date.parse('2026-12-03T15:30:00+08:00'));
t('the orphaned start is reported on its own day',
  A.sleepOnDay('2026-12-02', A.entries()).unpaired.length, 1);
t('and not on the day after it', A.sleepOnDay('2026-12-03', A.entries()).unpaired.length, 0);
t('the clean sleep on that day still counts',
  A.dur(A.sleepOnDay('2026-12-03', A.entries()).ms), '1h 30m');

// A sleep longer than a day would otherwise overflow the day it is clipped to.
A.setEntries([]);
A.add('sleep','start',null,'','','down', Date.parse('2026-12-01T22:00:00+08:00'));
A.add('sleep','end',  null,'','','up',   Date.parse('2026-12-03T02:00:00+08:00'));
t('a day wholly inside one sleep counts the whole day, not more',
  A.dur(A.sleepOnDay('2026-12-02', A.entries()).ms), '24h 0m');
t('midnight is Singapore midnight, not the machine\'s',
  new Date(A.sgMidnight('2026-12-02')).toISOString(), '2026-12-01T16:00:00.000Z');

console.log('\n--- what he drank, split by what it was ---');
// One `ml` figure hid the comparison the Pump tab exists for: how much she managed to
// express against how much had to be made up.
const mk = A.milkOf([
  {type:'feed',subtype:'expressed',unit:'ml', value:80},
  {type:'feed',subtype:'formula',  unit:'ml', value:95},
  {type:'feed',subtype:'expressed',unit:'ml', value:60},
  {type:'feed',subtype:'breast',   unit:'min',value:18},
  {type:'feed',subtype:'bottle',   unit:'ml', value:40},   // the retired button
  {type:'pump',subtype:'',         unit:'ml', value:120},  // hers, never his
  {type:'nappy',subtype:'wet'}
]);
t('her milk is totalled on its own', mk.ebm, 140);
t('formula on its own', mk.formula, 95);
t('a bottle of unrecorded kind is neither, and is not lost', mk.other, 40);
t('the three still make the total', mk.ebm + mk.formula + mk.other, mk.ml);
t('breast minutes are not millilitres', mk.min, 18);
t('and are not added to any volume', mk.ml, 275);
t('every feed is counted once, whatever it was', mk.feeds, 5);
t('expressing is not a feed', A.milkOf([{type:'pump',unit:'ml',value:90}]).ml, 0);
t('nothing logged is zero, not undefined', JSON.stringify(A.milkOf([])),
  JSON.stringify({ebm:0,formula:0,other:0,ml:0,min:0,feeds:0}));

console.log('\n--- nappies, now asked by how much came out ---');
// Wet / Dirty / Both asked two questions at once and one of them had stopped being
// informative: at this age every nappy is wet. The three buttons are now the three
// answers to one question. The old subtypes are retired, not deleted - they are still
// labelled, still counted as poops, and never given a size nobody recorded.
t('a small poop is a poop', A.isPoo({type:'nappy',subtype:'small'}), true);
t('so is a big one', A.isPoo({type:'nappy',subtype:'big'}), true);
t('and so is a retired dirty', A.isPoo({type:'nappy',subtype:'dirty'}), true);
t('and a retired both', A.isPoo({type:'nappy',subtype:'both'}), true);
t('a no-poop nappy is not', A.isPoo({type:'nappy',subtype:'none'}), false);
t('nor is a retired wet one', A.isPoo({type:'nappy',subtype:'wet'}), false);
t('nor is something that is not a nappy', A.isPoo({type:'feed',subtype:'big'}), false);

t('the new buttons carry a size', A.pooSize({subtype:'small'}) + A.pooSize({subtype:'big'}),
  'smallbig');
// The one that matters: a poop logged before the buttons asked must not be given a size.
t('a retired poop has none, rather than a guessed one', A.pooSize({subtype:'dirty'}), '');
t('and neither does a both', A.pooSize({subtype:'both'}), '');

const nap = A.nappiesOf([
  {type:'nappy',subtype:'none'},
  {type:'nappy',subtype:'small'},
  {type:'nappy',subtype:'small'},
  {type:'nappy',subtype:'big'},
  {type:'nappy',subtype:'dirty'},          // retired, poop of unrecorded size
  {type:'nappy',subtype:'wet'},            // retired, no poop
  {type:'feed', subtype:'formula'}
]);
t('every nappy is a change', nap.changes, 6);
t('poops count under either naming', nap.poos, 4);
t('sizes only where one was recorded', nap.small + '/' + nap.big, '2/1');
t('and the rest are named unsized, not folded into small', nap.unsized, 1);
t('sized and unsized still make the poops', nap.small + nap.big + nap.unsized, nap.poos);
t('a day with nothing is all zeroes', JSON.stringify(A.nappiesOf([])),
  JSON.stringify({changes:0,poos:0,small:0,big:0,unsized:0}));

// What those numbers read as on screen.
t('the card names the sizes', A.pooWords(nap), '2 small · 1 big · 1 not sized');
t('a day with no poop says so', A.pooWords(A.nappiesOf([{type:'nappy',subtype:'none'}])),
  'none today');
t('and never reads "0 small"',
  A.pooWords(A.nappiesOf([{type:'nappy',subtype:'big'}])), '1 big');
t('the table cell is small over big', A.pooCell(nap), '2/1<sup>?</sup>');
t('a day of poops that nobody sized is a count and a mark, not 0/0',
  A.pooCell(A.nappiesOf([{type:'nappy',subtype:'dirty'},{type:'nappy',subtype:'both'}])),
  '2<sup>?</sup>');
t('a day with none is a dash', A.pooCell(A.nappiesOf([])), '—');
t('and a fully sized day carries no mark',
  A.pooCell(A.nappiesOf([{type:'nappy',subtype:'small'}])), '1/0');

t('the retired subtypes still read as what they were',
  A.label({type:'nappy',subtype:'both'}), 'Wet and dirty');
t('and the new ones say how much', A.label({type:'nappy',subtype:'big'}), 'Big poop');
t('no poop is a nappy change, named', A.label({type:'nappy',subtype:'none'}), 'No poop');
// The three buttons the page offers, and nothing else, must each have a label - the rule
// that keeps a screen from showing a bare subtype key.
const napBtns = A.CATS.nappy.groups[0].items.map(i => i.s);
t('the page offers exactly the three sizes', napBtns.join(','), 'none,small,big');
t('and every one of them has a label',
  napBtns.filter(k => !A.LABELS['nappy/' + k]).join(',') || 'all labelled', 'all labelled');

console.log('\n--- one predicate for a bath, written two ways over the years ---');
// Written for the BioGaia reminder, then shared with the home screen's "Last bath" card.
// Both are gone, so the lifetime count is the only caller left - but a bath counted by
// only one of its two spellings is a silent undercount of the archive, so the predicate
// stays named and tested rather than inlined at its one call site.
t('a bath is a bath', A.isBath({type:'hygiene',subtype:'bath'}), true);
t("and the bot's older type counts as one too", A.isBath({type:'bath'}), true);
t('a top-and-tail is not', A.isBath({type:'hygiene',subtype:'wipe'}), false);

A.setEntries([]);
A.add('hygiene','bath',null,'','','bath', Date.parse('2026-11-01T19:00:00+08:00'));
A.add('bath','',null,'','','bath', Date.parse('2026-11-02T19:00:00+08:00'));
t('both spellings count towards the lifetime total', A.statsOf().baths, 2);
t('and neither is counted as anything else', A.statsOf().feeds + A.statsOf().nappies, 0);

console.log('\n--- two readouts off the home screen, their entries untouched ---');
// Last wet and Last bath answered questions you can already guess: a wet nappy gives the
// same answer every time you look, a bath is a fixed part of the evening. The rows are
// still logged and still counted everywhere they were.
A.setEntries([]);
A.add('nappy','wet',null,'','','wet', Date.parse('2026-11-02T10:00:00+08:00'));
A.add('hygiene','bath',null,'','','bath', Date.parse('2026-11-02T19:00:00+08:00'));
t('a wet nappy is still a logged row', A.entries().length, 2);
t('still labelled', A.label({type:'nappy',subtype:'wet'}), 'Wet nappy');
t('and still counted over the record',
  A.statsOf().nappies + '/' + A.statsOf().baths, '1/1');

console.log('\n--- the bottle button is gone, the rows are not ---');
t('no Bottle picker', !!A.SHEETS.bottle, false);
t('and no Bottle button in the feed catalogue',
  JSON.stringify(A.CATS.feed.groups).indexOf('bottle'), -1);
t('but feed/bottle still has a label, for the rows already logged under it',
  A.label({type:'feed',subtype:'bottle'}), 'Bottle');
t('and still describes', A.describe({type:'feed',subtype:'bottle',value:60,unit:'ml',note:''}),
  'Bottle 60 ml');
t('breast, formula and EBM are what is left',
  A.CATS.feed.groups.slice(0,2).map(g=>g.items.map(i=>i.sheet).join(',')).join(' | '),
  'breast | formula,expressed');

console.log('\n--- the whole story: everything added up ---');
A.setEntries([]);
const D = d => Date.parse('2026-10-' + String(d).padStart(2,'0') + 'T12:00:00+08:00');
A.add('nappy','wet',  null,'','','n', D(10));
A.add('nappy','dirty',null,'','','n', D(11));
A.add('nappy','both', null,'','','n', D(12));
A.add('feed','bottle',   90,'ml','','f', D(10) + 3600000);
A.add('feed','expressed',60,'ml','','f', D(11) + 3600000);
A.add('feed','breast',   25,'min','left','f', D(12) + 3600000);
A.add('pump','',         80,'ml','','p', D(12) + 7200000);
A.add('tummy','',        10,'min','','t', D(12) + 9000000);
A.add('hygiene','bath',null,'','','b', D(12) + 10800000);
A.add('vomit','',      null,'','','v', D(12) + 12600000);
A.add('measure','weight', 2.8,'kg','','w', D(10));
A.add('measure','weight', 3.5,'kg','','w', D(14));
// a 3-hour sleep, and a start whose end was never logged
A.add('sleep','start',null,'','','s', D(11) + 72000000);
A.add('sleep','end',  null,'','','s', D(11) + 82800000);
A.add('sleep','start',null,'','','s', D(13) + 72000000);
const S = A.statsOf();
t('every nappy counted', S.nappies, 3);
// Wetness is not tracked any more, so there is no lifetime wet figure to keep. What the
// old `wet` and `both` rows still carry is whether there was poop in them, and that is
// counted exactly as before.
t('"both" still counts as a poop', S.dirty, 2);
t('and no lifetime wet total survives it', 'wet' in S, false);
t('milk drunk is the millilitre feeds', S.ml, 150);
t('expressing is not added to it', S.ml === 150, true);
t('expressing has its own total', S.pumpMl, 80);
t('time at the breast is kept in minutes', S.breastMin, 25);
t('all three feeds counted', S.feeds, 3);
t('the biggest single feed is found', S.biggest.value, 90);
t('tummy time summed', S.tummyMin, 10);
t('baths counted', S.baths, 1);
t('and what came back up', S.vomits, 1);
t('one complete sleep', S.sleeps, 1);
t('of three hours', A.dur(S.sleepMs), '3h 0m');
t('the longest is that one', A.dur(S.longest.ms), '3h 0m');
t('the sleep with no end is reported, not guessed at', S.unpaired, 1);
t('both weights kept, oldest first', S.weights.map(r=>r.value).join(','), '2.8,3.5');
t('the span runs first day to last', S.span, 5);
// 13 Oct has nothing on it: the 23-hour sleep started on the 11th ends on the 12th, and
// the last sleep start lands on the 14th. The span covers it; the day count does not.
t('a day inside the span with nothing on it is not counted', S.dayCount, 4);
t('every row is attributed', Object.values(S.who).reduce((a,b)=>a+b,0), S.rows);

console.log('\n--- what it leaves out ---');
const undone = A.entries().find(r => r.type === 'nappy');
A.undo(undone.msg_id);
const S2 = A.statsOf();
t('an undone nappy is not counted', S2.nappies, 2);
t('nor is it counted as an entry', S2.rows, S.rows - 1);

console.log('\n--- the small hours ---');
A.setEntries([]);
A.add('feed','bottle',60,'ml','','f', Date.parse('2026-10-20T02:10:00+08:00'));
A.add('nappy','wet',null,'','','n', Date.parse('2026-10-20T03:40:00+08:00'));
A.add('feed','bottle',60,'ml','','f', Date.parse('2026-10-20T05:55:00+08:00'));
A.add('feed','bottle',60,'ml','','f', Date.parse('2026-10-21T06:05:00+08:00'));
A.add('nappy','wet',null,'','','n', Date.parse('2026-10-21T14:00:00+08:00'));
const S3 = A.statsOf();
t('the busiest night is the one with most before 6am', S3.busiestNight.day, '2026-10-20');
t('and counts only those hours', S3.busiestNight.n, 3);
t('06:05 is morning, not night', S3.nights['2026-10-21'] || 0, 0);

console.log(fail ? '\n======== ' + fail + ' FAILURES ========' : '\n======== ALL PASS ========');
process.exit(fail ? 1 : 0);
