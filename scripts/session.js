/* ============================================================
   scripts/session.js —— 把「一局的結果」交給「個人紀錄」，且每一局只交一次
   - 聆聽 game.js 的 'settled'（結算）事件：每一局只在這裡提交一次到 storage（單次結算閘門的最後一道，階段 0 §3.4）。
     動畫完成、重新整理、重複進入結果頁、切換收藏頁、設定視窗……都不會再提交，因為提交只由「結算事件」觸發，
     而且以局編號登記，同一局編號第二次到達會被擋下。
   - 中斷、取消、尚未結算的挑戰根本不會有 'settled' 事件，所以不會有任何寫入（也不影響連續成功次數）。
   - 開發版測試結果（DEV 指定秒數）只能寫入「測試紀錄」；若測試紀錄模式沒有開啟，一律不提交、也不碰正式紀錄。
   - 結果頁只拿這裡產生的「結果單（sheet）」顯示，不會重算、不會再寫。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};

  JC.createSession = function (opts) {
    var game = opts.game, store = opts.store;
    var done = {};                 /* 局編號 → 結果單：已提交過的局 */
    var startEra = {};             /* 局編號 → 這一局「開始」時的重設世代（v0.2.1：結算時核對，世代變了就不入帳） */
    var last = null;
    var listeners = [];

    function on(fn) { listeners.push(fn); }
    function emit(sheet) {
      var i, l = listeners.slice();
      for (i = 0; i < l.length; i++) { try { l[i](sheet); } catch (e) { /* 畫面錯誤不能影響紀錄 */ } }
    }

    function isDevResult(diag) { return !!(diag && (diag.devOverride === true || diag.source === 'dev-direct')); }

    /* 一局開始（按下「下鍋！」之後）：先確認手上的世代是儲存裡最新的（別的分頁剛重設、通知還沒到的話，這一局就用新世代），再記下世代。
       這在計時起點之後才執行，不影響計時。 */
    game.on('frying-start', function (info) {
      if (!info) { return; }
      try { if (typeof store.sync === 'function') { store.sync({ silent: true }); } } catch (e) { /* 同步失敗不能影響遊戲 */ }
      startEra[String(info.attempt)] = store.getEra();
    });

    game.on('settled', function (info) {
      var result = info && info.result, diag = (info && info.diag) || {};
      if (!result) { return; }
      var attempt = diag.attempt;
      var key = String(attempt);
      if (done[key]) { return; }                                   /* 同一局只提交一次 */

      var sheet = { attempt: attempt, result: result, record: null, saved: false, blocked: '', error: '', dropped: '', era: store.getEra(), test: store.isTestMode() };
      if (isDevResult(diag) && !store.isTestMode()) {
        sheet.blocked = 'dev-not-test-mode';                       /* 測試結果不可寫入正式紀錄 */
      } else {
        try {
          var begun = startEra[key];
          var c = store.commitSettlement(result.cs, (typeof begun === 'number') ? { era: begun } : undefined);
          if (c.dropped) {                                          /* 這一局開始之後紀錄被重設過：不入帳（成績照常顯示） */
            sheet.dropped = c.dropped; sheet.era = store.getEra();
          } else {
            sheet.record = c.outcome; sheet.saved = !!c.saved; sheet.era = c.outcome.era;
          }
        } catch (e) {
          sheet.error = String((e && e.message) || e);               /* 計算失敗：遊戲照常顯示結果，只是這一局沒有紀錄 */
        }
      }
      delete startEra[key];
      done[key] = sheet; last = sheet;
      emit(sheet);
    });

    return {
      on: on,
      getLast: function () { return last; },
      getSheet: function (attempt) { return done[String(attempt)] || null; },
      committedCount: function () { var n = 0, k; for (k in done) { if (Object.prototype.hasOwnProperty.call(done, k) && done[k].record) { n++; } } return n; }
    };
  };

  JC.loaded['scripts/session.js'] = true;
})(this);
