/**
 * Google Apps Script for the Spotify usability test.
 * Results go to the Google Sheet "Spotify usability test – results" (SHEET_ID below).
 * Setup (already done for this project; repeat only if you make a new copy):
 *  1. script.google.com → New project. Paste this whole file. Save.
 *  2. Deploy → New deployment → type "Web app".
 *     Execute as: Me.  Who has access: Anyone.  Deploy, then allow access.
 *  3. Copy the Web app URL (ends in /exec) and paste it into data.js as `endpoint`.
 * Every finished test adds one row to "Responses" and one row per task to "Tasks".
 */
const SHEET_ID = "10EOFdQBAhp9bH1iQv5OHNU9IfKb7A5u1VZJGBitTvjw";
const ANSWER_COLS = ["ease_data", "cache_confirm", "ease_outage", "outage_cause", "ease_stats_A", "ease_stats_B", "stats_pref", "stats_pref_why", "confusing", "tree_quality", "tree_private", "tree_explicit", "describe"];

function sheet_(name, header) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  // keep the header row in step with the columns written below
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight("bold");
  sh.setFrozenRows(1);
  return sh;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    const ts = new Date();
    const done = d.completed !== false;
    const resp = sheet_("Responses", ["Timestamp", "Participant", "Finished", "Last step reached", "Task order (S/O first)", "Stats version order", "Device", "Minutes"].concat(ANSWER_COLS, ["Raw JSON"]));
    const mins = d.startedAt ? Math.round((ts - new Date(d.startedAt)) / 6000) / 10 : "";
    resp.appendRow([ts, d.participant, done ? "Yes" : "No (left part-way)", d.lastStep || "", d.taskOrder || "", d.statsOrder, d.device, mins]
      .concat(ANSWER_COLS.map(k => d.answers[k] === undefined ? "" : d.answers[k]), [JSON.stringify(d)]));
    const tasks = sheet_("Tasks", ["Timestamp", "Participant", "Finished test", "Task", "Version", "Success", "Ended by", "Seconds", "Clicks", "Misclicks / backtracks", "First click", "Path", "Tree choice", "Direct success"]);
    (d.tasks || []).forEach(t => tasks.appendRow([ts, d.participant, done ? "Yes" : "No", t.id, t.version, t.success, t.endedBy,
      Math.round(t.durationMs / 100) / 10, t.clicks, t.misclicks, t.firstClick ? t.firstClick.screen : "", (t.path || []).join(" → "),
      t.choice || "", t.version === "tree" ? !!t.direct : ""]));
    return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
  } finally { lock.releaseLock(); }
}

// Used by results.html to build the Maze-style report.
function doGet() {
  const sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName("Responses");
  const out = [];
  if (sh && sh.getLastRow() > 1) {
    // the Raw JSON is the right-most filled cell of each row (older rows have fewer columns)
    const vals = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
    vals.forEach(r => { for (let i = r.length - 1; i >= 0; i--) { const v = String(r[i]); if (v.charAt(0) === "{") { try { out.push(JSON.parse(v)); } catch (err) {} break; } } });
  }
  return ContentService.createTextOutput(JSON.stringify({ responses: out })).setMimeType(ContentService.MimeType.JSON);
}
