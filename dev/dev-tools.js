/* ============================================================
   dev/dev-tools.js —— DEV 測試面板（僅開發版；正式版不會包含這個檔案）
   重要：這個面板「不自己判定成績」。所有結算都交給 scripts/game.js 與 scripts/rules.js，
   與正式遊戲走同一條路徑（見 game.js 的 commit）。面板只是提供：
   指定秒數、模擬中斷、強制減少動態、模擬素材缺失、邊界一鍵測試、事件紀錄。
   v0.3.0：「模擬素材缺失」改用正式圖檔格式（PNG），涵蓋所有圖片（含收藏、祝福畫面）；新增「模擬音效檔案全部缺失」與目前狀態裡的音效除錯行。
   v0.3.0：第 6 區儲存下拉新增「只有世代柵欄寫不進去」（測試重設「未完整確認」）。
   v0.2.1：第 6 區新增「儲存：寫入與刪除都失敗」選項（測試重設失敗），以及「煎蛋中：另一個分頁重設紀錄（有通知／沒通知）」兩個按鈕。
   v0.2.0 新增「6. 個人紀錄測試」：測試紀錄模式（預設關閉；開啟後所有測試都只寫進另一份「測試紀錄」，
   絕不碰正式紀錄）、指定秒數入帳、各種「接近門檻」的情境、模擬儲存故障與資料損毀、模擬另一個分頁。
   情境一律是「用正式的 records.apply 把一串秒數依序結算」產生的，不是手寫的紀錄，所以與正式遊戲同一套規則。
   面板不會即時顯示煎蛋已過幾秒（避免破壞試玩手感）。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};
  var doc = root.document;

  function el(tag, text, attrs) {
    var e = doc.createElement(tag), k;
    if (text != null) { e.textContent = text; }
    if (attrs) { for (k in attrs) { if (Object.prototype.hasOwnProperty.call(attrs, k)) { e.setAttribute(k, attrs[k]); } } }
    return e;
  }

  var CSS =
    '#jcDevTab{position:fixed;left:0;top:42%;z-index:8000;width:28px;height:70px;padding:0;border:2px solid #4A3828;border-left:0;border-radius:0 10px 10px 0;background:#D6EEFF;color:#4A3828;font:700 12px/1 sans-serif;writing-mode:vertical-rl;letter-spacing:2px;cursor:pointer}' +
    '#jcDevPanel{position:fixed;left:0;right:0;bottom:0;z-index:8001;max-height:82vh;overflow:auto;padding:12px 14px 20px;background:#F3FAFF;color:#2B3A4A;border-top:4px solid #2B6CB0;font:14px/1.5 "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif}' +
    '#jcDevPanel .inner{max-width:560px;margin:0 auto}' +
    '#jcDevPanel h2{margin:0 0 4px;font-size:16px}#jcDevPanel h3{margin:14px 0 4px;font-size:14px;border-bottom:1px solid #B8D4EA}' +
    '#jcDevPanel p{margin:4px 0}#jcDevPanel .hint{color:#4F6275;font-size:12px}' +
    '#jcDevPanel button,#jcDevPanel select,#jcDevPanel input[type=text]{font:inherit;padding:6px 10px;border:2px solid #2B6CB0;border-radius:8px;background:#fff;color:#2B3A4A}' +
    '#jcDevPanel button{cursor:pointer;background:#D6EEFF;font-weight:700;margin:2px 4px 2px 0}' +
    '#jcDevPanel .row{margin:4px 0}#jcDevPanel label{margin-right:10px}' +
    '#jcDevPanel .out{margin:6px 0;padding:6px 8px;border:1px solid #B8D4EA;border-radius:8px;background:#fff;word-break:break-all}' +
    '#jcDevPanel .ok{color:#1B6E2A;font-weight:700}#jcDevPanel .bad{color:#B3261E;font-weight:700}' +
    '#jcDevPanel textarea{width:100%;height:110px;font:12px/1.4 monospace}' +
    '#jcDevPanel button[disabled]{opacity:.45;cursor:not-allowed}' +
    '#jcDevPanel pre.rec{margin:6px 0;padding:6px 8px;border:1px solid #B8D4EA;border-radius:8px;background:#fff;font:12px/1.4 monospace;white-space:pre-wrap;word-break:break-all;max-height:180px;overflow:auto}' +
    '#jcDevBanner{position:fixed;left:0;right:0;top:0;z-index:7999;padding:2px 8px;background:#2B6CB0;color:#fff;text-align:center;font:700 12px/1.6 sans-serif;pointer-events:none}';

  function init() {
    var app = JC.app;
    if (!app || !app.game || !JC.config || JC.config.site.buildType !== 'dev') { return; }
    var game = app.game, ui = app.ui, clock = app.clock, site = JC.config.site;

    var style = el('style'); style.textContent = CSS; doc.head.appendChild(style);

    /* ----- 浮動標記與面板 ----- */
    var tab = el('button', 'DEV', { id: 'jcDevTab', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'jcDevPanel', 'aria-label': '開啟 DEV 測試面板' });
    var panel = el('div', null, { id: 'jcDevPanel', role: 'region', 'aria-label': 'DEV 測試面板' });
    panel.hidden = true;
    var inner = el('div', null, { 'class': 'inner' }); panel.appendChild(inner);
    doc.body.appendChild(tab); doc.body.appendChild(panel);

    function section(title) { inner.appendChild(el('h3', title)); }
    function para(text, cls) { var p = el('p', text, cls ? { 'class': cls } : null); inner.appendChild(p); return p; }
    function row() { var r = el('div', null, { 'class': 'row' }); inner.appendChild(r); return r; }
    function button(parent, text, fn) { var b = el('button', text, { type: 'button' }); b.addEventListener('click', fn); parent.appendChild(b); return b; }
    function out() { var o = el('div', '', { 'class': 'out', 'aria-live': 'polite' }); inner.appendChild(o); return o; }
    function setOut(o, text, cls) { o.textContent = text; o.className = 'out' + (cls ? ' ' + cls : ''); }

    inner.appendChild(el('h2', 'DEV 測試面板（只在開發版）'));
    para('這個面板只用來測試；成績判定與正式遊戲是同一套程式。面板不會顯示煎蛋已過幾秒。', 'hint');
    var closeRow = row(); button(closeRow, '關閉面板', function () { toggle(false); });

    /* ----- 目前狀態 ----- */
    section('目前狀態');
    var stateOut = out();
    function refresh() {
      setOut(stateOut, '狀態：' + game.getState() + '｜畫面：' + ui.getScreen() + '｜局編號：' + game.getAttempt() + '｜已結算次數：' + game.getSettledCount() +
        '｜系統時間差：' + (clock.devGetSkew ? clock.devGetSkew() : 0) + ' 毫秒｜動態：' + (ui.isReducedMotion() ? '減少' : '一般') + audioLine());
    }
    function audioLine() {
      var a = app.audio, d, f = [], k;
      if (!a || !a.getDebug) { return ''; }
      d = a.getDebug();
      for (k in d.failed) { if (Object.prototype.hasOwnProperty.call(d.failed, k) && d.failed[k]) { f.push(k); } }
      return '｜音效：' + (d.enabled ? '開' : '關') + (d.frying ? '（煎蛋聲播放中）' : '') + '；嘗試播放 下鍋' + d.stats.plays.crack + '／煎蛋' + d.stats.plays.fry + '／起鍋' + d.stats.plays.serve +
        '；被瀏覽器拒絕 ' + d.stats.rejected + '；載入失敗：' + (f.length ? f.join('、') : '無');
    }

    /* ----- 1. 直接指定秒數 ----- */
    section('1. 直接指定秒數，立刻看結果');
    para('輸入秒數（最多 3 位小數，例如 9.895），按「用這個秒數結算」。等同玩了一局剛好這麼久。', 'hint');
    var r1 = row();
    var secsInput = el('input', null, { type: 'text', inputmode: 'decimal', id: 'jcDevSecs', placeholder: '例如 9.895', 'aria-label': '指定秒數', size: '10' });
    r1.appendChild(secsInput);
    var skipAnim = el('input', null, { type: 'checkbox', id: 'jcDevSkip', checked: 'checked' });
    var skipLabel = el('label', ' 略過起鍋動畫', { 'for': 'jcDevSkip' }); skipLabel.insertBefore(skipAnim, skipLabel.firstChild);
    r1.appendChild(skipLabel);
    var out1 = out();
    function describe(r) { return r.display + ' 秒｜NO.' + (r.egg ? r.egg.code + ' ' + r.egg.title : '—') + '｜誤差 ' + r.errorDisplay + '｜' + (r.kind === 'auto' ? '自動起鍋' : '手動起鍋'); }
    button(r1, '用這個秒數結算', function () {
      var p = JC.rules.parseSecondsToMs(secsInput.value);
      if (!p.ok) { setOut(out1, p.reason, 'bad'); return; }
      var res = game.devSettle(p.ms, { skipAnimation: skipAnim.checked });
      if (!res.ok) { setOut(out1, res.reason, 'bad'); refresh(); return; }
      setOut(out1, '輸入 ' + secsInput.value.replace(/^\s+|\s+$/g, '') + ' → ' + describe(res.result));
      refresh();
    });
    var r1b = row();
    r1b.appendChild(el('span', '常用邊界值：'));
    var sel = el('select', null, { 'aria-label': '常用邊界值' });
    sel.appendChild(el('option', '（選一個填入）', { value: '' }));
    ['0', '1.994', '1.995', '4.995', '6.995', '8.995', '9.894', '9.895', '9.996', '10.104', '10.105', '10.995', '12.995', '19.995', '29.995', '31.2'].forEach(function (v) { sel.appendChild(el('option', v + ' 秒', { value: v })); });
    sel.addEventListener('change', function () { if (sel.value) { secsInput.value = sel.value; } });
    r1b.appendChild(sel);

    /* ----- 2. 完整流程＋指定秒數 ----- */
    section('2. 走完整流程，但成績用指定秒數');
    para('設定後，下一局照常「下鍋 → 起鍋」，但成績改用你指定的秒數（用完自動清除）。可測試動畫與畫面切換。', 'hint');
    var r2 = row();
    var ovInput = el('input', null, { type: 'text', inputmode: 'decimal', placeholder: '例如 9.895', 'aria-label': '下一局指定秒數', size: '10' });
    r2.appendChild(ovInput);
    var out2 = out();
    button(r2, '設定（下一局套用）', function () {
      var p = JC.rules.parseSecondsToMs(ovInput.value);
      if (!p.ok) { setOut(out2, p.reason, 'bad'); return; }
      game.setDevOverride(p.ms);
      setOut(out2, '已設定：下一局起鍋時，成績改用 ' + ovInput.value.replace(/^\s+|\s+$/g, '') + ' 秒。');
    });
    button(r2, '取消設定', function () { game.setDevOverride(null); setOut(out2, '已取消。'); });

    /* ----- 3. 模擬中斷 ----- */
    section('3. 模擬中斷');
    var r3 = row();
    var out3 = out();
    button(r3, '模擬「頁面被隱藏」', function () {
      var res = game.onHidden('dev-hidden');
      setOut(out3, res === 'cancelled' ? '已模擬隱藏：當局取消，請看畫面上的中斷提示。' : (res === 'finished' ? '起鍋動畫中被隱藏：已直接顯示結果（不算中斷）。' : '目前沒有進行中的一局，沒有任何變化。'));
      refresh();
    });
    var r3b = row();
    button(r3b, '加 5 秒系統時間差', function () {
      clock.devSetSkew(5000);
      setOut(out3, '已加上 5 秒時間差。請在「煎蛋中」按「起鍋」→ 應被當作中斷（clock-drift），沒有結果。（觸發後自動清除）');
      refresh();
    });
    button(r3b, '清除時間差', function () { clock.devSetSkew(0); setOut(out3, '已清除時間差。'); refresh(); });
    var r3c = row();
    var guardOn = el('input', null, { type: 'checkbox', id: 'jcDevGuard' }); guardOn.checked = !!site.guard.enabled;
    var guardLabel = el('label', ' 啟用輔助守門（時間差、遲到）', { 'for': 'jcDevGuard' }); guardLabel.insertBefore(guardOn, guardLabel.firstChild);
    guardOn.addEventListener('change', function () { site.guard.enabled = guardOn.checked; });
    r3c.appendChild(guardLabel);
    var r3d = row();
    r3d.appendChild(el('span', '計時器遲到又沒有其他證據時：'));
    var lateSel = el('select', null, { 'aria-label': '遲到處理方式' });
    lateSel.appendChild(el('option', '當作前景延遲，成績 30.00（預設）', { value: 'cap' }));
    lateSel.appendChild(el('option', '視為中斷（較保守）', { value: 'cancel' }));
    lateSel.value = site.guard.lateOnlyAction;
    lateSel.addEventListener('change', function () { site.guard.lateOnlyAction = lateSel.value; });
    r3d.appendChild(lateSel);
    para('以上守門的 3 秒、2 秒都是「暫定測試值」，要等實機驗收後才定案。', 'hint');
    game.on('cancelled', function (info) { if (info && info.reason === 'clock-drift' && clock.devSetSkew) { clock.devSetSkew(0); } refresh(); });

    /* ----- 4. 顯示與素材 ----- */
    section('4. 顯示與素材');
    var r4 = row();
    var rm = el('input', null, { type: 'checkbox', id: 'jcDevRm' }); rm.checked = doc.documentElement.classList.contains('force-reduce-motion');
    var rmLabel = el('label', ' 強制「減少動態效果」', { 'for': 'jcDevRm' }); rmLabel.insertBefore(rm, rmLabel.firstChild);
    rm.addEventListener('change', function () { ui.setForceReducedMotion(rm.checked); refresh(); });
    r4.appendChild(rmLabel);

    var r4b = row();
    var miss = el('input', null, { type: 'checkbox', id: 'jcDevMiss' });
    var missLabel = el('label', ' 模擬素材全部缺失（驗證遊戲仍可完整遊玩）', { 'for': 'jcDevMiss' }); missLabel.insertBefore(miss, missLabel.firstChild);
    var origEggSrc = JC.eggImageSrc, origSrc = null, origLockedSrc = JC.eggLockedSrc, origAchSrc = JC.achImageSrc, origAchLockedSrc = JC.achLockedSrc;
    function allImgs() { return doc.querySelectorAll('img'); }
    miss.addEventListener('change', function () {
      var imgs = allImgs(), i;
      if (miss.checked) {
        origSrc = [];
        for (i = 0; i < imgs.length; i++) { origSrc.push(imgs[i].getAttribute('src')); }
        JC.eggImageSrc = function (no) { return 'assets/__missing__/egg-' + no + '.png'; };
        JC.eggLockedSrc = function () { return 'assets/__missing__/egg-locked.png'; };
        JC.achImageSrc = function (no) { return 'assets/__missing__/ach-' + no + '.svg'; };
        JC.achLockedSrc = function () { return 'assets/__missing__/ach-locked.svg'; };
        for (i = 0; i < imgs.length; i++) { imgs[i].setAttribute('src', 'assets/__missing__/x' + i + '.png'); }
      } else {
        JC.eggImageSrc = origEggSrc; JC.eggLockedSrc = origLockedSrc; JC.achImageSrc = origAchSrc; JC.achLockedSrc = origAchLockedSrc;
        for (i = 0; i < imgs.length && origSrc && i < origSrc.length; i++) { if (origSrc[i]) { imgs[i].setAttribute('src', origSrc[i]); } }
        var rEgg = doc.getElementById('resultEgg'); if (rEgg) { rEgg.classList.remove('is-failed'); }
      }
    });
    r4b.appendChild(missLabel);
    para('提醒：模擬缺失時，請「再按一次」勾選框取消，才會還原圖片。', 'hint');
    var r4c = row();
    var missA = el('input', null, { type: 'checkbox', id: 'jcDevMissAudio' });
    var missALabel = el('label', ' 模擬音效檔案全部缺失（驗證遊戲仍可完整遊玩，只是沒有聲音）', { 'for': 'jcDevMissAudio' }); missALabel.insertBefore(missA, missALabel.firstChild);
    var origSnd = null;
    missA.addEventListener('change', function () {
      var cfg = JC.config.assets.sounds, au = app.audio, k, els;
      if (!au) { return; }
      els = au._els;
      if (missA.checked) {
        origSnd = {};
        for (k in cfg) { if (Object.prototype.hasOwnProperty.call(cfg, k)) { origSnd[k] = cfg[k].src; cfg[k].src = 'assets/__missing__/' + k + '.mp3'; } }
        for (k in els) { if (els[k]) { try { els[k].src = cfg[k].src; els[k].load(); } catch (e) { /* ignore */ } } }
      } else if (origSnd) {
        for (k in origSnd) { if (Object.prototype.hasOwnProperty.call(origSnd, k)) { cfg[k].src = origSnd[k]; } }
        for (k in els) { if (els[k] && origSnd[k]) { try { els[k].src = origSnd[k]; els[k].load(); } catch (e2) { /* ignore */ } } }
        au.clearFailures();
        origSnd = null;
      }
      refresh();
    });
    r4c.appendChild(missALabel);

    /* ----- 5. 自動測試 ----- */
    section('5. 自動測試');
    var r5 = row();
    var out5 = out();
    var detailOut = el('div', '', { 'class': 'out' }); detailOut.hidden = true; inner.appendChild(detailOut);

    /* 邊界一鍵測試：每個案例都用「全新的遊戲＋假時鐘」跑 DEV 結算，預期值由規格黃金樣本以獨立算法算出 */
    function runBoundary() {
      if (!JC.golden || !JC.createFakeClock) { setOut(out5, '缺少測試檔案（dev/golden-spec.js 或 dev/test-kit.js）', 'bad'); return; }
      var cases = [], g = JC.golden.eggs, i, e, cs, d;
      function pad2(n) { return (n < 10 ? '0' : '') + n; }
      function fmt(c) { return Math.floor(c / 100) + '.' + pad2(c % 100); }
      function expect(ms) {
        var c = Math.min(3000, Math.round(ms / 10)), no = 0, k;       /* 獨立算法：Math.round（.5 進位） */
        for (k = 0; k < g.length; k++) { if (c >= g[k].minCs && c <= g[k].maxCs) { no = g[k].no; } }
        return { display: fmt(c), eggNo: no, err: fmt(Math.abs(c - 1000)), kind: ms >= 30000 ? 'auto' : 'manual' };
      }
      for (i = 0; i < g.length; i++) {
        e = g[i];
        [e.minCs, e.maxCs].forEach(function (b) {
          [b * 10 - 6, b * 10 - 5, b * 10, b * 10 + 4, b * 10 + 5].forEach(function (ms) { if (ms >= 0 && ms <= 31000) { cases.push({ label: (ms / 1000).toFixed(3) + ' 秒', ms: ms }); } });
        });
      }
      ['0', '1.994', '1.995', '4.995', '6.995', '8.995', '9.894', '9.895', '9.996', '10.105', '10.995', '12.995', '19.995', '31.2'].forEach(function (t) {
        var p = JC.rules.parseSecondsToMs(t); cases.push({ label: '輸入「' + t + '」', ms: p.ms, viaText: true });
      });
      var pass = 0, fails = [];
      for (i = 0; i < cases.length; i++) {
        var c0 = cases[i], ex = expect(c0.ms);
        var g2 = JC.createGame({ clock: JC.createFakeClock(), rules: JC.rules, getTiming: function () { return { servingMs: 1 }; }, getGuard: function () { return { enabled: false }; } });
        var res = g2.devSettle(c0.ms, { skipAnimation: true });
        d = res.ok ? res.result : null;
        if (d && d.display === ex.display && d.eggNo === ex.eggNo && d.errorDisplay === ex.err && d.kind === ex.kind) { pass++; }
        else { fails.push(c0.label + '：實際 ' + (d ? d.display + '／NO.' + d.eggNo + '／誤差 ' + d.errorDisplay : '無結果') + '，預期 ' + ex.display + '／NO.' + ex.eggNo + '／誤差 ' + ex.err); }
      }
      setOut(out5, '邊界一鍵測試：' + pass + '／' + cases.length + ' 通過' + (fails.length ? '（有 ' + fails.length + ' 項失敗）' : '，沒有失敗'), fails.length ? 'bad' : 'ok');
      detailOut.hidden = !fails.length;
      detailOut.textContent = fails.slice(0, 8).join('\n');
    }
    button(r5, '邊界一鍵測試', runBoundary);
    var link = el('a', '開啟完整自動測試頁（dev/test.html）', { href: 'dev/test.html', target: '_blank', rel: 'noopener' });
    r5.appendChild(link);
    para('「邊界一鍵測試」：每款蛋的上下界前後各幾個毫秒值，加上計畫書列的輸入，逐一用 DEV 結算並對照規格；完整測試（含 3,001 個值全掃描）在 dev/test.html。', 'hint');

    /* ----- 6. 個人紀錄測試（v0.2.0） ----- */
    section('6. 個人紀錄測試（v0.2.0）');
    var store = app.store, session = app.session;
    var MODE_KEY = 'sunnyegg-jianchi10:devmode';
    var banner = el('div', '測試紀錄模式：目前的紀錄是測試用的，不會影響正式紀錄', { id: 'jcDevBanner', role: 'status' }); banner.hidden = true; doc.body.appendChild(banner);
    function modeOn() { return store.isTestMode(); }
    var scenarioButtons = [];
    var out6 = out(), recOut = el('pre', '', { 'class': 'rec', 'aria-label': '目前的紀錄內容' });
    function showRec() {
      var st = store.getStatus(), rec = store.getRecord();
      recOut.textContent = '紀錄位置：' + (st.test ? '測試紀錄（dev）' : '正式紀錄') + '｜儲存：' + (st.mode === 'persistent' ? '一般' : '暫存模式（' + st.reason + '）') +
        (st.dirty ? '｜有尚未保存的進度' : '') + '\n' + JSON.stringify(rec) +
        '\n推導：有效挑戰 ' + JC.records.total(rec) + '、收藏 ' + JC.records.collected(rec) + '/10、連續完美 ' + rec.streak + '、成就 [' + rec.ach.join(',') + ']';
      banner.hidden = !st.test;
      var i; for (i = 0; i < scenarioButtons.length; i++) { scenarioButtons[i].disabled = !st.test; }
    }
    function need() { if (!modeOn()) { setOut(out6, '請先開啟「測試紀錄模式」（下方打勾）。', 'bad'); return false; } return true; }
    function busy() { var s0 = game.getState(); if (s0 === 'FRYING' || s0 === 'SERVING') { setOut(out6, '目前正在進行一局，請先完成或讓它中斷。', 'bad'); return true; } return false; }

    var r6a = row();
    var modeBox = el('input', null, { type: 'checkbox', id: 'jcDevTestMode' }); modeBox.checked = modeOn();
    var modeLabel = el('label', ' 測試紀錄模式（預設關閉。開啟後，所有測試都只寫進另一份「測試紀錄」；關閉後回到正式紀錄）', { 'for': 'jcDevTestMode' }); modeLabel.insertBefore(modeBox, modeLabel.firstChild);
    r6a.appendChild(modeLabel);
    function setMode(on) {
      try { if (on) { root.sessionStorage.setItem(MODE_KEY, '1'); } else { root.sessionStorage.removeItem(MODE_KEY); } } catch (e) { /* 沒有 sessionStorage：只在這次有效 */ }
      store.useNamespace(on ? JC.storage.DEV_NS : ''); ui.refresh(); showRec();
    }
    modeBox.addEventListener('change', function () {
      if (busy()) { modeBox.checked = modeOn(); return; }
      setMode(modeBox.checked);
      setOut(out6, modeBox.checked ? '已開啟測試紀錄模式：從空白的測試紀錄開始，正式紀錄完全不受影響。' : '已回到正式紀錄。');
    });
    var seedMode = false; try { seedMode = root.sessionStorage.getItem(MODE_KEY) === '1'; } catch (e0) { seedMode = false; }
    if (seedMode) { store.useNamespace(JC.storage.DEV_NS); modeBox.checked = true; ui.refresh(); }

    function btn6(parent, text, fn) { var b = button(parent, text, function () { if (!need() || busy()) { return; } fn(); showRec(); refresh(); }); scenarioButtons.push(b); return b; }

    para('指定秒數入帳：走和正式遊戲同一條結算路徑（含成就、新蛋、最佳紀錄），並顯示在結果頁。', 'hint');
    var r6b = row();
    var credInput = el('input', null, { type: 'text', inputmode: 'decimal', id: 'jcDevCredit', placeholder: '例如 10.00', 'aria-label': '入帳秒數', size: '10' });
    r6b.appendChild(credInput);
    btn6(r6b, '用這個秒數入帳', function () {
      var p = JC.rules.parseSecondsToMs(credInput.value);
      if (!p.ok) { setOut(out6, p.reason, 'bad'); return; }
      var res = game.devSettle(p.ms, { skipAnimation: true });
      setOut(out6, res.ok ? '已入帳：' + describe(res.result) : res.reason, res.ok ? 'ok' : 'bad');
    });

    para('情境：每個都是「從空白的測試紀錄，依序結算一串秒數」做出來的。做完後照提示玩一局即可。', 'hint');
    function build(list) {
      var rec = JC.records.blank(), i;
      for (i = 0; i < list.length; i++) { rec = JC.records.apply(rec, list[i], JC.rules).record; }
      return rec;
    }
    function writeScenario(list, tip) {
      var rec = build(list), keys = store.keys(), be = store.getBackend();
      rec.rev = store.getRecord().rev + 1; rec.w = 'dev'; rec.era = store.getEra() + 1;
      try { be.setItem(keys.record, JSON.stringify(rec)); } catch (e) { setOut(out6, '寫入測試紀錄失敗：' + e.message, 'bad'); return; }
      store.reload(); ui.refresh();
      setOut(out6, '已建立情境（' + list.length + ' 局）。' + tip, 'ok');
    }
    var N9 = [150, 350, 600, 800, 800, 950, 1050, 1200, 1500];
    var N19 = N9.concat([2500, 150, 350, 600, 800, 950, 1050, 1200, 1500, 800]);
    var r6c = row();
    btn6(r6c, '第一次挑戰（空白測試紀錄）', function () { store.reset(); ui.refresh(); setOut(out6, '測試紀錄已清空。玩一局，應該得到「初試蛋啼」與新蛋。', 'ok'); });
    btn6(r6c, '第 9 局之後（下一局是第 10 局）', function () { writeScenario(N9, '已有 8 款、沒有 NO.06。下一局煎出 NO.06（9.90–10.10 秒）→ 應解鎖「10 足的蛋癡」與「十年磨一蛋」。'); });
    var r6d = row();
    btn6(r6d, '第 19 局之後（下一局是第 20 局）', function () { writeScenario(N19, '已有 9 款（缺 NO.06）。下一局煎出 NO.06 → 第 20 局、集滿十款：應解鎖「十年磨一蛋」「好事成 10」並自動出現完整收藏祝福。'); });
    btn6(r6d, '連續 2 次完美', function () { writeScenario([995, 1005], '已連續 2 次 NO.06。下一局再煎出 NO.06 → 應解鎖「十年如一日」；煎成別款則連續歸零。'); });
    var r6e = row();
    btn6(r6e, '已蒐集 4 款', function () { writeScenario([150, 350, 600, 800], '已有 NO.01–04。再得到任一款新蛋 → 第 5 款，應解鎖「半熟的人生」。'); });
    btn6(r6e, '已蒐集 9 款（缺 NO.06）', function () { writeScenario([150, 350, 600, 800, 950, 1050, 1200, 1500, 2500], '已有 9 款（缺 NO.06）。下一局煎出 NO.06 → 集滿十款，應解鎖「好事成 10」並自動出現完整收藏祝福。'); });
    var r6f = row();
    btn6(r6f, '清除測試紀錄', function () { store.reset(); ui.refresh(); setOut(out6, '測試紀錄已清空（正式紀錄沒有動）。', 'ok'); });

    /* 模擬另一個分頁：用第二個儲存物件寫入同一份測試紀錄，再通知本分頁（和真的兩個分頁同一套邏輯） */
    para('模擬另一個分頁：在背景用另一個「寫入者」操作同一份測試紀錄，再通知本頁。（也可以直接開兩個分頁實測。）', 'hint');
    function otherTab() {
      var o = JC.createStore({ backend: store.getBackend(), writerId: 'devtab' }); o.useNamespace(JC.storage.DEV_NS); return o;
    }
    function notifyStorage(only) {      /* 真的瀏覽器每改一個名稱就會通知一次：紀錄與世代柵欄各一則 */
      var ks = store.keys(), names = only ? [only] : [ks.record, ks.era];
      try { names.forEach(function (k) { root.dispatchEvent(new root.StorageEvent('storage', { key: k, storageArea: store.getBackend() })); }); } catch (e) { store.reload(); ui.refresh(); }
    }
    var r6g = row();
    btn6(r6g, '另一個分頁：增加一局（9.95 秒）', function () { otherTab().commitSettlement(995); notifyStorage(); setOut(out6, '另一個分頁剛結算了一局 9.95 秒；本頁應同步更新。', 'ok'); });
    btn6(r6g, '另一個分頁：重設紀錄', function () { otherTab().reset(); notifyStorage(); setOut(out6, '另一個分頁剛重設了紀錄；本頁應同步成空白，舊結果頁的「新蛋／新成就」提示應收起來。若本頁正在煎蛋，這一局會被取消並提示「遊戲紀錄已重新開始，這顆蛋就先不算囉。」', 'ok'); });
    /* 下面兩個按鈕只在「正在煎蛋」時使用（其他按鈕在煎蛋中會被擋下，這兩個專門給「煎蛋中另一個分頁重設」的情境） */
    para('煎蛋中使用：先按「下鍋！」，再按下面其中一個按鈕，然後起鍋。', 'hint');
    var r6g2 = row();
    function whileFrying(notify, text) {
      if (!need()) { return; }
      if (game.getState() !== 'FRYING') { setOut(out6, '請先按「下鍋！」開始煎蛋，再按這個按鈕。', 'bad'); return; }
      otherTab().reset(); if (notify) { notifyStorage(); }
      setOut(out6, text, 'ok'); showRec(); refresh();
    }
    scenarioButtons.push(button(r6g2, '煎蛋中：另一個分頁重設紀錄（有通知）', function () { whileFrying(true, '另一個分頁重設了紀錄，本頁收到通知：這一局被取消，回到空鍋並提示「遊戲紀錄已重新開始，這顆蛋就先不算囉。」'); }));
    scenarioButtons.push(button(r6g2, '煎蛋中：另一個分頁重設紀錄（沒通知）', function () { whileFrying(false, '另一個分頁已重設，但本頁沒收到通知（模擬通知晚到）。請直接起鍋：結果頁會顯示成績，但不計入紀錄，並提示「這顆蛋就先不算囉」。'); }));

    /* 模擬儲存故障：只換「儲存後端」，不動任何資料 */
    para('模擬儲存故障：不會改動任何資料。選回「正常」即可還原。', 'hint');
    var r6h = row();
    var failSel = el('select', null, { 'aria-label': '模擬儲存狀態', id: 'jcDevFail' });
    failSel.appendChild(el('option', '儲存：正常', { value: 'ok' })); failSel.appendChild(el('option', '儲存：寫入失敗（空間已滿）', { value: 'write' })); failSel.appendChild(el('option', '儲存：寫入與刪除都失敗（測試重設失敗）', { value: 'wr' })); failSel.appendChild(el('option', '儲存：只有世代柵欄寫不進去（測試重設「未完整確認」）', { value: 'fence' })); failSel.appendChild(el('option', '儲存：完全不可用', { value: 'none' }));
    var realBackend = store.getBackend();
    failSel.addEventListener('change', function () {
      if (busy()) { failSel.value = 'ok'; return; }
      var v = failSel.value;
      if (v === 'none') { store.setBackend(null); }
      else if (v === 'wr') {
        store.setBackend({
          getItem: function (k) { return realBackend.getItem(k); },
          setItem: function (k, val) { if (/probe$/.test(k)) { return realBackend.setItem(k, val); } throw new Error('QuotaExceededError：模擬儲存空間已滿'); },
          removeItem: function (k) { if (/probe$/.test(k)) { return realBackend.removeItem(k); } throw new Error('模擬：刪除被封鎖'); }
        });
      } else if (v === 'fence') {                                  /* v0.3.0：只有「世代柵欄」寫不進去，紀錄本身寫得進去（測試重設回報 unconfirmed） */
        store.setBackend({
          getItem: function (k) { return realBackend.getItem(k); },
          setItem: function (k, val) { if (/:era$/.test(k)) { throw new Error('QuotaExceededError：模擬柵欄寫不進去'); } return realBackend.setItem(k, val); },
          removeItem: function (k) { return realBackend.removeItem(k); }
        });
      } else if (v === 'write') {
        store.setBackend({
          getItem: function (k) { return realBackend.getItem(k); },
          setItem: function (k, val) { if (/probe$/.test(k)) { return realBackend.setItem(k, val); } throw new Error('QuotaExceededError：模擬儲存空間已滿'); },
          removeItem: function (k) { return realBackend.removeItem(k); }
        });
      } else { store.setBackend(realBackend); }
      ui.refresh(); showRec();
      setOut(out6, '儲存狀態：' + failSel.options[failSel.selectedIndex].text + '。玩一局看看：遊戲應照常進行，並提示「無法保存」。（選「寫入與刪除都失敗」時，到設定按「重新開始」應看到「目前無法清除瀏覽器中的紀錄…」與「再試一次」，不會顯示已重設。）（選「只有世代柵欄寫不進去」時，到設定按「重新開始」：本頁紀錄會變空白，但視窗不關，並出現「重設尚未完整確認」的說明與「再試一次」；改回「儲存：正常」再按「再試一次」就會完整成功。）', 'ok');
    });
    r6h.appendChild(failSel);

    /* 模擬資料損毀：寫入測試紀錄的名稱後重新讀取 */
    var r6i = row();
    var corSel = el('select', null, { 'aria-label': '模擬損毀種類', id: 'jcDevCorrupt' });
    corSel.appendChild(el('option', '損毀：不是 JSON 文字', { value: 'text' })); corSel.appendChild(el('option', '損毀：欄位型別錯誤', { value: 'fields' })); corSel.appendChild(el('option', '版本比程式新', { value: 'newer' }));
    r6i.appendChild(corSel);
    btn6(r6i, '寫入測試紀錄並重新讀取', function () {
      var k = corSel.value, raw, keys = store.keys(), be = store.getBackend();
      if (k === 'text') { raw = '{這不是 JSON'; }
      else if (k === 'fields') { raw = JSON.stringify({ v: 1, best: 'abc', counts: [3, 'x', -1, 2.5, 0, 1, 0, 0, 0, 0], streak: 99, ach: [1, 77, 'z'], rev: 'q', w: 5, era: -3 }); }
      else { raw = JSON.stringify({ v: 99, counts: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], future: true }); }
      try { be.setItem(keys.record, raw); } catch (e) { setOut(out6, '寫入失敗：' + e.message, 'bad'); return; }
      store.reload(); ui.refresh();
      setOut(out6, '已寫入「' + corSel.options[corSel.selectedIndex].text + '」並重新讀取。遊戲應可照常進行；損毀會顯示一次「部分紀錄無法讀取，已重新整理」，較新版本會顯示「來自較新版本」並改用暫存。', 'ok');
    });
    inner.appendChild(recOut);
    store.subscribe(function () { showRec(); });
    showRec();

    /* ----- 7. 事件紀錄 ----- */
    section('7. 事件紀錄（回報問題時請複製這段）');
    var r6 = row();
    var logArea = el('textarea', '', { readonly: 'readonly', 'aria-label': '事件紀錄' });
    button(r6, '顯示最近紀錄', function () {
      var lines = ['版本 ' + site.version + ' ' + site.buildType, '瀏覽器：' + root.navigator.userAgent, '狀態 ' + game.getState() + '，局 ' + game.getAttempt() + '，已結算 ' + game.getSettledCount()];
      lines.push('最近一次結算資料：' + JSON.stringify(game.getLastDiag()));
      lines.push('紀錄：' + (store.isTestMode() ? '測試紀錄' : '正式紀錄') + ' ' + JSON.stringify(store.getStatus()) + ' ' + JSON.stringify(store.getRecord()));
      game.getLog().slice(-25).forEach(function (x) { lines.push(Math.round(x.t) + ' ' + x.name + ' ' + JSON.stringify(x.info && x.info.result ? { cs: x.info.result.cs, no: x.info.result.eggNo, kind: x.info.result.kind } : x.info)); });
      logArea.value = lines.join('\n'); logArea.select();
    });
    inner.appendChild(logArea);

    section('離開測試');
    var r7 = row();
    button(r7, '回到首頁', function () { game.leaveToHome(); refresh(); });

    function toggle(open) {
      panel.hidden = !open;
      tab.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { refresh(); }
    }
    tab.addEventListener('click', function () { toggle(panel.hidden); });
    game.on('state', refresh);
    game.on('settled', function () { refresh(); });
    refresh();
  }

  JC.loaded['dev/dev-tools.js'] = true;
  if (doc.readyState === 'loading') { doc.addEventListener('DOMContentLoaded', init); } else { init(); }
})(this);
