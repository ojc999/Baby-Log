# Standing instructions for Claude

This repo is one app: a web page that logs a baby's day into a separate, private data
repo. The owner is a public-health physician with limited coding experience. Explain a
non-obvious choice; skip the tutorial for obvious ones.

Read `docs/background.md` before changing anything. It explains why the architecture is
what it is, and lists decisions that look arbitrary and are not.

## Never

- **Never put his data in this repo.** This repo is likely public and its GitHub Pages
  site is public regardless. Code, tests, synthetic examples only. No real entries, no
  timestamps from the real archive, no real names.
- **Never log entry content** to a console, a workflow log, or an error message. Counts
  and types, not values.
- **Never swallow a write error.** Surface it verbatim in Diagnostics and keep the entry
  queued. The predecessor to this app posted `Commit FAILED` into a chat, deliberately —
  that is how a silent breakage got noticed.
- **Never let one bad day hold up the rest of the sync.** `flush()` sends the newest day
  first and `pushDay()` retries, re-reading the file before each retry. A day stops being
  owed only when the repo holds exactly what `jsonlFor()` gives now, because an entry can be
  tapped in while a push is in the air. `sync.test.js` covers all of it.
- **Never bring a past day back as foreign if it is this device's own file.** `jsonlFor()`
  exports own rows only, so a backfilled day marked foreign would be dropped the moment
  anything wrote to that day. Backfill uses `absorbOwn` for this device's own file.
- **Never overwrite a row this device has not seen.** A push rewrites a day's file whole,
  which is only safe while our copy is a superset of the remote one. `absorbOwn` takes in
  anything unknown first. Removing that check loses the other parent's night feeds.
- **Never write the other device's file.** One writer per file is the rule that makes a
  whole-file push safe. Either phone may now strike out the other's entries, and that is
  done by writing a `deleted` row carrying the other's `msg_id` into *our own* file —
  `supersede()`. Her file is left exactly as it was. Rewriting it from our copy would
  destroy any row of hers we had not pulled, which is the one failure this design exists
  to prevent.
- **Never resolve two copies of a `msg_id` by order.** The phones can now both hold a row
  with the same id — hers live, his struck. `compact.py` settles it with "a deleted row
  always wins", which is order-independent. Plain last-wins resolved it by filename, so
  whose undo survived depended on what the devices were called.
- **Never silently repair data.** An unpaired sleep entry is a missed message and must
  stay visible as a gap, named on the screen, not quietly paired with the next event.
  A breastfeed logged without its minutes is the same thing: it still counts as a feed,
  it is marked with a `*`, and the screen says the day's time at the breast is an
  undercount. That figure is load-bearing on the Pump tab — it is what explains a low
  expressing day — so guessing at it would make wrong the comparison the tab exists for.
- **Never invent a number the record does not have.** An unrecorded left/right split, time or
  size stays empty and is named on the screen. A wrong side is worse than no side.
- **Never average days that were not fully logged.** Nappies a day counts from the day after
  the first `nappy/none`, because only poops were logged before that. Sleep averages leave
  out today and any day with an unpaired entry. Every average names how many days it used.
- **Never store the time since the last pump or latch.** `sinceWords()` works it out from the
  rows each time, so it follows a correction. Words in a note would not.
- **Never total a subset without saying so.** The whole-story screen adds up what this
  phone holds, which is not what the repo holds. It names the days it counted, says how
  many more are in the repo, and offers to fetch them. A lifetime total that is quietly
  short by a week of nappies is worse than no total, because nobody checks a number that
  looks plausible.
- **Never add expressing to a feed.** `pump` is what came out of her; `feed/expressed` is
  what he drank. Summing them counts the same milk twice. The Pump tab's figures and the
  Log tab's figures are drawn from the two separately, and must stay that way. Both now
  appear on the Summary — `EBM` and `Mum expressed` — so their subtitles say *ml he drank*
  and *ml she expressed*. Two bare millilitre figures about the same milk, side by side
  and unlabelled, is the mistake this rule exists to prevent.
- **Never total a day's milk as one number.** `milkOf()` splits what he drank into `ebm`,
  `formula` and `other`, because what she managed to express and what had to be made up
  are different facts — a single `ml` figure hides exactly the comparison the Pump tab
  exists for. `other` is the retired `feed/bottle`: milk of a kind nobody recorded. It is
  named on screen (a card, and a `?` in the table) and never folded into either real
  column, because guessing which it was would be inventing a fact the row does not carry.
  Breast minutes stay out of all of them: minutes are not millilitres.
- **Never hand a day's rows to `sleepIntervals()` and call the result that day's sleep.**
  A sleep from 23:10 to 05:40 is then a start with no end on one day and an end with no
  start on the next, so the longest sleep of the day — the whole night — counted as
  nothing on **both** days, and both were marked `*` as having a missed entry. Perfect
  logging read as a data gap, and the figure a parent most wants was the one always
  missing. `sleepOnDay(day, allRows)` pairs over the whole record and clips to the day, so
  the night is split between the two days it covers and `*` means only what it says.
- **Never delete an entry.** Undo marks `type: "deleted"` and keeps the row. A correction
  is the same thing twice over: mark the original `deleted`, write a new entry. Never
  edit a row in place, however much easier it looks. Undoing the *other* phone's entry
  adds a row rather than changing one, so the original survives in her file untouched —
  the audit trail is stronger across devices, not weaker.
  The one exception is **Setup → Clear this phone**, which empties the whole device on
  purpose. It exists so a scratch dataset does not become the first week of a child's
  record, it is two taps and named plainly, and it touches only this browser — never the
  repo, where history keeps everything anyway. Do not reuse it for anything narrower: if
  a single entry is wrong, that is what Fix and undo are for.
- **Never rename or repurpose a field** in the data contract. Add one if you must.
- **Never widen the seven-day table without measuring it.** It is eight columns at its
  widest and `.wrap` scrolls sideways, so an overflow is silent — the page looks fine and
  a column is simply off the edge. Two things buy the room it has: the first column wraps,
  so the `today` marker sits under the date rather than beside it, and the cell padding is
  `4px`. Both are load-bearing; `doses.test.js` seeds a day that is widest in every column
  at once and asserts nothing scrolls at 375, 390, 393 or 430px. **Seed a day that is
  physiologically possible** — an earlier version seeded four-figure daily volumes, which
  no infant drinks, and so demanded a width no real day would ever need. 360px (the
  discontinued mini) and 320px (the first SE) scroll the table, which is what `.wrap` is
  for. Eight more pixels are available by heading the nappy column `Poo` instead of
  `Dirty`; they were deliberately not taken, because the card on the same screen reads
  **Dirty** and two words for one thing reads as two different measures.
- **Never leave a page's prose naming an option the pickers no longer offer.** The Feed
  page read `Simeticone and BioGaia are logged on the feed they went into` for a whole
  change after BioGaia moved to a button of its own. No test saw it; a screenshot did.
  `doses.test.js` now checks that hint against `ADDS` itself.
- **The home screen's cards are *Last feed*, *Last nappy* and *Last poop*** (plus *Mum
  last expressed* on a day she did). *Last bath* was taken off — it is a fixed part of
  the evening, so you know whether it happened — and so was the old *Last wet*, back when
  every nappy was logged as wet and "2h ago" was the same answer every time you looked.
  The rows are untouched; a readout is not an entry.
  **`Last nappy` is not that card come back.** Since nappies are logged by how much came
  out, `Last poop` moves only when there was poop in one, so nothing answered "when was
  he last changed at all" — and the Home Assistant widget, which reads any nappy,
  disagreed with the app, which read only poops. They are two questions with one
  definition each, and each card names in its sub-line what the nappy was, so a reader
  can see why the two times differ.
  Still keep the grid short. Six cards pushed the logging tiles off the first screen of a
  small phone, and a screen you must scroll before logging loses entries at 3am.
- **`lastOf()` trusts `entries` to be in time order.** It returns the last matching row in
  the array, not the greatest `ms`. Every write path — `add`, undo, `absorbOwn`,
  `mergeForeign` — sorts before saving, so this holds; nothing checks it at the point of
  use. A test that seeded unsorted rows into `localStorage` made the home screen read
  `53h ago` in alarm amber for a feed logged ninety minutes earlier. If you add a path that
  appends without sorting, this is what breaks, and it will look like bad data.
- **Never let two cards on one screen share a name.** The rule was written when `biogaia`
  was both a retired feed addition and a daily entry of its own: the feed-dose card is
  labelled `BioGaia in feeds` for that reason, and keeps the label now that the daily card
  has gone, because a bare `BioGaia` card would read as a dose given today rather than one
  stirred into a bottle months ago. The browser test asserts no two card titles repeat.
- **BioGaia is gone, down to two dictionary entries.** It is not given any more, so the
  button, the bath reminder, the daily card, `isBiogaia()`, the lifetime counter and the
  whole-story line are all gone, and no screen says the word. This goes further than the
  `feed/bottle` rule because the reason behind that rule does not apply: the archive was
  searched and holds **no row** carrying `biogaia`, in `subtype` or in `added`, so there
  was nothing to make unreadable. What stays is `med/biogaia` in `LABELS` and `biogaia`
  in `ADD_LABEL` — inert entries that show nothing unless a row turns up from the other
  phone, and then make it read `BioGaia` rather than `biogaia`. They also set the title
  of the `BioGaia in feeds` card. Do not remove them: the logic and browser tests both
  fail if you do, which is the point.
- **A nappy is logged by how much came out, not by what was in it.** The buttons are
  `nappy/none`, `nappy/small` and `nappy/big` — *No poop*, *Small poop*, *Big poop*. Wet /
  Dirty / Both asked two questions at once and one of them had stopped being informative:
  at this age every nappy is wet, so "wet" was news about nothing. `wet`, `dirty` and
  `both` are **retired, not deleted** — still labelled, still counted as nappy changes,
  still counted as poops where they had poop, still correctable. The free-text parser is
  shared with the retired Telegram bot and still produces them.
- **Never give a poop a size nobody recorded.** `pooSize()` returns `''` for `dirty` and
  `both`, and the screens say so: the card reads `1 not sized` and the table marks the day
  with a `?`. A day whose poops were all logged before the buttons asked reads as the
  count and the mark — `2?` — never `0/0?`, because a zero there asserts that somebody
  looked and said "not small", which nobody did.
- **One predicate for a poop, not four.** `isPoo()` covers both namings and serves the
  home screen's *Last poop*, the day's cards, the week table and the lifetime count. The
  wet/dirty test used to be spelled out by hand at all four, which is exactly how the bath
  predicate came to be right in three places and wrong in one.
- **Never retire a subtype out of `LABELS`.** The Bottle button is gone, because every
  bottle he drinks is either formula or expressed milk and the button only asked a
  question the other two answer. `feed/bottle` is still labelled, still described and
  still correctable, because the rows logged under it are real and the free-text parser
  still produces it for a bare `60ml`. Removing a button is not removing a kind of row.
- **Washing, Unsettled, Expressed on the Feed page, and pump *how* (`hand`, `power`) are
  retired the same way** (26 Dec 2026). No button, rows untouched. The free-text box is on
  More only, and is still the shared parser.
- **The Baby tab must not carry his name.** The repo and the site are public.
- **Tummy time is retired as a button, not as a row.** Its tile, page and picker are gone; it
  is done and not logged. `tummy` stays in `LABELS`, `CAT_OF` and the shared parser, and
  `RETIRED_UNIT` lets Fix still give an old row its minutes. What replaced it is
  `milestone/headup` and `milestone/sit`, in seconds (`sec`), under More. A bare
  `milestone` is still words in `note`.
- **The home shortcuts (`QUICK`) log the moment of the tap and pass it to `add()`
  themselves.** Left to `stamp()` they would take a `-30` armed on a category page and
  abandoned, which cannot be seen from the home screen. The 1.5-second guard against a
  bounced thumb is load-bearing too: with no picker in the way, a double tap is 120 ml he
  never drank. `quick.test.js` covers both, and that the tiles still start on the first
  screen of a 375×667 phone. Do not add a fifth without measuring that.
- **The growth charts name a band, never a percentile.** `SG_BOYS_WEIGHT` and
  `SG_BOYS_HEIGHT` hold the seven lines the Child Health Booklet prints (Dec 2025 edition,
  pages 50 and 49; 2000 study, National
  Healthcare Group Polyclinics), read off the corners of the PDF's own vector lines, one a
  month. No LMS table (the figures an exact percentile needs) was found, so "34th" would be
  invented. Do not swap in WHO figures without saying so on the screen: they are a different
  population, and `test/logic.test.js` pins four of each. The screen says height because the booklet does; the entry stays
  `measure/length`. Never write his date of birth in
  this repo; `birthDay()` finds it on the phone.
- **The milestone ages are the booklet's 9-in-10 ages, and a `MILES` key is a real row's
  `subtype`.** Never rename, reuse or remove one, and never show an age as when he "should".
  Do not mix in ages from another source: SGH's, CDC's and the booklet's mean different
  things. A timed `sit` or `headup` never ticks a milestone.
- **A new `cfg` key must be in the `cfg` default object.** `loadAll()` copies back only keys
  it finds there, so a setting missing from it saves, works, and is gone after a reload.
- **Never add a build step, a framework, or a bundler.** One HTML file, plain
  JavaScript, no dependencies. If something seems to need React, it does not.

## Always

- Run `node test/logic.test.js` and `python3 test/compact.test.py` before claiming a
  change works, and add a case for anything you fix.
- **Never build an `Intl.DateTimeFormat` inside a function that runs per row.** `sgParts()`
  did, and `daySG()` goes through it, and `daySG()` is called once per row inside the
  twenty-one full-record filters the seven-day table runs — about 46,000 constructions to
  draw one screen. The Summary tab took **2.8 seconds** on an iPhone at two thousand
  entries and got worse every day the archive grew. Every number on it was correct and
  every test passed; nothing but a stopwatch could see it. The formatter is now built once
  and `daySG()` caches its answer on the row's `ms`, which is safe because a row's
  timestamp never changes. Together: 2.8s → 11ms.
  `test/browser/perf.test.js` guards both, and guards them by **counting** rather than by
  timing — how many formatters get built, and how many date conversions happen — because a
  wall-clock threshold loose enough not to be flaky is too loose to catch the regression.
  The timing check is only a backstop.
- Run `test/browser/*.test.js` too for anything touching layout, colour or the GitHub
  calls. They need Playwright; the app still has no dependencies. Logic tests cannot see
  a viewport, a tap target, a colour or a request, and every bug in those four classes
  found so far was invisible to `logic.test.js`.
- **An optimisation that skips work must fail towards doing the work.** The poll's
  skip-if-unchanged check was written as `seen[path] !== f.sha`, which against a listing
  with no shas compares undefined with undefined, matches, and skips every file forever.
  A wasted request costs nothing; a missed entry costs the night.
- **The token may appear in a setup link, and nowhere else.** It belongs after the `#`,
  which browsers never send to a server, and the app strips it from the address bar as
  soon as it has read it. Never put it in a query string, a path, a log or a commit.
- **Never hard-code a wall-clock time in a test.** `e2e` and `crossdevice` corrected an
  entry to `04:30`, which the app correctly refuses between midnight and 04:30 because it
  has not happened yet. Both failed every night and passed every morning. Derive the time
  from the page's own clock — `earlier()` in those two files — or pin the clock with
  `page.clock.install`, as the book, pump and edit tests do.
- **iPhones run WebKit, and every other test here runs Chromium.** They differ on exactly
  what a phone app lives on: native form controls, safe areas, rubber-band scrolling.
  `test/browser/ios.test.js` runs the real engine, and the same checks on Chromium so an
  iOS fix cannot quietly cost Android. It needs `npx playwright install webkit` and
  `npx playwright install-deps webkit`; without them it says so and skips the iOS engine
  rather than passing quietly.
- **Keep the safe-area insets behind `--sat`/`--sar`/`--sab`/`--sal`.** `env()` cannot be
  set from a stylesheet or a test, so a notch was something only a real iPhone could show
  you — and the bug it causes, content hidden under the notch or the home indicator, is
  invisible everywhere else. Read through variables, a test can set an iPhone's real
  numbers and measure what happens. Never go back to `env()` at the point of use.
- **See a new test fail before trusting it.** The service worker's cache bug was first
  "proved fixed" by a test that passed against the broken worker too, because
  `page.reload()` forces revalidation and hid the fault. Revert the fix, watch the test
  fail, put it back.
- **Keep a stub as strict as the real API.** The GitHub stub once accepted a PUT to an
  existing file with no `sha`, which the real API refuses with 422. The overwrite
  protection was never exercised on the path that triggers it. A lenient stub hides the
  behaviour you are testing for.
- **Read the data repo first when sync looks wrong.** One commit per push, device name in
  the message, one file per phone. `list_commits` and a directory listing say in two
  requests which phones have ever written — which is usually a different question from
  the one the symptoms suggest.
- **Anchor an edit on text that exists once.** Two JS blocks have been inserted into the
  stylesheet by matching a section comment that exists in both the CSS and the script.
  Check which half of the file an anchor lives in, and check afterwards that the new code
  is inside `<script>`.
- **Render with data before judging a screen.** An empty app hides its own timeline rows,
  undo buttons and sheets. A whole round of UI bugs survived the first browser pass
  because every screenshot was of an empty app.
- Keep `LABELS` and `CAT_OF` in step with `CATS` and `SHEETS`. The tests fail otherwise,
  which is intended.
- Edit the parser in `docs/parser-source.gs`, run its tests, then copy it into
  `index.html`. That file is the source of truth for it, and it is shared with the older
  Telegram bot.
- Write deployment and troubleshooting instructions for someone who does not know the
  tooling: numbered, in order, saying what each step is for and what "it worked" looks
  like. The README is the standard to match.
- Derive timestamps from `Asia/Singapore`, not the device's zone, so an entry made
  abroad still lands on the right day.

## The data contract

One JSON object per line. Field names and order must not drift.

`ts` (ISO 8601, `+08:00`) · `sender` · `type` · `subtype` · `value` · `unit` · `note` ·
`raw` · `msg_id` · `dur_min` · `ml_l` · `ml_r` · `pump_dev` · `added`

The last five were **appended**, never inserted: the original nine keep
their names and their order, so anything reading these files by position still works. They
are written onto every row, null where they do not apply, so `data/raw/` has one shape
throughout rather than two. `dur_min` held how long a pump session took. It is **no longer collected**: the minutes
that belong beside the volume are his at the breast, not hers at the pump, because the
more he takes directly the less there is left to express. The field stays in the contract
and is written `null`, because removing it would leave the archive with two row shapes and
would throw away the sessions already logged with it. Do not reuse it for anything else.

`added` is what went into a milk feed. The pickers offer **`simeticone`** only.
`biogaia` was offered and is not any more, because it is not given at all; `vitd` came off on
24 Dec 2026, because it is not given in milk any more. Unlike `biogaia`, real rows carry
`vitd`, so its label in `ADD_LABEL` is what keeps them readable: do not remove it. Values stay joined with `+` in alphabetical order, so a pair has
exactly one spelling. A field rather than words in `note`, because "how many feeds had
simeticone in them" is a question worth being able to answer, and a category kept as prose
cannot be counted. Only `feed/formula`, `feed/expressed` and the retired `feed/bottle` can
carry one — there is nothing to stir into a breastfeed.

**An addition's card says something different when the day is empty.** `ADD_DAILY` marks
the ones given once a day come what may, and only those get a card from midnight, amber,
reading `not yet`. It is empty since `vitd` was retired: a daily card for something no longer
given is a false alarm every morning. Simeticone is given when he is windy, so a day without it is not
a finding and no card appears. The distinction is only about what an absence means. Every
key in `ADD_DAILY` must still be in `ADDS`, or the card would ask for a dose with no chip
to log it on; the logic test asserts that.

**Keep `ADD_LABEL`, `ADD_SHORT` and `ADD_WORD` in step with `ADDS`.** Three maps because
they answer three questions: the card and sentence label, the seven-day column head (a full
label there pushes the table off a phone), and how it reads mid-sentence in the note under
that table. `ADD_WORD` is spelled out rather than lower-cased from the label, because
`'Vitamin D'.toLowerCase()` gives `vitamin d` and that D is a name. `ADD_LABEL` also covers
retired keys, which the other two do not need to. The tests fail if an offered key is
missing from any of them.

**Count by what the rows carry, not by what the pickers offer.** `dosesIn()` counts every
key it finds in `added`, so feeds logged with a since-retired option keep counting. It is
the single counter for the day's cards, the week table and the whole-story screen; the
last of those once had its own copy, which stopped counting `biogaia` the moment it left
the picker. Do not write a second one. The same goes for writing back: `addsJoin()` joins
whatever the set holds and never filters through `ADDS`, because Fix builds its set from
the row being corrected. Filtering there meant fixing the volume on an old feed silently
dropped its BioGaia — a repair nobody asked for, of real data, with no mark left.

`pump_dev` is which machine: `spectra`, `imani`, or empty for a hand expression. It is a
field rather than more `subtype` values because power pumping is a technique and the
Spectra is a thing — you can power pump on either machine, and folding the two into one
field would lose that pairing. It is a string, so its absent value is `""`, not `null`.

`type` is one of `sleep` `feed` `pump` `nappy` `hygiene` `measure` `vomit` `cry` `tummy`
`med` `vax` `milestone` `note` `deleted`.

A `nappy`'s subtype is **how much poop**: `none`, `small`, `big`. The retired `wet`,
`dirty` and `both` are still in the archive and still produced by the shared free-text
parser, so they stay labelled and counted; `dirty` and `both` are poops of unrecorded
size and must never be given one.

`raw` is kept forever. `value` is `null`, never `""`, when absent, and so are `dur_min`,
`ml_l` and `ml_r`; `pump_dev` is a string and is `""`; on a pump session `value` is the total and is authoritative, with the
side split as detail beside it. `msg_id` must be
unique for all time — rows in the data repo's `data/derived/` point back at it. One id can
appear in **two** event files, once live and once struck, when one phone undoes the other's
entry; `compact.py` resolves that to a single row, so `data/raw/` still holds one row per
id and `data/derived/` still resolves.

## Writing style

- British / Singapore English. Dates as DD MMM YYYY.
- Plain words over jargon. Define a term the first time it appears.
- Separate what you verified from what you assume. Say what you did not check.
- Do not soften a finding to be agreeable. If something looks wrong, say so.

## Git

- Work on the branch you are given; never push to `main` without asking.
- Commit messages: what changed and why, in plain English.
