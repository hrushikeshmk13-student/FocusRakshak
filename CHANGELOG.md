# Changelog

## Version rule

1.7.19 → 1.8 → 1.8.1 → 1.8.2 → 1.8.3 (shipped). **The release after 1.8.3 ships as 1.8.4.**

The patch number is not rolled on automatically.

`manifest.json` is the single source of truth. The popup title
(`popup.js`), the journal footer (`journal.js`) and the report page all read the
version from `chrome.runtime.getManifest()`, so bumping the manifest is the only
edit a release needs.

## 1.8.4 — 2026-12-30

**Deep mode stops being soft.** Eight holes were left after 1.8.3: the way out was
one click, blocked attempts left no row, search was unguarded, and the rules
stopped at YouTube.

- **Blocked attempts are logged.** `blocked.html` now writes one `type=blocked`
  row per landing (reason, goal, minutes left, the URL you came from). The Sheet
  can finally tell "never tempted" from "blocked twenty times".
- **Ending a session costs something** (`endpact.js`). Both the popup and the
  block page now ask you to type the goal back and wait five seconds before the
  session ends — an effort pact for the one moment you should not trust yourself.
- **Turning deep mode off at the start waits too.** The start button on
  `session.html` counts down five seconds and says what it is about to do.
- **"Allow this channel" is session-scoped.** From a block card it now adds the
  channel to the session, not to the permanent list, and it is logged
  (`type=allow_channel`). Outside a session it stays permanent.
- **The search page is guarded.** In deep mode every result card is classified
  before you click; a distraction result is hidden. The Shorts filter chip is
  hidden too.
- **A /watch page must come from a search.** In lectures mode a video is allowed
  only if you reached it from `/results` (or from another video in the same tab);
  a typed or pasted link lands on the `video` block page.
- **The classifier matches whole words.** "fun" no longer matches "function",
  "cell" no longer matches "excellent"; and "system" only counts when another
  education keyword has already matched.
- **Deep mode reaches past YouTube.** The home and scroll feeds of Instagram,
  X/Twitter, Facebook, Reddit and Snapchat are closed while the session runs
  (`FOCUS_DEEP.otherFeeds`); the rest of each site stays open. `music.youtube.com`
  is in the home-page rule too.

## 1.8.3 — 2026-12-30

**Deep mode now closes the doors it left open.** Deep mode was confirmed working
on 2026-12-30. This release fixes the leaks the search page still had, and puts
the closed paths in one place instead of two.

- **The Shorts shelf on the search page is hidden.** The network rules closed
  `/shorts`, but the Shorts shelf and the Shorts cards that YouTube renders
  inside `/results` and the watch page were never touched. `html.sg-deep` now
  hides them, plus the end-screen cards and the suggested-video prompt on the
  player.
- **Autoplay is switched off in deep mode.** With autoplay on, the hidden
  recommendations rail still played the next video when a lecture ended.
- **YouTube's own navigation is the hook.** `yt-navigate-start` /
  `yt-navigate-finish` redirect a Short the moment the URL changes, instead of
  the next 1-second beat — which used to let a Short play for up to a second.
- **`deep.js`: one rule table, three readers.** The service worker, the content
  script and the new frame guard all read `FOCUS_DEEP`; `background.js` and
  `content.js` used to keep separate copies of the closed paths that could
  drift apart.
- **`deep-frame.js`: the frame guard.** Runs at `document_start` in every
  youtube.com iframe and applies the same table to the frame's own path.
- **The block card shows the session quote** (`sessionQuote()`), not the
  global one — the same line the alert card already showed.

## 1.8.2 — 2026-12-19

**The log now records the conditions, not only the events.** A quiet week and a
broken week used to look identical in the Sheet: both were an empty stretch of
`distraction` rows. Every row now carries a `meta` JSON cell, and three new row
types say what the extension was doing at the time.

- **`type=settings` — full effective settings snapshot.** Logged on install,
  update and every browser start. Scalars verbatim; lists as `count` + `hash` so
  no keyword list is copied into the Sheet. `syncUrl` is masked to `set`/`empty`.
  `changed` names every key that differs from `FOCUS_DEFAULTS`.
- **`type=settings_change` — one row per key changed**, with `old`, `new`,
  `default` and `isDefaultNow`. Fires on every `storage.sync` write, so a
  threshold edited in the popup is no longer invisible to the weekly read-out.
- **`type=card` — every guard decision**, including `kind=suppressed` rows for a
  trigger that was met but showed no card (inside a pass window, or a card was
  already open). This is the row that separates "blocked" from "missed".
- **`type=entry` and `type=pass` rows gain context**: host, path, page title,
  channel, visible seconds, passes left, passes used today, cooldown remaining.
- **`type=pass` rows now carry `ts`.** They never did — every pass in the Sheet
  had an empty timestamp, so passes could not be placed in time.
- **Heartbeats carry `v` and `settingsHash`**, so two beats alone show whether
  the settings moved in between.
- **Apps Script: new `meta` column (11th).** Added in place by `ensureLog()`, so
  existing rows and any analysis reading the first ten columns by name are
  untouched. Re-deploy the web app after pasting the new `Code.gs`.

No guard behaviour changed: same triggers, same thresholds, same classifier.
This release only adds rows.

### Deep mode, sessions and the first-run questions

- **A session is the unit of intent.** Why you are here, for how long, and whether
  you need YouTube lectures. It lives in `chrome.storage.local`, ends on a
  `chrome.alarms` deadline, and is written to the Sheet as `type=session`
  (start and end, with goal, minutes, lectures and deep).
- **First-run setup is the same page.** On install, `session.html` opens with
  nothing pre-selected: pick a goal (or type one), pick a length, answer the
  lecture question, choose a line for the card from five, or write your own.
  On later Chrome starts it reopens and restores the last answers, so a session
  is two clicks.
- **The card repeats the goal back.** The alert card now carries
  `Here for: <goal> · <n> min left`, uses the session's line instead of the
  stored quote, and deep mode always hides the YouTube recommendations rail.
- **Deep mode closes what has no end**, via `declarativeNetRequest` in the
  network layer, before any page script runs:
  - `/shorts/*` — closed in every deep session, whatever the lecture answer.
  - `/embed/*` and `youtube-nocookie.com` — the same video in a frame is still
    the same video, so frames are closed too.
  - **No lectures** → every youtube.com page, search included.
  - **Lectures allowed** → search is the only door: home, `/feed`, `@channel`,
    `/channel/`, `/playlist`, `/gaming` and `/hashtag/` are closed; `/results`
    and `/watch` stay open, and with no feed there is no next video to fall into.
  - Single-page navigations (clicking a Short, the logo, a sidebar card) are
    caught by the content script, which `declarativeNetRequest` cannot see.
- **Every block explains itself.** The redirect lands on `blocked.html`, which
  names the door that was closed, repeats the goal and the time left, and — only
  when the session allows lectures — offers one way forward: a search box.
- Popup gains a live session card: goal, countdown, lecture answer, and
  New/End buttons.
- **Fixed before release: an expired session could leave YouTube closed.** The
  startup path returned early when `promptOnStartup` was off, before it cleared a
  session that had expired while Chrome was shut — so the dynamic rules stayed
  standing with no session left to end and nothing on screen to explain it.
  Startup now always reconciles first (clear if expired, re-assert if still
  running) and only then decides whether to ask the four questions.

### Popup, Pomodoro and the default line

- **Popup rebuilt in glass.** 366 px wide, gradient backdrop on a fixed layer,
  translucent cards with a blurred backdrop, 19–26 px radii, pill inputs with a
  focus ring, and a live preview of the line that will appear on the card.
  Organised into nine collapsible sections with a sticky header and a sticky save
  bar; the repeated two-column rows collapsed into one `.grid` component, so the
  same 45 controls take noticeably less markup and less scrolling.
- **Default line rewritten.** `quote` is now "You came here on purpose. Is it
  still on purpose?" A stored quote that still equals the 1.8.1 default is
  migrated on update; a quote you wrote yourself is never touched.
- **Pomodoro is now a cycle, not a nag.** Focus blocks and breaks alternate
  (`pomodoroMinutes` / new `breakMinutes`), the phase is persisted per day, and
  the alarm period changes with the phase. The card shows which block ended, the
  day's focus-block count, what comes next, and a bar that drains over the
  remaining seconds. New `breakText` setting; `reminderText` is the focus-phase
  text. Both defaults are longer and say what to actually do.
- **Fixed: the card filled 75% across but not down.** `reminderSize` set width
  only, so a large value produced a wide, thin strip. Size now drives both axes
  and the card uses `min-height`, so it fills its share of the screen and still
  grows for long text instead of clipping it. `box-sizing: border-box` keeps the
  padding inside the percentage. Measured in Chrome: size 75 → 75.0% × 75.0%,
  centred, no overflow; the 75 vw/vh variant on exempt pages likewise.
- Pomodoro cards are logged too (`type=pomodoro`, with phase, block count, next
  phase and size), so the weekly read-out can line a distraction up against a
  block ending.

## 1.8.1 — 2026-12-06

- **`funKeywords` rebuilt from the 590-title corpus.** 25 → 60 single words, no
  phrases. The big one is `short`, which catches shorts, shortvideo, shortsviral,
  funnyshorts, shortsfeed and footballshorts in a single substring. Also added
  the Shorts/Reels vocabulary (viral, trending, tranding, reels, fyp, …), kids
  content (rhymes, nursery, kids, children, baby, cartoon, toys, cute), music
  (music, remix, bhojpuri, dubbed, film), gaming (game, minecraft, roblox, gta,
  squid) and comedy (fun, humor, skit, family, magic).
- **Phrases removed.** `music video` is covered by `music`; `web series` became
  `series`. No multi-word entry is left in `funKeywords`.
- Measured with the real `classifyVideo` over all 590 titles: **58.3% caught as
  entertainment**, up from 39.2%. Film & Animation 84%, Kids 82%, Sports 68%.

## 1.8 — 2026-12-06

A debugging pass over every code path. Five defects found and fixed.

- **One copy of the defaults.** `defaults.js` is now the single source of truth,
  loaded first in the content-script bundle, before `popup.js`, and
  `importScripts`'d by the service worker. `popup.js` had drifted: it still held
  the old 10-channel / 56-keyword lists, so opening the popup on a profile
  without saved settings and pressing **Save** wrote `byju`, `vedantu` and the
  pre-medical keyword list back over the new defaults. `background.js` held a
  third copy in `MIGRATE_LISTS`; that now points at the shared lists too.
- **`reaction` was in both keyword lists**, so it scored 1 for fun and 1 for
  edu, and the `fun > edu` rule sent every reaction video to "moderate" — a
  7-minute pass instead of 2. Removed from `eduKeywords`; chemistry titles still
  classify as educational on their other keywords.
- **"Allow this channel" could allow the wrong channel.** The block card is
  reused between videos and only its text was updated, while the button stayed
  bound to the first video's channel. It is now rebuilt per video.
- **Focus-target progress read the UTC date.** `renderProgress()` compared
  against `toISOString()`, while everything else uses the local date, so between
  00:00 and 05:30 IST every target showed 0 minutes. Now uses a local
  `todayKey()`.
- **`showAlert()` could stack on a block card**, since both use
  `id="sg-overlay"`. It now clears any block card first.

Still open: the 36 single-word `funKeywords` additions from the corpus audit
(39.2% → 58.0% on 590 titles). See `FocusRakshak_keyword_audit.xlsx`.

## 1.7.19 — 2026-12-06

The build previously numbered 7.14, renumbered to 1.7.19.

- **Report a problem.** New `report.html` + `report.js`: pick a kind, describe
  what happened, optionally leave an email. Version and platform attach
  automatically. Reachable from the popup and the alert card.
- **Two delivery paths.** With `REPORT_URL` empty (default) the form opens a
  pre-filled Gmail compose tab; with it set, the report POSTs through the
  service worker and nothing opens. `Code.gs` gains `handleReport()`, which
  mails `REPORT_INBOX` and files the report on its own **Reports** tab.
- **Pass popup asks what you were working on.** A single dropdown —
  chemistry / maths / botany / other — must be answered before Traction
  unlocks. The answer is written to the pass row as `what`, with
  `kind: traction`.
- **Channel and keyword defaults** set to the user's own lists: 11 never-block
  channels and 67 educational keywords, also merged into `MIGRATE_LISTS` so
  existing installs pick them up on update.
