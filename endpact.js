// FocusRakshak — the end-of-session effort pact.
//
// Ending a session is the override, and the moment you want to override is the
// worst moment to judge: that is what a precommitment is for. So the override
// costs something — type the goal back, then wait five seconds. Shared by the
// popup and the block page so both ask the same question the same way.

var END_PACT_WAIT_MS = 5000;

function buildEndPact(session, onConfirm) {
  var goal = String((session && session.goal) || "").trim();
  var expected = (goal || "end").toLowerCase();
  var openedAt = Date.now();

  var wrap = document.createElement("div");
  wrap.className = "end-pact";
  wrap.style.cssText =
    "margin-top:10px;padding:10px 12px;border-radius:10px;border:1px solid currentColor;" +
    "font:12px/1.45 system-ui,sans-serif;opacity:.95;text-align:left";

  var ask = document.createElement("div");
  ask.textContent = goal
    ? "You said: \u201c" + goal + "\u201d. Type it back to end the session."
    : "Type END to end the session.";

  var input = document.createElement("input");
  input.type = "text";
  input.autocomplete = "off";
  input.placeholder = goal ? "type the goal back" : "END";
  input.style.cssText =
    "width:100%;margin:8px 0;padding:6px 8px;border-radius:8px;border:1px solid currentColor;" +
    "background:transparent;color:inherit;font:inherit";

  var row = document.createElement("div");
  row.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";

  var confirmBtn = document.createElement("button");
  confirmBtn.textContent = "End session";
  confirmBtn.disabled = true;

  var cancel = document.createElement("button");
  cancel.textContent = "Keep going";

  var timer = setInterval(refresh, 250);

  function refresh() {
    var left = Math.ceil((END_PACT_WAIT_MS - (Date.now() - openedAt)) / 1000);
    var matched = input.value.trim().toLowerCase() === expected;
    confirmBtn.disabled = !(matched && left <= 0);
    confirmBtn.textContent = left > 0 ? "End session (" + left + " s)" : "End session";
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  cancel.addEventListener("click", function () {
    stop();
    wrap.remove();
  });

  confirmBtn.addEventListener("click", function () {
    if (confirmBtn.disabled) return;
    stop();
    onConfirm();
  });

  row.append(confirmBtn, cancel);
  wrap.append(ask, input, row);
  try {
    input.focus();
  } catch (e) {
    /* focus is a nicety */
  }
  return wrap;
}
