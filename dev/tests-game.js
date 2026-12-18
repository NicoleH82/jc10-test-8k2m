/* ============================================================
   dev/tests-game.js —— 單局流程與「時間競爭」測試（僅開發版）
   用假時鐘模擬：按下「下鍋！」的瞬間開始計時、30 秒自動起鍋與邊界、同時按下、切走頁面、舊計時器誤觸發、系統休眠等。
   v0.1.1：計時起點改為按下「下鍋！」的瞬間（不再有「打蛋動畫期間」與「落鍋計時器」），相關測試已依新規格改寫。
   所有測試都直接用正式的 scripts/game.js 與 scripts/rules.js，沒有另寫一份「測試用規則」。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};
  var K = JC.tests, add = K.add, assert = K.assert, eq = K.eq;

  function harness(over) {
    var site = JC.config.site;
    var clock = JC.createFakeClock();
    var guard = { enabled: site.guard.enabled, clockDriftMs: site.guard.clockDriftMs, lateMs: site.guard.lateMs, lateOnlyAction: site.guard.lateOnlyAction };
    var timing = { servingMs: (over && over.servingMs) || site.timing.servingMs };
    var k;
    if (over && over.guard) { for (k in over.guard) { if (Object.prototype.hasOwnProperty.call(over.guard, k)) { guard[k] = over.guard[k]; } } }
    var game = JC.createGame({
      clock: clock, rules: JC.rules,
      getTiming: function () { return timing; },
      getGuard: function () { return guard; }
    });
    var h = { clock: clock, game: game, guard: guard, timing: timing, settled: [], cancelled: [], states: [] };
    game.on('settled', function (i) { h.settled.push(i); });
    game.on('cancelled', function (i) { h.cancelled.push(i); });
    game.on('state', function (i) { h.states.push(i.state); });
    return h;
  }
  /* 空鍋 → 按下「下鍋！」：同一個瞬間就進入煎蛋中並開始計時（不需要等任何動畫） */
  function toFrying(h) {
    h.game.enterPan();
    eq(h.game.getState(), 'PAN_READY', '空鍋準備');
    eq(h.game.start('test'), true, '按下下鍋');
    eq(h.game.getState(), 'FRYING', '按下的當下就是 FRYING（不需要快轉任何時間）');
  }

  /* ---------------- D 組：正常流程 ---------------- */
  add('D-01', 'D 單局流程', '正常一局：空鍋 → 下鍋（立即計時）→ 9.000 秒起鍋 → 起鍋動畫 → 結果頁；成績 9.00、NO.05', function () {
    var h = harness();
    toFrying(h);
    h.clock.advance(9000);
    eq(h.game.serve('test'), true, '起鍋');
    eq(h.game.getState(), 'SERVING', '起鍋後立即結算');
    eq(h.settled.length, 1, '結算次數');
    var r = h.settled[0].result;
    eq(r.display, '9.00', '秒數'); eq(r.eggNo, 5, '蛋款'); eq(r.kind, 'manual', '種類'); eq(r.errorDisplay, '1.00', '誤差');
    h.clock.advance(h.timing.servingMs);
    eq(h.game.getState(), 'RESULT', '動畫後為結果');
    eq(h.game.getLastResult().display, '9.00', '結果頁看到的成績');
  }, { s1: 'S1-06' });

  add('D-02', 'D 單局流程', '計時起點 = 按下「下鍋！」的瞬間：按下當下就是煎蛋中、只有一個 30 秒計時器、沒有任何「落鍋」或動畫計時器；過 10.000 秒起鍋 → 剛好 10.00、NO.06', function () {
    var h = harness();
    h.game.enterPan();
    eq(h.clock.pendingCount(), 0, '空鍋時沒有任何計時器');
    h.game.start('test');
    eq(h.game.getState(), 'FRYING', '按下的同一瞬間就開始煎蛋（沒有打蛋中狀態）');
    eq(h.clock.pendingCount(), 1, '只有一個 30 秒自動起鍋計時器，沒有任何與動畫有關的計時器');
    h.clock.advance(10000);
    h.game.serve('test');
    var r = h.settled[0].result;
    eq(r.cs, 1000, '從按下算起剛好 10 秒（若計時被動畫延遲，這裡會不是 10.00）');
    eq(r.eggNo, 6, '10.00 必須是 NO.06「10 全 10 美」');
    eq(r.egg.title, '10 全 10 美', '封號');
    eq(h.settled[0].diag.elapsedMs, 10000, '記錄的經過毫秒');
  }, { s1: 'S1-04', v11: 'V11-02' });

  add('D-03', 'D 單局流程', '準備狀態停留多久都不會自動開始計時；準備狀態按「起鍋」無效；之後開始的一局，秒數只從按下「下鍋！」起算，與等待多久無關', function () {
    var h = harness();
    h.game.enterPan();
    var a0 = h.game.getAttempt();
    eq(h.game.serve('test'), false, '剛進入準備狀態就按起鍋也應被忽略');
    eq(h.game.getSettledCount(), 0, '沒有結算');
    h.clock.advance(60 * 60 * 1000);                       /* 停在準備畫面一小時 */
    eq(h.game.getState(), 'PAN_READY', '一小時後仍是準備狀態');
    eq(h.game.getAttempt(), a0, '沒有開新的一局');
    eq(h.clock.pendingCount(), 0, '沒有任何計時器在跑');
    var ignoredServe = function () { return h.game.getLog().filter(function (x) { return x.name === 'ignored' && x.info.what === 'serve'; }).length; };
    eq(h.game.serve('test'), false, '準備狀態（一小時後）按起鍋應被忽略');
    eq(ignoredServe(), 2, '兩次準備狀態的起鍋都應記錄為「被忽略」，而不是走進結算或中斷流程');
    eq(h.game.getAttempt(), a0, '被忽略的起鍋不應改變局編號（若誤走中斷流程局編號會變）');
    eq(h.game.getState(), 'PAN_READY', '仍在準備狀態');
    eq(h.game.getSettledCount(), 0, '沒有任何結算');
    h.game.start('test');
    h.clock.advance(10000);
    h.game.serve('test');
    eq(h.settled[0].result.cs, 1000, '等了一小時之後才按下鍋，成績仍從按下算起：10.00');
  }, { s1: 'S1-03', v11: 'V11-01' });

  add('D-04', 'D 單局流程', '極短秒數也是合法操作：下鍋後 0／1／4／5／14／15／50／99／100 毫秒就起鍋，秒數依規則換算、都是 NO.01，沒有任何起鍋等待時間', function () {
    var cases = [[0, 0], [1, 0], [4, 0], [5, 1], [14, 1], [15, 2], [50, 5], [99, 10], [100, 10]], i, h, r;
    for (i = 0; i < cases.length; i++) {
      h = harness();
      toFrying(h);
      h.clock.advance(cases[i][0]);
      eq(h.game.serve('test'), true, cases[i][0] + ' ms 後起鍋應被接受');
      r = h.settled[0].result;
      eq(r.cs, cases[i][1], cases[i][0] + ' ms → cs'); eq(r.eggNo, 1, cases[i][0] + ' ms → NO.01'); eq(r.kind, 'manual', '種類');
    }
    return cases.length + ' 組極短秒數';
  }, { s1: 'S1-04', v11: 'V11-05' });

  add('D-05', 'D 單局流程', '30 秒自動起鍋：固定 30.00、NO.10「10 世紀化石」、種類 auto（顯示專屬提示）', function () {
    var h = harness();
    toFrying(h);
    h.clock.advance(29999);
    eq(h.game.getState(), 'FRYING', '29.999 秒時還沒起鍋');
    h.clock.advance(1);
    eq(h.game.getState(), 'SERVING', '30.000 秒自動起鍋');
    var r = h.settled[0].result;
    eq(r.kind, 'auto', '種類'); eq(r.display, '30.00', '秒數'); eq(r.eggNo, 10, '蛋款'); eq(r.errorDisplay, '20.00', '誤差');
    eq(r.egg.title, '10 世紀化石', '封號');
    h.clock.advance(h.timing.servingMs);
    eq(h.game.getState(), 'RESULT', '之後進入結果');
  }, { s1: 'S1-08' });

  add('D-06', 'D 單局流程', '按「再煎一顆」回到空鍋準備，不會自動開始煎；連按兩次不會出問題', function () {
    var h = harness();
    toFrying(h); h.clock.advance(5000); h.game.serve('test'); h.clock.advance(h.timing.servingMs);
    eq(h.game.getState(), 'RESULT', '結果頁');
    eq(h.game.enterPan(), true, '再煎一顆');
    eq(h.game.getState(), 'PAN_READY', '回到空鍋');
    eq(h.game.enterPan(), true, '連按第二次');
    eq(h.game.getState(), 'PAN_READY', '仍是空鍋');
    h.clock.advance(60000);
    eq(h.game.getState(), 'PAN_READY', '放著不動不會自己開始');
    eq(h.clock.pendingCount(), 0, '沒有殘留計時器');
  }, { s1: 'S1-07' });

  add('D-07', 'D 單局流程', '起鍋動畫長度（一般 1100 ms／減少動態 250 ms／極端 1 ms）不影響計時與評分：同樣的按下時間點，結果完全相同', function () {
    var lens = [1100, 250, 1], res = [], i, h, steps = [0, 1234, 9876], j, outs;
    for (i = 0; i < lens.length; i++) {
      outs = [];
      for (j = 0; j < steps.length; j++) {
        h = harness({ servingMs: lens[i] });
        toFrying(h); h.clock.advance(steps[j]); h.game.serve('test');
        outs.push(h.settled[0].result.cs + '/' + h.settled[0].result.eggNo + '/' + h.settled[0].result.kind);
        h.clock.advance(lens[i]);
        eq(h.game.getState(), 'RESULT', '動畫長度 ' + lens[i] + ' 後進入結果頁');
      }
      res.push(outs.join('|'));
    }
    eq(res[1], res[0], '減少動態（250 ms）與一般（1100 ms）結果相同'); eq(res[2], res[0], '極端 1 ms 結果相同');
    return '三種動畫長度 × ' + steps.length + ' 個時間點，結果一致';
  }, { v11: 'V11-02,V11-09' });

  /* ---------------- 結算只發生一次（競爭情境） ---------------- */
  add('D-10', 'D 競爭情境', '連續狂按「起鍋」10 下（同一瞬間）：只結算一次', function () {
    var h = harness(), i, ok = 0;
    toFrying(h); h.clock.advance(7000);
    for (i = 0; i < 10; i++) { if (h.game.serve('test')) { ok++; } }
    eq(ok, 1, '成功次數'); eq(h.game.getSettledCount(), 1, '結算次數'); eq(h.settled.length, 1, 'settled 事件數');
    h.clock.advance(h.timing.servingMs);
    eq(h.game.getSettledCount(), 1, '動畫結束後仍只有一次');
  }, { s1: 'S1-13' });

  add('D-11', 'D 競爭情境', '連續狂按「下鍋」10 下（同一瞬間）：只開始一局（局編號只加 1、只有一個 30 秒計時器）', function () {
    var h = harness(), i, ok = 0;
    h.game.enterPan();
    var before = h.game.getAttempt();
    for (i = 0; i < 10; i++) { if (h.game.start('test')) { ok++; } }
    eq(ok, 1, '成功次數'); eq(h.game.getAttempt(), before + 1, '局編號');
    eq(h.game.getState(), 'FRYING', '煎蛋中');
    eq(h.clock.pendingCount(), 1, '只有一個 30 秒計時器');
    h.clock.advance(29999);
    eq(h.game.getState(), 'FRYING', '29.999 秒仍在煎');
  }, { s1: 'S1-12', v11: 'V11-06' });

  add('D-12', 'D 競爭情境', '手動起鍋在 29.999 秒、自動計時器在 30.000 秒：只結算一次，自動計時器已被清掉', function () {
    var h = harness();
    toFrying(h); h.clock.advance(29999);
    eq(h.game.serve('test'), true, '29.999 秒手動起鍋');
    eq(h.clock.pendingCount(), 1, '只剩起鍋動畫計時器（30 秒計時器已清除）');
    h.clock.advance(1);
    eq(h.game.getSettledCount(), 1, '30.000 秒自動計時器不會再結算');
    var r = h.settled[0].result;
    eq(r.kind, 'manual', '這是手動起鍋（不顯示自動起鍋提示）'); eq(r.display, '30.00', '29.999 秒四捨五入 30.00'); eq(r.eggNo, 10, '蛋款');
  }, { s1: 'S1-13' });

  add('D-13', 'D 競爭情境', '自動起鍋已先發生，之後才按「起鍋」：被擋下，不會有第二份結果', function () {
    var h = harness();
    toFrying(h); h.clock.advance(30000);
    eq(h.game.getState(), 'SERVING', '自動起鍋先到');
    eq(h.game.serve('test'), false, '之後的手動起鍋應被忽略');
    eq(h.game.getSettledCount(), 1, '只有一次結算');
    eq(h.settled[0].result.kind, 'auto', '結果是自動起鍋');
  }, { s1: 'S1-13' });

  add('D-14', 'D 競爭情境', '同一毫秒內「手動起鍋」與「30 秒到期」：不論誰先到，都只結算一次', function () {
    /* 情況 1：計時器先觸發，同一毫秒的手動起鍋後到 */
    var a = harness(); toFrying(a);
    a.clock.advance(30000); a.game.serve('test');
    eq(a.game.getSettledCount(), 1, '計時器先到');
    /* 情況 2：手動起鍋先到（在 30.000 秒之前的最後一刻），計時器之後到 */
    var b = harness(); toFrying(b);
    b.clock.advance(29999); b.game.serve('test'); b.clock.advance(5);
    eq(b.game.getSettledCount(), 1, '手動先到');
    /* 情況 3：直接模擬「舊的自動起鍋回呼」在手動結算後才被叫到 */
    var c = harness(); toFrying(c);
    var id = c.game.getAttempt();
    c.clock.advance(10000); c.game.serve('test');
    eq(c.game._debug.autoStop(id), false, '舊的自動起鍋回呼應被擋下');
    eq(c.game.getSettledCount(), 1, '仍只有一次');
  }, { s1: 'S1-13' });

  add('D-15', 'D 競爭情境', '結算後結果單不會再被改寫：經過任意時間、再按任意按鈕，結果頁看到的成績不變', function () {
    var h = harness();
    toFrying(h); h.clock.advance(8123); h.game.serve('test');
    var first = h.game.getLastResult();
    var snapshot = JSON.stringify(first);
    h.clock.advance(100000); h.game.serve('test'); h.game.start('test'); h.game.finishServing();
    eq(JSON.stringify(h.game.getLastResult()), snapshot, '結果單內容');
    eq(h.game.getSettledCount(), 1, '結算次數');
  }, { s1: 'S1-06' });

  add('D-16', 'D 30 秒邊界', '29.994／29.995／29.999 秒手動起鍋＝手動（不顯示自動提示）；實際經過 ≥ 30,000 ms 即使自動計時器還沒執行，手動起鍋也一律以自動起鍋處理（30.00、NO.10、誤差 20.00、自動提示）', function () {
    var cases = [
      [29994, 'manual', 2999, '29.99'], [29995, 'manual', 3000, '30.00'], [29999, 'manual', 3000, '30.00'],
      [30000, 'auto', 3000, '30.00'], [30001, 'auto', 3000, '30.00'], [30004, 'auto', 3000, '30.00'], [30005, 'auto', 3000, '30.00'], [32500, 'auto', 3000, '30.00']
    ], i, h, r, n = 0;
    for (i = 0; i < cases.length; i++) {
      h = harness();
      toFrying(h);
      h.clock.jumpNoRun(cases[i][0]);                         /* 時間流逝，但 30 秒計時器完全還沒輪到執行 */
      eq(h.clock.pendingCount(), 1, cases[i][0] + ' ms：自動計時器確實還沒執行');
      eq(h.game.serve('test'), true, cases[i][0] + ' ms 手動起鍋');
      r = h.settled[0].result;
      eq(r.kind, cases[i][1], cases[i][0] + ' ms 的種類'); eq(r.cs, cases[i][2], cases[i][0] + ' ms 的 cs'); eq(r.display, cases[i][3], '顯示');
      if (cases[i][1] === 'auto') { eq(r.eggNo, 10, '蛋款'); eq(r.errorDisplay, '20.00', '誤差'); }
      eq(h.game.getSettledCount(), 1, '只結算一次');
      h.clock.advance(60000);                                 /* 之後（若有殘留的自動計時器）也不能再結算 */
      eq(h.game.getSettledCount(), 1, cases[i][0] + ' ms：之後不會再結算'); n++;
    }
    return n + ' 組邊界';
  }, { v11: 'V11-07' });

  add('D-17', 'D 30 秒邊界', '手動起鍋時已超過 30 秒很久（30 秒計時器遲到 8 秒）：預設算自動起鍋 30.00 並標記 lateUnexplained；設定為 cancel 時視為中斷', function () {
    var a = harness();
    toFrying(a); a.clock.jumpNoRun(38000); a.game.serve('test');
    eq(a.settled[0].result.kind, 'auto', '種類'); eq(a.settled[0].result.display, '30.00', '成績');
    eq(a.settled[0].diag.lateUnexplained, true, '應標記');
    eq(a.settled[0].diag.pressedAfterLimit, true, '標記為「手動按下時已超過上限」');
    var b = harness({ guard: { lateOnlyAction: 'cancel' } });
    toFrying(b); b.clock.jumpNoRun(38000);
    eq(b.game.serve('test'), false, 'cancel 設定下視為中斷');
    eq(b.game.getState(), 'PAN_READY', '回到空鍋'); eq(b.cancelled[0].reason, 'late', '原因'); eq(b.game.getSettledCount(), 0, '沒有結果');
  }, { v11: 'V11-07' });

  /* ---------------- 中斷與舊事件 ---------------- */
  add('D-20', 'D 中斷處理', '煎蛋中頁面被隱藏：取消當局、沒有任何結果、回到空鍋準備；舊的 30 秒計時器不會再觸發', function () {
    var h = harness();
    toFrying(h); h.clock.advance(4000);
    eq(h.game.onHidden('hidden'), 'cancelled', '隱藏事件');
    eq(h.game.getState(), 'PAN_READY', '回到空鍋');
    eq(h.cancelled.length, 1, '取消事件'); eq(h.cancelled[0].reason, 'hidden', '原因');
    eq(h.game.getSettledCount(), 0, '沒有結果');
    eq(h.clock.pendingCount(), 0, '沒有殘留計時器');
    h.clock.advance(60000);
    eq(h.game.getState(), 'PAN_READY', '一分鐘後仍是空鍋，沒有被舊計時器帶走');
    eq(h.game.getSettledCount(), 0, '仍沒有結果');
  }, { s1: 'S1-09' });

  add('D-21', 'D 中斷處理', '剛按下「下鍋！」（0 ms）、以及煎到一半，頁面被隱藏：取消當局；舊的 30 秒計時器不會再觸發；之後可以正常再玩一局', function () {
    var h = harness();
    h.game.enterPan(); h.game.start('test');                 /* 按下的同一瞬間就被隱藏 */
    var oldId = h.game.getAttempt();
    eq(h.game.onHidden('hidden'), 'cancelled', '隱藏事件');
    eq(h.game.getState(), 'PAN_READY', '回到空鍋');
    eq(h.clock.pendingCount(), 0, '沒有殘留計時器');
    h.clock.advance(60000);
    eq(h.game.getState(), 'PAN_READY', '舊計時器已清除，不會把畫面帶走');
    eq(h.game._debug.autoStop(oldId), false, '即使舊的自動起鍋回呼被硬叫，也被擋下');
    eq(h.game.getSettledCount(), 0, '沒有結果');
    h.game.start('test');                                    /* 之後可以正常再玩 */
    eq(h.game.getState(), 'FRYING', '再玩一局正常');
    h.clock.advance(4000); h.game.serve('test');
    eq(h.settled[0].result.cs, 400, '新一局的成績從新一局的按下算起');
  }, { s1: 'S1-10', v11: 'V11-08' });

  add('D-22', 'D 中斷處理', '中斷後立刻開新一局：前一局殘留的自動起鍋回呼（編號不符）完全不影響新的一局，新局的 30 秒從自己的按下起算', function () {
    var h = harness();
    toFrying(h);
    var id1 = h.game.getAttempt();
    h.clock.advance(5000);
    h.game.onHidden('hidden');
    h.game.start('test');
    var id2 = h.game.getAttempt();
    assert(id2 > id1, '新一局的編號應較大');
    eq(h.game.getState(), 'FRYING', '新局煎蛋中');
    eq(h.game._debug.autoStop(id1), false, '舊局的自動起鍋回呼被擋');
    eq(h.game.getState(), 'FRYING', '新局仍在煎');
    eq(h.game.getSettledCount(), 0, '沒有誤結算');
    h.clock.advance(30000 - 1);
    eq(h.game.getState(), 'FRYING', '新局的 30 秒從自己的按下起算');
    h.clock.advance(1);
    eq(h.game.getState(), 'SERVING', '新局自己的 30 秒到了才自動起鍋');
    eq(h.game.getSettledCount(), 1, '剛好一次結算');
  }, { s1: 'S1-10', v11: 'V11-08' });

  add('D-23', 'D 中斷處理', '起鍋動畫期間頁面被隱藏：不取消（成績已鎖定），直接顯示結果；結果與按下當下一致', function () {
    var h = harness();
    toFrying(h); h.clock.advance(10000); h.game.serve('test');
    eq(h.game.getState(), 'SERVING', '動畫中');
    eq(h.game.onHidden('hidden'), 'finished', '隱藏');
    eq(h.game.getState(), 'RESULT', '直接進結果');
    eq(h.cancelled.length, 0, '不算中斷');
    eq(h.game.getLastResult().display, '10.00', '成績不變');
    h.clock.advance(5000);
    eq(h.game.getSettledCount(), 1, '不會重複結算');
  }, { s1: 'S1-09' });

  add('D-24', 'D 中斷處理', '空鍋、結果頁、首頁被隱藏：什麼都不發生', function () {
    var h = harness();
    eq(h.game.onHidden('hidden'), 'none', '首頁');
    h.game.enterPan(); eq(h.game.onHidden('hidden'), 'none', '空鍋');
    toFrying(h); h.clock.advance(1000); h.game.serve('test'); h.clock.advance(h.timing.servingMs);
    eq(h.game.onHidden('hidden'), 'none', '結果頁');
    eq(h.game.getState(), 'RESULT', '狀態不變');
  });

  add('D-25', 'D 中斷處理', '煎蛋中從上一頁快取還原（pageshow persisted）視為中斷；一般 pageshow 不影響', function () {
    var h = harness();
    toFrying(h);
    eq(h.game.onPageShow(false), false, '一般 pageshow');
    eq(h.game.getState(), 'FRYING', '不影響');
    eq(h.game.onPageShow(true), true, '快取還原');
    eq(h.game.getState(), 'PAN_READY', '已取消');
    eq(h.cancelled[0].reason, 'bfcache', '原因');
  });

  add('D-26', 'D 中斷處理', '煎蛋中按「返回首頁」：取消當局回首頁（原因 leave，不顯示中斷提示）；起鍋動畫中按無效', function () {
    var h = harness();
    toFrying(h); h.clock.advance(3000);
    eq(h.game.leaveToHome(), true, '返回首頁');
    eq(h.game.getState(), 'IDLE', '首頁');
    eq(h.cancelled[0].reason, 'leave', '原因');
    eq(h.clock.pendingCount(), 0, '沒有殘留計時器');
    eq(h.game.getSettledCount(), 0, '沒有結果');
    var g = harness();
    toFrying(g); g.clock.advance(3000); g.game.serve('test');
    eq(g.game.leaveToHome(), false, '起鍋動畫中不能離開');
    eq(g.game.getState(), 'SERVING', '仍在起鍋');
  }, { s1: 'S1-11' });

  /* ---------------- 輔助守門（暫定值，D-04） ---------------- */
  add('D-30', 'D 輔助守門', '30 秒計時器遲到 2.5 秒（未超過 3 秒）：仍是正常自動起鍋 30.00，不標記異常', function () {
    var h = harness();
    toFrying(h); h.clock.jumpLate(30000 + 2500);
    eq(h.game.getState(), 'SERVING', '已起鍋');
    var d = h.settled[0].diag;
    eq(h.settled[0].result.display, '30.00', '成績');
    eq(d.lateUnexplained, false, '不應標記異常');
    eq(d.lateMs, 2500, '記錄的遲到毫秒');
  });

  add('D-31', 'D 輔助守門', '30 秒計時器遲到 8 秒、沒有隱藏事件也沒有時間差（前景卡頓）：預設仍算 30.00，並記錄 lateUnexplained；不當作中斷', function () {
    var h = harness();
    toFrying(h); h.clock.jumpLate(30000 + 8000);
    eq(h.game.getState(), 'SERVING', '預設不取消');
    eq(h.settled.length, 1, '有一份結果');
    eq(h.settled[0].result.display, '30.00', '成績');
    eq(h.settled[0].diag.lateUnexplained, true, '應記錄異常，供實機驗收時檢討');
    eq(h.cancelled.length, 0, '沒有取消');
  });

  add('D-32', 'D 輔助守門', '設定改成 lateOnlyAction = "cancel"（實驗用）：同樣情境會取消當局並回報 late', function () {
    var h = harness({ guard: { lateOnlyAction: 'cancel' } });
    toFrying(h); h.clock.jumpLate(30000 + 8000);
    eq(h.game.getState(), 'PAN_READY', '已取消');
    eq(h.cancelled[0].reason, 'late', '原因');
    eq(h.game.getSettledCount(), 0, '沒有結果');
    eq(h.clock.pendingCount(), 0, '沒有殘留計時器');
  });

  add('D-33', 'D 輔助守門', '系統時間與單調計時差 5 秒（裝置休眠／調時間）：按起鍋時視為中斷，沒有結果', function () {
    var h = harness();
    toFrying(h); h.clock.advance(4000);
    h.clock.skewWall(5000);
    eq(h.game.serve('test'), false, '起鍋被當作中斷');
    eq(h.game.getState(), 'PAN_READY', '回到空鍋');
    eq(h.cancelled[0].reason, 'clock-drift', '原因');
    eq(h.game.getSettledCount(), 0, '沒有結果');
    eq(h.clock.pendingCount(), 0, '沒有殘留計時器');
  });

  add('D-34', 'D 輔助守門', '時間差只有 1.5 秒（小於 2 秒）：不誤判，正常結算', function () {
    var h = harness();
    toFrying(h); h.clock.advance(4000); h.clock.skewWall(1500);
    eq(h.game.serve('test'), true, '正常起鍋');
    eq(h.game.getSettledCount(), 1, '有結果');
  });

  add('D-35', 'D 輔助守門', '休眠情境：單調計時暫停、系統時間照走，30 秒計時器醒來時遲到 → 以時間差判斷為中斷', function () {
    var h = harness();
    toFrying(h); h.clock.advance(2000);
    h.clock.skewWall(40000);                 /* 休眠 40 秒：系統時間走了，單調計時沒走 */
    h.clock.advance(28000);                  /* 醒來後單調計時補到 30 秒，計時器到期 */
    eq(h.game.getState(), 'PAN_READY', '已取消');
    eq(h.cancelled[0].reason, 'clock-drift', '原因');
    eq(h.game.getSettledCount(), 0, '沒有假的 30.00 結果');
  });

  add('D-36', 'D 輔助守門', '關閉輔助守門（enabled = false）：不做時間差與遲到判斷（只剩隱藏事件）', function () {
    var h = harness({ guard: { enabled: false } });
    toFrying(h); h.clock.advance(4000); h.clock.skewWall(60000);
    eq(h.game.serve('test'), true, '不檢查');
    eq(h.game.getSettledCount(), 1, '有結果');
  });

  /* ---------------- DEV 與正式共用判定 ---------------- */
  add('D-40', 'D DEV 一致性', 'DEV「直接指定秒數」與正式流程用同一套判定：多組毫秒值，兩邊的秒數、蛋款、誤差、種類完全相同', function () {
    var list = [0, 4, 5, 999, 1995, 1994, 9894, 9895, 9984, 9985, 9995, 9996, 10004, 10005, 10105, 10995, 12995, 19995, 29994, 29995, 29999, 30000, 31200, 50000], i, n = 0;
    for (i = 0; i < list.length; i++) {
      var ms = list[i];
      var real = harness();
      toFrying(real);
      if (ms >= 30000) { real.clock.advance(30000); }              /* 30 秒計時器自動起鍋 */
      else { real.clock.advance(ms); real.game.serve('test'); }
      var a = real.settled[0].result;
      if (ms >= 30000) {                                           /* 另一條路：計時器還沒執行，手動起鍋時已超過 30 秒 → 同樣是自動起鍋 */
        var real2 = harness(); toFrying(real2); real2.clock.jumpNoRun(ms); real2.game.serve('test');
        var a2 = real2.settled[0].result;
        eq(a2.cs, a.cs, ms + ' ms（手動時已逾時）的 cs'); eq(a2.kind, a.kind, ms + ' ms（手動時已逾時）的種類'); eq(a2.eggNo, a.eggNo, '蛋款');
      }

      var dev = harness();
      var out = dev.game.devSettle(ms, { skipAnimation: true });
      assert(out.ok, 'devSettle 應成功');
      var b = out.result;

      /* 超過 30 秒時正式流程固定為自動起鍋 30.00；DEV 指定 >= 30 秒也走同一條規則 */
      eq(b.cs, a.cs, ms + ' ms 的 cs'); eq(b.display, a.display, '顯示'); eq(b.eggNo, a.eggNo, '蛋款');
      eq(b.errorDisplay, a.errorDisplay, '誤差'); eq(b.kind, a.kind, '種類'); n++;
    }
    return n + ' 組毫秒值兩邊一致';
  }, { s1: 'S1-15' });

  add('D-41', 'D DEV 一致性', 'DEV「完整流程＋指定秒數」：走完整的下鍋、起鍋流程，但成績用指定秒數，其他規則不變', function () {
    var h = harness();
    h.game.setDevOverride(9895);
    toFrying(h); h.clock.advance(1234); h.game.serve('test');
    var r = h.settled[0].result;
    eq(r.display, '9.90', '指定 9.895 秒 → 9.90'); eq(r.eggNo, 6, '蛋款'); eq(r.errorDisplay, '0.10', '誤差');
    eq(h.settled[0].diag.devOverride, true, '標記為 DEV');
    eq(h.game.getDevOverride(), null, '用完即清除，下一局恢復正常');
  }, { s1: 'S1-15' });

  add('D-42', 'D DEV 一致性', '正在進行一局時，DEV 直接結算會被拒絕，不會打亂正在進行的那一局', function () {
    var h = harness();
    toFrying(h);
    var out = h.game.devSettle(9895);
    eq(out.ok, false, '應拒絕');
    eq(h.game.getState(), 'FRYING', '那一局不受影響');
    h.clock.advance(5000); h.game.serve('test');
    eq(h.settled[0].result.display, '5.00', '那一局的成績照常');
  });

  add('D-43', 'D DEV 一致性', 'S1-15 至 S1-19 與計畫書邊界表的輸入，經「文字 → 毫秒 → DEV 結算」得到預期結果', function () {
    var cases = [
      ['9.895', '9.90', 6, '0.10'], ['9.894', '9.89', 5, '0.11'], ['9.996', '10.00', 6, '0.00'],
      ['1.995', '2.00', 2, '8.00'], ['1.994', '1.99', 1, '8.01'], ['31.2', '30.00', 10, '20.00'],
      ['0', '0.00', 1, '10.00'], ['4.995', '5.00', 3, '5.00'], ['6.995', '7.00', 4, '3.00'], ['8.995', '9.00', 5, '1.00'],
      ['10.105', '10.11', 7, '0.11'], ['10.995', '11.00', 8, '1.00'], ['12.995', '13.00', 9, '3.00'], ['19.995', '20.00', 10, '10.00']
    ], i;
    for (i = 0; i < cases.length; i++) {
      var p = JC.rules.parseSecondsToMs(cases[i][0]);
      assert(p.ok, '輸入 ' + cases[i][0] + ' 應可解析');
      var h = harness();
      var r = h.game.devSettle(p.ms, { skipAnimation: true }).result;
      eq(r.display, cases[i][1], cases[i][0] + ' → 秒數'); eq(r.eggNo, cases[i][2], cases[i][0] + ' → 蛋款');
      eq(r.errorDisplay, cases[i][3], cases[i][0] + ' → 誤差');
    }
    return cases.length + ' 組輸入';
  }, { s1: 'S1-15' });


  /* ---------------- 隨機操作壓力測試 ---------------- */
  add('D-50', 'D 壓力測試', '隨機操作 2,000 組（每組最多 60 步：下鍋、起鍋、隱藏、快轉、時間凍結跳躍、返回、再煎、舊回呼、重複連按）：不變式全程成立', function () {
    var seed = 20261217;
    function rnd(n) { seed = (seed * 1664525 + 1013904223) % 4294967296; return Math.floor(seed / 4294967296 * n); }
    var seqs, step, h, ops, op, i, settledIds, cancelledIds, bad = 0, maxPending = 0, totalSettled = 0, totalCancelled = 0;
    var VALID = { IDLE: 1, PAN_READY: 1, FRYING: 1, SERVING: 1, RESULT: 1 };
    function check(label) {
      var st = h.game.getState(), p = h.clock.pendingCount();
      assert(VALID[st] === 1, label + '：未知狀態 ' + st);
      if (p > maxPending) { maxPending = p; }
      assert(p <= 2, label + '：計時器超過 2 個（' + p + '）');
      if (st === 'FRYING') { assert(p >= 1, label + '：煎蛋中卻沒有 30 秒計時器'); }
      if (st === 'IDLE' || st === 'PAN_READY' || st === 'RESULT') { eq(p, 0, label + '：' + st + ' 不應有殘留計時器'); }
    }
    for (seqs = 0; seqs < 2000; seqs++) {
      h = harness({ servingMs: [1, 250, 1100][rnd(3)] });
      settledIds = {}; cancelledIds = {};
      h.game.on('settled', function (info) {
        var id = info.diag.attempt;
        assert(!settledIds[id], '同一局結算了兩次：局 ' + id);
        assert(!cancelledIds[id], '已取消的局又被結算：局 ' + id);
        settledIds[id] = true; totalSettled++;
        var r = info.result;
        assert(r.cs >= 0 && r.cs <= 3000, 'cs 超出 0–3000：' + r.cs);
        if (r.kind === 'auto') { eq(r.cs, 3000, '自動起鍋必須是 30.00'); }
        assert(r.eggNo >= 1 && r.eggNo <= 10, '蛋款編號不正確');
      });
      h.game.on('cancelled', function () { cancelledIds[h.game.getAttempt() - 1] = true; totalCancelled++; });
      var steps = 1 + rnd(60), staleIds = [];
      for (step = 0; step < steps; step++) {
        op = rnd(13);
        staleIds.push(h.game.getAttempt());
        switch (op) {
          case 0: h.game.enterPan(); break;
          case 1: case 2: h.game.start('fuzz'); break;
          case 3: case 4: h.game.serve('fuzz'); break;
          case 5: h.game.onHidden('hidden'); break;
          case 6: h.clock.advance(rnd(3000)); break;
          case 7: h.clock.advance(rnd(40000)); break;
          case 8: h.clock.jumpNoRun(rnd(35000)); break;
          case 9: h.game.leaveToHome(); break;
          case 10: h.game.finishServing(); break;
          case 11: h.game._debug.autoStop(staleIds[rnd(staleIds.length)]); break;
          case 12: h.game.onPageShow(rnd(2) === 1); break;
        }
        check('序列 ' + seqs + ' 步 ' + step + ' 操作 ' + op);
      }
      h.clock.advance(120000);                               /* 最後讓所有計時器跑完 */
      check('序列 ' + seqs + ' 結尾');
      assert(h.game.getState() !== 'FRYING' && h.game.getState() !== 'SERVING', '序列 ' + seqs + ' 結尾仍卡在 ' + h.game.getState());
    }
    assert(totalSettled > 1000 && totalCancelled > 500, '隨機操作應涵蓋足夠的結算與取消（結算 ' + totalSettled + '、取消 ' + totalCancelled + '）');
    return '2,000 組序列：結算 ' + totalSettled + ' 次、取消 ' + totalCancelled + ' 次，不變式全程成立';
  }, { v11: 'V11-06,V11-08' });

  JC.loaded['dev/tests-game.js'] = true;
})(this);
