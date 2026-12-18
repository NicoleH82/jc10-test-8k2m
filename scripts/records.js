/* ============================================================
   scripts/records.js —— 個人遊戲紀錄的「純規則」（只計算，不碰畫面、不碰儲存）      【規格鎖定】
   對應 SPEC.md v1.0 §2.2、§4（圖鑑、十項成就、完整收藏）、§9（個人紀錄），以及階段 0 架構 §4.4、§4.5、§5.2。
   - 輸入「百分之一秒整數 cs」（與成績、封號、誤差共用同一個值），輸出「新的紀錄」與「這一局的結果單」。
   - 一局只會呼叫一次（由 scripts/session.js 保證）；不讀、不寫儲存（由 scripts/storage.js 負責）。
   - 「有效挑戰次數」「已收藏款數」不另外儲存，由「十款蛋各自的獲得次數」推導，所以兩邊永遠不會對不上。
   - 成就的判斷條件寫在這裡；成就的名稱與條件文字在 config/achievements.js（規格鎖定）。
   修改這個檔案等於修改規格（成就條件、最佳紀錄規則），請先經製作人同意。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};

  var VERSION = 1;                 /* 資料版本：欄位改變時才會加一（目前只有 1） */
  var EGGS = 10, ACHS = 10;
  var TARGET_CS = 1000, MAX_CS = 3000;
  var MAX_COUNT = 10000000;        /* 單一蛋款次數的合理上限；超過視為資料異常 */
  var PERFECT_NO = 6;              /* NO.06 10 全 10 美 */

  function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }

  function zeros() { var a = [], i; for (i = 0; i < EGGS; i++) { a.push(0); } return a; }

  /* 全新的（空白）紀錄。
     v：資料版本；best：個人最佳（百分之一秒整數，從未有過是 null，畫面顯示「—」）；
     counts：NO.01～NO.10 各自的獲得次數；streak：連續獲得 NO.06 的次數；ach：已解鎖成就編號；
     rev／w／era：儲存層用來防止「多個分頁同時寫入」的技術欄位（寫入序號、寫入者代號、重設世代），玩家看不到。 */
  function blank() {
    return { v: VERSION, best: null, counts: zeros(), streak: 0, ach: [], rev: 0, w: '', era: 0 };
  }

  function clone(rec) {
    return { v: rec.v, best: rec.best, counts: rec.counts.slice(), streak: rec.streak, ach: rec.ach.slice(), rev: rec.rev, w: rec.w, era: rec.era };
  }

  /* ---------- 由「各款獲得次數」推導的數字 ---------- */
  function total(rec) { var t = 0, i; for (i = 0; i < EGGS; i++) { t += rec.counts[i]; } return t; }
  function collected(rec) { var n = 0, i; for (i = 0; i < EGGS; i++) { if (rec.counts[i] > 0) { n++; } } return n; }
  function hasEgg(rec, no) { return no >= 1 && no <= EGGS && rec.counts[no - 1] > 0; }
  function hasAch(rec, no) { return rec.ach.indexOf(no) !== -1; }
  function bestError(rec) { return rec.best === null ? null : Math.abs(rec.best - TARGET_CS); }

  /* ---------- 十項成就的判斷條件（SPEC §4.2；cs 是這一局的百分之一秒整數） ----------
     回傳「這一局結算之後」符合條件的成就編號；是否為「新解鎖」由呼叫端與既有紀錄比對。
     rec 是「已經加入這一局」的新紀錄。 */
  function qualifying(rec, cs, eggNo) {
    var t = total(rec), c = collected(rec), out = [];
    if (t >= 1) { out.push(1); }                                           /* 01 初試蛋啼：完成第一次煎蛋 */
    if (cs === 1000) { out.push(2); }                                      /* 02 10 年一遇：精準煎出 10.00 秒 */
    if (t >= 10) { out.push(3); }                                          /* 03 10 足的蛋癡：累積完成 10 次煎蛋 */
    if (rec.streak >= 3) { out.push(4); }                                  /* 04 十年如一日：連續 3 次獲得「10 全 10 美」 */
    if (cs === 100) { out.push(5); }                                       /* 05 蛋生之初：剛好煎出 1.00 秒 */
    if (cs === 1111) { out.push(6); }                                      /* 06 下一個十年：剛好煎出 11.11 秒 */
    if (c >= 5) { out.push(7); }                                           /* 07 半熟的人生：蒐集任意 5 款太陽蛋 */
    if (rec.counts[0] > 0 && rec.counts[9] > 0) { out.push(8); }           /* 08 物極必反：NO.01 與 NO.10 兩款皆已收藏 */
    if (eggNo === PERFECT_NO && t % 10 === 0) { out.push(9); }             /* 09 十年磨一蛋：第 10、20、30……次有效挑戰獲得「10 全 10 美」 */
    if (c === EGGS) { out.push(10); }                                      /* 10 好事成 10：蒐集全部 10 款太陽蛋 */
    return out;
  }

  /* 只靠「現有紀錄」就能判斷的成就（01、03、07、08、10）：用在載入時的一致性補強（只補、不刪） */
  function derivable(rec) {
    var t = total(rec), c = collected(rec), out = [];
    if (t >= 1) { out.push(1); }
    if (t >= 10) { out.push(3); }
    if (c >= 5) { out.push(7); }
    if (rec.counts[0] > 0 && rec.counts[9] > 0) { out.push(8); }
    if (c === EGGS) { out.push(10); }
    return out;
  }

  /* ---------- 一局結算（要嘛全部更新，要嘛全部不更新） ----------
     階段 0 架構 §4.5：該款獲得次數加一 → 是否新蛋 → 有效挑戰總數 → 最佳紀錄 → 連續成功 → 成就。
     回傳 { record, outcome }；不修改傳入的 rec。 */
  function apply(rec, cs, rules) {
    rules = rules || JC.rules;
    if (!isInt(cs) || cs < 0 || cs > MAX_CS) { throw new Error('結算用的百分之一秒整數不正確：' + cs); }
    var no = rules.eggNoForCs(cs);
    if (!no) { throw new Error('找不到對應的蛋款（蛋款設定可能有誤）：' + cs); }
    var next = clone(rec);

    var prevCount = next.counts[no - 1];
    next.counts[no - 1] = prevCount + 1;
    var isNewEgg = (prevCount === 0);

    var err = Math.abs(cs - TARGET_CS);
    var prevBest = rec.best;
    var bestUpdated = (rec.best === null) || (err < Math.abs(rec.best - TARGET_CS));    /* 嚴格較小才更新；誤差相同保留較早的 */
    if (bestUpdated) { next.best = cs; }

    next.streak = (no === PERFECT_NO) ? rec.streak + 1 : 0;                              /* NO.06 加一，其他蛋款歸零 */

    var q = qualifying(next, cs, no), newAch = [], i;
    for (i = 0; i < q.length; i++) {
      if (!hasAch(next, q[i])) { newAch.push(q[i]); next.ach.push(q[i]); }
    }
    next.ach.sort(function (a, b) { return a - b; });

    return {
      record: next,
      outcome: {
        cs: cs, eggNo: no, isNewEgg: isNewEgg, eggCount: next.counts[no - 1],
        total: total(next), collected: collected(next),
        bestUpdated: bestUpdated, prevBest: prevBest, best: next.best,
        streak: next.streak, newAch: newAch,
        justCompleted: newAch.indexOf(10) !== -1       /* 首次集滿十款：觸發完整收藏祝福（D-09） */
      }
    };
  }

  /* ---------- 讀取到的資料：逐欄檢查，能救的保留、不能救的用預設 ----------
     回傳 { record, newer, corrupt, filled, problems }
       newer：資料版本比這個程式新 → 呼叫端不可覆寫
       corrupt：有欄位格式不正確（已修好）→ 呼叫端要備份原始內容並提示一次
       filled：只是依次數補上可推導的成就（不算損毀、不提示） */
  function validate(raw) {
    var res = { record: null, newer: false, corrupt: false, filled: false, problems: [] };
    function bad(msg) { res.corrupt = true; res.problems.push(msg); }
    if (!raw || typeof raw !== 'object' || Object.prototype.toString.call(raw) === '[object Array]') {
      res.record = blank(); bad('紀錄不是正確的格式'); return res;
    }
    if (isInt(raw.v) && raw.v > VERSION) { res.newer = true; res.record = blank(); return res; }
    var rec = blank(), i;
    if (!isInt(raw.v) || raw.v < 1) { bad('缺少資料版本'); }

    if (raw.best === null || raw.best === undefined) { rec.best = null; }
    else if (isInt(raw.best) && raw.best >= 0 && raw.best <= MAX_CS) { rec.best = raw.best; }
    else { bad('個人最佳格式不正確'); }

    if (Object.prototype.toString.call(raw.counts) === '[object Array]') {
      if (raw.counts.length !== EGGS) { bad('蛋款次數的數量不是 10'); }
      for (i = 0; i < EGGS; i++) {
        var c = raw.counts[i];
        if (isInt(c) && c >= 0 && c <= MAX_COUNT) { rec.counts[i] = c; }
        else if (c !== undefined) { bad('NO.' + (i < 9 ? '0' : '') + (i + 1) + ' 的次數不正確'); }
      }
    } else { bad('蛋款次數不是清單'); }

    if (isInt(raw.streak) && raw.streak >= 0 && raw.streak <= MAX_COUNT) { rec.streak = raw.streak; }
    else if (raw.streak !== undefined) { bad('連續成功次數不正確'); }
    if (rec.streak > rec.counts[PERFECT_NO - 1]) { rec.streak = rec.counts[PERFECT_NO - 1]; bad('連續成功次數大於 NO.06 的次數'); }

    if (Object.prototype.toString.call(raw.ach) === '[object Array]') {
      var seen = {};
      for (i = 0; i < raw.ach.length; i++) {
        var a = raw.ach[i];
        if (isInt(a) && a >= 1 && a <= ACHS) { if (!seen[a]) { seen[a] = true; rec.ach.push(a); } }
        else { bad('成就清單裡有不正確的項目'); }
      }
    } else if (raw.ach !== undefined) { bad('成就清單不是清單'); }

    if (isInt(raw.rev) && raw.rev >= 0) { rec.rev = raw.rev; }
    if (typeof raw.w === 'string' && raw.w.length <= 64) { rec.w = raw.w; }
    if (isInt(raw.era) && raw.era >= 0) { rec.era = raw.era; }

    /* 一致性補強：只補、不刪。由次數就能判斷的成就若缺少，補上（事件型成就 02、04、05、06、09 不動） */
    var d = derivable(rec);
    for (i = 0; i < d.length; i++) { if (!hasAch(rec, d[i])) { rec.ach.push(d[i]); res.filled = true; } }
    rec.ach.sort(function (x, y) { return x - y; });
    res.record = rec;
    return res;
  }

  /* ---------- 成就頁用：每項成就的狀態與（一般成就的）完成進度 ----------
     隱藏成就未解鎖時，progress 一律是 null（不透露任何條件）。 */
  function achievementView(rec) {
    var cfg = (JC.config && JC.config.achievements) || [], out = [], i, a, un, p, t = total(rec), c = collected(rec);
    for (i = 0; i < cfg.length; i++) {
      a = cfg[i]; un = hasAch(rec, a.no); p = null;
      if (!a.hidden) {
        if (a.no === 1) { p = { cur: Math.min(t, 1), max: 1 }; }
        else if (a.no === 3) { p = { cur: Math.min(t, 10), max: 10 }; }
        else if (a.no === 7) { p = { cur: Math.min(c, 5), max: 5 }; }
        else if (a.no === 10) { p = { cur: c, max: EGGS }; }
      }
      out.push({ no: a.no, unlocked: un, hidden: !!a.hidden, progress: un ? null : p });
    }
    return out;
  }

  JC.records = {
    VERSION: VERSION, EGGS: EGGS, ACHS: ACHS,
    blank: blank, clone: clone, total: total, collected: collected, hasEgg: hasEgg, hasAch: hasAch, bestError: bestError,
    qualifying: qualifying, derivable: derivable, apply: apply, validate: validate, achievementView: achievementView
  };
  JC.loaded['scripts/records.js'] = true;
})(this);
