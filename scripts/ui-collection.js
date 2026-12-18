/* ============================================================
   scripts/ui-collection.js —— 我的收藏（圖鑑／成就）、太陽蛋資料、設定、重設確認、完整收藏祝福
   - 只負責「呈現」與把操作轉給 store（scripts/storage.js）；不計算成績、不判斷成就（那是 scripts/records.js）
   - 未解鎖的蛋款只畫「共用剪影＋編號＋文字提示」；DOM 裡不會出現它的封號、名稱、秒數區間、評語、祝福或真實圖片路徑
   - 未解鎖的隱藏成就只畫「隱藏成就 ???＋鎖頭」；DOM 裡不會出現它的名稱、條件或圖示路徑
   - 對話視窗：有焦點陷阱（Tab 不會跑到背景）、Esc 可關閉、背景不可操作、關閉後焦點回到原按鈕
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};

  JC.createCollectionUI = function (host) {
    var doc = host.doc, T = host.T, $ = host.$, setText = host.setText, store = host.store, R = JC.records;
    var returnTo = 'home';            /* 從哪個畫面進入收藏：home | result */
    var activeTab = 'eggs';
    var stack = [];                   /* 開啟中的對話視窗：{ id, opener, onEscape } */
    var blessSource = 'result';
    var detailNo = 0;

    function el(tag, cls, text) {
      var e = doc.createElement(tag);
      if (cls) { e.className = cls; }
      if (text !== undefined && text !== null) { e.textContent = text; }
      return e;
    }
    function clear(node) { while (node.firstChild) { node.removeChild(node.firstChild); } }
    function pic(src, alt, size, wrapCls) {
      var wrap = el('span', wrapCls), img = doc.createElement('img');
      img.alt = alt; img.width = size; img.height = size; img.draggable = false;
      /* v0.3.0：圖鑑與祝福畫面的角色圖是 1000 × 1000 的 PNG，縮小顯示；非同步解碼，避免卡住畫面（舊瀏覽器不認得就直接忽略）。
         不使用 loading="lazy"：這些圖只有在打開收藏／祝福畫面時才會建立，本來就不會在首頁載入；而且延後載入會讓「圖片失敗」的備援時機不穩定 */
      try { img.decoding = 'async'; } catch (e0) { /* ignore */ }
      img.addEventListener('error', function () { wrap.classList.add('is-failed'); });
      img.src = src; wrap.appendChild(img);
      return { wrap: wrap, img: img };
    }

    /* ---------- 對話視窗（堆疊） ---------- */
    var FOCUSABLE = 'button:not([aria-disabled="true"]), input:not([disabled]), select, textarea, a[href], [tabindex]:not([tabindex="-1"])';
    function visible(e) { return !!(e.getClientRects && e.getClientRects().length); }
    function topModal() { return stack.length ? stack[stack.length - 1] : null; }

    function syncBackground() {
      var app = $('app'), open = stack.length > 0, i;
      if (open) { app.setAttribute('aria-hidden', 'true'); } else { app.removeAttribute('aria-hidden'); }
      try { app.inert = open; } catch (e) { /* 舊瀏覽器沒有 inert：靠 aria-hidden 與焦點陷阱 */ }
      for (i = 0; i < stack.length; i++) {
        var m = $('modal-' + stack[i].id), isTop = (i === stack.length - 1);
        if (isTop) { m.removeAttribute('aria-hidden'); } else { m.setAttribute('aria-hidden', 'true'); }
        try { m.inert = !isTop; } catch (e2) { /* 舊瀏覽器沒有 inert：靠 aria-hidden 與焦點陷阱 */ }
      }
      if (open) { doc.documentElement.classList.add('modal-open'); } else { doc.documentElement.classList.remove('modal-open'); }
    }

    function openModal(id, opener, focusId, onEscape) {
      var m = $('modal-' + id);
      if (!m.hidden) { return; }
      m.hidden = false;
      stack.push({ id: id, opener: opener || null, onEscape: onEscape || function () { closeModal(id); } });
      syncBackground();
      host.lockInput();
      var f = focusId ? $(focusId) : m.querySelector('[tabindex="-1"]');
      host.focusEl(f);
      /* 用滑鼠或手指按下開啟時，瀏覽器會在 pointerdown 之後才把焦點交給被按的按鈕；稍後再確認一次，焦點才會停在視窗裡的預設按鈕 */
      host.clock.setTimeout(function () { var t = topModal(); if (t && t.id === id && !m.contains(doc.activeElement)) { host.focusEl(f); } }, 0);
      var panel = m.querySelector('.modal__panel'); if (panel) { panel.scrollTop = 0; }
    }

    function closeModal(id) {
      var i, found = -1;
      for (i = stack.length - 1; i >= 0; i--) { if (stack[i].id === id) { found = i; break; } }
      if (found < 0) { return false; }
      var item = stack.splice(found, 1)[0];
      $('modal-' + id).hidden = true;
      $('modal-' + id).removeAttribute('aria-hidden');
      try { $('modal-' + id).inert = false; } catch (e3) { /* ignore */ }
      syncBackground();
      host.lockInput();
      var op = item.opener;
      if (op && visible(op)) { host.focusEl(op); }
      else { host.focusEl(host.fallbackFocus()); }
      return true;
    }

    function closeAllModals() {
      while (stack.length) {
        var it = stack.pop(), mm = $('modal-' + it.id);
        mm.hidden = true; mm.removeAttribute('aria-hidden');
        try { mm.inert = false; } catch (e4) { /* ignore */ }
      }
      syncBackground();
    }

    doc.addEventListener('keydown', function (ev) {
      var t = topModal();
      if (!t) { return; }
      var k = ev.key || '';
      if (k === 'Escape' || k === 'Esc') { ev.preventDefault(); t.onEscape(); return; }
      if (k !== 'Tab') { return; }
      var m = $('modal-' + t.id), list = [], nodes = m.querySelectorAll(FOCUSABLE), i;
      for (i = 0; i < nodes.length; i++) { if (visible(nodes[i])) { list.push(nodes[i]); } }
      if (!list.length) { ev.preventDefault(); return; }
      var first = list[0], last = list[list.length - 1], cur = doc.activeElement;
      if (!m.contains(cur)) { ev.preventDefault(); host.focusEl(ev.shiftKey ? last : first); return; }
      if (ev.shiftKey && (cur === first || cur === m.querySelector('[tabindex="-1"]'))) { ev.preventDefault(); host.focusEl(last); }
      else if (!ev.shiftKey && cur === last) { ev.preventDefault(); host.focusEl(first); }
    }, true);

    /* ---------- 我的收藏：進入與返回 ---------- */
    function openCollection(from) {
      returnTo = (from === 'result') ? 'result' : 'home';
      render();
      host.showScreen('collection', $('collTitle'));
    }
    function closeCollection() {
      var game = host.game;
      if (returnTo === 'result' && game.getState() === 'RESULT') { host.showScreen('result', $('resultHead')); }
      else { host.showScreen('home', $('homeTitle')); }
    }

    /* ---------- 分頁 ---------- */
    function selectTab(name, focus) {
      activeTab = (name === 'ach') ? 'ach' : 'eggs';
      var te = $('tabEggs'), ta = $('tabAch');
      te.setAttribute('aria-selected', activeTab === 'eggs' ? 'true' : 'false'); te.setAttribute('tabindex', activeTab === 'eggs' ? '0' : '-1');
      ta.setAttribute('aria-selected', activeTab === 'ach' ? 'true' : 'false'); ta.setAttribute('tabindex', activeTab === 'ach' ? '0' : '-1');
      $('panelEggs').hidden = (activeTab !== 'eggs'); $('panelAch').hidden = (activeTab !== 'ach');
      if (focus) { host.focusEl(activeTab === 'eggs' ? te : ta); }
    }

    /* ---------- 圖鑑 ---------- */
    function renderEggs() {
      var rec = store.getRecord(), grid = $('eggGrid'), eggs = JC.config.eggs, i, e, c, li, btn, p;
      var keep = (doc.activeElement && doc.activeElement.getAttribute) ? doc.activeElement.getAttribute('data-no') : null;
      clear(grid);
      for (i = 0; i < eggs.length; i++) {
        e = eggs[i]; c = rec.counts[e.no - 1];
        li = el('li', c > 0 ? 'sticker' : 'sticker sticker--locked');
        if (c > 0) {
          btn = el('button', 'sticker__in'); btn.type = 'button'; btn.setAttribute('data-no', String(e.no));
          btn.setAttribute('aria-label', 'NO.' + e.code + ' ' + e.title + '，' + T('eggCountFmt', { n: c }));
          btn.appendChild(el('span', 'sticker__no', 'NO.' + e.code));
          p = pic(JC.eggImageSrc(e.no), e.name, 96, 'sticker__pic');
          p.wrap.appendChild(el('span', 'sticker__ph', 'NO.' + e.code)); btn.appendChild(p.wrap);
          btn.appendChild(el('span', 'sticker__title', e.title));
          btn.appendChild(el('span', 'sticker__count', T('eggCountFmt', { n: c })));
          (function (no, b) { b.addEventListener('click', function () { if (host.isLocked()) { return; } openDetail(no, b); }); })(e.no, btn);
          li.appendChild(btn);
        } else {                                                           /* 未解鎖：只有編號、共用剪影、「尚未解鎖」與文字提示；不可點 */
          var inner = el('div', 'sticker__in');
          inner.appendChild(el('span', 'sticker__no', 'NO.' + e.code));
          p = pic(JC.eggLockedSrc(), T('eggLockedAlt'), 96, 'sticker__pic');
          p.wrap.appendChild(el('span', 'sticker__ph', '?')); inner.appendChild(p.wrap);
          inner.appendChild(el('span', 'sticker__lock', T('eggLockedLabel')));
          inner.appendChild(el('span', 'sticker__hint', e.hint));
          li.appendChild(inner);
        }
        grid.appendChild(li);
      }
      if (keep) { var again = grid.querySelector('[data-no="' + keep + '"]'); if (again) { host.focusEl(again); } }
      $('btnBlessReview').hidden = (R.collected(rec) < 10);
    }

    /* ---------- 成就 ---------- */
    function renderAch() {
      var rec = store.getRecord(), list = $('achList'), view = R.achievementView(rec), cfg = JC.config.achievements, i, v, a, li, body, n = 0, p;
      clear(list);
      for (i = 0; i < view.length; i++) {
        v = view[i]; a = cfg[i];
        if (v.unlocked) { n++; }
        li = el('li', 'ach ' + (v.unlocked ? 'ach--on' : 'ach--off'));
        if (v.unlocked) { p = pic(JC.achImageSrc(a.no), T('achIconAlt'), 56, 'ach__pic'); }
        else { p = pic(JC.achLockedSrc(), T('achLockedAlt'), 56, 'ach__pic'); }
        p.wrap.appendChild(el('span', 'ach__ph', v.unlocked ? a.code : '?'));
        li.appendChild(p.wrap);
        body = el('div', 'ach__body');
        if (!v.unlocked && v.hidden) {                                   /* 隱藏成就：解鎖前不公開名稱、圖示、條件 */
          body.appendChild(el('p', 'ach__name', T('achHiddenName')));
          body.appendChild(el('p', 'ach__cond', T('achHiddenNote')));
          body.appendChild(el('p', 'ach__status', T('achLockedLabel')));
        } else {
          body.appendChild(el('p', 'ach__name', a.name));
          body.appendChild(el('p', 'ach__cond', a.condition));
          body.appendChild(el('p', 'ach__status', v.unlocked ? T('achUnlocked') : (T('achLockedLabel') + (v.progress ? '・' + T('achProgressFmt', { cur: v.progress.cur, max: v.progress.max }) : ''))));
        }
        li.appendChild(body);
        list.appendChild(li);
      }
      setText('achSummary', T('achSummaryFmt', { n: n }));
    }

    function render() { host.renderStats(); renderEggs(); renderAch(); }

    /* ---------- 太陽蛋資料 ---------- */
    function openDetail(no, opener) {
      var rec = store.getRecord(), e = JC.rules.eggByNo(no), c = rec.counts[no - 1];
      if (!e || c < 1) { return; }                                       /* 沒有收藏的蛋款不能開啟資料 */
      detailNo = no;
      var img = $('detailImg'); img.alt = e.name; img.src = JC.eggImageSrc(no);
      setText('detailNo', 'NO.' + e.code); setText('detailTitle', e.title); setText('detailName', e.name);
      setText('detailRange', e.secs + ' ' + T('unitSec')); setText('detailCount', T('eggCountFmt', { n: c }));
      setText('detailComment', e.comment); setText('detailBless', e.blessing);
      openModal('detail', opener, 'detailTitle');
    }

    /* ---------- 設定 ---------- */
    function syncSettings() {
      var pr = store.getPrefs(), sw = $('setSoundBtn'), radios = doc.querySelectorAll('input[name="motionPref"]'), i;
      sw.setAttribute('aria-checked', pr.sound ? 'true' : 'false');
      sw.textContent = pr.sound ? T('setSoundOn') : T('setSoundOff');
      for (i = 0; i < radios.length; i++) { radios[i].checked = (radios[i].value === pr.motion); }
    }
    function openSettings(opener) {
      syncSettings(); setText('setStatus', store.getStatus().prefsPending ? T('prefNotSaved') : '');
      openModal('settings', opener, 'setTitle');
    }

    /* 重設確認視窗：失敗／未確認的提示與「再試一次」只在那種結果之後出現；每次重新打開都恢復成最初的樣子 */
    function resetFailView(kind) {                                       /* kind：null＝一開始｜'failed'｜'conflict'｜'unconfirmed' */
      var f = $('resetFail'), keys = { failed: 'resetFailed', conflict: 'resetConflict', unconfirmed: 'resetUnconfirmed' };
      f.hidden = !kind; f.textContent = kind ? T(keys[kind]) : '';
      setText('btnResetOk', kind ? T('btnResetRetry') : T('btnResetOk'));
      setText('btnResetCancel', kind === 'unconfirmed' ? T('btnClose') : T('btnCancel'));   /* 已經清空了：「取消」改成「關閉」，免得誤會 */
    }
    function openReset(opener) {
      resetFailView(null);
      openModal('reset', opener, 'btnResetCancel', function () { closeReset(); });
    }
    function closeReset() {
      closeModal('reset');
      /* v0.3.0：關閉「未確認」的提示後，設定視窗仍留一行說明，免得玩家忘了 */
      if (store.getStatus().resetUnconfirmed) { setText('setStatus', T('resetUnconfirmedNote')); }
    }
    /* 依「實際結果」回報，不再一律說成功（v0.2.1），並分出「未確認」（v0.3.0）：
       cleared     紀錄已清空，世代柵欄也確認 → 關閉視窗並說已重設
       unconfirmed 這個頁面已清空，但柵欄沒確認（舊紀錄可能被另一分頁的舊結算寫回）→ 視窗留著，說明原因與「再試一次」
       memory-only 只清除了本頁暫時紀錄（這個瀏覽器目前不能保存）→ 關閉視窗並如實說明
       failed      沒清掉（reason: write）或為了保護別的分頁剛寫入的內容而不動（reason: conflict）→ 視窗留著，顯示原因與「再試一次」，紀錄原樣保留 */
    function doReset() {
      var r = store.reset(), res = r && r.result, kind;
      if (res === 'failed' || res === 'unconfirmed') {
        kind = (res === 'unconfirmed') ? 'unconfirmed' : (r.reason === 'conflict' ? 'conflict' : 'failed');
        resetFailView(kind);
        host.announce(T(kind === 'unconfirmed' ? 'resetUnconfirmed' : (kind === 'conflict' ? 'resetConflict' : 'resetFailed')));
        host.focusEl($('btnResetOk'));
        return;
      }
      closeModal('reset');
      setText('setStatus', '');
      var msg = (res === 'memory-only') ? T('resetMemoryOnly') : T('resetDone');
      host.clock.setTimeout(function () { setText('setStatus', msg); }, 50);   /* 先清空再寫入，讓朗讀器一定會念 */
    }
    /* 設定偏好：存不進去時，設定仍在本頁生效，並如實告知 */
    function applyPref(patch) {
      var r = store.setPrefs(patch);
      syncSettings();
      setText('setStatus', (r && r.saved === false) ? T('prefNotSaved') : '');
    }

    /* ---------- 完整收藏祝福 ---------- */
    function fillBless() {
      var box = $('blessEggs'), i;
      clear(box);
      for (i = 1; i <= 10; i++) {
        var li = el('li', 'bless__egg'), p = pic(JC.eggImageSrc(i), '', 56, 'bless__pic');
        p.wrap.appendChild(el('span', 'bless__ph', String(i))); li.appendChild(p.wrap); box.appendChild(li);
      }
      var bm = $('blessMark');                                           /* 十週年紀念標誌（v0.3.1 起只在這個畫面出現）；載入失敗就不顯示 */
      if (bm) {
        if (!bm.getAttribute('data-wired')) {
          bm.setAttribute('data-wired', '1');
          bm.addEventListener('error', function () { bm.classList.add('is-failed'); });
          bm.addEventListener('load', function () { bm.classList.remove('is-failed'); });
        }
        var msrc = JC.brandSrc('market10th'), msz = JC.brandSize('market10th');
        if (msz && !bm.getAttribute('width')) { bm.setAttribute('width', String(msz.w)); bm.setAttribute('height', String(msz.h)); }   /* 先預留位置，圖慢慢到時版面不會跳動 */
        if (msrc && bm.getAttribute('src') !== msrc) { bm.src = msrc; }
      }
      setText('blessTitle', T('completeTitle')); setText('blessLine1', T('completeLine1'));
      setText('blessLine2', T('completeLine2')); setText('blessLine3', T('completeLine3'));
      setText('blessSoon', T('blessSoon'));
    }
    function openBlessing(source, opener) {
      blessSource = (source === 'collection') ? 'collection' : 'result';
      fillBless();
      setText('btnBlessBack', blessSource === 'collection' ? T('btnBlessColl') : T('btnBlessResult'));
      openModal('bless', opener || null, 'blessTitle', function () { closeModal('bless'); });
    }

    /* ---------- 啟動：文案與操作 ---------- */
    function start() {
      setText('collTitle', T('collectionTitle')); setText('btnCollBack', T('btnBackFromColl')); setText('btnCollSet', T('btnSettings'));
      setText('collBestLabel', T('statBest')); setText('collTotalLabel', T('statTotal')); setText('collProgLabel', T('statProgress'));
      setText('collNote', T('collectNote'));
      setText('tabEggs', T('tabEggs')); setText('tabAch', T('tabAch'));
      setText('btnBlessReview', T('btnBlessReview'));
      setText('detailRangeLabel', T('labelRange')); setText('detailCountLabel', T('labelCount'));
      setText('detailCommentLabel', T('labelComment')); setText('detailBlessLabel', T('labelBlessing')); setText('btnDetailClose', T('btnClose'));
      setText('setTitle', T('settingsTitle')); setText('setSoundLabel', T('setSound')); setText('setSoundNote', T('setSoundNote'));
      setText('setMotionLabel', T('setMotion')); setText('motionSystemLabel', T('motionSystem')); setText('motionNormalLabel', T('motionNormal')); setText('motionReducedLabel', T('motionReduced'));
      setText('setRecordLabel', T('setRecord')); setText('setRecordNote1', T('collectNote')); setText('setRecordNote2', T('setRecordNote'));
      setText('btnResetOpen', T('btnReset')); setText('btnSetClose', T('btnClose'));
      setText('setVer', T('setVersion') + ' ' + JC.config.site.version + (JC.config.site.buildType === 'dev' ? ' 開發版' : ''));
      setText('resetTitle', T('resetTitle')); setText('resetBody', T('resetBody'));
      setText('btnResetCancel', T('btnCancel')); setText('btnResetOk', T('btnResetOk'));
      setText('btnBlessGo', T('btnBlessContinue'));

      host.bindAction($('btnCollBack'), function () { closeCollection(); });
      host.bindAction($('btnCollSet'), function () { openSettings($('btnCollSet')); });
      host.bindAction($('tabEggs'), function () { selectTab('eggs', true); });
      host.bindAction($('tabAch'), function () { selectTab('ach', true); });
      $('collTabs').addEventListener('keydown', function (ev) {                           /* 分頁：左右鍵切換 */
        var k = ev.key;
        if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End') {
          ev.preventDefault();
          selectTab((k === 'ArrowLeft' || k === 'Home') ? 'eggs' : 'ach', true);
        }
      });
      host.bindAction($('btnBlessReview'), function () { openBlessing('collection', $('btnBlessReview')); });

      host.bindAction($('btnDetailClose'), function () { closeModal('detail'); });
      host.bindAction($('btnSetClose'), function () { closeModal('settings'); });
      host.bindAction($('setSoundBtn'), function () { applyPref({ sound: !store.getPrefs().sound }); });
      var radios = doc.querySelectorAll('input[name="motionPref"]'), i;
      for (i = 0; i < radios.length; i++) {
        radios[i].addEventListener('change', function (ev) { if (ev.target.checked) { applyPref({ motion: ev.target.value }); } });
      }
      host.bindAction($('btnResetOpen'), function () { openReset($('btnResetOpen')); });
      host.bindAction($('btnResetCancel'), function () { closeReset(); });
      host.bindAction($('btnResetOk'), function () { doReset(); });

      host.bindAction($('btnBlessBack'), function () { closeModal('bless'); });
      host.bindAction($('btnBlessGo'), function () { closeModal('bless'); host.continueChallenge(); });

      selectTab('eggs', false);
    }

    return {
      start: start, render: render, openCollection: openCollection, closeCollection: closeCollection,
      openSettings: openSettings, openBlessing: openBlessing, closeAllModals: closeAllModals,
      selectTab: selectTab, syncSettings: syncSettings,
      isModalOpen: function () { return stack.length > 0; },
      getOpenModals: function () { var o = [], i; for (i = 0; i < stack.length; i++) { o.push(stack[i].id); } return o; },
      getReturnTo: function () { return returnTo; },
      isSettingsOpen: function () { var i; for (i = 0; i < stack.length; i++) { if (stack[i].id === 'settings') { return true; } } return false; }
    };
  };

  JC.loaded['scripts/ui-collection.js'] = true;
})(this);
