/* ============================================================
   dev/tests-storage.js —— 本機儲存、單次結算閘門、多分頁與重設的測試（僅開發版）
   用「假的本機儲存」（可讓寫入失敗、讀取被封鎖、在讀與寫之間插入另一個分頁的動作）測試正式的 scripts/storage.js 與 session.js。
   S2-xx 是製作人 Stage 2 指令第八節的 18 項驗證編號。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};
  var K = JC.tests, add = K.add, assert = K.assert, eq = K.eq;

  var KEY = 'sunnyegg-jianchi10:record', BAK = 'sunnyegg-jianchi10:record.bak', PREF = 'sunnyegg-jianchi10:prefs';
  var DEVKEY = 'sunnyegg-jianchi10:dev:record', ERA = 'sunnyegg-jianchi10:era', DEVERA = 'sunnyegg-jianchi10:dev:era';
  function same(a, b, msg) { eq(JSON.stringify(a), JSON.stringify(b), msg); }
  function mk(fs, id, win) { return JC.createStore({ backend: fs, writerId: id || 'A', win: win || null }); }
  function recOf(fs) { return JSON.parse(fs.data[KEY]); }

  /* ---------------- S 組：儲存基本行為 ---------------- */
  add('S-01', 'S 本機儲存', '第一次使用：儲存是空的 → 空白紀錄、一般（持久）模式；結算後寫入專屬名稱，資料帶資料版本與寫入序號；偏好另存', function () {
    var fs = JC.createFakeStorage(), st = mk(fs);
    eq(st.getStatus().mode, 'persistent'); eq(st.getStatus().reason, ''); same(st.getRecord(), JC.records.blank());
    eq(fs.keys().length, 0, '探測用的暫時名稱用完就刪，儲存仍是空的');
    var c = st.commitSettlement(1000); eq(c.saved, true);
    var raw = recOf(fs); eq(raw.v, 1); eq(raw.rev, 1); eq(raw.w, 'A'); eq(raw.era, 0); eq(raw.counts[5], 1); same(raw.ach, [1, 2]);
    st.setPrefs({ sound: false });
    var pr = JSON.parse(fs.data[PREF]); eq(pr.v, 1); eq(pr.sound, false); eq(pr.motion, 'system');
    eq(fs.keys().filter(function (k) { return k.indexOf('sunnyegg-jianchi10:') !== 0; }).length, 0, '所有名稱都有專屬前綴');
    assert(!(PREF in recOf(fs)), '偏好不在紀錄裡');
  }, { s1: 'S2-11' });

  add('S-02', 'S 本機儲存', '重新整理或重開：另一個全新的儲存物件讀到同樣的紀錄（最佳、各款次數、成就、連續成功都保留）', function () {
    var fs = JC.createFakeStorage(), a = mk(fs, 'A');
    [995, 1003, 150, 2500, 1000].forEach(function (cs) { a.commitSettlement(cs); });
    var b = mk(fs, 'B');
    same(b.getRecord(), a.getRecord(), '重新載入的紀錄與關閉前相同');
    eq(JC.records.total(b.getRecord()), 5); eq(b.getRecord().best, 1000); eq(b.getRecord().streak, 1);
    var c = b.commitSettlement(995); eq(c.outcome.total, 6, '在重新載入的紀錄上繼續累加');
  }, { s1: 'S2-11' });

  add('S-03', 'S 本機儲存', '儲存完全不可用（讀寫都被封鎖）：暫存模式，遊戲與結算照常進行，紀錄只在這次網頁有效；有「無法保存」的狀態可供提示；重新載入後就沒有了', function () {
    var fs = JC.createFakeStorage(); fs.failReads = true; fs.failWrites = true;
    var st = mk(fs); var s = st.getStatus(); eq(s.mode, 'memory'); eq(s.reason, 'unavailable'); eq(s.persistent, false);
    var c = st.commitSettlement(995); eq(c.ok, true); eq(c.saved, false); eq(c.outcome.eggNo, 6);
    var d = st.commitSettlement(150); eq(d.outcome.total, 2, '暫存模式下仍可累加'); eq(st.getRecord().counts[5], 1);
    var noBackend = JC.createStore({ backend: null, writerId: 'N' }); eq(noBackend.getStatus().mode, 'memory'); eq(noBackend.commitSettlement(1000).outcome.eggNo, 6);
    var again = mk(fs); eq(JC.records.total(again.getRecord()), 0, '暫存模式的紀錄沒有被寫進儲存');
  }, { s1: 'S2-14' });

  add('S-04', 'S 本機儲存', '只能讀、不能寫（空間已滿等）：寫入重試一次仍失敗 → 以記憶體資料為準、不阻擋結果、標記「尚未保存」；儲存恢復後下一局把完整紀錄一起寫入', function () {
    var fs = JC.createFakeStorage(), st = mk(fs); st.commitSettlement(995);
    fs.failWrites = true; fs.clearLog();
    var c = st.commitSettlement(150); eq(c.ok, true); eq(c.saved, false, '沒存成'); eq(c.outcome.total, 2, '結果頁仍有正確的紀錄');
    eq(fs.log.filter(function (e) { return e[0] === 'set' && e[1] === KEY; }).length, 2, '寫入失敗會重試一次，共兩次嘗試');
    var s = st.getStatus(); eq(s.dirty, true); eq(s.reason, 'write-failed'); eq(s.persistent, false);
    eq(recOf(fs).counts[5], 1, '儲存裡仍是舊的（只有第一局）');
    var d = st.commitSettlement(350); eq(d.saved, false); eq(d.outcome.total, 3, '連續失敗也持續累加在記憶體');
    fs.failWrites = false;
    var e = st.commitSettlement(600); eq(e.saved, true); eq(e.outcome.total, 4, '恢復後一次寫入完整紀錄');
    var raw = recOf(fs); eq(JC.records.total(raw), 4); eq(raw.counts[0], 1); eq(raw.counts[5], 1); eq(raw.counts[1], 1); eq(raw.counts[2], 1);
    eq(st.getStatus().dirty, false); eq(st.getStatus().reason, ''); eq(st.getStatus().persistent, true);
  }, { s1: 'S2-14' });

  add('S-05', 'S 本機儲存', '資料損毀：不是 JSON → 以空白紀錄繼續、原始內容備份一次、只提示一次、可正常結算並覆蓋成好的資料；備份不會被第二次損毀覆蓋', function () {
    var fs = JC.createFakeStorage(); fs.data[KEY] = '{這不是 JSON';
    var st = mk(fs); var r0 = st.getRecord(); same(r0.counts, JC.records.blank().counts, '次數全空'); same(r0.ach, []); eq(r0.best, null); eq(st.getStatus().mode, 'persistent');
    eq(fs.data[BAK], '{這不是 JSON', '原始內容備份');
    eq(st.hasCorruptNotice(), true); eq(st.consumeCorruptNotice(), true); eq(st.consumeCorruptNotice(), false, '只提示一次');
    var c = st.commitSettlement(995); eq(c.saved, true); eq(recOf(fs).counts[5], 1, '覆蓋成正常資料');
    fs.data[KEY] = '又壞了'; var st2 = mk(fs, 'B'); eq(fs.data[BAK], '{這不是 JSON', '既有備份不被覆蓋'); eq(st2.getStatus().mode, 'persistent');
    /* 欄位損毀：能救的保留 */
    var fs3 = JC.createFakeStorage(); fs3.data[KEY] = JSON.stringify({ v: 1, best: 'x', counts: [3, 0, 0, 0, 0, 2, 0, 0, 0, 0], streak: 1, ach: [1], rev: 4, w: 'Z', era: 1 });
    var st3 = mk(fs3, 'C'); eq(st3.getRecord().counts[0], 3); eq(st3.getRecord().counts[5], 2); eq(st3.getRecord().best, null); eq(st3.hasCorruptNotice(), true);
    eq(st3.getRecord().era, 1, '世代保留');
    /* 讀取後修好的版本已寫回：重新載入不再當成損毀 */
    var st4 = mk(fs3, 'D'); eq(st4.hasCorruptNotice(), false, '修好之後不重複提示');
  }, { s1: 'S2-14' });

  add('S-06', 'S 本機儲存', '資料版本比程式新：不覆寫、改用暫存模式；結算只在記憶體；儲存裡的資料保持原狀', function () {
    var fs = JC.createFakeStorage(), future = JSON.stringify({ v: 99, 秘密欄位: '未來版本才看得懂', counts: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1] });
    fs.data[KEY] = future;
    var st = mk(fs); eq(st.getStatus().mode, 'memory'); eq(st.getStatus().reason, 'newer');
    st.commitSettlement(995); st.commitSettlement(150);
    eq(fs.data[KEY], future, '更新版本的資料一個字都沒被改');
    eq(fs.log.filter(function (e) { return e[0] === 'set' && e[1] === KEY; }).length, 0, '沒有任何寫入嘗試');
    eq(st.reset().saved, false, '重設在這種情況下也不覆寫新版資料');
    eq(fs.data[KEY], future);
  }, { s1: 'S2-14' });

  add('S-07', 'S 本機儲存', '偏好與紀錄分開：重設只清紀錄，聲音與動態偏好保留；沒有任何「全部清除」；其他網站或其他名稱的資料完全不動', function () {
    var fs = JC.createFakeStorage({ 'other-site:data': 'keep', 'sunnyegg-other-game:record': 'keep' }), st = mk(fs);
    st.commitSettlement(995); st.commitSettlement(1000); st.setPrefs({ sound: false, motion: 'reduced' });
    fs.clearLog(); var r = st.reset();
    eq(r.ok, true); eq(r.saved, true); same(JC.records.total(st.getRecord()), 0); same(st.getPrefs(), { v: 1, sound: false, motion: 'reduced' }, '偏好保留');
    eq(fs.data['other-site:data'], 'keep'); eq(fs.data['sunnyegg-other-game:record'], 'keep'); assert(PREF in fs.data, '偏好名稱仍在');
    var touched = fs.writtenKeys().filter(function (k) { return k !== KEY && k !== BAK && k !== ERA; }); same(touched, [], '重設只碰紀錄、備份與世代柵欄三個名稱（v0.2.1 新增世代柵欄；偏好與其他名稱完全不動）');
    assert(!fs.log.some(function (e) { return e[0] === 'clear'; }), '沒有使用全部清除');
    var after = mk(fs, 'B'); same(after.getPrefs(), { v: 1, sound: false, motion: 'reduced' }); eq(JC.records.total(after.getRecord()), 0);
  }, { s1: 'S2-13' });

  add('S-08', 'S 本機儲存', '重設會清除：最佳、總次數、十款蛋與次數、全部成就、連續成功、集滿狀態、損毀備份；重設後重新累積從零開始，成就可再次解鎖', function () {
    var fs = JC.createFakeStorage(), st = mk(fs);
    [150, 350, 600, 800, 950, 995, 1050, 1200, 1500, 2500].forEach(function (cs) { st.commitSettlement(cs); });
    eq(JC.records.collected(st.getRecord()), 10); assert(JC.records.hasAch(st.getRecord(), 10));
    fs.data[BAK] = '舊的損毀備份';
    st.reset();
    var rec = st.getRecord(); eq(rec.best, null); same(rec.counts, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); eq(rec.streak, 0); same(rec.ach, []);
    assert(!(BAK in fs.data), '備份一併清除'); eq(recOf(fs).era, 1, '重設世代加一'); eq(recOf(fs).rev > 10, true);
    var c = st.commitSettlement(995); same(c.outcome.newAch, [1], '重設後再次獲得「初試蛋啼」'); eq(c.outcome.justCompleted, false); eq(c.outcome.total, 1);
    eq(c.outcome.era, 1);
  }, { s1: 'S2-13' });

  add('S-09', 'S 本機儲存', '重設失敗的後備：寫入被拒（空間已滿）時改用刪除＋世代柵欄，使空白紀錄生效；寫入與刪除都不行就回報 failed、本頁紀錄原樣保留', function () {
    var fs = JC.createFakeStorage(), st = mk(fs); st.commitSettlement(995); st.commitSettlement(150);
    fs.failWritesFor = /record$/;                                                    /* 只有寫紀錄會失敗 */
    var r = st.reset(); eq(r.saved, true, '改用刪除成功'); assert(!(KEY in fs.data), '紀錄已被刪除'); eq(JC.records.total(st.getRecord()), 0);
    var other = mk(fs, 'B'); eq(JC.records.total(other.getRecord()), 0, '從儲存重新載入仍是空白，舊紀錄沒有復原');
    /* v0.2.1 修改預期（原本：兩者都失敗時畫面照樣清空並標記未保存）。理由：製作人指出，永久清除失敗時不得假裝成功；
       本頁紀錄若清空、儲存裡卻還在，重新開啟網頁舊紀錄會冒出來。現在：什麼都沒變、回報 failed、本頁保持原樣。 */
    var fs2 = JC.createFakeStorage(), s2 = mk(fs2); s2.commitSettlement(995); fs2.failWrites = true; fs2.failRemoves = true;
    var before2 = fs2.data[KEY];
    var r2 = s2.reset(); eq(r2.saved, false); eq(r2.result, 'failed', '回報沒清掉'); eq(JC.records.total(s2.getRecord()), 1, '本頁紀錄保持原樣，不假裝已清除'); eq(fs2.data[KEY], before2, '儲存沒有被改動');
  }, { s1: 'S2-13' });

  add('S-10', 'S 本機儲存', '偏好資料損毀或不合規：用預設值；不合規的欄位值被忽略；setPrefs 只改指定欄位；比程式新的偏好版本不覆寫', function () {
    var fs = JC.createFakeStorage(); fs.data[PREF] = '壞掉';
    var st = mk(fs); same(st.getPrefs(), { v: 1, sound: true, motion: 'system' });
    fs.data[PREF] = JSON.stringify({ v: 1, sound: 'yes', motion: 'turbo' }); same(mk(fs, 'B').getPrefs(), { v: 1, sound: true, motion: 'system' });
    fs.data[PREF] = JSON.stringify({ v: 1, sound: false, motion: 'reduced' }); var s3 = mk(fs, 'C');
    s3.setPrefs({ motion: 'normal' }); same(s3.getPrefs(), { v: 1, sound: false, motion: 'normal' }, '只改一個欄位');
    s3.setPrefs({ motion: 'bogus', sound: 5 }); same(s3.getPrefs(), { v: 1, sound: false, motion: 'normal' }, '不合規的值被忽略');
    var future = JSON.stringify({ v: 9, sound: false }); fs.data[PREF] = future; var s4 = mk(fs, 'D'); same(s4.getPrefs(), { v: 1, sound: true, motion: 'system' });
    s4.setPrefs({ sound: false }); eq(fs.data[PREF], future, '新版偏好不被覆寫');
  }, { s1: 'S2-13' });

  add('S-11', 'S 本機儲存', '測試紀錄隔離：切換到開發版命名空間後，結算只寫 sunnyegg-jianchi10:dev:record；正式紀錄一個字都不動；切回後正式紀錄完整', function () {
    var fs = JC.createFakeStorage(), st = mk(fs); st.commitSettlement(995); var realBefore = fs.data[KEY]; fs.clearLog();
    st.useNamespace('dev:'); eq(st.isTestMode(), true); eq(JC.records.total(st.getRecord()), 0, '測試紀錄從空白開始');
    st.commitSettlement(150); st.commitSettlement(150); st.reset(); st.commitSettlement(2500);
    eq(fs.data[KEY], realBefore, '正式紀錄完全沒被動到'); assert(DEVKEY in fs.data, '測試紀錄在另一個名稱');
    eq(fs.writtenKeys().filter(function (k) { return k === KEY; }).length, 0, '整個過程沒有寫過正式紀錄的名稱');
    st.useNamespace(''); eq(st.isTestMode(), false); eq(JC.records.total(st.getRecord()), 1); eq(st.getRecord().counts[5], 1, '切回後是原本的正式紀錄');
    var devOnly = mk(fs, 'B'); eq(JC.records.total(devOnly.getRecord()), 1, '重新載入預設就是正式紀錄，不會自動進入測試模式');
  }, { s1: 'S2-16' });

  /* ---------------- G 組：單次結算閘門（session） ---------------- */
  function sessionHarness() {
    var h = { fs: JC.createFakeStorage(), clock: JC.createFakeClock() };
    h.store = mk(h.fs, 'A'); var site = JC.config.site;
    h.game = JC.createGame({ clock: h.clock, rules: JC.rules,
      getTiming: function () { return { servingMs: site.timing.servingMs }; },
      getGuard: function () { return { enabled: false, clockDriftMs: site.guard.clockDriftMs, lateMs: site.guard.lateMs, lateOnlyAction: site.guard.lateOnlyAction }; } });
    h.session = JC.createSession({ game: h.game, store: h.store }); h.sheets = []; h.session.on(function (s) { h.sheets.push(s); });
    h.round = function (ms) { h.game.enterPan(); h.game.start('t'); h.clock.advance(ms); h.game.serve('t'); h.clock.advance(site.timing.servingMs); };
    return h;
  }
  add('G-01', 'G 結算閘門', '一局正常結束：紀錄只更新一次；結果單含成績與紀錄；動畫結束、等待多久、重新讀取都不會再寫入', function () {
    var h = sessionHarness(); h.round(10000);
    eq(h.sheets.length, 1); eq(h.sheets[0].record.eggNo, 6); eq(h.sheets[0].saved, true); eq(JC.records.total(h.store.getRecord()), 1);
    var writes = h.fs.log.filter(function (e) { return e[0] === 'set' && e[1] === KEY; }).length; eq(writes, 1, '只寫一次');
    h.clock.advance(60000); h.session.getLast(); h.store.getRecord(); h.store.getStatus();
    eq(h.fs.log.filter(function (e) { return e[0] === 'set' && e[1] === KEY; }).length, 1, '之後沒有任何寫入');
    eq(h.game.getState(), 'RESULT'); eq(h.session.committedCount(), 1);
  }, { s1: 'S2-12' });

  add('G-02', 'G 結算閘門', '中斷與取消不影響紀錄與連續成功：下鍋後離開／頁面隱藏／回首頁 → 沒有結算事件、沒有寫入、連續成功不變', function () {
    var h = sessionHarness(); h.round(9990); h.round(10010); eq(h.store.getRecord().streak, 2);
    var w0 = h.fs.log.filter(function (e) { return e[0] === 'set' && e[1] === KEY; }).length;
    h.game.enterPan(); h.game.start('t'); h.clock.advance(3000); h.game.leaveToHome(); h.clock.advance(1000);
    h.game.enterPan(); h.game.start('t'); h.clock.advance(5000); h.game.onHidden && h.game.onHidden(); h.clock.advance(1000);
    eq(h.sheets.length, 2, '取消的局沒有結果單'); eq(h.fs.log.filter(function (e) { return e[0] === 'set' && e[1] === KEY; }).length, w0, '沒有寫入');
    eq(h.store.getRecord().streak, 2, '連續成功不變'); eq(JC.records.total(h.store.getRecord()), 2);
    h.round(9990); eq(h.store.getRecord().streak, 3); assert(JC.records.hasAch(h.store.getRecord(), 4), '取消後再一次完美仍接得上連續');
  }, { s1: 'S2-08' });

  add('G-03', 'G 結算閘門', '30 秒自動起鍋也是有效挑戰、算一次；之後玩家再按任何東西都不會多算', function () {
    var h = sessionHarness(); h.game.enterPan(); h.game.start('t'); h.clock.advance(30000);
    eq(h.sheets.length, 1); eq(h.sheets[0].result.kind, 'auto'); eq(h.sheets[0].record.eggNo, 10); eq(h.sheets[0].record.total, 1);
    h.game.serve('t'); h.game.serve('t'); h.clock.advance(5000); eq(h.sheets.length, 1, '之後的起鍋嘗試被擋'); eq(JC.records.total(h.store.getRecord()), 1);
  }, { s1: 'S2-18' });

  add('G-04', 'G 結算閘門', '同一局的結算事件重複到達（假設某處重送）也只提交一次：局編號相同 → 不產生第二張結果單、不再寫入；不同局編號才是新的一局', function () {
    var handlers = [], fakeGame = { on: function (n, fn) { if (n === 'settled') { handlers.push(fn); } } };
    var fs = JC.createFakeStorage(), store = mk(fs, 'A'), session = JC.createSession({ game: fakeGame, store: store }), sheets = [];
    session.on(function (s) { sheets.push(s); });
    var info = function (attempt) { return { result: JC.rules.resultFromElapsedMs(10000, 'manual'), diag: { attempt: attempt, kind: 'manual' } }; };
    handlers[0](info(7)); handlers[0](info(7)); handlers[0](info(7));
    eq(sheets.length, 1, '同局編號只產生一張結果單'); eq(JC.records.total(store.getRecord()), 1); eq(fs.log.filter(function (e) { return e[0] === 'set' && e[1] === KEY; }).length, 1, '只寫一次');
    assert(session.getSheet(7) === sheets[0], '可用局編號取回同一張結果單');
    handlers[0](info(8)); eq(sheets.length, 2); eq(JC.records.total(store.getRecord()), 2, '不同局編號才算新的一局');
  }, { s1: 'S2-12' });

  add('G-05', 'G 結算閘門', '開發版指定秒數結果：測試紀錄模式關閉時，完全不提交、不碰正式紀錄；打開後只寫測試紀錄', function () {
    var h = sessionHarness();
    h.round(10000); var realAfterOne = h.fs.data[KEY];
    h.game.devSettle(9950);
    eq(h.sheets.length, 2); eq(h.sheets[1].blocked, 'dev-not-test-mode', '被擋下'); eq(h.sheets[1].record, null);
    eq(h.fs.data[KEY], realAfterOne, '正式紀錄沒被動'); eq(JC.records.total(h.store.getRecord()), 1);
    h.clock.advance(JC.config.site.timing.servingMs);
    h.store.useNamespace('dev:'); h.game.devSettle(9950);
    eq(h.sheets[2].blocked, ''); eq(h.sheets[2].test, true); eq(h.sheets[2].record.eggNo, 6);
    assert(DEVKEY in h.fs.data); h.store.useNamespace(''); eq(h.fs.data[KEY], realAfterOne, '正式紀錄仍然沒被動'); eq(JC.records.total(h.store.getRecord()), 1);
  }, { s1: 'S2-16' });

  add('G-06', 'G 結算閘門', '結算計算意外失敗（模擬儲存層丟出錯誤）：結果頁仍能顯示成績，只是這一局沒有紀錄，error 有說明，遊戲不當機', function () {
    var h = sessionHarness(); h.store.commitSettlement = function () { throw new Error('模擬內部錯誤'); };
    h.round(10000); eq(h.sheets.length, 1); eq(h.sheets[0].record, null); assert(h.sheets[0].error.indexOf('模擬內部錯誤') !== -1); eq(h.sheets[0].result.display, '10.00'); eq(h.game.getState(), 'RESULT');
  }, { s1: 'S2-14' });

  /* ---------------- M 組：多分頁與重設 ---------------- */
  add('M-01', 'M 多分頁', '兩個分頁依序結算（沒有重疊）：後一個先讀到前一個的最新紀錄再累加，兩局都算、不互相覆蓋', function () {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'), B = mk(fs, 'B');
    A.commitSettlement(995);                                    /* A 的記憶體：1 局；B 還是舊的空白畫面 */
    var c = B.commitSettlement(150); eq(c.outcome.total, 2, 'B 以儲存中最新的紀錄為基礎'); eq(c.outcome.collected, 2);
    var d = A.commitSettlement(350); eq(d.outcome.total, 3, 'A 再結算也讀到 B 的那局'); eq(JC.records.total(recOf(fs)), 3);
    eq(recOf(fs).counts[0], 1); eq(recOf(fs).counts[1], 1); eq(recOf(fs).counts[5], 1);
  }, { s1: 'S2-15' });

  add('M-02', 'M 多分頁', '「讀最新」與「寫入」之間另一個分頁插隊：偵測到後重算，兩局都保留（簡單防護的核心情境）', function () {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'), B = mk(fs, 'B'), injected = false;
    fs.hooks.afterGet = function (key) {
      if (!injected && key === KEY) { injected = true; B.commitSettlement(150); }       /* A 剛讀完最新紀錄，B 就寫入了一局 */
    };
    var c = A.commitSettlement(995); fs.hooks.afterGet = null;
    eq(injected, true); eq(c.saved, true); eq(c.retries >= 1, true, '偵測到插隊並重算');
    eq(JC.records.total(recOf(fs)), 2, 'B 的那局沒有被蓋掉'); eq(recOf(fs).counts[0], 1); eq(recOf(fs).counts[5], 1);
    assert(recOf(fs).rev >= 2, '寫入序號單調增加');
  }, { s1: 'S2-15' });

  add('M-03', 'M 多分頁', '寫入當下的同時競爭：兩邊都以為序號是 n+1 → 後寫的蓋掉先寫的；寫完讀回發現被蓋掉就重算並補回（單執行緒瀏覽器下以「寫入之後馬上被另一方覆寫」模擬）', function () {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'), B = mk(fs, 'B'), done = false;
    A.commitSettlement(995);                                    /* 先讓兩邊都有 rev 1 的共同起點 */
    B = mk(fs, 'B');
    fs.hooks.afterSet = function (key, val) {
      if (!done && key === KEY) {
        done = true; var mine = JSON.parse(val);
        /* B 在 A 寫入「之後、讀回之前」的瞬間，以同一個序號寫入了自己那局（A 的寫入被覆蓋）；B 的基底是 A 寫入之前的紀錄 */
        var baseRaw = { v: 1, best: 1000 - 5, counts: [0, 0, 0, 0, 0, 1, 0, 0, 0, 0], streak: 1, ach: [1], rev: 1, w: 'A', era: 0 };
        var b2 = JC.records.apply(JC.records.validate(baseRaw).record, 150, JC.rules).record; b2.rev = mine.rev; b2.w = 'B';
        fs.data[KEY] = JSON.stringify(b2);
      }
    };
    var c = A.commitSettlement(350); fs.hooks.afterSet = null;
    eq(done, true); eq(c.retries >= 1, true, '讀回發現被覆蓋 → 重算'); eq(c.saved, true);
    var raw = recOf(fs); eq(raw.counts[0], 1, 'B 的那局保留'); eq(raw.counts[1], 1, 'A 的那局也補回'); eq(raw.counts[5], 1); eq(JC.records.total(raw), 3);
  }, { s1: 'S2-15' });

  add('M-04', 'M 多分頁', '重設後，舊分頁的結算：舊分頁手上的舊紀錄不會把清除的資料復原；它會讀到重設後的空白紀錄再累加，世代（era）是新的', function () {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'), B = mk(fs, 'B');
    [150, 350, 600].forEach(function (cs) { A.commitSettlement(cs); }); B = mk(fs, 'B'); eq(JC.records.total(B.getRecord()), 3);
    A.reset(); eq(recOf(fs).era, 1); eq(JC.records.total(recOf(fs)), 0);
    var c = B.commitSettlement(995);                            /* B 還停在重設前的畫面 */
    eq(c.outcome.total, 1, '只有重設後的這一局，沒有復原舊的三局'); eq(c.outcome.era, 1); same(JC.records.validate(recOf(fs)).record.counts, [0, 0, 0, 0, 0, 1, 0, 0, 0, 0]);
    eq(c.outcome.newAch.indexOf(1) !== -1, true, '重設後第一局重新解鎖「初試蛋啼」');
  }, { s1: 'S2-15' });

  add('M-05', 'M 多分頁', '一個分頁重設的同時，另一個分頁正在「讀最新→寫入」：重設後的空白紀錄不會被舊資料蓋回來（寫入前再確認會發現序號變了）', function () {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'), B = mk(fs, 'B'), injected = false;
    [150, 350, 600].forEach(function (cs) { A.commitSettlement(cs); }); B = mk(fs, 'B');
    fs.hooks.afterGet = function (key) { if (!injected && key === KEY) { injected = true; A.reset(); } };   /* B 讀完最新（3 局），A 立刻重設 */
    var c = B.commitSettlement(995); fs.hooks.afterGet = null;
    eq(injected, true); eq(c.retries >= 1, true); eq(c.outcome.total, 1, '重設生效、沒有被復原'); eq(JC.records.total(recOf(fs)), 1); eq(recOf(fs).era, 1);
  }, { s1: 'S2-15' });

  add('M-06', 'M 多分頁', '「storage 事件」：另一個分頁改了紀錄（含重設）→ 本分頁重新讀取並通知畫面；通知會標示世代是否改變；偏好變更也會通知', function () {
    var fs = JC.createFakeStorage(), win = JC.createFakeWin(), A = mk(fs, 'A', win), B = mk(fs, 'B'), notes = [];
    A.subscribe(function (n) { notes.push(n); });
    B.commitSettlement(995); win.dispatchStorage(fs, KEY);
    eq(JC.records.total(A.getRecord()), 1, 'A 收到 B 的更新'); eq(notes[notes.length - 1].external, true); eq(notes[notes.length - 1].eraChanged, false);
    B.reset(); win.dispatchStorage(fs, KEY);
    eq(JC.records.total(A.getRecord()), 0, 'A 收到 B 的重設'); eq(notes[notes.length - 1].eraChanged, true); eq(A.getEra(), 1);
    B.setPrefs({ sound: false }); win.dispatchStorage(fs, PREF); eq(A.getPrefs().sound, false); eq(notes[notes.length - 1].kind, 'prefs');
    var n0 = notes.length; win.dispatchStorage({}, KEY); eq(notes.length, n0, '別的儲存區（例如 sessionStorage）的事件被忽略');
    win.dispatchStorage(fs, 'other-site:key'); eq(notes.length, n0, '別的名稱的事件被忽略');
  }, { s1: 'S2-15' });

  add('M-07', 'M 多分頁', '兩個分頁隨機交錯各結算 200 局（含重設）：最終紀錄＝重設之後所有局的完整累積（沒有漏算、沒有重複），寫入序號單調', function () {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'), B = mk(fs, 'B'), seed = 12345, expectAfterReset = [], total = 0;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var lastRev = 0, i;
    for (i = 0; i < 400; i++) {
      var who = rnd() < 0.5 ? A : B, u = rnd();
      if (u < 0.02) { who.reset(); expectAfterReset = []; }
      else { var cs = Math.floor(rnd() * 3001); who.commitSettlement(cs); expectAfterReset.push(cs); }
      var rv = recOf(fs).rev; assert(rv >= lastRev, '序號沒有倒退（第 ' + i + ' 步）'); lastRev = rv;
    }
    var fin = JC.records.validate(recOf(fs)).record, ref = JC.records.blank();
    expectAfterReset.forEach(function (cs) { ref = JC.records.apply(ref, cs, JC.rules).record; });
    same(fin.counts, ref.counts, '各款次數'); same(fin.ach, ref.ach, '成就'); eq(fin.best, ref.best, '最佳'); eq(fin.streak, ref.streak, '連續成功');
    return '重設後累積 ' + expectAfterReset.length + ' 局，最終序號 ' + lastRev;
  }, { s1: 'S2-15' });

  add('M-08', 'M 多分頁', '已知剩餘限制（不宣稱解決）：兩個分頁在極短瞬間「完全同時」寫入、且寫入後讀回前被覆蓋兩次以上超過重試上限時，可能漏算一局；測試確認最壞情況是「漏算一局」而不是「紀錄損毀或復原舊資料」', function () {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'), n = 0;
    A.commitSettlement(995);
    /* 惡意情境：每一次 A 寫入後都立刻被另一個「分頁」以相同序號蓋掉（連續超過重試上限） */
    fs.hooks.afterSet = function (key, val) {
      if (key === KEY) { n++; var m = JSON.parse(val); m.w = 'EVIL' + n; fs.data[KEY] = JSON.stringify(m); }
    };
    var c = A.commitSettlement(150); fs.hooks.afterSet = null;
    assert(c.ok === true, '呼叫端仍得到結果'); assert(c.retries <= 3, '重試有上限（不會無限迴圈）');
    var v = JC.records.validate(recOf(fs)); eq(v.corrupt, false, '儲存的資料仍是合法的紀錄'); assert(JC.records.total(v.record) >= 1, '沒有復原成更舊的空白紀錄');
    return '重試 ' + c.retries + ' 次後結束；儲存內容合法';
  }, { s1: 'S2-15' });


  /* ============================================================
     v0.2.1 新增：重設與結算不會互相覆蓋（世代柵欄）、重設結果的三種回報、偏好儲存失敗不互蓋
     ============================================================ */
  function logicalTotal(fs) {                    /* 用全新的儲存物件讀（會套用世代柵欄規則）：目前「實際生效」的紀錄 */
    return mk(fs, 'Z').getRecord();
  }
  function loadedWithThree() {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'), B;
    [150, 350, 600].forEach(function (cs) { A.commitSettlement(cs); }); B = mk(fs, 'B');
    return { fs: fs, A: A, B: B };
  }

  add('M-09', 'M 多分頁', '重設發生在另一分頁「寫入前確認」之後、「實際寫入」之前（製作人指出的情境）：最終是空白、世代是新的，這一局不入帳，舊的三局沒有復原', function () {
    var x = loadedWithThree(), injected = false, resetResult = null;
    x.fs.hooks.beforeSet = function (key) { if (!injected && key === KEY) { injected = true; resetResult = x.A.reset(); } };    /* B 準備寫入 record 的那一刻，A 重設 */
    var c = x.B.commitSettlement(995, { era: 0 }); x.fs.hooks.beforeSet = null;
    eq(injected, true, '情境真的發生了'); eq(resetResult.result, 'cleared');
    eq(c.dropped, 'reset', '這一局被標示為不入帳'); eq(c.outcome, null);
    var fin = logicalTotal(x.fs); eq(JC.records.total(fin), 0, '最終紀錄是空白，沒有變成四次'); eq(fin.era, 1, '世代沒有退回重設前的值');
    eq(JC.records.total(x.B.getRecord()), 0, 'B 自己的畫面資料也是空白'); eq(x.B.getEra(), 1);
    eq(x.fs.data[ERA], '1', '世代柵欄是 1');
  }, { s1: 'S2-15', v21: 'R1' });

  add('M-10', 'M 多分頁', '把重設插進「一次結算的每一個儲存動作前後」逐一測試（讀、寫、讀回、讀柵欄……每個位置各一次）：不論插在哪裡，最終都是空白、世代不退回、沒有舊紀錄復原', function () {
    var n, fired, positions = 0, bad = [];
    for (n = 1; n <= 40; n++) {
      var x = loadedWithThree(), count = 0, inside = false; fired = false;
      var tick = function () { if (inside || fired) { return; } count++; if (count === n) { fired = true; inside = true; try { x.A.reset(); } finally { inside = false; } } };
      x.fs.hooks.beforeGet = tick; x.fs.hooks.afterGet = tick; x.fs.hooks.beforeSet = tick; x.fs.hooks.afterSet = tick;
      var c = x.B.commitSettlement(995, { era: 0 });
      x.fs.hooks.beforeGet = x.fs.hooks.afterGet = x.fs.hooks.beforeSet = x.fs.hooks.afterSet = null;
      if (!fired) { break; }
      positions++;
      var fin = logicalTotal(x.fs);
      x.B.sync();                                   /* 重設若發生在 B 全部做完之後，B 要靠通知／同步才知道；同步後 B 的畫面資料必須也是空白 */
      if (JC.records.total(fin) !== 0 || fin.era < 1 || JC.records.total(x.B.getRecord()) !== 0 || x.B.getEra() !== fin.era) {
        bad.push('第 ' + n + ' 個位置：最終 ' + JC.records.total(fin) + ' 次、era ' + fin.era + '；B 同步後 ' + JC.records.total(x.B.getRecord()) + ' 次、era ' + x.B.getEra());
      }
      void c;
    }
    assert(positions >= 10, '至少插過 10 個不同位置（實際 ' + positions + '）');
    eq(bad.length, 0, '所有位置都沒有復原舊紀錄：' + bad.join('；'));
    return '重設分別插在 ' + positions + ' 個儲存動作位置，全部收斂為空白';
  }, { s1: 'S2-15', v21: 'R1' });

  add('M-11', 'M 多分頁', '沒有「這一局開始時的世代」的結算（例如 DEV 指定秒數）遇到寫入當下重設：不會出現「四次且世代 0」，最終要嘛是空白、要嘛只有重設之後的新局', function () {
    var n, fired, positions = 0;
    for (n = 1; n <= 40; n++) {
      var x = loadedWithThree(), count = 0, inside = false; fired = false;
      var tick = function () { if (inside || fired) { return; } count++; if (count === n) { fired = true; inside = true; try { x.A.reset(); } finally { inside = false; } } };
      x.fs.hooks.beforeGet = tick; x.fs.hooks.afterGet = tick; x.fs.hooks.beforeSet = tick; x.fs.hooks.afterSet = tick;
      x.B.commitSettlement(995);
      x.fs.hooks.beforeGet = x.fs.hooks.afterGet = x.fs.hooks.beforeSet = x.fs.hooks.afterSet = null;
      if (!fired) { break; }
      positions++;
      var fin = logicalTotal(x.fs);
      assert(JC.records.total(fin) <= 1, '第 ' + n + ' 個位置：總次數 ' + JC.records.total(fin) + '（不可包含重設前的三局）');
      assert(fin.era >= 1, '第 ' + n + ' 個位置：世代 ' + fin.era);
    }
    assert(positions >= 10); return '測過 ' + positions + ' 個位置';
  }, { s1: 'S2-15', v21: 'R1' });

  add('M-12', 'M 多分頁', '這一局開始之後紀錄被重設（結算在重設「之後」才發生）：不入帳、不寫入、本頁改用空白紀錄；之後新的一局（新世代）正常入帳', function () {
    var x = loadedWithThree(); x.A.reset();
    var w0 = x.fs.log.filter(function (e) { return e[0] === 'set' && e[1] === KEY; }).length;
    var c = x.B.commitSettlement(995, { era: 0 });
    eq(c.dropped, 'reset'); eq(c.outcome, null); eq(c.saved, false);
    eq(x.fs.log.filter(function (e) { return e[0] === 'set' && e[1] === KEY; }).length, w0, '沒有任何寫入紀錄的動作');
    eq(JC.records.total(x.B.getRecord()), 0, 'B 改用重設後的空白紀錄'); eq(x.B.getEra(), 1);
    var d = x.B.commitSettlement(995, { era: x.B.getEra() }); eq(d.dropped, undefined); eq(d.outcome.total, 1, '新世代的一局正常入帳'); eq(d.outcome.era, 1);
    eq(JC.records.total(logicalTotal(x.fs)), 1);
  }, { s1: 'S2-15', v21: 'R2' });

  add('M-13', 'M 多分頁', '世代柵欄：紀錄的世代比柵欄舊 ＝ 重設前留下的舊資料，所有讀取者都當成空白，並修正回空白（舊紀錄不能靠「寫得比較晚」復原）', function () {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'); [150, 350].forEach(function (cs) { A.commitSettlement(cs); });
    var stale = fs.data[KEY];
    A.reset(); fs.data[KEY] = stale;                                                    /* 模擬：舊資料被晚到的寫入放回去 */
    var B = mk(fs, 'B'); eq(JC.records.total(B.getRecord()), 0, '重新載入讀到的是空白'); eq(B.getEra(), 1);
    eq(JC.records.total(recOf(fs)), 0, '儲存內容也已被修正成空白');
    var C = mk(fs, 'C'); var c = C.commitSettlement(995); eq(c.outcome.total, 1); eq(c.outcome.era, 1);
    /* 沒有紀錄、只有柵欄（刪除後備情境）：空白、世代 = 柵欄 */
    var fs2 = JC.createFakeStorage(); fs2.data[ERA] = '3'; var D = mk(fs2, 'D'); eq(D.getEra(), 3); eq(JC.records.total(D.getRecord()), 0);
    /* 柵欄內容不合法：當成 0，不當成損毀、不備份 */
    var fs3 = JC.createFakeStorage(); fs3.data[ERA] = 'abc'; var E = mk(fs3, 'E'); eq(E.getEra(), 0); eq(E.consumeCorruptNotice(), false); assert(!(BAK in fs3.data));
  }, { s1: 'S2-15', v21: 'R1' });

  add('M-14', 'M 多分頁', '另一個分頁重設時，本分頁正在煎蛋：storage 事件回報「世代改變」（record 與柵欄兩個名稱的事件都會觸發）；開始新一局前主動同步，不會把「通知還沒到」誤判成世代改變', function () {
    var fs = JC.createFakeStorage(), win = JC.createFakeWin(), A = mk(fs, 'A'), B = mk(fs, 'B', win), notes = [];
    A.commitSettlement(995); B.sync(); B.subscribe(function (n) { notes.push(n); });
    A.reset(); win.dispatchStorage(fs, ERA);                                              /* 只收到柵欄名稱的事件也要處理 */
    eq(notes.length, 1); eq(notes[0].eraChanged, true); eq(B.getEra(), 1);
    /* 主動同步：事件還沒到，但開局前先讀最新 */
    var fs2 = JC.createFakeStorage(), A2 = mk(fs2, 'A'), B2 = mk(fs2, 'B'), n2 = [];
    A2.commitSettlement(995); B2.sync(); B2.subscribe(function (n) { n2.push(n); }); A2.reset();
    var r = B2.sync({ silent: true }); eq(r.changed, true); eq(B2.getEra(), 1); eq(n2[n2.length - 1].eraChanged, false, '開局前的同步不會觸發「取消當局」');
    eq(B2.sync().changed, false, '沒有變化就不動');
    /* 有「寫入失敗、尚未保存」的進度時，沒人動過儲存 → 同步不會把進度丟掉 */
    var fs3 = JC.createFakeStorage(), C = mk(fs3, 'C'); C.commitSettlement(995); fs3.failWrites = true; C.commitSettlement(150); eq(C.getStatus().dirty, true);
    eq(C.sync().changed, false); eq(JC.records.total(C.getRecord()), 2, '尚未保存的進度還在');
  }, { s1: 'S2-15', v21: 'R2' });

  add('M-15', 'M 多分頁', '重設成功後，後續的同步、舊分頁結算、晚到的事件都不能讓已清除的紀錄復原（含「重設後立刻又被舊分頁寫了舊資料」）', function () {
    var x = loadedWithThree(), win = JC.createFakeWin(); x.A.reset();
    var old = mk(x.fs, 'B2'); /* 另一個停在舊世代的分頁 */
    x.fs.data[KEY] = JSON.stringify({ v: 1, best: 150, counts: [1, 1, 1, 0, 0, 0, 0, 0, 0, 0], streak: 0, ach: [1], rev: 99, w: 'OLD', era: 0 });   /* 舊分頁晚到的寫入 */
    eq(JC.records.total(mk(x.fs, 'C').getRecord()), 0, '重新載入：舊資料不會復原');
    eq(JC.records.total(x.A.getRecord()), 0); x.A.sync(); eq(JC.records.total(x.A.getRecord()), 0, 'A 同步後仍是空白');
    var c = x.A.commitSettlement(995, { era: 1 }); eq(c.outcome.total, 1, '之後的新局只算新局，不含舊的三局');
  }, { s1: 'S2-15', v21: 'R3' });

  add('M-16', 'M 多分頁', '兩個分頁先後重設（後按的那個還沒收到前一次重設的通知）：世代要變成 2，不能停在 1；否則「第一次重設之後才開始」的那一局，分不出自己其實又被第二次重設影響', function () {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'), B, r1, r2, c;
    A.commitSettlement(995); B = mk(fs, 'B');                       /* B 載入時世代是 0 */
    r1 = A.reset(); eq(r1.result, 'cleared'); eq(A.getEra(), 1);
    eq(B.getEra(), 0, 'B 還沒收到通知，畫面資料停在世代 0');
    r2 = B.reset(); eq(r2.result, 'cleared');
    eq(B.getEra(), 2, '世代必須是 2（讀到儲存裡的最新世代再加一）'); eq(fs.data[ERA], '2');
    c = A.commitSettlement(995, { era: 1 });                       /* A 在第一次重設之後開始、第二次重設之前尚未結算的一局 */
    eq(c.dropped, 'reset', '這一局要被判定為「重設過」，不入帳'); eq(JC.records.total(logicalTotal(fs)), 0);
  }, { s1: 'S2-15', v21: 'R1' });

  add('M-17', 'M 多分頁', '沒有帶「開始世代」的結算（舊式呼叫）：本頁有尚未保存的進度、而儲存裡的舊紀錄其實沒被換掉（只有世代柵欄生效）時，不能拿過期世代的進度當基底，要從重設後的空白算起', function () {
    var fs = JC.createFakeStorage(), C = mk(fs, 'C'), c, fin;
    C.commitSettlement(995); fs.failWrites = true; C.commitSettlement(150); eq(C.getStatus().dirty, true); fs.failWrites = false;
    fs.data[ERA] = '1';                                              /* 別的分頁重設了，但儲存裡的舊紀錄實際沒被換掉（寫入與刪除都失敗，只有柵欄生效） */
    c = C.commitSettlement(600);
    eq(c.dropped, undefined, '沒有帶開始世代，就當作新世代的一局正常入帳'); eq(c.outcome.total, 1, '只算這一局，不含重設前的兩局'); eq(c.outcome.era, 1);
    fin = logicalTotal(fs); eq(JC.records.total(fin), 1); eq(fin.era, 1);
  }, { s1: 'S2-15', v21: 'R3' });

  add('M-18', 'M 多分頁', '暫存模式（這個瀏覽器存不了資料）下，結算也核對「開始世代」：本頁重設之後，重設前開始的一局不入帳', function () {
    var fs = JC.createFakeStorage(), st, e0, c; fs.failReads = true; fs.failWrites = true;
    st = mk(fs, 'A'); st.commitSettlement(995); e0 = st.getEra(); st.reset(); eq(st.getEra(), e0 + 1);
    c = st.commitSettlement(995, { era: e0 }); eq(c.dropped, 'reset'); eq(JC.records.total(st.getRecord()), 0, '重設前開始的一局沒有入帳');
    c = st.commitSettlement(995, { era: e0 + 1 }); eq(JC.records.total(st.getRecord()), 1, '重設後開始的一局正常入帳');
  }, { s1: 'S2-15', v21: 'R5' });

  add('M-20', 'M 多分頁', '反方向的插入：把另一個分頁的一次結算，插進「重設」自己的每一個儲存動作前後逐一測試：不論插在哪裡，最終紀錄都是空白、世代是新的、沒有重設前的資料復原', function () {
    var n, fired, positions = 0, bad = [], x, count, inside, tick, c, fin;
    for (n = 1; n <= 40; n++) {
      x = loadedWithThree(); count = 0; inside = false; fired = false;
      tick = function () { if (inside || fired) { return; } count++; if (count === n) { fired = true; inside = true; try { c = x.B.commitSettlement(995, { era: 0 }); } finally { inside = false; } } };
      x.fs.hooks.beforeGet = tick; x.fs.hooks.afterGet = tick; x.fs.hooks.beforeSet = tick; x.fs.hooks.afterSet = tick;
      x.A.reset();
      x.fs.hooks.beforeGet = x.fs.hooks.afterGet = x.fs.hooks.beforeSet = x.fs.hooks.afterSet = null;
      if (!fired) { break; }
      positions++;
      fin = logicalTotal(x.fs);
      if (JC.records.total(fin) !== 0 || fin.era < 1) { bad.push('第 ' + n + ' 個位置：最終 ' + JC.records.total(fin) + ' 次、era ' + fin.era); }
    }
    assert(positions >= 6, '至少插過 6 個不同位置（實際 ' + positions + '）');
    eq(bad.length, 0, '所有位置最終都是空白：' + bad.join('；'));
    return '另一分頁的結算分別插在重設的 ' + positions + ' 個儲存動作位置，全部收斂為空白';
  }, { s1: 'S2-15', v21: 'R1' });

  add('M-19', 'M 多分頁', '重設只有柵欄生效（空白紀錄與刪除都寫不進去），且發生在另一分頁「寫入前再確認」之前：該分頁不會再把重設前世代的紀錄寫回儲存（寫入前就看世代柵欄），結果仍是空白、這一局不入帳', function () {
    var x = loadedWithThree(), gets = 0, injected = false, writtenEras = [], resetResult = null, c, fin;
    x.fs.hooks.afterSet = function (key, val) { if (injected && key === KEY) { try { writtenEras.push(JSON.parse(val).era); } catch (e) { /* 忽略 */ } } };
    x.fs.hooks.beforeGet = function (key) {
      if (key !== KEY || injected) { return; }
      gets++;
      if (gets === 2) {                                              /* 第 1 次是「讀最新」，第 2 次是「寫入前再確認」 */
        injected = true; x.fs.failWritesFor = /:record$/; x.fs.failRemoves = true;
        resetResult = x.A.reset();
        x.fs.failWritesFor = null; x.fs.failRemoves = false;
      }
    };
    c = x.B.commitSettlement(995, { era: 0 }); x.fs.hooks.beforeGet = null; x.fs.hooks.afterSet = null;
    eq(injected, true, '情境真的發生了'); eq(resetResult.result, 'cleared', '只靠世代柵欄也算清除（讀回確認過）');
    eq(c.dropped, 'reset'); eq(c.outcome, null);
    eq(writtenEras.filter(function (e) { return e < 1; }).length, 0, '重設之後，沒有任何一次把「世代 0」的紀錄寫回儲存：' + JSON.stringify(writtenEras));
    fin = logicalTotal(x.fs); eq(JC.records.total(fin), 0); eq(fin.era, 1);
  }, { s1: 'S2-15', v21: 'R1' });

  /* ---- 重設的三種結果 ---- */
  add('R-01', 'R 重設結果', '重設成功（儲存正常）：回報 cleared，儲存裡確實是空白、世代加一、柵欄寫入，偏好與其他名稱不動', function () {
    var fs = JC.createFakeStorage(), st = mk(fs, 'A'); st.commitSettlement(995);
    var r = st.reset(); eq(r.result, 'cleared'); eq(r.saved, true); eq(JC.records.total(recOf(fs)), 0); eq(recOf(fs).era, 1); eq(fs.data[ERA], '1');
    eq(st.getStatus().persistent, true);
  }, { s1: 'S2-13', v21: 'R4' });

  add('R-02', 'R 重設結果', '重設時寫入與刪除全部失敗：回報 failed（不得當成成功）；本頁紀錄與儲存都保持原樣；之後儲存恢復，再試一次就成功；失敗期間的同步與結算不會讓畫面和儲存分岔', function () {
    var fs = JC.createFakeStorage(), win = JC.createFakeWin(), st = mk(fs, 'A', win); st.commitSettlement(995); st.commitSettlement(150);
    var raw0 = fs.data[KEY]; fs.failWrites = true; fs.failRemoves = true;
    var r = st.reset(); eq(r.result, 'failed'); eq(r.saved, false);
    eq(JC.records.total(st.getRecord()), 2, '本頁紀錄原樣'); eq(fs.data[KEY], raw0, '儲存原樣'); eq(st.getEra(), 0, '世代沒有往前跳');
    win.dispatchStorage(fs, KEY); eq(JC.records.total(st.getRecord()), 2, '同步後仍與儲存一致（不會「清掉了又冒出來」）');
    var again = st.reset(); eq(again.result, 'failed', '還是失敗就還是回報失敗');
    fs.failWrites = false; fs.failRemoves = false;
    var ok = st.reset(); eq(ok.result, 'cleared', '儲存恢復後重試成功'); eq(JC.records.total(st.getRecord()), 0); eq(JC.records.total(mk(fs, 'B').getRecord()), 0, '重新載入也是空白');
  }, { s1: 'S2-13', s14: 'S2-14', v21: 'R4' });

  add('R-03', 'R 重設結果', '重設時「只有寫紀錄失敗」→ 改刪除＋世代柵欄，讀回確認後回報 cleared；「柵欄寫不進去」→ v0.3.0 改回報 unconfirmed（v0.2.1 原本回報 cleared，預期已依 v0.3.0 決策調整，見 DECISIONS）', function () {
    var fs = JC.createFakeStorage(), st = mk(fs, 'A'); st.commitSettlement(995); st.commitSettlement(150);
    fs.failWritesFor = /record$/; var r = st.reset(); fs.failWritesFor = null;
    eq(r.result, 'cleared'); eq(JC.records.total(mk(fs, 'B').getRecord()), 0, '重新載入是空白'); eq(fs.data[ERA], '1');
    /* 【預期已調整】v0.2.1：只有柵欄寫失敗也回報 cleared。v0.3.0：沒有柵欄就沒有保護（重設瞬間另一分頁的舊結算可能把舊紀錄寫回來），所以回報 unconfirmed，不當成完整成功。 */
    var fs2 = JC.createFakeStorage(), s2 = mk(fs2, 'A'); s2.commitSettlement(995);
    fs2.failWritesFor = /:era$/; var r2 = s2.reset(); fs2.failWritesFor = null;
    eq(r2.result, 'unconfirmed'); eq(r2.reason, 'fence'); eq(JC.records.total(recOf(fs2)), 0, '空白紀錄已寫入'); eq(recOf(fs2).era, 1, '紀錄本身帶著新世代'); assert(!(ERA in fs2.data), '柵欄沒有寫入');
    eq(s2.getStatus().resetUnconfirmed, true); eq(JC.records.total(s2.getRecord()), 0, '本頁顯示空白');
    /* 紀錄寫不進去、也刪不掉，但柵欄寫得進去 → 舊紀錄已被柵欄判定為失效，讀回是空白，柵欄也確認 → cleared（完整成功） */
    var fs3 = JC.createFakeStorage(), s3 = mk(fs3, 'A'); s3.commitSettlement(995); fs3.failWritesFor = /record$/; fs3.failRemoves = true;
    var r3 = s3.reset(); fs3.failWritesFor = null; fs3.failRemoves = false; eq(r3.result, 'cleared'); eq(JC.records.total(mk(fs3, 'B').getRecord()), 0, '重新載入：舊紀錄被柵欄判定失效');
    /* 【預期已調整】柵欄與紀錄都寫不進去、只有刪除成功 → v0.2.1 回報 cleared；v0.3.0 柵欄未確認 → unconfirmed */
    var fs4 = JC.createFakeStorage(), s4 = mk(fs4, 'A'); s4.commitSettlement(995); fs4.failWritesFor = /(record|:era)$/;
    var r4 = s4.reset(); fs4.failWritesFor = null; eq(r4.result, 'unconfirmed'); assert(!(KEY in fs4.data), '紀錄已刪除'); eq(r4.reason, 'fence');
  }, { s1: 'S2-13', v21: 'R4', v30: 'H1' });

  add('R-04', 'R 重設結果', '暫存模式（儲存不可用）的重設：回報 memory-only，只清本頁暫時紀錄；不碰儲存；資料版本較新時也一樣不覆寫新版資料', function () {
    var fs = JC.createFakeStorage(); fs.failReads = true; fs.failWrites = true;
    var st = mk(fs, 'A'); st.commitSettlement(995); st.commitSettlement(150);
    var r = st.reset(); eq(r.result, 'memory-only'); eq(r.saved, false); eq(JC.records.total(st.getRecord()), 0, '本頁暫時紀錄已清空');
    var c = st.commitSettlement(995); eq(c.outcome.total, 1, '清空後重新累積');
    var future = JSON.stringify({ v: 99, counts: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], keep: 'me' }), fs2 = JC.createFakeStorage({}); fs2.data[KEY] = future;
    var s2 = mk(fs2, 'A'); eq(s2.getStatus().reason, 'newer'); var r2 = s2.reset(); eq(r2.result, 'memory-only'); eq(fs2.data[KEY], future, '新版資料一個字都沒動');
  }, { s1: 'S2-14', v21: 'R5' });

  add('R-05', 'R 重設結果', '重設時讀回確認：寫入看似成功、但讀回仍是舊紀錄（例如被別的分頁同時覆蓋成舊資料）→ 不回報成功', function () {
    var fs = JC.createFakeStorage(), st = mk(fs, 'A'); st.commitSettlement(995);
    var oldRaw = fs.data[KEY];
    fs.hooks.afterSet = function (key) { if (key === KEY) { fs.data[KEY] = oldRaw; } };               /* 每次寫紀錄都立刻被還原成舊內容 */
    var r = st.reset(); fs.hooks.afterSet = null;
    /* 柵欄已寫入 → 舊內容（世代 0）被判定失效 → 讀回是空白 → 這時回報 cleared 是真的（所有讀取者都看到空白） */
    eq(r.result, 'cleared'); eq(JC.records.total(mk(fs, 'B').getRecord()), 0, '重新載入是空白');
    var fs2 = JC.createFakeStorage(), s2 = mk(fs2, 'A'); s2.commitSettlement(995); var old2 = fs2.data[KEY];
    fs2.hooks.afterSet = function (key) { if (key === KEY || /:era$/.test(key)) { delete fs2.data[ERA]; fs2.data[KEY] = old2; } };   /* 柵欄也被吃掉 */
    var r2 = s2.reset(); fs2.hooks.afterSet = null; eq(r2.result, 'failed', '讀回仍是舊紀錄 → 回報失敗'); eq(JC.records.total(s2.getRecord()), 1);
  }, { s1: 'S2-13', v21: 'R4' });

  /* ============================================================
     v0.3.0 §2 技術補強：重設時「柵欄沒寫成功／讀回失敗」不再算完整成功（H1～H8）
     ============================================================ */
  function noPrefTouch(fs) { return fs.log.filter(function (e) { return e[1] === PREF && e[0] !== 'get'; }).length === 0; }

  add('R-06', 'R 重設結果', '柵欄單獨寫入失敗：回報 unconfirmed（不是 cleared）；本頁與儲存裡的紀錄都是空白；偏好完全沒被碰；儲存恢復後，下一次同步自動補寫柵欄並取消「待確認」', function () {
    var fs = JC.createFakeStorage(), st = mk(fs, 'A'); st.setPrefs({ sound: false, motion: 'reduced' }); st.commitSettlement(995); st.commitSettlement(150);
    var prefRaw = fs.data[PREF]; fs.clearLog(); fs.failWritesFor = /:era$/;
    var r = st.reset();
    eq(r.result, 'unconfirmed'); eq(r.reason, 'fence'); eq(r.saved, false); eq(st.getStatus().resetUnconfirmed, true);
    eq(JC.records.total(st.getRecord()), 0); eq(JC.records.total(recOf(fs)), 0); eq(fs.data[PREF], prefRaw, '偏好原樣'); assert(noPrefTouch(fs), '沒有任何寫入或刪除偏好');
    eq(st.getPrefs().sound, false); eq(st.getPrefs().motion, 'reduced');
    fs.failWritesFor = null;                                                     /* 儲存恢復 */
    st.sync();
    eq(fs.data[ERA], '1', '同步時補寫了柵欄'); eq(st.getStatus().resetUnconfirmed, false, '補寫並讀回確認後才取消待確認');
    eq(st.getEra(), 1); eq(JC.records.total(st.getRecord()), 0);
  }, { s1: 'S2-13', v30: 'H1' });

  add('R-07', 'R 重設結果', '【製作人指出的情境】另一分頁的結算「正在寫入」的那一刻重設，且柵欄寫不進去：重設回報 unconfirmed（不得是 cleared）；舊紀錄可能被寫回來是已知的，所以要如實告知；儲存恢復、補寫柵欄後，舊紀錄與那一局都被判定失效，最終是空白', function () {
    var x = loadedWithThree(), injected = false, rr = null;
    x.fs.hooks.beforeSet = function (key) {
      if (!injected && key === KEY) { injected = true; x.fs.failWritesFor = /:era$/; rr = x.A.reset(); x.fs.failWritesFor = null; }   /* B 準備寫入 record 的那一刻，A 重設（柵欄寫不進去） */
    };
    var c = x.B.commitSettlement(995, { era: 0 }); x.fs.hooks.beforeSet = null;
    eq(injected, true, '情境真的發生了');
    eq(rr.result, 'unconfirmed', '柵欄沒寫成功：不能說成功'); eq(x.A.getStatus().resetUnconfirmed, true);
    eq(JC.records.total(recOf(x.fs)), 4, '已知：B 的寫入蓋掉了空白紀錄，舊的三局加這一局回來了（所以重設結果必須是未確認）'); eq(c.saved, true);
    x.A.sync();                                                                   /* 儲存恢復：A 補寫柵欄 */
    eq(x.fs.data[ERA], '1'); eq(x.A.getStatus().resetUnconfirmed, false);
    eq(JC.records.total(x.A.getRecord()), 0, '補寫後，回來的舊紀錄被判定為重設前的資料，A 看到空白'); eq(x.A.getEra(), 1);
    eq(JC.records.total(logicalTotal(x.fs)), 0, '重新載入也是空白'); x.B.sync(); eq(JC.records.total(x.B.getRecord()), 0, 'B 同步後也是空白');
    var d = x.B.commitSettlement(995, { era: x.B.getEra() }); eq(d.outcome.total, 1, '之後的新局只算新局'); eq(d.outcome.era, 1);
  }, { s1: 'S2-15', v21: 'R1', v30: 'H2' });

  add('R-08', 'R 重設結果', '寫完之後讀回失敗（讀取被封鎖）：回報 unconfirmed（readback），不是 failed 也不是 cleared；本頁顯示空白；讀取恢復後同步會確認柵欄並取消待確認', function () {
    var fs = JC.createFakeStorage(), st = mk(fs, 'A'); st.commitSettlement(995); st.commitSettlement(150);
    fs.hooks.afterSet = function (key) { if (key === ERA) { fs.failReads = true; } };            /* 柵欄寫完的瞬間，讀取就被封鎖 */
    var r = st.reset(); fs.hooks.afterSet = null;
    eq(r.result, 'unconfirmed'); eq(r.reason, 'readback'); eq(JC.records.total(st.getRecord()), 0); eq(st.getStatus().resetUnconfirmed, true);
    eq(fs.data[ERA], '1', '寫入其實已經完成'); eq(recOf(fs).era, 1);
    fs.failReads = false; st.sync();
    eq(st.getStatus().resetUnconfirmed, false, '讀得回來、柵欄確認 ≥ 1 才取消'); eq(st.getStatus().persistent, true);
    /* 什麼都沒寫成功、之後又讀不到 → 維持原樣、回報 failed（不假裝清除） */
    var fs2 = JC.createFakeStorage(), s2 = mk(fs2, 'A'); s2.commitSettlement(995);
    fs2.failWrites = true; fs2.failRemoves = true; fs2.hooks.afterGet = function (key) { if (key === KEY) { fs2.failReads = true; } };   /* 第一次讀到紀錄之後，讀取就壞了 */
    var r2 = s2.reset(); fs2.hooks.afterGet = null; fs2.failReads = false; fs2.failWrites = false; fs2.failRemoves = false;
    eq(r2.result, 'failed', '什麼都沒寫成功時，不是 unconfirmed 也不是 cleared'); eq(r2.reason, 'write'); eq(JC.records.total(recOf(fs2)), 1, '儲存裡的紀錄沒被動');
  }, { s1: 'S2-13', v30: 'H3' });

  add('R-09', 'R 重設結果', '保護較新世代的資料：重設寫入後，發現另一分頁已在重設之後入帳了新局（世代不比這次舊）→ 不覆寫、採用它、回報 failed（conflict）', function () {
    var x = loadedWithThree(), C = mk(x.fs, 'C'), injected = false, savedRaw = null;
    x.fs.hooks.afterSet = function (key) {
      if (!injected && key === KEY) {                                              /* A 的空白紀錄剛寫入 → C 馬上入帳了重設後的一局 */
        injected = true; x.fs.hooks.afterSet = null; C.sync(); C.commitSettlement(995, { era: C.getEra() }); savedRaw = x.fs.data[KEY];
      }
    };
    var r = x.A.reset(); x.fs.hooks.afterSet = null;
    eq(injected, true); eq(r.result, 'failed'); eq(r.reason, 'conflict');
    eq(x.fs.data[KEY], savedRaw, 'A 沒有再動儲存裡的紀錄（較新的資料原樣保留）'); eq(JC.records.total(x.A.getRecord()), 1, 'A 改用儲存裡最新的紀錄'); eq(x.A.getEra(), 1);
    eq(JC.records.total(logicalTotal(x.fs)), 1, '重設之後入帳的那一局還在');
  }, { s1: 'S2-15', v30: 'H4' });

  add('R-10', 'R 重設結果', '寫入前再確認：一直有別的分頁在改紀錄（每次讀取都被改），重試用完仍在變動 → 不動手：failed（conflict）、重設自己沒有寫入紀錄或柵欄', function () {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'), n = 0; A.commitSettlement(995); fs.clearLog();
    fs.hooks.beforeGet = function (key) { if (key === KEY) { n++; var m = JSON.parse(fs.data[KEY]); m.rev += 1; m.w = 'BUSY' + n; fs.data[KEY] = JSON.stringify(m); } };
    var r = A.reset(); fs.hooks.beforeGet = null;
    eq(r.result, 'failed'); eq(r.reason, 'conflict'); assert(n >= 4 && n <= 12, '重試有上限（實際讀取 ' + n + ' 次）');
    eq(fs.log.filter(function (e) { return e[0] === 'set' && e[1] === KEY; }).length, 0, 'A 沒有寫入紀錄'); assert(!(ERA in fs.data), '沒有寫柵欄');
    eq(JC.records.total(A.getRecord()), 1, '本頁紀錄原樣');
  }, { s1: 'S2-15', v30: 'H4' });

  add('R-11', 'R 重設結果', '重設前開始的一局，在「柵欄未確認」的重設之後才結算：空白紀錄已寫入並帶新世代，所以這一局不入帳（dropped）；重設後新開始的一局正常入帳，並順便補寫柵欄', function () {
    var h = sessionHarness(), other = mk(h.fs, 'O'); h.round(10000);
    h.game.enterPan(); h.game.start('t'); h.clock.advance(4000);                           /* 煎到一半（世代 0） */
    h.fs.failWritesFor = /:era$/; var rr = other.reset();                                  /* 另一個分頁重設，但柵欄沒寫成功 */
    eq(rr.result, 'unconfirmed');
    h.clock.advance(1000); h.game.serve('t'); h.clock.advance(JC.config.site.timing.servingMs);
    var sh = h.sheets[h.sheets.length - 1]; eq(sh.dropped, 'reset', '重設前開始的一局不入帳'); eq(sh.record, null);
    eq(JC.records.total(logicalTotal(h.fs)), 0);
    h.round(9990);                                                                          /* 新的一局：開局同步後用新世代 */
    var sh2 = h.sheets[h.sheets.length - 1]; eq(sh2.dropped, ''); eq(sh2.record.total, 1); eq(sh2.record.era, 1);
    h.fs.failWritesFor = null; h.round(9990);                                               /* 儲存恢復後再一局 → 本頁也有機會補寫柵欄（O 的待確認標記在 O 自己身上） */
    other.sync(); eq(other.getStatus().resetUnconfirmed, false, 'O 補寫柵欄成功'); eq(h.fs.data[ERA], '1');
    eq(JC.records.total(logicalTotal(h.fs)), 2, '重設後的兩局都在');
  }, { s1: 'S2-15', v30: 'H5' });

  add('R-12', 'R 重設結果', '重設不論哪一種結果（cleared、unconfirmed、failed、memory-only），都不碰偏好（音效、動態）：偏好名稱沒有任何寫入或刪除，本頁偏好值不變', function () {
    var modes = [
      function (fs) { /* cleared */ },
      function (fs) { fs.failWritesFor = /:era$/; },                                        /* unconfirmed */
      function (fs) { fs.failWrites = true; fs.failRemoves = true; },                       /* failed */
    ], i, fs, st, r, results = [];
    for (i = 0; i < modes.length; i++) {
      fs = JC.createFakeStorage(); st = mk(fs, 'A'); st.setPrefs({ sound: false, motion: 'reduced' }); st.commitSettlement(995);
      var raw = fs.data[PREF]; fs.clearLog(); modes[i](fs); r = st.reset(); results.push(r.result);
      eq(fs.data[PREF], raw, '第 ' + i + ' 種：偏好儲存內容原樣'); assert(noPrefTouch(fs), '第 ' + i + ' 種：沒有碰偏好名稱');
      eq(st.getPrefs().sound, false); eq(st.getPrefs().motion, 'reduced');
    }
    same(results, ['cleared', 'unconfirmed', 'failed']);
    var fs5 = JC.createFakeStorage(); fs5.failReads = true; fs5.failWrites = true; var s5 = mk(fs5, 'A'); s5.setPrefs({ sound: false }); var r5 = s5.reset();
    eq(r5.result, 'memory-only'); eq(s5.getPrefs().sound, false, '暫存模式：偏好也不受影響');
  }, { s1: 'S2-13', v21: 'R6', v30: 'H6' });

  add('R-13', 'R 重設結果', '重試：「柵欄未確認」之後再重設一次，儲存正常 → cleared、世代再加一、待確認取消；重試途中仍失敗就維持 unconfirmed，不會累積混亂', function () {
    var fs = JC.createFakeStorage(), st = mk(fs, 'A'); st.commitSettlement(995);
    fs.failWritesFor = /:era$/; eq(st.reset().result, 'unconfirmed'); eq(st.reset().result, 'unconfirmed', '重試仍失敗：仍是未確認'); eq(st.getEra(), 2, '每次重試世代各加一（只增不減）');
    fs.failWritesFor = null; var r = st.reset();
    eq(r.result, 'cleared'); eq(r.saved, true); eq(st.getStatus().resetUnconfirmed, false); eq(fs.data[ERA], '3'); eq(JC.records.total(logicalTotal(fs)), 0);
    var c = st.commitSettlement(995, { era: st.getEra() }); eq(c.outcome.total, 1, '之後正常累積');
  }, { s1: 'S2-13', v30: 'H7' });

  add('R-14', 'R 重設結果', '掃描：把另一分頁的舊結算（重設前開始）插進「柵欄寫不進去的重設」的每一個儲存動作位置：重設結果永遠不是 cleared；儲存恢復、同步補寫柵欄後，所有位置最終都收斂為空白、世代不退回', function () {
    var n, fired, positions = 0, bad = [], x, count, inside, tick, fin, rr, results = {};
    for (n = 1; n <= 40; n++) {
      x = loadedWithThree(); count = 0; inside = false; fired = false;
      tick = function () { if (inside || fired) { return; } count++; if (count === n) { fired = true; inside = true; try { x.B.commitSettlement(995, { era: 0 }); } finally { inside = false; } } };
      x.fs.hooks.beforeGet = tick; x.fs.hooks.afterGet = tick; x.fs.hooks.beforeSet = tick; x.fs.hooks.afterSet = tick;
      x.fs.failWritesFor = /:era$/;
      rr = x.A.reset();
      x.fs.hooks.beforeGet = x.fs.hooks.afterGet = x.fs.hooks.beforeSet = x.fs.hooks.afterSet = null;
      if (!fired) { break; }
      positions++; results[rr.result] = (results[rr.result] || 0) + 1;
      if (rr.result === 'cleared') { bad.push('第 ' + n + ' 個位置：柵欄沒寫成功卻回報 cleared'); }
      x.fs.failWritesFor = null; x.A.sync(); x.B.sync();
      fin = logicalTotal(x.fs);
      if (rr.result === 'unconfirmed' && (JC.records.total(fin) !== 0 || fin.era < 1)) { bad.push('第 ' + n + ' 個位置：補寫後最終 ' + JC.records.total(fin) + ' 次、era ' + fin.era); }
      if (rr.result === 'unconfirmed' && (JC.records.total(x.A.getRecord()) !== 0 || JC.records.total(x.B.getRecord()) !== 0)) { bad.push('第 ' + n + ' 個位置：同步後兩個分頁不是空白'); }
    }
    assert(positions >= 6, '至少插過 6 個不同位置（實際 ' + positions + '）');
    eq(bad.length, 0, bad.join('；'));
    return '插在 ' + positions + ' 個位置；結果分布 ' + JSON.stringify(results);
  }, { s1: 'S2-15', v21: 'R1', v30: 'H2' });

  add('R-15', 'R 重設結果', '重設的「寫入前再確認」要看世代柵欄：A 讀完最新、準備寫入的空檔，另一分頁的重設只有柵欄生效（它的紀錄寫不進去也刪不掉，紀錄原樣）→ A 要重讀並多加一個世代，不能和對方撞成同一個世代（否則兩次重設之間才開始的局會被當成重設後的局）', function () {
    var fs = JC.createFakeStorage(), A = mk(fs, 'A'), B = mk(fs, 'B'), gets = 0, fired = false, rb, ra;
    A.commitSettlement(995); B.sync();
    fs.hooks.beforeGet = function (key) {
      if (key !== KEY || fired) { return; }
      gets++;
      if (gets === 2) {                                  /* 第 2 次讀紀錄＝A 的「寫入前再確認」 */
        fired = true; fs.failWritesFor = /record$/; fs.failRemoves = true;
        try { rb = B.reset(); } finally { fs.failWritesFor = null; fs.failRemoves = false; }
      }
    };
    ra = A.reset(); fs.hooks.beforeGet = null;
    assert(fired, '插入真的發生在 A 的寫入前再確認'); eq(rb.result, 'cleared', '另一分頁的重設：只有柵欄生效，但讀回確認是空白 → cleared');
    eq(ra.result, 'cleared'); eq(fs.data[ERA], '2', '兩次重設各占一個世代（B 是 1、A 是 2）'); eq(recOf(fs).era, 2, '紀錄帶著最新世代');
    eq(JC.records.total(logicalTotal(fs)), 0, '最後是空白'); eq(A.getStatus().resetUnconfirmed, false);
  }, { s1: 'S2-15', v30: 'H2' });

  add('S-12', 'S 本機儲存', '偏好寫入失敗：先關閉音效、再把動態設為減少 → 兩項都留在記憶體（音效不會恢復開啟）；未保存的狀態可查；儲存恢復後下一次設定會把兩項一起存進去', function () {
    var fs = JC.createFakeStorage(), st = mk(fs, 'A'); st.setPrefs({ sound: true, motion: 'system' });
    fs.failWrites = true;
    var a = st.setPrefs({ sound: false }); eq(a.saved, false); eq(st.getPrefs().sound, false);
    var b = st.setPrefs({ motion: 'reduced' }); eq(b.saved, false); same(st.getPrefs(), { v: 1, sound: false, motion: 'reduced' }, '兩項設定都保留');
    eq(st.getStatus().prefsPending, true, '標示有設定尚未保存');
    eq(JSON.parse(fs.data[PREF]).sound, true, '儲存裡仍是舊值');
    fs.failWrites = false;
    var c = st.setPrefs({ motion: 'normal' }); eq(c.saved, true); same(st.getPrefs(), { v: 1, sound: false, motion: 'normal' }, '音效沒有被舊值蓋回來');
    same(JSON.parse(fs.data[PREF]), { v: 1, sound: false, motion: 'normal' }, '儲存裡兩項都更新了'); eq(st.getStatus().prefsPending, false);
    var re = mk(fs, 'B'); same(re.getPrefs(), { v: 1, sound: false, motion: 'normal' });
  }, { s1: 'S2-13', v21: 'R6' });

  add('S-13', 'S 本機儲存', '偏好：本頁有未保存的改動時，別的分頁的偏好變更只採用「本頁沒動過」的欄位；儲存完全不可用時偏好整個在記憶體；比程式新的偏好不覆寫但本次仍有效', function () {
    var fs = JC.createFakeStorage(), win = JC.createFakeWin(), A = mk(fs, 'A', win), B = mk(fs, 'B');
    A.setPrefs({ sound: true, motion: 'system' }); fs.failWrites = true; A.setPrefs({ sound: false });
    fs.failWrites = false; B.setPrefs({ motion: 'reduced', sound: true });                  /* 另一個分頁改了兩項 */
    win.dispatchStorage(fs, PREF);
    eq(A.getPrefs().sound, false, 'A 自己改過、尚未保存的音效不被別的分頁蓋掉'); eq(A.getPrefs().motion, 'reduced', '沒動過的動態偏好跟上別的分頁');
    var fs2 = JC.createFakeStorage(); fs2.failReads = true; fs2.failWrites = true; var C = mk(fs2, 'C');
    C.setPrefs({ sound: false }); C.setPrefs({ motion: 'reduced' }); same(C.getPrefs(), { v: 1, sound: false, motion: 'reduced' }, '儲存完全不可用：兩項都在記憶體');
    var fs3 = JC.createFakeStorage(); fs3.data[PREF] = JSON.stringify({ v: 9, sound: true, motion: 'system' }); var D = mk(fs3, 'D');
    var d = D.setPrefs({ sound: false }); eq(d.saved, false); eq(D.getPrefs().sound, false, '本次使用有效'); eq(JSON.parse(fs3.data[PREF]).v, 9, '新版偏好沒被覆寫');
  }, { s1: 'S2-13', v21: 'R6' });

  add('S-14', 'S 本機儲存', '測試紀錄隔離（含世代柵欄）：測試紀錄用自己的柵欄名稱 dev:era；測試紀錄重設不碰正式紀錄與正式柵欄；正式重設不碰測試紀錄', function () {
    var fs = JC.createFakeStorage(), st = mk(fs, 'A'); st.commitSettlement(995); st.reset(); eq(fs.data[ERA], '1');
    var realRec = fs.data[KEY]; st.useNamespace('dev:'); st.commitSettlement(150); st.commitSettlement(150); st.reset(); st.reset();
    eq(fs.data[DEVERA], '2', '測試紀錄的柵欄獨立計算'); eq(fs.data[ERA], '1', '正式柵欄沒動'); eq(fs.data[KEY], realRec, '正式紀錄沒動');
    st.commitSettlement(995); var devRec = fs.data[DEVKEY], devFence = fs.data[DEVERA];
    st.useNamespace(''); st.commitSettlement(995); st.reset(); eq(fs.data[DEVKEY], devRec, '正式重設不碰測試紀錄'); eq(fs.data[DEVERA], devFence, '也不碰測試柵欄');
    eq(fs.writtenKeys().filter(function (k) { return k.indexOf('sunnyegg-jianchi10:') !== 0; }).length, 0, '所有名稱都有專屬前綴');
  }, { s1: 'S2-16', v21: 'R8' });

  add('G-07', 'G 結算閘門', '一局開始時記下世代：這一局進行中另一個分頁重設 → 結算時不入帳（結果單標示 dropped，沒有紀錄、沒有寫入）；沒有重設時照常入帳', function () {
    var h = sessionHarness(), other = mk(h.fs, 'O'); h.round(10000); eq(JC.records.total(h.store.getRecord()), 1);
    h.game.enterPan(); h.game.start('t'); h.clock.advance(5000); other.reset();                   /* 煎到一半，另一個分頁重設（通知還沒到） */
    h.clock.advance(5000); h.game.serve('t'); h.clock.advance(JC.config.site.timing.servingMs);
    var sh = h.sheets[h.sheets.length - 1]; eq(sh.dropped, 'reset', '結果單標示不入帳'); eq(sh.record, null); eq(sh.saved, false); eq(sh.result.display, '10.00', '成績仍照常顯示');
    eq(JC.records.total(h.store.getRecord()), 0, '本頁改用重設後的空白紀錄'); eq(JC.records.total(logicalTotal(h.fs)), 0, '儲存裡也是空白');
    eq(h.session.committedCount(), 1, '只有第一局算入帳');
    h.round(10000); var sh2 = h.sheets[h.sheets.length - 1]; eq(sh2.dropped, ''); eq(sh2.record.total, 1, '重設後新開始的一局正常入帳'); eq(sh2.record.era, 1);
  }, { s1: 'S2-15', v21: 'R2' });

  add('G-08', 'G 結算閘門', '一局開始前別的分頁剛重設、通知還沒到：開局時主動同步，這一局用新世代，正常入帳（不誤判成「重設後才結算」）', function () {
    var h = sessionHarness(), other = mk(h.fs, 'O'); h.round(10000); other.reset();             /* 本分頁還不知道 */
    h.round(9990); var sh = h.sheets[h.sheets.length - 1]; eq(sh.dropped, ''); eq(sh.record.total, 1); eq(sh.record.era, 1);
    eq(JC.records.total(logicalTotal(h.fs)), 1);
  }, { s1: 'S2-15', v21: 'R2' });

  add('G-09', 'G 結算閘門', '遊戲層的「重設取消當局」：煎蛋中呼叫 cancelRound(reason) 回到空鍋、發出 cancelled（reason=reset）、之後那局的計時器全部失效、沒有結算；不在煎蛋中則什麼也不做', function () {
    var h = sessionHarness(), got = []; h.game.on('cancelled', function (i) { got.push(i.reason); });
    eq(h.game.cancelRound('reset'), false, '空鍋時不動作'); h.game.enterPan(); eq(h.game.cancelRound('reset'), false, '空鍋準備時不動作');
    h.game.start('t'); h.clock.advance(2000); eq(h.game.cancelRound('reset'), true);
    eq(h.game.getState(), 'PAN_READY'); same(got, ['reset']); h.clock.advance(40000); eq(h.sheets.length, 0, '30 秒計時器已失效，沒有結算');
    h.game.start('t'); h.clock.advance(3000); h.game.serve('t'); h.clock.advance(JC.config.site.timing.servingMs);
    eq(h.game.cancelRound('reset'), false, '結果頁時不動作'); eq(h.sheets.length, 1);
  }, { s1: 'S2-15', v21: 'R2' });

  JC.loaded['dev/tests-storage.js'] = true;
})(this);
