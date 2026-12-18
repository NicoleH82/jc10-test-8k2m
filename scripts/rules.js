/* ============================================================
   scripts/rules.js —— 純規則（只計算，不碰畫面、不碰儲存）      【規格鎖定】
   - 秒數換算：毫秒 ÷ 10，四捨五入（剛好 .5 進位），限制 0–3000（百分之一秒整數）
   - 十款蛋判定、誤差、顯示格式
   - 封號、成就、誤差、最佳紀錄都共用同一個「百分之一秒整數」（SPEC §2.2）
   修改這個檔案等於修改規格，請先經製作人同意。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};

  var TARGET_CS = 1000;   // 目標 10.00 秒
  var MAX_CS = 3000;      // 上限 30.00 秒
  var MAX_MS = 30000;     // 煎蛋最長 30 秒

  /* 毫秒 → 百分之一秒整數：四捨五入（.5 進位），並限制在 0–3000。
     不是有限數字、或小於 0 的情況（時鐘異常）一律當作 0。 */
  function msToCs(ms) {
    if (typeof ms !== 'number' || !isFinite(ms) || ms < 0) { return 0; }
    var cs = Math.floor((ms + 5) / 10);
    return cs > MAX_CS ? MAX_CS : cs;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* 百分之一秒整數 → 兩位小數字串（全程用整數運算，避免 12.3 或浮點誤差） */
  function formatCs(cs) {
    cs = Math.max(0, Math.floor(cs));
    return Math.floor(cs / 100) + '.' + pad2(cs % 100);
  }

  /* 與目標 10.00 秒的絕對誤差（百分之一秒整數） */
  function errorCs(cs) { return Math.abs(cs - TARGET_CS); }

  /* 把「9.895」這種文字解析成整數毫秒（用文字拆解，不用小數相乘，避免浮點誤差）。
     最多 3 位小數；回傳 { ok:true, ms } 或 { ok:false, reason }。 */
  function parseSecondsToMs(text) {
    var s = String(text == null ? '' : text).replace(/^\s+|\s+$/g, '');
    if (s === '') { return { ok: false, reason: '請輸入秒數，例如 9.895' }; }
    if (!/^\d{1,3}(\.\d{1,3})?$/.test(s)) {
      return { ok: false, reason: '格式不正確：請輸入 0 到 999 的數字，最多三位小數（例如 9.895）' };
    }
    var parts = s.split('.');
    var frac = ((parts[1] || '') + '000').substring(0, 3);
    return { ok: true, ms: parseInt(parts[0], 10) * 1000 + parseInt(frac, 10) };
  }

  /* ---------- 十款蛋對照表 ---------- */
  var cache = null;

  /* 檢查蛋款設定：10 款、編號 1–10、區間首尾相接且完整覆蓋 0–3000。回傳錯誤清單（空 = 正常）。 */
  function validateEggs(eggs) {
    var errors = [];
    if (!eggs || eggs.length !== 10) {
      errors.push('十款蛋設定的數量不是 10（目前 ' + (eggs ? eggs.length : 0) + '）');
      return errors;
    }
    var seen = {}, i, e;
    for (i = 0; i < eggs.length; i++) {
      e = eggs[i];
      if (typeof e.no !== 'number' || e.no < 1 || e.no > 10) { errors.push('第 ' + (i + 1) + ' 筆蛋款編號不正確'); continue; }
      if (seen[e.no]) { errors.push('蛋款編號重複：NO.' + pad2(e.no)); }
      seen[e.no] = true;
      if (typeof e.minCs !== 'number' || typeof e.maxCs !== 'number' || e.minCs > e.maxCs) {
        errors.push('NO.' + pad2(e.no) + ' 的秒數區間不正確');
      }
    }
    if (errors.length) { return errors; }
    var counts = [], v;
    for (v = 0; v <= MAX_CS; v++) { counts.push(0); }
    for (i = 0; i < eggs.length; i++) {
      e = eggs[i];
      for (v = Math.max(0, e.minCs); v <= Math.min(MAX_CS, e.maxCs); v++) { counts[v]++; }
      if (e.minCs < 0 || e.maxCs > MAX_CS) { errors.push('NO.' + pad2(e.no) + ' 的區間超出 0–3000'); }
    }
    var gaps = [], overlaps = [];
    for (v = 0; v <= MAX_CS; v++) {
      if (counts[v] === 0) { gaps.push(v); }
      else if (counts[v] > 1) { overlaps.push(v); }
    }
    if (gaps.length) { errors.push('秒數區間有空缺（例如 ' + formatCs(gaps[0]) + ' 秒），共 ' + gaps.length + ' 個值沒有對應的蛋款'); }
    if (overlaps.length) { errors.push('秒數區間有重疊（例如 ' + formatCs(overlaps[0]) + ' 秒），共 ' + overlaps.length + ' 個值對應多款蛋'); }
    return errors;
  }

  function buildTable() {
    var eggs = (JC.config && JC.config.eggs) || [];
    var errors = validateEggs(eggs);
    var table = [], i, v;
    if (!errors.length) {
      for (v = 0; v <= MAX_CS; v++) { table.push(0); }
      for (i = 0; i < eggs.length; i++) {
        for (v = eggs[i].minCs; v <= eggs[i].maxCs; v++) { table[v] = eggs[i].no; }
      }
    }
    cache = { table: table, errors: errors };
    return cache;
  }

  function resetCache() { cache = null; }

  /* 百分之一秒整數 → 蛋款編號 1–10；設定有誤時回傳 0 */
  function eggNoForCs(cs) {
    var c = cache || buildTable();
    if (c.errors.length) { return 0; }
    cs = Math.max(0, Math.min(MAX_CS, Math.floor(cs)));
    return c.table[cs];
  }

  function eggByNo(no) {
    var eggs = (JC.config && JC.config.eggs) || [];
    for (var i = 0; i < eggs.length; i++) { if (eggs[i].no === no) { return eggs[i]; } }
    return null;
  }

  /* 產生「結果單」。kind：'manual'（手動起鍋）｜'auto'（滿 30 秒自動起鍋）｜'dev'（測試）
     rawMs：實際經過毫秒（僅供除錯顯示，判定只看 cs）。 */
  function makeResult(cs, kind, rawMs) {
    var no = eggNoForCs(cs);
    var err = errorCs(cs);
    return {
      cs: cs,
      display: formatCs(cs),
      errorCs: err,
      errorDisplay: formatCs(err),
      eggNo: no,
      egg: eggByNo(no),
      kind: kind,
      rawMs: (typeof rawMs === 'number' ? rawMs : null)
    };
  }

  /* 共用入口：實際經過毫秒 → 結果單（正式遊戲與 DEV 測試都走這一個函式） */
  function resultFromElapsedMs(elapsedMs, kind) {
    var cs = (kind === 'auto') ? MAX_CS : msToCs(elapsedMs);
    return makeResult(cs, kind, elapsedMs);
  }

  JC.rules = {
    TARGET_CS: TARGET_CS, MAX_CS: MAX_CS, MAX_MS: MAX_MS,
    msToCs: msToCs, formatCs: formatCs, errorCs: errorCs,
    parseSecondsToMs: parseSecondsToMs,
    validateEggs: validateEggs, resetCache: resetCache,
    eggNoForCs: eggNoForCs, eggByNo: eggByNo,
    makeResult: makeResult, resultFromElapsedMs: resultFromElapsedMs
  };
  JC.loaded['scripts/rules.js'] = true;
})(this);
