/**
 * BOC Pharmacy Learning: team training record.
 * Receives each finished lesson's quiz result from the library (GitHub Pages) and adds a row to the "Scores" sheet.
 * The "Summary" sheet shows each person's best score per lesson.
 *
 * Setup (once): paste this into Extensions > Apps Script of a new Google Sheet, run setup(), then
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone). Copy the web app URL into config.js.
 */
const SCORES = 'Scores';
const HEADERS = ['Received', 'Name', 'Staff ID', 'Lesson', 'Lesson title', 'Quick checks right', 'Quick checks total',
  'Practice right', 'Practice total', 'Score %', 'Finished at (device)', 'Attempt ID'];

function setup() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SCORES) || ss.insertSheet(SCORES);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
  const sum = ss.getSheetByName('Summary') || ss.insertSheet('Summary');
  sum.clear();
  sum.getRange('A1').setValue('Best score per person and lesson (updates by itself)').setFontWeight('bold');
  sum.getRange('A3').setFormula(
    '=IFERROR(QUERY(Scores!A:J, "select B, D, E, max(J), count(J), max(A) where B is not null ' +
    'group by B, D, E order by B, D label B \'Name\', D \'Lesson\', E \'Title\', max(J) \'Best %\', ' +
    'count(J) \'Attempts\', max(A) \'Last attempt\'", 1), "No scores yet")');
  sum.getRange('F:F').setNumberFormat('yyyy-mm-dd');
}

function doGet() {
  return ContentService.createTextOutput('BOC Pharmacy Learning scores endpoint is running.');
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const text = (v, n) => String(v == null ? '' : v).replace(/^[=+\-@]/, "'$&").slice(0, n);   // no formulas from outside
    const int = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
    const name = text(d.name, 60).trim();
    if (!name || !d.lesson) return ContentService.createTextOutput('missing name or lesson');
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sh = SpreadsheetApp.getActive().getSheetByName(SCORES);
      const ids = sh.getLastRow() > 1 ? sh.getRange(2, 12, sh.getLastRow() - 1, 1).getValues().flat() : [];
      if (d.id && ids.indexOf(String(d.id)) >= 0) return ContentService.createTextOutput('duplicate');   // a resend of the same attempt
      sh.appendRow([new Date(), name, text(d.staffId, 20), text(d.lesson, 10), text(d.title, 120),
        int(d.checksRight, 100), int(d.checksTotal, 100), int(d.practiceRight, 100), int(d.practiceTotal, 100),
        int(d.percent, 100), text(d.at, 40), text(d.id, 40)]);
    } finally { lock.releaseLock(); }
    return ContentService.createTextOutput('ok');
  } catch (err) {
    return ContentService.createTextOutput('error: ' + err);
  }
}
