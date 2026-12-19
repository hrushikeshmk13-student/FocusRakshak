// FocusRakshak — the page a deep-mode session sends you to.
//
// It is deliberately not a dead end. It says which door was closed and why, it
// repeats the goal and the time left, and where a session allows lectures it
// leaves exactly one way forward: search.

const $ = (id) => document.getElementById(id);

const COPY = {
  shorts: {
    head: "Shorts are closed",
    sub: "Short video is the one surface with no end and no cost — so deep mode removes it rather than budgeting it."
  },
  embed: {
    head: "Embedded players are closed",
    sub: "The same video, framed inside another page, is still the same video. Deep mode closes the frame too."
  },
  feed: {
    head: "The feed is closed",
    sub: "The home feed, channel pages and playlists are built to be scrolled. You can still search for what you came for."
  },
  video: {
    head: "Not the video you came for",
    sub: "This one was not reached from a search, so it is not the lecture you said you needed."
  },
  youtube: {
    head: "YouTube is closed for this session",
    sub: "You said you did not need lectures, so there is nothing here for you. Search is closed too — that is the point."
  },
  blocked: {
    head: "Closed for this session",
    sub: "This page is not one you said you needed."
  }
};

const params = new URLSearchParams(location.search);
const reason = COPY[params.get("reason")] ? params.get("reason") : "blocked";
const copy = COPY[reason];

$("head").textContent = copy.head;
$("sub").textContent = copy.sub;

let session = null;
let ticker = null;

function fmt(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return m + " min " + String(s % 60).padStart(2, "0") + " s";
}

function render() {
  if (!session) {
    $("intent").classList.add("hidden");
    $("searchForm").classList.add("hidden");
    $("hint").textContent = "No session is running. Open the toolbar to set one.";
    return;
  }
  const left = session.endsAt - Date.now();
  $("goal").textContent = session.goal || "—";
  $("timeLeft").innerHTML = left > 0
    ? "Started " + new Date(session.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) +
      " · <b>" + fmt(left) + "</b> left"
    : "The session has finished.";

  // Search stays open only when the session allows lectures.
  const canSearch = session.lectures === "yes" && left > 0;
  $("searchForm").classList.toggle("hidden", !canSearch);
  $("hint").textContent = canSearch
    ? "Search opens YouTube results. Watch pages are allowed from there — Shorts, embeds, the feed and playlists are not."
    : left > 0
      ? "YouTube is fully closed for this session. If you actually need a lecture, end the session and start a new one that allows it."
      : "Session finished. Nothing here is permanent — set a new one from the toolbar when you are ready.";
}

function load() {
  chrome.storage.local.get({ session: null }, (d) => {
    session = d.session || null;
    render();
  });
}

chrome.storage.onChanged.addListener((c, area) => {
  if (area === "local" && c.session) {
    session = c.session.newValue;
    render();
  }
});

$("searchForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("q").value.trim();
  if (!q) return $("q").focus();
  chrome.storage.local.get({ session: null }, (d) => {
    const s = d.session;
    if (!s || s.lectures !== "yes") return;
    location.href = "https://www.youtube.com/results?search_query=" + encodeURIComponent(q);
  });
});

$("study").addEventListener("click", () => {
  chrome.storage.sync.get({ studyUrl: "https://www.google.com/" }, (s) => {
    location.href = s.studyUrl || "https://www.google.com/";
  });
});

$("end").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "endSession", reason: "ended from the block page" }, () => {
    load();
  });
});

load();
ticker = setInterval(render, 1000);
