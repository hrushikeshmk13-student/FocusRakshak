// FocusRakshak — the session prompt.
//
// One page, four questions, then the browser holds you to them. It is also the
// first-run setup: on install the same page opens with nothing pre-selected, so
// the extension is configured before it is ever used rather than through a
// 30-control popup.

const $ = (id) => document.getElementById(id);

const GOALS = ["Study", "Revision", "Homework", "Lecture", "Exam prep"];
const MINUTES = [15, 25, 45, 60, 90];

// Short, second person, no scolding. A question you answer yourself lands
// harder than an instruction.
const QUOTES = [
  "You came here on purpose. Is it still on purpose?",
  "This is the tab you chose. Is it still the one you'd choose?",
  "Whatever you were about to do — was it the plan, or the escape?",
  "You said what you came for. Is this it?",
  "Nothing here is an accident. So what is this for?"
];

const LECTURE_OPTIONS = [
  { value: "yes", label: "Yes — search only, no feed", hint: "YouTube stays open for search results and the lecture you pick. The home feed, Shorts, playlists, channel pages and embeds are closed." },
  { value: "no", label: "No — close YouTube entirely", hint: "Every youtube.com page is closed for the length of the session, search included. This is the safe default." }
];

let state = { goal: "", minutes: 45, lectures: "no", quote: QUOTES[0], deep: true };

/* ---------------- chips ---------------- */

function chips(host, items, key, opts) {
  host.innerHTML = "";
  items.forEach((item) => {
    const value = typeof item === "string" ? item : item.value;
    const label = typeof item === "string" ? item : item.label;
    const el = document.createElement("label");
    el.className = "chip" + (opts && opts.wide ? " wide" : "");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = key;
    input.value = value;
    el.append(input, document.createTextNode(label));
    el.addEventListener("click", () => {
      [...host.children].forEach((c) => c.classList.remove("on"));
      el.classList.add("on");
      input.checked = true;
      state[key] = key === "minutes" ? Number(value) : value;
      if (opts && opts.onChange) opts.onChange(value);
    });
    host.append(el);
  });
}

function selectChip(host, value) {
  [...host.children].forEach((el) => {
    const input = el.querySelector("input");
    const on = input && String(input.value) === String(value);
    el.classList.toggle("on", !!on);
    if (input) input.checked = !!on;
  });
}

/* ---------------- quotes ---------------- */

function renderQuotes(host) {
  host.innerHTML = "";
  QUOTES.forEach((q) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "quote";
    b.textContent = q;
    b.addEventListener("click", () => {
      [...host.children].forEach((c) => c.classList.remove("on"));
      b.classList.add("on");
      state.quote = q;
      $("quote").value = "";
      $("quote").placeholder = "Writing your own overrides the picked line.";
    });
    host.append(b);
  });
}

/* ---------------- boot ---------------- */

chrome.storage.sync.get(FOCUS_DEFAULTS, (s) => {
  state.quote = s.quote || QUOTES[0];
  state.deep = s.deepMode !== false;
  state.minutes = Number(s.sessionMinutes) || 45;
  state.lectures = s.sessionLectures === "yes" ? "yes" : "no";

  $("deep").checked = !!state.deep;

  chips($("goals"), GOALS, "goal", {
    onChange: (v) => {
      state.goal = v;
      $("goalCustom").value = "";
    }
  });
  chips($("minutes"), MINUTES.map(String), "minutes", {
    onChange: () => ($("minutesCustom").value = "")
  });
  chips($("lectures"), LECTURE_OPTIONS, "lectures", {
    wide: true,
    onChange: (v) => {
      const opt = LECTURE_OPTIONS.find((o) => o.value === v);
      $("lectureHint").textContent = opt ? opt.hint : "";
    }
  });
  renderQuotes($("quotes"));

  // Restore what was chosen last time, so a returning session is two clicks.
  if (s.lastGoal) {
    state.goal = s.lastGoal;
    const i = GOALS.indexOf(s.lastGoal);
    if (i >= 0) selectChip($("goals"), s.lastGoal);
    else $("goalCustom").value = s.lastGoal;
  }
  selectChip($("minutes"), state.minutes);
  if (!MINUTES.includes(state.minutes)) $("minutesCustom").value = state.minutes;
  selectChip($("lectures"), state.lectures);
  const opt = LECTURE_OPTIONS.find((o) => o.value === state.lectures);
  $("lectureHint").textContent = opt ? opt.hint : "";

  const qi = QUOTES.indexOf(state.quote);
  if (qi >= 0) $("quotes").children[qi].classList.add("on");
  else $("quote").value = state.quote;

  if (!s.lastGoal && !s.setupDone) {
    $("title").textContent = "Welcome — set your first session";
    $("lede").textContent =
      "Four questions. They are what the guard reads back to you later, so answer them honestly rather than kindly.";
  }
});

$("goalCustom").addEventListener("input", () => {
  const v = $("goalCustom").value.trim();
  if (v) {
    state.goal = v;
    [...$("goals").children].forEach((c) => c.classList.remove("on"));
  }
});

$("minutesCustom").addEventListener("input", () => {
  const v = Number($("minutesCustom").value);
  if (v >= 5) {
    state.minutes = Math.min(480, Math.round(v));
    [...$("minutes").children].forEach((c) => c.classList.remove("on"));
  }
});

$("quote").addEventListener("input", () => {
  const v = $("quote").value.trim();
  if (v) {
    state.quote = v;
    [...$("quotes").children].forEach((c) => c.classList.remove("on"));
  }
});

let deepOffAt = 0;

$("deep").addEventListener("change", () => {
  state.deep = $("deep").checked;
  // Turning deep mode off is an override too: the guard drops to a warning, so
  // the button waits five seconds before it will start that way.
  deepOffAt = state.deep ? 0 : Date.now() + 5000;
});

// The start button says what it is about to do, and will not start a session
// without deep mode until the wait has passed.
setInterval(() => {
  const btn = $("start");
  if (state.deep) {
    btn.disabled = false;
    btn.textContent = "Start the session";
    return;
  }
  const left = Math.ceil((deepOffAt - Date.now()) / 1000);
  btn.disabled = left > 0;
  btn.textContent = left > 0 ? "Deep mode off \u2014 starting in " + left + " s" : "Start without deep mode";
}, 250);

/* ---------------- start ---------------- */

function showError(msg) {
  let el = document.querySelector(".err");
  if (!el) {
    el = document.createElement("div");
    el.className = "err";
    document.querySelector(".start .inner").prepend(el);
  }
  el.textContent = msg;
}

$("start").addEventListener("click", () => {
  const goal = (state.goal || "").trim();
  if (!goal) return showError("Say why you are here first — that is the whole point.");
  if (!(state.minutes >= 5)) return showError("Pick a length of at least 5 minutes.");

  const session = {
    goal,
    minutes: state.minutes,
    lectures: state.lectures,
    deep: !!state.deep,
    quote: (state.quote || FOCUS_DEFAULTS.quote).slice(0, 220),
    startedAt: Date.now(),
    endsAt: Date.now() + state.minutes * 60000
  };

  chrome.runtime.sendMessage({ type: "startSession", session }, (r) => {
    if (chrome.runtime.lastError || !r || !r.ok) {
      showError((r && r.error) || "Could not start the session. Reload the extension and try again.");
      return;
    }
    chrome.storage.sync.set({ setupDone: true, lastGoal: goal, sessionMinutes: state.minutes });
    window.close();
  });
});

$("skip").addEventListener("click", () => {
  chrome.storage.sync.set({ setupDone: true });
  chrome.runtime.sendMessage({ type: "skipSessionPrompt" }, () => void chrome.runtime.lastError);
  window.close();
});
