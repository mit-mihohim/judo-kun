// gas/Code.gs を、Google のサービスのまねを入れて node で動かす
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadGas({ token = 'test-token', setup = true } = {}) {
  const props = token ? { TOKEN: token } : {};
  const sheets = {};
  const state = { locked: false, busy: false, writes: 0, failWrite: false };

  function makeSheet() {
    const rows = [];
    let maxRows = 1000; // 新しいシートの行数
    return {
      rows,
      getLastRow: () => rows.length,
      getMaxRows: () => maxRows,
      insertRowsAfter(after, n) { maxRows += n; },
      setFrozenRows() {},
      getRange(r, c, h, w) {
        if (typeof r === 'string') return { setNumberFormat() {} };
        if (r + h - 1 > maxRows) throw new Error('範囲がシートの外');
        return {
          getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => rows[r - 1 + i]?.[c - 1 + j] ?? '')),
          setValues(values) {
            if (state.failWrite) throw new Error('書けない');
            if (values.length !== h || values.some(v => v.length !== w)) throw new Error('範囲と値の大きさが違う');
            if (r > 1) { if (!state.locked) throw new Error('ロックなしで書いた'); state.writes++; }
            values.forEach((v, i) => { rows[r - 1 + i] = [...v]; });
          }
        };
      }
    };
  }
  const book = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = makeSheet()) };
  const output = text => ({ text, setMimeType() { return this; } });
  const context = vm.createContext({
    console: { log() {}, error() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({
      tryLock() { if (state.busy) return false; state.locked = true; return true; },
      releaseLock() { state.locked = false; }
    }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, flush() {} },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: output },
    Utilities: { getUuid: () => 'generated-token' }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../gas/Code.gs'), 'utf8'), context);
  if (setup) context.setup();

  const post = body => JSON.parse(context.doPost({ postData: { contents: body } }).text);
  return {
    context, props, sheets, state, post,
    send: (records, t = token) => post(JSON.stringify({ token: t, records })),
    rows: () => sheets.log.rows.slice(1)
  };
}

module.exports = { loadGas };
