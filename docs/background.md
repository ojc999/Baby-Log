# Baby Log — why it is built this way

**Written** 01 Oct 2026, inside the private data repo; paths rewritten for this
repository. **For** anyone — human or Claude — about to change the app.
**Supersedes** `docs/why-not-telegram-on-github.md` (the Telegram-on-GitHub
assessment) and the first draft of this document (a design that has since been built and
changed in two real ways — see §7).

**The app exists and works.** It is not a proposal. The code is this repository;
deployment steps are in its README. This document is the *why*.

A second repo is involved throughout: the **private data repo**, which holds the
entries the app writes and which this repo never contains. Where this document says
`data/events/` or `data/raw/`, it means paths in that repo.

---

## 1. What it is

A static web page. Four categories at the top — **Sleep**, **Feed**, **Diapers**,
**Hygiene**, plus **More** — each opening onto buttons, a backdate row and a free-text
box. A Summary tab answers "how long since the last feed / poop / wet / bath", then
today's totals, the last seven days, latest measurements, and the full log.

```
phone home screen  →  static page on GitHub Pages      (public repo: app only)
                        │ writes direct to the GitHub API; token held in the browser
                        ▼
                      data/events/<date>/<device>.jsonl (private repo)
                        │ compact.py --write
                        ▼
                      data/raw/<date>.jsonl             (the archive, format unchanged)
```

No server. The browser calls GitHub directly, which works because GitHub's REST API
returns `Access-Control-Allow-Origin: *`. That reversal is the whole reason this
succeeds where hosting the Telegram bot on GitHub failed: Telegram had to *call in* to
GitHub, and GitHub has no endpoint that accepts an arbitrary POST. A browser only ever
calls out.

Files: `index.html` (one file, no build step, no dependencies), `sw.js`,
`manifest.webmanifest`, `icons/`, `test/logic.test.js`, `compact.py`.

---

## 2. One file per device per day

This is the load-bearing decision. Each device writes **only its own file**:
`data/events/2026-10-01/simon-phone.jsonl`.

- **Exactly one writer per file**, so two phones can log at the same moment and there is
  nothing to merge and no collision to lose an entry to.
- **Each push rewrites that file whole** from the phone's local copy — the bot's design
  choice of rewriting whole days, which also makes a push idempotent. Repeating one is
  always safe; a failed one costs nothing.
- **Reading the other phone is one fetch**, so the shared asleep/awake state and the
  "last poop" cards reflect both of you. That fetch happens on open, focus and after a
  push, throttled to once a minute — not only on a manual sync, which was the original
  behaviour and meant a phone with an empty queue never saw the other one at all.
- **A push never overwrites a row it has not seen.** Rewriting the file whole is only
  safe if our copy is a superset of the remote one. When it is not — a cleared browser,
  or two phones sharing one device name — `absorbOwn` takes the unknown rows in first
  and pushes the union. The alternative was silent loss of the other parent's night
  feeds, which is the one failure this design must not have.

The app caches each file's blob SHA so a push needs no read first. A stale SHA returns
409 or 422; the app re-reads the SHA and retries once. If that sticks, **Force full
re-push** in Setup clears every cached SHA and re-sends every day.

Commit noise: one commit per entry, roughly 40 a day. `compact.py --prune` clears the
shards once they are folded into `data/raw/`.

---

## 3. Compaction is on demand, not scheduled

`compact.py` merges a day's device files into `data/raw/<date>.jsonl`. Run by hand, or
by asking a Claude Code session.

There is **no GitHub Actions cron**, deliberately. Actions' five-minute floor and
dropped jobs were fatal when an Action had to *receive* data; here the data is already
committed by the phone and compaction is only tidying. Making it scheduled would add a
moving part that can fail silently, to save a command that takes two seconds. If it is
ever wanted, a nightly run is about 30 Actions-minutes a month against GitHub Free's
2,000 on private repos — but it is not wanted now.

`compact.py` is deliberately timid: reports by default, writes only with `--write`,
deletes only with `--prune`, keeps `type:"deleted"` rows, de-duplicates on `msg_id`
(last wins), and reports an unparseable line rather than dropping it — the line stays in
the event file, so nothing is lost. Tested against fabricated two-device data including
a duplicate id, a malformed line, a row with missing fields and an undone entry.

---

## 4. The token

A fine-grained personal access token, pasted once per device, kept in `localStorage`.
Scoped to **Only select repositories** → the one private data repo, **Contents: Read and
write**, nothing else.

**Why not a proxy.** A small server (a Cloudflare Worker) holding the token instead
sounds safer but buys less than it looks: the proxy must itself be protected or anyone
who finds its URL can write to the repo, so there is a shared secret in the browser
anyway — plus a second service to deploy and keep alive. One secret in one place beats
one secret in two.

**Blast radius**: read and write one private repository's contents. Not the account, not
other repos, not settings. Revocable in one click. The realistic threat is a lost
unlocked phone, which is also a phone with the owner's email on it.

**There is no login.** A GitHub Pages site is public whatever the repo's visibility —
publishing privately needs Enterprise Cloud — so anyone with the URL can open the page.
They see buttons that do nothing. The token is the only lock, and the page contains no
secret and no data.

**Serve Pages from a separate public repo, never from the private data repo.** A Pages
build pointed at the data repo's root would publish `data/` to the open internet. The
separate repo removes the footgun rather than relying on getting a path right.

---

## 5. Offline

Every entry is written to local storage and rendered immediately, then pushed. The day
stays marked as owing a push until GitHub confirms it, so nothing is lost to a failed
write. The amber strip at the top shows the count of unsaved entries — in the header,
not buried on another tab, because a silent queue is how data is lost. Flushes happen on
open, on focus, on `visibilitychange`, on the `online` event, after each entry, and on
demand. The service worker caches the app shell so the page opens with no signal.

**The main remaining risk** is a phone clearing site data with entries still unsaved.
Keep the queue short by syncing eagerly; it is usually empty.

**A correction to the earlier draft.** It said to use IndexedDB rather than
`localStorage` for eviction resistance. That was wrong: both are script-writable storage
and Safari treats them alike — what matters is whether the app is *installed to the home
screen*, which exempts it. localStorage's real limit is size (~5 MB, or roughly 20,000
entries here), which is not a constraint. So the app uses localStorage, and the install
step in the README is the thing that actually protects the queue. Still worth testing on
the iPhone: queue an entry offline, leave it a week, check it survived.

---

## 6. The data contract

Unchanged from the bot, and checked by the test suite against the committed
29 Sep 2026 file. One object per line:

```json
{"ts":"2026-01-02T03:14:00+08:00","sender":"EXAMPLE","type":"sleep","subtype":"start","value":null,"unit":"","note":"","raw":"asleep now","msg_id":"web-example-0001"}
```

| Field | Notes |
| --- | --- |
| `ts` | ISO 8601, `+08:00`. Derived from the `Asia/Singapore` zone, not the device's, so an entry made abroad still lands on the right day. Singapore has no daylight saving, so the offset is constant. |
| `sender` | Who logged it. |
| `type` | `sleep` · `feed` · `pump` · `nappy` · **`hygiene`** · `measure` · `vomit` · `cry` · `tummy` · `med` · `vax` · `milestone` · `note` · `deleted` |
| `subtype` | `start`/`end` · `bottle`/`breast`/`formula`/`expressed` · `wet`/`dirty`/`both` · **`bath`/`wipe`/`nails`/`hair`/`cord`/`cream`** · `weight`/`length`/`head`/`temp` · `headup`/`sit`, or a key from `MILES`, on a `milestone` · **`hand`/`power`** on a `pump` |
| `value`, `unit` | Number and `ml`/`min`/`sec`/`kg`/`cm`/`C`. `null`, not `""`, when absent. |
| `note` | Leftover text, or `left`/`right` for a breastfeed side. |
| `raw` | What was entered — the button's own words, or the typed text. |
| `msg_id` | **Now a generated id** (`web-<base36>-<random>`), not a Telegram message id. Still the key `data/derived/` rows point at via `from_raw`, so it must stay unique forever. |
| `dur_min` | **Added for the Pump tab, then retired.** Minutes spent expressing. No longer collected — the minutes that matter beside the volume are his at the breast, not hers at the pump. Kept in the contract and written `null`, so the archive has one shape and the sessions already logged with it keep it. |
| `ml_l`, `ml_r` | **Added for the Pump tab.** The per-side split of a pump session, left and right. `null` unless it was actually measured. `value` stays the total and is the authoritative figure; these are detail. |
| `pump_dev` | **Added for the Pump tab.** Which machine: `spectra`, `imani`, or empty for a hand expression. A string, so its absent value is `""`. |
| `added` | What went into a milk feed: `simeticone`, or the retired `vitd` and `biogaia`, joined with `+` alphabetically where there is more than one. Only `feed/formula`, `feed/expressed` and the retired `feed/bottle` carry one. A string, so its absent value is `""`. |

**Why the fields were appended, not inserted.** They all went in **after `msg_id`**, so
anything reading these files by position keeps working, and they are written onto **every**
row — null where they do not apply — so `data/raw/` has one shape throughout instead of
two. Rows written before they existed get them as null in `compact.py`.

**Why the machine is a field and not a subtype.** `subtype` already carries how the milk
came out — an ordinary pump, by hand, or a power-pump cycle. Which machine is a different
question: you can power pump on either one. Folding both into `subtype` would force a
choice between recording the technique and recording the kit, and lose the pairing that
makes a run of low days interpretable. So `pump_dev` sits beside it. A hand expression
leaves it empty, because it uses no machine.

**`dur_min` was a wrong guess, kept rather than removed.** It was added on the reasoning
that a pump session has two numbers that matter: how much came out and how long it took.
That is a sound thing to measure and not the thing she wants measured. The question she is
actually asking is whether the supply is holding up, and the figure that explains a low day
is how long he was on the breast — the more he takes directly, the less there is left to
express. Time at the pump answers a different question. So it is no longer asked for.
It is not deleted: removing a field would leave the archive with two row shapes and would
throw away the handful of sessions already logged with one.

The side split could have gone into `note` as text. It did not, because a number kept as
prose is a number nobody can total later: a month of `30/35mL` in a free-text field is a
month of regular expressions, and the two fields cost three nulls a row now.

**Two additions, both safe.** `type: "hygiene"` is new. The bot's `type: "bath"` is still
read wherever it appears, but new baths are logged as `hygiene/bath`. Nothing in
`charts/` in the data repo keyed off any specific type — `babydata.py` only special-cases `deleted` and
sleep pairing — and the archive held 4 rows when this was decided, all `sleep/start`, so
there was nothing to migrate.

Field names and order must not drift. If a change is genuinely needed, add a field —
never rename or repurpose one.

---

## 7. The seven choices that are load-bearing

Each exists because the alternative went wrong, or would. All seven survive in the app.

1. **`raw` is kept on every entry, forever.** The schema is not a bet that has to be
   right now. If in March he wants something nobody thought to track, October can be
   re-read for it.
2. **Undo marks `type: "deleted"` and never removes.** The audit trail is the point.
   Undone entries stay visible, struck through. Everything downstream filters
   `type != "deleted"`.
3. **Sleep is `start` and `end` events, never intervals.** Paired at read time, so a
   missed entry shows as one unpaired event instead of corrupting every interval after
   it. The Summary tab names the unpaired entries and marks the day `*` in the week
   table, so the total is visibly an undercount rather than quietly wrong. **Never
   silently pair.**
4. **Anything unrecognised is kept as a `note`, word for word.** Never dropped, never
   guessed at. The free-text box previews its reading *before* saving, which the bot
   could not do.
5. **Notes are structured later, by a supervised session**, into `data/derived/` with
   `from_raw`, `from_ts` and `extracted`. `data/raw/` is never modified.
6. **Expressing (`pump`) is its own type, not a feed.** Expressing 80 ml and him
   drinking 80 ml are different events and must never be summed. The app puts it under a
   "Mum" heading in its own colour for that reason.
7. **A day is rewritten whole, never appended to.** A correction produces a correct file
   rather than a duplicate, and re-running is safe.

**The parser** (`docs/parser-source.gs`) is ported into `index.html`,
behaviourally identical — the only edits are cosmetic — and still passes its original 21
cases, which the test suite runs against the copy inside `index.html`. Its role is now
only the free-text box. Keep `docs/parser-source.gs` as the source: edit there, re-run its tests,
re-copy. Three behaviours are easy to lose in a port and are each tested: compounds
split on `,` `+` `then`; backdating with `-N` or `@0214`; and the consuming keywords
`note`/`milestone`/`vax`/`med`, which swallow everything after them — which is why
`note why is he not pooping` does not log a dirty nappy.

---

## 7a. What the commercial trackers do, and which of it was worth taking

Checked against Huckleberry, Nara, Baby Tracker, Glow Baby, ParentLove, BoobieTime and
Amme, plus their review pages. Three things are near-universal and were missing here.

**Which breast comes next.** Every breastfeeding tracker surfaces it, because it is the
one thing nobody can recall at 3am. It needed no new field — the side was already kept
in `note` on a `feed/breast` row — so it is derived, not stored: the opposite of the last
side used, shown on the Last feed card and pre-selected on the Breast screen. Pre-selected
rather than merely suggested, because one tap is the point; still a chip, so a guess is
never written in as fact.

**Correcting an entry.** The single most-requested feature across every tracker's
reviews, where the complaint is having to throw away a day to fix one row. It does not
bend §7.2: nothing is edited in place and nothing is removed. A correction marks the
original `deleted` and writes a new entry — exactly the undo-and-re-log those reviews
describe as the workaround, behind one button. The record still shows what was first
logged, so a correction reads as a correction rather than a rewrite.

**An Undo in reach of the thing just logged.** The other recurring complaint is
mis-tapping while holding the baby. A five-second strip with Undo answers it; hunting a
small × in a list does not.

Deliberately **not** taken: running timers, charts and sleep-trend prediction, multiple
child profiles, and anything that needs a server or an account. They are what the paid
tiers are for, and each would cost the thing this app is — one file, no dependencies, and
a record you own.

## 7b. Sharing between the two phones

Three things, added once the app was actually being set up on a second phone.

**The setup link.** Everything the other phone needs — repo, branch, token, and the
device name it should take — packed into the part of the URL after the `#`. Browsers
never send that part to any server, so the token travels between the two phones and
nowhere else. The app reads it, saves it, and strips it from the address bar with
`history.replaceState` so it is not left sitting there or re-read on a refresh.

The device name in the link is only taken by a phone that has not got one. A phone that
already has a name keeps it and says so. Changing it would move which file that phone
writes while leaving its earlier entries in the old one under the same ids — two copies
of the same rows, in two files.

The link is a secret in a URL, which is a real cost, accepted deliberately: it is the
only thing that makes a new phone work without typing a token. The mitigation is that it
is revocable in one click and that losing it costs nothing but a re-link.

**Polling while on screen.** The read-back used to happen only on open and on focus, so
an app left open never refreshed. It now polls every ten seconds while the page is
visible and stops on `visibilitychange`. A quiet poll is one request: the directory
listing carries each file's sha, so an unchanged file is not downloaded again. Measured
at two requests per twelve idle seconds, against a limit of 5,000 an hour.

A read that fails while `navigator.onLine` is false is swallowed rather than painted
red — at one poll per ten seconds it would otherwise never stop shouting. A failed
*write* still surfaces verbatim, as §10 requires.

**History.** The app only ever fetched today, so a phone set up from scratch opened on
an empty week while the days sat in the repo. It now pulls `BACKFILL_DAYS` (7) on setup
or on opening a link, with a button for 90 days. Measured: 60 days of history is 150
requests and finishes in about a second against a local stub.

One subtlety worth keeping. A past day's file belonging to *this* device must come back
marked as ours. If it came back as the other phone's, `jsonlFor()` would leave those rows
out, and any later write to that day — backdating an entry into it — would rewrite the
file without them. `absorbOwn` already does the right thing, so backfill reuses it,
quietly. Backfill never marks a day as owing a push: it is reading, not writing.

## 7a1. The day boundary, checked rather than assumed

Logging last night's feed at 00:30 was tested against a pinned clock. The timestamp side
was already right and needs no change: the time picker builds the chosen wall clock in
Singapore, sees it is in the future, and steps back a day, so 23:40 keyed at 00:30 lands
on the previous day. The `−60` chip agrees. Both were verified rather than reasoned
about.

What was wrong was downstream. **The live poll only ever read today's folder**, so an
entry that landed in yesterday's file never reached the other phone — it arrived only if
that phone happened to be set up afresh and ran its seven-day backfill. A parent keying
in the 23:40 feed while the kettle boiled would have been the only one who could see it.

The poll now reads yesterday as well, one tick in six — about once a minute. Not every
tick, because a directory listing is the one part of a poll that cannot be skipped by
sha, and yesterday rarely changes. Measured: twelve listings of today to one of
yesterday.

**That rollback was also doing less than it looked.** It only fired when the chosen time
appeared to be in the future, so at 10:00 picking 08:00 stayed on today, and most of
yesterday could not be reached at all — not 24 hours back, only the hours between now and
midnight. Worse, it failed silently: the entry saved onto today and nothing said so.

A **yesterday** chip now sits beside the time picker and places the chosen time on the
previous day. The automatic rollback stays, so the common case — last night's feed keyed
in after midnight — still needs no extra tap. Arming the chip with no time yet seeds the
box with the current clock, visible and editable, rather than guessing silently. The
whole row turns amber and reads `yesterday 08:00`, because the failure being fixed was
one of not knowing which day an entry was about to land on.

The row wraps instead of scrolling sideways now. The chip is last, and in a scrolling row
it sat off the right edge — §7b2's lesson, arriving a second time within a fortnight.

Still not possible: **anything before yesterday.** The picker is a wall clock with no
date. The fallback is to log at the nearest reachable time and put the real one in a
note, where `raw` keeps it forever and it stays visible as something to check.

## 7b1. Arriving and being seen are different things

Reported as the other phone's entries not appearing. They were appearing. Both phones
had **Your name** set to the same thing, so every row on the timeline read the same name
and there was no way to tell whose was whose — which looks identical to nothing arriving.

The name is per phone and the setup link deliberately does not carry it: it is the one
field that must differ, and copying it across would guarantee the collision. But nothing
checked, and the failure is silent and confusing rather than loud.

A foreign row whose sender matches this phone's own name is now labelled with its device
name instead, which is unique by construction, and Diagnostics names the clash and says
where to fix it. The structural tell was always there — a row from the other phone has no
Fix or × button, because that file is not ours to write — but that is far too subtle to
rely on at 3am.

Worth generalising: when two things that must differ are set by hand on two devices, one
of them will eventually match, and the display has to survive it.

## 7b15. The log scrolls; it does not paginate

The log was the most recent 120 rows in one list, which answers "what just happened" and
nothing else. It then grew arrows to step one day at a time, which answered the rest but
made reading back through a week into fourteen taps. It is now one continuous list with a
sticky heading at each day boundary, and earlier days load as you reach the bottom. The
arrows are gone: once you can scroll, they are a second way to do the same thing.

A day this phone does not hold is fetched on the way past, once per day visited. Same
`backfillDay` the setup path uses, so there is one way to go and get a day rather than
two. It stops after `LOG_DRY_RUN` empty days, so the list settles instead of walking back
to the beginning of time, with a hard cap behind that.

Two things this cost, both found by testing rather than reasoning:

- **`IntersectionObserver` reports changes in state, not states.** Loading a day leaves
  the sentinel exactly where it was, still in view, so no second callback arrives and the
  list stops growing after one day. The observer is re-observed after each load, which
  forces a fresh look.
- **`render()` runs on every poll**, and rebuilding the list each time threw away the
  scroll position while someone was reading it — once every ten seconds. The HTML is
  compared first and only written when it differs, and the scroll offset is carried
  across when it does. There is a test for exactly this, because it is the kind of fault
  that makes a feature unusable without ever looking like a bug in the code.

## 7b2. Where a button sits is whether it exists

The vomit button was asked for as a new feature. It had been on the Feed screen since
the app was built — third in the list, below Mum's expressing, under the heading "Came
back up". Nobody found it.

It is now directly under the four feed buttons, full width, in the alert colour. The
moment you need it is the moment just after a feed, and that is where the eye already
is; three groups down, behind a heading that avoids the word, it may as well not have
been there.

Worth keeping as a general finding: a feature request for something that already exists
is a report that its placement is wrong. The fix is to move it, not to add a second one.

## 7c. What earns a tile

Four tiles and a drawer. The line is **frequency, not importance**: a tile is for what
happens many times a day, More is for what happens once a day or once a week and can
afford two taps instead of one.

By that rule tummy time was in the wrong place and hygiene was too, in opposite
directions. Tummy time came out of More; hygiene went into it, as the first group, keeping
its own green so it still reads as a set rather than dissolving into the miscellany. The
home screen is a clean 2×2 again — sleep, feed, nappies, tummy time — and on the smallest
iPhone the whole of it now fits above the fold, which it did not with five.

**The input moved; the readout did not.** *Last bath* stays among the four status cards,
because how long since the last bath is exactly the kind of thing you forget, and that is
a different question from how often you log it. Demoting a category does not mean its
answer stops mattering.

Neither move touches the data. `hygiene`, `bath` and `tummy` are all unchanged types in
the contract; what changed is `CAT_OF`, which decides only which screen an entry is
offered on and filed under. Entries logged before either move read back identically.

## 7d. Tummy time as its own category

> **Superseded 24 Dec 2026.** It is still done and no longer logged, so the tile, the page
> and the picker went and *More* took the fourth place in the 2×2. A count of sessions was
> not telling anyone anything; how long he can hold his head up, or sit, does change, so
> those are timed milestones under More: `milestone/headup` and `milestone/sit`, in seconds.
> The old rows are untouched and `RETIRED_UNIT` keeps them correctable. The rest of this
> section is why it was built as it was.

Promoted out of **More** to a tile of its own. It is logged many times a day, which is
the line this app draws between a tile and the drawer: tiles are for what happens
repeatedly, More is for what happens occasionally and can afford two extra taps.

No schema change — `tummy` was already a type in the contract, already had an amount
picker in minutes, and already had a label. The move is `CAT_OF.tummy` from `'more'` to
`'tummy'`, a catalogue entry, a tile and a colour. Entries logged before the move read
back identically; nothing needs migrating.

Two buttons rather than one. **How long was it** opens the minutes picker; **Just log
it** writes the entry with `value: null`. That second one exists because the alternative
is a guessed number, and a guess in the record is worse than an honest blank — the same
reasoning as §7.3 on sleep. The tile's count says `3 today · 15 min`, where the minutes
are only the timed ones, so an untimed session is visible as a session without inflating
the total.

The colour is a sixth pair, `--play`, checked against WCAG AA in both themes by
`contrast.test.js`, which now walks this screen. A `label` on a sheet item overrides what
its button says and nothing else: the picker's own title still goes into `raw`, which has
to stay the words actually used.

## 7d. "Network first" was not reaching the network

Reported as reloading not picking up a new version. The deploy was fine — the live page
was byte-identical to `main`. The service worker was the problem, and had been since it
was written.

`sw.js` fetched with a plain `fetch(req)`, which goes through the browser's own HTTP
cache. GitHub Pages serves these files with `cache-control: max-age=600`, so for ten
minutes after any load the "network first" branch returned the browser's cached copy
without a single request leaving the phone. It was network-first in intent only.

It now fetches with `cache: 'no-cache'`, which still uses the cache but revalidates every
time: an unchanged file costs a 304, a changed one actually arrives. Offline still falls
back to the cache, unchanged.

**Two things about proving it, both worth keeping.** The first version of the test used
`page.reload()` and passed against the broken worker — Chromium's reload forces
revalidation and hides the HTTP cache entirely. Only a plain navigation, which is what
reopening a home-screen app actually is, reproduces it. And the fix was confirmed by
reverting it and watching the test fail, rather than by watching it pass. A test written
after a fix proves nothing until it has been seen to fail.

Diagnostics now shows `app build`, taken from the page's own `Last-Modified` rather than a
version constant that could drift or be forgotten on a deploy, and says plainly when the
server has a newer one. The question "is this phone actually running your change" was
previously unanswerable from the phone, which is why it took a round trip to find out.

## 7e. The Book tab

> **Superseded 26 Dec 2026.** The form is now folded under the log on the Summary, and the
> tab is his: milestones and growth. See 9d.

A paper book is the source of truth; the app is a copy that needs reconciling against it.
That is a different activity from logging, and it gets its own tab rather than more
buttons on the Log screen.

**The day index is one request.** `data/events/` holds a folder per day, so listing it
gives every day ever written without reading a single entry. Days this phone holds but
has not pushed are folded in, so an unsynced day is not invisible here. A day with nothing
logged at all has no folder and cannot appear — the form below it is the way in, and the
screen says so rather than leaving it to be worked out.

**Any date and time, and only the future refused.** §7a1 argued against a date field on
the daily backdate row, because it widens what a mis-tap can do at 3am for something
needed rarely. That reasoning holds and is why this lives here instead: sitting down with
a notebook is exactly when a date field is right. Beyond "it cannot have happened yet",
nothing is second-guessed — the owner is reading from the record, and the app is not in a
position to know better.

**No new field for provenance.** A transcribed entry is an ordinary entry. It needs no
marker because `msg_id` already carries one: `uid()` encodes the moment it was keyed in,
so a row timestamped three weeks ago with an id from today is visibly a transcription.
Adding a field would have meant touching the contract, `compact.py` and the charts for
something the data already said.

**The kinds offered are generated from `CATS` and `SHEETS`**, not listed again, so the
form cannot drift from the buttons. Adding a category adds it here for free.

## 7f. Either phone can change the other's entries

Each phone writes only its own file, which is what stops a push losing an entry (§2). The
cost was that an entry could only be undone or corrected on the phone that made it — so
sitting with the paper book, half the record was read-only.

Both are now possible, and the rule is untouched: **neither phone ever writes the
other's file.** Undoing her entry writes a row into *his* file carrying her `msg_id`,
marked `deleted`. Her file is left exactly as it was. A correction is the same strike plus
a new row with a fresh id, which is what a correction already was for his own entries.

Two copies of one id therefore exist, in two files. `compact.py` settles them with **a
deleted row always wins**, whatever order the files were read in. That rule is not a
nicety: plain last-wins resolved by filename, so `des.jsonl` sorting before `simon.jsonl`
decided whose undo survived. Undo is one-way in this app, so "deleted wins" is both
order-independent and the only answer that matches what the person did.

In the app the same thing is reconciled on the way in, in both directions:

- A row this phone has struck is not resurrected by the next poll, which correctly still
  finds the original live in her file.
- A strike of hers lands on a row of ours and marks it struck, rather than appearing as a
  second row. No push is forced; our file catches up whenever that day is next written,
  which is enough, because compaction resolves the pair either way.

The set of struck ids is derived from the entries themselves — an own row marked `deleted`
is either our own undo or a marker — so there is no second list to keep in step.

**What this does not weaken.** Nothing is edited in place, and nothing is removed. Her
original survives in her file permanently, with the strike recorded separately and
attributed to whoever made it. The audit trail across two devices is stronger than the
single-device one, not weaker.

## 7g. The Pump tab

What comes out of Mum, counted on its own. Her question is not his: she wants to know
whether today's production is holding up, and what it cost in time.

**It is not a new kind of entry.** The data has kept expressing and feeding apart from the
start — `type: "pump"` against `type: "feed", subtype: "expressed"` — because expressing
80 ml and him drinking 80 ml are two events and adding them double-counts the same milk.
What the tab adds is a view of something already separate, plus the second number that
makes a day comparable.

**Why a tab and not a section of the Log tab.** The person using it is not the person being
woken, and the things it needs under a thumb — a date field, a minutes field, a page of
notes to type up — are exactly the things that should not be near a 3am nappy button. The
same argument that put the Book tab where it is.

**The number beside the volume is his, not hers.** A day's expressed volume on its own
says nothing about supply: an 80 ml day after six hours of latching and an 80 ml day after
none are not the same day. So the figure that sits next to it is **minutes at the breast**,
taken from the breastfeed entries on the Log tab, which already carry them. Nothing extra
is typed for it. A short milk bar under a long breast bar is usually a day he took more
directly, not a day the supply dropped — and that is the reading the chart is drawn for.

Today's volume is also shown against **yesterday** and **the last seven days**, because
"is it holding up" is a comparison and one number cannot answer it. The week is a total
over the days that had anything rather than an average over seven, so the days before she
started do not quietly halve it.

**The total is the sum when there is a split.** Entering left and right used to leave the
total as a third number you typed, with a refusal at save time if the three did not agree.
That was correct and it made her do arithmetic the machine was already doing. Now a side
entry locks the total to left plus right and keeps it in step. There is nothing left to
disagree with, so the refusal is gone. Clearing both sides hands the box back.

**The tab fetches the days it draws.** The chart covers three weeks and the table a
fortnight, but nothing was fetching them. A phone pulls today and yesterday on its poll and
reaches further back only when the Book tab opens a day or the log is scrolled into it — so
a day sitting in the repo, written by the other phone or typed straight into it, simply did
not appear here, silently. Opening the tab now asks for the days behind it, once per visit,
five at a time, and redraws when they land. It reads only: nothing is marked as owing a
push.

The fetch reaches forty days, wider than the twenty-one the chart draws. The chart is a
rolling three weeks because sixty bars do not read on a phone, but the history behind it
should still be on the device: a day that is local costs nothing to open later from the
Book tab, and a day that is not is invisible until something goes and asks for it.

**An untimed breastfeed is flagged, not filled in.** A breastfeed logged without its
minutes makes the day's time at the breast an undercount, which on this tab is not a
cosmetic gap — it is the figure that explains the volume. It still counts as a feed, is
marked with a `*` in the table, and is named on the screen with where to fix it, the same
way an unpaired sleep entry is left visible on the summary.

**The chart's two bars are scaled separately.** Millilitres and minutes share no axis, so
there is no honest single scale for both. Each bar is a share of its own three-week
maximum, which makes the chart answer *which days were out of step* rather than inviting a
reading of ml per minute off the page. It is drawn with divs: a percentage width needs no
axis to be read, and there is no build step to put a chart library into.

### Reading up a page of handwritten notes

> **Removed 26 Dec 2026**, once the notebook had been caught up. Kept here because the rules
> it followed about refusing to guess still apply.

The notebook is the source of truth and it is written in prose, one day to a line. Keying a
month of it into a form on a phone is an hour of tapping nobody will do, so the tab takes a
paste of it. The whole value of this is in what it **refuses** to do, because the
alternative to being strict is a month of wrong numbers nobody notices.

- Volumes are read only from the part **before** the bracket. `40mL (2h after feed, 10mL
  from hand expression)` is one 40 ml session, not 50 and not two.
- A comma inside a bracket is not a session break.
- `5mL x2` is two pumps of 5 ml in that sitting, so 10 ml.
- Several volumes in one session — `65mL + 25mL + 15mL` — are one sitting, summed. Nothing
  is lost: the line goes into `raw` verbatim, and `raw` is kept forever.
- A left/right split in the bracket **is** read into `ml_l`/`ml_r` — she confirmed the pair
  is left then right — but only when it accounts for the whole session: one pair per
  volume, each adding up to its own volume. `65mL + 25mL + 15mL (…, 30/35mL, 10/15mL,
  5/10mL)` is three pumps and three pairs that each close, so the sides total 45 and 60.
  Where the arithmetic does not close — `70mL (…, 25/40mL, 5mL from hand expression)`,
  where 5 ml belongs to no side — no side is recorded at all. A wrong side is worse than
  no side, and the text is kept either way.
- The machine is never written down. She says to take it as the Spectra unless a line says
  otherwise; that is her assertion about her own history rather than a guess by this code,
  so it is applied and then named on the preview.
- `23/41mL` before the bracket could be two readings or one split, so that session is left
  **unread and named on screen** rather than resolved by guesswork.
- A millilitre figure left in the bracket that is neither half of a left/right split nor
  called hand expression — `30/20mL. 60mL after power pumping x2` — is usually a second
  session written inside the first one's bracket. The session that was read is kept and
  the leftover is **named on the preview** for her to decide about. Over the first month
  of real notes this flagged exactly one line, and refused exactly one other.
- Times are hardly ever written down. One stated with am or pm is used; otherwise the day's
  sessions are spread evenly through it and each entry carries `time not recorded` in its
  note. An invented timestamp must never pass for a recorded one.
- A day that already has sessions is **skipped, not added to**. Pasting the same page twice
  is the easiest way to double a month of figures, and it is one tap away.
- Nothing is written until the preview has been shown and the button under it tapped.

Only the structured form sets `ml_l`/`ml_r` and `dur_min`, and the shared free-text parser
in `docs/parser-source.gs` was left alone: it is the source of truth for the Telegram bot
too, and a pump session's two numbers are not something you want to be typing in prose at
the end of a feed.

---

## 7h. Editing after the fact

Three things a record could not do, all of which the paper book can:

**Move to another day.** The correction box took a time and pinned it to the day the entry
already belonged to. That default is right — correcting last night's 23:50 feed at
breakfast must not drag it into today — but it was absolute, so a feed logged on the wrong
day could only be undone and re-entered. The box now has a date, opening on the entry's own
day so the default is unchanged. When it is changed, the strike stays in the old day's file
and the correction goes to the new day's; both are marked dirty and both are pushed, so
neither file loses a row and nothing is edited in place.

**Gain a number it was logged without.** The amount box appeared only on rows that already
carried a value, which is exactly backwards: the row that needs it is the one logged in a
hurry. It now appears for any kind that takes an amount, and the entry picks up that kind's
unit when a number is filled in — otherwise a tummy time given its minutes would have read
`Tummy time 12` with nothing after it.

**Be added in full from the Book tab.** Hand expression and power pumping are chips on the
Pump tab, not tiles, so they were the one kind of entry that could be logged today but
never recorded for a day gone by. The Book form now offers both, and carries the pump's
minutes and side split, refusing a split that does not add up to the total exactly as the
Pump tab does.

None of this weakens the rule that nothing is edited in place. A correction is still a
strike plus a new row, wherever the new row lands.

---

## 7i. iOS

Both phones are iPhones and the app is used from the home screen, so Safari's differences
are not edge cases here — they are the normal case. Every other browser test runs Chromium,
which cannot see any of this.

**The status bar was set to run under the page.** `apple-mobile-web-app-status-bar-style`
was `black-translucent`, which fills the screen edge to edge and forces the clock and
battery white. Against this app's light background that is white on near-white, and the
header sat under it besides. It is now `default`: iOS keeps the status bar to itself and
colours it for the current appearance. The top inset is padded for anyway, so the layout
holds whichever style is in force.

**The safe areas are now testable.** They were written as `env(safe-area-inset-*)` at the
point of use, which is correct and untestable: `env()` cannot be set from a stylesheet or
from a test, so a notch was something only a real iPhone could show you. They are read
through `--sat`/`--sar`/`--sab`/`--sal` instead, and `ios.test.js` sets those to an iPhone
15 Pro's real numbers — 59pt under the clock, 34pt over the home indicator, 59pt either
side in landscape — and measures what gets cut off. That caught the one that had been
missed: the panes had a flat 16px side padding, so in landscape a chart bar or a row of
chips ran under the notch.

**Safari styles form controls whatever the stylesheet says.** A `select` rendered as its
own grey rounded control beside boxes that had been given a 10px radius, and text and
number inputs carried an inset shadow. `-webkit-appearance:none` removes both; the
dropdown chevron is drawn here instead, in two colours so it follows the dark scheme. Date
and time inputs are left with their appearance intact except for the width, because
stripping them breaks the tap-to-open on iOS.

**A tap flashed a grey box.** iOS draws one over anything tappable. Every control here has
its own pressed state, so the flash only added lag on a row of chips;
`-webkit-tap-highlight-color:transparent` removes it, and `:active` states were added to
the chips and tabs that had been relying on it. A long press no longer starts a text
selection or raises the magnifier on a button, which is what `-webkit-touch-callout` and
`user-select` are for.

**A pull at the top of a pane became Safari's pull-to-refresh**, which on a logging app
means losing what you had typed. `overscroll-behavior:contain` on the panes stops the
gesture chaining out to the page.

**What is not verified here.** Playwright's iPhone profiles report zero safe-area insets,
so the real values are simulated rather than observed, and standalone mode — the app
launched from the home screen rather than from Safari — cannot be emulated at all. The
status bar change is reasoned, not measured. Everything else in this section is checked by
`ios.test.js` on WebKit, and each fix was confirmed to fail without it.

---

## 7j. The whole story

Every entry added up: nappies, litres, hours asleep, the longest sleep and when, the
biggest feed, the busiest night, weight gain in grams a day, and which of the two of them
has logged more. It exists for pleasure, not use.

**It is not a tab, and that is the whole design.** A sixth tab would squeeze the five that
matter to about 62px each on a 375px phone and put a novelty where a nappy button should
be. It sits behind a small chip on the Summary tab's first heading row and opens as a second
screen behind that tab, the same way a category opens behind the Log tab. The first
version put it below the fold on the same tab, on the reasoning that it should be looked
for rather than met — which turned out to mean not found at all. On a heading row it is
visible the moment the tab opens, reads as a side door rather than a feature, and is still
nowhere near the Log tab, which is the one that matters at 3am. Tapping Summary while it is
open goes back to the summary, exactly as tapping Log while a category is open goes back
to the tiles. Nothing on the daily screens reads from it, and the browser test checks that
a nappy still logs in three taps with it open.

**It reads the repo on opening, both phones.** The first version offered a button and
totalled whatever the phone happened to hold until you pressed it, which made a lifetime
figure out of one device's recent weeks. A day is only complete once `backfillDay` has
read every device file in it — ours through `absorbOwn`, the other phone's through
`mergeForeign` — so that now runs on its own when the screen opens: one listing for the
day folders, then five days at a time, with the count climbing as it goes. Only days not
already read this session are fetched, so opening it twice costs nothing; the button
forces a fresh pass for when the other phone has logged since.

It reads only. Nothing is marked as owing a push, which the test checks against the live
queue rather than the saved one, because a day marked dirty in memory would be pushed by
the next flush with nothing on disk to show for it. A failed read leaves the note saying
how many days are missing rather than quietly totalling a subset — a lifetime nappy count
short by a week is worse than no count, because a plausible number does not get checked.

**Undone entries are left out**, as everywhere else, and an unpaired sleep is named rather
than quietly dropped — the sleep total says it is an undercount when one exists. The weight
bars are scaled from zero, which flattens the shape of the gain; the gain itself is given
as a number in grams and grams a day underneath, where a truncated axis cannot flatter it.

---

## 7k. What goes into a bottle, and the Bottle that went

**Simeticone and vitamin D are logged on the feed, not beside it.** They are not events of
their own: they go into a bottle he is drinking anyway, and an entry of their own would
make a wind-drop or a vitamin look like a feed in every count that follows. So they are chips on the
Formula and EBM pickers, and on the same row in the Book form and the correction box — a
dose forgotten at the time can be added later without re-keying the feed.

They are a field, `added`, rather than words in `note`. The reasoning is the one that put
`ml_l` and `ml_r` in fields: "how many feeds had simeticone in them" is a question worth
being able to answer, and a category kept as prose is a month of regular expressions.
Both can go into one bottle, so it is not a subtype, and the pair is joined alphabetically
so that tapping them in either order spells the same thing — the same order-independence
`compact.py` needs when it resolves a struck row.

A breastfeed cannot take one. There is nothing to stir it into, and the picker used most
often should not grow a row that never applies to it.

**BioGaia came off that picker, and then came out of the app.** It left the pickers first
because it was given at bath time rather than in a bottle, and became an entry of its own,
`med/biogaia`, with a button under **More** and a prompt after a bath. It is now not given
at all, so the button, the prompt and the daily card are gone too.

The read-back machinery went too, which is a departure from how `feed/bottle` was handled
and worth saying why. That rule exists because retiring a button must not make real rows
unreadable. Here there are no real rows: the data repo was searched for `biogaia`, in
`subtype` and in `added`, and holds none — it was never given with a feed, and the button
and the bath prompt existed for a matter of hours. So `isBiogaia()`, the lifetime counter
and the whole-story line were counting something that does not exist, and no screen says
the word any more.

Two dictionary entries stay: `med/biogaia` in `LABELS` and `biogaia` in `ADD_LABEL`. They
show nothing on their own. They matter only if a row turns up — the other phone could in
principle hold one that was never pushed — and then it reads `BioGaia` rather than
`biogaia`. They also supply the title of the `BioGaia in feeds` card, which keeps its
longer name because a bare `BioGaia` would read as a dose given today rather than one
stirred into a bottle months ago. Reverting either entry fails four logic assertions and
one browser assertion, so the cost of keeping them is twenty characters and the cost of
losing them is a row nobody can read.

**Two pieces of machinery went with the reminder, and one did not.** The toast had grown a
third shape — a button that does something other than undo, lingering nine seconds rather
than five because it was asking for a decision rather than offering to take one back.
Nothing asks any more, so that shape is gone rather than left behind for someone to find
and wonder about.

`isBath()` stayed. It was written for the reminder and was orphaned by its removal, but the
home screen's "Last bath" and the lifetime bath count each had the same test written out by
hand, and the hand-written one on the home screen was subtly wrong: it looked for the newest
`hygiene/bath` and only fell back to the retired Telegram bot's bare `bath` rows if there
were none at all, so a bot-era bath logged later lost to an earlier app-era one. Both
callers now use the one predicate. Not a live bug — the bot has been off for months, so
every `bath` row is older than every `hygiene/bath` row — but two copies of a rule drift,
and this pair already had.

> **Vitamin D came off the picker on 24 Dec 2026**, because it is not given in milk any
> more. `ADD_DAILY` is empty as a result, so nothing on the Summary asks for a daily dose.
> The feeds that carried it still say so and still count. The paragraphs below describe how
> it worked and how the next daily addition would.

**Vitamin D went onto the picker BioGaia came off.** It is given in a bottle, so it is an
addition and not an entry: same field, same chips, same counter. What is different is what
an empty day means. Simeticone is given when he is windy, so a day with none is an ordinary
day and its card does not appear. Vitamin D is given once a day whatever happens, so a day
with none is a missed dose — its card is there from midnight, amber, reading "not yet", and
goes to a count once a feed carries it. The BioGaia card worked the same way while BioGaia
was still being given; `ADD_DAILY` is the one-line list of which additions behave that way,
so the next one is a key rather than a branch.

Every key in `ADD_DAILY` has to be something the pickers still offer. A daily card for a
retired option would ask for a dose with no chip to log it on, and the logic test asserts
the two lists agree.

**Counting them is one function, used three times.** `dosesIn()` serves the day's figures,
the seven-day table and the whole-story screen, so the three cannot disagree about what a
dose is: one feed that carried it, counted once, whatever volume it was. A feed carrying
both counts once for each. An undone feed takes its dose with it, because every count here
runs off `live()`.

**A retired option has to survive a correction, not just a count.** `addsJoin()` first
filtered its output through `ADDS`, the list the chips are drawn from. That was harmless
while the only caller was the picker, which cannot set a key it does not offer. Fix is a
second caller, and it builds its set from the row being corrected: so a feed logged back
when BioGaia was offered would lose it the moment anyone fixed the volume — no mark, no
record of the change, exactly what the rest of this design goes out of its way to avoid.
It now joins whatever the set holds. The chips still only ever offer the current list, and
a chip for something no longer offered simply never appears, so a dose already on a row is
carried through a correction untouched rather than re-ticked by hand.

**The seven-day table takes a column per addition**, and only for one the week actually
had: the question a column answers is whether a day differs from the one before it, and a
column of dashes for something the family has stopped using is clutter that never leaves.
The columns are built off `ADDS` rather than named one at a time, so the table cannot end
up a version behind the pickers — the first version of this hard-coded `.simeticone` and
would have shown nothing for vitamin D.

**Adding the eighth column broke the table, silently.** `.wrap` has `overflow-x: auto`, so
an overflowing table does not push the page sideways — it just scrolls inside its box, and
a column off the right edge looks like no column at all. Seven columns already overflowed a
375px phone by 2px, which nothing had caught because nothing measured it; eight overflowed a
390px phone by 25px.

Almost all of it was one word. The first column was `white-space: nowrap`, so every row had
to be wide enough for "11 Nov · today" — 105px of a 288px table, more than the two dose
columns put together. Letting that column wrap puts "today" under the date instead of beside
it, which costs one row a second line and gives back 45px. Dropping the cell padding from
6px to 5px gives back another 16px. Both are load-bearing: `doses.test.js` seeds a day that
is widest in every column at once — a four-figure millilitre total, two-figure feed and
nappy counts, a sleep total in double-figure hours — and asserts nothing scrolls at 375px
or 390px. Reverting either makes it fail. A 320px phone (the first iPhone SE) still scrolls,
which is what `.wrap` is for and is a reasonable place to stop.

**Nothing here states a daily maximum.** That is a fact about a particular product — which
simeticone, what strength — not a fact about this record. An app inventing a threshold and
colouring a number red against it would be worse than showing the number plainly, which is
what a physician asked for.

**The Bottle button is gone.** Every bottle he drinks is either formula or expressed milk,
so Bottle only ever asked a question the next two buttons already answer, and a row saying
`bottle` tells you less than one saying which. Breast now takes the full width it earns —
it outnumbers everything else on this record several times over — with Formula and EBM
beneath it.

**`feed/bottle` is not gone.** It is still labelled, still described and still correctable,
and the rows logged under it are real. Removing a button is not removing a kind of row. The
shared free-text parser also still files a bare `60ml` as `feed/bottle`; that is left
alone, because `docs/parser-source.gs` is its source of truth and the older Telegram bot
reads the same file. What changed is the suggestion line on the Feed screen, which no
longer offers a bare `60ml` as an example.

---

## 7l. What the daily summary counts

Two figures on that screen were wrong in ways nobody would have noticed from reading the
code, and both were found by seeding a day and looking at it.

**The night counted as nothing.** Both summaries built a day by filtering rows to that day
and handing them to `sleepIntervals()`. That works for a nap. It does not work for the
night: a sleep from 23:10 to 05:40 is a start with no end on the first day and an end with
no start on the second, so it fell into `unpaired` on both. The longest sleep of the day —
the one a parent actually wants the number for — counted as **zero on both days**, and both
days were marked `*`, which on that screen means *an entry was missed, so this total is an
undercount*. Perfect logging was reported as a data gap.

`sleepOnDay(day, allRows)` pairs over the whole record and then clips each pair to the day:
a night from 23:10 to 05:40 gives 50 minutes to the first day and 5h 40m to the second.
Each day gets the sleep that happened in it, and the two still add to the night. `longest`
is the longest stretch *within* the day rather than the whole sleep, because a sub-figure
larger than the total above it reads as a mistake. `unpaired` now means only what it has
always claimed to mean — an entry that was missed — and is reported against the day the
orphan is on, so `*` appears only where something is genuinely absent.

The day boundary is Singapore midnight, from a fixed `+08:00`. That is exact rather than
approximate: Singapore has no daylight saving and has not changed offset since 1982, which
is the same assumption `isoSG` already writes into every row.

**One `ml` column hid the question.** The summaries added every millilitre he drank into a
single figure. But a bottle of her milk and a bottle of formula are different facts: one is
what she managed to express, the other is what had to be made up, and the relationship
between them is the whole reason the Pump tab exists. `milkOf()` splits them — `ebm`,
`formula`, and `other` — and the Summary shows a card each and the seven-day table a column
each.

Both cards appear whenever there was any milk at all, including the one that is zero. A
card that simply vanishes cannot tell you whether he had no formula or whether nobody
logged it, and "no formula today" is often the thing you are looking for.

`other` is the retired `feed/bottle` button: milk of a kind nobody recorded. It is counted
on its own, named on its own card and marked with a `?` in the table, and never folded into
either real column — guessing which it was would be inventing a fact the row does not carry.
Breast minutes stay out of every volume, because minutes are not millilitres.

**Two numbers about the same milk now sit on one screen**, so they say which is which. The
`EBM` card reads *ml he drank*; the `Mum expressed` card reads *ml she expressed*. Unlabelled
they would read as the same measurement reported twice, which is the error the standing rule
against adding expressing to a feed exists to prevent.

**The ninth column cost a measurement.** Splitting `ml` in two took the table from eight
columns to nine, and it scrolls inside `.wrap` rather than pushing the page, so an overflow
is invisible. Dropping the cell padding from 5px to 4px bought the room: nine columns now
fit a 375, 390, 393 or 430 point phone, and a 360 or 320 point one scrolls as before. A
further eight pixels were available by heading the nappy column `Poo` instead of `Dirty`,
and were deliberately left on the table — the card on the same screen reads **Dirty**, and
one thing under two names reads as two measures.

The first version of that width test seeded four-figure daily volumes. No infant drinks a
litre of each in a day, so the test was demanding a width no real day could ever ask for.
It now seeds three-figure volumes on both columns, a dozen feeds and nappies, and a night
in double-figure hours: the widest a day can actually be.

## 7m. What the home screen's cards answer

*Last wet* and *Last bath* are gone from the home screen. Neither earned a card.

A card there answers one question: *how long since?* That is worth a glance for a feed,
because the gap drives the next one, and for a poop, because a long gap is the thing you
want to notice. A wet nappy happens every couple of hours all day, so "2h ago" is the same
answer every time you look — it carries no information you did not already have. A bath is
a fixed part of the evening: you know whether it has happened because you were there.

The rows are untouched. Both are still logged by the same buttons, still counted on the
Summary — *Wet* has a card and a column — and still in the archive. What was removed is a
readout, not an entry, which is the same distinction that kept `feed/bottle` readable after
its button went.

The gain is vertical. Four cards pushed the logging tiles down the page; with two, every
tile and **More** fit the first screen of a small phone without scrolling. That matters more
than it sounds: tapping a category is the thing this app is for, and a screen you have to
scroll before you can log is a screen that loses entries at 3am. It is the same argument
that kept *which breast comes next* on the Last feed line rather than giving it a card.

`isBath()` outlived the card. It was written for the BioGaia reminder, shared with the
*Last bath* card, and both are now gone — but the lifetime bath count on the whole-story
screen still uses it, and a bath counted by only one of its two spellings (`hygiene/bath`
from the app, a bare `bath` from the retired Telegram bot) would be a silent undercount of
the archive. So it stays named and tested rather than being spelled out by hand at its one
remaining call site.

**A note on `lastOf()`.** It returns the last row in the array that matches, not the row
with the greatest timestamp. That is correct only because every path that writes `entries`
— `add`, undo, `absorbOwn`, `mergeForeign` — sorts by `ms` before saving, so what comes back
out of storage is always in time order. The invariant is not enforced at the point of use.
A seeded test that wrote unsorted rows straight into `localStorage` made the home screen
read **53h ago** for a feed logged ninety minutes earlier, in alarm amber. Nothing in the
app can produce that today; if a future write path appends without sorting, this is where it
will show up, and it will look like a data problem rather than an ordering one.

## 7n. A nappy is logged by how much came out

Wet / Dirty / Both asked two questions in one tap — was it wet, was it dirty — and one of
them had quietly stopped being worth asking. At this age every nappy is wet. "Wet" was
news about nothing, and *Both* existed only to let you answer two questions at once when
the answer to one of them was always yes.

The three buttons are now the three answers to one question: **No poop**, **Small poop**,
**Big poop** — `nappy/none`, `nappy/small`, `nappy/big`. It is the same number of taps and
it carries information that changes day to day.

**The old subtypes are retired, not deleted.** `wet`, `dirty` and `both` are still in the
archive, still labelled, still correctable, and still counted — as nappy changes, and as
poops where they had poop. The same rule that kept `feed/bottle` readable after its button
went. They also still arrive: the free-text parser is shared with the retired Telegram bot
and produces exactly those three words, which is why the Nappies page's free-text hint
still read `pee · poo · both` until that box moved to More. The hint says what the parser can do, not what the buttons
offer, because a hint that promised `small poop` would be promising something that does
not work.

**A retired poop has no size, and is not given one.** `pooSize()` returns `''` for `dirty`
and `both`. The day's card says `1 not sized` beside `2 small · 1 big`; the week table
marks the day with a `?`. A day whose poops were *all* logged before the buttons asked
reads as the count and the mark — `2?` — rather than `0/0?`. The difference matters: a
zero in the small column asserts that somebody looked and said "not small", and nobody
did. This is the same rule as the notes reader's `time not recorded`, applied to a field
that did not exist when the row was written.

**Four hand-written copies became one predicate.** The wet/dirty test was spelled out
separately in the home screen's *Last poop*, the day's cards, the week table and the
lifetime count. That is exactly the shape that left the bath test right in three places
and wrong in one. `isPoo()` is now the single answer, and `nappiesOf()` the single counter
for a set of rows — the same arrangement as `dosesIn()` and `milkOf()`.

**The screens changed with it.** *Wet* and *Dirty* cards became **Nappies** (changes) and
**Poops** (how many, and what sizes). The Poops card goes amber on a day with none,
because a day without a poop is a thing to notice; the *Wet* card it replaces never needed
that, which is part of why it is gone. The seven-day table's two columns became **Nappy**
and **Poo**, keeping the column count at nine — the table still fits a 375, 390, 393 or
430 point phone, measured, with 360 and 320 scrolling as before.

The lifetime card on the whole-story screen lost its `4 wet · 3 dirty` sub-line and reads
`3 with poop`. There is no lifetime wet figure any more, because there is nothing left
that records wetness.

**What the tests tap.** Eight browser tests logged a nappy by finding a button whose text
matched `/^wet/i`. None of them is about wetness — they are about sync, midnight, 409
retries and tap counts — and all eight broke the moment the button was renamed. They now
click `[data-ev="nappy:none"]`, which says what it means and survives the next rename.

### Last nappy came back, and it is not the card that left

*Last wet* was removed because every nappy was wet, so "2h ago" was the same answer every
time you looked. That stopped being true the moment nappies were logged by how much came
out: `Last poop` now moves only when there was poop in one, and nothing on the screen
answered *when was he last changed at all*.

The gap showed up from outside. A Home Assistant sensor polling the same archive reads the
last nappy of any kind; the app read only the poops. Same label, same data, two numbers.
Adding the card closes that, and the two surfaces now share one definition.

They are genuinely two questions — *should I change him* and *when did he last go* — so
they get two cards rather than one clever one. Each sub-line names what the nappy was
(*No poop · 11:40* beside *big · 09:00*), so a reader who notices the times differ can see
why without being told. `Last nappy` goes amber after six hours: six hours without a change
is worth a second look, and if he was changed and nobody logged it, that is worth noticing
too. `Last poop` keeps its thirty.

A poop logged under the retired buttons has no size, and the card says `size not recorded`
rather than defaulting to one — the same rule the Summary card and the week table follow.
Reverting that fallback to "small" fails a browser assertion, which is the point of it.

## 7o. The Summary tab took three seconds, and nothing was broken

She said the app felt slow on her iPhone. It was: at two thousand entries the Summary tab
took **2,797 ms** to draw on WebKit, and the Log tab 423 ms. Every figure on both screens
was correct. Every test passed. The whole suite — logic, compaction, seventeen browser
files covering layout, colour, contrast, safe areas and the GitHub calls — had nothing to
say about it, because none of them owns a stopwatch.

The first guess was wrong, which is worth recording. `sleepOnDay()` pairs sleeps over the
*whole* record and the week table calls it once per day, so seven full-record passes per
render looked like the obvious culprit. Measured, it was **0.1 ms**. The honest lesson is
the one this file keeps relearning: measure the thing before changing it.

The cause was `sgParts()` building a **new `Intl.DateTimeFormat` on every call**. `daySG()`
goes through it, and `daySG()` is called once per row inside the twenty-one full-record
filters the seven-day table runs — counted directly in the browser, **46,009 formatter
constructions to draw one screen**. Constructing one of those is expensive; using one is
not. It also scaled with the archive, so it had been getting a little worse every day
since October and would have kept going.

Two changes, both small:

- **The formatter is built once** and kept. Same locale, same options, same output; lazy
  rather than at load because `TZ` has to exist first. 2,797 ms → 171 ms.
- **`daySG()` caches its answer on the row's `ms`.** A row's timestamp never changes, so
  the day it falls in never changes either, and the twenty-one passes stop re-deriving
  dates they derived moments earlier. 171 ms → 11 ms. The cache is capped and dropped
  whole rather than evicted entry by entry, because `daySG(Date.now())` is also called
  with a fresh value every render and would otherwise grow it forever.

Together, at her archive's size: **2,797 ms → 11 ms**, and it now barely grows — 16 ms at
four thousand entries, where before it was 5,429 ms.

**The test counts rather than times.** `perf.test.js` patches `Intl.DateTimeFormat` and
`formatToParts` and counts how many of each one render needs: a handful, against tens of
thousands. That is deterministic, so it can be tight. A wall-clock assertion loose enough
not to be flaky on a slow runner (600 ms) would not have caught the second half of this at
all — disabling just the day cache renders in about 200 ms, well inside any sane threshold,
while doing 46,009 date conversions. The timing check is kept, but only as a backstop.

## 8. Privacy

- **Public repo: the app only.** No data, ever.
- **Private repo: all of his data.**
- The permission covering routine caregiving logs — sleep, feeds, nappies, weight and
  length, milestones — is permission to keep them in a *private* repo. It does not
  extend to publishing them. Clinical records (hospital reports, lab or imaging results,
  diagnoses, anything from a doctor) are not covered at all and need asking each time.
- Never log entry content to a console or a workflow log. Counts and types, not values.
- The app sends data to GitHub and nowhere else. No analytics, no third-party scripts;
  the only external request is to `api.github.com`. The one other network dependency is
  Google Fonts for the typeface, which loads no data and can be dropped for a system
  font stack if even that is unwanted.

---

## 9. Tests

`node test/logic.test.js` — reads the script straight out of
`index.html` under a stubbed DOM and checks: the parser's original 21 cases, the
consuming-keyword trap, that every catalogue button maps to a real label and category,
writing and undo, the export schema against the committed archive, Singapore time and
the day boundary, both forms of backdating, sleep pairing with a deliberate gap, and the
two-phone merge (including that re-pulling today does not clobber the other phone's
earlier days). All pass. Run it after any edit.

`node test/browser/*.test.js` — optional, needs Playwright and Chromium. These render
the real page at five phone sizes and drive it against a stubbed `api.github.com`.
See `test/browser/README.md`.

**This section used to list four things no browser had checked. Three of them were
broken.** Written up here because the lesson generalises: logic tests cannot catch any
of it.

- The page had **no doctype, no charset and no viewport meta**. A phone laid it out at a
  virtual 980px and scaled it down — text about 5px tall, unusable without pinch-zoom.
  It had been designed for a phone throughout; it just never said so to the browser. The
  stylesheet's `env(safe-area-inset-*)` rules were dead for the same reason: they only
  resolve with `viewport-fit=cover`.
- **A phone with nothing to push never read the other phone back.** `pullToday` ran only
  on a manual sync, and the Sync now button is hidden whenever everything is saved — so
  there was no way to ask for it either. If one parent did the night feeds, the other
  opened the app and saw none of them. `flush` now reads back regardless, throttled.
- **A push could silently destroy the other phone's entries.** A push rewrites the
  device's file whole; if that file held rows this browser had not seen, they were gone.
  Two ways in: a cleared browser, or — the dangerous one — both phones given the same
  device name. `absorbOwn` now takes unknown rows into the local copy first and pushes
  the union. See §2.
- Text fields were under 16px, which makes iOS Safari zoom the page in on focus and
  never zoom back out; tap targets were under the published 44px floor; twelve bits of
  secondary text were below WCAG AA, worst at 2.75:1. All fixed.

Now verified in Chromium: the cross-origin PUT and its exact shape, headers, base64
round trip (including non-ASCII), the 409 retry, an entry surviving a failed push and
recovering, the two-phone read-back, that nothing is requested from any host but
`api.github.com`, and that Diagnostics shows the error without leaking entry content.

A second pass, with a day of entries seeded before each render — an empty app hides most
of its own UI, which is why the first pass missed all of these:

- **The selected chip on every amount sheet rendered at about 1.1:1 — invisible.**
  `.sheet-row .chip` and `.chip[aria-pressed="true"]` have equal specificity and the
  first came later, so it overrode the pressed background while leaving the pressed text
  colour. The selected amount and the selected side are the two things you must be able
  to read before tapping Save. Fixed with a `:not()` so the pressed state wins whatever
  the order.
- **`--ink-faint` failed AA on all five category tints** (4.12–4.42:1). It had been
  checked against the plain backgrounds only.
- **The undo `×` was 24×34px** — under the tap floor, and destructive.
- **The other phone's rows carried an `×` that could only refuse**, because that file is
  not ours to write.
- **`toast()` was not a toast.** It set `lastErr`, which painted the sync strip red and
  said "sync failed" — so being told you cannot undo the other phone's entry looked like
  a network fault. It is a real toast now, and errors still go to `lastErr`.

A third pass, after the app was first set up on a second phone and said it was not
connected:

- **The token was the one field that did not save.** Config was written only when "Save
  and test" was tapped; a `change` listener would not have helped either, because
  `change` fires on blur and the token is the last box on the page, so it never blurred.
  Everything else was kept, which is the worst version of the bug: five boxes correctly
  filled in and the app insisting it is not connected. Now saved on `input`, and the
  tidying of the device name and repo happens only on blur so it does not fight the
  typist.
- **A successful "Save and test" produced no sign at all.** The strip hides itself when
  everything is fine, so success and failure looked identical. It now says so, and names
  the file this phone writes.
- **Two phones on one device name were invisible.** Each skips the file named after
  itself, so neither sees the other — while `absorbOwn` quietly keeps both sets of rows.
  Diagnostics now names it when it sees entries by someone else in this device's own
  file.
- **The test stub was more permissive than GitHub**, accepting a PUT to an existing file
  with no `sha`. The real API returns 422. The overwrite protection therefore was not
  being exercised on the path that actually triggers it. Worth remembering when writing
  any stub: a lenient one hides the behaviour you are trying to test.

A fourth pass, while adding the sharing above:

- **A skip-if-unchanged check written the wrong way round skipped everything.** The poll
  compared `seenShas[path] !== f.sha` to decide whether to download a file. Against a
  listing with no shas that is `undefined !== undefined`, which is false, so every file
  was skipped forever and no entry from the other phone ever arrived. Real GitHub does
  send shas, so this would have worked in production and failed silently anywhere that
  did not — including the test stub, which is what caught it. Written now as "skip only
  when we positively know it has not moved": a wasted request costs nothing, a missed
  entry costs the night.

A fifth pass, from the first real two-phone setup. The repo is the thing to read first:
one commit per push, carrying the device name in its message, and one file per phone. That
answered in two requests what the symptoms could not — one commit, one device, so the
second phone had never written at all, and there was nothing to merge rather than a merge
going wrong.

- **The iPhone home-screen app has its own storage, separate from Safari.** Set up in
  Safari, add to the home screen, and the home-screen copy opens empty: no token, and
  none of the entries you watched arrive. It reads as the app forgetting everything, or
  as the other parent's entries vanishing. §5 had this the right way round for eviction
  but never drew out that the two are different jars from the start. The app now detects
  which it is running as and says so, because "Not connected" sends you hunting for a
  token you already pasted.
- **And the setup link could not reach the installed app at all.** Tapping a link on iOS
  opens Safari, and a home-screen app has no address bar, so "open the link from the
  home-screen app" — which is what the README said — was not a thing anyone could do. The
  Setup tab now takes a pasted link, which is the only route in. The advice was wrong for
  a week before anyone tried it on an iPhone, which is the §9 lesson again: a browser is
  the only thing that can catch this, and the right browser is the one in your pocket.
- **`sender` falls back to `me` when the name box is empty**, so every row in the first
  real day reads `me` and you cannot tell who logged what. Harmless to the data and
  recorded here because it looks like a bug.

Still **not** verified, and only a real device can:

- **Safari specifically.** Everything above was checked in Chromium. The viewport,
  16px-field and safe-area fixes are all aimed at Safari behaviour, so they are the
  likeliest place for a surprise.
- **A genuinely live write to GitHub.** The API was stubbed. The request the app builds
  is checked against the documented contract, but no real token was used.
- **iOS storage survival for an installed web app** (§5). Queue an entry offline, leave
  it a week, check it survived.
- **Two devices actually racing.** The 409 path is exercised by a stub that returns 409
  on demand, which is not the same as two phones pushing in the same second.

---

## 9a. One-tap shortcuts on the home screen

Four entries made up most of the tapping, and each took two to four taps: 120 ml of EBM, a
nappy with no poop, awake, asleep. They now sit in one row above the tiles (`QUICK`).

The amount is fixed at 120 because a shortcut that asks is not a shortcut. The alternative
was to repeat the last EBM volume, and it was not taken: the button would then change what
it does from one feed to the next, and a button you must read is slower and easier to get
wrong in the dark than one that never moves.

Two risks come with removing the picker, and each has a guard. A thumb that bounces would
log two bottles, so a repeat on the same button inside 1.5 seconds is ignored. And a time
armed on a category page would silently carry over, so the shortcut passes its own time.

## 9b. The growth charts

Weight came first and height the same day, on one screen with a switch (`GROWTHS`). A third,
such as head circumference (page 48 of the booklet), is another table and another entry there.

Behind Summary, Growth, on a screen of its own like the whole story, because it is looked at
after a weighing and not every day. It reuses `statsLoadAll()`: a chart drawn from only the
days one phone holds would silently miss the birth weight and the other parent's weighings.

**Why the booklet and not WHO.** He asked for Singapore, and it is the chart the clinic plots
on. The booklet gives only a drawing, but the PDF draws each line as straight segments with a
corner at every month, so the figures are exact to the drawing. The 2014 and Dec 2025 editions
were both measured and agree to a gram. The data is from 2000; that is the booklet's own
choice, still in print, and the screen says so.

## 9c. His age, and the milestones

The age sits in the header because that is the one thing on every tab. A phone set up lately
does not hold the birth weight it is counted from, so `findBirth()` reads the repo's first two
day folders, once, and only when there is no date of birth.

**Why the booklet's list and not the SGH one in the data repo.** That note
(`research/2026-09-18-baby-milestones-reference.md`) says itself that the booklet wins, and
that its author could not get hold of it. The two differ: head lifting is 2 to 4 months there
and 1 month in the booklet. One list with one meaning of an age beats two mixed. The cost is
that the booklet prints only the late end (9 in 10), never when a skill usually starts, and
the screen says so. The one line that is from the SGH note is the any-age warning: losing a
skill, or favouring one side.

**A tick is an ordinary row**, `milestone/<key>`, filed on the day it was first seen. So it
syncs, undoes and survives like the rest, and needs no new field. No time is known for a past
day, so it goes in at noon with `time not recorded`; an unknown day goes in now with a note,
and reads "by" that date. A timed `sit` or `headup` ticks nothing: twenty seconds with a hand
behind him is not the booklet's "sits alone", and the row does not say which it was.

## 9d. The clean-up of 26 Dec 2026

The record itself was used to decide: what had a button and no entries behind it.

- **Gone as buttons, kept as rows:** the six washing buttons, Unsettled, Expressed on the Feed
  page, and *how* she pumped (hand, power). `LABELS`, `CAT_OF` and `RETIRED_UNIT` still cover
  them all, so old rows read, count and can be corrected.
- **The notes reader is gone.** The free-text box is on More only. It is the same parser.
- **The Book became Baby.** The form was used about once a fortnight and milestones were three
  taps away, so they changed places.
- **Two figures were wrong.** Nappies per day divided by every day since birth, though only
  poops were logged for the first two months. The sleep line set hours logged against days on
  record. Both now use only days on which everything was logged, and say how many. `nappy/none`
  is what marks the change for nappies.
- **A nap in progress is not a missed entry.** `sleepIntervals()` returns it as `ongoing` for
  up to 14 hours. It used to be reported as unpaired, so the Summary claimed a gap every time
  he was asleep.
- **Time since the last pump is worked out, never stored.** It used to be typed on every
  session. Stored words would go stale when an earlier entry was corrected.
- **The Formula and EBM pickers step by 5**, because 125 ml could not be reached by 10s.

## 10. If you are changing it

- `CATS` at the top of the script defines the categories and every button. `SHEETS`
  defines the amount pickers and their presets. `LABELS` and `CAT_OF` must gain an entry
  for any new type or subtype — the test suite fails if they do not, which is the point.
- Diagnostics on the Setup tab shows the last error verbatim, what is unsaved, and the
  exact path being written. Keep it. The bot's equivalent — posting `Commit FAILED` into
  the chat — was how a broken trigger got noticed. **Never swallow a write error.**
- Keep it one HTML file with no build step. It is about 1,650 lines including the parser,
  which is the right size for this.
- Deployment instructions are written for someone who does not know the tooling:
  numbered, in order, saying what each step is for and what "it worked" looks like.
  Match that standard.

## Bottom line

Four categories, buttons inside, each phone writing its own file so the two never clash,
and a Python script to fold those into the archive when asked. The app is built and
tested; what remains is to deploy it to a public repo's Pages, install it on both phones,
and confirm on real devices the four things in §9 that only a browser can prove.
