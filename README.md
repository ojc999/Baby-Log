# Baby Log

Tap to log sleep, feeds, nappies and hygiene. A static web page that writes straight
into a private GitHub repo. No server, no app store, no third-party service.

```
phone home screen  →  this page               (static hosting)
                        │ writes direct to the GitHub API, token held in the browser
                        ▼
                      data/events/<date>/<device>.jsonl   (your private data repo)
                        │ python3 compact.py --repo ../path-to-data-repo --write
                        ▼
                      data/raw/<date>.jsonl               (the archive)
```

There is no server in that diagram because there does not need to be one. The browser
calls GitHub directly — GitHub's REST API allows cross-origin requests — so the page is
just a static file, and an entry is in the repo within a second of the tap.

## What's here

| | |
| --- | --- |
| `index.html` | The whole app. One file, no build step, no dependencies. |
| `sw.js` | Service worker. Caches the shell so it opens with no signal. |
| `manifest.webmanifest`, `icons/` | What makes it installable to a home screen. |
| `test/logic.test.js` | Logic tests. Run them after any edit. |
| `compact.py` | Folds the per-device files into the archive. Runs against the data repo. |
| `docs/background.md` | **Read this first.** Why it is built this way, and the seven decisions not to undo. |
| `docs/parser-source.gs` | The canonical free-text parser. Edit here, test, re-copy into `index.html`. |
| `docs/why-not-telegram-on-github.md` | History: why the original Telegram bot could not be hosted on GitHub. |
| `optional/pages-single-repo.yml` | Only if you serve the page from the data repo itself. See below. |

## What you tap

| | |
| --- | --- |
| **Sleep** | Asleep now · Awake now |
| **Feed** | Breast (minutes, and which side) · Formula · EBM, each with **Simeticone** · **Vomit** — then Mum's expressing, kept separate |
| **Nappies** | No poop · Small poop · Big poop |
| **More** | Bath · Top and tail · Nails cut · Hair wash · Cord care · Cream · **The checklist** of milestones · **Held head up** and **Sat up** (seconds) · any other milestone · Weight · Length · Head · Temperature · Unsettled · Medicine · Vaccination · Note |

Mum's own expressing has a tab of its own — see **The Pump tab** below.

**Four shortcuts sit above the tiles** for the entries made most often: **120 ml EBM**,
**No poop** nappy, **Awake** and **Asleep**. One tap logs the whole entry at the current
time, with **Undo** at the bottom for about five seconds. A second tap on the same button
within a second and a half is ignored, so a bounced thumb does not log two bottles. For any
other amount or time, use the tiles. The 120 is fixed; to change it, edit `ml: 120` in the
`QUICK` list in `index.html`.

**Tummy time is not logged any more.** Entries already made are kept, still readable and
still correctable. What replaced it is under **More**, *Milestones*: how many seconds he
held his head up or sat up, and a box for anything else in words.

Three tiles for the things that happen many times a day, and **More** for everything else.
The split is frequency, not importance: anything in More is two taps rather than one, which
is the right trade for something done once a day or once a week.

**The home screen carries three readouts.** *Last feed*, *Last nappy* — any change, whatever
was in it — and *Last poop*, which moves only when there was poop. They answer different
questions and will often show different times, so each names in its smaller line what the
nappy was: *No poop · 11:40* against *big · 09:00*.

*Last bath* used to sit there too and was taken off, along with the old *Last wet*: a bath
is a fixed part of the evening, and back when every nappy was logged as wet, "2h ago" was
the same answer every time you looked. Both are still logged, still counted on the Summary
and still in the record; what went is the readout, not the entry.

**Nappies are counted by how much came out.** A **Nappies** card for the day's changes
and a **Poops** card beside it, amber on a day with none, naming the sizes — *2 small · 1
big*. The seven-day table has a **Nappy** column for changes and a **Poo** column reading
small/big.

Nappies logged before the buttons changed — under Wet, Dirty and Both — are untouched.
They still count as changes, and the dirty ones still count as poops; they simply have no
size, so the card says *not sized* and the table marks the day with a **?**. Nothing
guesses a size that was never recorded.

**The Summary tab splits the day's milk.** An **EBM** card and a **Formula** card, in
millilitres he drank, and a column each on the seven-day table. They are kept apart because
one is what she managed to express and the other is what had to be made up — a single total
hides exactly the comparison the Pump tab exists for. Both cards show whenever there was any
milk, including the one that reads zero: a card that disappears cannot tell you whether he
had no formula or whether nobody logged it. Breastfeeds carry minutes rather than
millilitres and are in neither — the **Feeds** card still has the day's whole total. The
**Mum expressed** card is what came *out* of her, not what he drank, and says so.

**Sleep that runs through midnight is counted on both days it covers.** A night from 23:10
to 05:40 puts 50 minutes on the first day and 5h 40m on the second. It used to count as
nothing on either, and mark both days with a **\*** meaning an entry had been missed — so a
perfectly logged night looked like a data gap. That **\*** now appears only when an entry
really is missing.

**The Summary tab counts the day's doses.** A Simeticone card on a day it was given, and a
**Sim** column on the seven-day table in a week that had any. He has it when he is windy, so
a day without it is not a finding and the card simply does not appear.

**Vitamin D is not given in milk any more**, so its chip, its column and the amber *not yet*
card are gone. Feeds logged with it keep it, and still count, as **Vitamin D in feeds**.

Nothing says anything about a daily maximum: that is a fact about a particular product, not
about this record, and a limit invented by an app is worse than none.

**BioGaia is not given any more**, so the app is done with it: no button, no prompt after
a bath, no card, nothing on the whole story. The record was checked and holds no BioGaia
entry at all, so there is nothing of yours being hidden. If a dose ever turns up from the
other phone it still reads **BioGaia** in the timeline and is still correctable — the name
is kept for exactly that.

**Simeticone goes on the feed it went into**, as a chip on the Formula and EBM pickers — not
as an entry of its own, which would make a wind-drop look like a feed in every count. Forgot
at the time? **Fix** on that feed adds it later, and a correction never drops something you
can no longer tick.
A breastfeed has nothing to stir it into, so it does not offer it. Should a feed ever
turn up carrying BioGaia from when it was offered, it is still counted, under **BioGaia in
feeds** — named that way so a dose stirred into a bottle months ago cannot be mistaken for
one given today.

There is **no Bottle button**: every bottle is either formula or expressed milk, so it only
asked a question the other two answer. Feeds already logged as Bottle are untouched and can
still be corrected.

Breastfeeds show **which side comes next** — on the Last feed card, and on the Breast
screen itself, where the side opposite the last one is already selected. It is a chip,
so a guess is never forced into the record.

To log something from **yesterday**, pick the time and tap the **yesterday** chip next to
it. The row turns amber and says `yesterday 08:00`, so it is obvious the entry is not for
now. A time later than the current clock already means yesterday without the chip — so
logging last night's 23:40 feed at 00:30 needs no extra tap.

Every category screen also has a **when** row — `now`, `−5`, `−15`, `−30`, `−60`, or a
time picker — and a **free-text box** for anything the buttons miss. The box shows what
it understood *before* saving, so a wrong reading is caught before it is in the record.

## The Pump tab

What Mum expresses, counted on its own. Expressing and feeding are never added together:
this tab counts what comes out of her, the Log tab counts what goes into him. Expressing
80 ml and him drinking 80 ml are two events, and adding them would count the same milk
twice.

**Today so far.** How much was expressed and over how many sessions, how many minutes he
spent at the breast, and the same volume figure for yesterday and the last seven days,
because "is it holding up" is a comparison. Time at the breast comes from the breastfeeds
already logged on the Log tab, so nothing extra is typed for it.

**Logging a session.** Pick how (pump, by hand, power pump) and which machine (Spectra or
Imani — the row disappears for a hand expression, which uses neither), then tap a preset or
type the total. Date and time open on now, so a session logged straight after it happened
is three taps. How long you spent at the pump is not asked for.

**Left and right add themselves up.** Fill in either side and the total stops being
something you type: it becomes left plus right, worked out as you go and greyed out so the
two can never disagree. Clear both sides and the box is yours again. Tapping a preset while
the sides are filled clears them and says so, since a preset can only mean you wanted a
total after all. The same holds in the Book form and the correction box.

**Why minutes at the breast.** An 80 ml day after six hours of latching and an 80 ml day
after none are not the same day. The more he takes directly, the less there is left to
express, so that is the figure that sits beside the volume. A breastfeed logged without its
minutes makes the day an undercount: it still counts as a feed, but the day is marked with
a `*` and the screen says so — tap **Fix** on that feed in the Log tab to add them.

**Daily production.** Three weeks, oldest at the top. Two bars to a day: millilitres above,
minutes at the breast below. They are scaled separately — there is no honest shared scale
for a millilitre and a minute — so the chart answers *which days were out of step*. A short
milk bar under a long breast bar is usually a day he took more directly, not a day the
supply dropped. The table underneath gives the exact figures, day by day.

**Typing up a page of notes.** For catching up from the notebook. Paste it in, one day to
a line, in the shape you already write them:

```
14 Oct: 50mL pump, 50mL pump
15 Oct: 80mL pump (no overnight latch), 30mL (power pump after latching)
```

Tap **Read these notes** and it shows you, line by line, exactly what it understood —
nothing is saved until you tap the button under the preview. What it does *not* do is the
important part:

- Volumes come only from the part **before** the bracket. `40mL (2h after feed, 10mL from
  hand expression)` is one 40 ml session, not 50.
- A comma inside a bracket is not a session break. `65mL + 25mL + 15mL` is one sitting,
  totalled — and the whole line is kept word for word on the entry, so nothing is lost.
- A left/right split in the bracket **is** filed as left and right, but only when it adds
  up to the session: one pair per pump, each matching its own pump. Where it leaves
  millilitres unaccounted for — `70mL (…, 25/40mL, 5mL from hand expression)` — no side is
  recorded, because a wrong side is worse than none. The text is kept either way.
- Anything not hand expressed is recorded as the **Spectra**, since the notes don't say and
  that is what you asked for. A line mentioning the Imani is read as the Imani.
- `23/41mL` before a bracket could be two readings or one split, so that session is listed
  as **not read** for you to key in by hand, rather than guessed at.
- A volume left in the bracket that is not part of a left/right split and not called hand
  expression — `30/20mL. 60mL after power pumping x2` — is usually a second session
  written inside the first one's note. The one it read is kept, and the leftover is
  flagged in amber for you to add by hand if it was.
- Times are hardly ever in the notes. One written with am or pm is used; otherwise the
  day's sessions are spread through it and each one says `time not recorded`, so a
  placed time can never be mistaken for a recorded one.
- A day that already has sessions is **skipped**, not added to, so pasting the same page
  twice cannot double a month. Undo the sessions on that day first if you want to key it
  again.

Each day becomes one commit, so a long paste takes a minute to finish syncing. Watch the
strip at the top of the screen; it says when everything is saved.

## His age, and milestones

**His age is at the top right of every screen**, in weeks and days with whole months below.
Tap it to open **Milestones** (also under Summary, and under More). There are three lists:

- **Coming up**: what the next three months hold, with everything later folded underneath.
- **Achieved**: what you have ticked, with the date and his age then, plus any milestone you
  wrote in your own words and his longest timed head-up and sit.
- **Not ticked**: ones 9 in 10 children do by his age that nobody has ticked. It will be full
  the first time; go through it once.

To tick one, tap **Seen**, then **Today**, **Not sure when**, or a date and **Save date**.
A wrong tick is undone with the × beside it in Achieved. Either phone can tick. One dated
weeks back shows on the other phone the next time that app is started afresh and the
Milestones screen opened, because the ten-second check only looks at recent days.

The list and ages are from the checklists in the Child Health Booklet (Dec 2025). Each age is
when 9 in 10 children in Singapore can do it, so it is the late end, not the usual age.

The age needs his date of birth: see the next section. If the header says **set it**, tap it
and fill in the date at the bottom.

## The growth charts

**Summary tab, Growth: "Weight and height percentiles →".** Two buttons at the top switch
between weight and height (logged as **Length**, under More). It plots every one
logged on either phone against the seven lines (3rd to 97th) printed for boys aged 0 to 24
months in the Singapore Child Health Booklet, with a table of each measurement underneath.

It says which two lines a measurement falls between, such as *25th–50th*, and never a single
figure like "34th": the booklet prints lines, and anything finer would be made up. The lines
stop at 24 months, and so does the chart.

Ages are counted from his **date of birth**, taken from the weight whose note says *At
birth*. If there is none, or it is wrong, set the date at the bottom of that screen. It is
kept on that phone only, and is never written into this public code.

## The whole story

**Summary tab, top right: the teal chip marked "The whole story →".** That is the only way
in — it is not a tab, because a sixth would crowd the five you use at 3am. It adds up every
entry in the record — nappies and how many had poop, litres of milk, hours
asleep and the longest unbroken one, time at the breast, millilitres expressed, any tummy
time from when it was logged — and then the things worth reading out to somebody: nappies per day and one every so many
hours, how many one-litre cartons the milk comes to, the biggest single feed, the busiest
night between midnight and 6am, how many days he has spent asleep in total. Underneath,
weight over time with the gain in grams a day, and a scoreboard of who logged more.

It is for fun, so it is deliberately not a tab — a sixth would crowd the five you use at
3am. Nothing on the daily screens depends on it.

**It reads the repo when you open it**, so the figures are the whole record and both
phones, not this phone's recent weeks. One request lists the days, then it reads each one
— every device's file in it, hers and yours — five days at a time, with the count climbing
as it goes. Opening it again in the same session costs nothing, since it only reads days
it has not already read. **Read every day again** at the bottom forces a fresh pass, for
when the other phone has logged something since.

All of that is reading. Nothing is queued for pushing, and nothing is written to the repo.
If a read fails, the note says how many days are missing rather than quietly totalling
what it managed to get.

## The Book tab

For checking the app against a paper record, and filling in what is missing. It is a
separate tab on purpose: a date field is the wrong thing to have under your thumb at 3am
and the right thing to have when you are sitting down with a notebook.

**Every day on record.** One list of every day the repo has ever held, newest first, each
showing how many entries this phone has for it. Tap one to load it and read it beside the
book. A day with nothing logged at all is not listed — there is no folder for it — so put
its date straight into the form below.

**Add a missing record.** Date, time, what, and an amount where the kind takes one. A
pump session also gets its minutes and its left/right split here, and **hand expression**
and **power pump** can be chosen — those are chips on the Pump tab rather than tiles, so
this is the only place a past one can be recorded. It saves as an ordinary entry at the
date and time you give and pushes to that day's file like any other. Nothing is overwritten: if the day already has entries, this joins them,
and the other phone's file for that day is never touched.

The only thing it refuses is a time in the future. Everything else is yours to assert —
the book is the source of truth and the app is the copy being corrected.

A record added this way is indistinguishable from a live one in the data, except that its
`msg_id` encodes when it was keyed in, so a transcribed entry can always be told from one
logged at the time.

The **Log** tab carries the two "how long since" readouts — last feed and last poop —
above the logging tiles. The **Summary** tab gives today's totals, the last seven days,
latest measurements, and **the log** itself.

The log is one continuous list, newest first, with a heading at each day boundary that
stays in view while you read that day. Keep scrolling and earlier days load themselves. A
day this phone does not hold is fetched from the repo as you reach it, so a phone set up
last week can still show last week. It stops after a week of empty days rather than
scrolling back forever.

Every entry you logged carries two buttons: **Fix** and **×**. `×` undoes it. **Fix**
opens the time, the amount and the side so a wrong one can be put right — it keeps the
original, marked undone, and saves the correction as a new entry, so the record still
shows what was first logged and when it changed. You can change the time within the
entry's own day; to move one to a different day, undo it and log it again.

This works on the other phone's entries too. Undoing or correcting one of hers does not
touch her file — a strike carrying that entry's id is written into yours, and the two are
resolved when the day is compacted. Her original is kept, as every original is. Her phone
picks the change up on its next read.

**Fix can change the date as well as the time**, so an entry logged on the wrong day can
be moved to the right one. The box opens on the day the entry already belongs to, so
correcting last night's 23:50 feed at breakfast does not drag it into today by accident.
When a date is changed, the original stays struck out where it was and the correction goes
to the new day; both days are pushed, so neither file loses a row.

**Fix can also fill in a number that was never logged.** The amount box appears for any
kind of entry that takes one, not only for entries that already have one — so an old
tummy time logged without its minutes can still be given them, and a pump session
logged in a hurry can be given its duration.

Right after you log something a strip appears at the bottom with **Undo** on it, for
about five seconds. A mis-tap while holding the baby is the commonest way a wrong row
gets in, and that is quicker than finding the row again.

## Why two phones never clash

Each device writes **only its own file**: `data/events/2026-10-01/simon-phone.jsonl`.
Nobody else ever writes that file, so there is nothing to merge and no collision that
could lose an entry. Each push rewrites that one file whole from the phone's own copy,
which makes a push idempotent — repeating one is always safe, and a failed one costs
nothing.

Each phone also reads the other's file. While the app is **on screen** it checks every
ten seconds; it stops the moment the app is backgrounded, so it costs nothing in a
pocket. A check where nothing has changed is a single request — the folder listing
carries each file's version, so a file that has not moved is not downloaded again.

In practice: one of you logs "asleep", the other sees it within about ten seconds
without touching anything, or instantly on opening the app. Sleep pairs across the two
phones — she can log the down, you can log the up, and the Summary shows one complete
sleep rather than two orphaned events.

**Give the two phones different device names.** If you do not, both write the same file.
The app will not lose anything if that happens — before overwriting, it takes in any
rows it has not seen and writes the union — but it is a muddle, and Diagnostics will
say `recovered …` every time it happens. That line is the signal to go and fix the
names.

## Hosting: public or private?

**The site is public either way.** GitHub's own documentation: *"GitHub Pages sites are
publicly available on the internet, even if the repository for the site is private."*
Making one privately needs GitHub Enterprise Cloud. That is fine — the page holds no
secret and no data, and there is no login. **The token is the only lock.**

**The repository can be private only on a paid plan.** Again from the docs: *"If the
account that owns the repository uses GitHub Free or GitHub Free for organizations, the
repository must be public."* So:

| Your plan | This repo can be |
| --- | --- |
| GitHub Free | public only |
| GitHub Pro / Team | public or private |

Since the site is public regardless and the code holds nothing sensitive, a private app
repo buys very little. Keep your **data** repo private; this one does not matter much.

If you would rather avoid GitHub Pages entirely, Cloudflare Pages and Netlify both serve
a static site from a private repo on their free tiers — at the cost of adding a third
party.

## Deployment

About 20 minutes. In order.

### 1. Push this folder to a repo

Its contents go at the repo **root**, not in a subfolder.

### 2. Turn on Pages

**Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch
`main`, folder `/ (root)`. Save.

A minute later it is live at `https://<username>.github.io/<repo>/`.
*It worked if* that URL shows four coloured tiles.

No workflow needed — Pages serves the files as they are.

### 3. Make the token

GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens
→ Generate new token**.

- Repository access: **Only select repositories** → your **private data repo**
- Permissions → Repository permissions → **Contents: Read and write**
- Nothing else
- Expiry: your choice, one year maximum. **Put the date in your calendar** — when it
  expires the app keeps logging but stops pushing, and says so.

*It worked if* the token starts `github_pat_`. Copy it now; GitHub will not show it again.

### 4. Install it on the phone

- **iPhone:** open the URL in **Safari** (not Chrome) → Share → **Add to Home Screen**.
  Safari gives no install prompt, so this has to be done by hand.
- **Android:** open in Chrome → **Install app**, or menu → Add to Home Screen.

*It worked if* launching from the home screen fills the screen with no address bar.

Installing it matters for more than looks: an installed web app is exempt from the
storage eviction that would otherwise clear an unsynced entry on iOS.

### 5. Set up the second phone with a link

Do steps 3–4 and 6 on your phone first. Then, on the **Setup** tab, under **Set up the
other phone**: type a name for it (`wife-phone`), tap **Make the link**, tap **Copy it**,
and send it across.

She opens the link once. The app configures itself — repo, branch, token and her device
name — pulls the last week of entries, and is ready. Nothing to type.

*It worked if* her app shows your entries from the past few days rather than an empty
summary, and Setup shows her own device name.

**The link is the key.** Everything after the `#` is the token, and that part is never
sent to any server — but anyone holding the link can write to the repo. Send it, let her
open it, then delete the message. If it goes astray, revoke the token on GitHub and make
a new one; nothing is lost, both phones just queue until you re-link them.

**On iPhone, do not tap the link.** Tapping a link opens Safari, and a home-screen web app
on iOS keeps its own storage, separate from Safari — so setting up by tapping the link sets
up *Safari*, not the app on the home screen. The home-screen copy then opens with nothing
in it: no token, and none of the entries you just watched arrive. Nothing is lost, but it
reads exactly like the app forgetting everything.

There is no address bar inside a home-screen app, so the link cannot be opened in it
either. The way in is to paste it:

1. Open the site in Safari once and **Add to Home Screen**.
2. **Copy** the setup link (long-press the message → Copy).
3. Open the app **from the home-screen icon**.
4. **Setup → Paste a setup link →** paste → **Use this link**.

The app says which of the two it is running as, so it is obvious if you set up the wrong
one. On Android this does not arise — Chrome and the installed app share storage — so
tapping the link is fine there.

### 6. Set it up in the app

**Setup** tab:

| Field | Value |
| --- | --- |
| Your name | goes on every entry, so you can see who did which night feed |
| This device | e.g. `simon-phone` — **must differ on each phone**, lowercase, no spaces |
| Private data repo | `owner/repo` |
| Branch | `main`, or another if you would rather keep data off main |
| GitHub token | from step 3 |

Tap **Save and test**. *It worked if* the amber strip disappears and Diagnostics shows a
`last push` timestamp — then check the data repo for a new
`data/events/<today>/<device>.jsonl`.

### 7. Prove it end to end

Log a nappy on one phone and a feed on the other, then **Sync now** on both. Each should
show the other's entry on the Summary tab.

### 8. Fold it into the archive, whenever

From a clone of this repo, pointed at a clone of the data repo:

```
python3 compact.py --repo ../your-data-repo              # report only
python3 compact.py --repo ../your-data-repo --write      # write data/raw/
python3 compact.py --repo ../your-data-repo --write --prune   # and clear the shards
```

With no `--repo` it assumes it is sitting at `apps/baby-log-web/` inside the data repo,
which is where it also lives there.

It reports and writes nothing until `--write`, deletes nothing without `--prune`, keeps
`type:"deleted"` rows, de-duplicates on `msg_id`, and is safe to re-run. Where one id
appears twice — which happens when one phone strikes out the other's entry — **a struck
row always beats a live one**, whichever file was read first. A line it cannot parse is
reported and skipped but **left in the event file**, so nothing is lost. Look at any such
line before pruning.

**If you keep a copy of `compact.py` in the data repo**, replace it whenever this one
changes. It gained three fields with the Pump tab (`dur_min`, `ml_l`, `ml_r`); an old copy
would write nine-field rows while the app writes twelve, leaving `data/raw/` with two
shapes in it. Running this repo's copy with `--repo` avoids the question entirely.

## Keeping one repo instead of two

If you are on a paid plan and would rather the app live inside the private data repo
(at `apps/baby-log-web/`), you cannot use branch-based Pages: it only offers `/` or
`/docs`, and pointing it at `/` would **publish your `data/` folder to the open
internet**.

Use `optional/pages-single-repo.yml` instead. Copy it to
`.github/workflows/pages.yml` in the data repo and set **Settings → Pages → Source:
GitHub Actions**. It uploads only `apps/baby-log-web/`, so nothing else is published.
Read it before you trust it — this is the one place where a mistake exposes data.

## When something breaks

Everything below is on the **Setup** tab under Diagnostics, including the last error
verbatim.

| | |
| --- | --- |
| **`Not connected — kept on this phone only`** | One of **device**, **repo** or **token** is empty. It never means a wrong token — a wrong token says `sync failed` instead. Open **Setup → Diagnostics**: the empty one is marked `MISSING`. Fill it in and tap **Save and test**. |
| Everything is filled in but it still says Not connected | Check the **token** box in particular. Scroll Diagnostics: if it says `token none`, the token did not save. Paste it again and tap **Save and test**. |
| Amber strip says entries unsaved | They are safe on the phone. Tap **Sync now** and read any error. |
| `401 Token rejected` | Expired, revoked or mistyped. Make a new one. |
| `403 Forbidden` | Token is missing **Contents: Read and write**. |
| `404 Not found` | Wrong repo or branch, or the token was not granted that repo. A private repo returns 404 rather than 403 when a token cannot see it, so this usually means access, not a typo. |
| `409` / `422` | Handled automatically: re-reads the file version and retries once. If it sticks, use **Force full re-push**. |
| Nothing pushes, no error | The device name is blank, so the app does not know which file to write. |
| An entry is wrong | Tap **Fix** on it to change the time, amount or side, or `×` to undo it. Either way the original is kept, marked `deleted` — nothing is ever removed. |
| Clearing practice entries before going live | **Setup → Start fresh → Clear this phone**, twice, on **each** phone. Then remove the files from the data repo separately — the button does not touch it, and a phone that still holds the old entries will push them back. Phones first, repo second. |
| You just mis-tapped | **Undo** on the strip at the bottom, for five seconds after logging. |
| A change I made has not arrived | **Setup → Diagnostics** now shows `app build` — the date and time of the version this phone is running. If it also says `A NEWER VERSION IS ON THE SERVER`, close the app completely (iPhone: swipe up, swipe the app away, tap the icon) and open it again. A pull-to-refresh is not always enough on an installed app. |
| She saw your entries, then they vanished | Almost certainly the iPhone storage split: she set up in Safari, then opened the home-screen app, which has its own empty storage. The Setup tab says so when it detects it. Open the setup link again from the home-screen app. Nothing is lost. |
| Every entry says `me` instead of a name | The **Your name** box on Setup is empty. Fill it in and tap Save and test. It only affects entries logged from then on — earlier ones keep `me`. |
| Nothing from the other phone is in the repo at all | Check the repo itself: `data/events/<today>/` should hold **one file per phone**. If there is only one, the other phone has never pushed — it is not connected, not merely slow. Read its Diagnostics. |
| Diagnostics says `recovered N row(s)` | The file held entries this phone had not seen, and they were kept rather than overwritten. Once, after clearing the browser, is expected. Every sync means **both phones are using the same device name** — change one of them on the Setup tab. |
| The app is only showing today | The app reads today automatically. For older days, **Setup → Load 90 days of history**. A phone set up from a link pulls the last seven days by itself. |
| The other phone's entries look like your own | Both phones have the same **Your name**. The name is per phone and the setup link does **not** carry it, so it has to be typed on each. Until it is, the app labels the other phone's rows with its device name instead, and Diagnostics says so. Rows from the other phone also have no **Fix** or `×` buttons — that is always the reliable tell. |
| Logging something from yesterday | Pick the time, then tap **yesterday**. The row says `yesterday 08:00` before you save. A time later than the current clock means yesterday anyway, so the 23:40 feed logged at 00:30 needs no chip. |
| Logging something from further back than yesterday | Not possible from the app. Log it at the nearest time you can reach and put the real time in a note — `raw` keeps your words forever, and it stays visible as something to check rather than being quietly wrong. |
| The other phone's entries are not showing | Four things to check, in order. **1.** Both phones must have **different device names** — if they share one, each skips the file named after itself and neither sees the other. Diagnostics says `SAME DEVICE NAME ON BOTH PHONES` when it can tell. **2.** Both must have the same **repo** and **branch**. **3.** Today and yesterday are read back automatically; for anything older, step back to that day in the log, which fetches it. **4.** They arrive on open and when you return to the app, at most once a minute — not instantly. |
| Offline | Everything queues. The strip shows how many are waiting. They go up on the next sync. |

## Tests

```
node test/logic.test.js
```

Needs nothing installed. Reads the script straight out of `index.html` under a stubbed
DOM. Checks the parser against its original 21 cases, the export schema against the
archive format, Singapore time and the day boundary, both forms of backdating, sleep
pairing with a deliberate gap, undo, the two-phone merge, a day's pump figures, and every
case the notes reader is meant to refuse. Run it after any edit.

```
python3 test/compact.test.py
```

Also needs nothing installed. Checks `compact.py`'s merge rule — that a struck-out row
beats a live one whichever file was read first, and that the field order has not drifted.

```
npm install playwright && npx playwright install chromium
node test/browser/layout.test.js     # five phone sizes
node test/browser/e2e.test.js        # the real page against a stubbed GitHub
node test/browser/contrast.test.js   # text contrast, light and dark
```

For the iPhone checks, which run Safari's engine rather than Chrome's:

```
npx playwright install webkit && npx playwright install-deps webkit
node test/browser/ios.test.js        # iPhones on WebKit, and Android on Chromium
```

Without WebKit installed that file says so and runs the Chromium half only, rather than
passing quietly and leaving you thinking iOS was covered.

Optional, and the only ones that can catch a layout or a network bug — the first run of
these found three. See `test/browser/README.md`. The app itself still has no
dependencies and no build step; these are development tools that sit beside it.
