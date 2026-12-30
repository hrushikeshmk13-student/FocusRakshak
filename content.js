// FocusRakshak v1.8 — page guard (time + count triggers), time-boxed passes with
// cooldown and a nightly cutoff, per-URL allow/block, focus targets, pomodoro.

const DEFAULTS = FOCUS_DEFAULTS;

// The one question asked before a pass is granted. Keep these strings short and
// stable — the weekly read-out groups on them.
const SUBJECTS = ["chemistry", "maths", "botany", "other"];

let settings = { ...DEFAULTS };
let visibleSeconds = 0;
let nextAlertAt = null;
let sessionViewed = 0;
let nextShortAlertAt = null;
let lastShortId = null;
let daily = null;
let overlay = null;
let blockEl = null;
let pauseLeft = 0;
let pauseTimer = null;
let tick = null;
let passUntil = 0;
let cooldownUntil = 0;
let targetProgress = null;

const now = () => Date.now();
const todayKey = () => {
  const d = new Date();
  return (
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
  );
};
const shortId = () => (location.pathname.match(/^\/shorts\/([^/?]+)/) || [])[1] || null;
const passesLeft = () => Math.max(0, (settings.dailyPasses || 0) - (daily ? daily.passesUsed || 0 : 0));
const normDomain = (d) =>
  String(d || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");

function isAllowlisted(host) {
  host = normDomain(host);
  if (!host) return false;
  return (settings.allowlist || []).some((d) => {
    const dom = normDomain(d);
    return dom && (host === dom || host.endsWith("." + dom));
  });
}

const hrefLower = () => location.href.toLowerCase();
const hasAny = (list, h) =>
  (list || []).some((p) => p && h.includes(String(p).trim().toLowerCase()));

const isBlocked = () => hasAny(settings.blockUrls, hrefLower());
const isUrlAllowed = () => hasAny(settings.allowUrls, hrefLower());
const activeTarget = () => {
  const h = hrefLower();
  return (settings.targets || []).find((t) => t && t.match && h.includes(String(t.match).trim().toLowerCase())) || null;
};

const inPassWindow = () => now() < passUntil;
const inCooldown = () => now() < cooldownUntil;

function passesBlockedByHour() {
  const h = new Date().getHours();
  const cut = Number(settings.passCutoffHour);
  const res = Number(settings.passResumeHour);
  if (isNaN(cut) || isNaN(res) || cut === res) return false;
  return cut < res ? h >= cut && h < res : h >= cut || h < res;
}

function passAvailability() {
  if (passesBlockedByHour())
    return { ok: false, reason: "No passes after " + settings.passCutoffHour + ":00 \u2014 time to rest." };
  if (inCooldown()) {
    const m = Math.ceil((cooldownUntil - now()) / 60000);
    return { ok: false, reason: "Cooling down \u2014 " + m + " min left." };
  }
  if (passesLeft() <= 0) return { ok: false, reason: "No passes left today. That's the signal to stop." };
  return { ok: true };
}

function persistDaily() {
  chrome.storage.local.set({ daily });
}
function persistPass() {
  chrome.storage.local.set({ passState: { passUntil, cooldownUntil } });
}

function syncPost(payload) {
  if (!(settings.syncUrl || "").trim()) return;
  try {
    chrome.runtime.sendMessage({ type: "sync", payload }, () => void chrome.runtime.lastError);
  } catch (e) {
    /* ignore */
  }
}

// ---- Row context (v1.8.2) ------------------------------------------------
// Every row now records the page, the clock and the pass state it was written
// under. Without this the weekly read-out cannot tell "you were blocked" from
// "the guard never fired" — both look like an empty sheet.

const loggedOnce = {};

function logOnce(key, payload, cooldownMinutes) {
  const t = now();
  const last = loggedOnce[key] || 0;
  if (last && t - last < (cooldownMinutes == null ? 10 : cooldownMinutes) * 60000) return;
  loggedOnce[key] = t;
  syncPost(payload);
}

function pageMeta(extra) {
  const v = isWatchPage() ? readVideoMeta() : { channel: "", title: "" };
  const base = {
    logSchema: FOCUS_LOG_SCHEMA,
    v: chrome.runtime.getManifest().version,
    host: location.hostname,
    path: location.pathname.slice(0, 160),
    url: location.href.slice(0, 300),
    title: (v.title || document.title || "").slice(0, 200),
    channel: (v.channel || "").slice(0, 120),
    visibleSeconds: visibleSeconds,
    passesLeft: passesLeft(),
    passesUsedToday: daily ? daily.passesUsed || 0 : 0,
    shortsSession: sessionViewed,
    inPass: inPassWindow(),
    cooldownMin: inCooldown() ? Math.ceil((cooldownUntil - now()) / 60000) : 0,
    at: new Date().toISOString()
  };
  return Object.assign(base, extra || {});
}

// ---- Session intent -------------------------------------------------------
// A deep-mode session carries the goal, the length and whether YouTube lectures
// are needed. The card repeats the goal back, so the answer you gave is the one
// you are held to.

let session = null;
let leavingForBlock = false;

function sessionLive() {
  return !!(session && session.endsAt && session.endsAt > Date.now());
}

function sessionLeftMin() {
  if (!sessionLive()) return 0;
  return Math.max(0, Math.round((session.endsAt - Date.now()) / 60000));
}

function sessionQuote() {
  if (sessionLive() && session.quote) return session.quote;
  return settings.quote || DEFAULTS.quote;
}

function intentText() {
  if (!sessionLive()) return "";
  const goal = String(session.goal || "").trim();
  if (!goal) return "";
  const left = sessionLeftMin();
  return left > 0 ? "Here for: " + goal + " \u00b7 " + left + " min left" : "Time is up: " + goal;
}

function intentLine() {
  const el = document.createElement("div");
  el.className = "sg-intent";
  el.textContent = intentText();
  return el;
}

// The paths a deep session closes live in deep.js — the same table the service
// worker turns into network rules, so the two layers cannot disagree about
// which door is shut.
//
// A /watch page is allowed only when it was reached from a search: deep mode
// guards how you got to a video, not only the path. sessionStorage remembers
// the video for this tab across a reload; document.referrer covers a fresh load
// from the results page or another video.
const WATCH_OK_KEY = "sg-watch-ok";

function markWatchOk(vid) {
  if (!vid) return;
  try {
    sessionStorage.setItem(WATCH_OK_KEY, vid);
  } catch (e) {
    /* storage can be unavailable in private mode */
  }
}

function watchProvenanceOk(vid) {
  if (!vid) return true;
  try {
    return sessionStorage.getItem(WATCH_OK_KEY) === vid;
  } catch (e) {
    return false;
  }
}

function deepReason() {
  if (!sessionLive() || !session.deep) return null;
  if (FOCUS_DEEP.isYouTube(location.hostname)) {
    const r = FOCUS_DEEP.reasonFor(location.pathname, session);
    if (r) return r;
    if (session.lectures === "yes" && location.pathname === "/watch" && !watchProvenanceOk(currentVideoId()))
      return "video";
    return null;
  }
  // The same session closes the scroll feeds outside YouTube (deep.js otherFeeds).
  return FOCUS_DEEP.otherReason(location.hostname, location.pathname, session);
}

function enforceDeep() {
  if (leavingForBlock) return;
  const reason = deepReason();
  if (!reason) return;
  leavingForBlock = true;
  location.replace(chrome.runtime.getURL("blocked.html?reason=" + reason));
}

// Deep mode closes the "up next" door inside the player too: with autoplay on,
// the hidden recommendations rail still plays the next video when a lecture
// ends. Clicking the toggle is what YouTube itself reads, so the choice sticks.
function deepAutoplayOff() {
  if (!(sessionLive() && session.deep)) return;
  const btns = document.querySelectorAll(
    "#movie_player .ytp-autonav-toggle-button, .ytm-autonav-toggle-button-container button"
  );
  btns.forEach((btn) => {
    const on = btn.getAttribute("aria-checked") === "true" || btn.getAttribute("aria-pressed") === "true";
    if (on) btn.click();
  });
}

// YouTube navigates without reloading the page, and declarativeNetRequest never
// sees a pushState navigation. The 1-second beat used to be the only thing that
// caught them, so a Short clicked in search played for up to a second first.
// YouTube's own navigation event fires the moment the URL has changed.
let lastPath = location.pathname;

function deepCheck() {
  const p = location.pathname;
  // Search results are the one place a video may be opened from.
  if (p === "/watch" && lastPath === "/results") markWatchOk(currentVideoId());
  lastPath = p;
  enforceDeep();
  deepAutoplayOff();
  applyYtSidebar();
  startSearchObserver();
  searchGuard();
}

document.addEventListener("yt-navigate-start", deepCheck);
document.addEventListener("yt-navigate-finish", deepCheck);
// Media events do not bubble: capture them to hear the player's <video>.
document.addEventListener("playing", deepAutoplayOff, true);

// Named apart from the site-session loader below, which also owns "loadSession".
function refreshSession() {
  chrome.storage.local.get({ session: null }, (d) => {
    session = d.session || null;
    // First load of a /watch page: a fresh tab opened from the results page (or
    // a reload) carries that page as the referrer. Marked once, at load, so a
    // later click on a related video cannot borrow the same referrer.
    if (
      location.pathname === "/watch" &&
      /^https?:\/\/(www\.|m\.)?youtube\.com\/(results|watch)/.test(document.referrer || "")
    ) {
      markWatchOk(currentVideoId());
    }
    applyYtSidebar();
    enforceDeep();
    startSearchObserver();
    searchGuard();
  });
}

chrome.storage.onChanged.addListener((c, area) => {
  if (area === "local" && c.session) {
    session = c.session.newValue || null;
    // A session that starts while a video is already open allows that video:
    // the rule is about how you reached a video during the session.
    if (sessionLive() && session.deep && location.pathname === "/watch") markWatchOk(currentVideoId());
    applyYtSidebar();
    enforceDeep();
  }
});

chrome.runtime.onMessage.addListener((msg) => {
  if (!msg) return;
  if (msg.type === "sessionChanged") refreshSession();
});

chrome.storage.sync.get(DEFAULTS, (s) => {
  settings = s;
  refreshSession();
  start();
});

chrome.storage.onChanged.addListener((_c, area) => {
  if (area === "sync")
    chrome.storage.sync.get(DEFAULTS, (s) => {
      settings = s;
      applyYtSidebar();
    });
});

// Per-origin session state, persisted so a page refresh does not reset the
// timers/counters. Keyed by origin and reset daily.
const originKey = () => location.origin;

const sessionKey = () => "siteSession:" + originKey();

function loadSession(done) {
  chrome.storage.local.get({ [sessionKey()]: null }, (d) => {
    const saved = d[sessionKey()];
    if (saved && saved.day === todayKey()) {
      visibleSeconds = saved.seconds || 0;
      sessionViewed = saved.shorts || 0;
      lastShortId = saved.lastShortId || null;
      nextAlertAt =
        saved.nextAlertAt != null
          ? saved.nextAlertAt
          : Math.max(1, settings.dwellMinutes || 1) * 60;
      nextShortAlertAt =
        saved.nextShortAlertAt != null
          ? saved.nextShortAlertAt
          : Math.max(1, settings.limit || 1);
    } else {
      nextAlertAt = Math.max(1, settings.dwellMinutes || 1) * 60;
      nextShortAlertAt = Math.max(1, settings.limit || 1);
    }
    done();
  });
}

function persistSession() {
  chrome.storage.local.set({
    [sessionKey()]: {
      day: todayKey(),
      seconds: visibleSeconds,
      nextAlertAt,
      shorts: sessionViewed,
      nextShortAlertAt,
      lastShortId
    }
  });
}

function start() {
  if (tick) return;
  chrome.storage.local.get({ daily: null, passState: null, targetProgress: null, videoDaily: null }, (d) => {
    daily =
      d.daily && d.daily.date === todayKey()
        ? d.daily
        : { date: todayKey(), passesUsed: 0, shortsViewed: 0 };
    persistDaily();
    if (d.passState) {
      passUntil = d.passState.passUntil || 0;
      cooldownUntil = d.passState.cooldownUntil || 0;
    }
    targetProgress =
      d.targetProgress && d.targetProgress.date === todayKey()
        ? d.targetProgress
        : { date: todayKey(), byKey: {} };
    videoDaily =
      d.videoDaily && d.videoDaily.day === todayKey()
        ? d.videoDaily
        : { day: todayKey(), moderateSeconds: 0, byId: {} };
    applyYtSidebar();
    loadSession(() => {
      tick = setInterval(beat, 1000);
    });
  });
}

function rolloverIfNeeded() {
  if (!daily || daily.date !== todayKey()) {
    daily = { date: todayKey(), passesUsed: 0, shortsViewed: 0 };
    persistDaily();
  }
}

function trackTarget(tgt) {
  if (!targetProgress || targetProgress.date !== todayKey())
    targetProgress = { date: todayKey(), byKey: {} };
  const key = String(tgt.match);
  targetProgress.byKey[key] = (targetProgress.byKey[key] || 0) + 1;
  if (visibleSeconds % 10 === 0) chrome.storage.local.set({ targetProgress });
}

// ---- Smart video guard (YouTube watch pages) ----------------------------
// Classifies a video from channel + title + description, then applies a
// per-category time budget. Heuristic by design: there is no on-device model.

let videoState = { id: null, category: null, watched: 0 };
let videoDaily = null;

const isWatchPage = () => location.pathname === "/watch";
const currentVideoId = () => new URLSearchParams(location.search).get("v") || "";

function readVideoMeta() {
  const txt = (sel) => {
    const el = document.querySelector(sel);
    return el && el.textContent ? el.textContent.trim() : "";
  };
  const channel =
    txt("ytd-video-owner-renderer #channel-name a") ||
    txt("#owner #channel-name a") ||
    txt("ytd-channel-name a");
  const title =
    txt("h1.ytd-watch-metadata yt-formatted-string") ||
    txt("#title h1 yt-formatted-string") ||
    txt("#title h1") ||
    document.title.replace(/ - YouTube$/, "");
  const desc = txt("#description-inline-expander") || "";
  return { channel, title, desc };
}

// Channel names that strongly imply teaching. Used when the title gives nothing.
const CHANNEL_EDU_HINTS = ["explains", "academy", "lectures", "tutorials", "education", "school", "classes", "study", "physics", "chemistry", "math", "biology", "science", "professor"];

// Keyword match on whole words: "fun" used to match "function" and "cell"
// matched "excellent". Multi-word keys stay plain substring tests.
function hasKeyword(text, k) {
  const key = String(k || "").trim().toLowerCase();
  if (!key) return false;
  if (key.indexOf(" ") !== -1) return text.includes(key);
  const esc = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(^|[^a-z0-9])" + esc + "($|[^a-z0-9])").test(text);
}

// "system" sits in the education list but is far too generic to count on its
// own ("Solar System Explained", "Operating System Tutorial"). It counts only
// when another education keyword has already matched.
const WEAK_EDU = ["system"];

function classifyVideo(meta) {
  const ch = meta.channel.toLowerCase();
  const text = (meta.title + " " + meta.desc).toLowerCase();
  const chHas = (list) => (list || []).some((k) => k && ch.includes(String(k).toLowerCase()));

  if (chHas(settings.eduChannels)) return "edu";
  // A channel allowed from a block card is allowed for this session only.
  if (sessionLive() && chHas(session.allowChannels)) return "edu";
  if (chHas(settings.moderateChannels)) return "moderate";

  const eduKeys = settings.eduKeywords || [];
  const isWeak = (k) => WEAK_EDU.indexOf(String(k).trim().toLowerCase()) !== -1;
  const strong = eduKeys.filter((k) => !isWeak(k) && hasKeyword(text, k)).length;
  const weak = eduKeys.filter((k) => isWeak(k) && hasKeyword(text, k)).length;
  const edu = strong + (strong >= 1 ? weak : 0);
  const fun = (settings.funKeywords || []).filter((k) => hasKeyword(text, k)).length;

  if (fun >= 1 && fun > edu) return "fun";
  if (edu >= 2) return "edu";
  if (edu === 1) return "moderate";
  if (CHANNEL_EDU_HINTS.some((h) => ch.includes(h))) return "edu";

  // Unknown is treated as learning, not entertainment: a wrong 7-minute pass is
  // far less harmful than blocking a genuine lecture at 2 minutes.
  return "moderate";
}

// ---- Deep mode: the search page ------------------------------------------
// /results is the one YouTube page a session leaves open, so it is the page
// that most needs the classifier: every card is scored before you click, and a
// distraction result is removed rather than merely timed.
let searchObserver = null;
let searchTimer = null;

function searchGuard() {
  const on =
    sessionLive() &&
    session.deep &&
    FOCUS_DEEP.isYouTube(location.hostname) &&
    location.pathname === "/results";
  if (!on) return;
  document.querySelectorAll("ytd-video-renderer, ytd-reel-item-renderer, ytd-rich-item-renderer").forEach((card) => {
    if (card.classList.contains("sg-scanned")) return;
    card.classList.add("sg-scanned");
    const t = card.querySelector("#video-title, #video-title-link");
    const title = t ? (t.textContent || t.getAttribute("title") || "").trim() : "";
    if (!title) return;
    if (classifyVideo({ channel: "", title: title, desc: "" }) === "fun") card.classList.add("sg-distraction");
  });
}

function startSearchObserver() {
  if (searchObserver || !FOCUS_DEEP.isYouTube(location.hostname)) return;
  searchObserver = new MutationObserver(() => {
    if (searchTimer) return;
    searchTimer = setTimeout(() => {
      searchTimer = null;
      searchGuard();
    }, 400);
  });
  searchObserver.observe(document.body || document.documentElement, { childList: true, subtree: true });
}

function ensureVideoDaily() {
  if (!videoDaily || videoDaily.day !== todayKey())
    videoDaily = { day: todayKey(), moderateSeconds: 0, byId: {} };
}

// Category ordering: a later, better-informed pass may upgrade a verdict but never
// downgrade it. YouTube is a SPA, so title/description arrive after the video ID.
const CAT_RANK = { fun: 1, moderate: 2, edu: 3 };
const betterCat = (a, b) => ((CAT_RANK[b] || 0) > (CAT_RANK[a] || 0) ? b : a);

function videoGuard() {
  const vid = currentVideoId();
  if (!vid) return;

  const meta = readVideoMeta();
  const hasTitle = !!meta.title && meta.title !== "YouTube";
  if (!hasTitle && !meta.channel) return; // page not ready yet

  ensureVideoDaily();

  const computed = classifyVideo(meta);

  if (videoState.id !== vid) {
    const saved = videoDaily.byId[vid];
    videoState = {
      id: vid,
      category: saved && saved.category ? saved.category : computed,
      watched: saved ? saved.watched || 0 : 0,
      channel: meta.channel
    };
    videoDaily.byId[vid] = { category: videoState.category, watched: videoState.watched };
  } else {
    const before = videoState.category;
    videoState.category = betterCat(videoState.category, computed);
    if (meta.channel) videoState.channel = meta.channel;
    if (videoDaily.byId[vid]) videoDaily.byId[vid].category = videoState.category;
    if (videoState.category !== before) chrome.storage.local.set({ videoDaily });
  }

  if (videoState.category === "edu") {
    hideBlock();
    return;
  }

  const video = document.querySelector("video");
  const playing =
    !!video &&
    !video.paused &&
    !video.ended &&
    video.readyState > 2 &&
    document.visibilityState === "visible";

  if (playing) {
    videoState.watched++;
    videoDaily.byId[vid].watched = videoState.watched;
    if (videoState.category === "moderate") videoDaily.moderateSeconds++;
    if (videoState.watched % 5 === 0) chrome.storage.local.set({ videoDaily });
  }

  const funLimit = Math.max(1, Number(settings.funMinutes) || 2) * 60;
  const modLimit = Math.max(1, Number(settings.moderateMinutes) || 7) * 60;
  const dailyLimit = Math.max(1, Number(settings.moderateDailyMinutes) || 15) * 60;

  if (videoState.category === "fun" && videoState.watched >= funLimit) {
    blockVideo(
      "That's enough",
      "Entertainment video limit reached (" + settings.funMinutes + " min). Back to study.",
      meta.channel
    );
    return;
  }
  if (videoState.category === "moderate") {
    if (videoDaily.moderateSeconds >= dailyLimit) {
      blockVideo(
        "Daily limit",
        "You've used your " + settings.moderateDailyMinutes + " min of learning videos today.",
        meta.channel
      );
      return;
    }
    if (videoState.watched >= modLimit) {
      blockVideo(
        "Pass used up",
        "This video's " + settings.moderateMinutes + "-minute pass is finished.",
        meta.channel
      );
      return;
    }
  }
  hideBlock();
}

function blockVideo(titleText, msgText, channel) {
  // The guard re-asserts the block every second while you stay over the limit,
  // so this is logged once per video per 10 minutes, not once per tick.
  logOnce(
    "block:" + (videoState && videoState.id),
    {
      type: "card",
      date: todayKey(),
      ts: now(),
      kind: "distraction",
      what: "video:" + (videoState ? videoState.category : "unknown"),
      why: msgText,
      from: channel || "",
      meta: pageMeta({
        trigger: "video",
        blockTitle: titleText,
        videoId: videoState ? videoState.id : "",
        category: videoState ? videoState.category : "",
        watchedSeconds: videoState ? videoState.watched : null,
        funMinutes: settings.funMinutes,
        moderateMinutes: settings.moderateMinutes,
        moderateDailyMinutes: settings.moderateDailyMinutes,
        moderateSecondsToday: videoDaily ? videoDaily.moderateSeconds : null
      })
    },
    10
  );
  showBlock(titleText, msgText);
  addAllowChannelButton(channel);
}

// Lets you fix a misclassification in one click, straight from the block card.
function addAllowChannelButton(channel) {
  if (!blockEl || !channel) return;
  const actions = blockEl.querySelector(".sg-actions");
  if (!actions) return;

  // The block card is reused across videos, so drop any button left over from
  // an earlier one — otherwise "Allow this channel" adds the previous channel.
  const stale = blockEl.querySelector(".sg-allow-ch");
  if (stale) stale.remove();

  const b = document.createElement("button");
  b.className = "sg-back sg-allow-ch";
  // A channel allowed while a session runs is allowed for that session only —
  // the list dies with the session, so one click on a block card is not a
  // permanent exemption.
  const scoped = sessionLive() && !!session;
  b.textContent = scoped ? "Allow for this session" : "Allow this channel";
  b.addEventListener("click", () => {
    const release = () => {
      if (videoState) videoState.category = "edu";
      if (videoState && videoDaily && videoDaily.byId[videoState.id]) {
        videoDaily.byId[videoState.id].category = "edu";
        chrome.storage.local.set({ videoDaily });
      }
      hideBlock();
    };

    if (scoped) {
      chrome.storage.local.get({ session: null }, (d) => {
        const s = d.session;
        if (!s) return;
        const list = (s.allowChannels || []).slice();
        if (!list.some((c) => String(c).toLowerCase() === channel.toLowerCase())) list.push(channel);
        chrome.storage.local.set({ session: Object.assign({}, s, { allowChannels: list }) }, release);
        syncPost({
          type: "allow_channel",
          date: todayKey(),
          ts: now(),
          kind: "deep",
          what: channel,
          why: "allowed from a block card, this session only",
          from: location.hostname,
          meta: pageMeta({ scope: "session", channel: channel, videoId: videoState ? videoState.id : "" })
        });
      });
      return;
    }

    chrome.storage.sync.get({ eduChannels: [] }, (s) => {
      const list = (s.eduChannels || []).slice();
      if (!list.some((c) => String(c).toLowerCase() === channel.toLowerCase())) list.push(channel);
      chrome.storage.sync.set({ eduChannels: list }, release);
      syncPost({
        type: "allow_channel",
        date: todayKey(),
        ts: now(),
        kind: "video",
        what: channel,
        why: "allowed permanently from a block card",
        from: location.hostname,
        meta: pageMeta({ scope: "permanent", channel: channel, videoId: videoState ? videoState.id : "" })
      });
    });
  });
  actions.append(b);
}

function applyYtSidebar() {
  // Deep mode always hides the recommendations rail: with no "up next" column
  // there is no next video, which is the point.
  const deep = sessionLive() && session.deep;
  const on =
    (!!settings.hideYouTubeSidebar || deep) && /(^|\.)youtube\.com$/.test(location.hostname);
  document.documentElement.classList.toggle("sg-hide-yt-sidebar", on);
  // sg-deep switches on the Shorts-hiding CSS: the network rules close
  // /shorts, but the Shorts shelf and the Shorts cards that YouTube renders
  // inside the search results and the watch page are only reachable by CSS.
  document.documentElement.classList.toggle("sg-deep", deep && FOCUS_DEEP.isYouTube(location.hostname));
}

function beat() {
  if (document.visibilityState !== "visible") return;
  rolloverIfNeeded();
  enforceDeep();
  visibleSeconds++;
  if (visibleSeconds % 5 === 0) {
    persistSession();
    applyYtSidebar();
    searchGuard();
  }

  // Strict block wins over everything.
  if (isBlocked()) {
    hideAlert();
    logOnce(
      "blockurl:" + location.hostname,
      {
        type: "card",
        date: todayKey(),
        ts: now(),
        kind: "distraction",
        what: "blocked-url",
        why: "page is on the strict block list",
        from: location.hostname,
        meta: pageMeta({ trigger: "blockUrls" })
      },
      30
    );
    showBlock("Blocked", "This page is on your strict block list.");
    return;
  }

  // Exempt surfaces: allow-URL, allow-domain, or an active target.
  const tgt = activeTarget();
  if (isUrlAllowed() || isAllowlisted(location.hostname) || tgt) {
    hideAlert();
    hideBlock();
    if (tgt) trackTarget(tgt);
    return;
  }

  // Smart video guard on YouTube watch pages (replaces the generic time trigger).
  if (isWatchPage()) {
    hideAlert();
    videoGuard();
    return;
  }
  hideBlock();

  // Count-based trigger (YouTube Shorts).
  const sid = shortId();
  if (sid) {
    if (sid !== lastShortId) {
      lastShortId = sid;
      sessionViewed++;
      daily.shortsViewed = (daily.shortsViewed || 0) + 1;
      persistDaily();
      persistSession();
    }
    if (!overlay && !inPassWindow() && sessionViewed >= nextShortAlertAt) return showAlert("shorts");
  } else if (lastShortId !== null) {
    lastShortId = null;
    sessionViewed = 0;
    nextShortAlertAt = Math.max(1, settings.limit || 1);
    persistSession();
  }

  // Time-based trigger (everywhere else).
  if (!overlay && !inPassWindow() && nextAlertAt != null && visibleSeconds >= nextAlertAt) {
    showAlert("time");
  } else if (nextAlertAt != null && visibleSeconds >= nextAlertAt) {
    // The trigger condition was met but no card appeared. Record it once every
    // 30 minutes: this is the row that separates a blocked week from a missed one.
    logOnce(
      "suppressed:time",
      {
        type: "card",
        date: todayKey(),
        ts: now(),
        kind: "suppressed",
        what: "time",
        why: inPassWindow() ? "inside a pass window" : "a card was already open",
        from: location.hostname,
        meta: pageMeta({ trigger: "time", nextAlertAt: nextAlertAt })
      },
      30
    );
  }
}

function passesLine() {
  return (
    "Passes left today: " + passesLeft() + "/" + settings.dailyPasses +
    (shortId() ? " \u00b7 Shorts: " + sessionViewed : "") +
    " \u00b7 " + Math.floor(visibleSeconds / 60) + " min here"
  );
}

// One dropdown, no typing: the pass is only granted once you say what you were
// working on. That single answer is what makes the weekly read-out able to name
// a trigger instead of only counting passes.
function buildSubjectPicker() {
  const wrap = document.createElement("div");
  wrap.className = "sg-subject-wrap";

  const select = document.createElement("select");
  select.className = "sg-subject is-empty";

  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "What were you working on?";
  select.append(blank);

  SUBJECTS.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = s.charAt(0).toUpperCase() + s.slice(1);
    select.append(opt);
  });

  select.addEventListener("change", () => {
    select.classList.toggle("is-empty", !select.value);
    refreshTractionGate();
  });

  wrap.append(select);
  return wrap;
}

// Traction unlocks only when the pause is over, a pass is available, and the
// subject question has been answered.
function refreshTractionGate() {
  if (!overlay) return;
  const traction = overlay.querySelector(".sg-traction");
  if (!traction) return;

  const passesEl = overlay.querySelector(".sg-passes");
  const subjectEl = overlay.querySelector(".sg-subject");
  const av = passAvailability();

  if (!av.ok) {
    traction.disabled = true;
    if (passesEl) passesEl.textContent = av.reason;
    return;
  }

  const chosen = subjectEl ? subjectEl.value : "";
  traction.disabled = pauseLeft > 0 || !chosen;
  if (passesEl) {
    passesEl.textContent = chosen
      ? passesLine()
      : "Answer the question above to unlock the pass \u00b7 " + passesLine();
  }
}

function showAlert(reason) {
  if (overlay && document.body.contains(overlay)) return;

  // A block card uses the same overlay id, so only one may exist at a time.
  hideBlock();

  logOnce(
    "card:" + (reason || "time"),
    {
      type: "card",
      date: todayKey(),
      ts: now(),
      kind: "distraction",
      what: reason || "time",
      why: "card shown",
      from: location.hostname,
      meta: pageMeta({
        trigger: reason || "time",
        dwellMinutes: settings.dwellMinutes,
        alertMinutes: settings.alertMinutes,
        limit: settings.limit
      })
    },
    1
  );

  overlay = document.createElement("div");
  overlay.id = "sg-overlay";

  const card = document.createElement("div");
  card.className = "sg-card";

  const quote = document.createElement("div");
  quote.className = "sg-quote";
  quote.textContent = sessionQuote();

  const question = document.createElement("div");
  question.className = "sg-question";
  question.textContent = "Are you here by traction or distraction?";

  const sub = document.createElement("div");
  sub.className = "sg-sub";
  sub.textContent = "Traction moves you forward. Distraction only feels like it.";

  const timer = document.createElement("div");
  timer.className = "sg-timer";

  const actions = document.createElement("div");
  actions.className = "sg-actions";

  const traction = document.createElement("button");
  traction.className = "sg-traction";
  traction.textContent = "Traction";
  traction.disabled = true; // gated only by the pause, then by pass availability
  traction.addEventListener("click", onTraction);

  const distraction = document.createElement("button");
  distraction.className = "sg-distraction";
  distraction.textContent = "Distraction";
  distraction.disabled = false; // never gated — you can always stop and write
  distraction.addEventListener("click", onDistraction);

  actions.append(traction, distraction);

  const subject = buildSubjectPicker();

  const passes = document.createElement("div");
  passes.className = "sg-passes";
  passes.textContent = passesLine();

  const note = buildNoteForm();

  const journal = document.createElement("button");
  journal.className = "sg-link";
  journal.textContent = "Open my journal";
  journal.addEventListener("click", () => window.open(chrome.runtime.getURL("journal.html"), "_blank"));

  const report = document.createElement("button");
  report.className = "sg-link";
  report.textContent = "Report a problem";
  report.addEventListener("click", () => window.open(chrome.runtime.getURL("report.html"), "_blank"));

  card.append(quote, question, sub, timer, subject, actions, passes, note, journal, report);
  // The goal you set, repeated at the moment it matters.
  if (sessionLive() && intentText()) card.insertBefore(intentLine(), timer);
  overlay.appendChild(card);
  (document.body || document.documentElement).appendChild(overlay);

  startPause(traction, timer);
}

function buildNoteForm() {
  const wrap = document.createElement("div");
  wrap.className = "sg-note";
  wrap.style.display = "none";

  const field = (ph) => {
    const i = document.createElement("input");
    i.type = "text";
    i.className = "sg-input";
    i.placeholder = ph;
    return i;
  };

  const what = field("What pulled you away?");
  const why = field("Why, honestly?");
  const from = field("From what were you distracted?");

  const row = document.createElement("div");
  row.className = "sg-note-actions";

  const save = document.createElement("button");
  save.className = "sg-save";
  save.textContent = "Save note";
  save.addEventListener("click", () => {
    if (!what.value.trim() && !why.value.trim() && !from.value.trim()) return;
    const entry = {
      id: String(Date.now()) + Math.random().toString(16).slice(2),
      ts: Date.now(),
      kind: wrap.dataset.kind || "note",
      what: what.value.trim(),
      why: why.value.trim(),
      from: from.value.trim()
    };
    chrome.storage.local.get({ entries: [] }, (d) => {
      const entries = d.entries || [];
      entries.unshift(entry);
      chrome.storage.local.set({ entries }, () => {
        save.textContent = "Saved";
        what.value = why.value = from.value = "";
        setTimeout(() => (save.textContent = "Save note"), 1500);
      });
    });
    syncPost({
      type: "entry",
      date: todayKey(),
      ...entry,
      meta: pageMeta({ source: "note form", kind: entry.kind, trigger: wrap.dataset.kind || "note" })
    });
  });

  const back = document.createElement("button");
  back.className = "sg-back";
  back.textContent = "Back to study";
  back.addEventListener("click", () => {
    window.location.href = settings.studyUrl || DEFAULTS.studyUrl;
  });

  row.append(save, back);
  wrap.append(what, why, from, row);
  return wrap;
}

function startPause(traction, timerEl) {
  pauseLeft = Math.max(0, settings.pauseSeconds || 0);
  const applyAvail = () => refreshTractionGate();
  if (pauseLeft <= 0) {
    timerEl.textContent = "Decide.";
    applyAvail();
    return;
  }
  const tickFn = () => {
    if (pauseLeft <= 0) {
      clearInterval(pauseTimer);
      pauseTimer = null;
      timerEl.textContent = "Decide.";
      applyAvail();
      return;
    }
    timerEl.textContent = "Take a breath \u00b7 " + pauseLeft + "s";
    pauseLeft--;
  };
  tickFn();
  pauseTimer = setInterval(tickFn, 1000);
}

function onTraction() {
  const av = passAvailability();
  if (!av.ok) {
    const p = overlay && overlay.querySelector(".sg-passes");
    if (p) p.textContent = av.reason;
    return;
  }

  // One question, one tap, before the pass is granted.
  const subjectEl = overlay && overlay.querySelector(".sg-subject");
  const subject = subjectEl ? subjectEl.value : "";
  if (!subject) {
    refreshTractionGate();
    return;
  }

  daily.passesUsed = (daily.passesUsed || 0) + 1;
  persistDaily();

  // Time-boxed: the pass buys N minutes of quiet.
  passUntil = now() + Math.max(1, Number(settings.passMinutes) || 5) * 60000;

  // Cooldown: after a heavy session, the next pass waits.
  if (sessionViewed >= Math.max(1, Number(settings.cooldownAfterShorts) || 10)) {
    cooldownUntil = now() + Math.max(1, Number(settings.cooldownMinutes) || 30) * 60000;
  }
  persistPass();

  syncPost({
    type: "pass",
    date: daily.date,
    ts: now(),
    kind: "traction",
    what: subject,
    passesUsed: daily.passesUsed,
    minutes: settings.passMinutes,
    shortsViewed: daily.shortsViewed || 0,
    meta: pageMeta({
      subject: subject,
      passMinutes: settings.passMinutes,
      dailyPasses: settings.dailyPasses,
      passesLeft: passesLeft(),
      cooldownAfterShorts: settings.cooldownAfterShorts,
      cooldownMinutes: settings.cooldownMinutes,
      passUntil: passUntil
    })
  });

  // Local copy, so the journal can show what the pass was for even with no
  // sync URL set.
  chrome.storage.local.get({ entries: [] }, (d) => {
    const entries = d.entries || [];
    entries.unshift({
      id: String(Date.now()) + Math.random().toString(16).slice(2),
      ts: Date.now(),
      kind: "traction",
      what: subject,
      why: "",
      from: ""
    });
    chrome.storage.local.set({ entries });
  });

  nextAlertAt = visibleSeconds + Math.max(1, settings.alertMinutes || 1) * 60;
  nextShortAlertAt = sessionViewed + Math.max(1, settings.alertEvery || 1);
  hideAlert();
}

function onDistraction() {
  const wrap = overlay.querySelector(".sg-note");
  if (wrap) {
    wrap.style.display = "flex";
    wrap.dataset.kind = "distraction";
  }
  const q = overlay.querySelector(".sg-question");
  if (q) q.textContent = "Good that you noticed. Write it down, then step away.";
}

function hideAlert() {
  if (pauseTimer) {
    clearInterval(pauseTimer);
    pauseTimer = null;
  }
  if (overlay) {
    overlay.remove();
    overlay = null;
  }
}

function showBlock(titleText, msgText) {
  if (blockEl && document.body.contains(blockEl)) {
    const t = blockEl.querySelector(".sg-quote");
    const m = blockEl.querySelector(".sg-question");
    if (t && titleText) t.textContent = titleText;
    if (m && msgText) m.textContent = msgText;
    return;
  }

  blockEl = document.createElement("div");
  blockEl.id = "sg-overlay";

  const card = document.createElement("div");
  card.className = "sg-card";

  const title = document.createElement("div");
  title.className = "sg-quote";
  title.textContent = titleText || "Blocked";

  const msg = document.createElement("div");
  msg.className = "sg-question";
  msg.textContent = msgText || "This page is on your strict block list.";

  const sub = document.createElement("div");
  sub.className = "sg-sub";
  sub.textContent = sessionQuote();

  const actions = document.createElement("div");
  actions.className = "sg-actions";

  const back = document.createElement("button");
  back.className = "sg-traction";
  back.textContent = "Back to study";
  back.addEventListener("click", () => {
    window.location.href = settings.studyUrl || DEFAULTS.studyUrl;
  });
  actions.append(back);

  const journal = document.createElement("button");
  journal.className = "sg-link";
  journal.textContent = "Open my journal";
  journal.addEventListener("click", () => window.open(chrome.runtime.getURL("journal.html"), "_blank"));

  card.append(title, msg, sub, actions, journal);
  blockEl.appendChild(card);
  (document.body || document.documentElement).appendChild(blockEl);
}

function hideBlock() {
  if (blockEl) {
    blockEl.remove();
    blockEl = null;
  }
}

// ---- Pomodoro nudge -------------------------------------------------------

let pomodoroEl = null;
let pomodoroTimer = null;

const POMO_LABEL = { focus: "Focus block done", break: "Break done" };

function showPomodoro(o) {
  dismissPomodoro();

  const pct = Math.max(10, Math.min(80, Number(o.size) || DEFAULTS.reminderSize));

  const el = document.createElement("div");
  el.id = "sg-pomodoro";
  if (o.big) el.classList.add("sg-pomo-big");
  el.style.setProperty("--sg-pomo-pct", String(pct));

  // Size drives BOTH axes. Before 1.8.2 it set width only, so a large value
  // gave a wide, thin strip — 75% across and nothing like 75% down. min-height
  // rather than height, so long reminder text grows the card instead of being
  // clipped by it. The 75vw/75vh variant is used on exempt and target pages.
  el.style.width = o.big ? "75vw" : "max(240px, " + pct + "vw)";
  el.style.minHeight = o.big ? "75vh" : "max(96px, " + pct + "vh)";

  const label = document.createElement("div");
  label.className = "sg-pomo-label";
  label.textContent =
    (POMO_LABEL[o.phase] || "Pomodoro") + " \u00b7 " + (Number(o.minutes) || 0) + " min";

  const body = document.createElement("div");
  body.className = "sg-pomo-text";
  body.textContent = o.text || DEFAULTS.reminderText;

  const sub = document.createElement("div");
  sub.className = "sg-pomo-sub";
  const n = Number(o.focusCount) || 0;
  sub.textContent =
    (n ? "Focus block " + n + " today" : "Pomodoro") +
    " \u00b7 next: " + (Number(o.nextMinutes) || DEFAULTS.breakMinutes) + "-min " +
    (o.nextPhase === "break" ? "break" : "focus") +
    " \u00b7 click to dismiss";

  const bar = document.createElement("div");
  bar.className = "sg-pomo-bar";
  const fill = document.createElement("i");
  bar.append(fill);

  el.append(label, body, sub, bar);
  el.addEventListener("click", dismissPomodoro);
  (document.body || document.documentElement).appendChild(el);
  pomodoroEl = el;

  // The bar drains over exactly the time the card stays up, so the auto-dismiss
  // is visible instead of surprising.
  const ms = Math.max(1, Number(o.seconds) || DEFAULTS.reminderSeconds) * 1000;
  fill.style.transition = "width " + ms + "ms linear";
  setTimeout(() => {
    fill.style.width = "0%";
  }, 20);
  pomodoroTimer = setTimeout(dismissPomodoro, ms);

  syncPost({
    type: "pomodoro",
    date: todayKey(),
    ts: now(),
    kind: o.phase === "break" ? "break" : "focus",
    what: "pomodoro",
    why: o.big ? "exempt page \u2014 large card" : "normal page",
    from: location.hostname,
    meta: pageMeta({
      phase: o.phase,
      minutes: o.minutes,
      focusCount: n,
      nextPhase: o.nextPhase,
      nextMinutes: o.nextMinutes,
      seconds: ms / 1000,
      sizePct: pct,
      big: !!o.big
    })
  });
}

function dismissPomodoro() {
  if (pomodoroTimer) {
    clearTimeout(pomodoroTimer);
    pomodoroTimer = null;
  }
  if (pomodoroEl) {
    pomodoroEl.remove();
    pomodoroEl = null;
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || msg.type !== "pomodoro") return;
  if (isBlocked()) return; // the block card already owns the screen

  const allowed = isUrlAllowed() || isAllowlisted(location.hostname) || !!activeTarget();
  const base = Math.max(1, Number(msg.seconds) || DEFAULTS.reminderSeconds);
  // Exempt surfaces: big (75% both ways) and capped at 5 s.
  // Everywhere else: at least 5 s.
  const secs = allowed ? Math.min(base, 5) : Math.max(base, 5);
  showPomodoro(Object.assign({}, msg, { seconds: secs, big: allowed }));
});

// Flush state on unload so a refresh cannot wipe the session.
window.addEventListener("pagehide", persistSession);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") persistSession();
});
