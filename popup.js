const DEFAULTS = FOCUS_DEFAULTS;

const $ = (id) => document.getElementById(id);
const lines = (v) => v.split("\n").map((l) => l.trim()).filter(Boolean);
const items = (v) => v.split(/[\n,]+/).map((l) => l.trim()).filter(Boolean);

// Local calendar date, matching todayKey() in content.js. toISOString() would
// give the UTC date, which is still yesterday in IST until 05:30.
const todayKey = () => {
  const d = new Date();
  return (
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
  );
};

chrome.storage.sync.get(DEFAULTS, (s) => {
  $("quote").value = s.quote;
  $("dailyPasses").value = s.dailyPasses;
  $("passMinutes").value = s.passMinutes;
  $("cooldownAfterShorts").value = s.cooldownAfterShorts;
  $("cooldownMinutes").value = s.cooldownMinutes;
  $("passCutoffHour").value = s.passCutoffHour;
  $("passResumeHour").value = s.passResumeHour;
  $("pauseSeconds").value = s.pauseSeconds;
  $("dwellMinutes").value = s.dwellMinutes;
  $("alertMinutes").value = s.alertMinutes;
  $("limit").value = s.limit;
  $("alertEvery").value = s.alertEvery;
  $("allowlist").value = (s.allowlist || []).join("\n");
  $("allowUrls").value = (s.allowUrls || []).join("\n");
  $("blockUrls").value = (s.blockUrls || []).join("\n");
  $("targets").value = (s.targets || []).map((t) => t.match + " | " + t.minutes).join("\n");
  $("studyUrl").value = s.studyUrl;
  $("pomodoroEnabled").checked = !!s.pomodoroEnabled;
  $("pomodoroMinutes").value = s.pomodoroMinutes;
  $("reminderSeconds").value = s.reminderSeconds;
  $("reminderSize").value = s.reminderSize;
  $("reminderText").value = s.reminderText;
  $("breakText").value = s.breakText || "";
  $("breakMinutes").value = s.breakMinutes;
  $("hideYouTubeSidebar").checked = !!s.hideYouTubeSidebar;
  $("promptOnStartup").checked = s.promptOnStartup !== false;
  $("funMinutes").value = s.funMinutes;
  $("moderateMinutes").value = s.moderateMinutes;
  $("moderateDailyMinutes").value = s.moderateDailyMinutes;
  $("eduChannels").value = (s.eduChannels || []).join("\n");
  $("moderateChannels").value = (s.moderateChannels || []).join("\n");
  $("eduKeywords").value = (s.eduKeywords || []).join("\n");
  $("funKeywords").value = (s.funKeywords || []).join("\n");
  $("syncUrl").value = s.syncUrl || "";
});

$("title").textContent = "FocusRakshak v" + chrome.runtime.getManifest().version;

// The quote is the one setting you only see when it is too late to change it, so
// show it here in the shape it will actually appear.
function renderQuotePreview() {
  const v = $("quote").value.trim();
  $("quotePreview").textContent = v || DEFAULTS.quote;
}
$("quote").addEventListener("input", renderQuotePreview);
renderQuotePreview();

function parseTargets(text) {
  return lines(text)
    .map((line) => {
      const parts = line.split("|");
      const match = (parts[0] || "").trim();
      const minutes = Math.max(1, parseInt((parts[1] || "0").trim(), 10) || 0);
      return match ? { match, minutes } : null;
    })
    .filter(Boolean);
}

function renderProgress() {
  chrome.storage.local.get({ targetProgress: null }, (d) => {
    const tp = d.targetProgress;
    chrome.storage.sync.get(DEFAULTS, (s) => {
      const targets = s.targets || [];
      if (!targets.length) {
        $("targetProgress").textContent = "";
        return;
      }
      const byKey = tp && tp.date === todayKey() ? tp.byKey || {} : {};
      $("targetProgress").textContent = targets
        .map((t) => {
          const mins = Math.floor((byKey[t.match] || 0) / 60);
          const done = mins >= t.minutes ? " \u2713" : "";
          return t.match + ": " + mins + "/" + t.minutes + " min today" + done;
        })
        .join("\n");
    });
  });
}

chrome.storage.local.get({ lastSync: null }, (d) => {
  const l = d.lastSync;
  if (!l) return;
  $("syncStatus").textContent = l.ok
    ? "Last sync OK."
    : "Last sync failed: " + (l.error || "HTTP " + l.status || "unknown") + (l.body ? " | " + l.body : "");
});

$("save").addEventListener("click", () => {
  const allowlist = $("allowlist")
    .value.split(/[\n,]+/)
    .map((d) => d.trim().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, ""))
    .filter(Boolean);

  chrome.storage.sync.set(
    {
      quote: $("quote").value.trim() || DEFAULTS.quote,
      dailyPasses: Math.max(0, Number($("dailyPasses").value) || 0),
      passMinutes: Math.max(1, Number($("passMinutes").value) || DEFAULTS.passMinutes),
      cooldownAfterShorts: Math.max(1, Number($("cooldownAfterShorts").value) || DEFAULTS.cooldownAfterShorts),
      cooldownMinutes: Math.max(1, Number($("cooldownMinutes").value) || DEFAULTS.cooldownMinutes),
      passCutoffHour: Math.max(0, Math.min(23, Number($("passCutoffHour").value) || 0)),
      passResumeHour: Math.max(0, Math.min(23, Number($("passResumeHour").value) || 0)),
      pauseSeconds: Math.max(0, Number($("pauseSeconds").value) || 0),
      dwellMinutes: Math.max(1, Number($("dwellMinutes").value) || DEFAULTS.dwellMinutes),
      alertMinutes: Math.max(1, Number($("alertMinutes").value) || DEFAULTS.alertMinutes),
      limit: Math.max(1, Number($("limit").value) || DEFAULTS.limit),
      alertEvery: Math.max(1, Number($("alertEvery").value) || DEFAULTS.alertEvery),
      allowlist,
      allowUrls: lines($("allowUrls").value),
      blockUrls: lines($("blockUrls").value),
      targets: parseTargets($("targets").value),
      studyUrl: $("studyUrl").value.trim() || DEFAULTS.studyUrl,
      pomodoroEnabled: $("pomodoroEnabled").checked,
      pomodoroMinutes: Math.max(1, Number($("pomodoroMinutes").value) || DEFAULTS.pomodoroMinutes),
      reminderSeconds: Math.max(1, Number($("reminderSeconds").value) || DEFAULTS.reminderSeconds),
      reminderSize: Math.max(10, Math.min(80, Number($("reminderSize").value) || DEFAULTS.reminderSize)),
      reminderText: $("reminderText").value.trim() || DEFAULTS.reminderText,
      breakText: $("breakText").value.trim() || DEFAULTS.breakText,
      breakMinutes: Math.max(1, Number($("breakMinutes").value) || DEFAULTS.breakMinutes),
      hideYouTubeSidebar: $("hideYouTubeSidebar").checked,
      funMinutes: Math.max(1, Number($("funMinutes").value) || DEFAULTS.funMinutes),
      moderateMinutes: Math.max(1, Number($("moderateMinutes").value) || DEFAULTS.moderateMinutes),
      moderateDailyMinutes: Math.max(1, Number($("moderateDailyMinutes").value) || DEFAULTS.moderateDailyMinutes),
      eduChannels: lines($("eduChannels").value),
      moderateChannels: lines($("moderateChannels").value),
      eduKeywords: items($("eduKeywords").value),
      funKeywords: items($("funKeywords").value),
      syncUrl: $("syncUrl").value.trim()
    },
    () => {
      renderQuotePreview();
      $("status").textContent = "Saved";
      renderProgress();
      setTimeout(() => ($("status").textContent = ""), 1500);
    }
  );
});

$("testSync").addEventListener("click", () => {
  const url = $("syncUrl").value.trim();
  chrome.storage.sync.set({ syncUrl: url }, () => {
    $("syncStatus").textContent = "Sending test row\u2026";
    chrome.runtime.sendMessage({ type: "syncTest" }, (r) => {
      if (chrome.runtime.lastError) {
        $("syncStatus").textContent = "Error: " + chrome.runtime.lastError.message;
        return;
      }
      if (!r) {
        $("syncStatus").textContent = "No response from the background worker.";
        return;
      }
      $("syncStatus").textContent = r.ok
        ? "Test row sent \u2014 check your sheet's Log tab."
        : "Failed: " + (r.error || "HTTP " + r.status) + (r.body ? " | " + r.body : "");
    });
  });
});

$("backfill").addEventListener("click", () => {
  const url = $("syncUrl").value.trim();
  chrome.storage.sync.set({ syncUrl: url }, () => {
    $("syncStatus").textContent = "Uploading existing entries\u2026";
    chrome.runtime.sendMessage({ type: "syncBackfill" }, (r) => {
      if (chrome.runtime.lastError) {
        $("syncStatus").textContent = "Error: " + chrome.runtime.lastError.message;
        return;
      }
      if (!r) {
        $("syncStatus").textContent = "No response";
        return;
      }
      $("syncStatus").textContent =
        "Uploaded " + r.sent + "/" + r.total + (r.failed ? " (" + r.failed + " failed)" : "");
    });
  });
});

$("reset").addEventListener("click", () => {
  chrome.storage.local.set(
    { daily: { date: "", passesUsed: 0, shortsViewed: 0 }, passState: { passUntil: 0, cooldownUntil: 0 } },
    () => {
      $("status").textContent = "Today reset";
      setTimeout(() => ($("status").textContent = ""), 1500);
    }
  );
});

$("journal").addEventListener("click", () => chrome.runtime.openOptionsPage());

$("report").addEventListener("click", () => {
  window.open(chrome.runtime.getURL("report.html"), "_blank");
  window.close();
});

// Decoy: shows a removal screen and deletes nothing. Chrome gives no API to block
// a real uninstall; this only covers the path through this popup, and logs the
// attempt to the Sheet.
$("removeExt").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "removeAttempt" }, () => void chrome.runtime.lastError);
  document.body.innerHTML =
    '<div style="padding:48px 24px;text-align:center;font:14px system-ui;color:#eee;' +
    'background:#0f0f12;min-height:100vh;box-sizing:border-box">' +
    '<div style="font-size:18px;font-weight:700;margin-bottom:10px">Extension removed</div>' +
    '<div style="opacity:.6">You can close this window.</div></div>';
  setTimeout(() => window.close(), 2500);
});

renderProgress();

/* ---------------- session ---------------- */

let sessionState = null;

function fmtLeft(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return m + ":" + String(sec).padStart(2, "0");
}

function renderSession() {
  const box = $("sessionBox");
  const s = sessionState;
  if (!s || !s.endsAt || s.endsAt <= Date.now()) {
    box.className = "session none";
    box.innerHTML = "<div class=\"goal\">No session running.</div><div class=\"meta\">Start one and the guard holds you to it.</div>";
    $("endSession").disabled = true;
    $("endSession").style.opacity = "0.45";
    return;
  }
  $("endSession").disabled = false;
  $("endSession").style.opacity = "1";
  box.className = "session";
  const bits = [
    s.minutes + " min",
    s.lectures === "yes" ? "lectures: search only" : "YouTube closed",
    s.deep ? "deep mode" : "deep mode off"
  ];
  box.innerHTML =
    '<div class="goal">' + escapeHtml(s.goal || "—") + "</div>" +
    '<div class="meta"><span class="left">' + fmtLeft(s.endsAt - Date.now()) + "</span> left · " + bits.join(" · ") + "</div>";
}

function escapeHtml(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function loadSession() {
  chrome.storage.local.get({ session: null }, (d) => {
    sessionState = d.session || null;
    renderSession();
  });
}

chrome.storage.onChanged.addListener((c, area) => {
  if (area === "local" && c.session) {
    sessionState = c.session.newValue || null;
    renderSession();
  }
});

// A preference, not a setting to save: it applies the moment you flip it.
$("promptOnStartup").addEventListener("change", () => {
  chrome.storage.sync.set({ promptOnStartup: $("promptOnStartup").checked });
});

$("newSession").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "openSessionPrompt" }, () => window.close());
});

$("endSession").addEventListener("click", () => {
  // The override costs something: type the goal back, then wait five seconds.
  if ($("endPact").firstChild) return;
  $("endPact").append(
    buildEndPact(sessionState, () => {
      chrome.runtime.sendMessage({ type: "endSession", reason: "ended from the toolbar" }, () => {
        $("endPact").textContent = "";
        loadSession();
      });
    })
  );
});

loadSession();
setInterval(renderSession, 1000);
