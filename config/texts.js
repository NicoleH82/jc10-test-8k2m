/* ============================================================
   介面文案（集中管理）
   - temp: true  = 【暫用】文案，製作人尚未審稿；之後可分批確認、修改
   - v0.3.0：音效已開放，更新「尚未開放」的說明；新增首頁封面、蛋籤、音效開關的暫用文案（皆標示 temp: true，待製作人審稿）
   - v0.2.1：新增「重設後這顆蛋不算」「重設失敗」「只清除暫時紀錄」「設定沒存成功」等提示（皆為暫用，集中在「儲存狀態提示」與「設定與重設」兩段）
   - v0.2.0：新增收藏、成就、最佳紀錄、設定、重設與完整收藏祝福的文案；其中 SPEC 原文（NEW！新蛋入手、收藏頁說明、好事成 10 祝福、重設確認）已定案、原樣保留（temp: false），其餘為暫用
   - v0.1.1：計時改為「按下下鍋！就開始」，玩法說明、準備與煎蛋中的提示、單一主按鈕文字都已更新（皆為暫用）
   - temp: false = 規格已定案的文案，必須原樣保留（自動測試會逐字比對）
   - 只能改引號裡的文字；不要刪掉逗號、引號、大括號。{err} 之類的大括號是「變數」，請保留。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.config = JC.config || {};
  JC.loaded = JC.loaded || {};

  var T = {
    /* ---- 規格已定案（SPEC.md v1.0；v0.1.1 沒有更動這些） ---- */
    gameName:        { t: '煎持10秒', temp: false },
    tagline:         { t: '十年磨一蛋，十秒見真章。', temp: false },
    studioName:      { t: '太陽蛋工作室', temp: false },
    autoStopNotice:  { t: '為了避免廚房發生不可挽回的意外，系統已強制幫你起鍋。', temp: false },
    interruptNotice: { t: '你離開廚房太久啦！這顆蛋就先不算囉。', temp: false },
    /* v0.2.0：以下 8 則為 SPEC.md v1.0 原文，必須逐字保留（開發版自動測試會逐字比對） */
    newEggBadge:     { t: 'NEW！新蛋入手', temp: false },
    collectNote:     { t: '收藏紀錄保存在目前使用的瀏覽器中，請使用相同瀏覽器繼續蒐集。', temp: false },
    completeTitle:   { t: '好事成 10！', temp: false },
    completeLine1:   { t: '你已經蒐集了全部十款太陽蛋。', temp: false },
    completeLine2:   { t: '有些蛋太嫩，有些蛋太焦，\n有些蛋恰到好處。\n但每一顆蛋，都是獨一無二的存在。', temp: false },
    completeLine3:   { t: '謝謝你陪太陽蛋工作室一起度過這個十週年，願我們的下一個十年，也有各式各樣值得期待的好事發生。', temp: false },
    resetTitle:      { t: '確定要重新開始嗎？', temp: false },
    resetBody:       { t: '你的煎蛋紀錄、太陽蛋收藏及成就將全部清除，且無法復原。', temp: false },

    /* ---- 暫用文案 ---- */
    eventLabel:      { t: '太陽蛋工作室・十週年春節市集', temp: true },   /* 規格 §6.3 的暫定位字樣；十週年性質待製作人確認 */
    tempBadge:       { t: '暫用視覺', temp: true },

    howTitle:        { t: '玩法', temp: true },
    howStep1:        { t: '點一下「下鍋」，正式開始計時。', temp: true },
    howStep2:        { t: '在心裡默數 10 秒，畫面不會顯示時間。', temp: true },
    howStep3:        { t: '覺得剛剛好，再點一下「起鍋」！', temp: true },
    howGoal:         { t: '越接近 10.00 秒，越能煎出一顆完美的太陽蛋。', temp: true },
    howNote:         { t: '最長煎蛋時間維持 30 秒，時間到會自動起鍋。', temp: true },
    btnStart:        { t: '開始挑戰', temp: true },
    notYet:          { t: '尚未開放：分享與收藏紀念圖卡、市集資訊（後續階段加入）。', temp: true },
    /* v0.3.0：首頁封面（刊頭右側的活動字樣、主視覺與紀念標誌的替代文字）、結果頁蛋籤標題、挑戰畫面的音效開關 */
    eventMarket:     { t: '十週年春節市集', temp: true },
    heroAlt:         { t: '鍋子裡煎著一顆太陽蛋的插圖', temp: true },
    markAlt:         { t: '太陽蛋工作室十週年春節市集紀念標誌', temp: true },
    slipLabel:       { t: '新春蛋籤', temp: true },
    soundBtnOn:      { t: '音效：開', temp: true },
    soundBtnOff:     { t: '音效：關', temp: true },
    soundBtnLabel:   { t: '切換音效開關', temp: true },

    btnBackHome:     { t: '返回首頁', temp: true },
    panPromptReady:  { t: '準備好你的十秒了嗎？', temp: true },
    panHintReady:    { t: '按下按鈕，立即開始計時。', temp: true },
    panPromptFry:    { t: '在心裡默數 10 秒……', temp: true },
    panHintFry:      { t: '覺得剛剛好，就起鍋。', temp: true },
    panPromptServe:  { t: '起鍋中……', temp: true },
    btnMainReady:    { t: '下鍋！', temp: true },
    btnMainFry:      { t: '起鍋！', temp: true },
    btnMainServing:  { t: '起鍋中……', temp: true },
    liveStart:       { t: '雞蛋下鍋，開始默數。', temp: true },
    liveCancel:      { t: '這一局已取消，回到空鍋。', temp: true },
    liveResult:      { t: '煎好了，這是你的結果。', temp: true },

    resultTitle:     { t: '煎好了！', temp: true },
    labelTime:       { t: '秒數', temp: true },
    unitSec:         { t: '秒', temp: true },
    errorLine:       { t: '與 10.00 秒相差 {err} 秒', temp: true },
    labelComment:    { t: '評語', temp: true },
    labelBlessing:   { t: '新春祝福', temp: true },
    btnAgain:        { t: '再煎一顆', temp: true },

    eggAltLocked:    { t: '圖片載入失敗', temp: true },

    /* ---- v0.2.0 暫用文案：首頁、結果頁、我的收藏 ---- */
    btnCollection:   { t: '我的收藏', temp: true },
    btnSettings:     { t: '設定', temp: true },
    statBest:        { t: '個人最佳', temp: true },
    statProgress:    { t: '收藏進度', temp: true },
    statTotal:       { t: '有效挑戰', temp: true },
    statNone:        { t: '—', temp: true },
    statBestFmt:     { t: '{sec} 秒', temp: true },
    statTotalFmt:    { t: '{n} 次', temp: true },
    progressFmt:     { t: '{n}/10', temp: true },
    collectionTitle: { t: '我的收藏', temp: true },
    tabEggs:         { t: '太陽蛋圖鑑', temp: true },
    tabAch:          { t: '成就紀錄', temp: true },
    btnBackFromColl: { t: '返回', temp: true },
    btnBackToResult: { t: '返回結果', temp: true },
    eggCountFmt:     { t: '獲得 {n} 次', temp: true },
    eggLockedAlt:    { t: '尚未解鎖的太陽蛋剪影', temp: true },
    eggLockedLabel:  { t: '尚未解鎖', temp: true },
    detailTitle:     { t: '太陽蛋資料', temp: true },
    labelRange:      { t: '秒數區間', temp: true },
    labelCount:      { t: '獲得次數', temp: true },
    btnClose:        { t: '關閉', temp: true },
    achHiddenName:   { t: '隱藏成就 ???', temp: true },
    achHiddenNote:   { t: '達成後才會公開名稱與條件', temp: true },
    achUnlocked:     { t: '已解鎖', temp: true },
    achLockedLabel:  { t: '未解鎖', temp: true },
    achProgressFmt:  { t: '進度 {cur}/{max}', temp: true },
    achSummaryFmt:   { t: '已解鎖 {n}/10', temp: true },
    achIconAlt:      { t: '成就圖示', temp: true },
    achLockedAlt:    { t: '尚未解鎖的成就', temp: true },
    resNewAch:       { t: '新成就解鎖', temp: true },
    resBestUpdated:  { t: '最佳紀錄更新！', temp: true },
    resBestLine:     { t: '個人最佳 {sec} 秒', temp: true },
    resProgressLine: { t: '收藏進度 {n}/10', temp: true },
    resEggCountLine: { t: '這款已獲得 {n} 次', temp: true },
    resNotSaved:     { t: '這一局的結果沒有成功記錄。', temp: true },
    resBlocked:      { t: '測試結果：未寫入正式紀錄。', temp: true },

    /* ---- 設定與重設（暫用） ---- */
    settingsTitle:   { t: '設定', temp: true },
    setSound:        { t: '音效', temp: true },
    setSoundOn:      { t: '開', temp: true },
    setSoundOff:     { t: '關', temp: true },
    setSoundNote:    { t: '音效只會在你按下按鈕之後才播放。音量請用手機或電腦本身的音量調整。', temp: true },
    setMotion:       { t: '動態效果', temp: true },
    motionSystem:    { t: '依系統設定', temp: true },
    motionNormal:    { t: '一般動態', temp: true },
    motionReduced:   { t: '減少動態', temp: true },
    setRecord:       { t: '個人紀錄', temp: true },
    setRecordNote:   { t: '紀錄只保存在這個瀏覽器，不會上傳，也不需要登入。', temp: true },
    btnReset:        { t: '重新開始（重設紀錄）', temp: true },
    btnResetOk:      { t: '確定清除', temp: true },
    btnCancel:       { t: '取消', temp: true },
    resetDone:       { t: '已重設，紀錄已清空，可以重新開始蒐集。', temp: true },
    resetFailed:     { t: '目前無法清除瀏覽器中的紀錄，重新開啟網頁後可能恢復原有資料。請稍後再試。', temp: true },
    resetMemoryOnly: { t: '這個瀏覽器目前無法保存資料，所以只清除了這個頁面上暫時的紀錄；重新開啟網頁後，可能會恢復原有的紀錄。', temp: true },
    btnResetRetry:   { t: '再試一次', temp: true },
    resetUnconfirmed:{ t: '這個頁面上的紀錄已經清空，但瀏覽器沒有完整確認這次重設。如果之後又看到舊紀錄，請先關掉其他開著遊戲的分頁，再按「再試一次」。', temp: true },
    resetUnconfirmedNote:{ t: '上一次重設還沒有完整確認；如果舊紀錄又出現，請到「設定」再重設一次。', temp: true },
    resetConflict:   { t: '剛剛另一個分頁也更新了紀錄；為了不蓋掉比較新的內容，這次沒有清除。請先看看目前的收藏，需要的話再重設一次。', temp: true },
    prefNotSaved:    { t: '這個設定沒有保存成功，只在目前這個網頁有效；重新開啟網頁後可能恢復原狀。', temp: true },
    setVersion:      { t: '版本', temp: true },

    /* ---- 儲存狀態提示（暫用） ---- */
    storeUnavailable:{ t: '目前無法保存紀錄，離開網頁後可能不會保留。', temp: true },
    storeWriteFail:  { t: '剛剛的紀錄沒有保存成功，離開網頁後可能不會保留。', temp: true },
    storeNewer:      { t: '這份紀錄來自較新的版本，為了不破壞它，這次的紀錄只會暫時保留。請更新或重新整理頁面。', temp: true },
    storeCorrupt:    { t: '部分紀錄無法讀取，已重新整理。', temp: true },
    storeExternal:   { t: '偵測到另一個分頁更新了紀錄，已同步最新內容。', temp: true },
    roundVoidNotice: { t: '遊戲紀錄已重新開始，這顆蛋就先不算囉。', temp: true },

    /* ---- 完整收藏祝福的按鈕（暫用；分享與紀念圖卡於階段 4） ---- */
    btnBlessResult:  { t: '返回結果', temp: true },
    btnBlessColl:    { t: '返回收藏', temp: true },
    btnBlessContinue:{ t: '繼續挑戰', temp: true },
    btnBlessReview:  { t: '再看一次完整收藏祝福', temp: true },
    blessSoon:       { t: '紀念圖卡與分享：尚未開放（階段 4）。', temp: true }
  };

  /* 取文案；vars 可替換 {名稱}，例如 JC.t('errorLine', { err: '0.10' }) */
  JC.t = function (key, vars) {
    var item = T[key];
    if (!item) { return '【缺少文案：' + key + '】'; }
    var s = item.t, k;
    if (vars) {
      for (k in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, k)) { s = s.split('{' + k + '}').join(String(vars[k])); }
      }
    }
    return s;
  };
  JC.tIsTemp = function (key) { return !!(T[key] && T[key].temp); };
  JC.config.texts = T;

  JC.loaded['config/texts.js'] = true;
})(this);
