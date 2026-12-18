/* ============================================================
   scripts/ui.js —— 畫面與操作（只負責「呈現」與「把操作轉給 game.js」）
   - 這裡不計算成績、不判定蛋款；結果頁只顯示 game 回傳的結果單
   - 輸入：以「按下」為準（D-02），同一次手勢不會觸發兩次；鍵盤與輔助技術也能操作
   - v0.3.0：套用正式美術（首頁封面、蛋籤結果頁、圖鑑貼紙、成就印章）、挑戰畫面的音效開關；
     圖片全部由 config/assets.js 取路徑，載入失敗各自退回文字或扁平形狀；圖片與音效都只是呈現，絕不影響計時與結算。
   - v0.2.1：另一個分頁重設紀錄時，本頁「煎蛋中」的這一局會被取消並顯示「這顆蛋就先不算囉」；
     被取消、或結算時發現紀錄已重設（結果單 dropped）的那一局，結果頁只顯示成績，不入帳、不報新蛋與成就。
   - v0.2.0：新增「結果單」顯示（新蛋、新成就、最佳紀錄、收藏進度）、首頁最佳與進度、儲存狀態提示、動態偏好；
     收藏頁、設定、重設、完整收藏祝福在 scripts/ui-collection.js。這裡仍然不計算成績、不判斷成就：
     結果頁只顯示 session.js 交來的「結果單」，離開再回來不會重新計算或重新寫入。
   - v0.1.1：「下鍋！」與「起鍋！」是同一顆按鈕（btnMain），位置與大小不變；
     按下「下鍋！」的瞬間就開始計時（由 game.start 記錄），這裡的動畫只是回饋，不影響計時
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};

  JC.createUI = function (opts) {
    var game = opts.game;
    var store = opts.store;
    var session = opts.session;
    var clock = opts.clock;
    var audio = opts.audio || null;                 /* v0.3.0：音效播放器（可以沒有；沒有就安靜） */
    var doc = opts.doc || root.document;
    var site = JC.config.site;
    var T = JC.t;

    function $(id) { return doc.getElementById(id); }
    function setText(id, text) { var e = $(id); if (e) { e.textContent = text; } }

    var currentScreen = '';
    var inputLockUntil = 0;
    var liveTimer = null;
    var actions = [];             /* 已綁定的操作（用來在手勢結束時統一解除「已處理」標記） */

    /* ---------- 動態偏好 ----------
       設定裡的選項：依系統（預設）／一般動態／減少動態。結果寫在 <html> 的 class：
         force-reduce-motion＝一律減少；force-normal-motion＝一律一般（忽略系統的「減少動態效果」）；都沒有＝依系統。
       DEV 面板的「強制減少動態」優先於設定。動畫架構（styles/motion.css）沒有更動，只是多了一個「一般動態」的例外。 */
    var devForceReduce = false;
    function isReducedMotion() {
      var cl = doc.documentElement.classList;
      if (cl.contains('force-reduce-motion')) { return true; }
      if (cl.contains('force-normal-motion')) { return false; }
      try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
    }
    function applyMotionPref() {
      var cl = doc.documentElement.classList, pref = store ? store.getPrefs().motion : 'system';
      if (devForceReduce || pref === 'reduced') { cl.add('force-reduce-motion'); } else { cl.remove('force-reduce-motion'); }
      if (!devForceReduce && pref === 'normal') { cl.add('force-normal-motion'); } else { cl.remove('force-normal-motion'); }
    }
    function setForceReducedMotion(on) { devForceReduce = !!on; applyMotionPref(); }

    /* ---------- 小工具 ---------- */
    function lockInput() { inputLockUntil = clock.now() + site.timing.inputGuardMs; }

    function announce(text) {
      var live = $('live');
      if (!live) { return; }
      if (liveTimer !== null) { clock.clearTimeout(liveTimer); liveTimer = null; }
      live.textContent = '';
      liveTimer = clock.setTimeout(function () { liveTimer = null; live.textContent = text; }, 60);
    }

    function setDisabled(btn, disabled) {
      btn.setAttribute('aria-disabled', disabled ? 'true' : 'false');
    }

    function focusEl(e) {
      if (!e || typeof e.focus !== 'function') { return; }
      try { e.focus({ preventScroll: true }); } catch (err) { try { e.focus(); } catch (err2) { /* ignore */ } }
    }

    /* ---------- 輸入整合：同一次操作只觸發一次 ---------- */
    function bindAction(btn, handler, options) {
      options = options || {};
      var gesture = false;          /* 這一次「按下」已處理過；之後同一手勢的 click 要忽略 */
      var releaseTimer = null;

      function arm() {
        gesture = true;
        if (releaseTimer !== null) { clock.clearTimeout(releaseTimer); releaseTimer = null; }
      }
      function releaseLater() {
        if (releaseTimer !== null) { clock.clearTimeout(releaseTimer); }
        releaseTimer = clock.setTimeout(function () { gesture = false; releaseTimer = null; }, 400);
      }
      function fire(source, ev) {
        if (btn.getAttribute('aria-disabled') === 'true') { return false; }
        if (!options.noLock && clock.now() < inputLockUntil) { return false; }
        handler(source, ev);
        return true;
      }
      function keyOf(ev) {
        if (ev.key) { return (ev.key === 'Spacebar') ? ' ' : ev.key; }
        return ev.keyCode === 13 ? 'Enter' : (ev.keyCode === 32 ? ' ' : '');
      }

      if (root.PointerEvent) {
        btn.addEventListener('pointerdown', function (ev) {
          if (ev.isPrimary === false) { return; }                              /* 第二根手指等非主要觸控 */
          if (ev.pointerType === 'mouse' && ev.button !== 0) { return; }       /* 滑鼠右鍵、中鍵 */
          arm();                                                               /* 不論這次有沒有被接受，同一手勢的 click 都不再處理 */
          fire('pointer', ev);
        });
      }
      btn.addEventListener('keydown', function (ev) {
        var k = keyOf(ev);
        if (k !== 'Enter' && k !== ' ') { return; }
        ev.preventDefault();
        if (ev.repeat) { return; }                                             /* 按住不放：只算第一下 */
        arm();
        fire('key', ev);
      });
      btn.addEventListener('keyup', function (ev) {
        var k = keyOf(ev);
        if (k === 'Enter' || k === ' ') { ev.preventDefault(); }
      });
      btn.addEventListener('click', function (ev) {
        if (gesture) { ev.preventDefault(); return; }                          /* 同一次手勢已處理 */
        fire('click', ev);                                                     /* 輔助技術或不支援 Pointer 的舊瀏覽器 */
      });

      actions.push({ releaseLater: releaseLater });
    }

    function releaseAllLater() { for (var i = 0; i < actions.length; i++) { actions[i].releaseLater(); } }

    /* ---------- 圖片與失敗備援 ---------- */
    function setupLayerImage(imgId, src) {
      var img = $(imgId);
      var layer = img.parentNode;
      img.addEventListener('error', function () { layer.classList.add('layer--failed'); });
      img.addEventListener('load', function () { layer.classList.remove('layer--failed'); });
      img.src = src;
    }

    /* v0.3.0：一般圖片（品牌圖、角色圖）：先寫好寬高再載入（版面不會跳動）；失敗時在指定元素加上 is-failed，由樣式改用文字或隱藏 */
    function setImg(img, src, sizeKey, failTarget) {
      if (!img) { return; }
      var sz = sizeKey ? JC.brandSize(sizeKey) : null;
      if (sz) { img.setAttribute('width', String(sz.w)); img.setAttribute('height', String(sz.h)); }
      var host = failTarget || img;
      img.addEventListener('error', function () { host.classList.add('is-failed'); });
      img.addEventListener('load', function () { host.classList.remove('is-failed'); });
      if (src) { img.src = src; } else { host.classList.add('is-failed'); }
    }
    /* 預先載入一張圖（結算時先把這顆蛋的角色圖抓好，結果頁一出現就有圖）；失敗就算了，結果頁會自己退回文字 */
    function preloadImage(src) {
      if (!src || typeof root.Image !== 'function') { return; }
      try { var im = new root.Image(); im.src = src; } catch (e) { /* ignore */ }
    }
    function setFavicon() {
      var src = JC.brandSrc('favicon'), head = doc.head, links, i, l;
      if (!src || !head) { return; }
      /* index.html 已經預先放了兩個 <link>；設定檔的路徑若不同才換掉（相同就不動，避免重複下載） */
      links = head.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]');
      var have = { icon: false, touch: false };
      for (i = 0; i < links.length; i++) {
        l = links[i];
        if (l.getAttribute('href') !== src) { l.setAttribute('href', src); }
        if (l.rel === 'icon') { have.icon = true; } else { have.touch = true; }
      }
      if (!have.icon) { l = doc.createElement('link'); l.rel = 'icon'; l.type = 'image/png'; l.href = src; head.appendChild(l); }
      if (!have.touch) { l = doc.createElement('link'); l.rel = 'apple-touch-icon'; l.href = src; head.appendChild(l); }
    }

    /* ---------- 畫面切換 ---------- */
    function showScreen(name, focusTarget) {
      var names = ['home', 'pan', 'result', 'collection'];
      for (var i = 0; i < names.length; i++) { $('screen-' + names[i]).hidden = (names[i] !== name); }
      var changed = (currentScreen !== name);
      var first = (currentScreen === '');
      currentScreen = name;
      doc.body.setAttribute('data-screen', name);
      if (!first) { lockInput(); }                                         /* 第一次顯示首頁不需要鎖 */
      if (changed) { try { root.scrollTo(0, 0); } catch (e) { /* ignore */ } }
      focusEl(focusTarget);
    }

    function setScene(phase) { $('scene').setAttribute('data-phase', phase); }

    /* 挑戰畫面：主按鈕（單一）、提示文字、返回首頁 */
    function setPan(o) {
      setDisabled($('btnMain'), o.mainDisabled);
      setText('btnMain', T(o.mainLabel));
      $('btnMain').setAttribute('data-v', o.view);                           /* 配色依狀態切換：與文字同一個步驟設定，立即同步（styles/main.css） */
      $('panPrompt').setAttribute('data-v', o.view);                         /* 三種提示疊在同一格，只切換哪一句看得見 */
      $('panHint').setAttribute('data-v', o.view);
      /* D-03：煎蛋、起鍋中不提供返回首頁，減少誤觸。用「看不見但保留位置」的方式隱藏（visibility），
         這樣窄螢幕上方列折行的高度不會變，主按鈕與畫面都不會因此位移；看不見的按鈕也不能點、不能用鍵盤選到 */
      $('btnBack').className = o.backHidden ? 'linkbtn is-away' : 'linkbtn';
    }

    /* 挑戰畫面的音效開關（真正的按鈕）：只改偏好；實際的播放／停止由 scripts/audio.js 聽偏好改變來處理，煎蛋途中切換也不影響計時 */
    function renderSoundBtn() {
      var b = $('btnSound'), on = store ? store.getPrefs().sound : true;
      if (!b) { return; }
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.textContent = on ? T('soundBtnOn') : T('soundBtnOff');
      b.setAttribute('aria-label', T('soundBtnLabel') + '：' + (on ? T('setSoundOn') : T('setSoundOff')));
    }

    function hideNotices() { $('noticeInterrupt').hidden = true; $('noticeAuto').hidden = true; }

    /* ---------- 依狀態呈現 ---------- */
    function onState(info) {
      var d = doc.documentElement.style;
      switch (info.state) {
        case 'IDLE':
          coll.closeAllModals();
          hideNotices(); setScene('ready'); renderStats(); renderNotices();
          showScreen('home', $('homeTitle'));
          break;

        case 'PAN_READY':                                                  /* 準備狀態：不計時、不限等待時間、不會自己開始 */
          coll.closeAllModals();
          setScene('ready');
          setPan({ mainDisabled: false, mainLabel: 'btnMainReady', view: 'ready', backHidden: false });
          $('noticeAuto').hidden = true;
          if (currentScreen !== 'pan') { showScreen('pan', $('btnMain')); }
          else { lockInput(); }
          break;

        case 'FRYING':                                                     /* 按下「下鍋！」的同一瞬間：開始計時＋畫面切換（動畫只是回饋） */
          coll.closeAllModals();
          $('noticeInterrupt').hidden = true;
          setScene('frying');
          setPan({ mainDisabled: false, mainLabel: 'btnMainFry', view: 'fry', backHidden: true });
          announce(T('liveStart'));
          break;

        case 'SERVING':
          d.setProperty('--serve-ms', (isReducedMotion() ? site.timing.servingMsReduced : site.timing.servingMs) + 'ms');
          setScene('serving');
          setPan({ mainDisabled: true, mainLabel: 'btnMainServing', view: 'serve', backHidden: true });
          break;

        case 'RESULT':
          coll.closeAllModals();
          fillResult(game.getLastResult());
          var sheet = currentSheet();
          renderResultPanels();
          showScreen('result', $('resultHead'));
          var lr = game.getLastResult();
          var extra = '';
          if (sheet && sheet.record && sheet.era === store.getEra()) {
            if (sheet.record.isNewEgg) { extra += ' ' + T('newEggBadge') + '。'; }
            for (var ai = 0; ai < sheet.record.newAch.length; ai++) { extra += ' ' + T('resNewAch') + '：' + JC.config.achievements[sheet.record.newAch[ai] - 1].name + '。'; }
          }
          if (sheet && sheet.dropped) { extra += ' ' + T('roundVoidNotice'); }
          announce((lr.kind === 'auto' ? T('autoStopNotice') + ' ' : '') + T('liveResult') + ' ' + lr.display + ' ' + T('unitSec') + '，' + (lr.egg ? lr.egg.title : '') + '。' + extra);
          /* 首次集滿十款：只在「這一局」剛好集滿時自動顯示一次完整收藏祝福；之後不會自動彈出 */
          if (sheet && sheet.record && sheet.record.justCompleted && sheet.era === store.getEra()) { coll.openBlessing('result', null); }
          break;
      }
    }

    function onCancelled(info) {
      if (info.reason === 'leave') { return; }                              /* 自己按「返回首頁」不需要提示 */
      var msg = (info.reason === 'reset') ? T('roundVoidNotice') : T('interruptNotice');   /* v0.2.1：另一個分頁重設 → 「這顆蛋就先不算囉」 */
      var n = $('noticeInterrupt');
      n.textContent = msg;
      n.hidden = false;
      announce(msg);
    }

    function fillResult(r) {
      var egg = r && r.egg;
      var box = $('resultEgg');
      box.classList.remove('is-failed');
      if (!egg) {
        setText('resultNo', ''); setText('resultTitle', '—'); setText('resultTime', r ? r.display : '—');
        setText('resultError', ''); setText('resultComment', ''); setText('resultBlessing', '');
        return;
      }
      setText('resultNo', 'NO.' + egg.code);
      setText('resultTitle', egg.title);
      setText('resultTime', r.display);
      setText('resultError', T('errorLine', { err: r.errorDisplay }));
      setText('resultComment', egg.comment);
      setText('resultBlessing', egg.blessing);
      setText('resultEggFallback', 'NO.' + egg.code);
      var img = $('resultEggImg');
      img.alt = egg.name;
      img.src = JC.eggImageSrc(egg.no);
      var an = $('noticeAuto');
      if (r.kind === 'auto') { an.textContent = T('autoStopNotice'); an.hidden = false; } else { an.hidden = true; }
    }

    /* ---------- 個人紀錄的顯示（只讀 store 與 session 的結果，不計算、不寫入） ---------- */
    function fmtBest(rec) { return rec.best === null ? T('statNone') : T('statBestFmt', { sec: JC.rules.formatCs(rec.best) }); }

    function renderStats() {
      var rec = store.getRecord(), R = JC.records;
      setText('homeBest', fmtBest(rec)); setText('homeProg', T('progressFmt', { n: R.collected(rec) }));
      setText('collBest', fmtBest(rec)); setText('collTotal', T('statTotalFmt', { n: R.total(rec) })); setText('collProg', T('progressFmt', { n: R.collected(rec) }));
    }

    var corruptShown = false;
    function renderNotices() {
      var st = store.getStatus(), msgs = [], list = doc.querySelectorAll('.js-store-notice'), i;
      if (st.reason === 'unavailable') { msgs.push(T('storeUnavailable')); }
      else if (st.reason === 'newer') { msgs.push(T('storeNewer')); }
      else if (st.reason === 'write-failed') { msgs.push(T('storeWriteFail')); }
      if (st.resetUnconfirmed) { msgs.push(T('resetUnconfirmedNote')); }        /* v0.3.0：上一次重設的柵欄還沒確認；補確認成功後自動消失 */
      if (corruptShown) { msgs.push(T('storeCorrupt')); }
      for (i = 0; i < list.length; i++) { list[i].textContent = msgs.join(' '); list[i].hidden = (msgs.length === 0); }
    }

    function currentSheet() {
      var d = game.getLastDiag();
      return (session && d) ? session.getSheet(d.attempt) : null;
    }

    /* 結果頁的紀錄區：用結果單顯示「這一局」得到了什麼；重設之後（世代不同）那些提示已不適用，就收起來 */
    function renderResultPanels() {
      var sheet = currentSheet(), rec = store.getRecord(), R = JC.records;
      var valid = !!(sheet && sheet.record && sheet.era === store.getEra());
      var o = valid ? sheet.record : null, i, li, a, ul = $('resAchList');
      $('resNew').hidden = !(o && o.isNewEgg);
      $('resBest').hidden = !(o && o.bestUpdated);
      if (o && o.bestUpdated) {
        setText('resBest', T('resBestUpdated') + ' ' + T('resBestLine', { sec: JC.rules.formatCs(o.best) }));
      }
      while (ul.firstChild) { ul.removeChild(ul.firstChild); }
      var n = o ? o.newAch.length : 0;
      $('resAchBox').hidden = (n === 0);
      for (i = 0; i < n; i++) {
        a = JC.config.achievements[o.newAch[i] - 1];
        li = doc.createElement('li'); li.className = 'ach-new__item';
        var img = doc.createElement('img'); img.alt = ''; img.width = 44; img.height = 44; img.draggable = false;
        img.addEventListener('error', function (ev) { ev.target.style.visibility = 'hidden'; });
        img.src = JC.achImageSrc(a.no); li.appendChild(img);
        var tx = doc.createElement('span'); tx.className = 'ach-new__text';
        var nm = doc.createElement('strong'); nm.textContent = a.name; tx.appendChild(nm);
        var cd = doc.createElement('span'); cd.textContent = a.condition; tx.appendChild(cd);
        li.appendChild(tx); ul.appendChild(li);
      }
      var line = T('resProgressLine', { n: R.collected(rec) });
      var r = game.getLastResult();
      if (r && r.eggNo && rec.counts[r.eggNo - 1] > 0) { line += '・' + T('resEggCountLine', { n: rec.counts[r.eggNo - 1] }); }
      setText('resProgress', line);
      var note = '';
      if (sheet && sheet.blocked) { note = T('resBlocked'); } else if (sheet && sheet.error) { note = T('resNotSaved'); } else if (sheet && sheet.dropped) { note = T('roundVoidNotice'); }
      setText('resNote', note); $('resNote').hidden = (note === '');
    }

    /* 紀錄有變動（本分頁結算、重設、另一個分頁修改）：同步所有畫面 */
    function onStoreChange(info) {
      if (store.hasCorruptNotice()) { store.consumeCorruptNotice(); corruptShown = true; }
      if (info && info.kind === 'prefs') { applyMotionPref(); renderSoundBtn(); coll.syncSettings(); return; }
      /* v0.2.1：另一個分頁重設了紀錄，而本頁正在煎蛋 → 取消這一局（回到空鍋並提示），不計入重設後的新紀錄 */
      if (info && info.external && info.eraChanged && game.getState() === 'FRYING') { game.cancelRound('reset'); }
      renderStats(); renderNotices();
      if (game.getState() === 'RESULT') { renderResultPanels(); }
      if (currentScreen === 'collection') { coll.render(); }
      if (info && info.external) { announce(T('storeExternal')); }
    }

    var coll = JC.createCollectionUI({
      doc: doc, clock: clock, game: game, store: store, T: T, $: $, setText: setText,
      bindAction: bindAction, lockInput: lockInput, focusEl: focusEl, announce: announce,
      isLocked: function () { return clock.now() < inputLockUntil; },
      showScreen: showScreen, renderStats: renderStats,
      continueChallenge: function () { game.enterPan(); },
      fallbackFocus: function () {
        return currentScreen === 'result' ? $('resultHead') : (currentScreen === 'collection' ? $('collTitle') : (currentScreen === 'pan' ? $('btnMain') : $('homeTitle')));
      }
    });

    /* ---------- 啟動 ---------- */
    function start() {
      /* 靜態文案 */
      /* 刊頭：工作室名稱（正式標誌尚未提供，studioLogo 為 null，先用文字）＋活動字樣 */
      var studioImg = JC.brandSrc('studioLogo');
      if (studioImg) {
        var sh = $('homeStudio'); sh.textContent = '';
        var sim = doc.createElement('img'); sim.alt = T('studioName'); sim.className = 'mast__logo'; sim.draggable = false;
        sim.addEventListener('error', function () { sh.textContent = T('studioName'); });
        sim.src = studioImg; sh.appendChild(sim);
      } else { setText('homeStudio', T('studioName')); }
      setText('homeEvent', T('eventMarket'));
      setText('homeTitleText', T('gameName'));
      setText('homeTagline', T('tagline'));
      setText('howTitle', T('howTitle'));
      setText('howStep1', T('howStep1'));
      setText('howStep2', T('howStep2'));
      setText('howStep3', T('howStep3'));
      setText('howGoal', T('howGoal'));
      setText('howNote', T('howNote'));
      var views = ['ready', 'fry', 'serve'], keysP = ['panPromptReady', 'panPromptFry', 'panPromptServe'], keysH = ['panHintReady', 'panHintFry', ''];
      for (var vi = 0; vi < views.length; vi++) {                         /* 提示文字：三種狀態的句子一次填好（其中只有一種看得見） */
        $('panPrompt').querySelector('[data-v="' + views[vi] + '"]').textContent = T(keysP[vi]);
        $('panHint').querySelector('[data-v="' + views[vi] + '"]').textContent = keysH[vi] ? T(keysH[vi]) : '';
      }
      setText('btnStart', T('btnStart'));
      setText('homeSoon', T('notYet'));
      setText('verLabel', site.version + (site.buildType === 'dev' ? ' 開發版' : ''));
      if (site.buildType === 'dev') { setText('tempBadge', T('tempBadge')); } else { $('tempBadge').hidden = true; }
      setText('panTitle', T('gameName'));
      setText('btnBack', T('btnBackHome'));
      setText('slipLabel', T('slipLabel'));
      setText('resultHead', T('resultTitle'));
      setText('resultUnit', T('unitSec'));
      setText('labelComment', T('labelComment'));
      setText('labelBlessing', T('labelBlessing'));
      setText('btnAgain', T('btnAgain'));
      setText('btnHome2', T('btnBackHome'));
      setText('homeBestLabel', T('statBest')); setText('homeProgLabel', T('statProgress'));
      setText('btnHomeColl', T('btnCollection')); setText('btnHomeSet', T('btnSettings'));
      setText('btnResColl', T('btnCollection')); setText('btnResSet', T('btnSettings'));
      setText('resNew', T('newEggBadge')); setText('resAchLabel', T('resNewAch'));
      setPan({ mainDisabled: false, mainLabel: 'btnMainReady', view: 'ready', backHidden: false });

      /* 圖片（失敗時各自退回扁平形狀，遊戲仍可玩） */
      var A = JC.config.assets;
      setupLayerImage('imgPan', A.cooking.pan.src);
      setupLayerImage('imgWhite', A.cooking.fryWhite.src);
      setupLayerImage('imgYolk', A.cooking.fryYolk.src);
      setupLayerImage('imgShell', A.cooking.eggShell.src);
      setupLayerImage('imgWhole', A.cooking.eggWhole.src);
      setFavicon();
      setImg($('homeLogo'), JC.brandSrc('gameLogo'), 'gameLogo', $('homeTitle'));      /* 標準字圖片失敗 → 改顯示文字「煎持10秒」 */
      var hero = $('homeHero'); hero.alt = T('heroAlt'); setImg(hero, JC.brandSrc('hero'), 'hero', hero);
      var bm = $('blessMark'); if (bm) { bm.alt = T('markAlt'); }
      $('resultEgg').querySelector('img').addEventListener('error', function () { $('resultEgg').classList.add('is-failed'); });

      /* 操作 */
      bindAction($('btnStart'),  function () { game.enterPan(); });
      /* 單一主按鈕：依目前狀態「下鍋」或「起鍋」。
         - 「下鍋」只擋「剛換到這個畫面」的 0.4 秒（避免上一個畫面的連點誤觸）；
         - 「起鍋」完全不設等待：按下「下鍋」之後立刻再按（獨立的第二次操作）也算數，才能挑戰極短秒數。
         - 同一次手勢（按下→放開→click、鍵盤按住不放）不會連帶觸發「起鍋」：由 bindAction 的手勢旗標與 repeat 檢查負責。 */
      bindAction($('btnMain'), function (src) {
        var st = game.getState();
        if (st === 'PAN_READY') {
          if (clock.now() < inputLockUntil) { return; }
          game.start(src);
        } else if (st === 'FRYING') {
          game.serve(src);
        }
      }, { noLock: true });
      bindAction($('btnSound'),  function () { var r = store.setPrefs({ sound: !store.getPrefs().sound }); renderSoundBtn(); if (r && r.saved === false) { announce(T('prefNotSaved')); } }, { noLock: true });
      bindAction($('btnBack'),   function () { game.leaveToHome(); });
      bindAction($('btnAgain'),  function () { game.enterPan(); });
      bindAction($('btnHome2'),  function () { game.leaveToHome(); });
      bindAction($('btnHomeColl'), function () { coll.openCollection('home'); });
      bindAction($('btnHomeSet'),  function () { coll.openSettings($('btnHomeSet')); });
      bindAction($('btnResColl'),  function () { coll.openCollection('result'); });
      bindAction($('btnResSet'),   function () { coll.openSettings($('btnResSet')); });
      coll.start();
      doc.addEventListener('pointerup', releaseAllLater, true);
      doc.addEventListener('pointercancel', releaseAllLater, true);
      doc.addEventListener('keyup', releaseAllLater, true);

      /* 狀態事件 */
      game.on('state', onState);
      game.on('cancelled', onCancelled);
      game.on('settled', function (info) {                                /* 結算的當下就先抓好這顆蛋的角色圖（只是預載，與成績無關） */
        var r = info && info.result;
        if (r && r.eggNo) { preloadImage(JC.eggImageSrc(r.eggNo)); }
        /* v0.3.1：紀念章不在首頁了，只有「集滿十款」的祝福畫面會用到。已收集 9 款以上才先預載（下一局就可能集滿），其他人完全不會下載這張 938 KB 的圖 */
        if (JC.records.collected(store.getRecord()) >= 9) { preloadImage(JC.brandSrc('market10th')); }
      });
      store.subscribe(onStoreChange);
      if (store.hasCorruptNotice()) { store.consumeCorruptNotice(); corruptShown = true; }
      applyMotionPref(); renderStats(); renderNotices(); renderSoundBtn();

      onState({ state: game.getState() === 'IDLE' ? 'IDLE' : game.getState() });
    }

    return {
      start: start,
      isReducedMotion: isReducedMotion,
      setForceReducedMotion: setForceReducedMotion,
      applyMotionPref: applyMotionPref,
      getCollectionUI: function () { return coll; },
      refresh: function () { onStoreChange({ kind: 'record', external: false }); },
      getScreen: function () { return currentScreen; },
      getInputLockUntil: function () { return inputLockUntil; }
    };
  };

  JC.loaded['scripts/ui.js'] = true;
})(this);
