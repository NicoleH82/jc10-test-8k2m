/* ============================================================
   scripts/game.js —— 一局遊戲的狀態流程（不碰畫面、不碰儲存）
   狀態：IDLE（不在遊戲中）→ PAN_READY（空鍋準備，不計時、不限等待時間）
         → FRYING（煎蛋中，計時）→ SERVING（已結算，起鍋動畫）→ RESULT（結果）
   v0.1.1 起：玩家按下「下鍋！」的那一瞬間，就記錄計時起點並進入 FRYING；
   入鍋動畫只是視覺回饋，動畫何時結束與計時完全無關（沒有「打蛋中」這個狀態，也沒有「落鍋」計時器）。
   重點規則（對應階段 0 決策 D-01～D-04 與 v0.1.1 規格修訂 REV-1）：
   1. 計時起點 = start() 被呼叫、讀取時鐘的那一刻；之後所有動畫、畫面與計時無關。
   2. 結算閘門：只有狀態是 FRYING 才能結算；第一個到達的觸發者（手動起鍋或 30 秒自動）
      先把狀態改成 SERVING 再計算，之後到達的都被擋下 → 一局只結算一次。
   3. 局編號：所有延遲回來的事件都帶著出發時的局編號，編號不符就忽略
      → 中斷後舊的計時器或動畫事件不會誤開新局。
   4. 結算（鎖定＋算成績）在「按下起鍋 / 滿 30 秒」的那一瞬間一次完成，
      後面的起鍋動畫只負責呈現結果。
   5. 手動起鍋時若實際經過時間已達 30,000 毫秒（自動起鍋計時器尚未執行），一律以自動起鍋處理。
   6. 中斷的主要依據是「頁面隱藏／離開」事件；時間差守門只是輔助（暫定值，見 config/site.js）。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};

  /* 真實時鐘：now = 單調高精度計時（performance.now），wallNow = 系統時間（只用來偵測休眠或調時間） */
  JC.createRealClock = function () {
    var perf = (root.performance && typeof root.performance.now === 'function') ? root.performance : null;
    var skew = 0;
    return {
      now: function () { return perf ? perf.now() : Date.now(); },
      wallNow: function () { return Date.now() + skew; },
      setTimeout: function (fn, ms) { return root.setTimeout(fn, ms); },
      clearTimeout: function (id) { root.clearTimeout(id); },
      usesPerformanceNow: !!perf,
      devSetSkew: function (ms) { skew = ms; },
      devGetSkew: function () { return skew; }
    };
  };

  JC.createGame = function (opts) {
    opts = opts || {};
    var clock = opts.clock;
    var rules = opts.rules || JC.rules;
    var getTiming = opts.getTiming || function () { return { servingMs: 1000 }; };
    var getGuard = opts.getGuard || function () { return { enabled: true, clockDriftMs: 2000, lateMs: 3000, lateOnlyAction: 'cap' }; };

    var state = 'IDLE';
    var attempt = 0;
    var startPerf = 0, startWall = 0;
    var timers = { auto: null, serving: null };
    var lastResult = null, lastDiag = null;
    var devOverrideMs = null;
    var settledCount = 0;
    var listeners = {};
    var log = [];

    /* ---------- 小工具 ---------- */
    function emit(name, info) {
      log.push({ t: clock.now(), name: name, info: info });
      if (log.length > 120) { log.shift(); }
      var list = listeners[name] || [], i;
      for (i = 0; i < list.length; i++) {
        try { list[i](info); } catch (err) { log.push({ t: clock.now(), name: 'listener-error', info: String(err && err.message || err) }); }
      }
    }
    function on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); }

    function clearTimers() {
      var k;
      for (k in timers) {
        if (Object.prototype.hasOwnProperty.call(timers, k) && timers[k] !== null) { clock.clearTimeout(timers[k]); timers[k] = null; }
      }
    }
    function setState(s) {
      var prev = state;
      state = s;
      emit('state', { state: s, prev: prev, attempt: attempt });
    }
    function ignored(what, extra) {
      var info = { what: what, state: state, attempt: attempt };
      var k;
      if (extra) { for (k in extra) { if (Object.prototype.hasOwnProperty.call(extra, k)) { info[k] = extra[k]; } } }
      emit('ignored', info);
      return false;
    }

    /* ---------- 進入空鍋、離開 ---------- */
    function enterPan() {
      if (state === 'FRYING' || state === 'SERVING') { return ignored('enterPan'); }
      if (state === 'PAN_READY') { return true; }          /* 連點「再煎一顆」：只算一次 */
      clearTimers();
      setState('PAN_READY');
      return true;
    }

    function leaveToHome() {
      if (state === 'FRYING') { cancelInternal('leave'); }
      if (state === 'SERVING') { return ignored('leaveToHome'); }
      if (state !== 'IDLE') { clearTimers(); setState('IDLE'); }
      return true;
    }

    /* ---------- 下鍋（開始計時） ----------
       玩家按下「下鍋！」的瞬間：同一個步驟內記下起算時間、改成煎蛋中、安排 30 秒上限。
       不等任何動畫；入鍋動畫只是視覺回饋，動畫結束事件不是計時起點。 */
    function start(source) {
      var t = clock.now();                                  /* 第一件事：讀取按下的時間（計時起點） */
      var w = clock.wallNow();
      if (state !== 'PAN_READY') { return ignored('start', { source: source }); }
      attempt += 1;
      var id = attempt;
      startPerf = t;
      startWall = w;
      timers.auto = clock.setTimeout(function () { timers.auto = null; autoStop(id); }, rules.MAX_MS);
      setState('FRYING');
      emit('frying-start', { attempt: id, source: source, startPerf: t });
      return true;
    }

    /* ---------- 起鍋（手動）／自動起鍋 ---------- */
    function serve(source) {
      var t = clock.now();                                  /* 第一件事：讀取時間 */
      if (state !== 'FRYING') { return ignored('serve', { source: source }); }
      /* 實際經過時間已達 30,000 毫秒（即使自動起鍋計時器還沒輪到執行）：一律以自動起鍋處理，
         成績固定 30.00、顯示自動起鍋提示。29.995～29.999 秒手動起鍋則只是四捨五入成 30.00，仍算手動。 */
      var kind = (t - startPerf >= rules.MAX_MS) ? 'auto' : 'manual';
      return settle(kind, t, source || 'unknown');
    }

    function autoStop(id) {
      var t = clock.now();
      if (state !== 'FRYING' || id !== attempt) { return ignored('autoStop', { id: id }); }
      return settle('auto', t, 'timer');
    }

    /* 結算：先上鎖（狀態改成 SERVING），再計算 */
    function settle(kind, t, source) {
      setState('SERVING');
      clearTimers();

      var guard = getGuard() || {};
      var elapsed = t - startPerf;
      var wallElapsed = clock.wallNow() - startWall;
      var drift = Math.abs(wallElapsed - elapsed);
      var late = (kind === 'auto') ? (elapsed - rules.MAX_MS) : 0;
      var diag = {
        attempt: attempt, kind: kind, source: source,
        elapsedMs: elapsed, wallElapsedMs: wallElapsed, driftMs: drift, lateMs: late,
        lateUnexplained: false, devOverride: false, pressedAfterLimit: (kind === 'auto' && source !== 'timer')
      };

      if (devOverrideMs !== null) {
        /* DEV「完整流程＋指定秒數」模式：用指定秒數代替實際經過時間，其餘走同一套程式 */
        elapsed = devOverrideMs;
        kind = (elapsed >= rules.MAX_MS) ? 'auto' : 'manual';
        diag.devOverride = true; diag.kind = kind; diag.elapsedMs = elapsed;
        devOverrideMs = null;
      } else if (guard.enabled) {
        /* 輔助守門（暫定值）：
           ① 單調計時與系統時間差距過大 → 裝置曾休眠或時間被調整 → 視為中斷
           ② 30 秒計時器遲到太久，但沒有任何其他證據（沒有隱藏事件、沒有時間差）
              → 依設定：'cap'＝當作前景延遲、成績固定 30.00（預設）；'cancel'＝視為中斷 */
        if (drift > guard.clockDriftMs) {
          diag.guard = 'clock-drift';
          cancelInternal('clock-drift', diag);
          return false;
        }
        if (kind === 'auto' && late > guard.lateMs) {
          diag.lateUnexplained = true;
          if (guard.lateOnlyAction === 'cancel') {
            diag.guard = 'late';
            cancelInternal('late', diag);
            return false;
          }
        }
      }
      return commit(kind, elapsed, diag, false);
    }

    /* 共用的「算成績並提交」：正式遊戲與 DEV 測試都走這裡 */
    function commit(kind, elapsedMs, diag, skipAnimation) {
      var result = rules.resultFromElapsedMs(elapsedMs, kind);
      lastResult = result;
      lastDiag = diag || {};
      settledCount += 1;
      if (state !== 'SERVING') { setState('SERVING'); }
      emit('settled', { result: result, diag: lastDiag, skipAnimation: !!skipAnimation });
      if (skipAnimation) {
        finishServing();
      } else {
        timers.serving = clock.setTimeout(function () { timers.serving = null; finishServing(); }, getTiming().servingMs);
      }
      return true;
    }

    function finishServing() {
      if (state !== 'SERVING') { return false; }
      if (timers.serving !== null) { clock.clearTimeout(timers.serving); timers.serving = null; }
      setState('RESULT');
      emit('result-ready', { result: lastResult });
      return true;
    }

    /* ---------- 中斷 ---------- */
    function cancelInternal(reason, diag) {
      clearTimers();
      attempt += 1;                                         /* 讓所有舊的延遲事件失效 */
      setState('PAN_READY');
      emit('cancelled', { reason: reason, diag: diag || null });
    }

    /* 頁面被隱藏／離開／凍結：尚未結算 → 取消當局；已結算 → 不取消，直接顯示結果 */
    function onHidden(reason) {
      emit('hidden', { reason: reason, state: state });
      if (state === 'FRYING') { cancelInternal(reason || 'hidden'); return 'cancelled'; }
      if (state === 'SERVING') { finishServing(); return 'finished'; }
      return 'none';
    }

    /* v0.2.1：另一個分頁重設了紀錄 → 取消本頁「煎蛋中」的這一局（回到空鍋，不結算）。
       只是把既有的取消流程開成對外入口；不在煎蛋中（空鍋、起鍋動畫、結果頁）時什麼也不做，回傳 false。 */
    function cancelRound(reason) {
      if (state !== 'FRYING') { return false; }
      cancelInternal(reason || 'cancel');
      return true;
    }

    /* 從瀏覽器「上一頁快取」還原的頁面：若當局還在進行，視為中斷 */
    function onPageShow(persisted) {
      if (persisted && state === 'FRYING') { cancelInternal('bfcache'); return true; }
      return false;
    }

    /* ---------- DEV 專用（正式版不會呼叫） ---------- */
    function devSettle(ms, options) {
      options = options || {};
      if (state === 'FRYING') {
        ignored('devSettle');
        return { ok: false, reason: '目前正在進行一局，請先完成或讓它中斷後再測試' };
      }
      clearTimers();
      attempt += 1;
      var kind = (ms >= rules.MAX_MS) ? 'auto' : 'manual';
      var diag = {
        attempt: attempt, kind: kind, source: 'dev-direct',
        elapsedMs: ms, wallElapsedMs: ms, driftMs: 0, lateMs: (kind === 'auto' ? ms - rules.MAX_MS : 0),
        lateUnexplained: false, devOverride: true
      };
      commit(kind, ms, diag, !!options.skipAnimation);
      return { ok: true, result: lastResult };
    }
    function setDevOverride(ms) { devOverrideMs = (typeof ms === 'number') ? ms : null; }

    return {
      on: on,
      cancelRound: cancelRound,
      getState: function () { return state; },
      getAttempt: function () { return attempt; },
      getLastResult: function () { return lastResult; },
      getLastDiag: function () { return lastDiag; },
      getLog: function () { return log.slice(); },
      getSettledCount: function () { return settledCount; },
      getDevOverride: function () { return devOverrideMs; },
      enterPan: enterPan, leaveToHome: leaveToHome,
      start: start, serve: serve,
      finishServing: finishServing,
      onHidden: onHidden, onPageShow: onPageShow,
      devSettle: devSettle, setDevOverride: setDevOverride,
      /* 測試專用：模擬「舊的延遲事件」誤觸發 */
      _debug: { autoStop: autoStop }
    };
  };

  JC.loaded['scripts/game.js'] = true;
})(this);
