# FocusRakshak — README

A Chrome/Edge extension (Manifest V3, unpacked) that:

- interrupts you with a centred **"traction or distraction?"** card on any site
  except your exemptions;
- sells you **time-boxed passes** (default 5 minutes) with a cooldown and a
  nightly cutoff;
- lets you **allow specific video URLs** and **strictly block others**;
- tracks **focus targets** ("be on this site for N minutes");
- shows a periodic **Pomodoro nudge**;
- keeps a **local journal** of what pulled you away;
- optionally **syncs to a Google Sheet** so a weekly analysis can read it.

Current version: **1.8.1** (shown in the popup title and journal footer).

**Next release ships as 1.8.2.** See [CHANGELOG.md](CHANGELOG.md) for the rule and
the history.

> There is a separate Android build of this project. It is **not** covered by this
> document.

---

## Contents

1. [Install](#1-install)
2. [First run](#2-first-run)
3. [How the guard decides](#3-how-the-guard-decides)
4. [Settings reference](#4-settings-reference)
5. [Passes, cooldown and the nightly cutoff](#5-passes-cooldown-and-the-nightly-cutoff)
6. [Allow, block and targets](#6-allow-block-and-targets)
7. [Pomodoro nudge](#7-pomodoro-nudge)
8. [The journal](#8-the-journal)
9. [Where data lives (and what syncs)](#9-where-data-lives-and-what-syncs)
10. [Google Sheet sync](#10-google-sheet-sync)
11. [Weekly analysis with Sarvam AI](#11-weekly-analysis-with-sarvam-ai)
12. [Reporting a problem](#12-reporting-a-problem)
13. [Moving to a new device or account](#13-moving-to-a-new-device-or-account)
14. [Troubleshooting](#14-troubleshooting)
15. [Honest limits](#15-honest-limits)
16. [File map](#16-file-map)

---

## 1. Install

Unpacked extensions are not in the Chrome Web Store, so there is no account that
"owns" them. You install them per browser profile, from a folder on disk.

> Want this screen by screen, with what you should see at each click? Read
> [SETUP.md](SETUP.md), or paste [AI_SETUP_PROMPT.md](AI_SETUP_PROMPT.md) into an
> assistant and let it walk you through.

1. Download the repo: green **Code → Download ZIP**, then unzip it. You get a
   folder named **`FocusRakshak-main`**.
2. Put it somewhere permanent (e.g. Documents). Chrome re-reads this folder on
   every launch — **do not move or delete it** or the extension breaks.
3. Open `chrome://extensions` (Edge: `edge://extensions`).
4. Turn **Developer mode** ON (top-right).
5. Click **Load unpacked** and select the **`FocusRakshak-main`** folder (the one
   that contains `manifest.json`).
6. Chrome warns it can *read and change all your data on all websites*. That is
   expected — the guard runs on every site except your exemptions. Allow it.
7. Pin the extension from the puzzle-piece menu so its toolbar icon is visible.

**Why the folder must stay:** an unpacked extension is not copied into the
profile. Chrome stores the absolute path to the source directory and loads
`manifest.json`, scripts and assets from disk each time. Move it and the load path
dangles.

---

## 2. First run

Open the popup (toolbar icon). Work top to bottom:

1. Set **Your quote** — the line shown on the alert.
2. Set the **Triggers** (time-based and count-based).
3. Set the **allow-list / allow-URLs / block-URLs / targets** for your exemptions.
4. Set the **Passes & cooldown** numbers.
5. Optionally configure **Pomodoro**.
6. Optionally paste your **Sync webhook URL** (see §10).
7. Click **Save**.

Nothing runs on an allow-listed or exempt surface; everything else is guarded.

---

## 3. How the guard decides

Every second (only while the tab is visible) the content script evaluates, in this
**precedence order**:

1. **Strict block** — if the URL matches `blockUrls`, show the "Blocked" card and
   stop. No Traction button, no pass can override it.
2. **Exempt** — if the URL matches `allowUrls`, or the host is in `allowlist`
   (domains), or the URL matches an active **target** → stay silent. On a target,
   also accumulate time toward the daily goal.
3. **Count trigger** — on YouTube Shorts, after `limit` shorts, then every
   `alertEvery` shorts.
4. **Time trigger** — on any other page, after `dwellMinutes`, then every
   `alertMinutes`.

An **active pass window** suppresses triggers 3 and 4 until it expires.

Timers and counters are **persisted per origin** in `chrome.storage.local`
(`siteSession:<origin>`, keyed by day and flushed every 5 s plus on `pagehide`), so
**refreshing the page does not reset them**. Reloading, reopening the tab, or
opening a second tab to the same site continues the same session.

**Distraction is never delayed.** The Distraction button is enabled the instant the
card appears and opens the note form immediately. Only **Traction** waits out the
forced pause (`pauseSeconds`) and is then subject to pass availability.

---

## 4. Settings reference

| Setting | Default | Meaning |
|---|---|---|
| Your quote | "You said you'd study…" | Large line on the alert card |
| **Passes per day** | 5 | Traction passes allowed per calendar day |
| **Each pass buys (min)** | 5 | Minutes of quiet granted by one pass |
| **Cooldown after N Shorts** | 10 | Session shorts count that arms the cooldown |
| **Cooldown (min)** | 30 | Cooldown applied when a pass is taken after arming |
| **No passes after (hour)** | 23 | Start of the nightly pass block |
| **Passes resume (hour)** | 6 | End of the nightly pass block |
| **Forced pause (seconds)** | 15 | Delay before Traction unlocks (Distraction never waits) |
| **First alert after (min)** | 5 | Time-based first trigger |
| **Re-alert every (min)** | 10 | Time-based repeat |
| **Shorts before first alert** | 10 | Count-based first trigger |
| **Re-alert every N Shorts** | 5 | Count-based repeat |
| **Allow domains** | allen.in, vibrantacademy.com, sarvam.ai | Domains exempt (subdomains included) |
| **Allow specific URLs** | — | Full/partial URL substrings exempt (e.g. one lecture video) |
| **Strictly block URLs** | — | Full/partial URL substrings hard-blocked |
| **Focus targets** | — | `match \| minutes` lines; silent + time-tracked |
| **Fun video limit (min)** | 2 | Budget for an entertainment video |
| **Learning video pass (min)** | 7 | Per-video budget for a learning video |
| **Daily learning limit (min)** | 15 | Daily cap across all learning videos |
| **Never-block channels** | Organic Chemistry Tutor, Khan Academy, … | Channels never blocked |
| **Learning channels** | upGrad, Groww, Think School, Wings, GetSetFly | Channels on the 7-min budget |
| **Educational keywords** | lecture, derivation, JEE, … | Title/description scoring |
| **Entertainment keywords** | prank, vlog, reaction, … | Title/description scoring |
| **Hide recommendations sidebar** | on | Hides YouTube's right-hand related-videos rail on watch pages |
| **Pomodoro enabled** | on | Focus/break cycle on/off |
| **Focus block (min)** | 20 | Length of a focus block |
| **Break (min)** | 5 | Length of the break that follows it |
| **Stay on screen (sec)** | 6 | How long the card stays |
| **Size (% of screen)** | 20 | Width **and** height of the card (min 240 px wide) |
| **Focus text** | "Block done. Stand up, …" | Shown when a focus block ends |
| **Break text** | "Break's over. Water, …" | Shown when a break ends |
| **Sync webhook URL** | empty | Google Apps Script `/exec` URL (§10) |
| **"Back to study" goes to** | https://www.google.com/ | Where the stop button sends you |

All settings are stored in `chrome.storage.sync`.

---

## 5. Passes, cooldown and the nightly cutoff

A pass is **time-boxed**, not counted in shorts:

- Choosing **Traction** sets `passUntil = now + passMinutes`. While
  `now < passUntil`, both triggers are suppressed — you get that many minutes of
  quiet.
- **One question first:** the card carries a single dropdown — *What were you
  working on?* (chemistry / maths / botany / other). Traction stays disabled
  until you pick one. The answer is written to the pass row (`what`, with
  `kind: traction`) so the weekly read-out can name a trigger instead of only
  counting passes, and a matching `traction` entry is kept in the local journal.
  The list lives in the `SUBJECTS` constant at the top of `content.js`.
- The pass window is an **absolute timestamp** persisted in `chrome.storage.local`
  (`passState`), so it survives navigation, new tabs and reloads.
- **Cooldown:** if `sessionViewed >= cooldownAfterShorts` at the moment you take a
  pass, it also sets `cooldownUntil = now + cooldownMinutes`. Until then, Traction
  is disabled and the card reads "Cooling down — N min left."
- **Nightly cutoff:** passes are unavailable in the window
  `passCutoffHour → passResumeHour`, wrapping midnight. With the defaults that is
  **23:00–06:00**. During it the card reads "No passes after 23:00 — time to rest."
  (If you meant only the 23:00–24:00 hour, set **Passes resume (hour)** to 0.)
- **Daily cap:** `dailyPasses` limits passes per day; the counter resets on the
  calendar date changing.

Order of checks when you press Traction: nightly window → cooldown → daily cap →
subject answered → grant.

---

## 6. Allow, block and targets

Matching is **substring, case-insensitive, against the full URL** (`location.href`).

- **Allow domains** (`allowlist`): matched against the hostname, subdomains
  included. `allen.in` also exempts `learn.allen.in`.
- **Allow specific URLs** (`allowUrls`): e.g.
  `https://www.youtube.com/watch?v=ABC123` exempts exactly that video. Deliberately
  *not* domain-collapsed — a bare `youtube.com` here would match all of YouTube.
- **Strict block** (`blockUrls`): evaluated first, above everything. Shows a
  "Blocked" card with only "Back to study" and "Open my journal". No pass can
  override it, even during a pass window.
- **Focus targets** (`targets`): one per line, `match | minutes`, e.g.
  `vibrantacademy.com | 60`. While the URL matches, the guard is silent and
  accumulates visible seconds toward the target; the popup shows
  `match: X/Y min today ✓` when met. Progress resets daily and is stored locally.

---

### 6.1 Smart video guard (YouTube watch pages)

On `/watch` pages the generic time trigger is replaced by a per-video classifier.
It reads the **channel name, title and description** from the page and sorts the
video into one of three buckets:

| Bucket | How it is detected | Budget |
|---|---|---|
| **Educational** | channel in *Never-block channels*, ≥2 educational keywords not outscored by entertainment ones, or a teaching-style channel name (`explains`, `academy`, `lectures`, `physics`, …) | never blocked |
| **Learning** | channel in *Learning channels*, or exactly 1 educational keyword | **7 min** per video, plus **15 min** per day across learning videos |
| **Entertainment** | entertainment keywords outscoring educational ones | **2 min** per video |
| **Unclassified** | nothing matched | falls back to **learning** (7 min) |

Watched time counts only while the `<video>` is actually playing and the tab is
visible, and is persisted per video ID per day (`videoDaily`), so refreshing does
not reset the budget. When a budget is exhausted the block card shows the reason
and a *Back to study* button.

Classification runs **every tick**, not once. YouTube is a single-page app, so the
title and description arrive *after* the video ID changes; classifying on the ID
change alone would judge the previous video's text. A verdict can only be
**upgraded** (fun → learning → educational), never downgraded, and the upgrade is
persisted.

Separately, *Hide the recommendations sidebar* removes YouTube's right-hand rail
(`#secondary`) on watch pages and lets the player take the full width. That rail
is the single biggest source of "next video" drift, so hiding it does more for
your attention than any timer.

**This is heuristic, not comprehension.** The extension has no model and no
backend; it cannot tell that a video is educational if the channel and the
title/description do not say so. If a channel is misclassified, add it to one of
the two channel lists — a channel match always wins over keyword scoring. The block
card also has an **Allow this channel** button that adds the channel to the
never-block list and releases the current video in one click.

The unclassified default was changed from *entertainment* to *learning*: a wrong
7-minute pass is far less harmful than blocking a genuine lecture at 2 minutes.

## 6.5 Deep mode and sessions

A **session** is the promise the extension holds you to: a goal, a length, and an
answer to "do you need YouTube lectures?". It is set on `session.html`, which
opens automatically on install and on every Chrome start (disable with
`promptOnStartup`), and it ends on an alarm at `endsAt`.

| Setting | Default | What it does |
|---|---|---|
| `deepMode` | on | Close feeds, Shorts and embeds while the session runs |
| `sessionMinutes` | 45 | Remembered length |
| `sessionLectures` | no | `no` closes YouTube entirely; `yes` leaves search only |
| `promptOnStartup` | on | Ask the four questions when Chrome starts |

**What deep mode closes**, using `declarativeNetRequest` (network layer, before
any page script runs) plus a content-script layer for YouTube's single-page
navigations that network rules cannot see:

| Surface | No lectures | Lectures allowed |
|---|---|---|
| `/shorts/*` | closed | closed |
| `/embed/*`, `youtube-nocookie.com` | closed | closed |
| home `/`, `/feed`, `/@channel`, `/channel/`, `/playlist`, `/gaming` | closed | closed |
| `/results?search_query=` | closed | **open** |
| `/watch` | closed | open |

With no feed and no recommendations rail, a lecture has to be asked for by name —
that is the difference between a session and a tab you drifted into. Each block
lands on `blocked.html`, which names the door, repeats the goal and the time
left, and offers a search box only when the session allows lectures.

---
## 7. Pomodoro nudge

Driven by the service worker (`chrome.alarms`, `periodInMinutes`), not a content
timer — MV3 service workers are killed aggressively, so `setInterval` is not
usable there.

**Focus and break alternate.** The service worker keeps `{ phase, focusCount }`
in `chrome.storage.local`, keyed by date. A `focus` phase runs for your focus
block length, then hands over to a `break` phase for the break length; the alarm
is re-created at each handover, so the two lengths can differ. The cycle advances
**before** the card is shown, so a dropped message can delay a reminder but can
never stall the cycle. A browser restart mid-block resumes the correct half.

On each alarm:

- If Chrome is **focused** and the active tab has a content script → the content
  script draws a centred glass card inside the page, auto-dismissing after the
  set seconds or on click. It shows which block just ended, how many focus blocks
  you have done today, what comes next, and a thin bar that drains over the
  remaining time.
- Otherwise (Chrome in the background, or a `chrome://` / Web Store tab) → a
  **system notification** via `chrome.notifications`, which the OS draws above
  other windows.

**Size applies to both axes.** `reminderSize` is a percentage of the screen in
width *and* height, and the card uses `min-height`, so a long reminder grows the
card instead of being clipped. (Before 1.8.2 the size set width only — a large
value produced a wide, thin strip: 75% across and nothing like 75% down.)

The nudge adapts to the surface. On **exempt** pages (allow-URL, allow-domain,
active target) it covers **75% of the page** (75vw x 75vh) and is **capped at 5
seconds**. On any other page it keeps the configured size and shows for **at least
5 seconds**. It never appears while the strict-block card is up.

**A browser extension cannot paint a custom overlay over other desktop apps.** The
notification is the closest an extension can get; a true overlay would need a
native desktop build.

---

## 8. The journal

Open it from the popup (**Open my journal**) or from the alert card. It supports:

- adding an entry by hand (what / why / from what);
- search;
- deleting one entry, or all (confirmed);
- **Export** to JSON.

Entries saved from the alert are tagged **distraction**; hand-written ones are
**note**. There is currently **no Import** — see §12.

---

## 9. Where data lives (and what syncs)

| Data | Store | Crosses devices? | Crosses Google accounts? |
|---|---|---|---|
| Extension code | a folder on disk | No | No |
| Settings | `chrome.storage.sync` | Only same Chrome account **and** same extension ID | No |
| Journal entries | `chrome.storage.local` | No | No |
| Pass state, daily counters, target progress | `chrome.storage.local` | No | No |
| Google Sheet + Apps Script | the Google account that made them | No | No |
| Weekly analysis cron | the Sarvam AI account | No | No |

### 9.1 Removal resistance

Chrome does not allow an extension to block its own removal, so there are three
layers, of decreasing honesty and increasing strength:

- **Decoy remove button** (popup → *Remove extension*): shows a removal screen and
deletes nothing. It only catches the path through our popup — `chrome://extensions`
still works. The attempt is logged to the Sheet as `remove_attempt`.
- **Uninstall beacon + heartbeat**: `chrome.runtime.setUninstallURL` opens your
`/exec` URL with `?event=uninstall` on a real uninstall, which `doGet` appends as an
`uninstall` row. A **heartbeat** row is written every 30 minutes, so a *silent*
sheet (no heartbeat, no uninstall row) points to the extension being **disabled**
rather than removed.
- **Enterprise policy** — the only true lock. With a force-install policy the
extension cannot be removed from the UI:

  ```json
  {
    "ExtensionSettings": {
      "<extension-id>": {
        "installation_mode": "force_installed",
        "update_url": "https://clients2.google.com/service/update2/crx"
      }
    }
  }
  ```

  On Windows this lives under `HKLM\SOFTWARE\Policies\Google\Chrome\ExtensionSettings`.
  It needs admin rights, and `force_installed` requires a packaged CRX with an
  `update_url` — an unpacked folder cannot be force-installed, so this is a real
  deployment step (publish or self-host a CRX), not a toggle.

  The heartbeat adds ~48 rows a day to the `Log` tab; filter on `type` when reading.

**The extension-ID catch:** for an *unpacked* extension Chrome derives the ID from
the folder's absolute path. A different device or path yields a different ID, so
`chrome.storage.sync` will not match and **settings do not carry over**. Even on
the same path, `storage.sync` is scoped to the Chrome account, so a different
Google account sees nothing.

The extension reads only the page address and tab visibility. It does not read or
transmit page content. The optional Google Sheet sync is the only path by which
anything leaves the device.

---

## 10. Google Sheet sync

Purpose: the journal and counters live on your machine, which the weekly analysis
cannot read. The Sheet is the bridge — one outbound channel.

### 10.1 Make the sheet and script

1. Create a blank sheet at `https://sheets.new`, name it **FocusRakshak Log**.
   The name matters: the weekly job (§11) looks the sheet up by this exact name.
2. In that sheet: **Extensions → Apps Script**.
3. Replace the editor contents with `apps-script/Code.gs` and **Save**.
4. **Deploy → New deployment →** gear → **Web app**.
5. Set **Execute as: Me** and **Who has access: Anyone**.
6. **Deploy**, then **Authorize access** and approve (it writes only to this one
   spreadsheet).
7. Copy the **Web app URL** — it ends in **`/exec`**.

### 10.2 Wire it into the extension

1. Open the popup → **Weekly analysis sync**.
2. Paste the `/exec` URL into **Sync webhook URL** → **Save**.
3. Click **Send test row**. It must say "Test row sent".
4. Check the sheet's **Log** tab for the row.
5. **Upload existing entries** pushes whatever is already in your journal.

### 10.3 How the transport works

- The POST is made from the **service worker** (extension origin), not the content
  script, so it is **not subject to the host page's CORS policy**. Apps Script does
  not send CORS headers; a page-origin fetch would be rejected.
- `Content-Type: text/plain` keeps it a CORS-simple request (no preflight, which
  Apps Script's `doPost` does not handle).
- The `host_permissions: ["<all_urls>"]` you granted makes the cross-origin POST
  legal from the extension.
- The 302 redirect to `script.googleusercontent.com` is followed transparently.
- Each save appends a row: `receivedAt, type, date, ts, kind, what, why, from,
  passesUsed, shortsViewed, meta`.

### 10.4 What `meta` holds (v1.8.2)

The ten columns say *what happened*. They never said *under what conditions*, so a
quiet week and a broken week both looked like an empty stretch of `distraction`
rows. Every row now also carries a JSON `meta` cell:

| Row `type` | When it is written | What `meta` adds |
|---|---|---|
| `settings` | install, update, every browser start | full effective settings: scalars verbatim, lists as `count` + `hash`, `changed` = keys differing from defaults. `syncUrl` masked to `set`/`empty` |
| `settings_change` | every `storage.sync` write | `key`, `old`, `new`, `default`, `isDefaultNow` |
| `card` | each guard decision | trigger, page host/path/title/channel, visible seconds, passes left, pass/cooldown state, and for YouTube the classifier `category` with the video's watched seconds |
| `card` with `kind=suppressed` | a trigger was met but no card appeared | why it was suppressed — inside a pass window, or a card was already open |
| `entry` / `pass` | note saved, pass granted | the same page and pass context; `pass` rows also now carry `ts` |

`kind=suppressed` is the row that separates "you were blocked" from "the guard
never fired". Nothing in the guard changed to add this — same triggers, same
thresholds, same classifier; the rows are new, the behaviour is not.

The column is added **in place** by `ensureLog()` in `Code.gs`: if the header row
has no `meta`, it is written into the next free column. Existing rows keep their
ten cells, so anything reading columns by name keeps working.

**Security note:** with *Who has access: Anyone*, anyone holding the URL can append
rows to that sheet. Keep the URL private. It cannot read your sheet or touch
anything else.

**Leave the field blank** to stay fully local — the extension works fine without
sync; the weekly job then has nothing to read.

---

## 11. Weekly analysis with Sarvam AI

### 11.0 What this is (and what it is not)

The weekly analysis is **not code in the extension**. The extension never talks to
Sarvam — it only appends rows to your Google Sheet (§10). The analysis is a
**scheduled job on a Sarvam AI account** that reads that Sheet under your own
authorization.

So there are two separate halves, and each one can fail on its own:

| Half | Runs on | Talks to |
|---|---|---|
| Writing the log | your browser (the extension) | your Google Sheet |
| Reading the log | your Sarvam AI account | your Google Sheet |

The Sheet is the only thing they share. If the extension half is not set up, the
job has nothing to read.

### 11.1 Before you start

- §10.1–10.2 done: sheet created, Apps Script deployed, `/exec` URL saved in the
  popup, and **Send test row** returned "Test row sent".
- The sheet is named **FocusRakshak Log**, exactly. The job finds it by name.
- You are signed in to the Sarvam AI account that should own the job.

### 11.2 Connect Google Sheets

1. Sign in to your Sarvam AI account and open the assistant.
2. Find the **Google Sheets** connector and click **Connect**.
3. Sign in with the **same Google account that owns the sheet** — the one you used
   in §10.1. A different Google account sees a different Drive and will report
   that the spreadsheet does not exist.
4. Approve the access it asks for. It is read access to the sheets you pick.
5. Confirm the connector now shows as connected, not pending.

### 11.3 Check the connection before you schedule anything

Scheduling a job against a broken connection just means a silent failure every
Saturday. Prove the read works first. Ask the assistant:

> Read my "FocusRakshak Log" sheet, Log tab, and show me the header row and the
> last three rows.

It is working if you get back the header `receivedAt, type, date, ts, kind, what,
why, from, passesUsed, shortsViewed` and real dates. If it says no spreadsheet was
found, see §11.6 — it is almost always the wrong Google account.

### 11.4 Schedule the weekly job

Ask the assistant to create a recurring job, and paste a brief along these lines.
Edit the day and time to suit you.

> Every Saturday at 10:00 IST, read the "FocusRakshak Log" Google Sheet, Log tab
> (columns: receivedAt, type, date, ts, kind, what, why, from, passesUsed,
> shortsViewed, meta). Read the `meta` column too: it carries the settings that
> were live, so you can tell a quiet week from a week where the guard did not fire. Analyse the last 7 days: total distraction entries, the most
> frequent 'what' triggers, the 'from' they were pulled away from, any time-of-day
> or day-of-week pattern, traction vs distraction counts, passes used per day, and
> the week-on-week trend. Give a short, warm read-out, end with one clear insight
> and one suggested tweak, and ask before changing any code. If the sheet is empty
> or cannot be read, say so briefly and ask for the journal export instead.

Two details worth stating explicitly in the brief, because they are the usual
silent failures:

- **State the timezone.** "10:00 IST", not "10:00". A schedule inherits the
  account's timezone and a bare time is ambiguous.
- **Name the tab.** The script writes to `Log`; a job left to guess may read the
  first visible tab instead.

### 11.5 The first run — check it before you trust it

Run the job once by hand before waiting a week for it.

- It should come back with **numbers**, not a description of what it would do.
- Check that it reports seven days, not the whole history.
- **Clear the demo rows.** If the read-out mentions `Lorem`, `Ipsum`, `Dolor` or
  "FocusRakshak test row", delete those rows from the Log tab and run it again.
  They are setup artefacts and they skew every count.

### 11.6 Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| "Spreadsheet not found" | connected a different Google account | reconnect with the account that owns the sheet |
| Connects, but no rows come back | sheet is empty; sync never enabled | finish §10.2, then **Upload existing entries** |
| Numbers look inflated or odd | demo/test rows still in the Log tab | delete them (§11.5) |
| Job never fires | it was scheduled on a different Sarvam AI account | recreate it on the account you actually use (§13.3) |
| Fires at the wrong hour | timezone | edit the brief to say "IST" explicitly |
| Assistant offers to change the extension | it has no write access to your code | have it describe the change; apply it yourself |

### 11.7 What it can and cannot do

- It reads **only** the sheet you authorized. It cannot see your local journal,
  your settings, or your browsing.
- It cannot change the extension, its code or its settings. Any tweak it suggests
  is text you choose to act on.
- The cron does **not** transfer between Sarvam AI accounts. Moving accounts means
  reconnecting Sheets and recreating the schedule — see §13.3.

---

## 12. Reporting a problem

The popup has a **Report a problem** button, and the alert card carries the same
link. Both open `report.html`: a short form — what kind of report, what happened,
and an optional email if you want a reply — with the extension version and your
platform attached automatically. Nothing else is collected.

There are two delivery paths, chosen on page load:

| `REPORT_URL` in `background.js` | What the button does |
| --- | --- |
| empty (default) | Opens a pre-filled Gmail compose tab to `REPORT_EMAIL`. No setup. |
| set | POSTs silently through the service worker; nothing opens. |

**To receive reports silently**, open `apps-script/Code.gs`, set `REPORT_INBOX` to
your address, deploy it as a Web app with access **Anyone**, then paste that
`/exec` URL into `REPORT_URL` in `background.js`. Reports are mailed to you and
also filed on a **Reports** tab, kept separate from the Log tab so the weekly
analysis stays clean. The first send asks for the `MailApp` permission.

The report form needs no `tabs` permission: the popup uses `window.open` on an
extension URL.

---

## 13. Moving to a new device or account

### 13.1 What carries

| Thing | Carries automatically? | How to move it |
|---|---|---|
| Extension code | No | Copy the `shorts-guard` folder (or the zip) and Load unpacked |
| Settings | **No** | Re-enter manually (no export/import yet) |
| Journal | **No** | **Export** JSON as a backup; re-add entries manually (no import yet) |
| Pass/counter/target state | No | Resets; nothing to move |
| Google Sheet + Apps Script | No | Recreate on the target Google account (§10.1) |
| Weekly cron | No | Recreate on the target Sarvam AI account (§11) |

> **Known gap:** settings and journal have no Import yet. On a new device you must
> re-enter settings, and re-add journal entries by hand (keeping the exported JSON
> as your record). Adding Export/Import of settings + journal would reduce a
> migration to: load unpacked → Import → paste webhook URL.

### 13.2 Same Google account, new device

1. Copy the `shorts-guard` folder to the new device (or unzip it there).
2. `chrome://extensions` → Developer mode → **Load unpacked** → select the folder.
3. Allow the all-sites permission.
4. Re-enter your settings (they will not have synced — see §9).
5. Reuse the **same** Sheet and the **same** `/exec` URL; paste it into the popup.
6. The journal starts empty on this device (local store).

### 13.3 Different Google account (and/or different Sarvam AI account)

1. Do §12.2 steps 1–3 on the new device.
2. On the **new Google account**, create a fresh **FocusRakshak Log** sheet and
   deploy `Code.gs` as a Web app (Execute as Me, Access Anyone). Copy its `/exec`
   URL.
   - Alternatively, share the existing sheet with the new account and redeploy the
     script under it — but the deployment belongs to whoever deploys it.
3. Paste the new `/exec` URL into the popup → **Save** → **Send test row**.
4. In the **new Sarvam AI account**, connect **Google Sheets** to that Google
   account and recreate the weekly job (§11).
5. Re-enter settings on the new device.

### 13.4 Two devices at once

Both can run independently. If both point at the **same** Sheet, both append to the
same `Log` tab — the analysis simply sees rows from both. They do not share
settings, journal, pass state or cooldowns; those are per-device local/sync data.

---

## 14. Troubleshooting

**Nothing lands in the Sheet.**
- The **Sync webhook URL** is in the **popup**, not the journal page.
- Press **Send test row** and read the exact message:
  - *"No sync URL set"* → the field didn't save.
  - *"Endpoint returned an HTML page"* → the deployment's **Who has access** is not
    **Anyone** (you got a Google sign-in page).
  - *"Request failed before any response"* → wrong URL; it must end in `/exec`.
  - *"Endpoint replied but not with {ok:true}"* → the script errored; check the
    Apps Script **Executions** log.
- Edited `Code.gs` after deploying? You must **Deploy → Manage deployments → New
  version**; the old `/exec` serves the old code.
- Raw errors: `chrome://extensions` → the extension card → **service worker** →
  Console.

**The alert never appears.**
- The site may be exempt (allow domain / allow URL / active target) or strictly
  blocked (which shows the Blocked card instead).
- A pass window may be active, or you may be inside the nightly cutoff window.
- The tab must be **visible**; the timer pauses when hidden.

**Traction is greyed out.** Read the line under the buttons — it states the reason
(cooling down / no passes after HH:00 / daily cap reached).

**No Pomodoro notification when Chrome is in the background.** Check the OS
Do-Not-Disturb / Focus Assist, and that Chrome is allowed to send notifications.

**Permission missing.** Re-grant *read and change all sites* from the extension
card if Chrome reset it after an update.

---

## 15. Honest limits

- It is **friction, not a lock** — you can disable the extension at any time. It
  works because removing it is a deliberate act.
- A browser extension **cannot draw over other desktop applications**; the
  Pomodoro fallback is an OS notification, subject to Do-Not-Disturb.
- **Count-based detection is YouTube-Shorts-specific** (URL shape `/shorts/<id>`).
  Other infinite feeds are covered only by the time-based trigger.
- Settings do **not** survive a device/account move (see §9); journal has Export
  but no Import.
- Desktop Chrome-family browsers only (Chrome, Edge, Brave, Opera).

---

## 16. File map

```
manifest.json      MV3 manifest (storage, alarms, notifications, <all_urls>)
SETUP.md           the whole install, screen by screen, with what you should see
AI_SETUP_PROMPT.md prompt that makes an assistant read this repo and guide you
defaults.js        every default value, in one place — loaded by the content
                   scripts, the popup and the service worker
background.js      service worker: Pomodoro alarm; Google Sheet POST transport;
                   report transport
content.js         page guard: triggers, alert, block card, targets, nudge
styles.css         overlay + nudge styling
popup.html/js      settings UI + sync test/backfill
journal.html/js    the local journal
report.html/js     user report form (animated) that mails the author
icons/             extension + notification icons
apps-script/
  Code.gs          Google Sheets webhook + report inbox (paste into Apps Script)
  README.md        one-time sync setup
```
