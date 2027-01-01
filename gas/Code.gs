/**
 * じゅうどうくん そうさログの受け口（Google Apps Script）
 * スプレッドシートの「拡張機能 → Apps Script」に貼り付けて使う。
 *
 * 要求: {token, records: [...]}　応答: {ok, saved: [id], rejected: [id]}
 *
 * @OnlyCurrentDoc
 */

var SHEET_NAME = 'log';
var MAX_RECORDS = 50;
var MAX_BODY = 100000;
var LOCK_WAIT_MS = 10000;
var COLUMNS = ['t', 'k', 's', 'r', 'why', 'u', 'n', 'b', 'lim', 'try', 'p', 'map', 'd', 'id', 'device'];
var HEADER = COLUMNS.concat(['received']);
// run / new のそれぞれで必ず要る項目。ここに無い項目は空でなければならない
var REQUIRED = {
  run: ['t', 'k', 's', 'r', 'n', 'b', 'lim', 'try', 'p', 'map', 'd', 'id', 'device'],
  new: ['t', 'k', 's', 'why', 'try', 'id', 'device']
};
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** 最初に1回だけ手で実行する。シートと合言葉を用意し、合言葉をログに出す */
function setup() {
  var sheet = getSheet_(true);
  if (!hasHeader_(sheet)) throw new Error('シート「' + SHEET_NAME + '」の1行目が想定と違います。シートの名前を変えてから、もう一度実行してください');
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('TOKEN')) props.setProperty('TOKEN', Utilities.getUuid());
  console.log('準備できました。合言葉（TOKEN）: ' + props.getProperty('TOKEN'));
}

/** ブラウザで URL を開いたときの確認用。記録の中身は出さない */
function doGet() {
  var ready = false;
  try {
    ready = Boolean(PropertiesService.getScriptProperties().getProperty('TOKEN')) && hasHeader_(getSheet_(false));
  } catch (err) {
    console.error(err);
  }
  return ContentService.createTextOutput(ready ? '準備OK' : '準備がまだです（setup を実行してください）');
}

function doPost(e) {
  try {
    return reply_(receive_(e && e.postData ? e.postData.contents : ''));
  } catch (err) {
    console.error(err);
    return reply_(failure_('internal'));
  }
}

function receive_(body) {
  if (typeof body !== 'string' || !body || body.length > MAX_BODY) return failure_('body');
  var req;
  try { req = JSON.parse(body); } catch (err) { return failure_('json'); }
  var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!req || !token || req.token !== token) return failure_('token');
  if (!Array.isArray(req.records) || req.records.length > MAX_RECORDS) return failure_('records');

  var valid = [], rejected = [];
  req.records.forEach(function (rec) {
    if (isValid_(rec)) valid.push(rec);
    else rejected.push(rec && typeof rec.id === 'string' ? rec.id : null);
  });
  if (!valid.length) return { ok: true, saved: [], rejected: rejected };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) return failure_('busy');
  try {
    var sheet = getSheet_(false);
    if (!hasHeader_(sheet)) return failure_('sheet');
    append_(sheet, valid);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, saved: valid.map(function (rec) { return rec.id; }), rejected: rejected };
}

/** まだ無い id の行だけを、まとめて書き足す */
function append_(sheet, records) {
  var last = sheet.getLastRow();
  var seen = {};
  if (last > 1) {
    sheet.getRange(2, COLUMNS.indexOf('id') + 1, last - 1, 1).getValues().forEach(function (row) { seen[row[0]] = true; });
  }
  var now = new Date();
  var rows = [];
  records.forEach(function (rec) {
    if (seen[rec.id]) return;
    seen[rec.id] = true;
    rows.push(COLUMNS.map(function (key) { return isEmpty_(rec[key]) ? '' : rec[key]; }).concat([now]));
  });
  if (!rows.length) return;
  var lack = last + rows.length - sheet.getMaxRows();
  if (lack > 0) sheet.insertRowsAfter(sheet.getMaxRows(), lack); // 行を使い切ると範囲外で書けない
  sheet.getRange(last + 1, 1, rows.length, HEADER.length).setValues(rows);
  SpreadsheetApp.flush(); // ロックを放す前に書き終える
}

function isValid_(rec) {
  if (!rec || typeof rec !== 'object' || (rec.k !== 'run' && rec.k !== 'new')) return false;
  var required = REQUIRED[rec.k];
  return COLUMNS.every(function (key) {
    if (key === 'u') return rec.r === 'clear' ? isInt_(rec.u, 1, 40) : isEmpty_(rec.u);
    if (required.indexOf(key) < 0) return isEmpty_(rec[key]);
    return isValidValue_(key, rec[key]);
  });
}

// 文字の項目は決まった形だけを通すので、数式（= + - @ で始まる値）は入らない
function isValidValue_(key, v) {
  switch (key) {
    case 't': return matches_(v, /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/);
    case 'k': return v === 'run' || v === 'new';
    case 's': return isInt_(v, 1, 5);
    case 'r': return ['clear', 'short', 'bump', 'wall', 'edge'].indexOf(v) >= 0;
    case 'why': return ['ボタン', 'しっぱい後', 'クリア後'].indexOf(v) >= 0;
    case 'n': case 'b': case 'lim': return isInt_(v, 1, 40);
    case 'try': return isInt_(v, 0, 100000);
    case 'p': return matches_(v, /^[FRLT]{1,40}$/);
    case 'map': return matches_(v, /^[.#ESG]{6}(\/[.#ESG]{6}){5}$/);
    case 'd': return isInt_(v, 0, 3);
    case 'id': case 'device': return matches_(v, UUID);
  }
  return false;
}
function matches_(v, re) { return typeof v === 'string' && re.test(v); }
function isInt_(v, min, max) { return typeof v === 'number' && Math.floor(v) === v && v >= min && v <= max; }
function isEmpty_(v) { return v === undefined || v === null; }

function getSheet_(create) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet && create) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADER.length).setValues([HEADER]);
    sheet.setFrozenRows(1);
    sheet.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sheet.getRange('K:L').setNumberFormat('@');
    sheet.getRange('N:O').setNumberFormat('@');
    sheet.getRange('P:P').setNumberFormat('yyyy-mm-dd hh:mm:ss');
  }
  return sheet;
}
function hasHeader_(sheet) {
  return Boolean(sheet) && sheet.getRange(1, 1, 1, HEADER.length).getValues()[0].join() === HEADER.join();
}
function failure_(error) { return { ok: false, saved: [], rejected: [], error: error }; }
function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
