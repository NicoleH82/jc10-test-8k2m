/* ============================================================
   dev/test-kit.js —— 測試工具（僅開發版）
   - 假時鐘：可以「快轉」時間，讓 30 秒的測試瞬間跑完，而且時間完全可控
   - 測試登記與執行器：JC.tests.add(...)、JC.tests.run(ctx)
   ============================================================ */
(function (root) {
  'use strict';
  var JC = root.JC = root.JC || {};
  JC.loaded = JC.loaded || {};

  /* 假時鐘：介面與 JC.createRealClock 相同，另外多了 advance / jumpLate / skewWall */
  JC.createFakeClock = function () {
    var t = 0, wallOffset = 0, nextId = 1, timers = [];
    function earliestDue(limit) {
      var best = null, i;
      for (i = 0; i < timers.length; i++) {
        if (timers[i].due <= limit && (best === null || timers[i].due < best.due || (timers[i].due === best.due && timers[i].id < best.id))) { best = timers[i]; }
      }
      return best;
    }
    function remove(id) { timers = timers.filter(function (x) { return x.id !== id; }); }
    return {
      now: function () { return t; },
      wallNow: function () { return 1700000000000 + t + wallOffset; },
      setTimeout: function (fn, ms) { var id = nextId++; timers.push({ id: id, due: t + Math.max(0, ms), fn: fn }); return id; },
      clearTimeout: function (id) { remove(id); },
      /* 正常快轉：每個計時器都在「剛好到期」的時間點執行 */
      advance: function (ms) {
        var target = t + ms, nx;
        while ((nx = earliestDue(target)) !== null) { if (nx.due > t) { t = nx.due; } remove(nx.id); nx.fn(); }
        t = target;
      },
      /* 遲到快轉：時間先跳過去，再執行「已經過期」的計時器（模擬畫面卡住、計時器遲到） */
      jumpLate: function (ms) {
        t += ms;
        var nx;
        while ((nx = earliestDue(t)) !== null) { remove(nx.id); nx.fn(); }
      },
      /* 只讓時間流逝，完全不執行任何計時器：模擬「到了 30 秒，但自動起鍋的計時器還沒輪到執行」 */
      jumpNoRun: function (ms) { t += ms; },
      /* 系統時間（wallNow）與單調時間脫鉤：模擬裝置休眠或被調整時間 */
      skewWall: function (ms) { wallOffset += ms; },
      pendingCount: function () { return timers.length; },
      devSetSkew: function (ms) { wallOffset = ms; }
    };
  };

  /* 假的本機儲存（介面與 localStorage 相同）：可以讓「寫入失敗」「讀取被封鎖」，也能在「讀」「寫」之間插入另一個分頁的動作，
     用來測試儲存層與多分頁防護。log 記錄每一次讀寫（用來證明「沒有碰到不該碰的名稱」）。 */
  JC.createFakeStorage = function (init) {
    var data = {}, k;
    if (init) { for (k in init) { if (Object.prototype.hasOwnProperty.call(init, k)) { data[k] = String(init[k]); } } }
    var api = {
      data: data, log: [], failWrites: false, failReads: false, failRemoves: false, failWritesFor: null,
      hooks: { beforeGet: null, afterGet: null, beforeSet: null, afterSet: null },
      getItem: function (key) {
        if (api.failReads) { throw new Error('讀取被封鎖'); }
        if (api.hooks.beforeGet) { api.hooks.beforeGet(key); }
        api.log.push(['get', key]);
        var v = Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
        if (api.hooks.afterGet) { api.hooks.afterGet(key, v); }
        return v;
      },
      setItem: function (key, val) {
        api.log.push(['set', key]);
        if (api.hooks.beforeSet) { api.hooks.beforeSet(key, val); }
        if (api.failWrites || (api.failWritesFor && api.failWritesFor.test(key))) { throw new Error('QuotaExceededError：儲存空間已滿'); }
        data[key] = String(val);
        if (api.hooks.afterSet) { api.hooks.afterSet(key, val); }
      },
      removeItem: function (key) {
        api.log.push(['remove', key]);
        if (api.failRemoves) { throw new Error('刪除被封鎖'); }
        delete data[key];
      },
      keys: function () { return Object.keys(data); },
      writtenKeys: function () { var o = {}, i; for (i = 0; i < api.log.length; i++) { if (api.log[i][0] !== 'get') { o[api.log[i][1]] = true; } } return Object.keys(o); },
      clearLog: function () { api.log = []; }
    };
    return api;
  };
  /* 假的視窗：只提供 storage 事件，讓測試手動「通知」某個分頁：另一個分頁改了儲存 */
  JC.createFakeWin = function () {
    var hs = [];
    return {
      addEventListener: function (t, fn) { if (t === 'storage') { hs.push(fn); } },
      dispatchStorage: function (storageArea, key) { var i; for (i = 0; i < hs.length; i++) { hs[i]({ key: key, storageArea: storageArea }); } }
    };
  };

  var tests = [];

  function add(id, group, name, fn, meta) {
    tests.push({ id: id, group: group, name: name, fn: fn, s1: (meta && meta.s1) || '', v11: (meta && meta.v11) || '', v21: (meta && meta.v21) || '', v30: (meta && meta.v30) || '', needs: (meta && meta.needs) || '' });
  }
  function assert(cond, msg) { if (!cond) { throw new Error(msg || '條件不成立'); } }
  function eq(actual, expected, msg) {
    if (actual !== expected) { throw new Error((msg || '數值不符') + '：實際 ' + JSON.stringify(actual) + '，預期 ' + JSON.stringify(expected)); }
  }

  /* 執行所有測試，回傳 Promise → { results, counts }。ctx.browser = true 時才跑需要瀏覽器的測試。 */
  function run(ctx) {
    ctx = ctx || {};
    var results = [];
    var chain = Promise.resolve();
    tests.forEach(function (t) {
      chain = chain.then(function () {
        var res = { id: t.id, group: t.group, name: t.name, s1: t.s1, v11: t.v11, v21: t.v21, v30: t.v30, status: 'pass', detail: '' };
        if (t.needs === 'browser' && !ctx.browser) { res.status = 'skip'; res.detail = '只在瀏覽器測試頁（dev/test.html）執行'; results.push(res); return; }
        if (t.needs === 'assets' && typeof ctx.checkAsset !== 'function') { res.status = 'skip'; res.detail = '這個環境無法檢查素材檔'; results.push(res); return; }
        var r;
        try { r = t.fn(ctx); }
        catch (e) { res.status = 'fail'; res.detail = (e && e.message) || String(e); results.push(res); return; }
        if (r && typeof r.then === 'function') {
          return r.then(function (d) { if (typeof d === 'string') { res.detail = d; } results.push(res); },
                        function (e) { res.status = 'fail'; res.detail = (e && e.message) || String(e); results.push(res); });
        }
        if (typeof r === 'string') { res.detail = r; }
        results.push(res);
      });
    });
    return chain.then(function () {
      var counts = { pass: 0, fail: 0, skip: 0, total: results.length }, i;
      for (i = 0; i < results.length; i++) { counts[results[i].status]++; }
      return { results: results, counts: counts };
    });
  }

  JC.tests = { add: add, run: run, assert: assert, eq: eq, list: function () { return tests.slice(); } };
  JC.loaded['dev/test-kit.js'] = true;
})(this);
