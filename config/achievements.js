/* ============================================================
   十項成就設定（文字部分）      【規格鎖定】
   來源：SPEC.md v1.0 §4.2（本檔由規格逐字產生）
   - 階段 1 只放文字，尚未有成就系統；判斷邏輯將在階段 2 加入 scripts/。
   - 成就條件屬規格，修改須先經製作人同意。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.config = JC.config || {};
  JC.loaded = JC.loaded || {};

  JC.config.achievements = [
    { no: 1, code: "01", name: "初試蛋啼", condition: "完成第一次煎蛋", hidden: false },
    { no: 2, code: "02", name: "10 年一遇", condition: "精準煎出 10.00 秒", hidden: true },
    { no: 3, code: "03", name: "10 足的蛋癡", condition: "累積完成 10 次煎蛋", hidden: false },
    { no: 4, code: "04", name: "十年如一日", condition: "連續 3 次獲得「10 全 10 美」", hidden: true },
    { no: 5, code: "05", name: "蛋生之初", condition: "剛好煎出 1.00 秒", hidden: true },
    { no: 6, code: "06", name: "下一個十年", condition: "剛好煎出 11.11 秒", hidden: true },
    { no: 7, code: "07", name: "半熟的人生", condition: "蒐集任意 5 款太陽蛋", hidden: false },
    { no: 8, code: "08", name: "物極必反", condition: "同時解鎖 NO.01 與 NO.10", hidden: true },
    { no: 9, code: "09", name: "十年磨一蛋", condition: "第 10、20、30……次挑戰時獲得「10 全 10 美」", hidden: true },
    { no: 10, code: "10", name: "好事成 10", condition: "蒐集全部 10 款太陽蛋", hidden: false }
  ];

  JC.loaded['config/achievements.js'] = true;
})(this);
