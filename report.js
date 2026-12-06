// Report page — a user-facing bug/idea form that posts straight to the author.
//
// Two delivery paths, chosen once on load:
//   1. REPORT_URL is configured in background.js  -> silent POST, nothing opens.
//   2. It is not                                 -> a pre-filled Gmail compose tab.
// The second path needs no setup at all, which is why it is the default.

const REPORT_EMAIL = "hrushikeshmk13@gmail.com";
const MIN_CHARS = 10;

const $ = (id) => document.getElementById(id);
const form = $("form");
const messageEl = $("message");
const emailEl = $("email");
const sendBtn = $("send");
const fallbackBtn = $("fallback");
const countEl = $("count");
const errEl = $("err");
const doneEl = $("done");
const seg = document.querySelector(".seg");
const pill = document.querySelector(".seg .pill");

const hasExt = typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage;

let kind = "bug";
let hasUrl = false;

/* ---------------- context tags ---------------- */

function manifestVersion() {
  try {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getManifest) {
      return chrome.runtime.getManifest().version;
    }
  } catch (e) {
    /* standalone preview */
  }
  return "dev";
}

function platformName() {
  const d = navigator.userAgentData;
  if (d && d.platform) return d.platform;
  return navigator.platform || "unknown";
}

const ctxVer = $("ctxVer");
const ctxPlat = $("ctxPlat");
ctxVer.textContent = "v" + manifestVersion();
ctxPlat.textContent = platformName();
$("ctx").hidden = false;

/* ---------------- segmented control ---------------- */

const chips = Array.from(seg.querySelectorAll("button"));

function selectKind(next) {
  kind = next;
  chips.forEach((b, i) => {
    const on = b.dataset.kind === next;
    b.setAttribute("aria-selected", on ? "true" : "false");
    if (on) pill.style.setProperty("--i", i);
  });
}

chips.forEach((b) => {
  b.addEventListener("click", () => selectKind(b.dataset.kind));
  // Arrow keys move between the three tabs, as a tablist should.
  b.addEventListener("keydown", (e) => {
    const i = chips.indexOf(b);
    let n = null;
    if (e.key === "ArrowRight") n = (i + 1) % chips.length;
    if (e.key === "ArrowLeft") n = (i - 1 + chips.length) % chips.length;
    if (n === null) return;
    e.preventDefault();
    chips[n].focus();
    selectKind(chips[n].dataset.kind);
  });
});
selectKind("bug");

/* ---------------- validation ---------------- */

function refresh() {
  const len = messageEl.value.trim().length;
  countEl.textContent = len + " / 2000";
  countEl.classList.toggle("warn", len > 1800);
  sendBtn.disabled = len < MIN_CHARS;
}

messageEl.addEventListener("input", refresh);
refresh();

/* ---------------- payload ---------------- */

function buildPayload() {
  return {
    type: "report",
    kind,
    message: messageEl.value.trim(),
    email: emailEl.value.trim(),
    meta: {
      version: manifestVersion(),
      platform: platformName(),
      at: new Date().toISOString()
    }
  };
}

function plainReport(p) {
  const lines = [
    "Kind: " + p.kind,
    "Version: " + p.meta.version + " (" + p.meta.platform + ")",
    p.email ? "Reply to: " + p.email : "Reply to: (not given)",
    "",
    p.message
  ];
  return lines.join("\n");
}

function openGmailCompose(p) {
  const subject = "FocusRakshak " + p.kind + " report — v" + p.meta.version;
  const url = new URL("https://mail.google.com/mail/");
  url.searchParams.set("view", "cm");
  url.searchParams.set("fs", "1");
  url.searchParams.set("to", REPORT_EMAIL);
  url.searchParams.set("su", subject);
  url.searchParams.set("body", plainReport(p));
  window.open(url.toString(), "_blank", "noopener");
}

/* ---------------- states ---------------- */

function showError(text) {
  errEl.textContent = text;
  errEl.classList.add("on");
}

function clearError() {
  errEl.classList.remove("on");
  errEl.textContent = "";
}

function setSending(on) {
  sendBtn.classList.toggle("sending", on);
  sendBtn.disabled = on || messageEl.value.trim().length < MIN_CHARS;
}

function burst() {
  const box = $("confetti");
  box.innerHTML = "";
  const colours = ["#b4763a", "#d98324", "#e8b06a", "#3f7d58", "#e9d3b4"];
  for (let i = 0; i < 24; i++) {
    const bit = document.createElement("i");
    const angle = (Math.PI * (i / 23)) - Math.PI / 2;
    const dist = 120 + Math.random() * 130;
    bit.style.setProperty("--x", Math.cos(angle) * dist + "px");
    bit.style.setProperty("--y", Math.sin(angle) * dist + 60 + "px");
    bit.style.setProperty("--r", Math.round(Math.random() * 720 - 360) + "deg");
    bit.style.background = colours[i % colours.length];
    bit.style.animationDelay = Math.random() * 80 + "ms";
    box.appendChild(bit);
  }
  setTimeout(() => (box.innerHTML = ""), 1600);
}

function showDone(title, msg) {
  $("doneTitle").textContent = title;
  $("doneMsg").textContent = msg;
  form.style.display = "none";
  doneEl.classList.add("on");
  burst();
}

function reset() {
  doneEl.classList.remove("on");
  form.style.display = "";
  messageEl.value = "";
  emailEl.value = "";
  refresh();
  clearError();
  selectKind("bug");
  messageEl.focus();
}

/* ---------------- submit ---------------- */

form.addEventListener("submit", (e) => {
  e.preventDefault();
  clearError();
  const payload = buildPayload();
  if (payload.message.length < MIN_CHARS) {
    showError("Add a little more detail — at least " + MIN_CHARS + " characters.");
    messageEl.focus();
    return;
  }

  // No webhook configured: open the compose window synchronously, inside the
  // click, so the browser does not treat it as a popup.
  if (!hasUrl) {
    openGmailCompose(payload);
    showDone("Gmail is open", "Your report is drafted in a new tab — press send there and it comes straight to me.");
    return;
  }

  setSending(true);
  chrome.runtime.sendMessage({ type: "report", payload }, (res) => {
    setSending(false);
    if (chrome.runtime.lastError) {
      showError("Could not reach the extension: " + chrome.runtime.lastError.message);
      return;
    }
    if (res && res.ok) {
      showDone("Report sent", "Thank you — it landed in the inbox. If you left an email, you will get a reply.");
      return;
    }
    showError((res && res.error) || "The report could not be sent. Use the mail-app option below.");
  });
});

fallbackBtn.addEventListener("click", () => {
  const payload = buildPayload();
  if (payload.message.length < MIN_CHARS) {
    showError("Write the report first, then choose how to send it.");
    messageEl.focus();
    return;
  }
  openGmailCompose(payload);
});

$("again").addEventListener("click", reset);

/* ---------------- ask the worker whether a webhook exists ---------------- */

if (hasExt) {
  chrome.runtime.sendMessage({ type: "reportConfig" }, (res) => {
    if (chrome.runtime.lastError) return;
    hasUrl = Boolean(res && res.url);
    if (!hasUrl) {
      sendBtn.querySelector(".label").textContent = "Send with Gmail";
      // The primary button is already the Gmail path, so the second link would
      // just be the same action twice.
      fallbackBtn.hidden = true;
    }
  });
}
