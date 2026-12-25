/* ============================================================================
 * 夏青Phone · 酒馆风格扩展中心 (extensions.js v1.1)
 * ----------------------------------------------------------------------------
 * 零侵入外挂：不改动 core.js / app.js，不打乱原有桌面排布。
 * 视觉风格：清新马卡龙单列卡片 + 顶部导入/安装/保存栏 + 分类筛选胶囊 + 点击卡片管理
 * ============================================================================ */
(function () {
  'use strict';

  if (window.__xqExtCenterLoaded) return;
  window.__xqExtCenterLoaded = true;

  var EXT_DB_NAME = 'xiaqing-extensions';
  var EXT_DB_VER = 1;
  var EXT_STORE = 'exts';
  var SAFE_MODE_KEY = 'xqext_safe_mode_v1';
  var STORAGE_PREFIX = 'xqext_kv_';

  /* 马卡龙柔和色卡（一列一列循环配色） */
  var PASTELS = [
    { bg: 'linear-gradient(135deg, #dce6ff 0%, #d3dcff 100%)', ink: '#2c3b68', sub: '#5b6c99' },
    { bg: 'linear-gradient(135deg, #ffdde8 0%, #fbd0e0 100%)', ink: '#6b2c44', sub: '#9b5c74' },
    { bg: 'linear-gradient(135deg, #f6f5c9 0%, #eff0bc 100%)', ink: '#5c5522', sub: '#8a8248' },
    { bg: 'linear-gradient(135deg, #d6f3dc 0%, #c8ecd2 100%)', ink: '#245836', sub: '#4e8260' },
    { bg: 'linear-gradient(135deg, #fde3cc 0%, #f8d7bc 100%)', ink: '#6e3f1c', sub: '#9c6c47' },
    { bg: 'linear-gradient(135deg, #cfeeef 0%, #c2e7ec 100%)', ink: '#1f5360', sub: '#4d7f8c' },
    { bg: 'linear-gradient(135deg, #e5d8ff 0%, #daccff 100%)', ink: '#462c73', sub: '#745aa3' }
  ];

  var EXT_ICONS = [
    'M12 2l2.9 6.2L22 9.2l-5 4.8 1.2 7L12 17.7 5.8 21 7 14 2 9.2l7.1-1z',
    'M14.7 6.3a2 2 0 1 0-2.4-2.4V3H6a1 1 0 0 0-1 1v5.3h.9a2 2 0 1 1 0 3.4H5V18a1 1 0 0 0 1 1h5.3v-.9a2 2 0 1 1 3.4 0V19H20a1 1 0 0 0 1-1v-5.3h-.9a2 2 0 1 1 0-3.4H21V4a1 1 0 0 0-1-1h-5.3v.9z',
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 9h.01M15 9h.01M8.5 14c1 1.5 2.2 2 3.5 2s2.5-.5 3.5-2',
    'M4 6h16M4 12h10M4 18h14',
    'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8z'
  ];

  /* -------------------- IndexedDB 扩展仓库 -------------------- */
  function openExtDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(EXT_DB_NAME, EXT_DB_VER);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(EXT_STORE)) {
          db.createObjectStore(EXT_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function dbGetAllExts() {
    return openExtDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(EXT_STORE, 'readonly');
        var req = tx.objectStore(EXT_STORE).getAll();
        req.onsuccess = function () {
          var list = Array.isArray(req.result) ? req.result : [];
          list.sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
          resolve(list);
        };
        req.onerror = function () { resolve([]); };
      });
    }).catch(function () { return []; });
  }

  function dbPutExt(rec) {
    return openExtDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(EXT_STORE, 'readwrite');
        tx.objectStore(EXT_STORE).put(rec);
        tx.oncomplete = function () { resolve(rec); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function dbDelExt(id) {
    return openExtDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(EXT_STORE, 'readwrite');
        tx.objectStore(EXT_STORE).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function dbClearExts() {
    return openExtDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(EXT_STORE, 'readwrite');
        tx.objectStore(EXT_STORE).clear();
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function isSafeMode() {
    try { return localStorage.getItem(SAFE_MODE_KEY) === '1'; } catch (_) { return false; }
  }
  function setSafeMode(on) {
    try { localStorage.setItem(SAFE_MODE_KEY, on ? '1' : '0'); } catch (_) {}
  }

  /* -------------------- 运行时状态与全局 SDK (window.XQExt) -------------------- */
  var runtime = {
    exts: [],
    manifests: {},
    loadedIds: {},
    errors: {},
    promptHooks: {},
    currentLoadingId: null,
    fetchHooked: false,
    filter: 'all' // 'all' | 'on' | 'off' | 'builtin'
  };

  function notify(msg) {
    try {
      if (typeof window.toast === 'function') { window.toast(msg); return; }
    } catch (_) {}
    console.log('[XQExt]', msg);
  }

  function makeExtStorage(extId) {
    var prefix = STORAGE_PREFIX + String(extId || 'default') + '__';
    return {
      get: function (key, defVal) {
        try {
          var raw = localStorage.getItem(prefix + key);
          return raw == null ? defVal : JSON.parse(raw);
        } catch (_) { return defVal; }
      },
      set: function (key, val) {
        try { localStorage.setItem(prefix + key, JSON.stringify(val)); } catch (_) {}
      },
      del: function (key) {
        try { localStorage.removeItem(prefix + key); } catch (_) {}
      },
      keys: function () {
        var out = [];
        try {
          for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            if (k && k.indexOf(prefix) === 0) out.push(k.slice(prefix.length));
          }
        } catch (_) {}
        return out;
      }
    };
  }

  function exportAllExtKv() {
    var kv = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(STORAGE_PREFIX) === 0) kv[k] = localStorage.getItem(k);
      }
    } catch (_) {}
    return kv;
  }

  function importAllExtKv(kv, replaceMode) {
    if (!kv || typeof kv !== 'object') return;
    try {
      if (replaceMode) {
        var toDel = [];
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.indexOf(STORAGE_PREFIX) === 0) toDel.push(k);
        }
        toDel.forEach(function (k) { localStorage.removeItem(k); });
      }
      Object.keys(kv).forEach(function (k) {
        if (k.indexOf(STORAGE_PREFIX) === 0 && kv[k] != null) localStorage.setItem(k, String(kv[k]));
      });
    } catch (_) {}
  }

  function installPromptFetchHook() {
    if (runtime.fetchHooked || typeof window.fetch !== 'function') return;
    runtime.fetchHooked = true;
    var origFetch = window.fetch;
    window.fetch = async function (input, init) {
      var hooks = Object.keys(runtime.promptHooks).map(function (k) { return runtime.promptHooks[k]; });
      if (!hooks.length || !init || typeof init.body !== 'string' || !init.body) {
        return origFetch.apply(this, arguments);
      }
      var nextInit = init;
      try {
        if (init.body.charAt(0) === '{') {
          var payload = JSON.parse(init.body);
          if (payload && Array.isArray(payload.messages)) {
            var modified = false;
            var curChar = (typeof window.cur !== 'undefined' && window.cur) ? window.cur : null;
            for (var i = 0; i < hooks.length; i++) {
              var hk = hooks[i];
              try {
                var res = await hk.fn(payload, { char: curChar, url: typeof input === 'string' ? input : (input && input.url) || '' });
                if (res === true) modified = true;
              } catch (err) {
                console.warn('[XQExt] promptHook error:', hk.extId, err);
              }
            }
            if (modified) nextInit = Object.assign({}, init, { body: JSON.stringify(payload) });
          }
        }
      } catch (_) {}
      return origFetch.call(this, input, nextInit);
    };
  }

  function addHomeApp(cfg) {
    if (!cfg || !cfg.name || typeof window.APPS === 'undefined' || !Array.isArray(window.APPS)) return false;
    var exists = window.APPS.findIndex(function (a) { return a.name === cfg.name; });
    var item = {
      name: cfg.name,
      color: cfg.color || '#7c8cf8',
      icon: cfg.icon || EXT_ICONS[1],
      img: cfg.img || '',
      tap: typeof cfg.tap === 'function' ? cfg.tap : (typeof cfg.onClick === 'function' ? cfg.onClick : function () {})
    };
    if (exists >= 0) window.APPS[exists] = item;
    else window.APPS.push(item);
    try { if (typeof window.renderHome === 'function') window.renderHome(); } catch (_) {}
    return true;
  }

  function removeHomeApp(name) {
    if (!name || typeof window.APPS === 'undefined' || !Array.isArray(window.APPS)) return;
    var idx = window.APPS.findIndex(function (a) { return a.name === name; });
    if (idx >= 0) {
      window.APPS.splice(idx, 1);
      try { if (typeof window.renderHome === 'function') window.renderHome(); } catch (_) {}
    }
  }

  function addScreen(screenId, title, renderFn, hideDefaultBar) {
    if (!screenId) return null;
    var sec = document.getElementById(screenId);
    if (!sec) {
      sec = document.createElement('section');
      sec.className = 'screen';
      sec.id = screenId;
      if (!hideDefaultBar) {
        var bar = document.createElement('header');
        bar.className = 'bar';
        var backBtn = document.createElement('button');
        backBtn.className = 'icon';
        backBtn.setAttribute('data-back', '');
        backBtn.textContent = '‹';
        var h2 = document.createElement('h2');
        h2.textContent = title || '扩展';
        bar.appendChild(backBtn);
        bar.appendChild(h2);
        sec.appendChild(bar);
      }
      var scroll = document.createElement('div');
      scroll.className = 'scroll';
      var pad = document.createElement('div');
      pad.className = 'pad';
      pad.id = screenId + '-body';
      scroll.appendChild(pad);
      sec.appendChild(scroll);
      var anchor = document.getElementById('s-backup') || document.querySelector('section.screen');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(sec, anchor.nextSibling);
      else document.body.appendChild(sec);
    }
    if (typeof window.onShow === 'object' && typeof renderFn === 'function') {
      window.onShow[screenId] = function () {
        var body = document.getElementById(screenId + '-body');
        if (body) renderFn(body, sec);
      };
    }
    return sec;
  }

  var XQExt = {
    version: '1.1.0',
    register: function (manifest) {
      if (!manifest || typeof manifest !== 'object') return;
      var id = manifest.id || runtime.currentLoadingId || ('ext_' + Date.now());
      manifest.id = id;
      runtime.manifests[id] = manifest;
      var rec = runtime.exts.find(function (x) { return x.id === id; });
      if (rec) {
        if (manifest.name && (!rec.name || rec.name === '未命名扩展')) rec.name = manifest.name;
        if (manifest.version) rec.version = manifest.version;
        if (manifest.desc) rec.desc = manifest.desc;
        if (manifest.author) rec.author = manifest.author;
      }
      if (typeof manifest.onEnable === 'function') {
        try { manifest.onEnable(XQExt); } catch (e) { runtime.errors[id] = String(e && e.message || e); }
      }
    },
    addHomeApp: addHomeApp,
    removeHomeApp: removeHomeApp,
    addScreen: addScreen,
    addPromptHook: function (hookId, fn) {
      if (!hookId || typeof fn !== 'function') return;
      installPromptFetchHook();
      runtime.promptHooks[hookId] = { extId: runtime.currentLoadingId || hookId, fn: fn };
    },
    removePromptHook: function (hookId) { delete runtime.promptHooks[hookId]; },
    storage: makeExtStorage,
    toast: notify,
    go: function (id) { if (typeof window.go === 'function') window.go(id); },
    back: function () { if (typeof window.back === 'function') window.back(); },
    openSheet: function (nodes) { if (typeof window.openSheet === 'function') window.openSheet(nodes); },
    closeSheet: function () { if (typeof window.closeSheet === 'function') window.closeSheet(); },
    getCurChar: function () { return (typeof window.cur !== 'undefined' && window.cur) ? window.cur : null; },
    listInstalled: function () { return runtime.exts.slice(); }
  };
  window.XQExt = XQExt;

  /* -------------------- 扩展代码解析与安全执行 -------------------- */
  function parseMetaFromCode(code, fallbackName) {
    var meta = { name: fallbackName || '未命名扩展', version: '1.0', desc: '', author: '' };
    var head = String(code || '').slice(0, 1500);
    var mName = head.match(/@name\s+([^\r\n]+)/i);
    var mVer = head.match(/@version\s+([^\r\n]+)/i);
    var mDesc = head.match(/@desc(?:ription)?\s+([^\r\n]+)/i);
    var mAuth = head.match(/@author\s+([^\r\n]+)/i);
    if (mName) meta.name = mName[1].trim();
    if (mVer) meta.version = mVer[1].trim();
    if (mDesc) meta.desc = mDesc[1].trim();
    if (mAuth) meta.author = mAuth[1].trim();
    return meta;
  }

  function normalizeGitHubUrl(rawUrl) {
    var u = String(rawUrl || '').trim();
    if (!u) return '';
    var m = u.match(/^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)\/blob\/(.+)$/i);
    if (m) return 'https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + m[3];
    return u;
  }

  function executeExtension(rec) {
    if (!rec || !rec.enabled || !rec.code) return false;
    if (runtime.loadedIds[rec.id]) {
      var mf = runtime.manifests[rec.id];
      if (mf && typeof mf.onEnable === 'function') {
        try { mf.onEnable(XQExt); } catch (e) { runtime.errors[rec.id] = String(e && e.message || e); }
      }
      return true;
    }
    runtime.currentLoadingId = rec.id;
    delete runtime.errors[rec.id];
    try {
      var fn = new Function('XQExt', 'storage', rec.code);
      fn(XQExt, makeExtStorage(rec.id));
      runtime.loadedIds[rec.id] = true;
      runtime.currentLoadingId = null;
      return true;
    } catch (err) {
      runtime.currentLoadingId = null;
      runtime.errors[rec.id] = (err && err.message) ? err.message : String(err);
      return false;
    }
  }

  function disableExtensionRuntime(rec) {
    if (!rec) return;
    var mf = runtime.manifests[rec.id];
    if (mf && typeof mf.onDisable === 'function') {
      try { mf.onDisable(XQExt); } catch (_) {}
    }
    Object.keys(runtime.promptHooks).forEach(function (k) {
      if (runtime.promptHooks[k] && runtime.promptHooks[k].extId === rec.id) delete runtime.promptHooks[k];
    });
  }

  async function bootAllExtensions() {
    runtime.exts = await dbGetAllExts();
    if (isSafeMode()) return;
    for (var i = 0; i < runtime.exts.length; i++) {
      if (runtime.exts[i].enabled) executeExtension(runtime.exts[i]);
    }
  }

  /* -------------------- 清新马卡龙单列视觉样式 -------------------- */
  function injectStyles() {
    if (document.getElementById('xqext-style')) return;
    var st = document.createElement('style');
    st.id = 'xqext-style';
    st.textContent = [
      '#s-extensions { background: radial-gradient(circle at 12% 8%, rgba(212,247,227,.55), transparent 42%), radial-gradient(circle at 92% 86%, rgba(226,214,255,.55), transparent 45%), #f7f8fa !important; }',
      '#s-extensions .scroll { padding-top: env(safe-area-inset-top, 0px); }',
      '#s-extensions-body { padding: 14px 16px 36px !important; }',
      '.xqext-top-nav { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }',
      '.xqext-back-pill { width: 34px; height: 34px; border-radius: 50%; border: none; background: rgba(255,255,255,.85); color: #1e293b; font-size: 20px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 2px 10px rgba(15,23,42,.06); cursor: pointer; }',
      '.xqext-top-actions { display: flex; align-items: center; gap: 7px; }',
      '.xqext-act-pill { border: none; border-radius: 999px; padding: 7px 13px; font-size: 12.5px; font-weight: 600; cursor: pointer; background: rgba(255,255,255,.92); color: #334155; box-shadow: 0 2px 10px rgba(15,23,42,.06); transition: transform .12s; }',
      '.xqext-act-pill:active { transform: scale(.96); }',
      '.xqext-act-pill.dark { background: #18181b; color: #fff; }',
      '.xqext-hero { margin: 4px 2px 12px; }',
      '.xqext-hero h1 { margin: 0; font-size: 24px; font-weight: 800; color: #111827; letter-spacing: -0.3px; }',
      '.xqext-hero-sub { margin-top: 4px; font-size: 12.5px; color: #64748b; }',
      '.xqext-tabs { display: flex; align-items: center; gap: 8px; overflow-x: auto; padding: 2px 0 14px; }',
      '.xqext-tab { flex: none; border: none; border-radius: 999px; padding: 7px 15px; font-size: 12.5px; font-weight: 600; background: rgba(255,255,255,.88); color: #475569; box-shadow: 0 2px 8px rgba(15,23,42,.04); cursor: pointer; }',
      '.xqext-tab.active { background: #18181b; color: #fff; box-shadow: 0 4px 12px rgba(24,24,27,.18); }',
      '.xqext-list { display: flex; flex-direction: column; gap: 11px; }',
      '.xqext-item { display: flex; align-items: center; gap: 12px; padding: 13px 14px; border-radius: 20px; box-shadow: 0 4px 14px rgba(15,23,42,.04); cursor: pointer; transition: transform .14s ease; }',
      '.xqext-item:active { transform: scale(.985); }',
      '.xqext-item-ico { flex: none; width: 40px; height: 40px; border-radius: 13px; background: rgba(255,255,255,.72); display: flex; align-items: center; justify-content: center; }',
      '.xqext-item-ico svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }',
      '.xqext-item-mid { flex: 1; min-width: 0; }',
      '.xqext-item-name { font-size: 15px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.xqext-item-sub { font-size: 12px; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: .88; }',
      '.xqext-item-err { font-size: 11px; color: #dc2626; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.xqext-check { flex: none; width: 24px; height: 24px; border-radius: 50%; border: 1.8px solid rgba(15,23,42,.24); background: rgba(255,255,255,.35); display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; transition: all .16s ease; }',
      '.xqext-check.on { border-color: #22c55e; background: #22c55e; color: #fff; }',
      '.xqext-check svg { width: 14px; height: 14px; fill: none; stroke: #fff; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }',
      '.xqext-empty { text-align: center; padding: 34px 18px; border-radius: 20px; background: rgba(255,255,255,.75); color: #64748b; font-size: 13px; line-height: 1.7; }',
      '.xqext-safe-pill { margin-top: 16px; display: flex; align-items: center; justify-content: space-between; padding: 11px 14px; border-radius: 16px; background: rgba(255,255,255,.75); font-size: 12.5px; color: #475569; }',
      '.xqext-safe-pill.on { background: rgba(254,243,199,.92); color: #92400e; }',
      '.xqext-code-area { width: 100%; min-height: 180px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 1.5; padding: 10px; border-radius: 12px; border: 1px solid rgba(0,0,0,.12); background: rgba(15,23,42,.04); color: #1e293b; box-sizing: border-box; resize: vertical; }'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* -------------------- 弹窗：导入菜单 / 链接安装 / 编辑代码 / 单项管理 -------------------- */
  function openImportMenuSheet() {
    var titleEl = document.createElement('h3'); titleEl.textContent = '导入 / 安装扩展';
    var hintEl = document.createElement('div'); hintEl.className = 'hint';
    hintEl.textContent = '选择一种方式安装，安装后会自动离线保存并纳入原版数据大备份。';

    var row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:10px;';

    function mkBtn(text, cls, fn) {
      var b = document.createElement('button');
      b.className = 'btn ' + (cls || '');
      b.textContent = text;
      b.style.width = '100%';
      b.onclick = function () { XQExt.closeSheet(); fn(); };
      return b;
    }
    row.appendChild(mkBtn('从文件导入（.js / .json）', 'primary', triggerLocalExtImport));
    row.appendChild(mkBtn('从 GitHub / 网址链接安装', '', openInstallUrlSheet));
    row.appendChild(mkBtn('直接粘贴代码新建扩展', '', function () { openCodeEditorSheet(null); }));
    row.appendChild(mkBtn('取消', '', function () {}));

    XQExt.openSheet([titleEl, hintEl, row]);
  }

  function openInstallUrlSheet() {
    var urlInput = document.createElement('input');
    urlInput.type = 'url';
    urlInput.placeholder = 'https://github.com/.../my-ext.js 或 raw 链接';
    urlInput.style.cssText = 'width:100%;padding:10px 12px;border-radius:12px;border:1px solid rgba(0,0,0,.14);box-sizing:border-box;font-size:13.5px;margin:8px 0;';

    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.placeholder = '扩展名称（留空则自动读取）';
    nameInput.style.cssText = 'width:100%;padding:10px 12px;border-radius:12px;border:1px solid rgba(0,0,0,.14);box-sizing:border-box;font-size:13.5px;margin-bottom:10px;';

    var okBtn = document.createElement('button');
    okBtn.className = 'btn primary';
    okBtn.textContent = '下载并保存';
    okBtn.onclick = async function () {
      var rawUrl = normalizeGitHubUrl(urlInput.value);
      if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) { notify('请输入有效的链接'); return; }
      okBtn.disabled = true; okBtn.textContent = '下载中…';
      try {
        var res = await fetch(rawUrl, { cache: 'no-cache' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        var text = await res.text();
        if (!text || text.trim().length < 5) throw new Error('文件为空');
        var rec;
        if (text.trim().charAt(0) === '{') {
          var pkg = JSON.parse(text);
          if (!pkg.code) throw new Error('缺少 code 字段');
          rec = { id: pkg.id || ('ext_' + Date.now()), name: nameInput.value.trim() || pkg.name || '未命名扩展', version: pkg.version || '1.0', desc: pkg.desc || '', author: pkg.author || '', sourceUrl: rawUrl, code: pkg.code, enabled: true, createdAt: Date.now(), updatedAt: Date.now() };
        } else {
          var fname = rawUrl.split('/').pop().replace(/\.js(\?.*)?$/i, '') || '未命名扩展';
          var meta = parseMetaFromCode(text, fname);
          rec = { id: 'ext_' + Date.now(), name: nameInput.value.trim() || meta.name, version: meta.version, desc: meta.desc, author: meta.author, sourceUrl: rawUrl, code: text, enabled: true, createdAt: Date.now(), updatedAt: Date.now() };
        }
        await dbPutExt(rec);
        runtime.exts = await dbGetAllExts();
        if (!isSafeMode()) executeExtension(rec);
        XQExt.closeSheet();
        renderExtensionsPage();
        notify('已安装：' + rec.name);
      } catch (e) {
        okBtn.disabled = false; okBtn.textContent = '下载并保存';
        notify('下载失败：' + (e && e.message ? e.message : '网络错误'));
      }
    };

    var cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn'; cancelBtn.textContent = '取消';
    cancelBtn.onclick = function () { XQExt.closeSheet(); };

    var titleEl = document.createElement('h3'); titleEl.textContent = '从链接安装扩展';
    var row = document.createElement('div'); row.className = 'btn-row';
    row.appendChild(okBtn); row.appendChild(cancelBtn);
    XQExt.openSheet([titleEl, urlInput, nameInput, row]);
  }

  function openCodeEditorSheet(existing) {
    var isEdit = !!existing;
    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.value = isEdit ? (existing.name || '') : '';
    nameInput.placeholder = '扩展名称（如：好感度状态栏）';
    nameInput.style.cssText = 'width:100%;padding:10px 12px;border-radius:12px;border:1px solid rgba(0,0,0,.14);box-sizing:border-box;font-size:13.5px;margin:6px 0;';

    var descInput = document.createElement('input');
    descInput.type = 'text';
    descInput.value = isEdit ? (existing.desc || '') : '';
    descInput.placeholder = '一句话简介（可选）';
    descInput.style.cssText = 'width:100%;padding:10px 12px;border-radius:12px;border:1px solid rgba(0,0,0,.14);box-sizing:border-box;font-size:13.5px;margin-bottom:8px;';

    var area = document.createElement('textarea');
    area.className = 'xqext-code-area';
    area.placeholder = '// 粘贴扩展 JS 代码（可使用 XQExt 和 storage）';
    area.value = isEdit ? (existing.code || '') : '';

    var saveBtn = document.createElement('button');
    saveBtn.className = 'btn primary';
    saveBtn.textContent = '保存';
    saveBtn.onclick = async function () {
      var code = area.value.trim();
      if (!code) { notify('请先粘贴扩展代码'); return; }
      var meta = parseMetaFromCode(code, nameInput.value.trim() || '未命名扩展');
      var rec = isEdit ? Object.assign({}, existing) : { id: 'ext_' + Date.now(), sourceUrl: '', enabled: true, createdAt: Date.now() };
      rec.name = nameInput.value.trim() || meta.name;
      rec.version = meta.version || rec.version || '1.0';
      rec.desc = descInput.value.trim() || meta.desc || rec.desc || '';
      rec.author = meta.author || rec.author || '';
      rec.code = code;
      rec.updatedAt = Date.now();
      if (isEdit) { disableExtensionRuntime(rec); delete runtime.loadedIds[rec.id]; }
      await dbPutExt(rec);
      runtime.exts = await dbGetAllExts();
      if (rec.enabled && !isSafeMode()) executeExtension(rec);
      XQExt.closeSheet();
      renderExtensionsPage();
      notify('已保存：' + rec.name);
    };

    var cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn'; cancelBtn.textContent = '取消';
    cancelBtn.onclick = function () { XQExt.closeSheet(); };

    var titleEl = document.createElement('h3'); titleEl.textContent = isEdit ? ('编辑：' + existing.name) : '新建扩展';
    var row = document.createElement('div'); row.className = 'btn-row';
    row.appendChild(saveBtn); row.appendChild(cancelBtn);
    XQExt.openSheet([titleEl, nameInput, descInput, area, row]);
  }

  function openExtDetailSheet(rec) {
    var titleEl = document.createElement('h3');
    titleEl.textContent = (rec.name || '未命名扩展') + '  v' + (rec.version || '1.0');
    var hintEl = document.createElement('div');
    hintEl.className = 'hint';
    hintEl.textContent = rec.desc || '暂无简介';

    var box = document.createElement('div');
    box.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:10px;';
    function mk(t, cls, fn) {
      var b = document.createElement('button');
      b.className = 'btn ' + (cls || '');
      b.textContent = t;
      b.style.width = '100%';
      b.onclick = function () { XQExt.closeSheet(); fn(); };
      return b;
    }

    var mf = runtime.manifests[rec.id];
    if (mf && typeof mf.onSettings === 'function') {
      box.appendChild(mk('打开扩展设置', 'primary', function () {
        try { mf.onSettings(XQExt); } catch (e) { notify('设置打开失败：' + e.message); }
      }));
    }
    if (rec.sourceUrl) {
      box.appendChild(mk('检查更新', '', function () { updateExtFromUrl(rec); }));
    }
    box.appendChild(mk('编辑代码', '', function () { openCodeEditorSheet(rec); }));
    box.appendChild(mk('导出为 .json 分享', '', function () { exportSingleExt(rec); }));
    box.appendChild(mk('卸载扩展', 'danger', async function () {
      disableExtensionRuntime(rec);
      delete runtime.loadedIds[rec.id];
      delete runtime.manifests[rec.id];
      delete runtime.errors[rec.id];
      await dbDelExt(rec.id);
      renderExtensionsPage();
      notify('已卸载：' + rec.name);
    }));
    box.appendChild(mk('关闭', '', function () {}));

    var nodes = [titleEl, hintEl];
    if (runtime.errors[rec.id]) {
      var er = document.createElement('div');
      er.style.cssText = 'font-size:12px;color:#dc2626;background:rgba(239,68,68,.09);padding:8px 10px;border-radius:10px;margin-top:6px;';
      er.textContent = '运行报错（已隔离）：' + runtime.errors[rec.id];
      nodes.push(er);
    }
    nodes.push(box);
    XQExt.openSheet(nodes);
  }

  function triggerLocalExtImport() {
    var fi = document.createElement('input');
    fi.type = 'file';
    fi.accept = '.js,.json,application/javascript,application/json,*/*';
    fi.onchange = async function () {
      var f = fi.files && fi.files[0];
      if (!f) return;
      try {
        var text = await f.text();
        var rec;
        if (/\.json$/i.test(f.name) || text.trim().charAt(0) === '{') {
          var pkg = JSON.parse(text);
          if (!pkg || !pkg.code) { notify('不是有效的扩展包'); return; }
          rec = { id: pkg.id || ('ext_' + Date.now()), name: pkg.name || f.name.replace(/\.(json|js)$/i, ''), version: pkg.version || '1.0', desc: pkg.desc || '', author: pkg.author || '', sourceUrl: pkg.sourceUrl || '', code: pkg.code, enabled: true, createdAt: Date.now(), updatedAt: Date.now() };
        } else {
          var base = f.name.replace(/\.js$/i, '');
          var meta = parseMetaFromCode(text, base);
          rec = { id: 'ext_' + Date.now(), name: meta.name, version: meta.version, desc: meta.desc, author: meta.author, sourceUrl: '', code: text, enabled: true, createdAt: Date.now(), updatedAt: Date.now() };
        }
        await dbPutExt(rec);
        runtime.exts = await dbGetAllExts();
        if (!isSafeMode()) executeExtension(rec);
        renderExtensionsPage();
        notify('已导入：' + rec.name);
      } catch (e) {
        notify('导入失败：' + (e && e.message ? e.message : '格式不对'));
      }
    };
    fi.click();
  }

  function exportSingleExt(rec) {
    try {
      var pkg = { format: 'xiaqing-ext-v1', id: rec.id, name: rec.name, version: rec.version || '1.0', desc: rec.desc || '', author: rec.author || '', sourceUrl: rec.sourceUrl || '', code: rec.code };
      var blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
      var fname = (rec.name || 'extension').replace(/[\\/:*?"<>|]/g, '_') + '.ext.json';
      if (typeof window.downloadBlob === 'function') window.downloadBlob(fname, blob);
      else {
        var u = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = u; a.download = fname; document.body.appendChild(a); a.click();
        setTimeout(function () { try { document.body.removeChild(a); URL.revokeObjectURL(u); } catch (_) {} }, 30000);
      }
      notify('已导出：' + fname);
    } catch (_) { notify('导出失败'); }
  }

  async function updateExtFromUrl(rec) {
    if (!rec || !rec.sourceUrl) return;
    notify('正在拉取新版…');
    try {
      var res = await fetch(normalizeGitHubUrl(rec.sourceUrl), { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var text = await res.text();
      disableExtensionRuntime(rec);
      delete runtime.loadedIds[rec.id];
      if (text.trim().charAt(0) === '{') {
        var pkg = JSON.parse(text);
        if (pkg.code) rec.code = pkg.code;
        if (pkg.version) rec.version = pkg.version;
        if (pkg.desc) rec.desc = pkg.desc;
      } else {
        var meta = parseMetaFromCode(text, rec.name);
        rec.code = text;
        if (meta.version) rec.version = meta.version;
        if (meta.desc) rec.desc = meta.desc;
      }
      rec.updatedAt = Date.now();
      await dbPutExt(rec);
      runtime.exts = await dbGetAllExts();
      if (rec.enabled && !isSafeMode()) executeExtension(rec);
      renderExtensionsPage();
      notify('已更新：' + rec.name);
    } catch (e) {
      notify('更新失败：' + (e && e.message ? e.message : '网络错误'));
    }
  }

  /* -------------------- 渲染单列马卡龙卡片页 -------------------- */
  async function renderExtensionsPage() {
    var body = document.getElementById('s-extensions-body');
    if (!body) return;
    runtime.exts = await dbGetAllExts();
    body.innerHTML = '';

    var vnLoaded = !!document.getElementById('xqvn-overlay');
    var enabledCnt = runtime.exts.filter(function (x) { return x.enabled; }).length + (vnLoaded ? 1 : 0);
    var totalCnt = runtime.exts.length + (vnLoaded ? 1 : 0);

    // 1) 顶部栏：左侧返回，右侧「导入」与「保存」放在最顶上
    var topNav = document.createElement('div');
    topNav.className = 'xqext-top-nav';
    var backBtn = document.createElement('button');
    backBtn.className = 'xqext-back-pill';
    backBtn.setAttribute('data-back', '');
    backBtn.textContent = '‹';

    var topActs = document.createElement('div');
    topActs.className = 'xqext-top-actions';
    var bImp = document.createElement('button');
    bImp.className = 'xqext-act-pill';
    bImp.textContent = '＋ 导入';
    bImp.onclick = openImportMenuSheet;

    var bSave = document.createElement('button');
    bSave.className = 'xqext-act-pill dark';
    bSave.textContent = '保存';
    bSave.onclick = async function () {
      for (var i = 0; i < runtime.exts.length; i++) await dbPutExt(runtime.exts[i]);
      notify('扩展状态已保存');
    };
    topActs.appendChild(bImp);
    topActs.appendChild(bSave);
    topNav.appendChild(backBtn);
    topNav.appendChild(topActs);
    body.appendChild(topNav);

    // 2) 大标题与计数
    var hero = document.createElement('div');
    hero.className = 'xqext-hero';
    hero.innerHTML = '<h1>扩展中心</h1><div class="xqext-hero-sub">共 ' + totalCnt + ' 个扩展 · 已启用 ' + enabledCnt + ' 个</div>';
    body.appendChild(hero);

    // 3) 胶囊筛选栏
    var tabs = document.createElement('div');
    tabs.className = 'xqext-tabs';
    [
      ['all', '全部'],
      ['on', '已启用'],
      ['off', '未启用'],
      ['builtin', '内置']
    ].forEach(function (pair) {
      var tb = document.createElement('button');
      tb.className = 'xqext-tab' + (runtime.filter === pair[0] ? ' active' : '');
      tb.textContent = pair[1];
      tb.onclick = function () { runtime.filter = pair[0]; renderExtensionsPage(); };
      tabs.appendChild(tb);
    });
    body.appendChild(tabs);

    // 4) 一列一列的马卡龙圆角卡片列表
    var listEl = document.createElement('div');
    listEl.className = 'xqext-list';

    var rows = [];
    runtime.exts.forEach(function (rec, idx) {
      if (runtime.filter === 'on' && !rec.enabled) return;
      if (runtime.filter === 'off' && rec.enabled) return;
      if (runtime.filter === 'builtin') return;
      rows.push({ kind: 'user', rec: rec, colorIdx: idx });
    });
    if (vnLoaded && (runtime.filter === 'all' || runtime.filter === 'on' || runtime.filter === 'builtin')) {
      rows.push({
        kind: 'builtin',
        colorIdx: runtime.exts.length,
        name: '文游模式',
        sub: '内置模块 · 立绘动图、柔散与点击推进',
        enabled: true
      });
    }

    if (!rows.length) {
      var emp = document.createElement('div');
      emp.className = 'xqext-empty';
      emp.textContent = runtime.filter === 'all'
        ? '还没有安装扩展，点右上角「＋ 导入」即可通过文件、链接或粘贴代码添加。'
        : '这个分类下暂时没有扩展。';
      listEl.appendChild(emp);
    } else {
      rows.forEach(function (item, i) {
        var pal = PASTELS[item.colorIdx % PASTELS.length];
        var icoPath = EXT_ICONS[item.colorIdx % EXT_ICONS.length];
        var card = document.createElement('div');
        card.className = 'xqext-item';
        card.style.background = pal.bg;
        card.style.color = pal.ink;

        var icoBox = document.createElement('div');
        icoBox.className = 'xqext-item-ico';
        icoBox.style.color = pal.ink;
        icoBox.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + icoPath + '"/></svg>';
        card.appendChild(icoBox);

        var mid = document.createElement('div');
        mid.className = 'xqext-item-mid';
        var nm = document.createElement('div');
        nm.className = 'xqext-item-name';
        nm.textContent = item.kind === 'user' ? (item.rec.name || '未命名扩展') : item.name;
        var sb = document.createElement('div');
        sb.className = 'xqext-item-sub';
        sb.style.color = pal.sub;
        sb.textContent = item.kind === 'user'
          ? ('v' + (item.rec.version || '1.0') + ' · ' + (item.rec.desc || '点击卡片管理或编辑'))
          : item.sub;
        mid.appendChild(nm);
        mid.appendChild(sb);

        if (item.kind === 'user' && runtime.errors[item.rec.id]) {
          var er = document.createElement('div');
          er.className = 'xqext-item-err';
          er.textContent = '报错已隔离：' + runtime.errors[item.rec.id];
          mid.appendChild(er);
        }
        card.appendChild(mid);

        // 右侧圆圈勾选开关（像示例图一样极简干净）
        var chk = document.createElement('button');
        chk.type = 'button';
        chk.className = 'xqext-check' + ((item.kind === 'user' ? item.rec.enabled : item.enabled) ? ' on' : '');
        chk.innerHTML = (item.kind === 'user' ? item.rec.enabled : item.enabled)
          ? '<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>'
          : '';
        if (item.kind === 'user') {
          chk.onclick = async function (e) {
            e.stopPropagation();
            item.rec.enabled = !item.rec.enabled;
            await dbPutExt(item.rec);
            if (item.rec.enabled) {
              if (!isSafeMode()) executeExtension(item.rec);
              notify('已启用：' + item.rec.name);
            } else {
              disableExtensionRuntime(item.rec);
              notify('已停用：' + item.rec.name);
            }
            renderExtensionsPage();
          };
          card.onclick = function () { openExtDetailSheet(item.rec); };
        } else {
          chk.onclick = function (e) { e.stopPropagation(); notify('文游模式为内置模块，始终保持启用'); };
          card.onclick = function () { notify('文游模式已并入原版数据大备份'); };
        }
        card.appendChild(chk);
        listEl.appendChild(card);
      });
    }
    body.appendChild(listEl);

    // 5) 底部轻巧安全模式条
    var safe = isSafeMode();
    var safeBar = document.createElement('div');
    safeBar.className = 'xqext-safe-pill' + (safe ? ' on' : '');
    var safeTxt = document.createElement('span');
    safeTxt.textContent = safe ? '安全模式已开启（已暂停全部第三方扩展）' : '安全模式（扩展异常时可一键隔离）';
    safeBar.appendChild(safeTxt);
    if (typeof window.switchEl === 'function') {
      var sw = window.switchEl(safe, function (v) {
        setSafeMode(v);
        renderExtensionsPage();
        notify(v ? '已开启安全模式，刷新后生效' : '已关闭安全模式，刷新后恢复');
      });
      safeBar.appendChild(sw.el);
    }
    body.appendChild(safeBar);
  }

  /* -------------------- 无侵入接入原版「数据备份」大备份 -------------------- */
  function installExtBackupHook() {
    if (window.__xqExtBackupHooked) return;
    if (typeof window.PARTS === 'undefined' || !Array.isArray(window.PARTS)) return;
    window.__xqExtBackupHooked = true;

    if (!window.PARTS.some(function (p) { return p.id === 'exts'; })) {
      window.PARTS.push({
        id: 'exts',
        name: '扩展中心',
        stores: ['extItems'],
        hint: '已安装的第三方扩展代码、启用状态及扩展独立数据'
      });
    }

    if (typeof window.partCountsLocal === 'function') {
      var prevCounts = window.partCountsLocal;
      window.partCountsLocal = async function () {
        var extPart = window.PARTS.find(function (p) { return p.id === 'exts'; });
        var savedStores = extPart ? extPart.stores : null;
        if (extPart) extPart.stores = [];
        var o;
        try { o = await prevCounts(); } finally {
          if (extPart && savedStores) extPart.stores = savedStores;
        }
        var all = await dbGetAllExts();
        o.exts = all.length;
        return o;
      };
    }

    if (typeof window.exportBlob === 'function') {
      var prevExportBlob = window.exportBlob;
      window.exportBlob = async function (partIds, withKey, onStep, opts) {
        var list = Array.isArray(partIds) ? partIds : [];
        var wantExt = list.indexOf('exts') >= 0;
        var baseIds = list.filter(function (id) { return id !== 'exts'; });
        var r = await prevExportBlob(baseIds, withKey, onStep, opts);
        if (!wantExt) return r;
        if (onStep) onStep('扩展中心');
        var items = await dbGetAllExts();
        var kv = exportAllExtKv();
        var extraParts = [r.blob.slice(0, Math.max(0, r.blob.size - 1))];
        extraParts.push(',"extItems":' + JSON.stringify(items));
        extraParts.push(',"extKv":' + JSON.stringify(kv));
        extraParts.push('}');
        r.blob = new Blob(extraParts, { type: 'application/json' });
        r.counts = r.counts || {};
        r.counts.extItems = items.length;
        return r;
      };
    }

    if (typeof window.applyImportStream === 'function' && typeof window.streamBackup === 'function') {
      var prevApplyImportStream = window.applyImportStream;
      window.applyImportStream = async function (file, partIds, replaceMode, onProgress, chunkSize) {
        var list = Array.isArray(partIds) ? partIds : [];
        var wantExt = list.indexOf('exts') >= 0;
        var baseIds = list.filter(function (id) { return id !== 'exts'; });
        var r = await prevApplyImportStream(file, baseIds, replaceMode, onProgress, chunkSize);
        if (!wantExt) return r;
        var extItems = [];
        var hasExtKey = false;
        var extKv = null;
        await window.streamBackup(file, {
          arrayStart: function (key) { if (key === 'extItems') hasExtKey = true; },
          item: function (key, raw) { if (key === 'extItems') { try { extItems.push(JSON.parse(raw)); } catch (_) {} } },
          value: function (key, raw) { if (key === 'extKv') { try { extKv = JSON.parse(raw); } catch (_) {} } }
        }, null, chunkSize);
        if (hasExtKey) {
          if (replaceMode) await dbClearExts();
          for (var i = 0; i < extItems.length; i++) {
            if (extItems[i] && extItems[i].id) await dbPutExt(extItems[i]);
          }
          r.wrote = r.wrote || {};
          r.wrote.extItems = extItems.length;
        }
        if (extKv) importAllExtKv(extKv, replaceMode);
        runtime.exts = await dbGetAllExts();
        if (!isSafeMode()) {
          runtime.exts.forEach(function (rec) { if (rec.enabled) executeExtension(rec); });
        }
        return r;
      };
    }
  }

  /* -------------------- 初始化挂载 -------------------- */
  function init() {
    injectStyles();
    addScreen('s-extensions', '扩展中心', renderExtensionsPage, true);
    addHomeApp({
      name: '扩展中心',
      color: '#93a8f8',
      icon: EXT_ICONS[1],
      tap: function () { if (typeof window.go === 'function') window.go('s-extensions'); }
    });
    installExtBackupHook();
    setTimeout(installExtBackupHook, 900);
    bootAllExtensions();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
