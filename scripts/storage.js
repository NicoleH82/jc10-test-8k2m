/* ============================================================
   scripts/storage.js —— 本機儲存（localStorage）
   對應階段 0 架構 §5 與製作人 Stage 2 指令第四、五節。不使用資料庫、後端、登入。
   ------------------------------------------------------------
   【儲存什麼】
   - 遊戲紀錄（record）與使用偏好（prefs）分開存在兩個名稱：重設只刪紀錄，偏好不可能被誤刪。
   - 所有名稱都有專屬前綴（sunnyegg-jianchi10:），不會與同網域的其他網頁衝突；
     重設只刪我們自己的名稱，絕不使用「全部清除」。
   - 開發版的測試紀錄使用另一個前綴（sunnyegg-jianchi10:dev:），與正式遊玩紀錄完全隔離。
   【出狀況時】
   - 儲存不可用（無痕、被封鎖、內建瀏覽器限制）→ 暫存模式：資料只在這次開啟的網頁中有效，遊戲照常進行，並提示玩家。
   - 寫入失敗 → 重試一次；仍失敗就以記憶體資料為準（標記「尚未保存」），下次結算時會再試著寫入；不阻擋結果頁。
   - 資料損毀 → 能救的欄位保留、不能救的用預設；先把原始內容備份一份（只備份一次）；只提示一次。
   - 資料版本比程式新 → 不覆寫，改用暫存模式並提示重新整理。
   【多個分頁同時使用（簡單防護，不是百分之百）】
   - 每次結算都是「讀最新 → 計算 → 寫入前再確認沒人改過 → 寫入 → 寫完讀回確認」；發現別的分頁插隊就重算（最多 4 次）。
   - 每份紀錄帶有「寫入序號 rev」與「寫入者代號 w」，用來辨識插隊；「重設世代 era」每次重設加一，
     讓還停在舊結果頁的分頁知道那些「新蛋入手、新成就」提示已經不適用。
   - 另一個分頁改了紀錄（含重設），本分頁會收到通知並更新畫面。
   【v0.2.1：重設與結算不會互相覆蓋（世代柵欄）】
   - 重設時，除了寫入一份空白紀錄，還會把新的世代數字另外寫在一個很小的名稱「…:era」（世代柵欄）。
     重設的順序是「先寫空白紀錄、再寫柵欄、最後讀回確認」（這是設計選擇；測試中把前兩步對調，最後結果也相同，所以順序不是安全的關鍵）。
   - 結算時，寫完紀錄後會再看一次柵欄：若柵欄的世代比我們寫的紀錄新，代表寫入當下別的分頁剛重設，
     我們的寫入可能蓋掉了空白紀錄 → 立刻改寫回空白紀錄、這一局不入帳。
   - 任何讀取紀錄的地方，只要發現「紀錄的世代比柵欄舊」，就一律當成「重設之前留下的舊資料」＝空白，並修正回空白。
     所以不論兩邊的先後順序怎麼交錯，最後的結果都是空白，重設前的舊紀錄不會復原。
   - 一局開始時記下當時的世代；結算時若世代已經不同（期間有人重設過），這一局不入帳。
   - 剩餘限制（無法完全消除，因為 localStorage 沒有「交易」機制）：
     ① 若兩個分頁的「寫入」在同一個極短的瞬間（毫秒以下）真的同時發生，後寫的可能蓋掉先寫的，該局的紀錄可能漏算一局。
     ② 柵欄的保證建立在「瀏覽器讀到的是最新寫入」。自動化測試環境（Chromium）中曾觀察過跨分頁偶爾讀到稍舊的資料，此時柵欄也可能晚一步才生效；各瀏覽器的實際情況尚待驗證。
     實務上極少見；不宣稱已百分之百解決。
   【v0.3.0：重設結果改為四種，「柵欄沒寫成功」不再算重設成功】
   - v0.2.1 的缺口：重設時若「空白紀錄寫成功、但世代柵欄寫失敗」，只要讀回是空白就回報 cleared。
     但沒有柵欄就沒有保護：重設的同一瞬間，另一個分頁手上「重設前開始的一局」若剛好完成寫入，舊紀錄可能又回來。
   - 現在 reset() 回報四種結果（result）：
       cleared      完整成功：紀錄已清空，而且世代柵欄也確實寫入、讀回確認過
       unconfirmed  部分成功／無法確認：這個頁面上的紀錄已經清空，但柵欄沒有確認寫入（或寫完之後讀不回來）。
                    此時舊紀錄「有可能」被另一個分頁的舊結算寫回來；介面會如實告知並提供「再試一次」。
                    之後只要儲存恢復正常，下一次同步或結算會自動補寫柵欄；補寫成功才會取消這個提示（healFence）
       memory-only  這個瀏覽器目前不能保存資料：只清除了本頁的暫時紀錄
       failed       什麼都沒變（reason: write＝寫不進去；conflict＝清除前發現別的分頁剛改過紀錄，為了不蓋掉較新的內容而不動）
   - 寫入前先再確認一次（和結算一樣）：發現別的分頁剛改過就重讀，最多 4 次；仍在變動就不動手（failed／conflict）。
   - 清除後若發現儲存裡已有「世代不比這次新」的非空白紀錄（另一個分頁在重設之後又入帳了新局），不覆寫，採用它並回報 failed／conflict。
   - 重設只動「紀錄、世代柵欄、損毀備份」三個名稱；偏好（音效、動態）與其他網站的資料不會被碰到，失敗時也一樣。
   - 補寫柵欄只在「柵欄比這次重設的世代舊」時才寫，而且只寫這次重設的世代（不會把世代往前推），所以只會讓「重設前開始的舊結果」失效，
     重設後入帳的新紀錄不受影響。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};

  var BASE_PREFIX = 'sunnyegg-jianchi10:';
  var DEV_NS = 'dev:';
  var PREFS_VERSION = 1;
  var MOTION_VALUES = ['system', 'normal', 'reduced'];
  var MAX_TRIES = 4;

  function makeId() {
    var s = '', i, chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    for (i = 0; i < 8; i++) { s += chars.charAt(Math.floor(Math.random() * chars.length)); }
    return s;
  }
  function stamp(rec) { return rec.rev + ':' + rec.w; }
  function isObj(v) { return v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]'; }

  /* 取得瀏覽器的 localStorage；被封鎖時（讀取本身就會丟出錯誤）回傳 null */
  JC.getLocalStorageBackend = function () {
    try { return root.localStorage || null; } catch (e) { return null; }
  };

  JC.createStore = function (opts) {
    opts = opts || {};
    var records = opts.records || JC.records;
    var win = opts.win || null;
    var backend = opts.backend || null;
    var writerId = opts.writerId || makeId();
    var ns = '';                                   /* '' = 正式紀錄；'dev:' = 開發版測試紀錄 */

    var rec = records.blank();                     /* 目前（這個命名空間）的紀錄 */
    var prefs = defaultPrefs();
    var mode = 'persistent';                       /* persistent | memory */
    var reason = '';                               /* memory 時的原因：unavailable | newer | write-failed */
    var dirty = false;                             /* 有進度尚未成功寫入 */
    var lastStamp = '';                            /* 最後一次確認與儲存同步的紀錄標記 */
    var corruptPending = false;                    /* 有一則「部分紀錄無法讀取」尚未提示 */
    var listeners = [];
    var started = false;
    var pendingPrefs = {};                         /* 已在本頁改了、但還沒成功寫進儲存的偏好欄位（sound / motion） */
    var unconfirmedEra = null;                     /* v0.3.0：最近一次重設「柵欄未確認」時的世代；null＝沒有待確認的重設 */

    function recKey() { return BASE_PREFIX + ns + 'record'; }
    function bakKey() { return BASE_PREFIX + ns + 'record.bak'; }
    function fenceKey() { return BASE_PREFIX + ns + 'era'; }          /* v0.2.1 世代柵欄：最近一次重設的世代數字 */
    function prefsKey() { return BASE_PREFIX + 'prefs'; }
    function probeKey() { return BASE_PREFIX + 'probe'; }

    function notify(info) {
      var i, l = listeners.slice();
      for (i = 0; i < l.length; i++) { try { l[i](info); } catch (e) { /* 畫面的錯誤不能影響儲存 */ } }
    }

    /* ---------- 底層讀寫（全部包在錯誤攔截裡） ---------- */
    function rawGet(key) {                          /* → { ok, value } ；value 是字串或 null */
      if (!backend) { return { ok: false, value: null }; }
      try { var v = backend.getItem(key); return { ok: true, value: (v === undefined ? null : v) }; }
      catch (e) { return { ok: false, value: null }; }
    }
    function rawSet(key, value) { try { backend.setItem(key, value); return true; } catch (e) { return false; } }
    function rawRemove(key) { try { backend.removeItem(key); return true; } catch (e) { return false; } }

    function probe() {
      if (!backend) { return false; }
      var k = probeKey(), t = 'p' + writerId;
      try {
        backend.setItem(k, t);
        var ok = (backend.getItem(k) === t);
        backend.removeItem(k);
        return ok;
      } catch (e) { return false; }
    }

    function toMemory(why) { mode = 'memory'; reason = why; }

    /* ---------- 預設偏好 ---------- */
    function defaultPrefs() { return { v: PREFS_VERSION, sound: true, motion: 'system' }; }
    function validatePrefs(raw) {
      var p = defaultPrefs();
      if (!isObj(raw)) { return { prefs: p, newer: false }; }
      if (typeof raw.v === 'number' && raw.v > PREFS_VERSION) { return { prefs: p, newer: true }; }
      if (typeof raw.sound === 'boolean') { p.sound = raw.sound; }
      if (typeof raw.motion === 'string' && MOTION_VALUES.indexOf(raw.motion) !== -1) { p.motion = raw.motion; }
      return { prefs: p, newer: false };
    }

    /* 儲存內容 → 紀錄標記（與 readLatest 用同一套檢查，所以「寫入前再確認」不會因為格式差異誤判） */
    function stampOfValue(value) {
      if (value === null) { return '0:'; }
      var p; try { p = JSON.parse(value); } catch (e) { p = undefined; }
      var r = records.validate(p);
      return r.newer ? '' : stamp(r.record);
    }

    /* 世代柵欄：回傳 { ok, era }；沒有、讀不到或內容不是整數時視為 0（不當成損毀、不備份） */
    function readFence() {
      var g = rawGet(fenceKey());
      if (!g.ok) { return { ok: false, era: 0 }; }
      if (g.value === null || !/^[0-9]{1,9}$/.test(g.value)) { return { ok: true, era: 0 }; }
      return { ok: true, era: parseInt(g.value, 10) };
    }
    function writeFence(era) { var s = String(era); return rawSet(fenceKey(), s) || rawSet(fenceKey(), s); }

    /* v0.3.0：補確認上一次「柵欄未確認」的重設。只在柵欄比該次重設的世代舊時，才把「該次重設的世代」寫進去（不往前推）；
       讀回確認 ≥ 該世代才取消待確認狀態。讀不到、寫不進去就維持待確認，下次再試。 */
    function healFence() {
      if (unconfirmedEra === null || mode !== 'persistent' || !backend) { return; }
      var f = readFence();
      if (!f.ok) { return; }
      if (f.era >= unconfirmedEra) { unconfirmedEra = null; return; }
      if (writeFence(unconfirmedEra)) {
        f = readFence();
        if (f.ok && f.era >= unconfirmedEra) { unconfirmedEra = null; }
      }
    }

    /* ---------- 讀取最新的紀錄（結算與外部變更都用這個） ----------
       回傳 { rec, stamp, absent, failed, newer, stale, fence } ；損毀時已備份並修好。
       v0.2.1：紀錄的世代比柵欄舊 ＝ 那是重設「之前」留下的舊資料 → 當成空白紀錄（stale）；stamp 仍是儲存裡那份實際內容的標記，供寫入前確認用。 */
    function readLatest() {
      var g = rawGet(recKey()), f, b;
      if (!g.ok) { return { rec: null, failed: true }; }
      f = readFence();
      if (g.value === null) { b = records.blank(); b.era = f.era; return { rec: b, stamp: '0:', absent: true, fence: f.era }; }
      var parsed, v;
      try { parsed = JSON.parse(g.value); } catch (e) { parsed = undefined; }
      v = records.validate(parsed);
      if (v.newer) { return { rec: v.record, stamp: '', newer: true, fence: f.era }; }
      if (v.corrupt) {
        if (!rawGet(bakKey()).value) { rawSet(bakKey(), g.value); }            /* 只備份一次，不覆蓋既有備份 */
        corruptPending = true;
      }
      if (f.era > v.record.era) {
        b = records.blank(); b.era = f.era; b.rev = v.record.rev;
        return { rec: b, stamp: stamp(v.record), stale: true, fence: f.era, corrupt: v.corrupt };
      }
      return { rec: v.record, stamp: stamp(v.record), corrupt: v.corrupt, fence: f.era };
    }

    /* 把讀到的結果採用為本頁的紀錄；損毀或「重設前的舊資料」會順手改寫成乾淨的版本，之後讀取就不會再碰到 */
    function adopt(r) {
      mode = 'persistent'; reason = '';
      rec = r.rec; lastStamp = r.stamp; dirty = false;
      if (r.corrupt || r.stale) {
        rec.rev = rec.rev + 1; rec.w = writerId;
        if (rawSet(recKey(), JSON.stringify(rec))) { lastStamp = stamp(rec); } else { dirty = r.corrupt ? true : dirty; }
      }
    }

    /* ---------- 載入（啟動、切換命名空間、別的分頁改了資料時） ---------- */
    function load() {
      if (!backend) { toMemory('unavailable'); return; }
      if (mode === 'persistent') { healFence(); }                        /* 先補確認柵欄，再讀取：補好後，被舊結算寫回的舊資料會被當成空白 */
      var r = readLatest();
      if (r.failed) { toMemory('unavailable'); return; }
      if (r.newer) { rec = r.rec; toMemory('newer'); return; }
      adopt(r);
    }

    function loadPrefs() {
      var base = defaultPrefs(), k, g, parsed;
      if (backend) {
        g = rawGet(prefsKey());
        if (g.ok && g.value !== null) {
          try { parsed = JSON.parse(g.value); } catch (e) { parsed = undefined; }
          base = validatePrefs(parsed).prefs;
        }
      }
      for (k in pendingPrefs) {                       /* v0.2.1：本頁改了但還沒存成功的設定，不能被儲存裡的舊值蓋掉 */
        if (Object.prototype.hasOwnProperty.call(pendingPrefs, k)) { base[k] = prefs[k]; }
      }
      prefs = base;
    }

    function init() {
      if (!probe()) { toMemory('unavailable'); rec = records.blank(); }
      else { load(); }
      loadPrefs();
      if (!started && win && typeof win.addEventListener === 'function') {
        win.addEventListener('storage', onStorageEvent);
      }
      started = true;
    }

    /* 另一個分頁改了我們的名稱：重新讀取並通知畫面 */
    function onStorageEvent(ev) {
      if (!ev) { return; }
      if (ev.storageArea && backend && ev.storageArea !== backend) { return; }
      var k = ev.key;
      if (k === null || k === recKey() || k === fenceKey()) {
        var beforeEra = rec.era;
        if (mode === 'persistent') { load(); }
        notify({ kind: 'record', external: true, eraChanged: rec.era !== beforeEra });
      } else if (k === prefsKey()) {
        loadPrefs();
        notify({ kind: 'prefs', external: true });
      }
    }

    /* 主動同步：開始新的一局之前，確認自己手上的世代是儲存裡最新的（避免別的分頁剛重設、通知還沒到）。
       只有儲存內容和我們上次同步的不一樣時才採用，所以「寫入失敗、尚未保存」的進度不會被誤丟。 */
    function sync(opts) {
      if (mode !== 'persistent' || !backend) { return { changed: false, eraChanged: false }; }
      healFence();
      var latest = readLatest(), before = rec.era, changed, eraChanged;
      if (latest.failed || latest.newer) { return { changed: false, eraChanged: false }; }
      if (latest.stamp === lastStamp && latest.rec.era === rec.era) { return { changed: false, eraChanged: false }; }
      adopt(latest);
      eraChanged = rec.era !== before; changed = true;
      notify({ kind: 'record', external: true, eraChanged: (opts && opts.silent) ? false : eraChanged });
      return { changed: changed, eraChanged: eraChanged };
    }

    /* ---------- 一局結算：讀最新 → 計算 → 寫入前再確認 → 寫入 → 讀回確認 → 再看一次世代柵欄 ----------
       expect（選用）：{ era } 這一局「開始」時的重設世代。結算時若紀錄的世代已經不同（期間有人重設過），這一局不入帳（dropped: 'reset'）。 */
    function commitSettlement(cs, expect) {
      var tries = 0, retries = 0, base, next, out, g1, g2, f1, f2, parsed, latest, saved, wrote, blankNext;
      var expectEra = (expect && typeof expect.era === 'number') ? expect.era : null;
      while (true) {
        tries++;
        if (mode === 'persistent') {
          latest = readLatest();
          if (latest.failed) { toMemory('unavailable'); latest = null; }
          else if (latest.newer) { rec = latest.rec; toMemory('newer'); latest = null; }
        } else { latest = null; }

        if (latest === null) {                                              /* 暫存模式：只更新記憶體 */
          if (expectEra !== null && rec.era !== expectEra) { return voided(); }
          out = records.apply(rec, cs, opts.rules || JC.rules);
          next = out.record; next.rev = rec.rev + 1; next.w = writerId;
          rec = next; dirty = true;
          notify({ kind: 'record', external: false });
          return { ok: true, saved: false, outcome: withEra(out.outcome, next), retries: retries };
        }

        /* 這一局開始之後，紀錄被重設過：不入帳，也不碰儲存（本頁改用重設後的空白紀錄） */
        if (expectEra !== null && latest.rec.era !== expectEra) {
          adopt(latest);
          return voided();
        }

        /* 基底：通常是儲存裡最新的；若本分頁有「寫入失敗、尚未保存」的進度，而儲存內容還是我們上次同步的樣子（沒有別人動過、也沒有重設），就用記憶體的進度 */
        base = latest.rec;
        if (dirty && latest.stamp === lastStamp && rec.rev >= base.rev && rec.era === base.era) { base = rec; }
        out = records.apply(base, cs, opts.rules || JC.rules);
        next = out.record;
        next.rev = Math.max(base.rev, latest.rec.rev) + 1; next.w = writerId; next.era = base.era;

        /* 寫入前再確認：從「讀最新」到現在，沒有別的分頁插隊，也沒有重設 */
        g1 = rawGet(recKey()); f1 = readFence();
        if (((g1.ok && stampOfValue(g1.value) !== latest.stamp) || (f1.ok && f1.era !== latest.fence)) && tries < MAX_TRIES) { retries++; continue; }

        wrote = rawSet(recKey(), JSON.stringify(next));
        if (!wrote) { wrote = rawSet(recKey(), JSON.stringify(next)); }   /* 失敗就重試一次 */
        if (!wrote) {
          /* 仍失敗：以記憶體資料為準，不阻擋結果頁；下次結算再嘗試寫入 */
          rec = next; dirty = true; reason = 'write-failed';
          notify({ kind: 'record', external: false });
          return { ok: true, saved: false, outcome: withEra(out.outcome, next), retries: retries };
        }

        /* 寫完讀回確認：若同序號但寫入者不同，代表我們的寫入被另一個分頁同時的寫入蓋掉 → 重算 */
        g2 = rawGet(recKey()); saved = true;
        if (g2.ok && g2.value !== null) {
          try { parsed = JSON.parse(g2.value); } catch (e) { parsed = null; }
          if (parsed && parsed.rev === next.rev && parsed.w !== next.w && tries < MAX_TRIES) { saved = false; }
        }
        if (!saved) { retries++; continue; }

        /* 再看一次世代柵欄：寫入當下若剛好有分頁重設，我們的舊世代紀錄可能蓋掉了它的空白紀錄 → 改寫回空白、這一局不入帳 */
        f2 = readFence();
        if (f2.ok && f2.era > next.era) {
          blankNext = records.blank(); blankNext.rev = next.rev + 1; blankNext.w = writerId; blankNext.era = f2.era;
          if (rawSet(recKey(), JSON.stringify(blankNext))) { lastStamp = stamp(blankNext); } else { lastStamp = stamp(next); }   /* 寫不進去也沒關係：舊世代的紀錄會被其他讀取者當成空白 */
          rec = blankNext; dirty = false; reason = '';
          return voided();
        }

        rec = next; lastStamp = stamp(next); dirty = false;
        reason = '';
        healFence();                                                        /* 儲存已恢復正常：順便補確認上一次重設的柵欄 */
        notify({ kind: 'record', external: false });
        return { ok: true, saved: true, outcome: withEra(out.outcome, next), retries: retries };
      }
    }
    function withEra(outcome, next) { outcome.era = next.era; return outcome; }
    function voided() {
      notify({ kind: 'record', external: false, voided: true });
      return { ok: true, saved: false, dropped: 'reset', outcome: null, retries: 0 };
    }

    /* ---------- 重設個人遊戲紀錄（只動紀錄；偏好與其他網站的資料完全不動） ----------
       v0.3.0：依「實際讀回的結果」回報四種情況（詳見檔案開頭的說明），不再把「柵欄沒寫成功」說成成功：
         cleared      完整成功（紀錄是空白，且世代柵欄 ≥ 這次重設的世代，讀回確認過）
         unconfirmed  部分成功／無法確認（reason: fence＝柵欄沒寫成功；readback＝寫完後讀不回來）：本頁改用空白紀錄，並記下待確認的世代
         memory-only  這個瀏覽器目前不能保存資料：只清除了本頁的暫時紀錄；不碰儲存
         failed       什麼都沒變（reason: write＝寫不進去、讀回仍是舊紀錄；conflict＝別的分頁剛改過紀錄，為了不蓋掉較新的內容而不動）
       順序：讀最新 → 寫入前再確認 → 寫空白紀錄（寫不進去才改用刪除）→ 寫世代柵欄 → 讀回確認。
       為什麼用「寫空白」而不是只刪除：舊分頁手上的舊資料不可能把紀錄「復原」回來（它們下次結算會先讀到這份空白紀錄與世代）。 */
    function isBlankRecord(r) { return records.total(r) === 0 && r.best === null && r.ach.length === 0; }

    function reset() {
      var rev = rec.rev, era = rec.era, tries = 0, latest, g1, f1, next, newEra, json;
      var wroteRec, removed = false, wroteFence, verify, fv, fenceOk;

      if (mode === 'persistent') {
        while (true) {
          tries++;
          latest = readLatest();
          if (latest.failed) { toMemory('unavailable'); break; }
          if (latest.newer) { toMemory('newer'); break; }
          rev = Math.max(rec.rev, latest.rec.rev); era = Math.max(rec.era, latest.rec.era, latest.fence || 0);
          /* 寫入前再確認：從「讀最新」到現在，沒有別的分頁改過紀錄或重設（和結算用同一套檢查） */
          g1 = rawGet(recKey()); f1 = readFence();
          if ((g1.ok && stampOfValue(g1.value) !== latest.stamp) || (f1.ok && f1.era !== latest.fence)) {
            if (tries < MAX_TRIES) { continue; }
            return { ok: true, saved: false, result: 'failed', reason: 'conflict' };      /* 一直有人在改：不動手，避免蓋掉較新的內容 */
          }
          break;
        }
      }
      newEra = era + 1;
      next = records.blank(); next.rev = rev + 1; next.w = writerId; next.era = newEra;

      if (mode !== 'persistent') {                                  /* 暫存模式：只有本頁的記憶體紀錄可以清 */
        rec = next; dirty = true; corruptPending = false; unconfirmedEra = null;
        notify({ kind: 'record', external: false, reset: true });
        return { ok: true, saved: false, result: 'memory-only' };
      }

      json = JSON.stringify(next);
      wroteRec = rawSet(recKey(), json) || rawSet(recKey(), json);
      if (!wroteRec) { removed = rawRemove(recKey()); }             /* 寫不進去才改用刪除；下面的世代柵欄會讓留下來的舊紀錄失效 */
      wroteFence = writeFence(newEra);
      verify = readLatest(); fv = readFence();

      if (verify.failed || !fv.ok) {                                /* 寫完之後讀不回來：不知道實際狀況 */
        if (!wroteRec && !removed && !wroteFence) { return { ok: true, saved: false, result: 'failed', reason: 'write' }; }   /* 什麼都沒寫成：維持原樣 */
        rec = next; lastStamp = stamp(next); dirty = false; corruptPending = false; unconfirmedEra = newEra;
        notify({ kind: 'record', external: false, reset: true });
        return { ok: true, saved: false, result: 'unconfirmed', reason: 'readback' };
      }
      if (verify.newer) {                                           /* 儲存裡出現較新版本的資料：絕不覆寫 */
        rec = verify.rec; toMemory('newer');
        notify({ kind: 'record', external: false });
        return { ok: true, saved: false, result: 'failed', reason: 'conflict' };
      }
      if (!isBlankRecord(verify.rec)) {
        if (verify.rec.era >= newEra) {                             /* 另一個分頁在重設之後已經入帳了新局：保護較新的資料，不覆寫 */
          adopt(verify);
          notify({ kind: 'record', external: false });
          return { ok: true, saved: false, result: 'failed', reason: 'conflict' };
        }
        return { ok: true, saved: false, result: 'failed', reason: 'write' };    /* 沒清掉：本頁紀錄原樣保留，不假裝成功 */
      }

      fenceOk = fv.era >= newEra;                                   /* 柵欄確實生效（也接受別的分頁已經重設到更新的世代） */
      adopt(verify);                                                /* 若還有舊紀錄殘留（只有柵欄生效）就順手改寫成空白 */
      rawRemove(bakKey());                                          /* 損毀備份也是個人遊戲紀錄，一併清除 */
      corruptPending = false; reason = '';
      unconfirmedEra = fenceOk ? null : newEra;
      notify({ kind: 'record', external: false, reset: true });
      return fenceOk ? { ok: true, saved: true, result: 'cleared' }
                     : { ok: true, saved: false, result: 'unconfirmed', reason: 'fence' };
    }

    /* ---------- 偏好 ----------
       v0.2.1：以「本頁記憶體裡目前的偏好」為準。寫進儲存失敗時，改過的設定仍然留在記憶體、這一次使用都有效；
       之後再改另一項設定，不會被儲存裡的舊值蓋掉（pendingPrefs 記著哪些欄位還沒存成功）。
       儲存裡若有別的分頁較新的偏好，只採用「本頁沒有未保存改動」的欄位。 */
    function setPrefs(patch) {
      var cur = { v: PREFS_VERSION, sound: prefs.sound, motion: prefs.motion }, saved = false, newer = false, g, parsed, vp, k;
      if (backend) {
        g = rawGet(prefsKey());
        if (g.ok && g.value !== null) {
          try { parsed = JSON.parse(g.value); } catch (e) { parsed = undefined; }
          vp = validatePrefs(parsed); newer = vp.newer;
          if (!newer) {
            for (k in vp.prefs) {
              if (Object.prototype.hasOwnProperty.call(vp.prefs, k) && k !== 'v' && !Object.prototype.hasOwnProperty.call(pendingPrefs, k)) { cur[k] = vp.prefs[k]; }
            }
          }
        }
      }
      if (patch && typeof patch.sound === 'boolean') { cur.sound = patch.sound; pendingPrefs.sound = true; }
      if (patch && typeof patch.motion === 'string' && MOTION_VALUES.indexOf(patch.motion) !== -1) { cur.motion = patch.motion; pendingPrefs.motion = true; }
      prefs = cur;
      if (backend && !newer) { saved = rawSet(prefsKey(), JSON.stringify(cur)) || rawSet(prefsKey(), JSON.stringify(cur)); }
      if (saved) { pendingPrefs = {}; }
      notify({ kind: 'prefs', external: false });
      return { ok: true, saved: saved };
    }
    function prefsPending() { var k; for (k in pendingPrefs) { if (Object.prototype.hasOwnProperty.call(pendingPrefs, k)) { return true; } } return false; }

    /* ---------- 命名空間（開發版測試紀錄）與後端（開發版模擬儲存失敗） ---------- */
    function fresh() { rec = records.blank(); dirty = false; lastStamp = ''; corruptPending = false; mode = 'persistent'; reason = ''; unconfirmedEra = null; }
    function useNamespace(newNs) {
      ns = newNs || '';
      fresh();
      if (backend) { load(); } else { toMemory('unavailable'); }
      notify({ kind: 'record', external: false, namespace: true });
    }
    function setBackend(b) {
      backend = b || null; fresh();
      if (!probe()) { toMemory('unavailable'); } else { load(); }
      loadPrefs();
      notify({ kind: 'record', external: false, backend: true });
    }
    /* 開發版：把紀錄重新讀進來檢查（用在「寫入損毀資料」之後） */
    function reload() {
      fresh();
      if (!backend || !probe()) { toMemory('unavailable'); } else { load(); }
      notify({ kind: 'record', external: false, reload: true });
    }

    init();

    return {
      getRecord: function () { return records.clone(rec); },
      getEra: function () { return rec.era; },
      commitSettlement: commitSettlement,
      sync: sync,
      reset: reset,
      getPrefs: function () { return { v: prefs.v, sound: prefs.sound, motion: prefs.motion }; },
      setPrefs: setPrefs,
      subscribe: function (fn) { listeners.push(fn); },
      getStatus: function () {
        return { mode: mode, reason: reason, dirty: dirty, namespace: ns, test: ns !== '', writerId: writerId,
                 persistent: (mode === 'persistent' && reason !== 'write-failed'), prefsPending: prefsPending(), resetUnconfirmed: unconfirmedEra !== null };
      },
      /* 「部分紀錄無法讀取，已重新整理」只提示一次 */
      consumeCorruptNotice: function () { var v = corruptPending; corruptPending = false; return v; },
      hasCorruptNotice: function () { return corruptPending; },
      isTestMode: function () { return ns === DEV_NS; },
      useNamespace: useNamespace, setBackend: setBackend, reload: reload,
      /* 開發與測試用：目前使用的儲存名稱 */
      keys: function () { return { record: recKey(), backup: bakKey(), era: fenceKey(), prefs: prefsKey(), probe: probeKey() }; },
      getBackend: function () { return backend; }
    };
  };

  JC.storage = { BASE_PREFIX: BASE_PREFIX, DEV_NS: DEV_NS, PREFS_VERSION: PREFS_VERSION };
  JC.loaded['scripts/storage.js'] = true;
})(this);
