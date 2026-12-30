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
let logged = false;

// Local calendar date, the same key the rest of the extension uses.
function todayKey() {
  const d = new Date();
  return (
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
  );
}

// Every landing on this page is one row: the only record of how often a door
// was tried. Without it the Sheet cannot tell "never tempted" from "blocked
// twenty times".
function logBlocked() {
  if (logged) return;
  logged = true;
  try {
    chrome.runtime.sendMessage(
      {
        type: "sync",
        payload: {
          type: "blocked",
          date: todayKey(),
          ts: Date.now(),
          kind: "deep",
          what: reason,
          why: copy.head,
          from: (session && session.goal ? session.goal : "").slice(0, 120),
          meta: {
            logSchema: 1,
            v: chrome.runtime.getManifest().version,
            reason: reason,
            blockedUrl: (document.referrer || "").slice(0, 300),
            goal: session ? session.goal : null,
            minutes: session ? session.minutes : null,
            lectures: session ? session.lectures : null,
            leftMinutes: session ? Math.max(0, Math.round((session.endsAt - Date.now()) / 60000)) : null
          }
        }
      },
      () => void chrome.runtime.lastError
    );
  } catch (e) {
    /* logging never blocks the page */
  }
}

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
    logBlocked();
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
  // The override costs something: type the goal back, then wait five seconds.
  if ($("endPact").firstChild) return;
  $("endPact").append(
    buildEndPact(session, () => {
      chrome.runtime.sendMessage({ type: "endSession", reason: "ended from the block page" }, () => {
        $("endPact").textContent = "";
        load();
      });
    })
  );
});

load();
ticker = setInterval(render, 1000);
