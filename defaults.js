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
  quote: "You said you'd study. Is this moving you forward?",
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

  syncUrl: "",
  pomodoroEnabled: true,
  pomodoroMinutes: 20,
  reminderSeconds: 3,
  reminderSize: 20,
  reminderText: "Quick reset \u2014 breathe, then back to focus.",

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
