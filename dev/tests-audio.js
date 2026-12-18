/* ============================================================
   dev/tests-audio.js —— 音效播放器測試（僅開發版；Stage 3C 新增）
   用「假的 Audio 元素」與「假的 play() 結果」測試正式的 scripts/audio.js 與 scripts/game.js 的接線。
   假的 play() 結果可以是：立刻成功、被瀏覽器拒絕（NotAllowedError）、永遠不回來（pending，之後手動放行）、同步丟錯。
   假結果是自訂的 thenable，會記錄「有沒有人接住失敗的情況」：沒有接住，等同真正的瀏覽器會出現「未處理的 Promise 錯誤」。
   重點：音效只是回饋，無論它多慢、多失敗，成績都和沒有音效時完全相同。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};
  var K = JC.tests, add = K.add, assert = K.assert, eq = K.eq;
  var V = 'H3';      /* Stage 3C 指令第六、八節（音效）的測試標籤 */

  /* ---------- 假 Audio 與假的 play() 結果 ---------- */
  function Env(opts) {
    opts = opts || {};
    var e = this;
    e.mode = opts.mode || 'resolve';          /* resolve | reject | abort | pending | throw */
    e.made = [];                              /* 所有建立過的假元素 */
    e.unhandled = 0;                          /* 失敗的 play() 結果沒有人接住的次數 */
    e.pendings = [];                          /* pending 模式下，等待手動放行的結果 */
    e.duration = (opts.duration === undefined) ? NaN : opts.duration;
    e.factory = function (src) {
      if (opts.noAudio) { return null; }
      if (opts.factoryThrows) { throw new Error('此瀏覽器沒有 Audio'); }
      var el = {
        src: src, volume: 1, loop: false, currentTime: 0, duration: e.duration, preload: '', paused: true,
        plays: 0, pauses: 0, loads: 0, errorHandlers: [], playLog: [], name: src.replace(/^.*\//, '').replace(/\..*$/, ''),
        addEventListener: function (t, fn) { if (t === 'error') { el.errorHandlers.push(fn); } },
        load: function () { el.loads++; },
        pause: function () { el.pauses++; el.paused = true; },
        play: function () {
          el.plays++; el.paused = false;
          el.playLog.push({ t: el.currentTime, mode: e.mode, volume: el.volume, loop: el.loop });
          return e.result(el);
        },
        fail: function () { var i; for (i = 0; i < el.errorHandlers.length; i++) { el.errorHandlers[i]({}); } }
      };
      e.made.push(el);
      return el;
    };
    e.result = function (el) {
      var mode = e.mode, handled = false, err;
      if (mode === 'throw') { err = new Error('同步失敗'); err.name = 'NotAllowedError'; throw err; }
      var th = {
        then: function (ok, bad) {
          if (typeof bad === 'function') { handled = true; }
          if (mode === 'resolve') { Promise.resolve().then(function () { ok(); }); }
          else if (mode === 'reject' || mode === 'abort') {
            err = new Error(mode === 'reject' ? '需要使用者操作' : '被中斷'); err.name = (mode === 'reject') ? 'NotAllowedError' : 'AbortError';
            Promise.resolve().then(function () { if (typeof bad === 'function') { bad(err); } else { e.unhandled++; } });
          } else { e.pendings.push({ el: el, ok: ok, bad: bad, handled: typeof bad === 'function' }); }
          return th;
        }
      };
      return th;
    };
    e.el = function (name) { var i; for (i = 0; i < e.made.length; i++) { if (e.made[i].name === name) { return e.made[i]; } } return null; };
    e.total = function () { var n = 0, i; for (i = 0; i < e.made.length; i++) { n += e.made[i].plays; } return n; };
    e.release = function () { var p = e.pendings.splice(0, e.pendings.length), i; for (i = 0; i < p.length; i++) { p[i].ok(); } return p.length; };
  }
  function flush() { return Promise.resolve().then(function () {}).then(function () {}).then(function () {}); }

  /* 接線：真的 game（假時鐘）＋真的 store（假儲存）＋真的 audio 播放器＋假的 document */
  function rig(o) {
    o = o || {};
    var clock = JC.createFakeClock(), site = JC.config.site;
    var game = JC.createGame({
      clock: clock, rules: JC.rules,
      getTiming: function () { return { servingMs: site.timing.servingMs }; },
      getGuard: function () { return { enabled: site.guard.enabled, clockDriftMs: site.guard.clockDriftMs, lateMs: site.guard.lateMs, lateOnlyAction: site.guard.lateOnlyAction }; }
    });
    var fs = JC.createFakeStorage();
    var store = JC.createStore({ backend: fs, writerId: 'AU' });
    if (o.sound === false) { store.setPrefs({ sound: false }); }
    var env = new Env(o.env);
    var audio = JC.createAudioPlayer({ enabled: store.getPrefs().sound, now: clock.now, random: o.random || function () { return 0.5; }, createAudio: env.factory });
    var handlers = {};
    var doc = {
      visibilityState: 'visible',
      addEventListener: function (t, fn) { (handlers[t] = handlers[t] || []).push(fn); }
    };
    var winH = {};
    var win = { addEventListener: function (t, fn) { (winH[t] = winH[t] || []).push(fn); } };
    JC.wireAudio({ game: game, store: store, audio: audio, doc: doc, win: win });
    var r = { clock: clock, game: game, store: store, audio: audio, env: env, doc: doc, fs: fs, settled: [], cancelled: [] };
    game.on('settled', function (i) { r.settled.push(i); });
    game.on('cancelled', function (i) { r.cancelled.push(i); });
    r.fire = function (type) { var l = handlers[type] || [], i; for (i = 0; i < l.length; i++) { l[i]({ type: type }); } };
    r.firePageHide = function () { var l = winH.pagehide || [], i; for (i = 0; i < l.length; i++) { l[i]({}); } };
    /* 與 scripts/main.js 相同的中斷接線（遊戲本身的中斷判定） */
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'hidden') { game.onHidden('hidden'); } });
    r.hide = function () { doc.visibilityState = 'hidden'; r.fire('visibilitychange'); };
    r.show = function () { doc.visibilityState = 'visible'; r.fire('visibilitychange'); };
    r.toFry = function () { game.enterPan(); game.start('test'); eq(game.getState(), 'FRYING', '進入煎蛋中'); };
    r.sound = function (n) { var el = env.el(n); return el ? el.plays : 0; };
    return r;
  }
  function paused(el) { return el.paused === true; }

  /* ---------------- A 組：設定與基本規則 ---------------- */
  add('A-01', 'A 音效', '音效設定集中在 config/assets.js：三個檔案路徑、音量 crack 0.65／fry 0.55／serve 0.65；只有煎蛋聲循環；沒有背景音樂；路徑的檔案存在', function (ctx) {
    var s = JC.config.assets.sounds, keys = Object.keys(s).sort();
    eq(JSON.stringify(keys), JSON.stringify(['crack', 'fry', 'serve']), '只有三種音效（沒有背景音樂或其他聲音）');
    eq(s.crack.src, 'assets/sounds/egg-crack.mp3'); eq(s.fry.src, 'assets/sounds/frying-loop.wav'); eq(s.serve.src, 'assets/sounds/egg-serve.mp3');
    eq(JC.soundVolume('crack'), 0.65); eq(JC.soundVolume('fry'), 0.55); eq(JC.soundVolume('serve'), 0.65);
    eq(s.fry.loop, true, '煎蛋聲循環（優先使用 WAV）'); eq(s.crack.loop, false); eq(s.serve.loop, false);
    assert(/\.wav$/.test(s.fry.src), '循環音檔用 WAV（MP3 的編碼可能在接點留下空隙）');
    eq(JC.soundSrc('crack'), s.crack.src); eq(JC.soundSrc('nope'), '');
    var saved = s.fry.volume; s.fry.volume = 5; eq(JC.soundVolume('fry'), 0.6, '不合理的音量退回預設 0.6'); s.fry.volume = saved;
    if (typeof ctx.checkAsset === 'function') {
      return Promise.all(['crack', 'fry', 'serve'].map(function (k) { return ctx.checkAsset(s[k].src); })).then(function (all) {
        assert(all[0] && all[1] && all[2], '三個音檔都應存在：' + all.join(','));
      });
    }
  }, { v30: V });

  add('A-02', 'A 音效', '第一次載入與進入空鍋前，不會有任何聲音、也不會建立或下載音檔；進入空鍋準備畫面才開始準備（只載入，不播放）', function () {
    var r = rig();
    eq(r.env.made.length, 0, '還沒進入遊戲：沒有建立任何音檔元素');
    eq(r.env.total(), 0);
    r.game.enterPan();
    eq(r.env.made.length, 3, '進入空鍋：開始準備三個音檔');
    assert(r.env.made.every(function (e) { return e.loads === 1; }), '每個音檔都開始載入');
    eq(r.env.total(), 0, '準備只是載入，不播放任何聲音');
    r.game.leaveToHome(); r.game.enterPan();
    eq(r.env.made.length, 3, '重複進入不會重複建立'); eq(r.env.total(), 0);
  }, { v30: V });

  add('A-03', 'A 音效', '按下「下鍋」：立刻嘗試各播放一次——下鍋聲（不循環、音量 0.65）與煎蛋聲（循環、音量 0.55）；起鍋聲不播', function () {
    var r = rig(); r.toFry();
    eq(r.sound('egg-crack'), 1); eq(r.sound('frying-loop'), 1); eq(r.sound('egg-serve'), 0);
    var c = r.env.el('egg-crack'), f = r.env.el('frying-loop');
    eq(c.volume, 0.65); eq(c.loop, false); eq(f.volume, 0.55); eq(f.loop, true);
    eq(r.audio.getDebug().frying, true);
  }, { v30: V });

  add('A-04', 'A 音效', '音效再慢、被拒絕、同步丟錯、檔案缺失都不改變成績：四種情況（以及沒有音效）下，9.50 秒、10.00 秒、30 秒自動起鍋的結果完全相同', function () {
    function play(mode, noAudio, ms, expectKind) {
      var r = rig({ env: { mode: mode, noAudio: noAudio } });
      r.toFry();
      if (ms >= 30000) { r.clock.advance(30000); } else { r.clock.advance(ms); r.game.serve('test'); }
      var s = r.settled[0].result;
      return s.display + '|' + s.eggNo + '|' + s.kind + '|' + s.errorDisplay;
    }
    [[9500, '9.50'], [10000, '10.00'], [30000, '30.00'], [0, '0.00'], [9895, '9.90']].forEach(function (c) {
      var base = play('resolve', true, c[0]);
      ['resolve', 'reject', 'abort', 'pending', 'throw'].forEach(function (m) { eq(play(m, false, c[0]), base, '音效模式 ' + m + '、' + c[0] + ' ms'); });
      assert(base.indexOf(c[1]) === 0, '成績應是 ' + c[1] + '：' + base);
    });
  }, { v30: V });

  add('A-05', 'A 音效', '下鍋「不等」音效：play() 的結果永遠不回來（pending）時，按下的當下仍立即進入煎蛋中、計時起點就是按下的時間；10 秒後起鍋 = 10.00', function () {
    var r = rig({ env: { mode: 'pending' } });
    r.clock.advance(1234);
    r.game.enterPan(); var t0 = r.clock.now(); r.game.start('test');
    eq(r.game.getState(), 'FRYING', '按下當下就是煎蛋中，沒有等音效');
    eq(r.clock.pendingCount(), 1, '只有 30 秒自動起鍋一個計時器：音效沒有建立任何計時器');
    r.clock.advance(10000); r.game.serve('test');
    var s = r.settled[0].result; eq(s.display, '10.00'); eq(s.eggNo, 6); eq(t0, 1234);
    eq(r.env.pendings.length >= 2, true, '下鍋聲與煎蛋聲的播放結果都還在等');
  }, { v30: V });

  add('A-06', 'A 音效', '瀏覽器拒絕自動播放（NotAllowedError）：不丟錯、失敗有被接住（不會出現未處理的 Promise 錯誤）；同一次手勢結束時補播煎蛋聲；下鍋聲只在 0.7 秒內補播', function () {
    var r = rig({ env: { mode: 'reject' } });
    r.toFry();
    return flush().then(function () {
      eq(r.env.unhandled, 0, '拒絕有被接住');
      var d = r.audio.getDebug(); eq(d.need.fry, true); eq(d.need.crack, true); eq(d.stats.rejected, 2);
      r.env.mode = 'resolve'; r.clock.advance(300); r.fire('pointerup');
      eq(r.sound('frying-loop'), 2, '手勢結束補播煎蛋聲一次'); eq(r.sound('egg-crack'), 2, '0.3 秒內補播下鍋聲');
      r.fire('click'); eq(r.sound('frying-loop'), 2, '補播只有一次，不會每次手勢都補播');
      var r2 = rig({ env: { mode: 'reject' } }); r2.toFry();
      return flush().then(function () {
        r2.env.mode = 'resolve'; r2.clock.advance(800); r2.fire('pointerup');
        eq(r2.sound('frying-loop'), 2, '煎蛋聲照樣補播'); eq(r2.sound('egg-crack'), 1, '超過 0.7 秒就不補播下鍋聲（聲音已經對不上動作）');
      });
    });
  }, { v30: V });

  add('A-07', 'A 音效', '其他失敗（被中斷 AbortError、不支援）與同步丟錯：安靜略過、不補播、不丟錯，遊戲照常進行', function () {
    var r = rig({ env: { mode: 'abort' } }); r.toFry();
    return flush().then(function () {
      eq(r.env.unhandled, 0); eq(r.audio.getDebug().need.fry, false, '非「需要使用者操作」的失敗不補播');
      r.fire('pointerup'); eq(r.sound('frying-loop'), 1);
      var q = rig({ env: { mode: 'throw' } });
      q.toFry(); eq(q.game.getState(), 'FRYING', '同步丟錯也不影響遊戲');
      q.clock.advance(5000); q.game.serve('test'); eq(q.game.getState(), 'SERVING'); eq(q.settled.length, 1);
      assert(q.audio.getDebug().stats.errors >= 2, '錯誤被記下來（只在偵錯資訊），沒有往外丟');
    });
  }, { v30: V });

  add('A-08', 'A 音效', '按下「起鍋」：先停煎蛋聲與下鍋聲（歸零），再播一次起鍋聲（音量 0.65）；只播一次', function () {
    var r = rig(); r.toFry(); r.clock.advance(4000);
    var f = r.env.el('frying-loop'), c = r.env.el('egg-crack'), p0 = f.pauses;
    r.game.serve('test');
    assert(f.pauses > p0 && f.paused && f.currentTime === 0, '煎蛋聲已停止並歸零');
    assert(c.paused, '下鍋聲也停止'); eq(r.sound('egg-serve'), 1); eq(r.env.el('egg-serve').volume, 0.65);
    eq(r.audio.getDebug().frying, false);
    r.clock.advance(JC.config.site.timing.servingMs); eq(r.game.getState(), 'RESULT'); eq(r.sound('egg-serve'), 1, '進入結果頁不會再播一次');
  }, { v30: V });

  add('A-09', 'A 音效', '極快起鍋（下鍋後立刻起鍋）：下鍋聲與煎蛋聲之後才回來的播放結果會被立刻停掉，起鍋聲不受影響；不會有舊聲音突然響起', function () {
    var r = rig({ env: { mode: 'pending' } }); r.toFry(); r.game.serve('test');
    var c = r.env.el('egg-crack'), f = r.env.el('frying-loop'), s = r.env.el('egg-serve');
    eq(r.sound('egg-serve'), 1);
    var pc = c.pauses, pf = f.pauses, ps = s.pauses;
    r.env.release();
    return flush().then(function () {
      assert(c.pauses > pc, '遲到的下鍋聲被停掉'); assert(f.pauses > pf, '遲到的煎蛋聲被停掉'); eq(s.pauses, ps, '起鍋聲不受影響');
      eq(r.settled[0].result.display, '0.00');
    });
  }, { v30: V });

  add('A-10', 'A 音效', '30 秒自動起鍋：停煎蛋聲、播一次起鍋聲；成績仍是 30.00', function () {
    var r = rig(); r.toFry(); r.clock.advance(30000);
    eq(r.game.getState(), 'SERVING'); eq(r.settled[0].result.kind, 'auto'); eq(r.settled[0].result.display, '30.00');
    assert(r.env.el('frying-loop').paused, '煎蛋聲已停止'); eq(r.sound('egg-serve'), 1);
    r.clock.advance(5000); eq(r.sound('egg-serve'), 1, '之後不再播放');
  }, { v30: V });

  add('A-11', 'A 音效', '切換分頁／頁面隱藏／離開頁面：所有聲音立刻停止、這一局被取消、不播起鍋聲；之後回來的舊播放結果不會突然響起；下一局正常播放', function () {
    var r = rig({ env: { mode: 'pending' } }); r.toFry(); r.clock.advance(3000);
    var f = r.env.el('frying-loop'), c = r.env.el('egg-crack'), p0 = f.pauses;
    r.hide();
    eq(r.game.getState(), 'PAN_READY', '遊戲本身取消了這一局（既有行為）'); eq(r.cancelled.length, 1);
    assert(f.pauses > p0 && f.paused && c.paused, '聲音已停止'); eq(r.sound('egg-serve'), 0, '取消不播起鍋聲');
    var pf = f.pauses; r.env.release();
    return flush().then(function () {
      assert(f.pauses > pf, '遲到回來的播放被停掉');
      r.show(); r.env.mode = 'resolve'; r.game.start('test');
      eq(r.sound('frying-loop'), 2, '下一局正常播放'); eq(f.paused, false);
      r.firePageHide(); assert(f.paused, 'pagehide 也會停止所有聲音');
    });
  }, { v30: V });

  add('A-12', 'A 音效', '另一個分頁重設紀錄造成的取消（reason: reset）：所有聲音立刻停止，不播起鍋聲', function () {
    var r = rig(); r.toFry(); r.clock.advance(2000);
    r.game.cancelRound('reset');
    eq(r.game.getState(), 'PAN_READY'); assert(r.env.el('frying-loop').paused && r.env.el('egg-crack').paused); eq(r.sound('egg-serve'), 0);
    eq(r.audio.getDebug().frying, false);
  }, { v30: V });

  add('A-13', 'A 音效', '自己按「返回首頁」離開準備畫面、或煎蛋被取消後回首頁：沒有任何聲音殘留', function () {
    var r = rig(); r.toFry(); r.clock.advance(1500); r.game.leaveToHome();
    eq(r.game.getState(), 'IDLE'); assert(r.env.el('frying-loop').paused); eq(r.sound('egg-serve'), 0); eq(r.audio.getDebug().frying, false);
  }, { v30: V });

  /* ---------------- 音效開關 ---------------- */
  add('A-14', 'A 音效', '音效關閉：下鍋、起鍋、30 秒自動起鍋都不播放任何聲音（也不建立音檔元素）；成績不變；偏好存在、重開仍是關', function () {
    var r = rig({ sound: false }); r.toFry(); r.clock.advance(9000); r.game.serve('test');
    eq(r.env.total(), 0); eq(r.env.made.length, 0, '關閉時不下載音檔'); eq(r.settled[0].result.display, '9.00');
    var q = rig({ sound: false }); q.toFry(); q.clock.advance(30000); eq(q.env.total(), 0); eq(q.settled[0].result.display, '30.00');
    var again = JC.createStore({ backend: r.fs, writerId: 'AU2' }); eq(again.getPrefs().sound, false);
  }, { v30: V });

  add('A-15', 'A 音效', '煎蛋途中關閉音效：煎蛋聲立刻停止；之後起鍋也不會有聲音；偏好存成「關」', function () {
    var r = rig(); r.toFry(); r.clock.advance(2000);
    r.store.setPrefs({ sound: false });
    assert(r.env.el('frying-loop').paused, '立刻靜音'); eq(r.audio.isEnabled(), false);
    r.clock.advance(3000); r.game.serve('test'); eq(r.sound('egg-serve'), 0, '關閉後起鍋不播');
    eq(r.settled[0].result.display, '5.00', '成績不受影響'); eq(r.store.getPrefs().sound, false);
  }, { v30: V });

  add('A-16', 'A 音效', '煎蛋途中重新開啟音效：只恢復煎蛋聲（不補播已經錯過的下鍋聲）；之後起鍋播一次；結果頁不補播起鍋聲；再開關也不會重播', function () {
    var r = rig({ sound: false }); r.toFry(); r.clock.advance(3000);
    eq(r.env.total(), 0);
    r.store.setPrefs({ sound: true });
    eq(r.sound('frying-loop'), 1, '恢復煎蛋聲'); eq(r.sound('egg-crack'), 0, '不補播下鍋聲');
    r.clock.advance(2000); r.game.serve('test'); eq(r.sound('egg-serve'), 1);
    r.clock.advance(JC.config.site.timing.servingMs); eq(r.game.getState(), 'RESULT');
    r.store.setPrefs({ sound: false }); r.store.setPrefs({ sound: true });
    eq(r.sound('egg-serve'), 1, '結果頁開關音效不會補播起鍋聲'); eq(r.sound('frying-loop'), 1); eq(r.sound('egg-crack'), 0);
    eq(r.settled[0].result.display, '5.00');
  }, { v30: V });

  add('A-17', 'A 音效', '在結果頁（沒有煎蛋進行中）開啟音效：什麼都不播；下一次進入空鍋才開始準備，再下鍋才有聲音', function () {
    var r = rig({ sound: false }); r.toFry(); r.clock.advance(1000); r.game.serve('test'); r.clock.advance(1200);
    r.store.setPrefs({ sound: true }); eq(r.env.total(), 0); eq(r.env.made.length, 0, '在結果頁開啟只是改開關，還沒載入音檔');
    r.game.enterPan(); eq(r.env.made.length, 3, '進入空鍋才開始準備'); eq(r.env.total(), 0);
    r.game.start('test'); eq(r.sound('egg-crack'), 1); eq(r.sound('frying-loop'), 1);
  }, { v30: V });

  add('A-18', 'A 音效', '舊一局延遲回來的播放結果，不能去停新一局正在播的聲音（音檔元素是共用的）：第 2 局煎蛋聲不會被第 1 局的舊結果停掉', function () {
    var r = rig({ env: { mode: 'pending' } }); r.toFry(); r.clock.advance(1000); r.game.leaveToHome();      /* 第 1 局：播放結果還在等，然後被取消 */
    var old = r.env.pendings.splice(0, r.env.pendings.length);
    r.env.mode = 'resolve'; r.game.enterPan(); r.clock.advance(600); r.game.start('test');      /* 第 2 局 */
    var f = r.env.el('frying-loop'), p0 = f.pauses;
    eq(f.paused, false, '第 2 局煎蛋聲正在播');
    old.forEach(function (o) { o.ok(); });                                                       /* 第 1 局的舊結果現在才回來 */
    return flush().then(function () { eq(f.pauses, p0, '舊結果沒有去停新一局'); eq(f.paused, false, '第 2 局煎蛋聲仍在播'); });
  }, { v30: V });

  add('A-19', 'A 音效', '起鍋聲被瀏覽器拒絕：同一次手勢結束時補播一次（1.2 秒內）；太晚不補播；新的一局會清掉待補播', function () {
    var r = rig(); r.toFry(); r.clock.advance(2000); r.env.mode = 'reject'; r.game.serve('test');
    return flush().then(function () {
      eq(r.audio.getDebug().need.serve, true);
      r.env.mode = 'resolve'; r.clock.advance(400); r.fire('pointerup'); eq(r.sound('egg-serve'), 2, '補播一次'); r.fire('click'); eq(r.sound('egg-serve'), 2);
      var q = rig(); q.toFry(); q.env.mode = 'reject'; q.game.serve('test');
      return flush().then(function () {
        q.env.mode = 'resolve'; q.clock.advance(1500); q.fire('pointerup'); eq(q.sound('egg-serve'), 1, '超過 1.2 秒不補播');
        var z = rig(); z.toFry(); z.env.mode = 'reject'; z.game.serve('test');
        return flush().then(function () {
          z.env.mode = 'resolve'; z.clock.advance(1200); z.game.enterPan(); z.game.start('test'); z.fire('pointerup');
          eq(z.sound('egg-serve'), 1, '新的一局開始後，不再補播上一局的起鍋聲');
        });
      });
    });
  }, { v30: V });

  add('A-20', 'A 音效', '連續兩局：第 2 局的起鍋聲從頭播（上一局還沒播完也一樣）；每局各播一次', function () {
    var r = rig(); r.toFry(); r.clock.advance(1000); r.game.serve('test'); r.clock.advance(1200);
    var s = r.env.el('egg-serve'); s.currentTime = 0.4;
    r.game.enterPan(); r.game.start('test'); r.clock.advance(2000); s.currentTime = 0.3; r.game.serve('test');
    eq(r.sound('egg-serve'), 2); eq(s.playLog[1].t, 0, '從頭播');
    eq(r.sound('egg-crack'), 2); eq(r.sound('frying-loop'), 2);
  }, { v30: V });

  add('A-21', 'A 音效', '音量集中在 config/assets.js：改設定值就會改音量；不合理的值退回 0.6', function () {
    var s = JC.config.assets.sounds, keep = [s.crack.volume, s.fry.volume, s.serve.volume];
    try {
      s.crack.volume = 0.2; s.fry.volume = 0.3; s.serve.volume = 9;
      var r = rig(); r.toFry(); r.game.serve('test');
      eq(r.env.el('egg-crack').volume, 0.2); eq(r.env.el('frying-loop').volume, 0.3); eq(r.env.el('egg-serve').volume, 0.6);
    } finally { s.crack.volume = keep[0]; s.fry.volume = keep[1]; s.serve.volume = keep[2]; }
  }, { v30: V });

  add('A-22', 'A 音效', '檔案缺失（載入失敗）、瀏覽器沒有 Audio、建立 Audio 時丟錯：一律安靜，遊戲與成績完全正常；缺哪個只有哪個沒聲音', function () {
    var r = rig(); r.game.enterPan(); r.env.el('egg-crack').fail(); r.env.el('frying-loop').fail();
    r.game.start('test'); eq(r.sound('egg-crack'), 0, '已知載入失敗的音檔不再嘗試播放'); eq(r.sound('frying-loop'), 0);
    r.clock.advance(7000); r.game.serve('test'); eq(r.sound('egg-serve'), 1, '沒壞的音檔仍正常'); eq(r.settled[0].result.display, '7.00');
    eq(JSON.stringify(Object.keys(r.audio.getDebug().failed).sort()), JSON.stringify(['crack', 'fry']));
    [{ noAudio: true }, { factoryThrows: true }].forEach(function (opt) {
      var q = rig({ env: opt }); q.toFry(); q.clock.advance(8000); q.game.serve('test');
      eq(q.settled[0].result.display, '8.00', '沒有 Audio 也能完整玩'); eq(q.game.getState(), 'SERVING');
    });
  }, { v30: V });

  add('A-23', 'A 音效', '煎蛋聲每一局從音檔裡的隨機位置開始（已知長度時）；還不知道長度（尚未載入）就從頭；不會超出音檔長度', function () {
    var r = rig({ env: { duration: 6.37 }, random: function () { return 0.5; } }); r.toFry();
    var t = r.env.el('frying-loop').playLog[0].t; assert(Math.abs(t - 0.5 * (6.37 - 0.25)) < 1e-9, '起點 ' + t);
    var q = rig({ env: { duration: 6.37 }, random: function () { return 0.999999; } }); q.toFry();
    assert(q.env.el('frying-loop').playLog[0].t < 6.37 - 0.2, '起點留有餘裕');
    var z = rig({ env: { duration: NaN }, random: function () { return 0.7; } }); z.toFry(); eq(z.env.el('frying-loop').playLog[0].t, 0);
    eq(r.env.el('egg-crack').playLog[0].t, 0, '下鍋聲永遠從頭');
  }, { v30: V });

  add('A-24', 'A 音效', 'DEV 直接指定秒數結算（沒有煎蛋過程）不會發出任何聲音；其他偏好（動態）改變不會影響音效', function () {
    var r = rig(); r.game.enterPan(); var d = r.game.devSettle(9895, { skipAnimation: true }); eq(d.ok, true);
    eq(r.env.total(), 0, '沒有煎蛋進行中，就沒有音效');
    r.store.setPrefs({ motion: 'reduced' }); eq(r.audio.isEnabled(), true);
  }, { v30: V });

  add('A-25', 'A 音效', '局編號：不屬於這一局的起鍋請求被忽略；音效不會自己建立計時器（煎蛋中只有 30 秒自動起鍋一個計時器）', function () {
    var a = JC.createAudioPlayer({ enabled: true, createAudio: new Env().factory });
    eq(a.startRound(5), true); eq(a.serve(4), false, '別局的起鍋被忽略'); eq(a.isFrying(), true); eq(a.serve(5), true); eq(a.isFrying(), false); eq(a.serve(5), false, '同一局不會播兩次');
    var r = rig(); r.toFry(); eq(r.clock.pendingCount(), 1);
  }, { v30: V });

  add('A-26', 'A 音效', '起鍋聲正在播放時頁面被隱藏／離開：起鍋聲立刻停止（遊戲本身不取消，結果照常）；音量是播放當下才讀設定，準備之後改設定也會生效', function () {
    var r = rig(); r.toFry(); r.clock.advance(2000); r.game.serve('test');
    var s = r.env.el('egg-serve'); eq(s.paused, false, '起鍋聲播放中');
    r.hide(); assert(s.paused, '隱藏後起鍋聲停止'); eq(r.game.getState() === 'SERVING' || r.game.getState() === 'RESULT', true, '遊戲不取消');
    eq(r.settled[0].result.display, '2.00');
    var q = rig(); q.toFry(); q.game.serve('test'); var s2 = q.env.el('egg-serve'); q.firePageHide(); assert(s2.paused, 'pagehide 也停止');
    var cfg = JC.config.assets.sounds, keep = cfg.fry.volume;
    try {
      var z = rig(); z.game.enterPan(); cfg.fry.volume = 0.1; z.game.start('test'); eq(z.env.el('frying-loop').volume, 0.1, '準備之後改音量，下一次播放就用新的值');
    } finally { cfg.fry.volume = keep; }
  }, { v30: V });

  add('A-27', 'A 音效', '起鍋聲還沒播完就回到空鍋（例如「減少動態」時結果頁很快出現，玩家馬上按「再煎一顆」）：起鍋聲立刻停止並歸零；進入空鍋時沒有任何聲音在播；之後新一局的聲音照常', function () {
    var r = rig(); r.toFry(); r.clock.advance(2000); r.game.serve('test'); r.clock.advance(1200);
    var s = r.env.el('egg-serve'); eq(r.game.getState(), 'RESULT'); eq(s.paused, false, '（假元素不會自己播完：等於起鍋聲還在播）'); s.currentTime = 0.4;
    r.game.enterPan();
    assert(s.paused, '回到空鍋時起鍋聲停止'); eq(s.currentTime, 0, '歸零');
    assert(paused(r.env.el('egg-crack')) && paused(r.env.el('frying-loop')), '其他聲音也都沒有在播');
    r.game.start('test'); eq(r.env.el('frying-loop').paused, false, '新一局的煎蛋聲照常'); eq(r.sound('egg-serve'), 1, '沒有多播起鍋聲');
  }, { v30: V });

  JC.loaded['dev/tests-audio.js'] = true;
})(this);
