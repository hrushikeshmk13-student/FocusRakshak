// FocusRakshak defaults - the single source of truth.
//
// Loaded first in the content-script bundle, before popup.js in the popup, and
// importScripts'd by the service worker. Never copy these lists into another
// file: three drifting copies is how the popup once rewrote the user's channel
// and keyword lists back to an older set.

var FOCUS_DEFAULTS = {
  dwellMinutes: 5,
  alertMinutes: 10,
  limit: 10,
  alertEvery: 5,
  dailyPasses: 5,
  pauseSeconds: 15,
  // The line on the card. Short, second person, no scolding — a question you
  // answer yourself lands harder than an instruction.
  quote: "You came here on purpose. Is it still on purpose?",
  studyUrl: "https://www.google.com/",

  // Exemptions and blocks
  allowlist: ["allen.in", "vibrantacademy.com", "sarvam.ai"], // domains
  allowUrls: [],   // specific URLs (substring match on the full href)
  blockUrls: [],   // strictly blocked URLs (substring match)
  targets: [],     // [{ match, minutes }] — silent + time-tracked

  // Pass economy
  passMinutes: 5,          // each Traction pass buys this many minutes
  cooldownAfterShorts: 10, // once this many shorts seen in a session...
  cooldownMinutes: 30,     // ...a pass triggers this cooldown
  passCutoffHour: 23,      // no passes from this hour...
  passResumeHour: 6,       // ...until this hour

  // Deep mode / sessions. A session carries the goal, the length and whether
  // YouTube lectures are needed; deep mode closes the surfaces that have no end.
  deepMode: true,
  sessionMinutes: 45,
  sessionLectures: "no", // "no" closes YouTube entirely; "yes" leaves search only
  promptOnStartup: true,

  syncUrl: "",
  pomodoroEnabled: true,
  pomodoroMinutes: 20,
  reminderSeconds: 6,
  reminderSize: 20,
  // Pomodoro: focus blocks and breaks alternate. reminderText is shown when a
  // focus block ends, breakText when a break ends.
  reminderText:
    "Block done. Stand up, roll your shoulders back, and look at something twenty feet away for twenty seconds \u2014 then decide what the next block is before you sit down.",
  breakText:
    "Break's over. Water, one slow breath, and name the one thing you're doing next \u2014 then start it.",
  breakMinutes: 5,

  // Smart video guard (YouTube watch pages)
  hideYouTubeSidebar: true,
  funMinutes: 2,
  moderateMinutes: 7,
  moderateDailyMinutes: 15,
  eduChannels: ["organic chemistry tutor", "khan academy", "Flipping Physics", "Ninja Nerd", "professor dave explains", "3blue1brown", "mit opencourseware", "crash course", "physics wallah", "unacademy", "professor dave"],
  moderateChannels: ["upgrad", "groww", "think school", "wings", "getsetfly", "get set fly"],
  eduKeywords: ["lecture", "cell", "venous", "liver", "hepatic", "cellular", "system", "anatomy", "metabolism", "glycolysis", "respiration", "explanation", "oxidation", "chemical", "bond", "bonds", "tutorial", "explained", "explains", "derivation", "theorem", "problem set", "class 11", "class 12", "jee", "neet", "chemistry", "physics", "mathematics", "calculus", "revision", "syllabus", "exam", "proof", "equation", "organic chemistry", "vsepr", "motion", "molecular", "geometry", "theory", "atom", "thermodynamics", "electrostatics", "mechanics", "optics", "waves", "algebra", "trigonometry", "probability", "statistics", "biology", "genetics", "dna", "computer science", "algorithm", "programming", "data structure", "economics", "geography", "grammar", "kinematics", "integration", "differentiation", "numerical", "formula"],
  funKeywords: ["prank", "vlog", "reaction", "funny", "meme", "comedy", "challenge", "gameplay", "unboxing", "roast", "song", "movie", "trailer", "series", "standup", "gaming", "highlights", "status", "dance", "cricket", "football", "pubg", "freefire", "vlogmas", "shorts", "short", "viral", "trending", "tranding", "reels", "fyp", "shortvideo", "funnyshorts", "funnyvideo", "viralvideo", "shortsfeed", "shortsviral", "kids", "rhymes", "nursery", "children", "baby", "cartoon", "toys", "cute", "music", "remix", "bhojpuri", "dubbed", "film", "game", "minecraft", "roblox", "gta", "squid", "fun", "humor", "skit", "family", "magic"]
};

/* ---------------- Logging context (v1.8.2) ---------------- */
// Every row the extension writes now carries a `meta` object. The weekly
// read-out needs to know WHICH settings were live when a row was written, not
// just what the row says — otherwise a quiet week and a broken week look
// identical in the Sheet.
//
// Scalars are logged verbatim; lists are logged as count + hash so a row stays
// small and no keyword list is copied into the Sheet. The webhook URL is masked.

var FOCUS_LOG_SCHEMA = 1;

function focusHash(str) {
  var h = 5381;
  var s = String(str);
  for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function focusMask(key, value) {
  if (key === "syncUrl") return value ? "set" : "empty";
  if (value === undefined) return null;
  var s = typeof value === "string" ? value : JSON.stringify(value);
  return s && s.length > 240 ? s.slice(0, 240) + "\u2026" : s;
}

// Returns { logSchema, at, scalars, lists, changed }. `changed` names every key
// that differs from FOCUS_DEFAULTS right now — that list is what lets a later
// read-out say "this row was written with 3 passes/day, not the default 5".
function focusSnapshot(s) {
  s = s || {};
  var scalars = {}, lists = {}, changed = [];
  Object.keys(FOCUS_DEFAULTS).forEach(function (k) {
    var def = FOCUS_DEFAULTS[k];
    var val = s[k] === undefined ? def : s[k];
    if (Array.isArray(def)) {
      var arr = Array.isArray(val) ? val : def;
      var h = focusHash(JSON.stringify(arr));
      lists[k] = { count: arr.length, hash: h, defaultCount: def.length };
      if (h !== focusHash(JSON.stringify(def))) changed.push(k);
    } else if (def && typeof def === "object") {
      lists[k] = { count: Array.isArray(val) ? val.length : 0, hash: focusHash(JSON.stringify(val)) };
    } else {
      scalars[k] = k === "syncUrl" ? focusMask(k, val) : val;
      if (String(val) !== String(def)) changed.push(k);
    }
  });
  return {
    logSchema: FOCUS_LOG_SCHEMA,
    at: new Date().toISOString(),
    scalars: scalars,
    lists: lists,
    changed: changed
  };
}
