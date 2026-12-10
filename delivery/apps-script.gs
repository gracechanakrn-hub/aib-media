/**
 * All in Bloom delivery form: saves each submission to the "Delivery Details" tab.
 *
 * Where this goes: open the AIB Monthly Bouquet Tracker, Extensions > Apps Script, paste this file, then
 * Deploy > New deployment > Web app, "Execute as: Me", "Who has access: Anyone". Copy the web app URL
 * into WEBHOOK_URL in config.js. After any later edit here, use Deploy > Manage deployments > Edit > New version.
 */
var SHEET_NAME = 'Delivery Details';
var MAX_DAYS_AHEAD = 120;

// Column order of the tab. "text" columns are stored exactly as typed, so a leading 0 or "=" is never reinterpreted.
var COLUMNS = [
  ['submitted_at', 'yyyy-mm-dd hh:mm'], ['line_user_id', '@'], ['line_name', '@'], ['delivery_date', 'yyyy-mm-dd'],
  ['delivery_time', '@'], ['receiver_name', '@'], ['receiver_mobile', '@'], ['bouquet', '@'], ['address', '@'],
  ['subdistrict', '@'], ['district', '@'], ['province', '@'], ['postcode', '@'], ['note', '@']
];
var LIMITS = { line_user_id: 64, line_name: 100, delivery_time: 40, receiver_name: 60, receiver_mobile: 10, bouquet: 80,
  address: 200, subdistrict: 60, district: 60, province: 60, postcode: 5, note: 300 };

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var p = clean_((e && e.parameter) || {});
    var problem = check_(p, new Date());
    if (problem) return reply_({ ok: false, error: problem });

    lock.waitLock(20000);
    var book = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = book.getSheetByName(SHEET_NAME);
    if (!sheet) return reply_({ ok: false, error: 'missing tab: ' + SHEET_NAME });

    var tz = book.getSpreadsheetTimeZone();
    var values = COLUMNS.map(function (c) {
      if (c[0] === 'submitted_at') return new Date();
      if (c[0] === 'delivery_date') return Utilities.parseDate(p.delivery_date, tz, 'yyyy-MM-dd');
      return p[c[0]];
    });
    var range = sheet.getRange(sheet.getLastRow() + 1, 1, 1, COLUMNS.length);
    range.setNumberFormats([COLUMNS.map(function (c) { return c[1]; })]);
    range.setValues([values]);
    return reply_({ ok: true });
  } catch (err) {
    return reply_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

// Opening the URL in a browser shows this, which is a quick way to confirm the deployment is live.
function doGet() {
  return reply_({ ok: true, service: 'AIB delivery form' });
}

function clean_(raw) {
  var out = {};
  Object.keys(LIMITS).forEach(function (k) {
    out[k] = String(raw[k] == null ? '' : raw[k]).replace(/\s+/g, ' ').trim().replace(/^[=+]+\s*/, '').slice(0, LIMITS[k]);
  });
  out.delivery_date = String(raw.delivery_date || '').trim();
  return out;
}

// The form already checks all of this on the phone. It is repeated here because anyone can post to a public URL.
function check_(p, now) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.delivery_date)) return 'delivery_date';
  var d = p.delivery_date.split('-').map(Number);
  var day = Date.UTC(d[0], d[1] - 1, d[2]);
  var back = new Date(day);
  if (back.getUTCFullYear() !== d[0] || back.getUTCMonth() !== d[1] - 1 || back.getUTCDate() !== d[2]) return 'delivery_date';
  var bangkok = new Date(now.getTime() + 7 * 3600 * 1000);
  var today = Date.UTC(bangkok.getUTCFullYear(), bangkok.getUTCMonth(), bangkok.getUTCDate());
  if (day < today || day > today + MAX_DAYS_AHEAD * 86400000) return 'delivery_date';
  if (!p.delivery_time) return 'delivery_time';
  if (p.receiver_name.length < 2) return 'receiver_name';
  if (!/^0[689]\d{8}$/.test(p.receiver_mobile)) return 'receiver_mobile';
  if (p.bouquet.length < 2) return 'bouquet';
  if (p.address.length < 5) return 'address';
  if (!p.subdistrict || !p.district || !p.province) return 'area';
  if (p.postcode && !/^\d{5}$/.test(p.postcode)) return 'postcode';
  return '';
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
