/* ============================================================
   素材路徑（集中管理）
   - 路徑相對於 index.html；檔名一律小寫英文、數字、連字號。
   - placeholder: true = 暫用素材（非正式設計）；false = 已確認的正式素材。換成別的素材後，依實際情況改這個值。
   - 用「同名檔案覆蓋」就能換圖／換音效，不需要改這個檔案；檔名或副檔名不同時才需要改這裡的路徑
     （例如把 egg-01.png 換成 egg-01.webp，只要把下面那一行的 'assets/eggs/egg-01.png' 改成 'assets/eggs/egg-01.webp'）。
   - w / h 是圖片的「寬 × 高（像素）」，只用來預留版面、避免圖片載入時畫面跳動；換圖後比例不同時，請一併改成新的數字。
   - 煎蛋用的 5 張圖層必須使用同一張 1200 × 1200 透明畫布，各自畫在最終位置，
     鍋子中心 = 畫布中心（600, 600）（詳見 docs/ASSET_LIST.md 與 docs/asset-templates/cooking-alignment-template.svg）。
   - v0.3.0：正式美術與音效已整合（共 34 項，清單與雜湊值見 docs/ASSET_LIST.md）。
     十款角色與「未解鎖剪影」是 PNG（原圖放大，不是向量圖）；品牌圖片是 PNG；煎蛋圖層與成就圖示是 SVG；音效是 MP3／WAV。
   - 工作室正式 Logo 尚未取得：studioLogo 保持 null，頁面改顯示文字「太陽蛋工作室」，不會去載入不存在的檔案。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.config = JC.config || {};
  JC.loaded = JC.loaded || {};

  JC.config.assets = {
    /* 品牌圖片（透明 PNG）。gameLogo：標準字；hero：首頁主視覺；market10th：「春節市集 十週年紀念」標誌；favicon：分頁小圖示 */
    brand: {
      gameLogo:   { src: 'assets/brand/game-logo.png',   placeholder: false, w: 1600, h: 600 },
      hero:       { src: 'assets/brand/hero.png',        placeholder: false, w: 1200, h: 1200 },
      market10th: { src: 'assets/brand/market-10th.png', placeholder: false, w: 1000, h: 1000 },
      favicon:    { src: 'assets/brand/favicon.png',     placeholder: false, w: 512,  h: 512 },
      /* 太陽蛋工作室正式 Logo：尚未提供。維持 null；取得後放進 assets/brand/，在這裡填入路徑與尺寸，例如
         { src: 'assets/brand/studio-logo.png', placeholder: false, w: 800, h: 300 } */
      studioLogo: null
    },
    cooking: {
      pan:       { src: 'assets/cooking/pan.svg',        placeholder: false },
      eggWhole:  { src: 'assets/cooking/egg-whole.svg',  placeholder: false },
      eggShell:  { src: 'assets/cooking/egg-shell.svg',  placeholder: false },
      fryWhite:  { src: 'assets/cooking/fry-white.svg',  placeholder: false },
      fryYolk:   { src: 'assets/cooking/fry-yolk.svg',   placeholder: false }
    },
    /* 十款太陽蛋角色圖：依編號 01–10；使用同一張 1000 × 1000 透明 PNG */
    eggs: [
      { src: 'assets/eggs/egg-01.png', placeholder: false },
      { src: 'assets/eggs/egg-02.png', placeholder: false },
      { src: 'assets/eggs/egg-03.png', placeholder: false },
      { src: 'assets/eggs/egg-04.png', placeholder: false },
      { src: 'assets/eggs/egg-05.png', placeholder: false },
      { src: 'assets/eggs/egg-06.png', placeholder: false },
      { src: 'assets/eggs/egg-07.png', placeholder: false },
      { src: 'assets/eggs/egg-08.png', placeholder: false },
      { src: 'assets/eggs/egg-09.png', placeholder: false },
      { src: 'assets/eggs/egg-10.png', placeholder: false }
    ],
    /* 圖鑑「未解鎖」共用剪影（1 張，十款共用；不會透露任何一款的樣子）：同樣使用 1000 × 1000 透明 PNG */
    eggLocked: { src: 'assets/eggs/egg-locked.png', placeholder: false },
    /* 十項成就圖示：依編號 01–10；200 × 200 透明 SVG。每一張都可以單獨替換。
       隱藏成就在解鎖前，畫面只會載入 achLocked（通用的鎖頭圖示），不會載入它自己的圖示 */
    achievements: [
      { src: 'assets/achievements/ach-01.svg', placeholder: false },
      { src: 'assets/achievements/ach-02.svg', placeholder: false },
      { src: 'assets/achievements/ach-03.svg', placeholder: false },
      { src: 'assets/achievements/ach-04.svg', placeholder: false },
      { src: 'assets/achievements/ach-05.svg', placeholder: false },
      { src: 'assets/achievements/ach-06.svg', placeholder: false },
      { src: 'assets/achievements/ach-07.svg', placeholder: false },
      { src: 'assets/achievements/ach-08.svg', placeholder: false },
      { src: 'assets/achievements/ach-09.svg', placeholder: false },
      { src: 'assets/achievements/ach-10.svg', placeholder: false }
    ],
    achLocked: { src: 'assets/achievements/ach-locked.svg', placeholder: false },

    /* 三種音效（沒有背景音樂）。volume：預設音量 0–1，待實機試聽後再微調（原始音檔不修改，只在這裡調整）。
       crack：按下「下鍋」播一次；fry：煎蛋期間循環；serve：按下「起鍋」（或 30 秒自動起鍋）播一次。
       loop 優先使用 WAV（MP3 的編碼可能在接點造成空隙）。
       注意：iPhone／iPad 的 Safari 不接受網頁設定音量（一律用手機本身的音量），所以 volume 在那裡不會生效（尚待實機驗證）。 */
    sounds: {
      crack: { src: 'assets/sounds/egg-crack.mp3',   volume: 0.65, loop: false, placeholder: false },
      fry:   { src: 'assets/sounds/frying-loop.wav',  volume: 0.55, loop: true,  placeholder: false },
      serve: { src: 'assets/sounds/egg-serve.mp3',   volume: 0.65, loop: false, placeholder: false }
    }
  };

  /* ---------- 取路徑的方法（其他程式一律用這些，不要把路徑寫死在別處） ---------- */

  /* 依蛋款編號（1–10）取角色圖路徑 */
  JC.eggImageSrc = function (no) {
    var a = JC.config.assets.eggs[no - 1];
    return a ? a.src : '';
  };

  /* 未解鎖的蛋款剪影、成就圖示路徑 */
  JC.eggLockedSrc = function () { return JC.config.assets.eggLocked.src; };
  JC.achImageSrc = function (no) {
    var a = JC.config.assets.achievements[no - 1];
    return a ? a.src : '';
  };
  JC.achLockedSrc = function () { return JC.config.assets.achLocked.src; };

  /* 品牌圖片：key = gameLogo | hero | market10th | favicon | studioLogo；沒有這項素材（例如 studioLogo 尚未提供）時回傳 ''（呼叫端不得去載入） */
  JC.brandSrc = function (key) {
    var b = JC.config.assets.brand && JC.config.assets.brand[key];
    return (b && typeof b.src === 'string') ? b.src : '';
  };
  JC.brandSize = function (key) {
    var b = JC.config.assets.brand && JC.config.assets.brand[key];
    return (b && b.w && b.h) ? { w: b.w, h: b.h } : null;
  };

  /* 煎蛋圖層路徑：key = pan | eggWhole | eggShell | fryWhite | fryYolk */
  JC.cookingSrc = function (key) {
    var c = JC.config.assets.cooking && JC.config.assets.cooking[key];
    return (c && typeof c.src === 'string') ? c.src : '';
  };

  /* 音效：key = crack | fry | serve */
  JC.soundSrc = function (key) {
    var s = JC.config.assets.sounds && JC.config.assets.sounds[key];
    return (s && typeof s.src === 'string') ? s.src : '';
  };
  JC.soundVolume = function (key) {
    var s = JC.config.assets.sounds && JC.config.assets.sounds[key], v = s ? s.volume : undefined;     /* 沒有這個音效或音量不是 0–1 的數字：退回 0.6，不會爆音也不會變成無聲 */
    return (typeof v === 'number' && v >= 0 && v <= 1) ? v : 0.6;
  };

  JC.loaded['config/assets.js'] = true;
})(this);
