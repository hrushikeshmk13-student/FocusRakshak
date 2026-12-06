# Changelog

## Version rule

**The release after 1.7.19 ships as 1.8 — not 1.7.20.**

The patch number is not rolled on automatically. When 1.8 is cut, the next one
starts at 1.8.1.

`manifest.json` is the single source of truth. The popup title
(`popup.js:73`), the journal footer (`journal.js:143`) and the report page all
read the version from `chrome.runtime.getManifest()`, so bumping the manifest is
the only edit a release needs.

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

## 1.8 — next

Not yet cut.

- Pending: apply the 36 single-word `funKeywords` additions and fix the
  `reaction` collision between `funKeywords` and `eduKeywords`. Measured on a
  590-title corpus at 39.2% → 58.0% catch rate. See
  `FocusRakshak_keyword_audit.xlsx`.
