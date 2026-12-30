// FocusRakshak — the frame guard.
//
// content.js runs in the top frame only (all_frames:false), so a Short or an
// embedded player inside an iframe was covered by the network rules alone — and
// only for the URLs those rules list. This small script runs at document_start
// in every youtube.com frame (not the top one) and applies the same rule table
// to the frame's own path.

(function () {
  if (window.top === window) return; // the top frame is content.js's job
  if (!FOCUS_DEEP.isYouTube(location.hostname)) return;

  chrome.storage.local.get({ session: null }, function (d) {
    var s = d.session;
    if (!s || !s.deep || !s.endsAt || s.endsAt <= Date.now()) return;
    var reason = FOCUS_DEEP.reasonFor(location.pathname, s);
    if (!reason) return;
    location.replace(chrome.runtime.getURL("blocked.html?reason=" + reason));
  });
})();
