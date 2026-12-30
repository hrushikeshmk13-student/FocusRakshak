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
    { reason: "feed", path: /^\/$/, regex: "^https?://((www|m|music)\\.)?youtube\\.com/?(\\?.*)?$" },
    { reason: "feed", path: /^\/feed(\/|$)/, filters: ["||youtube.com/feed", "||m.youtube.com/feed"] },
    { reason: "feed", path: /^\/@/, filters: ["||youtube.com/@", "||m.youtube.com/@"] },
    { reason: "feed", path: /^\/channel\//, filters: ["||youtube.com/channel/"] },
    { reason: "feed", path: /^\/playlist/, filters: ["||youtube.com/playlist", "||m.youtube.com/playlist"] },
    { reason: "feed", path: /^\/gaming(\/|$)/, filters: ["||youtube.com/gaming"] },
    { reason: "feed", path: /^\/hashtag\//, filters: ["||youtube.com/hashtag/"] }
  ],

  // Surfaces outside YouTube with no natural end. Deep mode is not YouTube-only:
  // these homes and scroll feeds are closed too, while the rest of each site
  // (messages, a profile, a search) stays reachable.
  otherFeeds: [
    { host: "instagram.com", paths: [/^\/$/, /^\/reels(\/|$)/, /^\/explore(\/|$)/] },
    { host: "x.com", paths: [/^\/$/, /^\/home(\/|$)/] },
    { host: "twitter.com", paths: [/^\/$/, /^\/home(\/|$)/] },
    { host: "facebook.com", paths: [/^\/$/] },
    { host: "reddit.com", paths: [/^\/$/, /^\/r\/popular(\/|$)/] },
    { host: "snapchat.com", paths: [/^\/$/, /^\/web(\/|$)/] }
  ],

  isYouTube: function (host) {
    return /(^|\.)youtube\.com$/.test(host || "");
  },

  // The same question for the sites above: a reason, or null when open.
  otherReason: function (host, pathname, session) {
    if (!session || !session.deep) return null;
    var h = String(host || "").toLowerCase().replace(/^www\./, "");
    for (var i = 0; i < this.otherFeeds.length; i++) {
      var f = this.otherFeeds[i];
      if (h !== f.host && !h.endsWith("." + f.host)) continue;
      for (var j = 0; j < f.paths.length; j++) {
        if (f.paths[j].test(pathname)) return "feed";
      }
    }
    return null;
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
