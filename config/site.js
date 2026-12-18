/* ============================================================
   網站與遊戲設定（可調整的數值集中在這裡）
   - 只能改引號裡的文字或數字；不要刪掉逗號、引號、大括號。
   - 秒數區間與成就條件「不在」這裡（屬規格，在 eggs.js / achievements.js）。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.config = JC.config || {};
  JC.loaded = JC.loaded || {};

  JC.config.site = {
    version: 'v0.3.1',
    /* 'dev' = 開發版（有 DEV 測試面板）；'release' = 正式版 */
    buildType: 'dev',

    /* 工作室名稱：規格定案 */
    studioName: '太陽蛋工作室',

    /* 動畫與操作的時間（毫秒）。這些只影響「畫面節奏」，不影響成績判定。
       v0.1.1 起：計時起點是玩家按下「下鍋！」的瞬間，入鍋動畫長度（寫在 styles/motion.css）與計時完全無關，
       所以這裡不再有「打蛋動畫長度」。
       servingMs：起鍋動畫長度（不計入成績）
       inputGuardMs：畫面切換後，短暫不接受點擊，避免連點誤觸（只擋「換畫面之後」的第一下；
                     按下「下鍋！」之後的「起鍋！」完全不受影響，沒有任何等待時間） */
    timing: {
      servingMs: 1100,
      servingMsReduced: 250,
      inputGuardMs: 400
    },

    /* 【暫定測試值】中斷守門設定（D-04：實機驗收後再定案）
       主要依據是「頁面隱藏／離開」事件；以下只是輔助檢查，不會把一般的畫面卡頓當成中斷。
       enabled：是否啟用輔助檢查
       clockDriftMs：單調計時與系統時間的差距超過這個值，視為裝置曾休眠或時間被調整
       lateMs：30 秒計時器「遲到」超過這個值時才會參考 lateOnlyAction
       lateOnlyAction：遲到但沒有任何其他證據時怎麼辦
         'cap'    = 當作前景延遲，成績固定 30.00（預設，完全符合規格）
         'cancel' = 視為中斷（較保守，但可能誤判前景卡頓） */
    guard: {
      enabled: true,
      clockDriftMs: 2000,
      lateMs: 3000,
      lateOnlyAction: 'cap'
    }
  };

  JC.loaded['config/site.js'] = true;
})(this);
