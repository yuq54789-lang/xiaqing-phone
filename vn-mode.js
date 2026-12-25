/* ==========================================================================
 * 夏青Phone · 文游模式扩展 v3.8 (vn-mode.js)
 * --------------------------------------------------------------------------
 * 零侵入 app.js，升级仅需覆盖本文件：
 * 1. 主角（我）与 AI 共用同一个文游对话框轮流显示（支持文字/图片/表情包/语音）。
 * 2. 对话框高度可自由上下调节并记住位置；底部按钮改为「回复」在内、「发送」在外。
 * 3. 消息语速放慢且支持三档可调，新增清脆消息提示音（可开关）。
 * 4. 立绘新增「左右位置」调节、呼吸动画；立绘/场景支持自定义命名与自动绑定。
 * 5. 后台非侵入式注入系统提示词：AI 实时感知当前立绘与场景，并可自主切换。
 * 6. 身体部位互动改为后台系统提示词注入（不发奇怪聊天气泡），等点「回复」时带给 AI，
 *    带防误触冷却与可视化「点位校准」（支持手指拖动圆点对齐半身/全身立绘）。
 * ========================================================================== */
(function () {
  'use strict';

  var VERSION = '3.5';
  var DB_NAME = 'xiaqing-vn-assets';
  var DB_STORE = 'char_vn';
  var DB_VER = 1;
  var PREFS_KEY = 'xqvn_global_prefs_v3';
  var STYLE_ID = 'xqvn-style';
  var OVERLAY_ID = 'xqvn-overlay';
  var TOGGLE_ID = 'xqvn-toggle-btn';

  /* -------------------- 统一风格 SVG 线条图标库 -------------------- */
  var ICO = {
    back: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    moon: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    thought: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
    sprite: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7" r="3.5"/><path d="M5.5 20.5a6.5 6.5 0 0 1 13 0"/></svg>',
    bg: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5-4.5 4.5-2.5-2.5L3 19"/></svg>',
    history: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>',
    touch: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-4 0v4"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2a8 8 0 0 1-6.2-3L4 16.5a1.8 1.8 0 0 1 2.7-2.3L8 15.5"/></svg>',
    settings: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2.2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2.2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="10" cy="18" r="2.2" fill="currentColor"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
    image: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="M21 15.5l-4.8-4.8-4.7 4.7-2.5-2.4L3 19"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3M8.5 21h7"/></svg>',
    regen: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 4v5h-5"/></svg>',
    edit: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    wave: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12h.01"/><path d="M10 9.5a3.5 3.5 0 0 1 0 5"/><path d="M14 7a7 7 0 0 1 0 10"/><path d="M18 4.5a10.5 10.5 0 0 1 0 15"/></svg>',
    dialog: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 3V6z"/></svg>',
    target: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>'
  };

  /* -------------------- 默认身体部位热区预设 -------------------- */
  function presetHotspots(kind) {
    if (kind === 'half') {
      return [
        { key: 'head', label: '脑袋', action: '轻轻摸了摸你的脑袋', x: 0.50, y: 0.16, r: 0.12 },
        { key: 'face', label: '脸颊', action: '轻轻摸了摸你的脸颊', x: 0.50, y: 0.32, r: 0.11 },
        { key: 'shoulder', label: '肩膀', action: '轻轻拍了拍你的肩膀', x: 0.50, y: 0.52, r: 0.14 },
        { key: 'chest', label: '胸口', action: '轻轻戳了戳你的胸口', x: 0.50, y: 0.68, r: 0.12 },
        { key: 'handL', label: '左手', action: '轻轻牵住了你的手', x: 0.24, y: 0.78, r: 0.12 },
        { key: 'handR', label: '右手', action: '轻轻牵住了你的手', x: 0.76, y: 0.78, r: 0.12 },
        { key: 'waist', label: '腰', action: '轻轻碰了碰你的腰', x: 0.50, y: 0.88, r: 0.12 }
      ];
    }
    return [
      { key: 'head', label: '脑袋', action: '轻轻摸了摸你的脑袋', x: 0.50, y: 0.10, r: 0.10 },
      { key: 'face', label: '脸颊', action: '轻轻摸了摸你的脸颊', x: 0.50, y: 0.19, r: 0.09 },
      { key: 'shoulder', label: '肩膀', action: '轻轻拍了拍你的肩膀', x: 0.50, y: 0.30, r: 0.12 },
      { key: 'chest', label: '胸口', action: '轻轻戳了戳你的胸口', x: 0.50, y: 0.41, r: 0.10 },
      { key: 'handL', label: '左手', action: '轻轻牵住了你的手', x: 0.26, y: 0.50, r: 0.11 },
      { key: 'handR', label: '右手', action: '轻轻牵住了你的手', x: 0.74, y: 0.50, r: 0.11 },
      { key: 'waist', label: '腰', action: '轻轻碰了碰你的腰', x: 0.50, y: 0.56, r: 0.11 },
      { key: 'leg', label: '腿', action: '轻轻碰了碰你的腿', x: 0.50, y: 0.78, r: 0.14 }
    ];
  }

  /* -------------------- 全局偏好（localStorage） -------------------- */
  function loadPrefs() {
    var def = {
      dlgOffsetY: 36,     // 对话框往上偏移像素（默认比之前抬高 36px）
      speed: 'normal',    // 'slow' | 'normal' | 'fast'
      sound: true,        // 消息提示音开关
      advanceMode: 'manual', // 'manual' 点击推进 | 'auto' 自动连播
      userName: '我'      // 主角对话框显示名
    };
    try {
      var raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
      return Object.assign(def, raw || {});
    } catch (_) { return def; }
  }

  function savePrefs(p) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (_) {}
  }

  function getSpeedConfig() {
    var s = state.prefs.speed || 'normal';
    if (s === 'slow') return { charMs: 74, holdMs: 3200, autoHideMs: 7200 };
    if (s === 'fast') return { charMs: 32, holdMs: 1650, autoHideMs: 4800 };
    return { charMs: 52, holdMs: 2400, autoHideMs: 6000 };
  }

  var state = {
    active: false,
    cid: null,
    thoughtOpen: false,
    touchEnabled: true,
    calibrating: false,
    lastTouchAt: 0,
    pendingTouches: [],   // 待注入到下一次 AI 请求中的互动提示
    messages: [],
    aiList: [],
    aiCursor: -1,
    seenIds: {},
    lastUserMsgId: null,
    queue: [],
    playingQueue: false,
    waitingTap: false,
    typingFinishFn: null,
    typeTimer: null,
    hideTimer: null,
    dlgVisible: false,
    dlgPinned: false,
    dlgRole: 'assistant', // 'assistant' | 'user'
    typingPoll: null,
    prefs: loadPrefs(),
    assets: defaultAssets(),
    audioCtx: null,
    isSelfChime: false,
    allowVoiceUntil: 0,
    fullHeight: window.innerHeight || 800,
    kbOpen: false
  };

  function defaultAssets() {
    return {
      vnName: '',
      enabled: false,
      sprites: [], // [{ id, name, dataUrl, scale, offsetX, offsetY, bindBgId, hotspots }]
      spriteIdx: 0,
      bgs: [],     // [{ id, name, dataUrl, bindSpriteId }]
      bgIdx: 0
    };
  }

  function normalizeAssets(raw) {
    var a = defaultAssets();
    if (!raw) return a;
    a.vnName = raw.vnName || '';
    a.enabled = !!raw.enabled;
    if (Array.isArray(raw.sprites) && raw.sprites.length) {
      a.sprites = raw.sprites.map(function (sp, idx) {
        return {
          id: sp.id || ('sp_' + idx),
          name: sp.name || ('立绘' + (idx + 1)),
          dataUrl: sp.dataUrl,
          thumbUrl: sp.thumbUrl || '',
          scale: Number(sp.scale) || 1.02,
          offsetX: isNaN(Number(sp.offsetX)) ? 0 : Number(sp.offsetX),
          offsetY: isNaN(Number(sp.offsetY)) ? 20 : Number(sp.offsetY),
          fadeBottom: isNaN(Number(sp.fadeBottom)) ? 0 : Number(sp.fadeBottom),
          bottomMist: isNaN(Number(sp.bottomMist)) ? 0 : Number(sp.bottomMist),
          bindBgId: sp.bindBgId || '',
          hotspots: Array.isArray(sp.hotspots) && sp.hotspots.length ? sp.hotspots : presetHotspots('half')
        };
      });
      a.spriteIdx = Math.min(Math.max(0, Number(raw.spriteIdx) || 0), a.sprites.length - 1);
    } else if (raw.sprite) {
      a.sprites = [{
        id: 'sp_0', name: '默认立绘', dataUrl: raw.sprite,
        scale: Number(raw.scale) || 1.02,
        offsetX: 0,
        offsetY: isNaN(Number(raw.offsetY)) ? 20 : Number(raw.offsetY),
        fadeBottom: 0,
        bottomMist: 0,
        bindBgId: '',
        hotspots: presetHotspots('half')
      }];
      a.spriteIdx = 0;
    }
    if (Array.isArray(raw.bgs) && raw.bgs.length) {
      a.bgs = raw.bgs.map(function (bg, idx) {
        return {
          id: bg.id || ('bg_' + idx),
          name: bg.name || ('场景' + (idx + 1)),
          dataUrl: bg.dataUrl,
          bindSpriteId: bg.bindSpriteId || ''
        };
      });
      a.bgIdx = Math.min(Math.max(0, Number(raw.bgIdx) || 0), a.bgs.length - 1);
    } else if (raw.bg) {
      a.bgs = [{ id: 'bg_0', name: '默认场景', dataUrl: raw.bg, bindSpriteId: '' }];
      a.bgIdx = 0;
    }
    return a;
  }

  /* -------------------- 独立 IndexedDB -------------------- */
  function openVnDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE, { keyPath: 'cid' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function loadCharVn(cid) {
    if (!cid) return Promise.resolve(defaultAssets());
    return openVnDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var req = tx.objectStore(DB_STORE).get(cid);
        req.onsuccess = function () { resolve(normalizeAssets(req.result)); };
        req.onerror = function () { resolve(defaultAssets()); };
      });
    }).catch(function () { return defaultAssets(); });
  }

  function saveCharVn(cid, assetsObj) {
    if (!cid) return Promise.resolve();
    var rec = Object.assign({ cid: cid }, assetsObj || state.assets);
    return openVnDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(rec);
        tx.oncomplete = function () { resolve(rec); };
        tx.onerror = function () { reject(tx.error); };
      });
    }).catch(function () {});
  }

  function loadAllCharVn() {
    return openVnDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var req = tx.objectStore(DB_STORE).getAll();
        req.onsuccess = function () { resolve(Array.isArray(req.result) ? req.result : []); };
        req.onerror = function () { resolve([]); };
      });
    }).catch(function () { return []; });
  }

  function importAllCharVn(records) {
    if (!Array.isArray(records) || !records.length) return Promise.resolve(0);
    return openVnDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        var store = tx.objectStore(DB_STORE);
        var count = 0;
        records.forEach(function (rec) {
          if (rec && rec.cid) {
            var clean = normalizeAssets(rec);
            clean.cid = rec.cid;
            store.put(clean);
            count++;
          }
        });
        tx.oncomplete = function () { resolve(count); };
        tx.onerror = function () { reject(tx.error || new Error('db error')); };
      });
    });
  }

  function clearAllCharVn() {
    return openVnDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).clear();
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error('clear error')); };
      });
    });
  }

  /* -------------------- 无侵入接入原版「数据备份」大备份（零改动 app.js） -------------------- */
  function installNativeBackupHook() {
    if (window.__xqvnBackupHooked) return;
    if (typeof window.PARTS === 'undefined' || !Array.isArray(window.PARTS)) return;
    window.__xqvnBackupHooked = true;

    // 1) 在原版「数据备份」分区列表注册「文游模式」
    if (!window.PARTS.some(function (p) { return p.id === 'vn'; })) {
      window.PARTS.push({
        id: 'vn',
        name: '文游模式',
        stores: ['vnAssets'],
        local: [PREFS_KEY],
        hint: '各角色的立绘/动图、场景背景、位置/柔散参数、互动点位与文游设置'
      });
    }

    // 2) 接管分区计数，安全统计 xiaqing-vn-assets 而不碰原版 db
    if (typeof window.partCountsLocal === 'function') {
      window.partCountsLocal = async function () {
        var o = {};
        for (var i = 0; i < window.PARTS.length; i++) {
          var p = window.PARTS[i];
          if (p.id === 'vn') {
            var vnRecs = await loadAllCharVn();
            o.vn = vnRecs.length;
            continue;
          }
          var n = 0;
          for (var j = 0; j < p.stores.length; j++) {
            n += await window.reqP(window.db.transaction(p.stores[j]).objectStore(p.stores[j]).count());
          }
          o[p.id] = n;
        }
        return o;
      };
    }

    // 3) 接管大备份导出：原版先正常导出，再零拷贝拼入 vnAssets
    if (typeof window.exportBlob === 'function') {
      var origExportBlob = window.exportBlob;
      window.exportBlob = async function (partIds, withKey, onStep, opts) {
        var list = Array.isArray(partIds) ? partIds : [];
        var wantVn = list.indexOf('vn') >= 0;
        var baseIds = list.filter(function (id) { return id !== 'vn'; });
        var r = await origExportBlob(baseIds, withKey, onStep, opts);
        if (!wantVn) return r;
        if (onStep) onStep('文游模式');
        var recs = await loadAllCharVn();
        var slim = recs.map(function (rec) {
          var copy = normalizeAssets(rec);
          copy.cid = rec.cid;
          copy.sprites = (copy.sprites || []).map(function (sp) {
            var s = Object.assign({}, sp);
            delete s.thumbUrl;
            return s;
          });
          return copy;
        });
        var extraParts = [r.blob.slice(0, Math.max(0, r.blob.size - 1))];
        extraParts.push(',"vnAssets":' + JSON.stringify(slim));
        try {
          var prefStr = localStorage.getItem(PREFS_KEY);
          if (prefStr) extraParts.push(',"vnPrefs":' + JSON.stringify(prefStr));
        } catch (_) {}
        extraParts.push('}');
        r.blob = new Blob(extraParts, { type: 'application/json' });
        r.counts = r.counts || {};
        r.counts.vnAssets = slim.length;
        return r;
      };
    }

    // 4) 接管大备份流式导入：原版正常导入其他分区，再流式恢复 vnAssets 与 vnPrefs
    if (typeof window.applyImportStream === 'function' && typeof window.streamBackup === 'function') {
      var origApplyImportStream = window.applyImportStream;
      window.applyImportStream = async function (file, partIds, replaceMode, onProgress, chunkSize) {
        var list = Array.isArray(partIds) ? partIds : [];
        var wantVn = list.indexOf('vn') >= 0;
        var baseIds = list.filter(function (id) { return id !== 'vn'; });
        var r = await origApplyImportStream(file, baseIds, replaceMode, onProgress, chunkSize);
        if (!wantVn) return r;
        var vnItems = [];
        var hasVnKey = false;
        var vnPrefsRaw = null;
        await window.streamBackup(file, {
          arrayStart: function (key) { if (key === 'vnAssets') hasVnKey = true; },
          item: function (key, raw) {
            if (key === 'vnAssets') {
              try { vnItems.push(JSON.parse(raw)); } catch (_) {}
            }
          },
          value: function (key, raw) {
            if (key === 'vnPrefs') {
              try { vnPrefsRaw = JSON.parse(raw); } catch (_) {}
            }
          }
        }, null, chunkSize);
        if (hasVnKey) {
          if (replaceMode) await clearAllCharVn();
          if (vnItems.length) await importAllCharVn(vnItems);
          r.wrote = r.wrote || {};
          r.wrote.vnAssets = vnItems.length;
        }
        if (typeof vnPrefsRaw === 'string' && vnPrefsRaw) {
          try { localStorage.setItem(PREFS_KEY, vnPrefsRaw); } catch (_) {}
          state.prefs = loadPrefs();
          if (ui && ui.dlgLift) applyPrefsToUi();
        }
        if (state.active && state.cid) {
          state.assets = await loadCharVn(state.cid);
          warmVideoSprites(state.cid, state.assets);
          applyVisualAssets();
        }
        return r;
      };
    }
  }

  /* -------------------- 消息提示音（Web Audio 清脆双音） -------------------- */
  function unlockAudio() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!state.audioCtx) state.audioCtx = new AC();
      if (state.audioCtx.state === 'suspended') state.audioCtx.resume();
    } catch (_) {}
  }

  function playMsgSound() {
    if (!state.prefs.sound) return;
    try {
      unlockAudio();
      var ctx = state.audioCtx;
      if (!ctx) return;
      var now = ctx.currentTime;
      // 柔和的聊天气泡提示音（类似水滴叮咚）
      var osc1 = ctx.createOscillator();
      var gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(660, now);
      osc1.frequency.exponentialRampToValueAtTime(880, now + 0.08);
      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      state.isSelfChime = true;
      try { osc1.start(now); } finally { state.isSelfChime = false; }
      osc1.stop(now + 0.24);
    } catch (_) { state.isSelfChime = false; }
  }

  /* 文游模式开启时，自动屏蔽后台普通气泡页的提示音，避免与文游提示音/节奏冲突（不影响音乐与语音播报） */
  function installSoundGuard() {
    if (window.__xqvnSoundGuard) return;
    window.__xqvnSoundGuard = true;
    try {
      if (window.OscillatorNode && OscillatorNode.prototype && OscillatorNode.prototype.start) {
        var origOscStart = OscillatorNode.prototype.start;
        OscillatorNode.prototype.start = function () {
          if (state.active && !state.isSelfChime) {
            return;
          }
          return origOscStart.apply(this, arguments);
        };
      }
    } catch (_) {}
    try {
      if (window.HTMLMediaElement && HTMLMediaElement.prototype && HTMLMediaElement.prototype.play) {
        var origMediaPlay = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          if (state.active && !state.isSelfChime && Date.now() > state.allowVoiceUntil) {
            var isMusic = false;
            try { isMusic = !!(this.closest && this.closest('#s-music, #music-mini, #listen-pop')); } catch (_) {}
            var dur = this.duration;
            var src = String(this.currentSrc || this.src || '');
            var looksLikeShortChime = (!isMusic) && ((dur > 0 && dur < 2.2) || /notif|ding|beep|msg|tone|pop|chime/i.test(src) || (src.indexOf('data:audio/') === 0 && src.length < 45000));
            if (looksLikeShortChime) {
              return Promise.resolve();
            }
          }
          return origMediaPlay.apply(this, arguments);
        };
      }
    } catch (_) {}
  }

  /* -------------------- 通用工具 -------------------- */
  function notify(msg) {
    if (typeof window.toast === 'function') {
      window.toast(msg);
      return;
    }
    var t = document.getElementById('xqvn-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  function getCurChar() {
    try { return typeof cur !== 'undefined' && cur ? cur : null; } catch (_) { return null; }
  }

  function isChatActive() {
    var sc = document.getElementById('s-chat');
    return !!(sc && sc.classList.contains('active'));
  }

  function checkTyping(cid) {
    try { return typeof isTyping === 'function' && cid ? !!isTyping(cid) : false; } catch (_) { return false; }
  }

  function getDisplayName() {
    var c = getCurChar();
    if (state.assets && state.assets.vnName && state.assets.vnName.trim()) {
      return state.assets.vnName.trim();
    }
    return c ? c.name : '角色';
  }

  function getUserName() {
    return (state.prefs && state.prefs.userName && state.prefs.userName.trim()) ? state.prefs.userName.trim() : '我';
  }

  function stripVnTags(str) {
    return String(str || '')
      .replace(/\[(?:立绘|表情|sprite|场景|背景|scene|bg)\s*[:：]\s*[^\]\n]+\]/gi, '')
      .replace(/^\s+|\s+$/g, '');
  }

  function formatPlainText(m) {
    if (!m) return '';
    if (m.type === 'sticker') return '[表情包]';
    if (m.type === 'image') return '[图片]';
    if (m.type === 'voice') {
      var vt = (m.meta && (m.meta.text || m.meta.transcript)) || (typeof m.content === 'string' && !/^data:|^https?:/.test(m.content) ? m.content : '');
      return vt ? '语音：' + stripVnTags(vt) : '[语音消息]';
    }
    return stripVnTags(m.content || '');
  }

  function readImageFile(file, isBg) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('读取失败')); };
      reader.onload = function () {
        var dataUrl = reader.result;
        var mime = String((file && file.type) || '').toLowerCase();
        var fname = String((file && file.name) || '').toLowerCase();
        // 动图（GIF / WebP / APNG）或循环视频原样保留，不经画布压成静态图
        if (!isBg && (/gif|webp|video/.test(mime) || /\.(gif|webp|apng|webm|mp4|mov)$/.test(fname))) {
          resolve(dataUrl);
          return;
        }
        var img = new Image();
        img.onload = function () {
          var maxSide = 1600;
          if (!isBg && img.width <= maxSide && img.height <= maxSide) {
            resolve(dataUrl);
            return;
          }
          var ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
          var c = document.createElement('canvas');
          c.width = Math.round(img.width * ratio);
          c.height = Math.round(img.height * ratio);
          var ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(isBg ? c.toDataURL('image/jpeg', 0.88) : c.toDataURL('image/png'));
        };
        img.onerror = function () { resolve(dataUrl); };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function triggerNativeVoicePlay(msgId, btnEl) {
    if (!msgId) return false;
    state.allowVoiceUntil = Date.now() + 60000;
    var row = document.querySelector('#msgs .row[data-id="' + msgId + '"]');
    if (!row) {
      notify('未找到对应的语音节点，可切回气泡播放');
      return false;
    }
    var target =
      row.querySelector('.voice-play, .tts-btn, .v-play, [data-play], [aria-label*="播"], [title*="播"]') ||
      row.querySelector('.bubble.voice, .voice, audio') ||
      row.querySelector('.bubble');
    if (target) {
      if (btnEl) {
        btnEl.classList.add('playing');
        setTimeout(function () { btnEl.classList.remove('playing'); }, 3500);
      }
      if (target.tagName === 'AUDIO') {
        try { target.play(); } catch (_) {}
      } else {
        target.click();
      }
      return true;
    }
    notify('该消息没有可播放的语音');
    return false;
  }

  function hasNativeTtsButton(msgId) {
    if (!msgId) return false;
    var row = document.querySelector('#msgs .row[data-id="' + msgId + '"]');
    if (!row) return false;
    return !!row.querySelector('.voice-play, .tts-btn, .v-play, .bubble.voice, [aria-label*="播"], [title*="播"]');
  }

  function triggerNativePlusAction(keywordRegex, fallbackMsg) {
    var plusBtn = document.getElementById('b-plus');
    var plusMenu = document.getElementById('plusmenu');
    var plusStack = document.getElementById('plus-stack');
    if (!plusBtn || !plusStack) {
      notify(fallbackMsg);
      return;
    }
    var wasHidden = plusMenu && plusMenu.hidden;
    if (wasHidden) plusBtn.click();
    setTimeout(function () {
      var btns = plusStack.querySelectorAll('button, .item, [role="button"]');
      var found = null;
      for (var i = 0; i < btns.length; i++) {
        var txt = (btns[i].textContent || btns[i].getAttribute('aria-label') || '').trim();
        if (keywordRegex.test(txt)) {
          found = btns[i];
          break;
        }
      }
      if (found) {
        found.click();
      } else {
        if (plusMenu && !plusMenu.hidden) plusBtn.click();
        notify(fallbackMsg);
      }
    }, 60);
  }

  /* -------------------- 后台系统提示词注入（零改动 app.js） -------------------- */
  function buildVnSystemPrompt() {
    if (!state.active) return '';
    var parts = [];
    var sprites = state.assets.sprites || [];
    var bgs = state.assets.bgs || [];
    var curSp = currentSprite();
    var curBg = currentBg();

    if (sprites.length || bgs.length) {
      var lines = ['[文游模式画面状态]'];
      if (sprites.length) {
        var spNames = sprites.map(function (s) { return s.name; }).join('、');
        lines.push('当前立绘：' + (curSp ? curSp.name : '无') + '（可切换立绘：' + spNames + '）');
      }
      if (bgs.length) {
        var bgNames = bgs.map(function (b) { return b.name; }).join('、');
        lines.push('当前场景：' + (curBg ? curBg.name : '无') + '（可切换场景：' + bgNames + '）');
      }
      if (sprites.length > 1 || bgs.length > 1) {
        lines.push('切换规则：你可以根据剧情与情绪主动切换画面。如需切换，只需在回复开头或结尾加上 [立绘:立绘名] 或 [场景:场景名]（系统会自动切换并隐藏标签，请勿解释或提及标签本身）；无需切换时不要加标签。');
      }
      parts.push(lines.join('\n'));
    }

    if (state.pendingTouches.length) {
      var actions = state.pendingTouches.join('；');
      parts.push('[文游互动系统提示]\n在你回复之前，用户对画面中的你做出了以下肢体互动：' + actions + '。请在本次回复中自然地对这些触碰做出符合人设的反应，不要直接复述系统提示。');
    }

    return parts.join('\n\n');
  }

  function installFetchInterceptor() {
    if (window.__xqvnFetchInstalled || typeof window.fetch !== 'function') return;
    window.__xqvnFetchInstalled = true;
    var origFetch = window.fetch.bind(window);

    window.fetch = function (input, init) {
      try {
        if (state.active && init && init.method && String(init.method).toUpperCase() === 'POST' && typeof init.body === 'string' && init.body.charAt(0) === '{') {
          var payload = JSON.parse(init.body);
          var isOpenAI = Array.isArray(payload.messages) && payload.messages.length > 0;
          var isGemini = Array.isArray(payload.contents) && payload.contents.length > 0;

          if (isOpenAI || isGemini) {
            var injectText = buildVnSystemPrompt();
            if (injectText) {
              if (isOpenAI) {
                var firstSys = payload.messages.find(function (m) { return m && m.role === 'system'; });
                if (firstSys && typeof firstSys.content === 'string') {
                  firstSys.content = firstSys.content + '\n\n' + injectText;
                } else if (typeof payload.system === 'string') {
                  payload.system = payload.system + '\n\n' + injectText;
                } else {
                  payload.messages.unshift({ role: 'system', content: injectText });
                }
              } else if (isGemini) {
                if (payload.systemInstruction && Array.isArray(payload.systemInstruction.parts)) {
                  payload.systemInstruction.parts.push({ text: '\n\n' + injectText });
                } else {
                  payload.systemInstruction = { parts: [{ text: injectText }] };
                }
              }
              init = Object.assign({}, init, { body: JSON.stringify(payload) });
              // 本次已带给 AI，清空待发送的触碰互动队列
              if (state.pendingTouches.length) {
                state.pendingTouches = [];
                updateTouchBadge();
              }
            }
          }
        }
      } catch (_) {}
      return origFetch(input, init);
    };
  }

  /* 解析 AI 回复里的 [立绘:xxx] / [场景:xxx] 并自动切换 */
  function parseAndApplyAiSwitch(rawText) {
    if (!rawText) return;
    var str = String(rawText);
    var spMatch = str.match(/\[(?:立绘|表情|sprite)\s*[:：]\s*([^\]\n]+)\]/i);
    var bgMatch = str.match(/\[(?:场景|背景|scene|bg)\s*[:：]\s*([^\]\n]+)\]/i);
    var changed = false;

    if (spMatch && spMatch[1]) {
      var targetSp = spMatch[1].trim();
      var spIdx = findAssetIndexByName(state.assets.sprites, targetSp);
      if (spIdx >= 0 && spIdx !== state.assets.spriteIdx) {
        selectSpriteByIndex(spIdx, !bgMatch);
        changed = true;
      }
    }
    if (bgMatch && bgMatch[1]) {
      var targetBg = bgMatch[1].trim();
      var bgIdx = findAssetIndexByName(state.assets.bgs, targetBg);
      if (bgIdx >= 0 && bgIdx !== state.assets.bgIdx) {
        selectBgByIndex(bgIdx, !spMatch);
        changed = true;
      }
    }
    if (changed) {
      saveCharVn(state.cid, state.assets);
      applyVisualAssets();
    }
  }

  function findAssetIndexByName(list, query) {
    if (!Array.isArray(list) || !list.length || !query) return -1;
    var q = query.trim().toLowerCase();
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].name || '').trim().toLowerCase() === q) return i;
    }
    for (var j = 0; j < list.length; j++) {
      var n = String(list[j].name || '').trim().toLowerCase();
      if (n && (n.indexOf(q) >= 0 || q.indexOf(n) >= 0)) return j;
    }
    return -1;
  }

  function selectSpriteByIndex(idx, allowFollowBind) {
    var list = state.assets.sprites || [];
    if (idx < 0 || idx >= list.length) return;
    state.assets.spriteIdx = idx;
    var sp = list[idx];
    if (allowFollowBind && sp && sp.bindBgId) {
      var bIdx = (state.assets.bgs || []).findIndex(function (b) { return b.id === sp.bindBgId; });
      if (bIdx >= 0) state.assets.bgIdx = bIdx;
    }
  }

  function selectBgByIndex(idx, allowFollowBind) {
    var list = state.assets.bgs || [];
    if (idx < 0 || idx >= list.length) return;
    state.assets.bgIdx = idx;
    var bg = list[idx];
    if (allowFollowBind && bg && bg.bindSpriteId) {
      var sIdx = (state.assets.sprites || []).findIndex(function (s) { return s.id === bg.bindSpriteId; });
      if (sIdx >= 0) state.assets.spriteIdx = sIdx;
    }
  }

  /* -------------------- 样式注入 -------------------- */
  function injectStyles() {
    var old = document.getElementById(STYLE_ID);
    if (old) old.remove();
    var SAFE_TOP = 'max(env(safe-area-inset-top, 0px), var(--apk-top, 0px))';
    var css = `
#${TOGGLE_ID} {
  font-size: 12px !important; font-weight: 600 !important;
  padding: 0 10px !important; height: 30px !important; width: auto !important;
  border-radius: 999px !important;
  background: rgba(91, 164, 230, 0.16) !important; color: #2563eb !important;
  border: 1px solid rgba(91, 164, 230, 0.35) !important;
  margin-right: 4px !important; white-space: nowrap !important; flex-shrink: 0 !important;
}
body.xqvn-open #s-chat > header.bar,
body.xqvn-open #s-chat > #msgs,
body.xqvn-open #s-chat > #composer,
body.xqvn-open #s-chat > #quote-bar,
body.xqvn-open #s-chat > #selbar,
body.xqvn-open #s-chat > #plusmenu,
body.xqvn-open #s-chat > #listen-pop {
  visibility: hidden !important; pointer-events: none !important;
}
#${OVERLAY_ID} {
  position: fixed !important; inset: 0 !important;
  width: 100% !important; max-width: 720px !important; margin: 0 auto !important;
  height: 100% !important; z-index: 45 !important;
  display: flex !important; flex-direction: column !important; overflow: hidden !important;
  background: linear-gradient(160deg, #1b2a4a 0%, #2b3f6b 52%, #1a243d 100%) !important;
  color: #1e293b;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  box-sizing: border-box;
}
#${OVERLAY_ID} * { box-sizing: border-box; }
#${OVERLAY_ID}[hidden] { display: none !important; }
.xqvn-bg {
  position: absolute; top: 0; left: 0; width: 100%; height: var(--xqvn-full-h, 100vh);
  object-fit: cover; z-index: 1;
  transition: opacity 0.4s ease;
}
.xqvn-bg[hidden] { display: none; }
.xqvn-vignette {
  position: absolute; inset: 0; z-index: 2; pointer-events: none;
  background: linear-gradient(to bottom, rgba(15, 23, 42, 0.2) 0%, transparent 22%, transparent 60%, rgba(15, 23, 42, 0.45) 100%);
}
.xqvn-top {
  position: relative; z-index: 25; flex-shrink: 0;
  display: flex; align-items: center; justify-content: space-between;
  padding: calc(10px + ${SAFE_TOP}) 12px 8px; gap: 8px;
}
.xqvn-pill {
  height: 34px; min-width: 34px; padding: 0 11px; border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.78);
  background: rgba(255, 255, 255, 0.78);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.12);
  color: #1e293b; font-size: 13px; font-weight: 600;
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer;
}
.xqvn-pill:active { transform: scale(0.94); }
.xqvn-title-pill {
  max-width: 54%; padding: 5px 14px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.1);
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  min-height: 34px;
}
.xqvn-typing-top {
  display: inline-flex; align-items: center; gap: 5px;
  font-size: 11px; font-weight: 700; color: #2563eb; line-height: 1.2;
  margin-bottom: 1px; white-space: nowrap;
}
.xqvn-typing-top[hidden] { display: none !important; }
.xqvn-typing-dots { display: inline-flex; align-items: center; gap: 2px; }
.xqvn-typing-dots i {
  width: 4px; height: 4px; border-radius: 50%; background: #3b82f6;
  display: inline-block; animation: xqvnDotPulse 1.1s infinite ease-in-out;
}
.xqvn-typing-dots i:nth-child(2) { animation-delay: 0.18s; }
.xqvn-typing-dots i:nth-child(3) { animation-delay: 0.36s; }
@keyframes xqvnDotPulse {
  0%, 80%, 100% { opacity: 0.3; transform: scale(0.75); }
  40% { opacity: 1; transform: scale(1.15); }
}
.xqvn-title-name {
  max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 14px; font-weight: 700; color: #1e293b; line-height: 1.25;
}
.xqvn-switch-back {
  background: linear-gradient(135deg, #5ba4e6, #4b8fe2);
  color: #fff; border-color: rgba(255, 255, 255, 0.55);
}
.xqvn-clock {
  position: absolute; top: calc(58px + ${SAFE_TOP}); left: 12px; z-index: 15;
  display: flex; align-items: center; gap: 8px; padding: 6px 10px 6px 12px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 255, 255, 0.8);
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.12);
}
.xqvn-clock-t { font-size: 14px; font-weight: 700; line-height: 1.1; color: #1e293b; }
.xqvn-clock-d { font-size: 10px; color: #64748b; margin-top: 1px; }
.xqvn-clock-dot {
  width: 22px; height: 22px; border-radius: 50%;
  background: linear-gradient(135deg, #60a5fa, #38bdf8);
  color: #fff; display: flex; align-items: center; justify-content: center;
}
.xqvn-stage {
  position: absolute; top: 0; left: 0; right: 0; height: var(--xqvn-full-h, 100vh); z-index: 5;
  display: flex; align-items: flex-end; justify-content: center;
  pointer-events: none; overflow: hidden;
}
.xqvn-sprite-wrap {
  position: relative;
  max-height: 85%; max-width: 94%;
  display: flex; align-items: flex-end; justify-content: center;
  transform-origin: 50% 42%;
  transform: translate(var(--xqvn-x, 0px), var(--xqvn-y, 20px)) scale(var(--xqvn-s, 1.02));
  transition: transform 0.2s ease;
  pointer-events: none;
}
.xqvn-sprite-wrap[hidden] { display: none !important; }
.xqvn-sprite-stack {
  position: relative;
  display: flex; align-items: flex-end; justify-content: center;
  max-width: 100%;
  animation: xqvnBreathe 3.8s ease-in-out infinite;
  will-change: transform;
}
.xqvn-sprite-blur {
  position: absolute; inset: 0;
  width: 100%; height: 100%; object-fit: contain;
  pointer-events: none;
  filter: blur(var(--xqvn-blur, 0px));
  opacity: var(--xqvn-blur-op, 0);
  transform: scale(1.03);
  -webkit-mask-image: linear-gradient(to bottom, transparent calc(100% - var(--xqvn-zone, 0%)), #000 calc(100% - var(--xqvn-zone, 0%) * 0.35), transparent 100%);
  mask-image: linear-gradient(to bottom, transparent calc(100% - var(--xqvn-zone, 0%)), #000 calc(100% - var(--xqvn-zone, 0%) * 0.35), transparent 100%);
}
.xqvn-sprite-blur[hidden] { display: none !important; }
.xqvn-sprite {
  position: relative;
  max-height: calc(var(--xqvn-full-h, 100vh) * 0.82); max-width: 100%; object-fit: contain; transform-origin: bottom center;
  filter: drop-shadow(0 12px 24px rgba(15, 23, 42, 0.24));
  transition: opacity 0.28s ease;
  pointer-events: auto;
  cursor: pointer;
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - var(--xqvn-fade, 0%)), transparent 100%);
  mask-image: linear-gradient(to bottom, #000 calc(100% - var(--xqvn-fade, 0%)), transparent 100%);
}
.xqvn-sprite[hidden] { display: none !important; }
.xqvn-sprite.xqvn-vid-loading {
  position: absolute !important; inset: 0 !important;
  width: 100% !important; height: 100% !important;
  opacity: 0 !important; pointer-events: none !important;
}
.xqvn-sprite-stack video::-webkit-media-controls,
.xqvn-sprite-stack video::-webkit-media-controls-start-playback-button,
.xqvn-thumb video::-webkit-media-controls,
.xqvn-thumb video::-webkit-media-controls-start-playback-button {
  display: none !important; opacity: 0 !important; -webkit-appearance: none !important;
}
.xqvn-next-hint {
  margin-top: 6px; text-align: right;
  font-size: 11.5px; font-weight: 600; color: #3b82f6;
  letter-spacing: 0.2px; user-select: none;
  animation: xqvnPulseHint 1.5s ease-in-out infinite;
}
.xqvn-next-hint[hidden] { display: none !important; }
@keyframes xqvnPulseHint {
  0%, 100% { opacity: 0.95; transform: translateY(0); }
  50% { opacity: 0.45; transform: translateY(2px); }
}
.xqvn-vid-badge {
  position: absolute; top: 4px; left: 4px;
  padding: 1px 5px; border-radius: 6px;
  background: rgba(15, 23, 42, 0.62); color: #fff;
  font-size: 9px; font-weight: 700; letter-spacing: 0.3px;
  pointer-events: none; z-index: 2;
}
.xqvn-mist {
  position: absolute; left: 0; right: 0; bottom: 0; height: 46%; z-index: 7; pointer-events: none;
  background: linear-gradient(to top, rgba(15, 23, 42, 0.72) 0%, rgba(15, 23, 42, 0.34) 48%, transparent 100%);
  opacity: var(--xqvn-mist, 0);
  transition: opacity 0.25s ease;
}
@keyframes xqvnBreathe {
  0%, 100% { transform: translateY(0px) scale(1, 1); }
  50% { transform: translateY(-4px) scale(1.005, 1.013); }
}

/* 点位校准图层（直接叠在立绘正上方） */
.xqvn-calib-layer {
  position: fixed; z-index: 36; pointer-events: auto;
  border: 1.5px dashed rgba(96, 165, 250, 0.85);
  background: rgba(15, 23, 42, 0.18);
  touch-action: none;
}
.xqvn-calib-layer[hidden] { display: none !important; }
.xqvn-calib-dot {
  position: absolute; transform: translate(-50%, -50%);
  width: 44px; height: 44px; border-radius: 50%;
  background: rgba(59, 130, 246, 0.78);
  border: 2px solid #fff;
  color: #fff; font-size: 11px; font-weight: 700;
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.35);
  cursor: grab; user-select: none; touch-action: none;
}
.xqvn-calib-bar {
  position: absolute; top: calc(56px + ${SAFE_TOP}); left: 50%; transform: translateX(-50%);
  z-index: 38; display: flex; align-items: center; gap: 6px; padding: 6px 10px;
  border-radius: 999px; background: rgba(15, 23, 42, 0.86); color: #fff;
  font-size: 12px; white-space: nowrap; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
}
.xqvn-calib-bar[hidden] { display: none !important; }
.xqvn-calib-btn {
  border: none; border-radius: 999px; padding: 4px 10px; font-size: 11.5px; font-weight: 600;
  background: rgba(255, 255, 255, 0.18); color: #fff; cursor: pointer;
}
.xqvn-calib-btn.done { background: #3b82f6; }

.xqvn-touch-fx {
  position: absolute; z-index: 28; pointer-events: none;
  padding: 5px 11px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid rgba(91, 164, 230, 0.55);
  color: #2563eb; font-size: 12px; font-weight: 600;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.16);
  transform: translate(-50%, -100%);
  animation: xqvnFloatUp 1.45s ease forwards;
  white-space: nowrap;
}
@keyframes xqvnFloatUp {
  0% { opacity: 0; transform: translate(-50%, -40%) scale(0.85); }
  16% { opacity: 1; transform: translate(-50%, -95%) scale(1); }
  75% { opacity: 1; transform: translate(-50%, -135%) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -175%) scale(0.95); }
}
.xqvn-empty-sprite {
  position: absolute; top: 40%; left: 50%; transform: translate(-50%, -50%); z-index: 12;
  padding: 10px 16px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  border: 1px dashed rgba(255, 255, 255, 0.7);
  color: #fff; font-size: 13px; cursor: pointer;
  display: inline-flex; align-items: center; gap: 6px;
}
.xqvn-empty-sprite[hidden] { display: none; }
.xqvn-thought-btn {
  position: absolute; top: calc(114px + ${SAFE_TOP}); left: 14px; z-index: 16;
  padding: 6px 11px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  border: 1.2px solid rgba(255, 255, 255, 0.9);
  box-shadow: 0 6px 16px rgba(59, 130, 246, 0.16);
  color: #2563eb; font-size: 12px; font-weight: 600; cursor: pointer;
  display: inline-flex; align-items: center; gap: 5px;
}
.xqvn-thought-card {
  position: absolute; top: calc(154px + ${SAFE_TOP}); left: 14px; right: 72px; z-index: 19;
  padding: 11px 13px; border-radius: 16px;
  background: rgba(255, 255, 255, 0.88);
  backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.92);
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.18);
  font-size: 12.5px; line-height: 1.55; color: #334155;
}
.xqvn-thought-card[hidden] { display: none; }
.xqvn-thought-head {
  display: flex; justify-content: space-between; align-items: center;
  font-size: 11px; font-weight: 700; color: #3b82f6; margin-bottom: 4px;
}
.xqvn-thought-voice { font-weight: 600; color: #1e293b; margin-bottom: 3px; }
.xqvn-thought-jot { font-size: 12px; color: #475569; }
.xqvn-thought-more {
  margin-top: 6px; border: none; background: transparent;
  color: #2563eb; font-size: 11.5px; font-weight: 600; padding: 0; cursor: pointer;
}
.xqvn-rail {
  position: absolute; top: calc(64px + ${SAFE_TOP}); right: 10px; z-index: 20;
  display: flex; flex-direction: column; gap: 9px;
}
.xqvn-rail-btn {
  position: relative;
  width: 46px; height: 46px; border-radius: 50%;
  border: 1.2px solid rgba(255, 255, 255, 0.86);
  background: rgba(255, 255, 255, 0.78);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  box-shadow: 0 6px 16px rgba(15, 23, 42, 0.14);
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  cursor: pointer; color: #334155; padding: 0;
  transition: transform 0.14s ease, background 0.15s ease, color 0.15s ease;
}
.xqvn-rail-btn:active { transform: scale(0.92); }
.xqvn-rail-btn.active { background: rgba(91, 164, 230, 0.9); color: #fff; border-color: #fff; }
.xqvn-rail-ico { display: flex; align-items: center; justify-content: center; line-height: 1; }
.xqvn-rail-txt { font-size: 10px; font-weight: 600; line-height: 1; }
.xqvn-badge-dot {
  position: absolute; top: -2px; right: -2px; min-width: 16px; height: 16px; padding: 0 4px;
  border-radius: 999px; background: #ef4444; color: #fff;
  font-size: 10px; font-weight: 700; display: flex; align-items: center; justify-content: center;
  border: 1.5px solid #fff;
}
.xqvn-badge-dot[hidden] { display: none !important; }

.xqvn-spacer { flex: 1; min-height: 0; pointer-events: none; }
.xqvn-bottom {
  position: relative; z-index: 22; flex-shrink: 0;
  padding: 0 11px calc(10px + env(safe-area-inset-bottom, 0px));
  display: flex; flex-direction: column; gap: 8px;
}

/* 共享文游对话框（支持自定义上下高度 + 主角/AI 两种风格） */
.xqvn-dlg-wrap {
  display: flex; flex-direction: column;
  margin-bottom: var(--xqvn-dlg-lift, 36px);
  transition: opacity 0.45s ease, transform 0.45s ease, margin-bottom 0.12s ease;
  opacity: 1; transform: translateY(0);
}
.xqvn-dlg-wrap.faded {
  opacity: 0;
  transform: translateY(10px);
  pointer-events: none;
}
#${OVERLAY_ID}.kb-open .xqvn-dlg-wrap {
  margin-bottom: 4px !important;
}
#${OVERLAY_ID}.kb-open .xqvn-dlg-box {
  min-height: 68px;
  max-height: 112px;
  padding: 18px 14px 10px;
}
.xqvn-dlg-bar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 4px; margin-bottom: -14px; position: relative; z-index: 2;
}
.xqvn-name-badge {
  display: inline-flex; align-items: center; gap: 5px; padding: 4px 12px; border-radius: 999px;
  background: linear-gradient(135deg, #5ba4e6, #76b6f0);
  color: #fff; font-size: 13px; font-weight: 700;
  border: 1.5px solid rgba(255, 255, 255, 0.88);
  box-shadow: 0 4px 12px rgba(91, 164, 230, 0.35);
  cursor: pointer;
}
.xqvn-dlg-wrap.is-user .xqvn-name-badge {
  background: linear-gradient(135deg, #34d399, #10b981);
  box-shadow: 0 4px 12px rgba(16, 185, 129, 0.32);
}
.xqvn-dlg-tools { display: flex; align-items: center; gap: 5px; }
.xqvn-dlg-wrap.is-user .xqvn-dlg-tools { display: none; }
.xqvn-mini {
  height: 27px; padding: 0 9px; border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.86);
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  color: #334155; font-size: 11.5px; font-weight: 600;
  display: inline-flex; align-items: center; gap: 3px; cursor: pointer;
}
.xqvn-dlg-box {
  padding: 22px 15px 14px;
  min-height: 92px;
  max-height: 170px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
  border: 1.5px solid rgba(255, 255, 255, 0.92);
  box-shadow: 0 8px 26px rgba(15, 23, 42, 0.16);
  display: flex; flex-direction: column; justify-content: center;
}
.xqvn-dlg-wrap.is-user .xqvn-dlg-box {
  background: rgba(236, 253, 245, 0.9);
  border-color: rgba(167, 243, 208, 0.9);
}
.xqvn-dlg-content {
  overflow-y: auto;
  max-height: 126px;
  font-size: 14.5px;
  line-height: 1.65;
  color: #1e293b;
  white-space: pre-wrap;
  word-break: break-word;
  transition: opacity 0.24s ease, transform 0.24s ease;
}
.xqvn-dlg-content.switching {
  opacity: 0;
  transform: translateY(5px);
}
.xqvn-sticker { max-height: 98px; max-width: 132px; object-fit: contain; border-radius: 10px; display: block; }
.xqvn-msg-img {
  max-height: 114px; max-width: 190px; object-fit: cover; border-radius: 12px;
  display: block; cursor: pointer; border: 1px solid rgba(255, 255, 255, 0.85);
}

/* 贴近原聊天页的精致语音条样式 */
.xqvn-voice-card {
  display: flex; flex-direction: column; gap: 6px; align-items: flex-start;
}
.xqvn-voice-bubble {
  display: inline-flex; align-items: center; justify-content: space-between; gap: 14px;
  min-width: 148px; max-width: 240px; padding: 9px 14px;
  border-radius: 16px 16px 16px 4px;
  background: #ffffff;
  border: 1px solid rgba(203, 213, 225, 0.75);
  box-shadow: 0 3px 10px rgba(15, 23, 42, 0.06);
  color: #1e293b; font-size: 13.5px; font-weight: 600; cursor: pointer;
}
.xqvn-voice-bubble:active { transform: scale(0.97); }
.xqvn-voice-bubble.playing {
  border-color: #5ba4e6;
  background: #f0f8ff;
  color: #2563eb;
}
.xqvn-voice-left { display: inline-flex; align-items: center; gap: 7px; }
.xqvn-voice-dur { font-size: 12px; color: #64748b; font-weight: 600; }
.xqvn-voice-transcript {
  font-size: 12.5px; line-height: 1.5; color: #475569;
  padding: 5px 10px; border-radius: 10px;
  background: rgba(241, 245, 249, 0.85);
}
.xqvn-line-tts {
  display: inline-flex; align-items: center; gap: 4px;
  margin-left: 6px; padding: 2px 8px; border-radius: 999px;
  border: 1px solid rgba(91, 164, 230, 0.45);
  background: rgba(91, 164, 230, 0.14); color: #2563eb;
  font-size: 11.5px; font-weight: 600; cursor: pointer; vertical-align: middle;
}

/* 底部输入框（回复在内，发送在外） */
.xqvn-composer {
  display: flex; align-items: center; gap: 5px; padding: 5px 7px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
  border: 1.5px solid rgba(255, 255, 255, 0.94);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
}
.xqvn-icon-cbtn {
  width: 32px; height: 32px; border-radius: 50%; border: none;
  background: transparent; color: #475569;
  display: inline-flex; align-items: center; justify-content: center;
  cursor: pointer; flex-shrink: 0; padding: 0;
}
.xqvn-icon-cbtn:active { background: #e2e8f0; transform: scale(0.92); }
.xqvn-input {
  flex: 1; min-width: 0; border: none; background: transparent; outline: none;
  font-size: 14px; color: #1e293b; padding: 6px 4px;
}
.xqvn-cbtn {
  height: 32px; padding: 0 11px; border-radius: 999px; border: none;
  font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; flex-shrink: 0;
}
.xqvn-cbtn.reply { background: #e2e8f0; color: #334155; }
.xqvn-cbtn.send { background: linear-gradient(135deg, #5ba4e6, #4b8fe2); color: #fff; }

/* 抽屉与多图画廊 */
.xqvn-sheet-bg {
  position: absolute; inset: 0; z-index: 40;
  background: rgba(15, 23, 42, 0.42); backdrop-filter: blur(4px);
  display: flex; align-items: flex-end;
}
.xqvn-sheet-bg[hidden] { display: none !important; }
.xqvn-sheet {
  width: 100%; max-height: 82%; overflow-y: auto;
  background: rgba(255, 255, 255, 0.96);
  border-radius: 22px 22px 0 0;
  padding: 15px 15px calc(18px + env(safe-area-inset-bottom, 0px));
  display: flex; flex-direction: column; gap: 11px;
}
.xqvn-sheet-head { display: flex; justify-content: space-between; align-items: center; font-size: 15px; font-weight: 700; color: #1e293b; }
.xqvn-sheet-x {
  width: 28px; height: 28px; border-radius: 50%; border: none;
  background: #f1f5f9; color: #475569; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
}
.xqvn-gallery {
  display: flex; gap: 10px; overflow-x: auto; padding: 4px 2px 6px;
}
.xqvn-thumb {
  position: relative; flex: none; width: 74px; height: 104px;
  border-radius: 12px; overflow: hidden;
  border: 2px solid #e2e8f0; background: #f1f5f9;
  cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center;
}
.xqvn-thumb.active { border-color: #5ba4e6; box-shadow: 0 0 0 2px rgba(91, 164, 230, 0.25); }
.xqvn-thumb img, .xqvn-thumb video { width: 100%; height: 100%; object-fit: cover; }
.xqvn-thumb.sprite-thumb img, .xqvn-thumb.sprite-thumb video { object-fit: contain; padding-bottom: 18px; }
.xqvn-thumb-lbl {
  position: absolute; bottom: 0; left: 0; right: 0;
  background: rgba(15, 23, 42, 0.62); color: #fff;
  font-size: 10.5px; text-align: center; padding: 2px 4px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.xqvn-thumb-del {
  position: absolute; top: 3px; right: 3px; width: 20px; height: 20px;
  border-radius: 50%; border: none; background: rgba(15, 23, 42, 0.65); color: #fff;
  font-size: 11px; display: flex; align-items: center; justify-content: center; cursor: pointer;
}
.xqvn-thumb-add {
  border-style: dashed; border-color: #94a3b8; color: #475569;
  flex-direction: column; gap: 4px; font-size: 11px; font-weight: 600;
}
.xqvn-field-row {
  display: flex; align-items: center; gap: 8px; font-size: 13px; color: #334155;
}
.xqvn-field-row label { flex-shrink: 0; min-width: 64px; font-weight: 600; }
.xqvn-field-row input[type="text"],
.xqvn-field-row select {
  flex: 1; padding: 7px 10px; border-radius: 10px;
  border: 1.2px solid #cbd5e1; background: #fff; font-size: 13px; color: #1e293b; outline: none;
}
.xqvn-slider-row { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #334155; }
.xqvn-slider-row > span:first-child { min-width: 64px; font-weight: 600; }
.xqvn-slider-row > span:last-child { min-width: 44px; text-align: right; font-size: 12px; color: #64748b; }
.xqvn-slider-row input { flex: 1; accent-color: #5ba4e6; }
.xqvn-seg {
  display: flex; gap: 6px; flex: 1;
}
.xqvn-seg button {
  flex: 1; padding: 7px 0; border-radius: 10px; border: 1px solid #cbd5e1;
  background: #f8fafc; color: #475569; font-size: 12.5px; font-weight: 600; cursor: pointer;
}
.xqvn-seg button.active {
  background: #5ba4e6; color: #fff; border-color: #5ba4e6;
}
.xqvn-name-input {
  width: 100%; padding: 10px 12px; border-radius: 12px;
  border: 1.2px solid #cbd5e1; font-size: 14px; outline: none; color: #1e293b;
}
.xqvn-name-input:focus { border-color: #5ba4e6; }
.xqvn-sheet-btns { display: flex; gap: 8px; }
.xqvn-btn-primary {
  flex: 1; padding: 10px; border-radius: 12px; border: none;
  background: linear-gradient(135deg, #5ba4e6, #4b8fe2); color: #fff;
  font-size: 13px; font-weight: 600; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
}
.xqvn-btn-ghost {
  padding: 10px 14px; border-radius: 12px; border: 1px solid #cbd5e1;
  background: #fff; color: #475569; font-size: 13px; font-weight: 600; cursor: pointer;
}
.xqvn-hist-list { overflow-y: auto; display: flex; flex-direction: column; gap: 8px; max-height: 360px; }
.xqvn-hist-item { padding: 9px 11px; border-radius: 12px; background: #f8fafc; font-size: 13px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
.xqvn-hist-item.user { background: #ecfdf5; }
.xqvn-hist-role { font-size: 11px; font-weight: 700; color: #64748b; margin-bottom: 2px; }
.xqvn-lightbox {
  position: absolute; inset: 0; z-index: 55;
  background: rgba(0, 0, 0, 0.85);
  display: flex; align-items: center; justify-content: center; padding: 16px;
}
.xqvn-lightbox[hidden] { display: none !important; }
.xqvn-lightbox img { max-width: 100%; max-height: 90%; border-radius: 12px; object-fit: contain; }
#xqvn-toast {
  position: absolute; top: calc(62px + ${SAFE_TOP}); left: 50%;
  transform: translateX(-50%); z-index: 60; padding: 7px 14px; border-radius: 999px;
  background: rgba(15, 23, 42, 0.84); color: #fff; font-size: 12px;
  opacity: 0; pointer-events: none; transition: opacity 0.2s ease; white-space: nowrap;
}
#xqvn-toast.show { opacity: 1; }
`;
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* -------------------- 挂载 UI -------------------- */
  var ui = {};

  function buildOverlay() {
    var sc = document.getElementById('s-chat');
    if (!sc) return;

    var prevOverlay = document.getElementById(OVERLAY_ID);
    if (prevOverlay) prevOverlay.remove();

    var bar = sc.querySelector('header.bar');
    var searchBtn = document.getElementById('b-search');
    if (bar && !document.getElementById(TOGGLE_ID)) {
      var tbtn = document.createElement('button');
      tbtn.type = 'button';
      tbtn.className = 'icon';
      tbtn.id = TOGGLE_ID;
      tbtn.textContent = '文游';
      tbtn.setAttribute('aria-label', '切换文游模式');
      tbtn.addEventListener('click', function () { unlockAudio(); setVnMode(true, true); });
      if (searchBtn) bar.insertBefore(tbtn, searchBtn);
      else bar.appendChild(tbtn);
    }

    var wrap = document.createElement('div');
    wrap.id = OVERLAY_ID;
    wrap.hidden = true;
    wrap.innerHTML = [
      '<img class="xqvn-bg" id="xqvn-bg" alt="" hidden>',
      '<div class="xqvn-vignette"></div>',
      '<div id="xqvn-toast"></div>',
      '<div class="xqvn-top">',
      '  <button type="button" class="xqvn-pill" id="xqvn-back" aria-label="返回">' + ICO.back + '</button>',
      '  <div class="xqvn-title-pill"><div class="xqvn-typing-top" id="xqvn-typing-top" hidden><span class="xqvn-typing-dots"><i></i><i></i><i></i></span><span>对方正在输入中…</span></div><div class="xqvn-title-name" id="xqvn-title">聊天</div></div>',
      '  <button type="button" class="xqvn-pill xqvn-switch-back" id="xqvn-to-chat">切回气泡</button>',
      '</div>',
      '<div class="xqvn-clock">',
      '  <div><div class="xqvn-clock-t" id="xqvn-ct">00:00</div><div class="xqvn-clock-d" id="xqvn-cd">今天</div></div>',
      '  <div class="xqvn-clock-dot" id="xqvn-clock-ico">' + ICO.moon + '</div>',
      '</div>',
      '<div class="xqvn-stage" id="xqvn-stage">',
      '  <div class="xqvn-sprite-wrap" id="xqvn-sprite-wrap" hidden><div class="xqvn-sprite-stack" id="xqvn-sprite-stack"><img class="xqvn-sprite-blur" id="xqvn-sprite-blur" alt="" hidden><video class="xqvn-sprite-blur" id="xqvn-sprite-vid-blur" autoplay loop muted playsinline preload="auto" poster="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=" hidden></video><img class="xqvn-sprite" id="xqvn-sprite" alt="角色立绘"><video class="xqvn-sprite" id="xqvn-sprite-vid" autoplay loop muted playsinline preload="auto" poster="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=" hidden></video></div></div>',
      '</div>',
      '<div class="xqvn-mist" id="xqvn-mist"></div>',
      '<div class="xqvn-calib-layer" id="xqvn-calib-layer" hidden></div>',
      '<div class="xqvn-calib-bar" id="xqvn-calib-bar" hidden>',
      '  <span>拖动蓝点对齐部位</span>',
      '  <button type="button" class="xqvn-calib-btn" id="xqvn-calib-half">半身</button>',
      '  <button type="button" class="xqvn-calib-btn" id="xqvn-calib-full">全身</button>',
      '  <button type="button" class="xqvn-calib-btn done" id="xqvn-calib-done">完成</button>',
      '</div>',
      '<button type="button" class="xqvn-empty-sprite" id="xqvn-empty-sprite">' + ICO.plus + ' 点击上传角色立绘</button>',
      '<button type="button" class="xqvn-thought-btn" id="xqvn-thought-btn">' + ICO.thought + '<span>心声</span></button>',
      '<div class="xqvn-thought-card" id="xqvn-thought-card" hidden>',
      '  <div class="xqvn-thought-head"><span id="xqvn-thought-cap">角色心声</span><span id="xqvn-thought-x" style="cursor:pointer;display:inline-flex;">' + ICO.close + '</span></div>',
      '  <div class="xqvn-thought-voice" id="xqvn-thought-voice"></div>',
      '  <div class="xqvn-thought-jot" id="xqvn-thought-jot"></div>',
      '  <button type="button" class="xqvn-thought-more" id="xqvn-thought-more">查看全部心声 ›</button>',
      '</div>',
      '<div class="xqvn-rail" id="xqvn-rail">',
      '  <button type="button" class="xqvn-rail-btn" id="xqvn-btn-sprite"><span class="xqvn-rail-ico">' + ICO.sprite + '</span><span class="xqvn-rail-txt">立绘</span></button>',
      '  <button type="button" class="xqvn-rail-btn" id="xqvn-btn-bg"><span class="xqvn-rail-ico">' + ICO.bg + '</span><span class="xqvn-rail-txt">场景</span></button>',
      '  <button type="button" class="xqvn-rail-btn active" id="xqvn-btn-touch"><span class="xqvn-rail-ico">' + ICO.touch + '</span><span class="xqvn-rail-txt">互动</span><span class="xqvn-badge-dot" id="xqvn-touch-badge" hidden>0</span></button>',
      '  <button type="button" class="xqvn-rail-btn" id="xqvn-btn-hist"><span class="xqvn-rail-ico">' + ICO.history + '</span><span class="xqvn-rail-txt">历史</span></button>',
      '  <button type="button" class="xqvn-rail-btn" id="xqvn-btn-set"><span class="xqvn-rail-ico">' + ICO.settings + '</span><span class="xqvn-rail-txt">设置</span></button>',
      '</div>',
      '<div class="xqvn-spacer"></div>',
      '<div class="xqvn-bottom">',
      '  <div class="xqvn-dlg-wrap faded" id="xqvn-dlg-wrap">',
      '    <div class="xqvn-dlg-bar">',
      '      <button type="button" class="xqvn-name-badge" id="xqvn-name-badge" title="点击自定义文游昵称"><span id="xqvn-name-txt">角色</span>' + ICO.edit + '</button>',
      '      <div class="xqvn-dlg-tools">',
      '        <button type="button" class="xqvn-mini" id="xqvn-prev" title="上一句">‹</button>',
      '        <span class="xqvn-mini" id="xqvn-pager" style="cursor:default;">0/0</span>',
      '        <button type="button" class="xqvn-mini" id="xqvn-next" title="下一句">›</button>',
      '        <button type="button" class="xqvn-mini" id="xqvn-regen">' + ICO.regen + '重说</button>',
      '      </div>',
      '    </div>',
      '    <div class="xqvn-dlg-box" id="xqvn-dlg-box">',
      '      <div class="xqvn-dlg-content" id="xqvn-dlg-content"></div>',
      '      <div class="xqvn-next-hint" id="xqvn-next-hint" hidden>点击继续 ▾</div>',
      '    </div>',
      '  </div>',
      '  <div class="xqvn-composer">',
      '    <button type="button" class="xqvn-icon-cbtn" id="xqvn-btn-showdlg" title="显示/隐藏对话框">' + ICO.dialog + '</button>',
      '    <button type="button" class="xqvn-icon-cbtn" id="xqvn-btn-sendimg" title="发送图片">' + ICO.image + '</button>',
      '    <button type="button" class="xqvn-icon-cbtn" id="xqvn-btn-sendvoice" title="发送语音">' + ICO.mic + '</button>',
      '    <input class="xqvn-input" id="xqvn-input" type="text" placeholder="说点什么…">',
      '    <button type="button" class="xqvn-cbtn reply" id="xqvn-reply">回复</button>',
      '    <button type="button" class="xqvn-cbtn send" id="xqvn-send">发送</button>',
      '  </div>',
      '</div>',
      /* 历史记录抽屉 */
      '<div class="xqvn-sheet-bg" id="xqvn-hist-sheet" hidden>',
      '  <div class="xqvn-sheet">',
      '    <div class="xqvn-sheet-head"><span>聊天记录</span><button type="button" class="xqvn-sheet-x" id="xqvn-hist-x">' + ICO.close + '</button></div>',
      '    <div class="xqvn-hist-list" id="xqvn-hist-list"></div>',
      '  </div>',
      '</div>',
      /* 多立绘管理抽屉（支持命名、大小/上下/左右、绑定场景、点位校准） */
      '<div class="xqvn-sheet-bg" id="xqvn-sprite-sheet" hidden>',
      '  <div class="xqvn-sheet">',
      '    <div class="xqvn-sheet-head"><span>角色立绘库（AI 可按名称自动切换）</span><button type="button" class="xqvn-sheet-x" id="xqvn-sprite-x">' + ICO.close + '</button></div>',
      '    <div class="xqvn-gallery" id="xqvn-sprite-gallery"></div>',
      '    <div class="xqvn-field-row"><label>立绘名称</label><input type="text" id="xqvn-sp-name" placeholder="如：开心、害羞、睡衣"></div>',
      '    <div class="xqvn-field-row"><label>绑定场景</label><select id="xqvn-sp-bind"></select></div>',
      '    <div class="xqvn-slider-row"><span>立绘大小</span><input type="range" id="xqvn-scale" min="0.4" max="2.2" step="0.02" value="1.02"><span id="xqvn-scale-v">102%</span></div>',
      '    <div class="xqvn-slider-row"><span>上下位置</span><input type="range" id="xqvn-y" min="-360" max="420" step="2" value="20"><span id="xqvn-y-v">20px</span></div>',
      '    <div class="xqvn-slider-row"><span>左右位置</span><input type="range" id="xqvn-x" min="-260" max="260" step="2" value="0"><span id="xqvn-x-v">0px</span></div>',
      '    <div class="xqvn-slider-row"><span>底部柔散</span><input type="range" id="xqvn-fade" min="0" max="45" step="1" value="0"><span id="xqvn-fade-v">0%</span></div>',
      '    <div class="xqvn-slider-row"><span>底部暗角</span><input type="range" id="xqvn-mist-r" min="0" max="100" step="5" value="0"><span id="xqvn-mist-v">0%</span></div>',
      '    <div class="xqvn-sheet-btns">',
      '      <button type="button" class="xqvn-btn-ghost" id="xqvn-btn-spreset">重置位置</button>',
      '      <button type="button" class="xqvn-btn-primary" id="xqvn-btn-calib">' + ICO.target + ' 校准身体互动点位</button>',
      '    </div>',
      '  </div>',
      '</div>',
      /* 多场景管理抽屉（支持命名、绑定立绘） */
      '<div class="xqvn-sheet-bg" id="xqvn-bg-sheet" hidden>',
      '  <div class="xqvn-sheet">',
      '    <div class="xqvn-sheet-head"><span>场景背景库（AI 可按名称自动切换）</span><button type="button" class="xqvn-sheet-x" id="xqvn-bg-x">' + ICO.close + '</button></div>',
      '    <div class="xqvn-gallery" id="xqvn-bg-gallery"></div>',
      '    <div class="xqvn-field-row"><label>场景名称</label><input type="text" id="xqvn-bg-name" placeholder="如：卧室、客厅、咖啡厅"></div>',
      '    <div class="xqvn-field-row"><label>绑定立绘</label><select id="xqvn-bg-bind"></select></div>',
      '  </div>',
      '</div>',
      /* 文游设置抽屉（对话框高度、消息语速、提示音、主角昵称） */
      '<div class="xqvn-sheet-bg" id="xqvn-set-sheet" hidden>',
      '  <div class="xqvn-sheet">',
      '    <div class="xqvn-sheet-head"><span>文游偏好设置</span><button type="button" class="xqvn-sheet-x" id="xqvn-set-x">' + ICO.close + '</button></div>',
      '    <div class="xqvn-slider-row"><span>对话框高度</span><input type="range" id="xqvn-dlg-lift" min="0" max="260" step="4" value="36"><span id="xqvn-dlg-lift-v">36px</span></div>',
      '    <div class="xqvn-field-row"><label>消息语速</label><div class="xqvn-seg" id="xqvn-speed-seg"><button type="button" data-sp="slow">较慢</button><button type="button" data-sp="normal">适中</button><button type="button" data-sp="fast">较快</button></div></div>',
      '    <div class="xqvn-field-row"><label>消息提示音</label><div class="xqvn-seg" id="xqvn-sound-seg"><button type="button" data-snd="1">开启</button><button type="button" data-snd="0">静音</button></div></div>',
      '    <div class="xqvn-field-row"><label>我的称呼</label><input type="text" id="xqvn-user-name" placeholder="默认显示：我"></div>',
      '    <div class="xqvn-field-row"><label>消息推进</label><div class="xqvn-seg" id="xqvn-adv-seg"><button type="button" data-adv="manual">点击推进</button><button type="button" data-adv="auto">自动连播</button></div></div>',
      '  </div>',
      '</div>',
      /* 自定义文游角色昵称弹窗 */
      '<div class="xqvn-sheet-bg" id="xqvn-name-sheet" hidden>',
      '  <div class="xqvn-sheet">',
      '    <div class="xqvn-sheet-head"><span>自定义文游昵称（不改原聊天备注）</span><button type="button" class="xqvn-sheet-x" id="xqvn-name-x">' + ICO.close + '</button></div>',
      '    <input class="xqvn-name-input" id="xqvn-name-input" type="text" placeholder="留空则默认显示原备注名">',
      '    <div class="xqvn-sheet-btns">',
      '      <button type="button" class="xqvn-btn-ghost" id="xqvn-name-reset">恢复默认</button>',
      '      <button type="button" class="xqvn-btn-primary" id="xqvn-name-save">保存昵称</button>',
      '    </div>',
      '  </div>',
      '</div>',
      '<div class="xqvn-lightbox" id="xqvn-lightbox" hidden><img id="xqvn-lb-img" alt="预览"></div>',
      '<input type="file" accept="image/*" id="xqvn-file-sprite" hidden>',
      '<input type="file" accept="video/*,.gif,.webp,.apng" id="xqvn-file-sprite-any" hidden>',
      '<input type="file" accept="image/*" id="xqvn-file-bg" hidden>'
    ].join('');

    var sheetEl = document.getElementById('sheet');
    if (sheetEl && sheetEl.parentNode) sheetEl.parentNode.insertBefore(wrap, sheetEl);
    else document.body.appendChild(wrap);

    ui = {
      overlay: wrap,
      bg: document.getElementById('xqvn-bg'),
      back: document.getElementById('xqvn-back'),
      title: document.getElementById('xqvn-title'),
      typingTop: document.getElementById('xqvn-typing-top'),
      toChat: document.getElementById('xqvn-to-chat'),
      ct: document.getElementById('xqvn-ct'),
      cd: document.getElementById('xqvn-cd'),
      clockIco: document.getElementById('xqvn-clock-ico'),
      stage: document.getElementById('xqvn-stage'),
      spriteWrap: document.getElementById('xqvn-sprite-wrap'),
      spriteStack: document.getElementById('xqvn-sprite-stack'),
      spriteBlur: document.getElementById('xqvn-sprite-blur'),
      spriteVidBlur: document.getElementById('xqvn-sprite-vid-blur'),
      sprite: document.getElementById('xqvn-sprite'),
      spriteVid: document.getElementById('xqvn-sprite-vid'),
      mist: document.getElementById('xqvn-mist'),
      calibLayer: document.getElementById('xqvn-calib-layer'),
      calibBar: document.getElementById('xqvn-calib-bar'),
      calibHalf: document.getElementById('xqvn-calib-half'),
      calibFull: document.getElementById('xqvn-calib-full'),
      calibDone: document.getElementById('xqvn-calib-done'),
      emptySprite: document.getElementById('xqvn-empty-sprite'),
      thoughtBtn: document.getElementById('xqvn-thought-btn'),
      thoughtCard: document.getElementById('xqvn-thought-card'),
      thoughtCap: document.getElementById('xqvn-thought-cap'),
      thoughtVoice: document.getElementById('xqvn-thought-voice'),
      thoughtJot: document.getElementById('xqvn-thought-jot'),
      thoughtX: document.getElementById('xqvn-thought-x'),
      thoughtMore: document.getElementById('xqvn-thought-more'),
      rail: document.getElementById('xqvn-rail'),
      btnSprite: document.getElementById('xqvn-btn-sprite'),
      btnBg: document.getElementById('xqvn-btn-bg'),
      btnTouch: document.getElementById('xqvn-btn-touch'),
      touchBadge: document.getElementById('xqvn-touch-badge'),
      btnHist: document.getElementById('xqvn-btn-hist'),
      btnSet: document.getElementById('xqvn-btn-set'),
      dlgWrap: document.getElementById('xqvn-dlg-wrap'),
      nameBadge: document.getElementById('xqvn-name-badge'),
      nameTxt: document.getElementById('xqvn-name-txt'),
      prev: document.getElementById('xqvn-prev'),
      next: document.getElementById('xqvn-next'),
      pager: document.getElementById('xqvn-pager'),
      regen: document.getElementById('xqvn-regen'),
      dlgBox: document.getElementById('xqvn-dlg-box'),
      dlgContent: document.getElementById('xqvn-dlg-content'),
      btnShowDlg: document.getElementById('xqvn-btn-showdlg'),
      btnSendImg: document.getElementById('xqvn-btn-sendimg'),
      btnSendVoice: document.getElementById('xqvn-btn-sendvoice'),
      input: document.getElementById('xqvn-input'),
      send: document.getElementById('xqvn-send'),
      reply: document.getElementById('xqvn-reply'),
      histSheet: document.getElementById('xqvn-hist-sheet'),
      histList: document.getElementById('xqvn-hist-list'),
      histX: document.getElementById('xqvn-hist-x'),
      spriteSheet: document.getElementById('xqvn-sprite-sheet'),
      spriteGallery: document.getElementById('xqvn-sprite-gallery'),
      spriteX: document.getElementById('xqvn-sprite-x'),
      spName: document.getElementById('xqvn-sp-name'),
      spBind: document.getElementById('xqvn-sp-bind'),
      scale: document.getElementById('xqvn-scale'),
      scaleV: document.getElementById('xqvn-scale-v'),
      y: document.getElementById('xqvn-y'),
      yV: document.getElementById('xqvn-y-v'),
      x: document.getElementById('xqvn-x'),
      xV: document.getElementById('xqvn-x-v'),
      fade: document.getElementById('xqvn-fade'),
      fadeV: document.getElementById('xqvn-fade-v'),
      mistR: document.getElementById('xqvn-mist-r'),
      mistV: document.getElementById('xqvn-mist-v'),
      btnSpReset: document.getElementById('xqvn-btn-spreset'),
      btnCalib: document.getElementById('xqvn-btn-calib'),
      bgSheet: document.getElementById('xqvn-bg-sheet'),
      bgGallery: document.getElementById('xqvn-bg-gallery'),
      bgX: document.getElementById('xqvn-bg-x'),
      bgName: document.getElementById('xqvn-bg-name'),
      bgBind: document.getElementById('xqvn-bg-bind'),
      setSheet: document.getElementById('xqvn-set-sheet'),
      setX: document.getElementById('xqvn-set-x'),
      dlgLift: document.getElementById('xqvn-dlg-lift'),
      dlgLiftV: document.getElementById('xqvn-dlg-lift-v'),
      speedSeg: document.getElementById('xqvn-speed-seg'),
      soundSeg: document.getElementById('xqvn-sound-seg'),
      userName: document.getElementById('xqvn-user-name'),
      nameSheet: document.getElementById('xqvn-name-sheet'),
      nameInput: document.getElementById('xqvn-name-input'),
      nameX: document.getElementById('xqvn-name-x'),
      nameSave: document.getElementById('xqvn-name-save'),
      nameReset: document.getElementById('xqvn-name-reset'),
      lightbox: document.getElementById('xqvn-lightbox'),
      lbImg: document.getElementById('xqvn-lb-img'),
      fileSprite: document.getElementById('xqvn-file-sprite'),
      fileSpriteAny: document.getElementById('xqvn-file-sprite-any'),
      fileBg: document.getElementById('xqvn-file-bg'),
      advSeg: document.getElementById('xqvn-adv-seg'),
      nextHint: document.getElementById('xqvn-next-hint')
    };

    applyPrefsToUi();
    bindEvents();
    updateClock();
    setInterval(updateClock, 30000);
  }

  function syncViewportLock() {
    var vh = (window.visualViewport && window.visualViewport.height) ? window.visualViewport.height : window.innerHeight;
    var ih = window.innerHeight || vh;
    var curH = Math.min(vh, ih);
    var activeInput = document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA');
    // 只有未弹键盘时更新基准全屏高度（或者屏幕变高时更新，例如收起键盘/横竖屏切换）
    if (!activeInput && curH >= state.fullHeight - 40) {
      state.fullHeight = Math.max(curH, ih);
    } else if (curH > state.fullHeight) {
      state.fullHeight = curH;
    }
    var kbOpen = curH < state.fullHeight - 120;
    state.kbOpen = kbOpen;
    if (ui.overlay) {
      ui.overlay.style.setProperty('--xqvn-full-h', state.fullHeight + 'px');
      ui.overlay.classList.toggle('kb-open', kbOpen);
    }
  }

  function applyPrefsToUi() {
    var lift = Number(state.prefs.dlgOffsetY);
    if (isNaN(lift)) lift = 36;
    if (ui.dlgWrap) ui.dlgWrap.style.setProperty('--xqvn-dlg-lift', lift + 'px');
    if (ui.dlgLift) ui.dlgLift.value = lift;
    if (ui.dlgLiftV) ui.dlgLiftV.textContent = lift + 'px';
    if (ui.userName) ui.userName.value = state.prefs.userName || '';
    if (ui.speedSeg) {
      ui.speedSeg.querySelectorAll('button').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-sp') === (state.prefs.speed || 'normal'));
      });
    }
    if (ui.soundSeg) {
      var on = state.prefs.sound ? '1' : '0';
      ui.soundSeg.querySelectorAll('button').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-snd') === on);
      });
    }
    if (ui.advSeg) {
      ui.advSeg.querySelectorAll('button').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-adv') === (state.prefs.advanceMode || 'manual'));
      });
    }
  }

  function updateTouchBadge() {
    if (!ui.touchBadge) return;
    var n = state.pendingTouches.length;
    ui.touchBadge.textContent = String(n);
    ui.touchBadge.hidden = n <= 0;
  }

  function updateClock() {
    if (!ui.ct) return;
    var now = new Date();
    var h = now.getHours();
    var days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    ui.ct.textContent = String(h).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    ui.cd.textContent = (now.getMonth() + 1) + '月' + now.getDate() + '日 ' + days[now.getDay()];
    if (ui.clockIco) ui.clockIco.innerHTML = (h >= 6 && h < 19) ? ICO.sun : ICO.moon;
  }

  /* -------------------- 立绘与多场景渲染 -------------------- */
  function currentSprite() {
    var list = state.assets.sprites || [];
    if (!list.length) return null;
    var idx = Math.min(Math.max(0, state.assets.spriteIdx || 0), list.length - 1);
    return list[idx];
  }

  function currentBg() {
    var list = state.assets.bgs || [];
    if (!list.length) return null;
    var idx = Math.min(Math.max(0, state.assets.bgIdx || 0), list.length - 1);
    return list[idx];
  }

  var TRANSPARENT_POSTER = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  var videoBlobCache = Object.create(null);
  var spriteSwitchSeq = 0;

  function isVideoSprite(sp) {
    return !!(sp && sp.dataUrl && sp.dataUrl.indexOf('data:video/') === 0);
  }

  function dataUrlToBlobUrl(dataUrl) {
    try {
      var parts = dataUrl.split(',');
      var mimeMatch = parts[0].match(/:(.*?);/);
      var mime = mimeMatch ? mimeMatch[1] : 'video/webm';
      var bin = atob(parts[1] || '');
      var len = bin.length;
      var bytes = new Uint8Array(len);
      for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return URL.createObjectURL(new Blob([bytes], { type: mime }));
    } catch (_) {
      return dataUrl;
    }
  }

  function getVideoBlobUrl(sp) {
    if (!isVideoSprite(sp)) return '';
    var key = (sp.id || '') + '|' + sp.dataUrl.length + '|' + sp.dataUrl.slice(0, 48);
    if (!videoBlobCache[key]) {
      videoBlobCache[key] = dataUrlToBlobUrl(sp.dataUrl);
    }
    return videoBlobCache[key];
  }

  function captureVideoFirstFrame(blobUrl) {
    return new Promise(function (resolve) {
      if (!blobUrl) return resolve('');
      var v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.crossOrigin = 'anonymous';
      var done = false;
      function finish(res) {
        if (done) return;
        done = true;
        try { v.pause(); v.removeAttribute('src'); v.load(); } catch (_) {}
        resolve(res || '');
      }
      var timer = setTimeout(function () { finish(''); }, 4000);
      function grab() {
        if (done) return;
        var vw = v.videoWidth, vh = v.videoHeight;
        if (!vw || !vh) return;
        try {
          var c = document.createElement('canvas');
          c.width = vw;
          c.height = vh;
          var ctx = c.getContext('2d');
          ctx.drawImage(v, 0, 0, vw, vh);
          var out = '';
          try { out = c.toDataURL('image/webp', 0.88); } catch (_) {}
          if (!out || out.indexOf('data:image/webp') !== 0) {
            out = c.toDataURL('image/png');
          }
          clearTimeout(timer);
          finish(out);
        } catch (_) {
          clearTimeout(timer);
          finish('');
        }
      }
      v.addEventListener('loadeddata', grab, { once: true });
      v.addEventListener('canplay', grab, { once: true });
      v.addEventListener('error', function () { clearTimeout(timer); finish(''); }, { once: true });
      v.src = blobUrl;
      try { v.load(); } catch (_) {}
    });
  }

  function warmVideoSprites(cid, assets) {
    if (!assets || !assets.sprites || !assets.sprites.length) return;
    var list = assets.sprites;
    // 1) Pre-convert data:video to blob: URLs so switching is instant
    list.forEach(function (sp) {
      if (isVideoSprite(sp)) getVideoBlobUrl(sp);
    });
    // 2) Lazily generate & save static first-frame thumbnails for any video missing thumbUrl
    var needThumb = list.filter(function (sp) { return isVideoSprite(sp) && !sp.thumbUrl; });
    if (!needThumb.length) return;
    (async function () {
      var changed = false;
      for (var i = 0; i < needThumb.length; i++) {
        var sp = needThumb[i];
        var thumb = await captureVideoFirstFrame(getVideoBlobUrl(sp));
        if (thumb) {
          sp.thumbUrl = thumb;
          changed = true;
        }
      }
      if (changed && state.cid === cid) {
        saveCharVn(cid, assets);
        if (ui.spriteSheet && !ui.spriteSheet.hidden) renderSpriteGallery();
      }
    })();
  }

  function applyVisualAssets() {
    var bg = currentBg();
    if (bg && bg.dataUrl) {
      ui.bg.src = bg.dataUrl;
      ui.bg.hidden = false;
    } else {
      ui.bg.hidden = true;
      ui.bg.removeAttribute('src');
    }

    function applySoftEdge(fd, mistVal) {
      var n = Math.max(0, Number(fd) || 0);
      var blurPx = n > 0 ? Math.round(n * 0.56) : 0;
      var zonePct = n > 0 ? Math.min(60, Math.round(n * 1.35)) : 0;
      var sharpFadePct = n > 0 ? Math.round(n * 0.64) : 0;
      ui.spriteStack.style.setProperty('--xqvn-blur', blurPx + 'px');
      ui.spriteStack.style.setProperty('--xqvn-blur-op', n > 0 ? '0.95' : '0');
      ui.spriteStack.style.setProperty('--xqvn-zone', zonePct + '%');
      ui.sprite.style.setProperty('--xqvn-fade', sharpFadePct + '%');
      ui.spriteVid.style.setProperty('--xqvn-fade', sharpFadePct + '%');
      var mv = Math.max(0, Math.min(100, Number(mistVal) || 0));
      ui.mist.style.setProperty('--xqvn-mist', (mv / 100).toFixed(2));
    }

    var sp = currentSprite();
    if (sp && sp.dataUrl) {
      var fdNow = isNaN(Number(sp.fadeBottom)) ? 0 : Number(sp.fadeBottom);
      var isVid = isVideoSprite(sp);
      if (isVid) {
        var blobUrl = getVideoBlobUrl(sp);
        var spKey = sp.id || blobUrl;
        var alreadyPlaying = (ui.spriteVid.dataset.spKey === spKey && ui.spriteVid.readyState >= 2 && !ui.spriteVid.hidden && !ui.spriteVid.classList.contains('xqvn-vid-loading'));
        if (alreadyPlaying) {
          ui.sprite.hidden = true;
          ui.spriteBlur.hidden = true;
          if (fdNow > 0) {
            if (ui.spriteVidBlur.dataset.spKey !== spKey) {
              ui.spriteVidBlur.dataset.spKey = spKey;
              ui.spriteVidBlur.src = blobUrl;
              try { ui.spriteVidBlur.currentTime = ui.spriteVid.currentTime || 0; } catch (_) {}
            }
            ui.spriteVidBlur.hidden = false;
            try { ui.spriteVidBlur.play(); } catch (_) {}
          } else {
            ui.spriteVidBlur.hidden = true;
            try { ui.spriteVidBlur.pause(); } catch (_) {}
          }
        } else {
          var mySeq = ++spriteSwitchSeq;
          var hasThumb = !!sp.thumbUrl;
          if (hasThumb) {
            // Instant 0ms first-frame bridge: zero blank flash & zero black play icon
            ui.sprite.src = sp.thumbUrl;
            ui.sprite.hidden = false;
            if (fdNow > 0) {
              ui.spriteBlur.src = sp.thumbUrl;
              ui.spriteBlur.hidden = false;
            } else {
              ui.spriteBlur.hidden = true;
            }
            ui.spriteVid.classList.add('xqvn-vid-loading');
          } else {
            ui.sprite.hidden = true;
            ui.spriteBlur.hidden = true;
            ui.spriteVid.classList.remove('xqvn-vid-loading');
          }

          ui.spriteVid.dataset.spKey = spKey;
          ui.spriteVid.src = blobUrl;
          ui.spriteVid.hidden = false;

          if (fdNow > 0) {
            ui.spriteVidBlur.dataset.spKey = spKey;
            ui.spriteVidBlur.src = blobUrl;
            ui.spriteVidBlur.hidden = hasThumb; // reveal together with main video
          } else {
            ui.spriteVidBlur.dataset.spKey = '';
            ui.spriteVidBlur.hidden = true;
            try { ui.spriteVidBlur.pause(); } catch (_) {}
          }

          var revealVid = function () {
            if (mySeq !== spriteSwitchSeq) return;
            if (ui.spriteVid.readyState < 2) return;
            ui.spriteVid.classList.remove('xqvn-vid-loading');
            ui.sprite.hidden = true;
            ui.spriteBlur.hidden = true;
            if (fdNow > 0 && ui.spriteVidBlur.dataset.spKey === spKey) {
              ui.spriteVidBlur.hidden = false;
              try { ui.spriteVidBlur.currentTime = ui.spriteVid.currentTime || 0; ui.spriteVidBlur.play(); } catch (_) {}
            }
          };
          ui.spriteVid.addEventListener('playing', revealVid, { once: true });
          ui.spriteVid.addEventListener('loadeddata', revealVid, { once: true });
          try {
            var p = ui.spriteVid.play();
            if (p && p.then) p.then(revealVid).catch(function () {});
          } catch (_) {}
        }
      } else {
        ++spriteSwitchSeq;
        ui.spriteVid.classList.remove('xqvn-vid-loading');
        ui.spriteVid.dataset.spKey = '';
        ui.spriteVidBlur.dataset.spKey = '';
        ui.spriteVid.hidden = true;
        ui.spriteVidBlur.hidden = true;
        try { ui.spriteVid.pause(); ui.spriteVidBlur.pause(); } catch (_) {}
        ui.spriteVid.removeAttribute('src');
        ui.spriteVidBlur.removeAttribute('src');
        ui.sprite.src = sp.dataUrl;
        ui.spriteBlur.src = sp.dataUrl;
        ui.sprite.hidden = false;
        ui.spriteBlur.hidden = false;
      }
      ui.spriteWrap.hidden = false;
      ui.emptySprite.hidden = true;
      var s = Number(sp.scale) || 1.02;
      var x = isNaN(Number(sp.offsetX)) ? 0 : Number(sp.offsetX);
      var y = isNaN(Number(sp.offsetY)) ? 20 : Number(sp.offsetY);
      var fd = isNaN(Number(sp.fadeBottom)) ? 0 : Number(sp.fadeBottom);
      var mv = isNaN(Number(sp.bottomMist)) ? 0 : Number(sp.bottomMist);
      ui.spriteWrap.style.setProperty('--xqvn-s', s);
      ui.spriteWrap.style.setProperty('--xqvn-x', x + 'px');
      ui.spriteWrap.style.setProperty('--xqvn-y', y + 'px');
      applySoftEdge(fd, mv);
      ui.scale.value = s;
      ui.scaleV.textContent = Math.round(s * 100) + '%';
      ui.y.value = y;
      ui.yV.textContent = y + 'px';
      ui.x.value = x;
      ui.xV.textContent = x + 'px';
      ui.fade.value = fd;
      ui.fadeV.textContent = fd + '%';
      ui.mistR.value = mv;
      ui.mistV.textContent = mv + '%';
    } else {
      ui.spriteWrap.hidden = true;
      ui.sprite.hidden = true;
      ui.spriteBlur.hidden = true;
      ui.spriteVid.hidden = true;
      ui.spriteVidBlur.hidden = true;
      ui.sprite.removeAttribute('src');
      ui.spriteBlur.removeAttribute('src');
      ui.spriteVid.removeAttribute('src');
      ui.spriteVidBlur.removeAttribute('src');
      ui.mist.style.setProperty('--xqvn-mist', '0');
      ui.emptySprite.hidden = false;
    }

    if (state.dlgRole !== 'user') ui.nameTxt.textContent = getDisplayName();
  }

  function renderSpriteGallery() {
    ui.spriteGallery.innerHTML = '';
    var list = state.assets.sprites || [];
    list.forEach(function (sp, idx) {
      var card = document.createElement('div');
      card.className = 'xqvn-thumb sprite-thumb' + (idx === state.assets.spriteIdx ? ' active' : '');
      if (isVideoSprite(sp)) {
        if (sp.thumbUrl) {
          var tImg = document.createElement('img');
          tImg.src = sp.thumbUrl;
          card.appendChild(tImg);
        } else {
          var vid = document.createElement('video');
          vid.poster = TRANSPARENT_POSTER;
          vid.preload = 'metadata';
          vid.muted = true; vid.playsInline = true;
          vid.src = getVideoBlobUrl(sp);
          card.appendChild(vid);
        }
        var badge = document.createElement('span');
        badge.className = 'xqvn-vid-badge';
        badge.textContent = '动图';
        card.appendChild(badge);
      } else {
        var img = document.createElement('img');
        img.src = sp.dataUrl;
        card.appendChild(img);
      }
      var lbl = document.createElement('div');
      lbl.className = 'xqvn-thumb-lbl';
      lbl.textContent = sp.name || ('立绘' + (idx + 1));
      card.appendChild(lbl);
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'xqvn-thumb-del';
      del.textContent = '✕';
      del.addEventListener('click', function (e) {
        e.stopPropagation();
        list.splice(idx, 1);
        if (state.assets.spriteIdx >= list.length) state.assets.spriteIdx = Math.max(0, list.length - 1);
        saveCharVn(state.cid, state.assets);
        applyVisualAssets();
        renderSpriteGallery();
      });
      card.appendChild(del);
      card.addEventListener('click', function () {
        selectSpriteByIndex(idx, true);
        saveCharVn(state.cid, state.assets);
        applyVisualAssets();
        renderSpriteGallery();
      });
      ui.spriteGallery.appendChild(card);
    });
    var add = document.createElement('div');
    add.className = 'xqvn-thumb xqvn-thumb-add';
    add.innerHTML = ICO.plus + '<span>相册图片</span>';
    add.addEventListener('click', function () { ui.fileSprite.click(); });
    ui.spriteGallery.appendChild(add);

    var addVid = document.createElement('div');
    addVid.className = 'xqvn-thumb xqvn-thumb-add';
    addVid.innerHTML = ICO.plus + '<span>动图/视频</span>';
    addVid.addEventListener('click', function () { ui.fileSpriteAny.click(); });
    ui.spriteGallery.appendChild(addVid);

    // 更新当前选中立绘的名称与场景绑定下拉框
    var sp = currentSprite();
    ui.spName.value = sp ? (sp.name || '') : '';
    ui.spName.disabled = !sp;
    ui.spBind.innerHTML = '<option value="">不自动绑定场景</option>';
    (state.assets.bgs || []).forEach(function (b) {
      var opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = b.name || '未命名场景';
      ui.spBind.appendChild(opt);
    });
    ui.spBind.value = (sp && sp.bindBgId) ? sp.bindBgId : '';
    ui.spBind.disabled = !sp;
  }

  function renderBgGallery() {
    ui.bgGallery.innerHTML = '';
    var list = state.assets.bgs || [];
    list.forEach(function (bg, idx) {
      var card = document.createElement('div');
      card.className = 'xqvn-thumb' + (idx === state.assets.bgIdx ? ' active' : '');
      var img = document.createElement('img');
      img.src = bg.dataUrl;
      card.appendChild(img);
      var lbl = document.createElement('div');
      lbl.className = 'xqvn-thumb-lbl';
      lbl.textContent = bg.name || ('场景' + (idx + 1));
      card.appendChild(lbl);
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'xqvn-thumb-del';
      del.textContent = '✕';
      del.addEventListener('click', function (e) {
        e.stopPropagation();
        list.splice(idx, 1);
        if (state.assets.bgIdx >= list.length) state.assets.bgIdx = Math.max(0, list.length - 1);
        saveCharVn(state.cid, state.assets);
        applyVisualAssets();
        renderBgGallery();
      });
      card.appendChild(del);
      card.addEventListener('click', function () {
        selectBgByIndex(idx, true);
        saveCharVn(state.cid, state.assets);
        applyVisualAssets();
        renderBgGallery();
      });
      ui.bgGallery.appendChild(card);
    });
    var add = document.createElement('div');
    add.className = 'xqvn-thumb xqvn-thumb-add';
    add.innerHTML = ICO.plus + '<span>添加场景</span>';
    add.addEventListener('click', function () { ui.fileBg.click(); });
    ui.bgGallery.appendChild(add);

    // 更新当前场景的名称与立绘绑定下拉框
    var bg = currentBg();
    ui.bgName.value = bg ? (bg.name || '') : '';
    ui.bgName.disabled = !bg;
    ui.bgBind.innerHTML = '<option value="">不自动绑定立绘</option>';
    (state.assets.sprites || []).forEach(function (s) {
      var opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.name || '未命名立绘';
      ui.bgBind.appendChild(opt);
    });
    ui.bgBind.value = (bg && bg.bindSpriteId) ? bg.bindSpriteId : '';
    ui.bgBind.disabled = !bg;
  }

  /* -------------------- 可视化身体点位校准 -------------------- */
  function openCalibration() {
    var sp = currentSprite();
    if (!sp) {
      notify('请先上传一张角色立绘');
      return;
    }
    ui.spriteSheet.hidden = true;
    state.calibrating = true;
    renderCalibrationDots();
    ui.calibLayer.hidden = false;
    ui.calibBar.hidden = false;
  }

  function closeCalibration() {
    state.calibrating = false;
    ui.calibLayer.hidden = true;
    ui.calibBar.hidden = true;
    saveCharVn(state.cid, state.assets);
    notify('互动点位已保存');
  }

  function renderCalibrationDots() {
    var sp = currentSprite();
    if (!sp) return;
    if (!Array.isArray(sp.hotspots) || !sp.hotspots.length) sp.hotspots = presetHotspots('half');
    var activeSpEl = (ui.spriteVid && !ui.spriteVid.hidden) ? ui.spriteVid : ui.sprite;
    var rect = activeSpEl.getBoundingClientRect();
    ui.calibLayer.style.left = rect.left + 'px';
    ui.calibLayer.style.top = rect.top + 'px';
    ui.calibLayer.style.width = rect.width + 'px';
    ui.calibLayer.style.height = rect.height + 'px';
    ui.calibLayer.innerHTML = '';

    sp.hotspots.forEach(function (h) {
      var dot = document.createElement('div');
      dot.className = 'xqvn-calib-dot';
      dot.textContent = h.label;
      dot.style.left = (h.x * 100) + '%';
      dot.style.top = (h.y * 100) + '%';

      function onMove(ev) {
        var pt = ev.touches ? ev.touches[0] : ev;
        var r = ui.calibLayer.getBoundingClientRect();
        var nx = Math.min(0.96, Math.max(0.04, (pt.clientX - r.left) / r.width));
        var ny = Math.min(0.96, Math.max(0.04, (pt.clientY - r.top) / r.height));
        h.x = Math.round(nx * 1000) / 1000;
        h.y = Math.round(ny * 1000) / 1000;
        dot.style.left = (h.x * 100) + '%';
        dot.style.top = (h.y * 100) + '%';
      }
      function onEnd() {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onEnd);
      }
      dot.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onEnd);
      });
      ui.calibLayer.appendChild(dot);
    });
  }

  /* -------------------- 共享文游对话框（主角 & AI 轮流显示） -------------------- */
  function setDialogSpeaker(role) {
    state.dlgRole = role;
    var isUser = role === 'user';
    ui.dlgWrap.classList.toggle('is-user', isUser);
    ui.nameTxt.textContent = isUser ? getUserName() : getDisplayName();
  }

  function showDialogueBox(autoHideAfterMs) {
    clearTimeout(state.hideTimer);
    state.dlgVisible = true;
    ui.dlgWrap.classList.remove('faded');
    if (autoHideAfterMs && !state.dlgPinned) {
      scheduleAutoHide(autoHideAfterMs);
    }
  }

  function hideDialogueBox() {
    clearTimeout(state.hideTimer);
    state.dlgVisible = false;
    state.dlgPinned = false;
    ui.dlgWrap.classList.add('faded');
  }

  function scheduleAutoHide(delayMs) {
    clearTimeout(state.hideTimer);
    var cfg = getSpeedConfig();
    state.hideTimer = setTimeout(function () {
      var c = getCurChar();
      // 主角刚发完消息等待 AI 时，不自动隐藏；AI 正在输入或队列未播完也不隐藏
      if (state.dlgRole === 'user') return;
      if (state.playingQueue || state.queue.length || (c && checkTyping(c.id)) || state.dlgPinned) return;
      hideDialogueBox();
    }, delayMs || cfg.autoHideMs);
  }

  function renderSingleMessage(m, useTypewriter, onDone) {
    clearInterval(state.typeTimer);
    state.typingFinishFn = null;
    ui.dlgContent.classList.add('switching');

    setTimeout(function () {
      ui.dlgContent.innerHTML = '';
      ui.dlgContent.classList.remove('switching');

      if (!m) {
        ui.dlgContent.textContent = '暂无消息，说句话再点「回复」吧～';
        if (onDone) onDone();
        return;
      }

      if (m.type === 'sticker' && m.content) {
        var simg = document.createElement('img');
        simg.className = 'xqvn-sticker';
        simg.src = m.content;
        simg.alt = '表情包';
        ui.dlgContent.appendChild(simg);
        if (onDone) onDone();
        return;
      }

      if (m.type === 'image' && m.content) {
        var img = document.createElement('img');
        img.className = 'xqvn-msg-img';
        img.src = m.content;
        img.alt = '图片';
        img.addEventListener('click', function () {
          ui.lbImg.src = m.content;
          ui.lightbox.hidden = false;
        });
        ui.dlgContent.appendChild(img);
        if (onDone) onDone();
        return;
      }

      if (m.type === 'voice') {
        var vcard = document.createElement('div');
        vcard.className = 'xqvn-voice-card';
        var vb = document.createElement('button');
        vb.type = 'button';
        vb.className = 'xqvn-voice-bubble';
        var dur = (m.meta && m.meta.dur) ? (m.meta.dur + '"') : '点击播放';
        vb.innerHTML = '<span class="xqvn-voice-left">' + ICO.wave + '<span>语音消息</span></span><span class="xqvn-voice-dur">' + dur + '</span>';
        vb.addEventListener('click', function () { triggerNativeVoicePlay(m.id, vb); });
        vcard.appendChild(vb);
        var subText = (m.meta && (m.meta.text || m.meta.transcript)) || (typeof m.content === 'string' && !/^data:|^https?:/.test(m.content) ? m.content : '');
        subText = stripVnTags(subText);
        if (subText) {
          var sub = document.createElement('div');
          sub.className = 'xqvn-voice-transcript';
          sub.textContent = subText;
          vcard.appendChild(sub);
        }
        ui.dlgContent.appendChild(vcard);
        if (onDone) onDone();
        return;
      }

      var text = formatPlainText(m) || '（切换了画面）';
      var textSpan = document.createElement('span');
      ui.dlgContent.appendChild(textSpan);
      var ttsBtn = null;
      if (m.role !== 'user' && hasNativeTtsButton(m.id)) {
        ttsBtn = document.createElement('button');
        ttsBtn.type = 'button';
        ttsBtn.className = 'xqvn-line-tts';
        ttsBtn.innerHTML = ICO.wave + '<span>播报</span>';
        ttsBtn.addEventListener('click', function () { triggerNativeVoicePlay(m.id, ttsBtn); });
      }

      if (useTypewriter) {
        var cfg = getSpeedConfig();
        var i = 0;
        var step = text.length > 100 ? 2 : 1;
        var finishTyping = function () {
          if (!state.typingFinishFn) return;
          state.typingFinishFn = null;
          clearInterval(state.typeTimer);
          state.typeTimer = null;
          textSpan.textContent = text;
          ui.dlgContent.scrollTop = ui.dlgContent.scrollHeight;
          if (ttsBtn && !ttsBtn.parentNode) ui.dlgContent.appendChild(ttsBtn);
          if (onDone) onDone();
        };
        state.typingFinishFn = finishTyping;
        state.typeTimer = setInterval(function () {
          i += step;
          textSpan.textContent = text.slice(0, i);
          ui.dlgContent.scrollTop = ui.dlgContent.scrollHeight;
          if (i >= text.length) finishTyping();
        }, cfg.charMs);
      } else {
        textSpan.textContent = text;
        if (ttsBtn) ui.dlgContent.appendChild(ttsBtn);
        if (onDone) onDone();
      }
    }, 180);
  }

  function updateNextHint() {
    if (!ui.nextHint) return;
    if (state.dlgRole === 'user') {
      ui.nextHint.hidden = true;
      return;
    }
    if (state.queue.length > 0) {
      ui.nextHint.textContent = '点击继续 · 还有 ' + state.queue.length + ' 条 ▾';
      ui.nextHint.hidden = false;
    } else if (state.aiCursor >= 0 && state.aiCursor < state.aiList.length - 1) {
      var rem = state.aiList.length - 1 - state.aiCursor;
      ui.nextHint.textContent = '点击看下一条（后还有 ' + rem + ' 条）▾';
      ui.nextHint.hidden = false;
    } else {
      ui.nextHint.hidden = true;
    }
  }

  function processQueue() {
    if (state.playingQueue) {
      updateNextHint();
      return;
    }
    var cfg = getSpeedConfig();
    var isManual = (state.prefs.advanceMode || 'manual') === 'manual';
    if (!state.queue.length) {
      state.waitingTap = false;
      updateNextHint();
      if (!isManual) scheduleAutoHide(cfg.autoHideMs);
      return;
    }
    state.playingQueue = true;
    state.waitingTap = false;
    var nextItem = state.queue.shift();
    var idx = state.aiList.findIndex(function (x) { return x.id === nextItem.id; });
    if (idx >= 0) state.aiCursor = idx;
    ui.pager.textContent = (state.aiCursor + 1) + '/' + state.aiList.length;

    // 检查是否包含 AI 切换立绘/场景标签
    parseAndApplyAiSwitch(nextItem.content);

    // 切到 AI 对话框（顶替主角对话框）并播放消息提示音
    setDialogSpeaker('assistant');
    showDialogueBox(0);
    playMsgSound();
    updateNextHint();

    renderSingleMessage(nextItem, true, function () {
      if ((state.prefs.advanceMode || 'manual') === 'manual') {
        state.playingQueue = false;
        state.waitingTap = true;
        updateNextHint();
        return;
      }
      var holdMs = state.queue.length ? cfg.holdMs : 300;
      setTimeout(function () {
        state.playingQueue = false;
        if (!state.dlgPinned) processQueue();
        else updateNextHint();
      }, holdMs);
    });
  }

  function advanceDialogue() {
    if (state.typingFinishFn) {
      state.typingFinishFn();
      return;
    }
    if (state.queue.length > 0) {
      state.dlgPinned = false;
      state.playingQueue = false;
      processQueue();
      return;
    }
    if (state.aiCursor < state.aiList.length - 1) {
      state.dlgPinned = true;
      state.aiCursor += 1;
      setDialogSpeaker('assistant');
      ui.pager.textContent = (state.aiCursor + 1) + '/' + state.aiList.length;
      showDialogueBox(0);
      renderSingleMessage(state.aiList[state.aiCursor], false);
      updateNextHint();
    }
  }

  function stepBackDialogue() {
    if (state.typingFinishFn) state.typingFinishFn();
    if (state.aiCursor > 0) {
      state.dlgPinned = true;
      state.aiCursor -= 1;
      setDialogSpeaker('assistant');
      ui.pager.textContent = (state.aiCursor + 1) + '/' + state.aiList.length;
      showDialogueBox(0);
      renderSingleMessage(state.aiList[state.aiCursor], false);
      updateNextHint();
    }
  }

  async function syncMessages(isInit) {
    var c = getCurChar();
    if (!c) return;
    ui.title.textContent = c.name + (c.offlineMode ? ' · 线下' : '');
    if (state.dlgRole !== 'user') ui.nameTxt.textContent = getDisplayName();

    var list = [];
    try {
      if (typeof pageMessages === 'function') {
        var raw = await pageMessages(c.id, null, 80);
        if (typeof filterPending === 'function') raw = filterPending(c.id, raw);
        list = (raw || []).filter(function (m) { return !m.hidden; });
      }
    } catch (_) {}

    state.messages = list;
    state.aiList = list.filter(function (m) { return m.role === 'assistant'; });
    var last = list[list.length - 1];

    if (isInit) {
      state.seenIds = {};
      state.queue = [];
      state.playingQueue = false;
      state.aiList.forEach(function (m) { state.seenIds[m.id] = true; });
      state.aiCursor = state.aiList.length - 1;
      state.lastUserMsgId = (last && last.role === 'user') ? last.id : null;
      ui.pager.textContent = state.aiList.length ? ((state.aiCursor + 1) + '/' + state.aiList.length) : '0/0';

      if (last && last.role === 'user') {
        setDialogSpeaker('user');
        showDialogueBox(0);
        renderSingleMessage(last, false);
      } else if (state.aiList.length) {
        setDialogSpeaker('assistant');
        showDialogueBox(0);
        renderSingleMessage(state.aiList[state.aiCursor], false, function () {
          scheduleAutoHide(4500);
        });
      } else {
        hideDialogueBox();
      }
    } else {
      // 1) 检查是否有新到达的 AI 消息
      var newlyArrived = [];
      state.aiList.forEach(function (m) {
        if (!state.seenIds[m.id]) {
          state.seenIds[m.id] = true;
          newlyArrived.push(m);
        }
      });
      if (newlyArrived.length) {
        newlyArrived.forEach(function (m) { state.queue.push(m); });
        var isManual = (state.prefs.advanceMode || 'manual') === 'manual';
        if (isManual && state.waitingTap && state.dlgVisible && state.dlgRole === 'assistant') {
          updateNextHint();
        } else {
          state.dlgPinned = false;
          processQueue();
        }
      } else if (last && last.role === 'user' && last.id !== state.lastUserMsgId) {
        // 2) 检查我是否刚刚发了新消息（文字、图片、表情包、语音）-> 切为主角对话框
        state.lastUserMsgId = last.id;
        state.dlgPinned = false;
        state.waitingTap = false;
        setDialogSpeaker('user');
        updateNextHint();
        showDialogueBox(0);
        renderSingleMessage(last, false);
      }
    }

    if (state.thoughtOpen) syncThought();
  }

  async function syncThought() {
    var c = getCurChar();
    if (!c) return;
    try {
      if (typeof charThoughts === 'function') {
        var rows = await charThoughts(c.id);
        if (!rows || !rows.length) {
          ui.thoughtCap.textContent = getDisplayName() + ' 的心声';
          ui.thoughtVoice.textContent = '还没有心声记录';
          ui.thoughtJot.textContent = '在角色设置里开启「自动更新心声」后，每次回复都会同步到这里。';
          return;
        }
        var t = rows[0].value;
        ui.thoughtCap.textContent = getDisplayName() + ' 的最新心声';
        ui.thoughtVoice.textContent = t.heartfeltVoice ? '“' + t.heartfeltVoice + '”' : '';
        ui.thoughtJot.textContent = t.randomJottings || '';
        return;
      }
    } catch (_) {}
    ui.thoughtVoice.textContent = '暂未读取到心声';
    ui.thoughtJot.textContent = '';
  }

  /* -------------------- 角色部位点击互动（后台提示词注入 + 防误触冷却） -------------------- */
  function handleSpriteTouch(e) {
    if (!state.touchEnabled || state.calibrating) return;
    var now = Date.now();
    // 2.5 秒防误触冷却
    if (now - state.lastTouchAt < 2500) return;

    var sp = currentSprite();
    if (!sp) return;
    if (!Array.isArray(sp.hotspots) || !sp.hotspots.length) sp.hotspots = presetHotspots('half');

    var activeSpEl = (ui.spriteVid && !ui.spriteVid.hidden) ? ui.spriteVid : ui.sprite;
    var rect = activeSpEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var rx = (e.clientX - rect.left) / rect.width;
    var ry = (e.clientY - rect.top) / rect.height;
    if (rx < 0 || rx > 1 || ry < 0 || ry > 1) return;

    // 匹配离点击位置最近且在半径内的热区
    var best = null;
    var bestDist = 999;
    for (var i = 0; i < sp.hotspots.length; i++) {
      var h = sp.hotspots[i];
      var d = Math.hypot(rx - h.x, ry - h.y);
      if (d <= (h.r || 0.12) && d < bestDist) {
        best = h;
        bestDist = d;
      }
    }
    if (!best) return; // 点在空白区域或未命中部位，静默忽略防误触

    state.lastTouchAt = now;
    // 存入后台系统提示队列，等用户点「回复」时悄悄注入给 AI（最多保留最近 3 条）
    state.pendingTouches.push(best.action);
    if (state.pendingTouches.length > 3) state.pendingTouches.shift();
    updateTouchBadge();

    var fx = document.createElement('div');
    fx.className = 'xqvn-touch-fx';
    fx.textContent = '✦ ' + best.label + '（点回复后同步给TA）';
    var ovRect = ui.overlay.getBoundingClientRect();
    fx.style.left = (e.clientX - ovRect.left) + 'px';
    fx.style.top = (e.clientY - ovRect.top) + 'px';
    ui.overlay.appendChild(fx);
    setTimeout(function () { fx.remove(); }, 1500);
  }

  /* -------------------- 原生发送 / 回复 / 重说 -------------------- */
  function sendTextViaNative(text) {
    var v = String(text || '').trim();
    if (!v) return;
    unlockAudio();
    var nativeInput = document.getElementById('input');
    var nativeForm = document.getElementById('composer');
    if (!nativeInput || !nativeForm) {
      notify('未找到主聊天输入框');
      return;
    }
    nativeInput.value = v;
    if (typeof nativeForm.requestSubmit === 'function') nativeForm.requestSubmit();
    else nativeForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    setTimeout(function () { syncMessages(false); }, 180);
  }

  function replyViaNative() {
    unlockAudio();
    var waitBtn = document.getElementById('b-wait');
    if (waitBtn) waitBtn.click();
    else if (typeof generateReply === 'function') generateReply();
    if (ui.typingTop) ui.typingTop.hidden = false;
  }

  function regenViaNative() {
    var c = getCurChar();
    if (!c) return;
    if (typeof confirmSheet === 'function' && typeof regenerate === 'function') {
      confirmSheet('让 ' + c.name + ' 重新回复上一轮？\n（会删掉 TA 最近这一轮的回复，重新生成）', '重说', regenerate);
    } else if (typeof regenerate === 'function') {
      regenerate();
    } else {
      notify('请切回气泡模式在「+」菜单中点击重说');
    }
  }

  async function setVnMode(on, persist) {
    var c = getCurChar();
    if (on && !c) {
      notify('请先进入一个角色的聊天');
      return;
    }
    state.active = !!on;
    ui.overlay.hidden = !state.active;
    document.body.classList.toggle('xqvn-open', state.active);
    if (state.active && c) {
      state.cid = c.id;
      state.assets = await loadCharVn(c.id);
      warmVideoSprites(c.id, state.assets);
      if (persist) {
        state.assets.enabled = true;
        saveCharVn(c.id, state.assets);
      }
      syncViewportLock();
      applyVisualAssets();
      applyPrefsToUi();
      await syncMessages(true);
      startTypingWatcher();
    } else {
      if (c && persist) {
        state.assets.enabled = false;
        saveCharVn(c.id, state.assets);
      }
      stopTypingWatcher();
      clearInterval(state.typeTimer);
      clearTimeout(state.hideTimer);
      state.thoughtOpen = false;
      state.calibrating = false;
      if (ui.thoughtCard) ui.thoughtCard.hidden = true;
      if (ui.calibLayer) ui.calibLayer.hidden = true;
      if (ui.calibBar) ui.calibBar.hidden = true;
    }
  }

  function startTypingWatcher() {
    stopTypingWatcher();
    state.typingPoll = setInterval(function () {
      if (!state.active || !isChatActive()) return;
      var c = getCurChar();
      var typing = !!(c && checkTyping(c.id));
      if (ui.typingTop) ui.typingTop.hidden = !typing;
    }, 450);
  }

  function stopTypingWatcher() {
    if (state.typingPoll) {
      clearInterval(state.typingPoll);
      state.typingPoll = null;
    }
  }

  /* -------------------- 事件绑定 -------------------- */
  function bindEvents() {
    ui.back.addEventListener('click', function () {
      setVnMode(false, false);
      var nativeBack = document.querySelector('#s-chat header.bar [data-back]');
      if (nativeBack) nativeBack.click();
    });

    ui.toChat.addEventListener('click', function () { setVnMode(false, true); });

    // 点击立绘互动
    ui.sprite.addEventListener('click', handleSpriteTouch);
    ui.spriteVid.addEventListener('click', handleSpriteTouch);
    ui.btnTouch.addEventListener('click', function () {
      state.touchEnabled = !state.touchEnabled;
      ui.btnTouch.classList.toggle('active', state.touchEnabled);
      notify(state.touchEnabled ? '已开启角色部位互动（点回复时带给TA）' : '已关闭角色部位互动');
    });

    // 点位校准
    ui.btnSpReset.addEventListener('click', function () {
      var sp = currentSprite();
      if (!sp) return;
      sp.scale = 1.02;
      sp.offsetX = 0;
      sp.offsetY = 20;
      saveCharVn(state.cid, state.assets);
      applyVisualAssets();
      notify('已重置当前立绘大小和位置');
    });
    ui.btnCalib.addEventListener('click', openCalibration);
    ui.calibDone.addEventListener('click', closeCalibration);
    ui.calibHalf.addEventListener('click', function () {
      var sp = currentSprite();
      if (!sp) return;
      sp.hotspots = presetHotspots('half');
      renderCalibrationDots();
    });
    ui.calibFull.addEventListener('click', function () {
      var sp = currentSprite();
      if (!sp) return;
      sp.hotspots = presetHotspots('full');
      renderCalibrationDots();
    });

    // 心声
    ui.thoughtBtn.addEventListener('click', function () {
      state.thoughtOpen = !state.thoughtOpen;
      ui.thoughtCard.hidden = !state.thoughtOpen;
      if (state.thoughtOpen) syncThought();
    });
    ui.thoughtX.addEventListener('click', function () {
      state.thoughtOpen = false;
      ui.thoughtCard.hidden = true;
    });
    ui.thoughtMore.addEventListener('click', function () {
      var c = getCurChar();
      if (c && typeof openThoughts === 'function') openThoughts(c);
    });

    // 自定义文游角色昵称（点击主角名牌则打开设置改“我的称呼”）
    ui.nameBadge.addEventListener('click', function () {
      if (state.dlgRole === 'user') {
        ui.setSheet.hidden = false;
        return;
      }
      clearTimeout(state.hideTimer);
      ui.nameInput.value = state.assets.vnName || '';
      ui.nameSheet.hidden = false;
    });
    ui.nameX.addEventListener('click', function () { ui.nameSheet.hidden = true; });
    ui.nameSheet.addEventListener('click', function (e) { if (e.target === ui.nameSheet) ui.nameSheet.hidden = true; });
    ui.nameSave.addEventListener('click', function () {
      state.assets.vnName = ui.nameInput.value.trim();
      saveCharVn(state.cid, state.assets);
      if (state.dlgRole !== 'user') ui.nameTxt.textContent = getDisplayName();
      ui.nameSheet.hidden = true;
      notify('文游昵称已更新（原备注不变）');
    });
    ui.nameReset.addEventListener('click', function () {
      state.assets.vnName = '';
      ui.nameInput.value = '';
      saveCharVn(state.cid, state.assets);
      if (state.dlgRole !== 'user') ui.nameTxt.textContent = getDisplayName();
      ui.nameSheet.hidden = true;
      notify('已恢复默认备注名');
    });

    // 手动显示/隐藏对话框 + 翻看上一句/下一句
    ui.btnShowDlg.addEventListener('click', function () {
      if (state.dlgVisible) {
        hideDialogueBox();
      } else {
        state.dlgPinned = true;
        setDialogSpeaker('assistant');
        showDialogueBox(0);
        if (state.aiList.length && state.aiCursor >= 0) {
          ui.pager.textContent = (state.aiCursor + 1) + '/' + state.aiList.length;
          renderSingleMessage(state.aiList[state.aiCursor], false);
        }
      }
    });
    ui.prev.addEventListener('click', function (e) {
      e.stopPropagation();
      stepBackDialogue();
    });
    ui.next.addEventListener('click', function (e) {
      e.stopPropagation();
      advanceDialogue();
    });
    var dlgTouchX = 0, dlgTouchY = 0, dlgSwiped = false;
    ui.dlgBox.addEventListener('touchstart', function (e) {
      if (!e.touches || !e.touches[0]) return;
      dlgTouchX = e.touches[0].clientX;
      dlgTouchY = e.touches[0].clientY;
      dlgSwiped = false;
    }, { passive: true });
    ui.dlgBox.addEventListener('touchend', function (e) {
      if (!e.changedTouches || !e.changedTouches[0]) return;
      var dx = e.changedTouches[0].clientX - dlgTouchX;
      var dy = e.changedTouches[0].clientY - dlgTouchY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        dlgSwiped = true;
        if (dx > 0) stepBackDialogue();
        else advanceDialogue();
      }
    }, { passive: true });
    ui.dlgBox.addEventListener('click', function (e) {
      if (dlgSwiped) { dlgSwiped = false; return; }
      if (e.target && e.target.closest('button, img, a')) return;
      if (state.dlgRole === 'user') return;
      advanceDialogue();
    });
    ui.regen.addEventListener('click', regenViaNative);

    // 发送文本 / 图片 / 语音 / 回复
    ui.send.addEventListener('click', function () {
      var v = ui.input.value.trim();
      if (!v) return;
      ui.input.value = '';
      sendTextViaNative(v);
    });
    ui.input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var v = ui.input.value.trim();
        if (!v) return;
        ui.input.value = '';
        sendTextViaNative(v);
      }
    });
    ui.reply.addEventListener('click', replyViaNative);
    ui.btnSendImg.addEventListener('click', function () {
      unlockAudio();
      triggerNativePlusAction(/图|相册|照片/, '请切回气泡模式使用图片发送');
    });
    ui.btnSendVoice.addEventListener('click', function () {
      unlockAudio();
      triggerNativePlusAction(/语音|录音|说话/, '请切回气泡模式使用语音发送');
    });

    // 多立绘抽屉
    function openSpriteSheet() {
      renderSpriteGallery();
      ui.spriteSheet.hidden = false;
    }
    ui.btnSprite.addEventListener('click', openSpriteSheet);
    ui.emptySprite.addEventListener('click', openSpriteSheet);
    ui.spriteX.addEventListener('click', function () { ui.spriteSheet.hidden = true; });
    ui.spriteSheet.addEventListener('click', function (e) { if (e.target === ui.spriteSheet) ui.spriteSheet.hidden = true; });

    ui.spName.addEventListener('change', function () {
      var sp = currentSprite();
      if (!sp) return;
      sp.name = ui.spName.value.trim() || ('立绘' + (state.assets.spriteIdx + 1));
      saveCharVn(state.cid, state.assets);
      renderSpriteGallery();
    });
    ui.spBind.addEventListener('change', function () {
      var sp = currentSprite();
      if (!sp) return;
      sp.bindBgId = ui.spBind.value || '';
      if (sp.bindBgId) {
        var bIdx = (state.assets.bgs || []).findIndex(function (b) { return b.id === sp.bindBgId; });
        if (bIdx >= 0) {
          state.assets.bgIdx = bIdx;
          applyVisualAssets();
        }
      }
      saveCharVn(state.cid, state.assets);
    });

    ui.scale.addEventListener('input', function () {
      var sp = currentSprite();
      if (!sp) return;
      var v = parseFloat(ui.scale.value) || 1.02;
      sp.scale = v;
      ui.spriteWrap.style.setProperty('--xqvn-s', v);
      ui.scaleV.textContent = Math.round(v * 100) + '%';
    });
    ui.scale.addEventListener('change', function () { saveCharVn(state.cid, state.assets); });

    ui.y.addEventListener('input', function () {
      var sp = currentSprite();
      if (!sp) return;
      var v = parseInt(ui.y.value, 10) || 0;
      sp.offsetY = v;
      ui.spriteWrap.style.setProperty('--xqvn-y', v + 'px');
      ui.yV.textContent = v + 'px';
    });
    ui.y.addEventListener('change', function () { saveCharVn(state.cid, state.assets); });

    ui.x.addEventListener('input', function () {
      var sp = currentSprite();
      if (!sp) return;
      var v = parseInt(ui.x.value, 10) || 0;
      sp.offsetX = v;
      ui.spriteWrap.style.setProperty('--xqvn-x', v + 'px');
      ui.xV.textContent = v + 'px';
    });
    ui.x.addEventListener('change', function () { saveCharVn(state.cid, state.assets); });

    ui.fade.addEventListener('input', function () {
      var sp = currentSprite();
      if (!sp) return;
      var v = parseInt(ui.fade.value, 10) || 0;
      sp.fadeBottom = v;
      var blurPx = v > 0 ? Math.round(v * 0.56) : 0;
      var zonePct = v > 0 ? Math.min(60, Math.round(v * 1.35)) : 0;
      var sharpFadePct = v > 0 ? Math.round(v * 0.64) : 0;
      ui.spriteStack.style.setProperty('--xqvn-blur', blurPx + 'px');
      ui.spriteStack.style.setProperty('--xqvn-blur-op', v > 0 ? '0.95' : '0');
      ui.spriteStack.style.setProperty('--xqvn-zone', zonePct + '%');
      ui.sprite.style.setProperty('--xqvn-fade', sharpFadePct + '%');
      ui.spriteVid.style.setProperty('--xqvn-fade', sharpFadePct + '%');
      if (isVideoSprite(sp)) {
        if (v > 0 && ui.spriteVidBlur.hidden) {
          var bUrl = getVideoBlobUrl(sp);
          if (ui.spriteVidBlur.dataset.spKey !== (sp.id || bUrl)) {
            ui.spriteVidBlur.dataset.spKey = sp.id || bUrl;
            ui.spriteVidBlur.src = bUrl;
          }
          ui.spriteVidBlur.hidden = false;
          try { ui.spriteVidBlur.currentTime = ui.spriteVid.currentTime || 0; ui.spriteVidBlur.play(); } catch (_) {}
        } else if (v === 0 && !ui.spriteVidBlur.hidden) {
          ui.spriteVidBlur.hidden = true;
          try { ui.spriteVidBlur.pause(); } catch (_) {}
        }
      }
      ui.fadeV.textContent = v + '%';
    });
    ui.fade.addEventListener('change', function () { saveCharVn(state.cid, state.assets); });

    ui.mistR.addEventListener('input', function () {
      var sp = currentSprite();
      if (!sp) return;
      var v = parseInt(ui.mistR.value, 10) || 0;
      sp.bottomMist = v;
      ui.mist.style.setProperty('--xqvn-mist', (v / 100).toFixed(2));
      ui.mistV.textContent = v + '%';
    });
    ui.mistR.addEventListener('change', function () { saveCharVn(state.cid, state.assets); });

    async function handleSpriteUpload(e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f || !state.cid) return;
      notify('正在导入立绘…');
      try {
        var url = await readImageFile(f, false);
        var idx = state.assets.sprites.length + 1;
        var newSp = {
          id: 'sp_' + Date.now(),
          name: '立绘' + idx,
          dataUrl: url,
          thumbUrl: '',
          scale: 1.02,
          offsetX: 0,
          offsetY: 20,
          fadeBottom: 0,
          bottomMist: 0,
          bindBgId: '',
          hotspots: presetHotspots('half')
        };
        if (isVideoSprite(newSp)) {
          newSp.thumbUrl = await captureVideoFirstFrame(getVideoBlobUrl(newSp));
        }
        state.assets.sprites.push(newSp);
        state.assets.spriteIdx = state.assets.sprites.length - 1;
        await saveCharVn(state.cid, state.assets);
        applyVisualAssets();
        renderSpriteGallery();
        notify('已添加新立绘，可改名方便 AI 切换');
      } catch (_) {
        notify('立绘导入失败，文件可能过大或格式不受支持');
      }
    }
    ui.fileSprite.addEventListener('change', handleSpriteUpload);
    ui.fileSpriteAny.addEventListener('change', handleSpriteUpload);

    // 多场景背景抽屉
    ui.btnBg.addEventListener('click', function () {
      renderBgGallery();
      ui.bgSheet.hidden = false;
    });
    ui.bgX.addEventListener('click', function () { ui.bgSheet.hidden = true; });
    ui.bgSheet.addEventListener('click', function (e) { if (e.target === ui.bgSheet) ui.bgSheet.hidden = true; });

    ui.bgName.addEventListener('change', function () {
      var bg = currentBg();
      if (!bg) return;
      bg.name = ui.bgName.value.trim() || ('场景' + (state.assets.bgIdx + 1));
      saveCharVn(state.cid, state.assets);
      renderBgGallery();
    });
    ui.bgBind.addEventListener('change', function () {
      var bg = currentBg();
      if (!bg) return;
      bg.bindSpriteId = ui.bgBind.value || '';
      if (bg.bindSpriteId) {
        var sIdx = (state.assets.sprites || []).findIndex(function (s) { return s.id === bg.bindSpriteId; });
        if (sIdx >= 0) {
          state.assets.spriteIdx = sIdx;
          applyVisualAssets();
        }
      }
      saveCharVn(state.cid, state.assets);
    });

    ui.fileBg.addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f || !state.cid) return;
      try {
        var url = await readImageFile(f, true);
        var idx = state.assets.bgs.length + 1;
        state.assets.bgs.push({
          id: 'bg_' + Date.now(),
          name: '场景' + idx,
          dataUrl: url,
          bindSpriteId: ''
        });
        state.assets.bgIdx = state.assets.bgs.length - 1;
        await saveCharVn(state.cid, state.assets);
        applyVisualAssets();
        renderBgGallery();
        notify('已添加新场景，可改名方便 AI 切换');
      } catch (_) {
        notify('背景上传失败');
      }
    });

    // 文游偏好设置抽屉
    ui.btnSet.addEventListener('click', function () {
      applyPrefsToUi();
      showDialogueBox(0); // 调高度时实时看到对话框位置
      ui.setSheet.hidden = false;
    });
    ui.setX.addEventListener('click', function () { ui.setSheet.hidden = true; });
    ui.setSheet.addEventListener('click', function (e) { if (e.target === ui.setSheet) ui.setSheet.hidden = true; });

    ui.dlgLift.addEventListener('input', function () {
      var v = parseInt(ui.dlgLift.value, 10) || 0;
      state.prefs.dlgOffsetY = v;
      ui.dlgWrap.style.setProperty('--xqvn-dlg-lift', v + 'px');
      ui.dlgLiftV.textContent = v + 'px';
    });
    ui.dlgLift.addEventListener('change', function () { savePrefs(state.prefs); });

    ui.speedSeg.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-sp]');
      if (!btn) return;
      state.prefs.speed = btn.getAttribute('data-sp');
      savePrefs(state.prefs);
      applyPrefsToUi();
    });
    ui.soundSeg.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-snd]');
      if (!btn) return;
      state.prefs.sound = btn.getAttribute('data-snd') === '1';
      savePrefs(state.prefs);
      applyPrefsToUi();
      if (state.prefs.sound) playMsgSound();
    });
    ui.userName.addEventListener('change', function () {
      state.prefs.userName = ui.userName.value.trim() || '我';
      savePrefs(state.prefs);
      if (state.dlgRole === 'user') ui.nameTxt.textContent = getUserName();
    });

    if (ui.advSeg) {
      ui.advSeg.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-adv]');
        if (!btn) return;
        state.prefs.advanceMode = btn.getAttribute('data-adv') === 'auto' ? 'auto' : 'manual';
        savePrefs(state.prefs);
        applyPrefsToUi();
        if (state.prefs.advanceMode === 'auto' && state.queue.length > 0 && !state.playingQueue) {
          state.waitingTap = false;
          processQueue();
        }
      });
    }

    // 历史记录抽屉
    ui.btnHist.addEventListener('click', async function () {
      await syncMessages(false);
      var cname = getDisplayName();
      var uname = getUserName();
      ui.histList.innerHTML = '';
      if (!state.messages.length) {
        ui.histList.innerHTML = '<div class="xqvn-hist-item">暂无聊天记录</div>';
      } else {
        state.messages.forEach(function (m) {
          var div = document.createElement('div');
          div.className = 'xqvn-hist-item ' + (m.role === 'user' ? 'user' : 'ai');
          var r = document.createElement('div');
          r.className = 'xqvn-hist-role';
          r.textContent = m.role === 'user' ? uname : cname;
          div.appendChild(r);
          if (m.type === 'sticker' && m.content) {
            var si = document.createElement('img');
            si.className = 'xqvn-sticker';
            si.src = m.content;
            div.appendChild(si);
          } else if (m.type === 'image' && m.content) {
            var ii = document.createElement('img');
            ii.className = 'xqvn-msg-img';
            ii.src = m.content;
            ii.addEventListener('click', function () {
              ui.lbImg.src = m.content;
              ui.lightbox.hidden = false;
            });
            div.appendChild(ii);
          } else if (m.type === 'voice') {
            var vb = document.createElement('button');
            vb.type = 'button';
            vb.className = 'xqvn-voice-bubble';
            vb.innerHTML = '<span class="xqvn-voice-left">' + ICO.wave + '<span>点击播放语音</span></span>';
            vb.addEventListener('click', function () { triggerNativeVoicePlay(m.id, vb); });
            div.appendChild(vb);
          } else {
            var t = document.createElement('div');
            t.textContent = formatPlainText(m);
            div.appendChild(t);
          }
          ui.histList.appendChild(div);
        });
      }
      ui.histSheet.hidden = false;
      setTimeout(function () { ui.histList.scrollTop = ui.histList.scrollHeight; }, 30);
    });
    ui.histX.addEventListener('click', function () { ui.histSheet.hidden = true; });
    ui.histSheet.addEventListener('click', function (e) { if (e.target === ui.histSheet) ui.histSheet.hidden = true; });

    ui.lightbox.addEventListener('click', function () { ui.lightbox.hidden = true; });

    // 监听键盘弹出/收起，锁定背景与立绘高度不缩水
    window.addEventListener('resize', syncViewportLock);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', syncViewportLock);
    window.addEventListener('orientationchange', function () {
      state.fullHeight = window.innerHeight || 800;
      setTimeout(syncViewportLock, 250);
    });
    ui.input.addEventListener('focus', function () { setTimeout(syncViewportLock, 120); });
    ui.input.addEventListener('blur', function () { setTimeout(syncViewportLock, 180); });
  }

  /* -------------------- 监听主聊天变化 -------------------- */
  function startObservers() {
    var sc = document.getElementById('s-chat');
    var msgs = document.getElementById('msgs');
    var chatName = document.getElementById('chat-name');
    if (!sc || !msgs) return;

    var syncTimer = null;
    function scheduleSync() {
      if (!state.active) return;
      clearTimeout(syncTimer);
      syncTimer = setTimeout(function () { syncMessages(false); }, 100);
    }

    new MutationObserver(scheduleSync).observe(msgs, { childList: true, subtree: true, characterData: true });

    async function handleChatScreenChange() {
      var activeNow = sc.classList.contains('active');
      var c = getCurChar();
      if (!activeNow) {
        if (state.active) setVnMode(false, false);
        state.cid = null;
        return;
      }
      if (c && c.id !== state.cid) {
        state.cid = c.id;
        state.pendingTouches = [];
        updateTouchBadge();
        var saved = await loadCharVn(c.id);
        state.assets = saved;
        if (saved.enabled) {
          setVnMode(true, false);
        } else if (state.active) {
          setVnMode(false, false);
        }
      }
    }

    new MutationObserver(handleChatScreenChange).observe(sc, { attributes: true, attributeFilter: ['class'] });
    if (chatName) new MutationObserver(handleChatScreenChange).observe(chatName, { childList: true, characterData: true, subtree: true });
  }

  /* -------------------- 对外扩展接口 -------------------- */
  window.XiaQingVN = {
    version: VERSION,
    open: function () { setVnMode(true, true); },
    close: function () { setVnMode(false, true); },
    refresh: function () { syncMessages(false); },
    registerButton: function (cfg) {
      if (!cfg || !cfg.label || typeof cfg.onClick !== 'function') return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'xqvn-rail-btn';
      btn.innerHTML = '<span class="xqvn-rail-ico">' + (cfg.icon || ICO.plus) + '</span><span class="xqvn-rail-txt">' + cfg.label + '</span>';
      btn.addEventListener('click', function () { cfg.onClick(getCurChar()); });
      if (ui.rail) ui.rail.appendChild(btn);
    }
  };

  function boot() {
    installFetchInterceptor();
    installSoundGuard();
    injectStyles();
    buildOverlay();
    installNativeBackupHook();
    setTimeout(installNativeBackupHook, 800);
    startObservers();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
