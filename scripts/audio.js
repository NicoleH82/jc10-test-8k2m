/* ============================================================
   scripts/audio.js —— 音效播放器（只負責「播放」，不碰計時、不碰結算、不碰儲存）
   三種音效（config/assets.js 的 sounds）：
     crack（下鍋）按下「下鍋」播一次；fry（煎蛋）煎蛋期間循環；serve（起鍋）按下「起鍋」或 30 秒自動起鍋時播一次。沒有背景音樂。
   ------------------------------------------------------------
   【最重要的原則】音效只是回饋，絕不影響成績：
   - 計時起點由 game.js 在按下的第一步就讀好；這個檔案「之後」才被呼叫，而且不等任何東西：
     不等檔案載入、不等解碼、不等 play() 的 Promise。呼叫 play() 之後立刻返回。
   - 播放被拒絕、檔案載入失敗、瀏覽器沒有 Audio，一律「安靜」處理（不丟錯、不產生沒處理的 Promise 錯誤），遊戲照常進行。
   - 這裡沒有任何計時器：沒有任何東西會因為音效而延遲、也沒有任何東西會在第 10 秒發出特別的聲音。
   【播放規則】
   - 第一次使用者操作之前不會播放任何聲音，也不會下載音檔：進入空鍋準備畫面時才開始準備（prepare）。
   - 按下「下鍋」：嘗試立刻播放一次 crack 與 fry（循環）。fry 每一局從音檔裡的隨機位置開始，避免玩家記住固定的聲響節奏。
   - 按下「起鍋」／自動起鍋：立刻停止 fry 與 crack，再播一次 serve。
   - 取消（頁面隱藏、離開、重設造成的取消、結算被守門攔下）：全部停止，並讓還沒回來的播放要求失效。
   - 關閉音效：全部停止。煎蛋途中重新開啟：只恢復 fry 循環；不補播已經發生過的 crack，結果頁也不會補播 serve。
   - 局編號（token）：每個延遲回來的 play() 結果都會核對「是不是還屬於同一局、同一次世代」，不是就立刻停掉，舊的聲音不會突然響起。
   【瀏覽器限制（尚待實機驗證）】
   - 手機瀏覽器要求「使用者操作」才能發聲。若在按下的當下被拒絕（NotAllowedError），會記下來，
     在手勢結束（pointerup／click／touchend／keyup）時補播：fry（煎蛋聲）、crack（只在按下後 0.7 秒內）、serve（只在起鍋後 1.2 秒內）。
     補播成功就不再補；若補播又被拒絕，下一個手勢事件會再試一次（各瀏覽器認可的「使用者操作」事件不同，所以一次點擊最多多試 3 次），不會形成無限迴圈，也不會產生未處理的錯誤。
   - iPhone／iPad Safari 不接受網頁設定音量（audio.volume 無效），一律用手機本身的音量。
   - 為什麼不用 Web Audio：直接雙擊 index.html（file://）時，瀏覽器不允許讀取本機音檔去解碼，Web Audio 無法使用；
     HTMLAudio 在 file:// 與 HTTPS 都能用，所以統一用 HTMLAudio。循環接點是否有空隙，要靠實機試聽，不宣稱所有裝置都無縫。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};

  var NAMES = ['crack', 'fry', 'serve'];
  var CRACK_RETRY_MS = 700;       /* 被拒絕後，crack 只在按下後這段時間內補播 */
  var SERVE_RETRY_MS = 1200;      /* 被拒絕後，serve 只在起鍋後這段時間內補播（起鍋聲很短，太晚補播就沒有意義） */

  JC.createAudioPlayer = function (opts) {
    opts = opts || {};
    var cfg = opts.config || (JC.config && JC.config.assets && JC.config.assets.sounds) || {};
    var now = opts.now || function () { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); };
    var rand = opts.random || Math.random;
    var factory = opts.createAudio || function (src) {
      if (typeof root.Audio !== 'function') { return null; }
      var a = new root.Audio();
      a.src = src;
      return a;
    };

    var enabled = (opts.enabled !== false);
    var els = {};                 /* name → audio 物件；null＝建立失敗（之後安靜略過） */
    var failed = {};              /* name → true：載入失敗 */
    var prepared = false;
    var roundToken = null;        /* 目前這一局（煎蛋中）的局編號；null＝沒有進行中的一局 */
    var frying = false;
    var gen = 0;                  /* 世代：每次停止／換局都加一，舊的播放結果看到世代不同就自行停掉 */
    var startedAt = 0;
    var need = { crack: false, fry: false, serve: false };      /* 被「需要使用者操作」拒絕，等同一次手勢結束時補播 */
    var lastGen = {};             /* name → 最近一次對這個音效呼叫 play() 時的世代（同一個 audio 元素會在不同局重複使用，舊的結果不可以去停新的一局） */
    var serveAt = 0;
    var stats = { plays: { crack: 0, fry: 0, serve: 0 }, rejected: 0, stale: 0, errors: 0 };

    function vol(name) { return JC.soundVolume ? JC.soundVolume(name) : 0.6; }

    function ensure(name) {
      if (Object.prototype.hasOwnProperty.call(els, name)) { return els[name]; }
      var c = cfg[name], el = null;
      if (!c || typeof c.src !== 'string' || !c.src) { els[name] = null; return null; }
      try {
        el = factory(c.src);
        if (el) {
          try { el.preload = 'auto'; } catch (e1) { /* ignore */ }
          try { el.loop = !!c.loop; } catch (e2) { /* ignore */ }
          try { el.volume = vol(name); } catch (e3) { /* 有些瀏覽器不允許設定音量 */ }
          if (typeof el.addEventListener === 'function') {
            el.addEventListener('error', function () { failed[name] = true; stats.errors++; });
          }
        }
      } catch (e) { el = null; }
      els[name] = el;
      return el;
    }

    function halt(name) {
      var el = els[name];
      if (!el) { return; }
      try { if (typeof el.pause === 'function') { el.pause(); } } catch (e) { /* ignore */ }
      try { el.currentTime = 0; } catch (e2) { /* 尚未載入時設定可能丟錯，沒關係 */ }
    }
    function haltAll() { var i; for (i = 0; i < NAMES.length; i++) { halt(NAMES[i]); } }

    /* 準備：進入空鍋準備畫面（或在煎蛋畫面開啟音效）時才呼叫；建立元素並開始載入 */
    function prepare() {
      if (!enabled) { return false; }
      var i, el;
      for (i = 0; i < NAMES.length; i++) {
        el = ensure(NAMES[i]);
        if (el && !prepared && typeof el.load === 'function') { try { el.load(); } catch (e) { /* ignore */ } }
      }
      prepared = true;
      return true;
    }

    /* 播放一個音效。呼叫後立刻返回（不等 Promise）；Promise 回來時核對世代與條件，不符就停掉。 */
    function play(name, validate) {
      var el = ensure(name), myGen = gen, p;
      if (!el || failed[name]) { return false; }
      try {
        try { el.volume = vol(name); } catch (e0) { /* ignore */ }
        lastGen[name] = myGen;
        p = el.play();
        stats.plays[name]++;
        if (p && typeof p.then === 'function') {
          p.then(function () {
            /* 回來時這一局已經結束：不要突然響起。但如果之後又有新的一局對同一個音效呼叫了 play()，就不能去停它（元素是共用的） */
            if (myGen !== gen || (validate && !validate())) { stats.stale++; if (lastGen[name] === myGen) { halt(name); } }
          }, function (err) {
            stats.rejected++;
            if (err && err.name === 'NotAllowedError' && myGen === gen) { need[name] = true; }
          });
        }
      } catch (e) {
        stats.errors++;
        if (e && e.name === 'NotAllowedError') { need[name] = true; }
        return false;
      }
      return true;
    }

    function stillFrying(token) { return function () { return enabled && frying && roundToken === token; }; }

    function playLoop(token) {
      var el = ensure('fry');
      if (!el) { return false; }
      try {
        el.loop = true;
        /* 每一局從隨機位置開始；還不知道長度（尚未載入）就從頭 */
        if (typeof el.duration === 'number' && isFinite(el.duration) && el.duration > 1) { el.currentTime = rand() * (el.duration - 0.25); }
        else { el.currentTime = 0; }
      } catch (e) { /* 不能設定起點就從目前位置播 */ }
      return play('fry', stillFrying(token));
    }

    /* 下鍋：計時已經由 game.js 開始之後才呼叫 */
    function startRound(token) {
      gen++;
      haltAll();
      need.crack = false; need.fry = false; need.serve = false;
      roundToken = token; frying = true; startedAt = now();
      if (!enabled) { return false; }
      prepare();
      play('crack', stillFrying(token));
      playLoop(token);
      return true;
    }

    /* 起鍋（手動或自動）：立刻停止煎蛋聲，播一次起鍋聲。沒有進行中的一局（例如開發測試的直接結算）就什麼都不做 */
    function serve(token) {
      if (!frying || roundToken !== token) { return false; }
      gen++;
      halt('fry'); halt('crack');
      frying = false; roundToken = null; need.crack = false; need.fry = false; need.serve = false;
      if (!enabled) { return false; }
      serveAt = now();
      halt('serve');                                                       /* 從頭播（上一局的起鍋聲可能還沒播完） */
      return play('serve', null);
    }

    /* 取消／中斷／離開／頁面隱藏／重設：全部停止，這一局結束，所有延遲回來的播放結果失效 */
    function stopAll() {
      gen++;
      haltAll();
      frying = false; roundToken = null; need.crack = false; need.fry = false; need.serve = false;
    }

    /* 音效開關改變 */
    function setEnabled(on) {
      on = !!on;
      if (on === enabled) { return; }
      enabled = on;
      if (!enabled) { gen++; haltAll(); need.crack = false; need.fry = false; need.serve = false; return; }
      /* 只有「煎蛋途中」重新開啟才需要馬上準備並恢復循環（不補播 crack；結果頁也不補播 serve）；
         在首頁、設定裡打開音效，要等到進入空鍋準備畫面才開始載入音檔 */
      if (frying && roundToken !== null) { prepare(); playLoop(roundToken); }
    }

    /* 同一次手勢結束時，補播被「需要使用者操作」拒絕的聲音 */
    function onGestureEnd() {
      if (!enabled) { return; }
      if (need.serve) { need.serve = false; if (now() - serveAt <= SERVE_RETRY_MS) { halt('serve'); play('serve', null); } }
      if (!frying || roundToken === null) { return; }
      if (need.fry) { need.fry = false; playLoop(roundToken); }
      if (need.crack) { need.crack = false; if (now() - startedAt <= CRACK_RETRY_MS) { play('crack', stillFrying(roundToken)); } }
    }

    return {
      prepare: prepare, startRound: startRound, serve: serve, stopAll: stopAll, setEnabled: setEnabled, onGestureEnd: onGestureEnd,
      clearFailures: function () { failed = {}; },                          /* DEV：模擬缺檔之後還原用 */
      isEnabled: function () { return enabled; },
      isFrying: function () { return frying; },
      getDebug: function () {
        return { enabled: enabled, frying: frying, roundToken: roundToken, gen: gen, prepared: prepared, failed: JSON.parse(JSON.stringify(failed)),
                 need: { crack: need.crack, fry: need.fry, serve: need.serve }, stats: JSON.parse(JSON.stringify(stats)),
                 created: NAMES.filter(function (n) { return !!els[n]; }) };
      },
      _els: els
    };
  };

  /* 接線：把音效跟著遊戲狀態、偏好與頁面可見度。所有操作都只是「回應事件」，不改變任何遊戲行為。
     要在 ui.start() 之前呼叫，這樣下鍋的當下，音效是第一個被通知的（但計時已經在 game.start 的第一步記下）。 */
  JC.wireAudio = function (o) {
    var game = o.game, store = o.store, audio = o.audio, doc = o.doc || root.document, win = o.win || root, i;

    game.on('state', function (info) {
      if (!info) { return; }
      if (info.state === 'FRYING') { audio.startRound(info.attempt); }
      else if (info.state === 'SERVING') { audio.serve(info.attempt); }
      else if (info.state === 'PAN_READY') { audio.stopAll(); audio.prepare(); }
      else if (info.state === 'IDLE') { audio.stopAll(); }
    });
    game.on('cancelled', function () { audio.stopAll(); });

    if (store && typeof store.subscribe === 'function') {
      store.subscribe(function (info) {
        if (info && info.kind === 'prefs') { audio.setEnabled(store.getPrefs().sound); }
      });
    }

    /* 頁面隱藏或離開：停止所有聲音（遊戲本身的中斷由 main.js 的既有事件處理） */
    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'hidden') { audio.stopAll(); } });
      var ev = ['pointerup', 'click', 'touchend', 'keyup'];
      for (i = 0; i < ev.length; i++) { doc.addEventListener(ev[i], function () { audio.onGestureEnd(); }, true); }
    }
    if (win && typeof win.addEventListener === 'function') {
      win.addEventListener('pagehide', function () { audio.stopAll(); });
    }
  };

  JC.loaded['scripts/audio.js'] = true;
})(this);
