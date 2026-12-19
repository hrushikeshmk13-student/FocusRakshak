// FocusRakshak service worker — Pomodoro nudge + Google Sheet sync transport.

// Classic worker: pull in the shared defaults before anything reads them.
importScripts("defaults.js");

const DEFAULTS = FOCUS_DEFAULTS;


/* ---------------- Report inbox ---------------- */
// Where user reports are POSTed. Paste the Apps Script /exec URL of a deployment
// whose REPORT_INBOX is your own address (see apps-script/Code.gs). While this
// is empty the report page falls back to opening a pre-filled Gmail compose tab,
// which needs no deployment at all.
const REPORT_URL = "";

/* ---------------- Settings migration ---------------- */
// Stored lists shadow DEFAULTS, so an upgrade would otherwise keep the old, thin
// keyword coverage. Merge the new entries into whatever is stored.
const MIGRATE_LISTS = {
  eduChannels: FOCUS_DEFAULTS.eduChannels,
  eduKeywords: FOCUS_DEFAULTS.eduKeywords,
  funKeywords: FOCUS_DEFAULTS.funKeywords
};

// The shipped 1.8.1 default line, replaced in 1.8.2. Only a stored value that
// still equals it is migrated — a quote you wrote yourself is never touched.
const OLD_QUOTE = "You said you'd study. Is this moving you forward?";

async function migrateQuote() {
  const cur = await chrome.storage.sync.get({ quote: "" });
  if (cur.quote === OLD_QUOTE) {
    await chrome.storage.sync.set({ quote: DEFAULTS.quote });
    return true;
  }
  return false;
}

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason !== "update" && details.reason !== "install") return;
  await migrateQuote();
  const cur = await chrome.storage.sync.get(Object.keys(MIGRATE_LISTS));
  const next = {};
  for (const key of Object.keys(MIGRATE_LISTS)) {
    const existing = Array.isArray(cur[key]) ? cur[key] : [];
    const merged = Array.from(new Set([...existing, ...MIGRATE_LISTS[key]]));
    if (merged.length !== existing.length) next[key] = merged;
  }
  if (Object.keys(next).length) chrome.storage.sync.set(next);
});

/* ---------------- Settings context logging (v1.8.2) ---------------- */
// The Log tab recorded events without recording the conditions they happened
// under, so a quiet week and a broken week looked the same. These rows close
// that gap. Nothing here changes guard behaviour; it only adds rows.
//   type=settings         full effective settings snapshot (install/start/update)
//   type=settings_change  one row per key changed, with old, new and default
//   type=heartbeat        now carries version + settings fingerprint

function trimVal(v, n) {
  if (v === undefined || v === null) return "";
  var s = typeof v === "string" ? v : JSON.stringify(v);
  if (!s) return "";
  return s.length > n ? s.slice(0, n) + "\u2026" : s;
}

async function logSettingsSnapshot(reason) {
  try {
    const s = await chrome.storage.sync.get(DEFAULTS);
    const snap = focusSnapshot(s);
    await doSync({
      type: "settings",
      date: dateOf(Date.now()),
      ts: Date.now(),
      kind: "snapshot",
      what: reason || "snapshot",
      why: snap.changed.length ? "changed: " + snap.changed.join(", ") : "all defaults",
      from: "background",
      meta: snap
    });
  } catch (e) {
    /* logging must never break the guard */
  }
}

function logSettingChanges(changes) {
  Object.keys(changes)
    .filter((k) => k in DEFAULTS)
    .forEach((k) => {
      const c = changes[k];
      const def = DEFAULTS[k];
      doSync({
        type: "settings_change",
        date: dateOf(Date.now()),
        ts: Date.now(),
        kind: k,
        what: k,
        why: trimVal(c.oldValue, 120) + " \u2192 " + trimVal(c.newValue, 120),
        from: "settings",
        meta: {
          logSchema: FOCUS_LOG_SCHEMA,
          key: k,
          old: focusMask(k, c.oldValue),
          new: focusMask(k, c.newValue),
          default: focusMask(k, def),
          isDefaultNow: JSON.stringify(c.newValue) === JSON.stringify(def),
          at: new Date().toISOString()
        }
      });
    });
}

chrome.runtime.onInstalled.addListener((d) => {
  logSettingsSnapshot(d && d.reason ? d.reason : "install");
});
chrome.runtime.onStartup.addListener(() => logSettingsSnapshot("startup"));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync") logSettingChanges(changes);
});

// Heartbeat: version + settings fingerprint, so two beats alone show whether
// the settings moved in between.
async function heartbeat() {
  const s = await chrome.storage.sync.get(DEFAULTS);
  const snap = focusSnapshot(s);
  return doSync({
    type: "heartbeat",
    date: dateOf(Date.now()),
    ts: Date.now(),
    meta: {
      v: chrome.runtime.getManifest().version,
      logSchema: FOCUS_LOG_SCHEMA,
      settingsHash: focusHash(JSON.stringify(snap.scalars) + JSON.stringify(snap.lists)),
      changed: snap.changed
    }
  });
}

/* ---------------- Pomodoro nudge ---------------- */

// ---- Pomodoro cycle state ----
// phase = what you should be doing right now. "focus" runs for pomodoroMinutes,
// "break" for breakMinutes; the alarm is re-created at each handover so the two
// lengths can differ. Persisted, so a browser restart mid-block resumes the
// right half of the cycle instead of restarting the count.
const POMO_DEFAULT = { date: "", phase: "focus", focusCount: 0 };

async function pomoState() {
  const d = await chrome.storage.local.get({ pomodoroState: null });
  const today = dateOf(Date.now());
  const st = d.pomodoroState;
  if (!st || st.date !== today) return { date: today, phase: "focus", focusCount: 0 };
  return { date: today, phase: st.phase === "break" ? "break" : "focus", focusCount: st.focusCount || 0 };
}

async function schedule() {
  const s = await chrome.storage.sync.get(DEFAULTS);
  await chrome.alarms.clear("pomodoro");
  if (!s.pomodoroEnabled) return;
  const st = await pomoState();
  const mins = st.phase === "break" ? Number(s.breakMinutes) || DEFAULTS.breakMinutes : Number(s.pomodoroMinutes) || DEFAULTS.pomodoroMinutes;
  if (mins >= 1) chrome.alarms.create("pomodoro", { periodInMinutes: mins });
}

chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.storage.onChanged.addListener((_c, area) => {
  if (area === "sync") schedule();
});
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === "pomodoro") fire();
  if (a.name === "heartbeat") heartbeat();
  if (a.name === "sessionEnd") endSession("time up");
});

/* ---------------- Deep mode: session + network rules ---------------- */
// A session is a promise with a clock on it: why you are here, for how long, and
// whether you need YouTube for it. While it runs, deep mode closes the surfaces
// that have no natural end — Shorts, embeds, the home feed, channel pages and
// playlists — using declarativeNetRequest, which acts in the browser's network
// layer before any page script runs.
//
// Search stays open when the session allows lectures, and it becomes the only
// door: there is no feed to scroll, so every video has to be asked for by name.

const DEEP_RULE_BASE = 900;
const DEEP_RULE_MAX = DEEP_RULE_BASE + 60;
const YT = "||youtube.com";

// One redirect rule. `url` is used rather than `extensionPath` so the reason can
// travel in the query string and the block page can explain itself.
function redirectRule(reason, condition, priority) {
  return {
    id: 0, // assigned by the caller
    priority: priority || 3,
    action: {
      type: "redirect",
      redirect: { url: chrome.runtime.getURL("/blocked.html?reason=" + reason) }
    },
    condition
  };
}

function deepRulesFor(session) {
  const nav = ["main_frame", "sub_frame"];
  const out = [];
  let id = DEEP_RULE_BASE;

  const add = (reason, condition, priority) => {
    const r = redirectRule(reason, condition, priority);
    r.id = id++;
    out.push(r);
  };

  // Closed in every deep session, whatever the lecture answer.
  add("shorts", { urlFilter: YT + "/shorts", resourceTypes: nav }, 5);
  add("embed", { urlFilter: YT + "/embed/", resourceTypes: nav }, 5);
  add("embed", { urlFilter: "||youtube-nocookie.com/", resourceTypes: nav }, 5);

  if (session.lectures !== "yes") {
    // No lectures needed: YouTube is closed outright, search included.
    ["||youtube.com^", "||m.youtube.com^", "||music.youtube.com^", "||youtu.be^"].forEach((f) => {
      add("youtube", { urlFilter: f, resourceTypes: nav }, 8);
    });
    return out;
  }

  // Lectures needed: search is the only door. Everything that exists to be
  // browsed is closed; /results and /watch stay open.
  add("feed", { regexFilter: "^https?://(www\\.|m\\.)?youtube\\.com/?(\\?.*)?$", resourceTypes: nav }, 4);
  [
    YT + "/feed",
    YT + "/@",
    YT + "/channel/",
    YT + "/playlist",
    YT + "/gaming",
    YT + "/hashtag/",
    "||m.youtube.com/feed",
    "||m.youtube.com/@",
    "||m.youtube.com/playlist"
  ].forEach((f) => add("feed", { urlFilter: f, resourceTypes: nav }, 4));

  return out;
}

async function applyDeepRules() {
  if (!chrome.declarativeNetRequest) return;
  const d = await chrome.storage.local.get({ session: null });
  const s = d.session;
  const live = s && s.deep && s.endsAt > Date.now();
  const rules = live ? deepRulesFor(s) : [];
  let removeRuleIds = [];
  try {
    const old = await chrome.declarativeNetRequest.getDynamicRules();
    removeRuleIds = old.filter((r) => r.id >= DEEP_RULE_BASE && r.id < DEEP_RULE_MAX).map((r) => r.id);
  } catch (e) {
    removeRuleIds = [];
  }
  try {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: rules });
  } catch (e) {
    // A rejected rule must never leave the session unenforced elsewhere.
    console.warn("FocusRakshak: could not apply deep rules", e);
  }
}

async function getSession() {
  const d = await chrome.storage.local.get({ session: null });
  return d.session || null;
}

async function logSession(event, session) {
  try {
    await doSync({
      type: "session",
      date: dateOf(Date.now()),
      ts: Date.now(),
      kind: event,
      what: String(session.goal || "").slice(0, 120),
      why: String(session.reason || (session.minutes + " min" ) || "").slice(0, 120),
      from: (session.deep ? "deep" : "normal") + "/" + (session.lectures === "yes" ? "lectures" : "no-lectures"),
      meta: {
        logSchema: FOCUS_LOG_SCHEMA,
        event,
        goal: session.goal,
        minutes: session.minutes,
        lectures: session.lectures,
        deep: !!session.deep,
        startedAt: session.startedAt,
        endsAt: session.endsAt,
        endedAt: event === "end" ? Date.now() : null,
        reason: session.reason || null,
        v: chrome.runtime.getManifest().version
      }
    });
  } catch (e) {
    /* logging never blocks a session */
  }
}

function broadcast(msg) {
  chrome.tabs.query({}, (tabs) => {
    (tabs || []).forEach((t) => {
      if (t.id == null) return;
      chrome.tabs.sendMessage(t.id, msg, () => void chrome.runtime.lastError);
    });
  });
}

async function startSession(session) {
  if (!session || !session.endsAt) return { ok: false, error: "Malformed session." };
  await chrome.storage.local.set({ session });
  await applyDeepRules();
  await chrome.alarms.clear("sessionEnd");
  chrome.alarms.create("sessionEnd", { when: Math.max(Date.now() + 1000, session.endsAt) });
  logSession("start", session);
  broadcast({ type: "sessionChanged" });
  return { ok: true };
}

async function endSession(reason) {
  const s = await getSession();
  await chrome.storage.local.set({ session: null });
  await applyDeepRules();
  await chrome.alarms.clear("sessionEnd");
  if (s) logSession("end", Object.assign({}, s, { reason: reason || "ended" }));
  broadcast({ type: "sessionChanged" });
  return { ok: true };
}

function openSessionPrompt() {
  const url = chrome.runtime.getURL("session.html");
  chrome.tabs.query({}, (tabs) => {
    const open = (tabs || []).find((t) => t.url === url || (t.url || "").startsWith(url));
    if (open && open.id != null) {
      chrome.tabs.update(open.id, { active: true });
      return;
    }
    chrome.tabs.create({ url });
  });
}

// Chrome start: ask the four questions again. An expired session is closed first
// so the rules cannot outlive the clock.
// Runs at every browser start and after every install, whatever the prompt
// setting says. A session that expired while Chrome was closed must not leave
// its network rules standing — that would close YouTube with nothing on screen
// to explain why, and no session left to end.
async function reconcileSession() {
  const sess = await getSession();
  if (sess && sess.endsAt <= Date.now()) {
    await endSession("time up while Chrome was closed");
  } else {
    // Self-healing: re-assert the rules for a session that is still running,
    // in case a previous apply failed or the extension was reloaded.
    await applyDeepRules();
  }
  return getSession();
}

async function onStartupPrompt() {
  await reconcileSession();
  const s = await chrome.storage.sync.get(DEFAULTS);
  if (s.promptOnStartup === false) return;
  const sess = await getSession();
  if (sess) return; // already mid-session
  openSessionPrompt();
}

chrome.runtime.onStartup.addListener(onStartupPrompt);
chrome.runtime.onInstalled.addListener(async (d) => {
  await reconcileSession();
  if (d.reason === "install") openSessionPrompt();
});

/* ---------------- Removal resistance ---------------- */
// setUninstallURL fires only on a real uninstall. A missing heartbeat reveals a
// disable instead. Neither can prevent removal — Chrome does not allow that.

async function refreshUninstallUrl() {
  const s = await chrome.storage.sync.get({ syncUrl: "" });
  const url = (s.syncUrl || "").trim();
  if (!url) return;
  const beacon = url + (url.includes("?") ? "&" : "?") + "event=uninstall";
  try {
    chrome.runtime.setUninstallURL(beacon);
  } catch (e) {
    /* ignore */
  }
}

function scheduleHeartbeat() {
  chrome.alarms.create("heartbeat", { periodInMinutes: 30 });
}

chrome.runtime.onInstalled.addListener(refreshUninstallUrl);
chrome.runtime.onStartup.addListener(refreshUninstallUrl);
chrome.runtime.onInstalled.addListener(scheduleHeartbeat);
chrome.runtime.onStartup.addListener(scheduleHeartbeat);
chrome.storage.onChanged.addListener((_c, area) => {
  if (area === "sync") refreshUninstallUrl();
});

async function fire() {
  const s = await chrome.storage.sync.get(DEFAULTS);
  const st = await pomoState();

  const focusMins = Math.max(1, Number(s.pomodoroMinutes) || DEFAULTS.pomodoroMinutes);
  const breakMins = Math.max(1, Number(s.breakMinutes) || DEFAULTS.breakMinutes);
  const ending = st.phase; // the half of the cycle that just finished
  const nextPhase = ending === "break" ? "focus" : "break";
  const endingMins = ending === "break" ? breakMins : focusMins;
  const nextMins = ending === "break" ? focusMins : breakMins;
  const focusCount = ending === "break" ? st.focusCount + 1 : st.focusCount;

  // Advance first, then show. A dropped message can delay the card; it must
  // never stall the cycle.
  await chrome.storage.local.set({
    pomodoroState: { date: dateOf(Date.now()), phase: nextPhase, focusCount }
  });
  await schedule();

  const text =
    ending === "break"
      ? s.breakText || DEFAULTS.breakText
      : s.reminderText || DEFAULTS.reminderText;

  const payload = {
    type: "pomodoro",
    phase: ending,
    minutes: endingMins,
    focusCount,
    nextPhase,
    nextMinutes: nextMins,
    text,
    seconds: Number(s.reminderSeconds) || DEFAULTS.reminderSeconds,
    size: Number(s.reminderSize) || DEFAULTS.reminderSize
  };

  let win = null;
  try {
    win = await chrome.windows.getLastFocused({ populate: true });
  } catch (e) {
    win = null;
  }
  const tab = win && win.tabs ? win.tabs.find((t) => t.active) : null;

  if (win && win.focused && tab && tab.id != null) {
    try {
      await chrome.tabs.sendMessage(tab.id, payload);
      return; // overlay shown inside the page
    } catch (e) {
      /* no content script there — fall through to a notification */
    }
  }
  notify(text, ending, focusCount, nextMins);
}

function notify(text, phase, focusCount, nextMins) {
  const head =
    phase === "break"
      ? "Break over \u00b7 focus block " + (focusCount || 1) + " today"
      : "Focus block over \u00b7 " + (nextMins || DEFAULTS.breakMinutes) + "-minute break";
  chrome.notifications.create("focusrakshak-" + Date.now(), {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: "FocusRakshak \u2014 " + head,
    message: text || DEFAULTS.reminderText,
    priority: 2
  });
}

/* ---------------- Google Sheet sync ---------------- */
// Runs in the service worker (extension origin), NOT the content script, so the
// request is not subject to the host page's CORS policy. Apps Script does not
// send CORS headers, so a page-origin fetch would be rejected.

async function doSync(payload) {
  const s = await chrome.storage.sync.get({ syncUrl: "" });
  const url = (s.syncUrl || "").trim();
  if (!url) return record({ ok: false, error: "No sync URL set \u2014 paste it and click Save first." });

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow"
    });
    const text = await res.text();

    if (/<!doctype html|<html/i.test(text)) {
      return record({
        ok: false,
        status: res.status,
        error:
          "Endpoint returned an HTML page, not JSON. This almost always means the Apps Script deployment's 'Who has access' is not set to Anyone (you got a Google sign-in page).",
        body: text.slice(0, 160)
      });
    }

    let ok = res.ok;
    try {
      ok = ok && JSON.parse(text).ok === true;
    } catch (e) {
      /* keep res.ok if the body isn't JSON */
    }
    if (!ok) {
      return record({
        ok: false,
        status: res.status,
        error: "Endpoint replied but not with {ok:true}.",
        body: text.slice(0, 160)
      });
    }
    return record({ ok: true, status: res.status });
  } catch (e) {
    return record({
      ok: false,
      error:
        "Request failed before any response: " +
        String(e) +
        " (check the URL ends in /exec and is reachable)."
    });
  }
}

// Reports belong to the author, not to the user's own Sheet, so they use their
// own endpoint and never read the sync URL.
async function doReport(payload) {
  const url = (REPORT_URL || "").trim();
  if (!url) return { ok: false, error: "No report endpoint is configured." };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow"
    });
    const text = await res.text();

    if (/<!doctype html|<html/i.test(text)) {
      return {
        ok: false,
        error: "The report endpoint returned a sign-in page. Its deployment must be set to 'Anyone'."
      };
    }

    let ok = res.ok;
    try {
      ok = ok && JSON.parse(text).ok === true;
    } catch (e) {
      /* keep res.ok if the body is not JSON */
    }
    if (!ok) return { ok: false, error: "The report endpoint replied but not with {ok:true}." };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: "Request failed before any response: " + String(e) };
  }
}

function record(result) {
  chrome.storage.local.set({ lastSync: { ...result, at: Date.now() } });
  return result;
}

function dateOf(ts) {
  const d = new Date(ts);
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg) return;

  if (msg.type === "sync") {
    doSync(msg.payload).then(sendResponse);
    return true;
  }

  if (msg.type === "syncTest") {
    doSync({
      type: "test",
      date: dateOf(Date.now()),
      ts: Date.now(),
      kind: "test",
      what: "FocusRakshak test row",
      why: "setup check",
      from: "popup",
      meta: { logSchema: FOCUS_LOG_SCHEMA, v: chrome.runtime.getManifest().version }
    }).then(sendResponse);
    return true;
  }

  if (msg.type === "removeAttempt") {
    doSync({
      type: "remove_attempt",
      date: dateOf(Date.now()),
      ts: Date.now(),
      meta: { logSchema: FOCUS_LOG_SCHEMA, v: chrome.runtime.getManifest().version }
    }).then(sendResponse);
    return true;
  }

  if (msg.type === "startSession") {
    startSession(msg.session).then(sendResponse);
    return true;
  }

  if (msg.type === "endSession") {
    endSession(msg.reason || "ended from the toolbar").then(sendResponse);
    return true;
  }

  if (msg.type === "openSessionPrompt") {
    openSessionPrompt();
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "skipSessionPrompt") {
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "reportConfig") {
    sendResponse({ url: (REPORT_URL || "").trim() });
    return false;
  }

  if (msg.type === "report") {
    doReport(msg.payload).then(sendResponse);
    return true;
  }

  if (msg.type === "syncBackfill") {
    chrome.storage.local.get({ entries: [] }, async (d) => {
      const entries = d.entries || [];
      let sent = 0;
      let failed = 0;
      let last = null;
      for (const e of entries) {
        last = await doSync({
          type: "entry",
          date: dateOf(e.ts),
          ts: e.ts,
          kind: e.kind,
          what: e.what,
          why: e.why,
          from: e.from
        });
        if (last.ok) sent++;
        else failed++;
      }
      sendResponse({ ok: failed === 0, sent, failed, total: entries.length, last });
    });
    return true;
  }
});
