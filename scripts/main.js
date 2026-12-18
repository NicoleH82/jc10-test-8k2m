/* ============================================================
   scripts/main.js —— 啟動
   1. 先檢查所有檔案都正常載入、設定內容完整（有問題就顯示白話的「錯誤說明面板」，不會一片空白）
   2. 建立遊戲、本機儲存（紀錄）、結算閘門與畫面
   3. 接上「頁面隱藏／離開」事件（中斷判定的主要依據，D-04）
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};

  var REQUIRED_FILES = [
    'config/site.js', 'config/eggs.js', 'config/achievements.js', 'config/texts.js', 'config/assets.js',
    'scripts/rules.js', 'scripts/records.js', 'scripts/storage.js', 'scripts/game.js', 'scripts/session.js',
    'scripts/audio.js', 'scripts/ui-collection.js', 'scripts/ui.js'
  ];
  var REQUIRED_TEXT_KEYS = [
    'gameName', 'tagline', 'studioName', 'autoStopNotice', 'interruptNotice', 'eventLabel', 'tempBadge',
    'howTitle', 'howStep1', 'howStep2', 'howStep3', 'howGoal', 'howNote', 'btnStart', 'notYet', 'btnBackHome', 'eventMarket', 'heroAlt', 'markAlt', 'slipLabel', 'soundBtnOn', 'soundBtnOff', 'soundBtnLabel',
    'panPromptReady', 'panHintReady', 'panPromptFry', 'panHintFry', 'panPromptServe', 'btnMainReady', 'btnMainFry', 'btnMainServing',
    'liveStart', 'liveCancel', 'liveResult', 'resultTitle', 'labelTime', 'unitSec', 'errorLine',
    'labelComment', 'labelBlessing', 'btnAgain',
    'newEggBadge', 'collectNote', 'completeTitle', 'completeLine1', 'completeLine2', 'completeLine3', 'resetTitle', 'resetBody',
    'btnCollection', 'btnSettings', 'statBest', 'statProgress', 'statTotal', 'statNone', 'statBestFmt', 'statTotalFmt', 'progressFmt',
    'collectionTitle', 'tabEggs', 'tabAch', 'btnBackFromColl', 'eggCountFmt', 'eggLockedAlt', 'eggLockedLabel', 'labelRange', 'labelCount', 'btnClose',
    'achHiddenName', 'achHiddenNote', 'achUnlocked', 'achLockedLabel', 'achProgressFmt', 'achSummaryFmt', 'achIconAlt', 'achLockedAlt',
    'resNewAch', 'resBestUpdated', 'resBestLine', 'resProgressLine', 'resEggCountLine', 'resNotSaved', 'resBlocked',
    'settingsTitle', 'setSound', 'setSoundOn', 'setSoundOff', 'setSoundNote', 'setMotion', 'motionSystem', 'motionNormal', 'motionReduced',
    'setRecord', 'setRecordNote', 'btnReset', 'btnResetOk', 'btnCancel', 'resetDone', 'setVersion',
    'storeUnavailable', 'storeWriteFail', 'storeNewer', 'storeCorrupt', 'storeExternal',
    'roundVoidNotice', 'resetFailed', 'resetMemoryOnly', 'btnResetRetry', 'prefNotSaved', 'resetUnconfirmed', 'resetUnconfirmedNote', 'resetConflict',
    'btnBlessResult', 'btnBlessColl', 'btnBlessContinue', 'btnBlessReview', 'blessSoon'
  ];
  var COOKING_KEYS = ['pan', 'eggWhole', 'eggShell', 'fryWhite', 'fryYolk'];

  function fatal(headline, items, details) {
    if (typeof root.__jcShowFatal === 'function') { root.__jcShowFatal(headline, items, details); return; }
    root.document.body.textContent = headline + '：' + items.join('；');
  }

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  /* 檢查設定；回傳問題清單（空 = 沒問題）。內容用白話寫，方便非工程人員看懂。 */
  function checkConfig() {
    var problems = [], i, k;
    for (i = 0; i < REQUIRED_FILES.length; i++) {
      if (!JC.loaded[REQUIRED_FILES[i]]) { problems.push('這個檔案沒有正常載入：' + REQUIRED_FILES[i] + '（檔案內容可能有語法錯誤，或檔案不見了）'); }
    }
    if (problems.length) { return problems; }

    var errs = JC.rules.validateEggs(JC.config.eggs);
    for (i = 0; i < errs.length; i++) { problems.push('config/eggs.js：' + errs[i]); }

    var ach = JC.config.achievements;
    if (!ach || ach.length !== 10) { problems.push('config/achievements.js：成就數量不是 10'); }

    for (i = 0; i < REQUIRED_TEXT_KEYS.length; i++) {
      k = REQUIRED_TEXT_KEYS[i];
      var item = JC.config.texts[k];
      if (!item || typeof item.t !== 'string' || item.t === '') { problems.push('config/texts.js：缺少或空白的文案「' + k + '」'); }
    }

    var A = JC.config.assets;
    if (!A || !A.cooking) { problems.push('config/assets.js：缺少 cooking 素材設定'); }
    else {
      for (i = 0; i < COOKING_KEYS.length; i++) {
        if (!A.cooking[COOKING_KEYS[i]] || typeof A.cooking[COOKING_KEYS[i]].src !== 'string') { problems.push('config/assets.js：缺少煎蛋圖層「' + COOKING_KEYS[i] + '」的路徑'); }
      }
    }
    if (!A || !A.eggs || A.eggs.length !== 10) { problems.push('config/assets.js：十款蛋圖片的路徑數量不是 10'); }
    if (!A || !A.eggLocked || typeof A.eggLocked.src !== 'string') { problems.push('config/assets.js：缺少「未解鎖剪影」eggLocked 的路徑'); }
    if (!A || !A.achievements || A.achievements.length !== 10) { problems.push('config/assets.js：成就圖示的路徑數量不是 10'); }
    if (!A || !A.achLocked || typeof A.achLocked.src !== 'string') { problems.push('config/assets.js：缺少「未解鎖成就」achLocked 的路徑'); }

    /* v0.3.0：品牌圖與音效設定。缺少只會讓對應畫面退回文字／靜音（遊戲照常進行），但設定檔本身寫壞要讓人看得到 */
    if (!A || !A.brand) { problems.push('config/assets.js：缺少 brand（品牌圖片）設定'); }
    else {
      var bk = ['gameLogo', 'hero', 'market10th', 'favicon'];
      for (i = 0; i < bk.length; i++) {
        if (!A.brand[bk[i]] || typeof A.brand[bk[i]].src !== 'string') { problems.push('config/assets.js：缺少品牌圖片「' + bk[i] + '」的路徑'); }
      }
      if (A.brand.studioLogo !== null && A.brand.studioLogo !== undefined && typeof A.brand.studioLogo.src !== 'string') { problems.push('config/assets.js：studioLogo 要嘛寫 null（尚未提供），要嘛有 src 路徑'); }
    }
    if (!A || !A.sounds) { problems.push('config/assets.js：缺少 sounds（音效）設定'); }
    else {
      var sk = ['crack', 'fry', 'serve'];
      for (i = 0; i < sk.length; i++) {
        var sd = A.sounds[sk[i]];
        if (!sd || typeof sd.src !== 'string') { problems.push('config/assets.js：缺少音效「' + sk[i] + '」的路徑'); }
        else if (!isNum(sd.volume) || sd.volume < 0 || sd.volume > 1) { problems.push('config/assets.js：音效「' + sk[i] + '」的 volume 必須是 0 到 1 之間的數字'); }
      }
    }

    var S = JC.config.site;
    if (!S || !S.timing || !S.guard) { problems.push('config/site.js：缺少 timing 或 guard 設定'); }
    else {
      var tk = ['servingMs', 'servingMsReduced', 'inputGuardMs'];
      for (i = 0; i < tk.length; i++) { if (!isNum(S.timing[tk[i]])) { problems.push('config/site.js：timing.' + tk[i] + ' 必須是數字'); } }
      if (!isNum(S.guard.clockDriftMs) || !isNum(S.guard.lateMs)) { problems.push('config/site.js：guard 的 clockDriftMs、lateMs 必須是數字'); }
    }
    return problems;
  }

  function start() {
    var problems;
    try { problems = checkConfig(); } catch (e) { problems = ['檢查設定時發生錯誤：' + (e && e.message)]; }
    if (problems.length) { fatal('遊戲設定有問題', problems, ''); return; }

    try {
      var site = JC.config.site;
      var clock = JC.createRealClock();
      var ui = null;
      /* 本機儲存：個人紀錄與偏好分開存在 localStorage（被封鎖或不可用時自動改成「暫存模式」，遊戲照常進行） */
      var store = JC.createStore({ backend: JC.getLocalStorageBackend(), win: root });
      var game = JC.createGame({
        clock: clock,
        rules: JC.rules,
        getTiming: function () {
          var r = !!(ui && ui.isReducedMotion());
          return { servingMs: r ? site.timing.servingMsReduced : site.timing.servingMs };
        },
        getGuard: function () { return site.guard; }
      });
      /* 結算閘門：每一局只在「結算」的當下提交一次紀錄。必須先於畫面建立，才能趕在結果頁顯示之前完成 */
      var session = JC.createSession({ game: game, store: store });
      /* 音效（v0.3.0）：只是「聽事件」的旁觀者，建立得比畫面早，下鍋時排在畫面前面被通知；
         但計時起點在 game.start 的第一步就已記下，音效再慢、再失敗，成績都不受影響 */
      var audio = JC.createAudioPlayer({ enabled: store.getPrefs().sound });
      JC.wireAudio({ game: game, store: store, audio: audio, doc: root.document, win: root });
      ui = JC.createUI({ game: game, clock: clock, doc: root.document, store: store, session: session, audio: audio });

      /* 中斷判定的主要依據：頁面真的被隱藏、離開、凍結，或從上一頁快取還原 */
      root.document.addEventListener('visibilitychange', function () {
        if (root.document.visibilityState === 'hidden') { game.onHidden('hidden'); }
      });
      root.addEventListener('pagehide', function () { game.onHidden('pagehide'); });
      root.document.addEventListener('freeze', function () { game.onHidden('freeze'); });
      root.addEventListener('pageshow', function (e) { game.onPageShow(!!(e && e.persisted)); });

      JC.app = { game: game, ui: ui, clock: clock, site: site, store: store, session: session, audio: audio };
      ui.start();
      if (root.__jcBoot && typeof root.__jcBoot.ok === 'function') { root.__jcBoot.ok(); }
    } catch (e) {
      fatal('遊戲啟動時發生錯誤', [String(e && e.message || e)], e && e.stack);
    }
  }

  JC.checkConfig = checkConfig;
  JC.loaded['scripts/main.js'] = true;

  if (root.document.readyState === 'loading') { root.document.addEventListener('DOMContentLoaded', start); }
  else { start(); }
})(this);
