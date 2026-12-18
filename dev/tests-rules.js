/* ============================================================
   dev/tests-rules.js —— 規格對照與秒數規則測試（僅開發版）
   A 組：config 內的文案與規格原文逐字比對（黃金樣本在 dev/golden-spec.js）
   B 組：秒數換算、格式、誤差
   C 組：0.00–30.00 共 3,001 個值全部掃描，每一個值只對應一款蛋
   E 組：蛋款設定檢查器能抓出壞掉的設定
   F 組：素材檔都存在、能載入
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};
  var K = JC.tests, add = K.add, assert = K.assert, eq = K.eq;
  var R = function () { return JC.rules; };

  /* 由黃金樣本「獨立」算出某個百分之一秒對應哪一款蛋（不使用 rules.js 的查表） */
  function goldenEggNo(cs) {
    var hit = [], i, e;
    for (i = 0; i < JC.golden.eggs.length; i++) {
      e = JC.golden.eggs[i];
      if (cs >= e.minCs && cs <= e.maxCs) { hit.push(e.no); }
    }
    if (hit.length !== 1) { throw new Error('黃金樣本中 ' + cs + ' 對應到 ' + hit.length + ' 款蛋'); }
    return hit[0];
  }

  /* ---------------- A 組：規格逐字對照 ---------------- */
  var EGG_FIELDS = ['no', 'code', 'title', 'name', 'secs', 'minCs', 'maxCs', 'face', 'comment', 'blessing', 'hint'];

  add('A-01', 'A 規格對照', '十款蛋的所有欄位與規格原文逐字一致（封號、評語、新春祝福、解鎖提示、秒數區間）', function () {
    var cfg = JC.config.eggs, g = JC.golden.eggs, i, j, f;
    eq(cfg.length, 10, '蛋款數量');
    eq(g.length, 10, '黃金樣本蛋款數量');
    for (i = 0; i < 10; i++) {
      for (j = 0; j < EGG_FIELDS.length; j++) {
        f = EGG_FIELDS[j];
        eq(cfg[i][f], g[i][f], 'NO.' + g[i].code + ' 的「' + f + '」');
      }
    }
    return '10 款 × ' + EGG_FIELDS.length + ' 個欄位全部相符';
  });

  add('A-02', 'A 規格對照', '十項成就（名稱、條件、一般／隱藏）與規格原文一致', function () {
    var cfg = JC.config.achievements, g = JC.golden.achievements, i;
    eq(cfg.length, 10, '成就數量');
    for (i = 0; i < 10; i++) {
      eq(cfg[i].no, g[i].no, '成就編號');
      eq(cfg[i].name, g[i].name, '成就 ' + g[i].no + ' 名稱');
      eq(cfg[i].condition, g[i].condition, '成就 ' + g[i].no + ' 條件');
      eq(cfg[i].hidden, g[i].hidden, '成就 ' + g[i].no + ' 一般／隱藏');
    }
    var hidden = cfg.filter(function (a) { return a.hidden; }).length;
    eq(hidden, 6, '隱藏成就數量');
    return '4 項一般、6 項隱藏';
  });

  add('A-03', 'A 規格對照', '定案文案（名稱、標語、自動起鍋提示、中斷提示、工作室名稱）逐字一致，且未被標成暫用', function () {
    var s = JC.golden.strings, map = { gameName: 'gameName', tagline: 'tagline', autoStopNotice: 'autoStop', interruptNotice: 'interrupt', studioName: 'studioName' }, k;
    for (k in map) {
      if (Object.prototype.hasOwnProperty.call(map, k)) {
        eq(JC.t(k), s[map[k]], '文案「' + k + '」');
        eq(JC.tIsTemp(k), false, '文案「' + k + '」不應標成暫用');
      }
    }
    eq(JC.config.site.studioName, s.studioName, 'site.studioName');
    return '5 句定案文案相符';
  });

  add('A-06', 'A 規格對照', 'v0.2.0 新增的 8 則定案文案（NEW！新蛋入手、收藏頁說明、好事成 10 的標題與三段祝福、重設確認標題與內文）與 SPEC 原文逐字一致，且未被標成暫用', function () {
    var s = JC.golden.strings, map = { newEggBadge: 'newEgg', collectNote: 'collectNote', completeTitle: 'completeTitle', completeLine1: 'completeLine1',
      completeLine2: 'completeLine2', completeLine3: 'completeLine3', resetTitle: 'resetTitle', resetBody: 'resetBody' }, k, n = 0;
    for (k in map) {
      if (Object.prototype.hasOwnProperty.call(map, k)) {
        assert(typeof s[map[k]] === 'string' && s[map[k]] !== '', '黃金樣本缺少 ' + map[k]);
        eq(JC.t(k), s[map[k]], '文案「' + k + '」'); eq(JC.tIsTemp(k), false, '文案「' + k + '」不應標成暫用'); n++;
      }
    }
    return n + ' 句新增定案文案逐字相符';
  }, { s1: 'S2-10' });

  add('A-04', 'A 規格對照', '每款蛋的「秒數文字」與 minCs／maxCs 互相吻合（例如 9.90–10.10 ＝ 990–1010）', function () {
    var cfg = JC.config.eggs, i, parts, a, b;
    for (i = 0; i < cfg.length; i++) {
      parts = cfg[i].secs.split('–');
      eq(parts.length, 2, 'NO.' + cfg[i].code + ' 秒數文字格式');
      a = R().parseSecondsToMs(parts[0]); b = R().parseSecondsToMs(parts[1]);
      assert(a.ok && b.ok, 'NO.' + cfg[i].code + ' 秒數文字無法解析');
      eq(a.ms / 10, cfg[i].minCs, 'NO.' + cfg[i].code + ' 下界');
      eq(b.ms / 10, cfg[i].maxCs, 'NO.' + cfg[i].code + ' 上界');
    }
  });

  add('A-05', 'A 規格對照', '黃金樣本本身：區間首尾相接、完整覆蓋 0–3000、沒有空缺與重疊', function () {
    var g = JC.golden.eggs, i, expectNext = 0;
    for (i = 0; i < g.length; i++) { eq(g[i].minCs, expectNext, 'NO.' + g[i].code + ' 下界應緊接上一款'); expectNext = g[i].maxCs + 1; }
    eq(expectNext, 3001, '最後一款的上界 + 1');
  });

  /* ---------------- B 組：換算與格式 ---------------- */
  add('B-01', 'B 秒數規則', '毫秒 → 百分之一秒：四捨五入（剛好 .5 進位），限制 0–3000', function () {
    var cases = [
      [0, 0], [4, 0], [5, 1], [14, 1], [15, 2], [9984, 998], [9985, 999], [9994, 999], [9995, 1000], [10000, 1000],
      [10004, 1000], [10005, 1001], [9895, 990], [9894, 989], [29994, 2999], [29995, 3000], [30000, 3000], [30004, 3000],
      [99999, 3000], [-5, 0], [-1, 0], [NaN, 0], [Infinity, 0], [undefined, 0], [null, 0], ['9000', 0]
    ], i;
    for (i = 0; i < cases.length; i++) { eq(R().msToCs(cases[i][0]), cases[i][1], 'msToCs(' + String(cases[i][0]) + ')'); }
    return cases.length + ' 組換算案例';
  });

  add('B-02', 'B 秒數規則', '顯示格式：全程整數運算，固定兩位小數（0.05、10.00、30.00，不會出現 10 或 9.9）', function () {
    var cases = [[0, '0.00'], [5, '0.05'], [99, '0.99'], [100, '1.00'], [999, '9.99'], [1000, '10.00'], [1001, '10.01'], [1111, '11.11'], [2999, '29.99'], [3000, '30.00']], i;
    for (i = 0; i < cases.length; i++) { eq(R().formatCs(cases[i][0]), cases[i][1], 'formatCs(' + cases[i][0] + ')'); }
  });

  add('B-03', 'B 秒數規則', '誤差 = 與 10.00 秒的絕對差（百分之一秒整數）', function () {
    var cases = [[1000, 0], [0, 1000], [3000, 2000], [1111, 111], [999, 1], [1001, 1], [950, 50]], i;
    for (i = 0; i < cases.length; i++) { eq(R().errorCs(cases[i][0]), cases[i][1], 'errorCs(' + cases[i][0] + ')'); }
    eq(R().makeResult(950, 'manual', 9500).errorDisplay, '0.50', '9.50 秒的誤差顯示');
    eq(R().makeResult(1111, 'manual', 11110).errorDisplay, '1.11', '11.11 秒的誤差顯示');
  });

  add('B-04', 'B 秒數規則', '秒數文字解析：用字串拆解成整數毫秒，沒有浮點誤差；錯誤格式被拒絕', function () {
    var ok = [['9.895', 9895], ['10', 10000], ['0', 0], ['0.005', 5], ['30', 30000], [' 12.3 ', 12300], ['1.1', 1100], ['0.07', 70], ['999.999', 999999]], bad = ['', 'abc', '-1', '1.2345', '1,5', '.5', '5.', '1e3', '１０', '10秒'], i;
    for (i = 0; i < ok.length; i++) {
      var r = R().parseSecondsToMs(ok[i][0]);
      assert(r.ok, '應可解析：' + ok[i][0]);
      eq(r.ms, ok[i][1], 'parse(' + ok[i][0] + ')');
    }
    for (i = 0; i < bad.length; i++) { eq(R().parseSecondsToMs(bad[i]).ok, false, '應被拒絕：' + bad[i]); }
    return ok.length + ' 個合法輸入、' + bad.length + ' 個非法輸入';
  });

  add('B-05', 'B 秒數規則', '秒數文字解析全值掃描：0.000–999.999 共 1,000,000 個輸入，每一個都精確轉成整數毫秒（抓浮點誤差）', function () {
    var i, s, r, whole, frac, bad = 0, first = '';
    function pad3(n) { return (n < 10 ? '00' : (n < 100 ? '0' : '')) + n; }
    for (i = 0; i <= 999999; i++) {
      whole = Math.floor(i / 1000); frac = i % 1000;
      s = whole + '.' + pad3(frac);                /* 預期值由整數運算產生，與被測的解析函式無關 */
      r = R().parseSecondsToMs(s);
      if (!r.ok || r.ms !== i) { bad++; if (!first) { first = s + ' → ' + (r.ok ? r.ms : '無法解析'); } }
      if (frac % 10 === 0) {                        /* 少寫一位小數：9.89 ＝ 9.890 */
        r = R().parseSecondsToMs(whole + '.' + pad3(frac).substring(0, 2));
        if (!r.ok || r.ms !== i) { bad++; if (!first) { first = '兩位小數 ' + i + ' → ' + (r.ok ? r.ms : '無法解析'); } }
      }
    }
    eq(bad, 0, '有 ' + bad + ' 個輸入換算錯誤（第一個：' + first + '）');
    return '1,000,000 個輸入全部精確';
  });

  /* ---------------- C 組：全值掃描 ---------------- */
  add('C-01', 'C 全值掃描', '0.00–30.00 共 3,001 個百分之一秒值，每一個都「剛好」對應一款蛋，且與黃金樣本一致', function () {
    var cs, got, want, perEgg = {}, n = 0;
    for (cs = 0; cs <= 3000; cs++) {
      want = goldenEggNo(cs);                      /* 黃金樣本獨立算出（並確認只命中一款） */
      got = R().eggNoForCs(cs);
      if (got !== want) { throw new Error(R().formatCs(cs) + ' 秒：實際 NO.' + got + '，預期 NO.' + want); }
      perEgg[want] = (perEgg[want] || 0) + 1; n++;
    }
    eq(n, 3001, '掃描數量');
    var sum = 0, k; for (k in perEgg) { if (Object.prototype.hasOwnProperty.call(perEgg, k)) { sum += perEgg[k]; } }
    eq(sum, 3001, '各款蛋涵蓋值總數');
    return '3,001 個值全部通過；各款涵蓋：' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (i) { return 'NO.' + (i < 10 ? '0' : '') + i + '=' + perEgg[i]; }).join('、');
  }, { s1: 'S1-19' });

  add('C-02', 'C 全值掃描', '十款蛋每一個邊界（下界前一格、下界、上界、上界後一格）都落在正確的蛋', function () {
    var g = JC.golden.eggs, i, e, c = 0;
    for (i = 0; i < g.length; i++) {
      e = g[i];
      eq(R().eggNoForCs(e.minCs), e.no, 'NO.' + e.code + ' 下界 ' + R().formatCs(e.minCs)); c++;
      eq(R().eggNoForCs(e.maxCs), e.no, 'NO.' + e.code + ' 上界 ' + R().formatCs(e.maxCs)); c++;
      if (i > 0) { eq(R().eggNoForCs(e.minCs - 1), g[i - 1].no, R().formatCs(e.minCs - 1) + ' 應屬於前一款'); c++; }
      if (i < g.length - 1) { eq(R().eggNoForCs(e.maxCs + 1), g[i + 1].no, R().formatCs(e.maxCs + 1) + ' 應屬於下一款'); c++; }
    }
    return c + ' 個邊界點';
  }, { s1: 'S1-19' });

  add('C-03', 'C 全值掃描', '規格列舉的重要秒數：1.00→NO.01、1.99、2.00、4.99、5.00、6.99、7.00、8.99、9.00、9.89、9.90、10.00、10.10、10.11、10.99、11.00、11.11、12.99、13.00、19.99、20.00、30.00', function () {
    var cases = [[100, 1], [199, 1], [200, 2], [499, 2], [500, 3], [699, 3], [700, 4], [899, 4], [900, 5], [989, 5], [990, 6], [1000, 6], [1010, 6],
      [1011, 7], [1099, 7], [1100, 8], [1111, 8], [1299, 8], [1300, 9], [1999, 9], [2000, 10], [3000, 10]], i;
    for (i = 0; i < cases.length; i++) { eq(R().eggNoForCs(cases[i][0]), cases[i][1], R().formatCs(cases[i][0]) + ' 秒'); }
    eq(R().eggNoForCs(1000), 6, '10.00 秒必須是 NO.06「10 全 10 美」');
    eq(R().eggByNo(6).title, '10 全 10 美', 'NO.06 封號');
  }, { s1: 'S1-19' });

  add('C-04', 'C 全值掃描', '毫秒層級掃描 0–30000 ms：四捨五入換算與兩種獨立算法一致，且蛋款編號隨時間單調不減', function () {
    var ms, cs, a, b, prevNo = 0, no, changes = 0;
    for (ms = 0; ms <= 30000; ms++) {
      cs = R().msToCs(ms);
      a = Math.round(ms / 10);                                          /* 獨立算法 1：Math.round（.5 進位） */
      b = (ms - (ms % 10) + ((ms % 10) >= 5 ? 10 : 0)) / 10;            /* 獨立算法 2：純整數 */
      if (cs !== a || cs !== b) { throw new Error(ms + ' ms：msToCs=' + cs + '，Math.round=' + a + '，整數算法=' + b); }
      no = R().eggNoForCs(cs);
      if (no < prevNo) { throw new Error(ms + ' ms 蛋款編號倒退：NO.' + no + ' < NO.' + prevNo); }
      if (no !== goldenEggNo(cs)) { throw new Error(ms + ' ms 與黃金樣本不一致'); }
      if (no !== prevNo) { changes++; }
      prevNo = no;
    }
    eq(changes, 10, '蛋款切換次數（應為 10：從無到 NO.01，再切換 9 次）');
    return '30,001 個毫秒值全部通過';
  }, { s1: 'S1-19' });

  add('C-05', 'C 全值掃描', '邊界四捨五入：9.995–10.004 秒都顯示 10.00（NO.06）；9.894 秒→9.89（NO.05）、9.895 秒→9.90（NO.06）；10.104 秒→10.10（NO.06）、10.105 秒→10.11（NO.07）', function () {
    var ms, r;
    for (ms = 9995; ms <= 10004; ms++) { r = R().resultFromElapsedMs(ms, 'manual'); eq(r.display, '10.00', ms + ' ms 顯示'); eq(r.eggNo, 6, ms + ' ms 蛋款'); }
    var cases = [[9894, '9.89', 5], [9895, '9.90', 6], [9984, '9.98', 6], [9994, '9.99', 6], [10005, '10.01', 6], [10104, '10.10', 6], [10105, '10.11', 7]], i;
    for (i = 0; i < cases.length; i++) {
      r = R().resultFromElapsedMs(cases[i][0], 'manual');
      eq(r.display, cases[i][1], cases[i][0] + ' ms 顯示'); eq(r.eggNo, cases[i][2], cases[i][0] + ' ms 蛋款');
    }
  }, { s1: 'S1-19' });

  add('C-06', 'C 全值掃描', '自動起鍋固定是 30.00 秒、NO.10，不受實際經過毫秒影響（遲到、甚至略早都一樣）', function () {
    var ms, list = [29000, 29994, 30000, 30001, 31234, 90000, 1e9], i;    /* 含「自動起鍋但實際毫秒略少於 30 秒」：自動起鍋一律固定 30.00 */
    for (i = 0; i < list.length; i++) {
      ms = list[i];
      var r = R().resultFromElapsedMs(ms, 'auto');
      eq(r.cs, 3000, ms + ' ms 的自動起鍋 cs'); eq(r.display, '30.00', '顯示'); eq(r.eggNo, 10, '蛋款'); eq(r.errorDisplay, '20.00', '誤差');
    }
  });

  /* ---------------- E 組：設定檢查器 ---------------- */
  function cloneEggs() { return JC.config.eggs.map(function (e) { var o = {}, k; for (k in e) { if (Object.prototype.hasOwnProperty.call(e, k)) { o[k] = e[k]; } } return o; }); }

  add('E-01', 'E 設定檢查', '設定檢查器：正常設定通過；缺一款、區間有空缺、區間重疊、超出範圍、編號重複都能被抓出來', function () {
    eq(R().validateEggs(JC.config.eggs).length, 0, '正常設定應無錯誤');
    var a = cloneEggs(); a.pop();
    assert(R().validateEggs(a).length > 0, '少一款應報錯');
    var b = cloneEggs(); b[2].minCs += 3;                      /* 往後縮 → 出現空缺 */
    assert(R().validateEggs(b).join('').indexOf('空缺') >= 0, '空缺應報錯');
    var c = cloneEggs(); c[2].maxCs += 3;                      /* 往後撐大 → 與下一款重疊 */
    assert(R().validateEggs(c).join('').indexOf('重疊') >= 0, '重疊應報錯');
    var d = cloneEggs(); d[9].maxCs = 3005;
    assert(R().validateEggs(d).length > 0, '超出 3000 應報錯');
    var e = cloneEggs(); e[4].no = 4;
    assert(R().validateEggs(e).length > 0, '編號重複應報錯');
    var f = cloneEggs(); f[0].minCs = 10; f[0].maxCs = 5;
    assert(R().validateEggs(f).length > 0, '下界大於上界應報錯');
  });

  add('E-02', 'E 設定檢查', '設定有誤時，查表不會亂猜蛋款（回傳 0），而不是顯示錯的蛋', function () {
    var saved = JC.config.eggs;
    try {
      var bad = cloneEggs(); bad[0].maxCs = 150;
      JC.config.eggs = bad; R().resetCache();
      eq(R().eggNoForCs(100), 0, '設定有誤時應回傳 0');
    } finally { JC.config.eggs = saved; R().resetCache(); }
    eq(R().eggNoForCs(100), 1, '還原後應恢復正常');
  });

  /* ---------------- F 組：素材 ---------------- */
  add('F-01', 'F 素材', '設定檔列出的 34 個正式素材（4 張品牌圖、5 張煎蛋圖層、10 款蛋、1 張未解鎖剪影、10 個成就圖示、1 個未解鎖成就圖示、3 個音效）檔案都存在且能載入', function (ctx) {
    var A = JC.config.assets, list = [], k, i;
    for (k in A.brand) { if (Object.prototype.hasOwnProperty.call(A.brand, k) && A.brand[k]) { list.push(A.brand[k].src); } }
    for (k in A.cooking) { if (Object.prototype.hasOwnProperty.call(A.cooking, k)) { list.push(A.cooking[k].src); } }
    for (i = 0; i < A.eggs.length; i++) { list.push(A.eggs[i].src); }
    list.push(A.eggLocked.src);
    for (i = 0; i < A.achievements.length; i++) { list.push(A.achievements[i].src); }
    list.push(A.achLocked.src);
    for (k in A.sounds) { if (Object.prototype.hasOwnProperty.call(A.sounds, k)) { list.push(A.sounds[k].src); } }
    eq(list.length, 34, '素材數量（studioLogo 尚未提供，不計）');
    return Promise.all(list.map(function (p) { return Promise.resolve(ctx.checkAsset(p)).then(function (ok) { return { p: p, ok: ok }; }); })).then(function (rs) {
      var missing = rs.filter(function (x) { return !x.ok; }).map(function (x) { return x.p; });
      if (missing.length) { throw new Error('找不到或無法載入：' + missing.join('、')); }
      return '34 個素材都可載入';
    });
  }, { needs: 'assets', v30: 'F-01 由 27 個暫用素材改為 34 個正式素材' });

  JC.loaded['dev/tests-rules.js'] = true;
})(this);
