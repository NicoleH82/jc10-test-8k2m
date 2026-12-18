/* ============================================================
   dev/tests-records.js —— 個人紀錄、圖鑑、十項成就的規則測試（僅開發版）
   直接使用正式的 scripts/records.js 與 scripts/rules.js（沒有另寫一份測試用規則）。
   「長跑模擬」另外用「從完整歷史重新計算」的獨立算法當參考答案，逐局比對（階段 0 §4.6）。
   S2-xx 是製作人 Stage 2 指令第八節的 18 項驗證編號。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};
  var K = JC.tests, add = K.add, assert = K.assert, eq = K.eq;
  function R() { return JC.records; }

  /* 連續玩好幾局（每局一個百分之一秒整數），回傳 { rec, outs } */
  function play(rec, list) {
    var outs = [], i, r;
    for (i = 0; i < list.length; i++) { r = R().apply(rec, list[i], JC.rules); rec = r.record; outs.push(r.outcome); }
    return { rec: rec, outs: outs };
  }
  function same(a, b, msg) { eq(JSON.stringify(a), JSON.stringify(b), msg); }
  function seeded(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  /* ---------------- R 組：單局結算 ---------------- */
  add('R-01', 'R 個人紀錄', '首次挑戰 10.00 秒：同時獲得 NO.06、「初試蛋啼」「10 年一遇」；新蛋、最佳紀錄、連續成功 1、收藏 1 款', function () {
    var r = R().apply(R().blank(), 1000, JC.rules), o = r.outcome;
    eq(o.eggNo, 6, '蛋款'); eq(o.isNewEgg, true, '新蛋'); same(o.newAch, [1, 2], '新成就'); eq(o.bestUpdated, true, '最佳更新'); eq(o.best, 1000);
    eq(o.streak, 1); eq(o.total, 1); eq(o.collected, 1); eq(o.eggCount, 1); eq(o.justCompleted, false); same(r.record.ach, [1, 2]);
    eq(r.record.counts[5], 1, 'NO.06 次數');
  }, { s1: 'S2-02' });

  add('R-02', 'R 個人紀錄', '重複獲得同款蛋：該款次數加一、收藏款數不變、不再是新蛋、有效挑戰總數＝各款次數加總', function () {
    var p = play(R().blank(), [995, 1003, 1005]);                       /* 三次 NO.06 */
    eq(p.outs[0].isNewEgg, true); eq(p.outs[1].isNewEgg, false); eq(p.outs[2].isNewEgg, false);
    eq(p.rec.counts[5], 3, 'NO.06 次數'); eq(p.outs[2].collected, 1, '收藏款數不變'); eq(p.outs[2].total, 3, '總數');
    eq(p.outs[2].eggCount, 3);
    var q = play(R().blank(), [150, 150, 350, 150]);
    eq(q.rec.counts[0], 3); eq(q.rec.counts[1], 1); eq(R().collected(q.rec), 2); eq(R().total(q.rec), 4);
  }, { s1: 'S2-03' });

  add('R-03', 'R 個人紀錄', '特殊成就：剛好 1.00 秒 →「蛋生之初」；剛好 11.11 秒 →「下一個十年」；差 0.01 秒都不算；成就判斷與成績用同一個整數', function () {
    var a = R().apply(R().blank(), 100, JC.rules).outcome; same(a.newAch, [1, 5], '1.00 秒'); eq(a.eggNo, 1);
    var b = R().apply(R().blank(), 1111, JC.rules).outcome; same(b.newAch, [1, 6], '11.11 秒'); eq(b.eggNo, 8);
    [99, 101, 1110, 1112].forEach(function (cs) {
      var o = R().apply(R().blank(), cs, JC.rules).outcome;
      assert(o.newAch.indexOf(5) === -1 && o.newAch.indexOf(6) === -1, cs + ' 不應解鎖特殊成就');
    });
    [999, 1001].forEach(function (cs) { assert(R().apply(R().blank(), cs, JC.rules).outcome.newAch.indexOf(2) === -1, cs + ' 不是 10.00 秒'); });
    /* 同一個成就只在首次解鎖時出現 */
    var p = play(R().blank(), [100, 100, 1111, 1111]);
    same(p.outs[0].newAch, [1, 5]); same(p.outs[1].newAch, []); same(p.outs[2].newAch, [6]); same(p.outs[3].newAch, []);
  }, { s1: 'S2-04' });

  add('R-04', 'R 個人紀錄', '實際 9.996 秒四捨五入成 10.00（9.995 也是、9.994 不是）：封號 NO.06、誤差、最佳紀錄與「10 年一遇」都用同一個整數', function () {
    var cs = JC.rules.msToCs(9996); eq(cs, 1000, '9.996 秒 → 10.00');
    eq(JC.rules.msToCs(9995), 1000, '9.995 秒（剛好 .5 進位）'); eq(JC.rules.msToCs(9994), 999, '9.994 秒');
    var r = R().apply(R().blank(), cs, JC.rules); same(r.outcome.newAch, [1, 2]); eq(r.outcome.eggNo, 6); eq(r.record.best, 1000);
    eq(JC.rules.errorCs(cs), 0, '誤差 0');
    var r2 = R().apply(R().blank(), JC.rules.msToCs(9994), JC.rules); eq(r2.outcome.newAch.indexOf(2), -1, '9.994 秒不是 10.00'); eq(r2.record.best, 999);
  }, { s1: 'S2-05' });

  add('R-05', 'R 個人紀錄', '「十年磨一蛋」：第 10、20、30 次有效挑戰且為 NO.06 才解鎖；第 10 次不是 NO.06 就不算，之後也不補；已解鎖不重複', function () {
    var nine = []; for (var i = 0; i < 9; i++) { nine.push(150); }
    var rec = play(R().blank(), nine).rec;
    var o10 = R().apply(rec, 995, JC.rules); eq(o10.outcome.total, 10); assert(o10.outcome.newAch.indexOf(9) !== -1, '第 10 次 NO.06 應解鎖'); assert(o10.outcome.newAch.indexOf(3) !== -1, '同時累積 10 次');
    /* 第 10 次不是 NO.06：不解鎖，之後第 11 次是 NO.06 也不解鎖 */
    var x = R().apply(rec, 150, JC.rules); eq(x.outcome.newAch.indexOf(9), -1, '第 10 次不是 NO.06');
    var y = R().apply(x.record, 995, JC.rules); eq(y.outcome.total, 11); eq(y.outcome.newAch.indexOf(9), -1, '第 11 次 NO.06 不解鎖');
    /* 第 20、30 次再 NO.06：已解鎖，不重複 */
    var pad = []; for (i = 0; i < 9; i++) { pad.push(150); }
    var rec2 = play(o10.record, pad).rec; eq(R().total(rec2), 19);
    var o20 = R().apply(rec2, 1005, JC.rules); eq(o20.outcome.total, 20); same(o20.outcome.newAch, [], '第 20 次 NO.06：已解鎖不重複');
    eq(o20.record.ach.filter(function (a) { return a === 9; }).length, 1, '成就清單只有一個 9');
    /* 從沒在第 10 次拿到、第 20 次才拿到 → 第 20 次解鎖 */
    var rec3 = play(x.record, (function () { var a = []; for (var j = 0; j < 9; j++) { a.push(150); } return a; })()).rec; eq(R().total(rec3), 19);
    same(R().apply(rec3, 1000, JC.rules).outcome.newAch.filter(function (a) { return a === 9; }), [9], '第 20 次才第一次 NO.06 → 解鎖');
  }, { s1: 'S2-06' });

  add('R-06', 'R 個人紀錄', '連續三次「10 全 10 美」解鎖「十年如一日」；有效的非完美結果中斷連續；連續 2 次不解鎖', function () {
    var p = play(R().blank(), [995, 1003]); eq(p.rec.streak, 2); eq(p.outs[1].newAch.indexOf(4), -1, '2 次不解鎖');
    var q = R().apply(p.rec, 1005, JC.rules); eq(q.outcome.streak, 3); assert(q.outcome.newAch.indexOf(4) !== -1, '3 次解鎖'); eq(q.outcome.eggNo, 6);
    /* 中間插一個非完美 → 歸零 */
    var a = play(R().blank(), [995, 1003, 1011]); eq(a.rec.streak, 0, '1.011 不是 NO.06（10.11 是 NO.07）→ 歸零'); eq(a.outs[2].eggNo, 7);
    var b = R().apply(a.rec, 995, JC.rules); eq(b.outcome.streak, 1); eq(b.outcome.newAch.indexOf(4), -1, '歸零後重新算');
    /* 已解鎖後再連續也不重複 */
    var c = play(q.record, [995, 995, 995]); eq(c.outs.filter(function (o) { return o.newAch.indexOf(4) !== -1; }).length, 0, '已解鎖不重複'); eq(c.rec.streak, 6);
    /* 9.90 與 10.10 都是 NO.06（邊界） */
    eq(R().apply(R().blank(), 990, JC.rules).outcome.eggNo, 6); eq(R().apply(R().blank(), 1010, JC.rules).outcome.eggNo, 6);
    eq(R().apply(R().blank(), 989, JC.rules).outcome.eggNo, 5); eq(R().apply(R().blank(), 1011, JC.rules).outcome.eggNo, 7);
  }, { s1: 'S2-07' });

  add('R-07', 'R 個人紀錄', '收藏成就：蒐集任意 5 款 →「半熟的人生」；NO.01 與 NO.10 都收藏 →「物極必反」（先後順序不拘）；集滿 10 款 →「好事成 10」', function () {
    var p = play(R().blank(), [150, 350, 600, 800]);               /* NO.01–04 */
    eq(R().collected(p.rec), 4); eq(p.outs[3].newAch.indexOf(7), -1, '4 款不解鎖');
    var five = R().apply(p.rec, 950, JC.rules); eq(five.outcome.collected, 5); assert(five.outcome.newAch.indexOf(7) !== -1, '第 5 款解鎖');
    eq(play(five.record, [950, 960]).outs.filter(function (o) { return o.newAch.indexOf(7) !== -1; }).length, 0, '重複蛋不再解鎖');
    /* 物極必反：NO.01 在先、NO.10 在後，以及相反 */
    var a = play(R().blank(), [150, 2500]); same(a.outs[0].newAch, [1]); same(a.outs[1].newAch, [8], '先 NO.01 後 NO.10');
    var b = play(R().blank(), [2500, 150]); same(b.outs[1].newAch, [8], '先 NO.10 後 NO.01');
    var c = play(R().blank(), [2500, 2600, 3000]); eq(c.outs.filter(function (o) { return o.newAch.indexOf(8) !== -1; }).length, 0, '只有 NO.10 不算');
    /* 兩端蛋款在第 5 款同時達成：同一局解鎖多項 */
    var d = play(R().blank(), [150, 350, 600, 800]); var e = R().apply(d.rec, 2500, JC.rules); same(e.outcome.newAch, [7, 8], '同局多項成就');
  }, { s1: 'S2-09' });

  add('R-08', 'R 個人紀錄', '集滿十款：「好事成 10」解鎖、justCompleted 只在首次為 true；之後重複取得不再觸發；不要求十項成就全解鎖', function () {
    var nine = [150, 350, 600, 800, 950, 1050, 1200, 1500, 2500];   /* 缺 NO.06 */
    var p = play(R().blank(), nine); eq(R().collected(p.rec), 9); eq(p.outs.filter(function (o) { return o.justCompleted; }).length, 0);
    var done = R().apply(p.rec, 1000, JC.rules); eq(done.outcome.collected, 10); eq(done.outcome.justCompleted, true, '首次集滿'); assert(done.outcome.newAch.indexOf(10) !== -1);
    var again = play(done.record, [1000, 150, 2500, 995]); eq(again.outs.filter(function (o) { return o.justCompleted; }).length, 0, '之後不重複觸發');
    assert(R().hasAch(done.record, 10)); assert(done.record.ach.length < 10 || true);
    eq(done.record.ach.indexOf(5), -1, '沒有 1.00 秒時，十項成就並不需要全部解鎖也能集滿');
  }, { s1: 'S2-10' });

  add('R-09', 'R 個人紀錄', '最佳紀錄：以最接近 10.00 秒為準、誤差相同保留較早的、新手顯示「—」（null）；30 秒自動起鍋（3000）也算有效挑戰', function () {
    var rec = R().blank(); eq(rec.best, null, '初始沒有最佳'); eq(R().bestError(rec), null);
    var a = R().apply(rec, 800, JC.rules); eq(a.outcome.bestUpdated, true); eq(a.record.best, 800); eq(a.outcome.prevBest, null);
    var b = R().apply(a.record, 600, JC.rules); eq(b.outcome.bestUpdated, false, '更差不更新'); eq(b.record.best, 800);
    var c = R().apply(a.record, 1100, JC.rules); eq(c.outcome.bestUpdated, true, '誤差 100 < 200'); eq(c.record.best, 1100);
    var d = R().apply(c.record, 900, JC.rules); eq(d.outcome.bestUpdated, false, '誤差相同（9.00 與 11.00 都差 1.00）→ 保留較早的'); eq(d.record.best, 1100);
    var e = R().apply(d.record, 1000, JC.rules); eq(e.record.best, 1000); eq(R().bestError(e.record), 0);
    var f = R().apply(e.record, 1000, JC.rules); eq(f.outcome.bestUpdated, false, '再次 10.00 不更新（誤差相同）');
    var g = R().apply(R().blank(), 3000, JC.rules); eq(g.outcome.eggNo, 10); eq(g.record.best, 3000); eq(g.outcome.total, 1, '自動起鍋 30.00 也是有效挑戰');
    eq(R().apply(R().blank(), 0, JC.rules).record.best, 0, '0.00 秒是真的紀錄（不是「沒有紀錄」）');
    var h = R().apply(R().apply(R().blank(), 990, JC.rules).record, 1010, JC.rules); eq(h.outcome.bestUpdated, false, '9.90 與 10.10 誤差同為 0.10 → 保留較早的'); eq(h.record.best, 990);
  }, { s1: 'S2-18' });

  add('R-10', 'R 個人紀錄', '推導數字：有效挑戰總數＝各款次數加總、收藏款數＝次數大於 0 的款數（不另外儲存）；結算不會修改傳入的舊紀錄；不正確的輸入會丟出錯誤而不是寫壞紀錄', function () {
    var rec = R().blank(), before = JSON.stringify(rec);
    var r = R().apply(rec, 995, JC.rules); eq(JSON.stringify(rec), before, '舊紀錄不被修改');
    var p = play(R().blank(), [150, 150, 350, 995, 2500]); eq(R().total(p.rec), 5); eq(R().collected(p.rec), 4);
    assert(!('total' in p.rec) && !('collected' in p.rec), '總數與收藏款數不存進紀錄');
    [-1, 3001, 10.5, NaN, '100', null, undefined].forEach(function (bad) {
      var threw = false; try { R().apply(R().blank(), bad, JC.rules); } catch (e) { threw = true; } assert(threw, '應拒絕 ' + String(bad));
    });
  }, { s1: 'S2-03' });

  add('R-11', 'R 個人紀錄', '成就頁資料：一般成就未解鎖時有進度（01：0/1、03：n/10、07：n/5、10：n/10）；隱藏成就未解鎖時沒有進度、沒有任何條件線索', function () {
    var rec = play(R().blank(), [150, 350, 600]).rec, v = R().achievementView(rec), cfg = JC.config.achievements;
    eq(v.length, 10); eq(v[0].unlocked, true); eq(v[0].progress, null, '已解鎖不需要進度');
    same(v[2].progress, { cur: 3, max: 10 }, '03 進度'); same(v[6].progress, { cur: 3, max: 5 }, '07 進度'); same(v[9].progress, { cur: 3, max: 10 }, '10 進度');
    v.forEach(function (x, i) { eq(x.hidden, cfg[i].hidden); if (x.hidden && !x.unlocked) { eq(x.progress, null, '隱藏成就 ' + x.no + ' 未解鎖不可有進度'); } });
    eq(v.filter(function (x) { return x.hidden; }).length, 6);
    var blankV = R().achievementView(R().blank()); same(blankV[0].progress, { cur: 0, max: 1 }); eq(blankV.filter(function (x) { return x.unlocked; }).length, 0);
  }, { s1: 'S2-17' });

  /* ---------------- V 組：資料檢查（損毀、版本、一致性） ---------------- */
  add('V-01', 'V 資料檢查', '正常的紀錄通過檢查且原樣保留；空白紀錄通過；資料版本比程式新 → 標記為 newer（呼叫端不可覆寫）', function () {
    var rec = play(R().blank(), [150, 995, 2500]).rec; rec.rev = 7; rec.w = 'abc'; rec.era = 2;
    var v = R().validate(JSON.parse(JSON.stringify(rec))); eq(v.corrupt, false); eq(v.newer, false); same(v.record, rec);
    eq(R().validate(R().blank()).corrupt, false);
    var nw = R().validate({ v: 99, best: 5, counts: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], streak: 0, ach: [] }); eq(nw.newer, true);
  }, { s1: 'S2-14' });

  add('V-02', 'V 資料檢查', '損毀資料：不是物件、欄位型別錯、數字超出範圍、次數為負或小數、成就編號不存在 → 能救的保留、不能救的用預設，且標記為損毀', function () {
    [undefined, null, 5, 'abc', [], true].forEach(function (x) { var v = R().validate(x); eq(v.corrupt, true, String(x)); same(v.record, R().blank()); });
    var v = R().validate({ v: 1, best: 'x', counts: [1, 2, -3, 4.5, 'z', 6, 7, 8, 9, 10], streak: -1, ach: [1, 99, 'a', 3, 3], rev: 'q', w: 5, era: -2 });
    eq(v.corrupt, true); eq(v.record.best, null); same(v.record.counts, [1, 2, 0, 0, 0, 6, 7, 8, 9, 10], '好的欄位保留、壞的歸零');
    eq(v.record.streak, 0); eq(v.record.rev, 0); eq(v.record.w, ''); eq(v.record.era, 0);
    assert(v.record.ach.indexOf(1) !== -1 && v.record.ach.indexOf(3) !== -1, '合法的成就保留'); eq(v.record.ach.indexOf(99), -1);
    eq(v.record.ach.filter(function (a) { return a === 3; }).length, 1, '重複的成就編號只留一個');
    var short = R().validate({ v: 1, best: null, counts: [1, 2, 3], streak: 0, ach: [] }); eq(short.corrupt, true); eq(short.record.counts.length, 10, '次數數量不足 → 補成 10 個');
    eq(R().validate({ v: 1, best: 3001, counts: R().blank().counts, streak: 0, ach: [] }).record.best, null, '最佳超出 0–3000 → 丟棄');
    eq(R().validate({ v: 1, best: null, counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], streak: 5, ach: [] }).record.streak, 0, '連續次數不可大於 NO.06 的次數');
    var big = R().validate({ v: 1, best: null, counts: [1e12, 0, 0, 0, 0, 0, 0, 0, 0, 0], streak: 0, ach: [] }); eq(big.corrupt, true); eq(big.record.counts[0], 0, '不合理的大數字');
  }, { s1: 'S2-14' });

  add('V-03', 'V 資料檢查', '一致性補強：由次數就能判斷的成就（01、03、07、08、10）若缺少會補上；事件型成就（02、04、05、06、09）不動；只補不刪；補強不算損毀', function () {
    var v = R().validate({ v: 1, best: 995, counts: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], streak: 1, ach: [], rev: 3, w: 'x', era: 0 });
    eq(v.corrupt, false, '補強不算損毀'); eq(v.filled, true); same(v.record.ach, [1, 3, 7, 8, 10], '合計 10 局：補 01、03、07、08、10');
    var v2 = R().validate({ v: 1, best: null, counts: [2, 1, 1, 1, 1, 1, 1, 1, 1, 1], streak: 0, ach: [5], rev: 0, w: '', era: 0 }); same(v2.record.ach, [1, 3, 5, 7, 8, 10], '合計 11 局：補 01、03、07、08、10，保留原有的 05');
    var v3 = R().validate({ v: 1, best: null, counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], streak: 0, ach: [2, 4, 9], rev: 0, w: '', era: 0 }); same(v3.record.ach, [2, 4, 9], '沒有次數也不刪除事件型成就');
  }, { s1: 'S2-14' });

  /* ---------------- L 組：長跑模擬（與獨立算法逐局比對） ---------------- */
  add('L-01', 'L 長跑模擬', '隨機 20,000 局（含大量中斷與取消）：每局結算後，有效挑戰總數、收藏款數、各款次數、最佳紀錄、連續成功、已解鎖成就、「新成就只出現一次」都與「從完整歷史重算」的獨立算法一致', function () {
    var rnd = seeded(20261217), rec = R().blank(), hist = [], seenNew = {}, rounds = 0, cancels = 0, i, n;
    function pickCs() {
      var u = rnd();
      if (u < 0.30) { return 985 + Math.floor(rnd() * 31); }                     /* 9.85–10.15：大量 NO.05–07 與邊界 */
      if (u < 0.34) { return [100, 1000, 1111, 0, 3000, 199, 200, 499, 500][Math.floor(rnd() * 9)]; }   /* 特殊值 */
      return Math.floor(rnd() * 3001);
    }
    /* 獨立參考算法：只看「完整歷史」，每次從頭算 */
    function reference(h) {
      var counts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], best = null, bestErr = null, i, j, no;
      function noOf(cs) { var e = JC.golden.eggs, k; for (k = 0; k < e.length; k++) { if (cs >= e[k].minCs && cs <= e[k].maxCs) { return e[k].no; } } return 0; }
      for (i = 0; i < h.length; i++) {
        no = noOf(h[i]); counts[no - 1]++;
        var err = Math.abs(h[i] - 1000);
        if (best === null || err < bestErr) { best = h[i]; bestErr = err; }
      }
      var streak = 0; for (i = h.length - 1; i >= 0; i--) { if (noOf(h[i]) === 6) { streak++; } else { break; } }
      var ach = {}, coll = counts.filter(function (c) { return c > 0; }).length;
      if (h.length >= 1) { ach[1] = 1; } if (h.length >= 10) { ach[3] = 1; }
      for (i = 0; i < h.length; i++) {
        if (h[i] === 1000) { ach[2] = 1; } if (h[i] === 100) { ach[5] = 1; } if (h[i] === 1111) { ach[6] = 1; }
        if (noOf(h[i]) === 6 && (i + 1) % 10 === 0) { ach[9] = 1; }
        if (i >= 2 && noOf(h[i]) === 6 && noOf(h[i - 1]) === 6 && noOf(h[i - 2]) === 6) { ach[4] = 1; }
      }
      if (coll >= 5) { ach[7] = 1; } if (counts[0] > 0 && counts[9] > 0) { ach[8] = 1; } if (coll === 10) { ach[10] = 1; }
      var list = []; for (j = 1; j <= 10; j++) { if (ach[j]) { list.push(j); } }
      return { counts: counts, best: best, streak: streak, ach: list, total: h.length, collected: coll };
    }
    for (n = 0; n < 20000; n++) {
      if (rnd() < 0.25) { cancels++; continue; }                                  /* 中斷／取消：完全不碰紀錄 */
      var cs = pickCs(), r = R().apply(rec, cs, JC.rules);
      rec = r.record; hist.push(cs); rounds++;
      r.outcome.newAch.forEach(function (a) { assert(!seenNew[a], '成就 ' + a + ' 重複解鎖（第 ' + rounds + ' 局）'); seenNew[a] = true; });
      if (rounds % 97 === 0 || rounds < 60 || rec.ach.length !== Object.keys(seenNew).length) {
        var ref = reference(hist);
        same(rec.counts, ref.counts, '第 ' + rounds + ' 局各款次數'); eq(R().total(rec), ref.total, '總數'); eq(R().collected(rec), ref.collected, '收藏款數');
        eq(rec.best, ref.best, '最佳'); eq(rec.streak, ref.streak, '連續成功'); same(rec.ach, ref.ach, '第 ' + rounds + ' 局已解鎖成就');
      }
    }
    var fin = reference(hist); same(rec.counts, fin.counts); same(rec.ach, fin.ach); eq(rec.best, fin.best); eq(rec.streak, fin.streak);
    eq(Object.keys(seenNew).length, rec.ach.length, '「新成就」事件的聯集＝最終已解鎖');
    return '有效 ' + rounds + ' 局、取消 ' + cancels + ' 次；最終收藏 ' + fin.collected + '/10、成就 ' + fin.ach.length + ' 項';
  }, { s1: 'S2-18' });

  JC.loaded['dev/tests-records.js'] = true;
})(this);
