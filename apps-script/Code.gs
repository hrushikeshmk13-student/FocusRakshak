/**
 * FocusRakshak — Google Sheets webhook.
 *
 * Paste this into the Apps Script editor of your "Shorts Guard Log" spreadsheet
 * (Extensions → Apps Script), then deploy it as a Web app and copy the URL into
 * the extension's "Sync webhook URL" setting.
 *
 * POST  — journal entries, passes, heartbeats, removal attempts.
 * GET   — the uninstall beacon (chrome.runtime.setUninstallURL).
 */

var HEADERS = [
  "receivedAt", "type", "date", "ts", "kind",
  "what", "why", "from", "passesUsed", "shortsViewed"
];

// Where user reports from the extension's report page are delivered.
var REPORT_INBOX = "hrushikeshmk13@gmail.com";

function json(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureLog() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Log") || ss.insertSheet("Log");
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
  return sheet;
}

// Reports get their own tab so they never pollute the focus log or the weekly
// analysis, which reads the Log tab by type.
function ensureReports() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Reports") || ss.insertSheet("Reports");
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(["receivedAt", "kind", "message", "replyTo", "version", "platform"]);
  }
  return sheet;
}

function handleReport(d) {
  var meta = d.meta || {};
  var kind = String(d.kind || "other").slice(0, 40);
  var message = String(d.message || "").slice(0, 4000);
  var replyTo = String(d.email || "").trim().slice(0, 200);
  var version = String(meta.version || "").slice(0, 40);
  var platform = String(meta.platform || "").slice(0, 80);

  if (!message) return json({ ok: false, error: "Empty report." });

  try {
    ensureReports().appendRow([new Date(), kind, message, replyTo, version, platform]);
  } catch (err) {
    // The email matters more than the paper trail.
  }

  var body = [
    "Kind: " + kind,
    "Version: " + (version || "unknown") + " (" + (platform || "unknown") + ")",
    "Reply to: " + (replyTo || "not given"),
    "Received: " + new Date().toString(),
    "",
    message
  ].join("\n");

  var options = {
    to: REPORT_INBOX,
    subject: "FocusRakshak " + kind + " report - v" + (version || "?"),
    body: body
  };
  if (replyTo) options.replyTo = replyTo;

  try {
    MailApp.sendEmail(options);
  } catch (err) {
    return json({ ok: false, error: "Mail failed: " + String(err) });
  }

  return json({ ok: true });
}

function doPost(e) {
  var d = {};
  try {
    d = JSON.parse(e.postData.contents);
  } catch (err) {
    d = {};
  }

  // Reports are emailed to the author and filed on their own tab.
  if (d.type === "report") return handleReport(d);

  var sheet = ensureLog();
  sheet.appendRow([
    new Date(),
    d.type || "",
    d.date || "",
    d.ts || "",
    d.kind || "",
    d.what || "",
    d.why || "",
    d.from || "",
    d.passesUsed != null ? d.passesUsed : "",
    d.shortsViewed != null ? d.shortsViewed : ""
  ]);
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Uninstall beacon lands here as a GET with ?event=uninstall */
function doGet(e) {
  var sheet = ensureLog();
  var p = (e && e.parameter) || {};
  sheet.appendRow([new Date(), p.event || "get", "", "", "", "", "", "", "", ""]);
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Optional: run once from the editor to test. */
function test() {
  doPost({ postData: { contents: JSON.stringify({
    type: "entry", date: "2026-01-01", ts: Date.now(),
    kind: "note", what: "test row", why: "checking", from: "setup"
  }) } });
}
