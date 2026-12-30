// FocusRakshak — the deep-mode rule table.
//
// ONE list, read by the service worker (declarativeNetRequest) and by the
// content script (YouTube's single-page navigations) and by the frame guard.
// Before this, background.js and content.js each kept their own copy of the
// closed paths, so a path added to one was still open in the other.
//
// Each entry carries:
//   reason  — what blocked.html says was closed
//   path    — tested against location.pathname by the content script
//   filters — declarativeNetRequest urlFilter strings for the same path
//   regex   — used where a substring filter would also match other pages

var FOCUS_DEEP = {
  BASE_ID: 900,
  MAX_ID: 960,

  // Closed in every deep session, whatever the lecture answer.
  always: [
    { reason: "shorts", path: /^\/shorts(\/|$)/, filters: ["||youtube.com/shorts"] },
    { reason: "embed", path: /^\/embed\//, filters: ["||youtube.com/embed/", "||youtube-nocookie.com/"] }
  ],

  // Closed only when the session allows lectures: search (/results) and watch
  // (/watch) stay open; everything built to be browsed does not.
  browse: [
    { reason: "feed", path: /^\/$/, regex: "^https?://(www\\.|m\\.)?youtube\\.com/?(\\?.*)?$" },
    { reason: "feed", path: /^\/feed(\/|$)/, filters: ["||youtube.com/feed", "||m.youtube.com/feed"] },
    { reason: "feed", path: /^\/@/, filters: ["||youtube.com/@", "||m.youtube.com/@"] },
    { reason: "feed", path: /^\/channel\//, filters: ["||youtube.com/channel/"] },
    { reason: "feed", path: /^\/playlist/, filters: ["||youtube.com/playlist", "||m.youtube.com/playlist"] },
    { reason: "feed", path: /^\/gaming(\/|$)/, filters: ["||youtube.com/gaming"] },
    { reason: "feed", path: /^\/hashtag\//, filters: ["||youtube.com/hashtag/"] }
  ],

  isYouTube: function (host) {
    return /(^|\.)youtube\.com$/.test(host || "");
  },

  // The reason this path is closed in this session, or null when it is open.
  reasonFor: function (pathname, session) {
    if (!session || !session.deep) return null;
    var i;
    for (i = 0; i < this.always.length; i++) {
      if (this.always[i].path.test(pathname)) return this.always[i].reason;
    }
    // No lectures needed: every youtube.com page is closed, search included.
    if (session.lectures !== "yes") return "youtube";
    for (i = 0; i < this.browse.length; i++) {
      if (this.browse[i].path.test(pathname)) return this.browse[i].reason;
    }
    return null;
  }
};
