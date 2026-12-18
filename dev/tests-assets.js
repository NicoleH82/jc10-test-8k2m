/* ============================================================
   dev/tests-assets.js —— 素材設定檢查（僅開發版；Stage 3C 新增）
   只檢查「設定檔」本身的正確性與一致性（路徑、副檔名、尺寸、音量、取路徑的方法、缺素材時的回傳值）。
   檔案內容（雜湊值、真實尺寸、對位、裁切）由開發環境外部的素材驗證與瀏覽器測試負責，結果記在 docs/TEST_REPORT.md。
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};
  var K = JC.tests, add = K.add, assert = K.assert;
  /* 逐項比較（陣列、物件用 JSON 文字比對）；K.eq 只比單一數字或文字 */
  function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) { throw new Error((msg ? msg + '：' : '') + '不符：實際 ' + JSON.stringify(a) + '，預期 ' + JSON.stringify(b)); } }

  function allEntries() {
    var A = JC.config.assets, out = [], k, i;
    for (k in A.brand) { if (Object.prototype.hasOwnProperty.call(A.brand, k) && A.brand[k]) { out.push({ key: 'brand.' + k, e: A.brand[k], kind: 'brand' }); } }
    for (k in A.cooking) { if (Object.prototype.hasOwnProperty.call(A.cooking, k)) { out.push({ key: 'cooking.' + k, e: A.cooking[k], kind: 'cooking' }); } }
    for (i = 0; i < A.eggs.length; i++) { out.push({ key: 'eggs.' + (i + 1), e: A.eggs[i], kind: 'eggs' }); }
    out.push({ key: 'eggLocked', e: A.eggLocked, kind: 'eggs' });
    for (i = 0; i < A.achievements.length; i++) { out.push({ key: 'achievements.' + (i + 1), e: A.achievements[i], kind: 'achievements' }); }
    out.push({ key: 'achLocked', e: A.achLocked, kind: 'achievements' });
    for (k in A.sounds) { if (Object.prototype.hasOwnProperty.call(A.sounds, k)) { out.push({ key: 'sounds.' + k, e: A.sounds[k], kind: 'sounds' }); } }
    return out;
  }
  var EXT = { brand: /\.png$/, cooking: /\.svg$/, eggs: /\.png$/, achievements: /\.svg$/, sounds: /\.(mp3|wav)$/ };

  add('F-02', 'F 素材', '素材設定：共 34 項、路徑各不相同；全是相對路徑（不含網址、不含 ..、不以 / 開頭）、都在 assets/ 之下、檔名只用小寫英文數字與連字號；副檔名符合類別；全部標示為正式素材（placeholder: false）', function () {
    var list = allEntries(), seen = {}, i, bad = [];
    eq(list.length, 34);
    for (i = 0; i < list.length; i++) {
      var s = list[i].e.src;
      if (typeof s !== 'string' || !s) { bad.push(list[i].key + ' 沒有路徑'); continue; }
      if (seen[s]) { bad.push('路徑重複：' + s); }
      seen[s] = true;
      if (!/^assets\/(brand|cooking|eggs|achievements|sounds)\/[a-z0-9-]+\.[a-z0-9]+$/.test(s)) { bad.push('路徑格式不符：' + s); }
      if (/^(https?:|\/\/|\/)/.test(s) || s.indexOf('..') !== -1) { bad.push('不是相對路徑：' + s); }
      if (!EXT[list[i].kind].test(s)) { bad.push('副檔名與類別不符：' + s); }
      if (list[i].e.placeholder !== false) { bad.push('不是正式素材標記：' + s); }
    }
    eq(bad, [], bad.join('；'));
  }, { v30: 'H3' });

  add('F-03', 'F 素材', '品牌圖片設定：標準字 1600×600、主視覺 1200²、十週年標誌 1000²、分頁圖示 512²；工作室 Logo 尚未提供（null）：取路徑回傳空字串、不會去載入不存在的檔案', function () {
    var B = JC.config.assets.brand;
    eq([B.gameLogo.w, B.gameLogo.h], [1600, 600]); eq([B.hero.w, B.hero.h], [1200, 1200]); eq([B.market10th.w, B.market10th.h], [1000, 1000]); eq([B.favicon.w, B.favicon.h], [512, 512]);
    eq(B.studioLogo, null); eq(JC.brandSrc('studioLogo'), ''); eq(JC.brandSize('studioLogo'), null); eq(JC.brandSrc('nothing'), '');
    eq(JC.brandSrc('gameLogo'), 'assets/brand/game-logo.png'); eq(JC.brandSize('hero'), { w: 1200, h: 1200 });
  }, { v30: 'H3' });

  add('F-04', 'F 素材', '取路徑的方法：蛋款 1–10、未解鎖剪影、成就 1–10、未解鎖成就、煎蛋 5 層、三種音效都回傳設定檔的路徑；編號超出範圍時回傳空字串（不亂猜）', function () {
    var i, A = JC.config.assets;
    for (i = 1; i <= 10; i++) { eq(JC.eggImageSrc(i), 'assets/eggs/egg-' + (i < 10 ? '0' : '') + i + '.png'); eq(JC.achImageSrc(i), 'assets/achievements/ach-' + (i < 10 ? '0' : '') + i + '.svg'); }
    eq(JC.eggImageSrc(0), ''); eq(JC.eggImageSrc(11), ''); eq(JC.achImageSrc(0), ''); eq(JC.achImageSrc(11), '');
    eq(JC.eggLockedSrc(), 'assets/eggs/egg-locked.png'); eq(JC.achLockedSrc(), 'assets/achievements/ach-locked.svg');
    eq(['pan', 'eggWhole', 'eggShell', 'fryWhite', 'fryYolk'].map(JC.cookingSrc), ['assets/cooking/pan.svg', 'assets/cooking/egg-whole.svg', 'assets/cooking/egg-shell.svg', 'assets/cooking/fry-white.svg', 'assets/cooking/fry-yolk.svg']);
    eq(JC.cookingSrc('nothing'), ''); eq(['crack', 'fry', 'serve'].map(JC.soundSrc), ['assets/sounds/egg-crack.mp3', 'assets/sounds/frying-loop.wav', 'assets/sounds/egg-serve.mp3']); eq(JC.soundSrc('nothing'), '');
    eq(A.eggs.length, 10); eq(A.achievements.length, 10);
  }, { v30: 'H3' });

  add('F-05', 'F 素材', '音效音量集中在設定檔：下鍋 0.65、煎蛋 0.55、起鍋 0.65；煎蛋是循環（WAV）、其餘播一次；音量設定錯誤（不是 0–1 的數字）時退回安全預設值，不會爆音', function () {
    var S = JC.config.assets.sounds, saved = S.crack.volume, bad = [-1, 2, NaN, 'loud', null, undefined], i;
    eq([JC.soundVolume('crack'), JC.soundVolume('fry'), JC.soundVolume('serve')], [0.65, 0.55, 0.65]);
    eq([S.crack.loop, S.fry.loop, S.serve.loop], [false, true, false]); assert(/\.wav$/.test(S.fry.src), '循環音效使用 WAV');
    try { for (i = 0; i < bad.length; i++) { S.crack.volume = bad[i]; eq(JC.soundVolume('crack'), 0.6, '壞音量 ' + String(bad[i])); } eq(JC.soundVolume('nothing'), 0.6); }
    finally { S.crack.volume = saved; }
    eq(JC.soundVolume('crack'), 0.65);
  }, { v30: 'H3' });

  JC.loaded['dev/tests-assets.js'] = true;
})(this);
