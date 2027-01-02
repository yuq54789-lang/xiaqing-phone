/* ==========================================================================
 * 夏青Phone · 语音 / 视频通话模块 v4.0 (vn-mode.js)
 * --------------------------------------------------------------------------
 * 保留文件名 vn-mode.js 与 IndexedDB (xiaqing-vn-assets) 及原版大备份挂钩，
 * 老用户已上传的立绘/动图与场景 100% 无损保留。
 *
 * 核心能力：
 * 1. 聊天页顶栏替换为极简 SVG 电话图标：点开选择「视频通话」「语音通话」「管理立绘与场景」。
 * 2. 双模式通话：
 *    - 视频通话：全屏场景 + 角色立绘/动图，AI 可通过 [立绘:名称] [场景:名称] 自动切换。
 *    - 语音通话：无立绘，高斯模糊头像氛围背景 + 居中脉冲头像，通话中可随时互切。
 * 3. 无框歌词滚动字幕：无背景黑框，柔和文字阴影，新句出现时上一句上滑渐隐；点击可重播语音。
 * 4. 每一条 AI 回复自动顺序念出（复用 ElevenLabs / OpenAI TTS，保留 [whispers] 等语气标签），
 *    支持用户直接语音说话或打字输入，保留手动点击「回复」触发机制。
 * 5. 支持双向呼叫：用户主动呼出 + AI 在普通聊天中通过 [发起视频通话]/[发起语音通话] 主动来电。
 * 6. 微信风格极简电话悬浮窗：收起后变为可拖拽贴边的电话胶囊（图标 + 实时计时，无人像小窗）。
 * 7. 干净通话记录与防上下文膨胀：挂断后仅写入 1 条微信风格通话气泡（含时长与一行概要），
 *    完整逐字记录收纳在 meta.callRecord.log 中（点击气泡查看与重播），绝不撑爆上下文。
 * ========================================================================== */
(function () {
  'use strict';

  var VERSION = '5.0';
  var DB_NAME = 'xiaqing-vn-assets';
  var DB_STORE = 'char_vn';
  var DB_VER = 1;
  var PREFS_KEY = 'xqvn_global_prefs_v3';
  var ACTIVE_CALL_DRAFT_KEY = 'xqcall_active_draft_v1';
  var STYLE_ID = 'xqvn-style';
  var OVERLAY_ID = 'xqvn-overlay';
  var TOGGLE_ID = 'xqvn-toggle-btn';

  /* -------------------- 统一风格 SVG 图标 -------------------- */
  var ICO = {
    phone: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    phoneFill: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56a.977.977 0 0 0-1.01.24l-1.57 1.97c-2.83-1.35-5.48-3.9-6.89-6.83l1.95-1.66c.27-.28.35-.67.24-1.02-.37-1.11-.56-2.3-.56-3.53 0-.54-.45-.99-.99-.99H4.19C3.65 3 3 3.24 3 3.99 3 13.28 10.73 21 20.01 21c.71 0 .99-.63.99-1.18v-3.45c0-.54-.45-.99-.99-.99z"/></svg>',
    hangup: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 0 1-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.996.996 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"/></svg>',
    video: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="2.5"/><path d="M16 10l5-3v10l-5-3z"/></svg>',
    videoOff: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 10l5-3v10l-5-3z"/><path d="M10.66 6H14a2 2 0 0 1 2 2v2.34"/><path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h1"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
    minimize: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
    volumeOn: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    volumeOff: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 10.5a7 7 0 0 0 14 0"/><line x1="12" y1="17.5" x2="12" y2="21"/><line x1="8.5" y1="21" x2="15.5" y2="21"/></svg>',
    keyboard: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M8 16h8"/></svg>',
    assets: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15.5l-4.8-4.8-4.7 4.7-2.5-2.4L3 19"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
    spark: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>'
  };

  /* -------------------- 全局偏好与状态 -------------------- */
  function loadPrefs() {
    var def = { autoTts: true, inputMode: 'voice' };
    try {
      var raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
      return Object.assign(def, raw || {});
    } catch (_) { return def; }
  }

  function savePrefs(p) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (_) {}
  }

  function defaultAssets() {
    return {
      vnName: '',
      enabled: false,
      sprites: [],
      spriteIdx: 0,
      bgs: [],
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
          hotspots: Array.isArray(sp.hotspots) ? sp.hotspots : []
        };
      });
      a.spriteIdx = Math.min(Math.max(0, Number(raw.spriteIdx) || 0), a.sprites.length - 1);
    } else if (raw.sprite) {
      a.sprites = [{
        id: 'sp_0', name: '默认立绘', dataUrl: raw.sprite,
        scale: Number(raw.scale) || 1.02, offsetX: 0,
        offsetY: isNaN(Number(raw.offsetY)) ? 20 : Number(raw.offsetY),
        fadeBottom: 0, bottomMist: 0, bindBgId: '', hotspots: []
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

  var state = {
    phase: 'idle',        // 'idle' | 'outgoing' | 'incoming' | 'connected'
    mode: 'video',        // 'video' | 'voice'
    dir: 'out',           // 'out' | 'in'
    minimized: false,
    cid: null,
    charObj: null,
    assets: defaultAssets(),
    prefs: loadPrefs(),
    connectedAt: 0,
    durationSec: 0,
    timerId: null,
    ringTimer: null,
    audioCtx: null,

    // 通话会话内的临时对话记录（不直接刷屏聊天记录）
    sessionTurns: [],     // [{ role: 'user'|'assistant', text, rawText, audioData?, ts }]
    pendingUser: [],      // 用户刚说完/发完、等待点击「回复」带给 AI 的条目
    busyLLM: false,
    inCallRequest: false,
    playingTts: false,
    idleSec: 0,
    idleNudgeCount: 0,
    abortCtrl: null,

    // 歌词字幕与语音播放队列
    prevLyric: '',
    currLyric: '',
    currSpeaker: '',
    currRawTts: '',
    speaking: false,
    playToken: 0,
    curAudio: null,
    curAudioUrl: '',
    curAudioDone: null,
    audioEl: null,
    busyIsAutoNudge: false,
    llmReqSeq: 0,
    ttsWarned: false,

    // 录音状态
    recording: false,
    recStream: null,
    recObj: null,
    recChunks: [],
    recStartAt: 0,

    // 防重复触发 AI 主动来电
    handledIncomingIds: {},
    incomingOpening: '',

    // 悬浮窗拖拽坐标
    pipX: null,
    pipY: null
  };

  var ui = {};

  /* -------------------- IndexedDB (xiaqing-vn-assets) -------------------- */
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

  /* -------------------- 原版「数据备份」大备份挂钩（100% 兼容旧备份） -------------------- */
  function installNativeBackupHook() {
    if (window.__xqvnBackupHooked) return;
    if (typeof window.PARTS === 'undefined' || !Array.isArray(window.PARTS)) return;
    window.__xqvnBackupHooked = true;

    if (!window.PARTS.some(function (p) { return p.id === 'vn'; })) {
      window.PARTS.push({
        id: 'vn',
        name: '语音/视频通话',
        stores: ['vnAssets'],
        local: [PREFS_KEY],
        hint: '各角色的立绘/动图、场景背景与通话偏好设置'
      });
    }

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

    if (typeof window.exportBlob === 'function') {
      var origExportBlob = window.exportBlob;
      window.exportBlob = async function (partIds, withKey, onStep, opts) {
        var list = Array.isArray(partIds) ? partIds : [];
        var wantVn = list.indexOf('vn') >= 0;
        var baseIds = list.filter(function (id) { return id !== 'vn'; });
        var r = await origExportBlob(baseIds, withKey, onStep, opts);
        if (!wantVn) return r;
        if (onStep) onStep('语音/视频通话');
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
        }
        if (state.phase !== 'idle' && state.cid) {
          state.assets = await loadCharVn(state.cid);
          renderStageVisuals();
        }
        return r;
      };
    }
  }

  /* -------------------- 工具函数 -------------------- */
  function notify(msg) {
    if (typeof window.toast === 'function') window.toast(msg);
  }

  function isVideoUrl(url) {
    return typeof url === 'string' && (/^data:video\//i.test(url) || /\.(mp4|webm|mov)(\?|$)/i.test(url));
  }

  function fmtTimer(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    var mm = (m < 10 ? '0' : '') + m;
    var rr = (r < 10 ? '0' : '') + r;
    return h > 0 ? (h + ':' + mm + ':' + rr) : (mm + ':' + rr);
  }

  function stripMetaXmlTags(text) {
    return String(text || '')
      .replace(/<\s*(?:状态|心声|朋友圈|status|thought|moment)[^>]*>[\s\S]*?<\/\s*(?:状态|心声|朋友圈|status|thought|moment)\s*>/gi, '')
      .replace(/<\s*(?:状态|心声|朋友圈)[^>]*>[^\n]*/gi, '')
      .trim();
  }

  function parseCallControlDirectives(raw) {
    var s = String(raw || '');
    var switchMode = '';
    if (/[\[［]\s*(?:切[到换]|转为|打开)视频(?:通话)?\s*[\]］]/.test(s)) switchMode = 'video';
    else if (/[\[［]\s*(?:切[到换]|转为|切回)语音(?:通话)?\s*[\]］]/.test(s)) switchMode = 'voice';
    var hangup = /[\[［]\s*(?:挂断(?:电话|通话)?|结束通话)\s*[\]］]/.test(s);
    return { switchMode: switchMode, hangup: hangup };
  }

  function applyCallModeSwitch(targetMode) {
    if (!targetMode || state.phase !== 'connected' || state.mode === targetMode) return;
    state.mode = targetMode;
    renderStageVisuals();
    notify(targetMode === 'video' ? '对方切到了视频通话' : '对方切到了语音通话');
  }

  function stripCallTags(text) {
    return stripMetaXmlTags(text)
      .replace(/[\[［]\s*(?:立绘|表情|场景|背景|语气)\s*[:：]\s*[^\]］]+[\]］]/g, '')
      .replace(/[\[［]\s*(?:发起(?:视频|语音)通话|通话回复|拒绝(?:通话|电话|来电|接听)?|拒接(?:通话|电话|来电)?|(?:切[到换]|转为|打开)视频(?:通话)?|(?:切[到换]|转为|切回)语音(?:通话)?|挂断(?:电话|通话|来电)?|结束通话)\s*[\]］]/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function extractToneInstruction(raw) {
    var m = String(raw || '').match(/[\[［]\s*语气\s*[:：]\s*([^\]］]+)[\]］]/);
    return m ? m[1].trim() : '';
  }

  function prepareTtsCall(rawLine, cfg, defaultIns) {
    var fmt = (cfg && cfg.format) || 'openai';
    var textForTts = stripCallTags(rawLine);
    if (fmt === 'elevenlabs') {
      return { text: textForTts, instructions: '' };
    }
    // OpenAI 兼容接口：保留 [叹气][轻笑] 等原版 TTS_TAGS 声音标签，并提取 [语气:xxx] 作为 instructions
    var ins = extractToneInstruction(rawLine) || defaultIns || '';
    return { text: textForTts, instructions: ins };
  }

  function cleanDisplayText(raw) {
    var t = stripCallTags(raw);
    if (typeof window.stripVoiceTags === 'function') t = window.stripVoiceTags(t);
    else t = t.replace(/[\[［][^\]］]+[\]］]/g, '');
    return t.replace(/\s{2,}/g, ' ').trim();
  }

  function visibleLen(s) {
    return cleanDisplayText(s).length;
  }

  function splitBySpacesPreservingTags(text) {
    // 保护方括号语气标签（如 [sighs] [soft laugh] [叹气]），避免标签内部空格被误切
    var tags = [];
    var safe = String(text || '').replace(/[\[［][^\]］]+[\]］]/g, function (m) {
      tags.push(m);
      return '__XQTAG' + (tags.length - 1) + '__';
    });
    var tokens = safe.split(/\s+/).filter(Boolean).map(function (tok) {
      return tok.replace(/__XQTAG(\d+)__/g, function (_, idx) { return tags[Number(idx)] || ''; });
    });
    // 把只含标签的 token 粘到相邻短语上，避免出现纯标签空行
    var merged = [];
    for (var i = 0; i < tokens.length; i++) {
      var cur = tokens[i];
      if (!visibleLen(cur)) {
        if (i + 1 < tokens.length) {
          tokens[i + 1] = cur + ' ' + tokens[i + 1];
        } else if (merged.length) {
          merged[merged.length - 1] += ' ' + cur;
        }
      } else {
        merged.push(cur);
      }
    }
    return merged;
  }

  function hardSliceLyric(text, maxVis) {
    // 极端兜底：既没换行、没标点、也没空格的超长段，按可见字数硬切
    var out = [];
    var buf = '';
    var vis = 0;
    var i = 0;
    while (i < text.length) {
      if (text[i] === '[' || text[i] === '［') {
        var end = text.indexOf(text[i] === '[' ? ']' : '］', i + 1);
        if (end > i) {
          buf += text.slice(i, end + 1);
          i = end + 1;
          continue;
        }
      }
      buf += text[i];
      vis++;
      i++;
      if (vis >= maxVis) {
        out.push(buf.trim());
        buf = '';
        vis = 0;
      }
    }
    if (buf.trim()) {
      if (!visibleLen(buf) && out.length) out[out.length - 1] += buf;
      else out.push(buf.trim());
    }
    return out;
  }

  function packUnitsIntoLyrics(units, joiner, softMax, hardMax) {
    var out = [];
    var buf = '';
    units.forEach(function (u) {
      u = String(u || '').trim();
      if (!u) return;
      var uVis = visibleLen(u);
      if (uVis > hardMax) {
        if (buf.trim()) { out.push(buf.trim()); buf = ''; }
        hardSliceLyric(u, softMax).forEach(function (piece) { out.push(piece); });
        return;
      }
      if (!buf) {
        buf = u;
        return;
      }
      var candidate = buf + joiner + u;
      if (visibleLen(candidate) <= softMax) {
        buf = candidate;
      } else {
        out.push(buf.trim());
        buf = u;
      }
    });
    if (buf.trim()) out.push(buf.trim());
    return out;
  }

  function splitSentences(raw) {
    var cleaned = stripCallTags(raw);
    if (!cleaned) return [];
    var SOFT_MAX = 20; // 每条歌词字幕控制在 20 字左右（1~2 行），绝不挡头像
    var HARD_MAX = 26;
    var parts = cleaned
      .split(/\n+/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
    var out = [];
    parts.forEach(function (line) {
      if (visibleLen(line) <= HARD_MAX) {
        out.push(line);
        return;
      }
      // 1) 先按句末标点切
      var sentChunks = line.match(/[^。！？!?…]+[。！？!?…]*/g) || [line];
      var refined = [];
      sentChunks.forEach(function (seg) {
        seg = seg.trim();
        if (!seg) return;
        if (visibleLen(seg) <= HARD_MAX) {
          refined.push(seg);
          return;
        }
        // 2) 再按逗号/分号切
        var commaChunks = seg.match(/[^，,；;]+[，,；;]*/g) || [seg];
        if (commaChunks.length > 1) {
          packUnitsIntoLyrics(commaChunks, '', SOFT_MAX, HARD_MAX).forEach(function (x) {
            if (visibleLen(x) <= HARD_MAX) refined.push(x);
            else packUnitsIntoLyrics(splitBySpacesPreservingTags(x), ' ', SOFT_MAX, HARD_MAX).forEach(function (y) { refined.push(y); });
          });
          return;
        }
        // 3) 支持无标点纯空格断句（如“算得真精啊 吴旦 原来不是嫌我话多 ...”）
        var spaceTokens = splitBySpacesPreservingTags(seg);
        if (spaceTokens.length > 1) {
          packUnitsIntoLyrics(spaceTokens, ' ', SOFT_MAX, HARD_MAX).forEach(function (y) { refined.push(y); });
        } else {
          hardSliceLyric(seg, SOFT_MAX).forEach(function (y) { refined.push(y); });
        }
      });
      // 如果多个极短句末分片合并后仍不超过 SOFT_MAX，轻度合一下避免太碎
      packUnitsIntoLyrics(refined, ' ', SOFT_MAX, HARD_MAX).forEach(function (x) { out.push(x); });
    });
    return out.filter(function (s) { return visibleLen(s) > 0; });
  }

  function parseAssetDirectives(raw) {
    var res = { sprite: '', bg: '' };
    var str = String(raw || '');
    var spRe = /[\[［]\s*(?:立绘|表情)\s*[:：]\s*([^\]］]+)[\]］]/g;
    var bgRe = /[\[［]\s*(?:场景|背景)\s*[:：]\s*([^\]］]+)[\]］]/g;
    var m;
    while ((m = spRe.exec(str)) !== null) res.sprite = m[1].trim();
    while ((m = bgRe.exec(str)) !== null) res.bg = m[1].trim();
    return res;
  }

  function matchAssetByName(list, target) {
    if (!target || !Array.isArray(list) || !list.length) return -1;
    var t = target.trim().toLowerCase();
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].name || '').trim().toLowerCase() === t) return i;
    }
    for (var j = 0; j < list.length; j++) {
      var nm = String(list[j].name || '').trim().toLowerCase();
      if (nm && (nm.indexOf(t) >= 0 || t.indexOf(nm) >= 0)) return j;
    }
    return -1;
  }

  function detectIncomingTag(text) {
    var s = String(text || '');
    if (/[\[［]\s*发起视频通话\s*[\]］]/.test(s)) return 'video';
    if (/[\[［]\s*发起语音通话\s*[\]］]/.test(s)) return 'voice';
    return null;
  }

  function detectRejectTag(text) {
    return /[\[［]\s*(?:拒绝(?:通话|电话|来电|接听)?|拒接(?:通话|电话|来电)?|挂断来电)\s*[\]］]/.test(String(text || ''));
  }

  function smartClip(text, maxLen) {
    var s = String(text || '').trim();
    if (s.length <= maxLen) return s;
    var cut = s.slice(0, maxLen);
    var p = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('！'), cut.lastIndexOf('？'), cut.lastIndexOf('，'), cut.lastIndexOf(' '));
    if (p >= Math.floor(maxLen * 0.5)) return cut.slice(0, p).replace(/[，、\s]+$/, '') + '…';
    return cut.slice(0, maxLen - 1) + '…';
  }

  function buildLocalSummary(turns) {
    if (!turns || !turns.length) return '简短通话';
    var items = [];
    for (var i = 0; i < turns.length; i++) {
      var t = cleanDisplayText(turns[i].text || turns[i].rawText || '').replace(/\s+/g, ' ').trim();
      if (t && !/^🎤/.test(t)) {
        var who = turns[i].role === 'user' ? '我' : '对方';
        items.push(who + '：' + smartClip(t, 42));
      }
    }
    if (!items.length) return '聊了几句语音';
    var picked;
    if (items.length <= 6) {
      picked = items;
    } else {
      picked = [];
      for (var k = 0; k < 6; k++) {
        var idx = Math.round(k * (items.length - 1) / 5);
        picked.push(items[idx]);
      }
    }
    var joined = picked.join(' / ');
    if (joined.length > 280) joined = smartClip(joined, 280);
    return joined;
  }

  function extractCallDictation(raw) {
    if (typeof window.extractDictation === 'function') {
      try { return window.extractDictation(raw); } catch (_) {}
    }
    var t = String(raw || ''), texts = [], re = /<听写>([\s\S]*?)<\/听写>/g, m;
    while ((m = re.exec(t))) texts.push(m[1].trim());
    var reply = t.replace(re, '').replace(/^\s+/, '');
    return { texts: texts, reply: reply };
  }

  var HANDLED_INCOMING_KEY = 'xqcall_handled_incoming_v1';
  function loadHandledIncomingSet() {
    var map = {};
    try {
      var arr = JSON.parse(localStorage.getItem(HANDLED_INCOMING_KEY) || '[]');
      if (Array.isArray(arr)) arr.forEach(function (id) { if (id) map[id] = true; });
    } catch (_) {}
    return map;
  }
  function isIncomingHandled(id) {
    if (!id) return true;
    if (state.handledIncomingIds[id]) return true;
    var persisted = loadHandledIncomingSet();
    if (persisted[id]) { state.handledIncomingIds[id] = true; return true; }
    return false;
  }
  function markIncomingHandled(id) {
    if (!id) return;
    state.handledIncomingIds[id] = true;
    try {
      var arr = JSON.parse(localStorage.getItem(HANDLED_INCOMING_KEY) || '[]');
      if (!Array.isArray(arr)) arr = [];
      if (arr.indexOf(id) === -1) {
        arr.push(id);
        if (arr.length > 200) arr = arr.slice(-200);
        localStorage.setItem(HANDLED_INCOMING_KEY, JSON.stringify(arr));
      }
    } catch (_) {}
  }

  /* -------------------- WebAudio 铃声（呼叫/来电） -------------------- */
  function ensureAudioCtx() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!state.audioCtx) state.audioCtx = new AC();
      if (state.audioCtx.state === 'suspended') state.audioCtx.resume();
      return state.audioCtx;
    } catch (_) { return null; }
  }

  function playToneOnce(freqA, freqB, durSec, vol) {
    var ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      var now = ctx.currentTime;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(vol || 0.06, now + 0.03);
      g.gain.setValueAtTime(vol || 0.06, now + Math.max(0.04, durSec - 0.06));
      g.gain.exponentialRampToValueAtTime(0.001, now + durSec);
      g.connect(ctx.destination);

      var o1 = ctx.createOscillator();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(freqA, now);
      o1.connect(g);
      o1.start(now);
      o1.stop(now + durSec + 0.02);

      if (freqB) {
        var o2 = ctx.createOscillator();
        o2.type = 'sine';
        o2.frequency.setValueAtTime(freqB, now);
        o2.connect(g);
        o2.start(now);
        o2.stop(now + durSec + 0.02);
      }
    } catch (_) {}
  }

  function startRingtone(kind) {
    stopRingtone();
    var pulse = function () {
      if (kind === 'incoming') {
        playToneOnce(523.25, 659.25, 0.28, 0.07);
        setTimeout(function () {
          if (state.phase === 'incoming') playToneOnce(659.25, 783.99, 0.34, 0.07);
        }, 320);
      } else {
        playToneOnce(440, 480, 0.65, 0.045);
      }
    };
    pulse();
    state.ringTimer = setInterval(pulse, kind === 'incoming' ? 2200 : 2600);
  }

  function stopRingtone() {
    if (state.ringTimer) {
      clearInterval(state.ringTimer);
      state.ringTimer = null;
    }
  }

  function playHangupBeep() {
    playToneOnce(380, 0, 0.14, 0.05);
    setTimeout(function () { playToneOnce(280, 0, 0.18, 0.05); }, 150);
  }

  /* -------------------- 注入样式 -------------------- */
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var css = [
      /* 顶栏电话图标按钮 */
      '#' + TOGGLE_ID + '{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border:none;background:transparent;color:inherit;border-radius:50%;cursor:pointer;position:relative;transition:transform .15s,color .2s;}',
      '#' + TOGGLE_ID + ':active{transform:scale(.9);}',
      '#' + TOGGLE_ID + '.in-call{color:#07c160;}',
      '#' + TOGGLE_ID + '.in-call::after{content:"";position:absolute;top:5px;right:5px;width:7px;height:7px;border-radius:50%;background:#07c160;box-shadow:0 0 0 2px rgba(7,193,96,.28);}',

      /* 微信风格通话记录气泡（在原版 #msgs 内） */
      '.xqcall-bubble{display:inline-flex;align-items:center;gap:8px;cursor:pointer;user-select:none;padding:2px 2px;}',
      '.xqcall-bubble-ico{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;opacity:.92;flex-shrink:0;}',
      '.xqcall-bubble-txt{font-size:14.5px;font-weight:500;letter-spacing:.2px;}',
      '.xqcall-bubble-sub{font-size:11px;opacity:.58;margin-left:2px;}',

      /* 全屏通话容器 */
      '#' + OVERLAY_ID + '{position:fixed;inset:0;z-index:9600;display:none;flex-direction:column;background:#0d1016;color:#fff;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Helvetica Neue",sans-serif;user-select:none;-webkit-user-select:none;}',
      '#' + OVERLAY_ID + '.show{display:flex;animation:xqcallFadeIn .22s ease-out;}',
      '@keyframes xqcallFadeIn{from{opacity:0;transform:scale(.98);}to{opacity:1;transform:scale(1);}}',

      /* 背景层与立绘层 */
      '.xqcall-bg-layer{position:absolute;top:0;left:0;right:0;height:var(--xqcall-vh,100vh);z-index:1;overflow:hidden;background:radial-gradient(circle at 50% 28%,#273247 0%,#0f131b 75%);}',
      '.xqcall-bg-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:opacity .45s ease,transform .5s ease;}',
      '.xqcall-bg-blur{position:absolute;inset:-24px;width:calc(100% + 48px);height:calc(100% + 48px);object-fit:cover;filter:blur(34px) brightness(.44) saturate(1.15);transform:scale(1.06);}',
      '.xqcall-bg-vignette{position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,10,16,.52) 0%,rgba(8,10,16,.06) 28%,rgba(8,10,16,.08) 62%,rgba(8,10,16,.72) 100%);pointer-events:none;}',

      '.xqcall-stage{position:absolute;top:0;left:0;right:0;height:var(--xqcall-vh,100vh);z-index:2;display:flex;align-items:flex-end;justify-content:center;pointer-events:none;overflow:hidden;}',
      '.xqcall-sprite-wrap{position:relative;display:flex;align-items:flex-end;justify-content:center;width:100%;height:100%;transition:opacity .35s ease;}',
      '.xqcall-sprite-media{max-height:calc(var(--xqcall-vh,100vh) * 0.88);max-width:96vw;object-fit:contain;transform-origin:bottom center;transition:transform .35s cubic-bezier(.2,.8,.2,1),filter .3s ease;animation:xqcallBreathe 5.2s ease-in-out infinite;-webkit-mask-image:linear-gradient(to bottom,#000 0%,#000 76%,transparent 100%);mask-image:linear-gradient(to bottom,#000 0%,#000 76%,transparent 100%);}',
      '.xqcall-sprite-media.speaking{filter:drop-shadow(0 0 18px rgba(255,255,255,.18));}',
      '@keyframes xqcallBreathe{0%,100%{margin-bottom:0px;}50%{margin-bottom:4px;}}',

      /* 语音通话中心头像 + 声波脉冲 */
      '.xqcall-voice-center{position:absolute;inset:0;z-index:3;display:none;flex-direction:column;align-items:center;justify-content:center;padding-bottom:24vh;pointer-events:none;}',
      '.xqcall-voice-center.show{display:flex;}',
      '.xqcall-avatar-ring{position:relative;width:124px;height:124px;border-radius:50%;display:flex;align-items:center;justify-content:center;}',
      '.xqcall-avatar-ring::before,.xqcall-avatar-ring::after{content:"";position:absolute;inset:-6px;border-radius:50%;border:1.5px solid rgba(255,255,255,.28);opacity:0;pointer-events:none;}',
      '.xqcall-avatar-ring.pulsing::before{animation:xqcallPulse 2s ease-out infinite;}',
      '.xqcall-avatar-ring.pulsing::after{animation:xqcallPulse 2s ease-out 1s infinite;}',
      '@keyframes xqcallPulse{0%{transform:scale(.95);opacity:.65;}100%{transform:scale(1.55);opacity:0;}}',
      '.xqcall-avatar-img{width:116px;height:116px;border-radius:50%;object-fit:cover;box-shadow:0 12px 36px rgba(0,0,0,.45);border:2.5px solid rgba(255,255,255,.22);background:#252c3b;display:flex;align-items:center;justify-content:center;font-size:40px;font-weight:600;color:#fff;overflow:hidden;}',
      '.xqcall-voice-name{margin-top:18px;font-size:21px;font-weight:600;letter-spacing:.5px;text-shadow:0 2px 10px rgba(0,0,0,.55);}',
      '.xqcall-voice-sub{margin-top:6px;font-size:13px;color:rgba(255,255,255,.72);text-shadow:0 1px 6px rgba(0,0,0,.5);}',

      /* 顶部悬浮状态栏 */
      '.xqcall-top{position:relative;z-index:10;display:flex;align-items:center;justify-content:space-between;padding:calc(env(safe-area-inset-top,14px) + 12px) 16px 10px;}',
      '.xqcall-top-btn{width:40px;height:40px;border-radius:50%;border:none;background:rgba(255,255,255,.14);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background .18s,transform .14s;}',
      '.xqcall-top-btn:active{transform:scale(.9);background:rgba(255,255,255,.24);}',
      '.xqcall-top-btn.muted{background:rgba(255,86,86,.28);color:#ffd2d2;}',
      '.xqcall-top-mid{display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none;}',
      '.xqcall-top-name{font-size:15.5px;font-weight:600;text-shadow:0 1px 8px rgba(0,0,0,.6);}',
      '.xqcall-top-timer{font-size:12.5px;font-variant-numeric:tabular-nums;color:rgba(255,255,255,.82);text-shadow:0 1px 6px rgba(0,0,0,.6);}',

      /* 无框可滑动歌词字幕区（顶部羽化渐隐、无背景方框，固定在下半区绝不遮挡头像） */
      '.xqcall-lyrics{position:relative;z-index:9;margin-top:auto;padding:0 22px 12px;height:132px;max-height:132px;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain;pointer-events:auto;scrollbar-width:none;-webkit-mask-image:linear-gradient(to bottom,transparent 0%,#000 22%,#000 100%);mask-image:linear-gradient(to bottom,transparent 0%,#000 22%,#000 100%);}',
      '.xqcall-lyrics::-webkit-scrollbar{display:none;}',
      '.xqcall-lyric-list{min-height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;text-align:center;gap:6px;padding-top:26px;padding-bottom:4px;box-sizing:border-box;}',
      '.xqcall-lyric-item{font-size:13.5px;font-weight:400;line-height:1.48;color:rgba(255,255,255,.46);text-shadow:0 1px 4px rgba(0,0,0,.85),0 0 12px rgba(0,0,0,.65);max-width:94%;word-break:break-word;transition:color .3s ease,font-size .28s ease,opacity .3s ease;cursor:pointer;}',
      '.xqcall-lyric-item.curr{font-size:16.5px;font-weight:500;line-height:1.5;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.95),0 2px 12px rgba(0,0,0,.85),0 0 22px rgba(0,0,0,.65);animation:xqLyricIn .34s cubic-bezier(.22,1,.36,1);}',
      '.xqcall-lyric-item.user-line{color:rgba(231,249,238,.52);}',
      '.xqcall-lyric-item.curr.user-line{color:#e7f9ee;}',
      '.xqcall-lyric-speaker{display:none !important;}',
      '@keyframes xqLyricIn{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}',

      /* 底部交互区：语音说话 / 打字 + 回复按钮 + 微信式圆按钮行 */
      '.xqcall-dock{position:relative;z-index:10;padding:8px 16px calc(env(safe-area-inset-bottom,16px) + 16px);display:flex;flex-direction:column;gap:14px;}',
      '.xqcall-input-row{display:flex;align-items:center;gap:8px;width:100%;max-width:100%;box-sizing:border-box;}',
      '.xqcall-mode-sw{width:42px;height:42px;border-radius:50%;border:none;background:rgba(255,255,255,.15);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;}',
      '.xqcall-mic-btn{flex:1;height:42px;border-radius:22px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.14);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:#fff;font-size:14.5px;font-weight:500;display:flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;transition:background .15s,transform .12s;}',
      '.xqcall-mic-btn.rec{background:rgba(7,193,96,.85);border-color:#07c160;transform:scale(.98);}',
      '.xqcall-text-wrap{flex:1 1 0;min-width:0;overflow:hidden;display:none;align-items:center;gap:6px;height:42px;border-radius:22px;border:1px solid rgba(255,255,255,.22);background:rgba(18,22,30,.52);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);padding:0 6px 0 12px;box-sizing:border-box;}',
      '.xqcall-text-wrap.show{display:flex;}',
      '.xqcall-text-in{flex:1 1 0;width:0;min-width:0;border:none;background:transparent;color:#fff;font-size:14.5px;outline:none;}',
      '.xqcall-text-in::placeholder{color:rgba(255,255,255,.5);}',
      '.xqcall-send-btn{width:32px;height:32px;border-radius:50%;border:none;background:rgba(255,255,255,.18);color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;}',
      '.xqcall-reply-btn{height:42px;padding:0 15px;border-radius:22px;border:none;background:#07c160;color:#fff;font-size:14px;font-weight:600;display:inline-flex;align-items:center;gap:5px;cursor:pointer;flex-shrink:0;box-shadow:0 4px 14px rgba(7,193,96,.35);transition:opacity .15s,transform .12s;}',
      '.xqcall-reply-btn:active{transform:scale(.95);}',
      '.xqcall-reply-btn.busy{opacity:.65;pointer-events:none;}',

      '.xqcall-ctrl-row{display:flex;align-items:center;justify-content:space-around;padding:2px 6px;}',
      '#' + OVERLAY_ID + '.kb-open .xqcall-ctrl-row{display:none;}',
      '#' + OVERLAY_ID + '.kb-open .xqcall-dock{padding-bottom:10px;}',
      '.xqcall-ctrl-item{display:flex;flex-direction:column;align-items:center;gap:6px;}',
      '.xqcall-ctrl-btn{width:54px;height:54px;border-radius:50%;border:none;background:rgba(255,255,255,.15);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .14s,background .18s;}',
      '.xqcall-ctrl-btn:active{transform:scale(.92);}',
      '.xqcall-ctrl-btn.hangup{width:60px;height:60px;background:#fa5151;box-shadow:0 6px 20px rgba(250,81,81,.45);}',
      '.xqcall-ctrl-btn.accept{width:60px;height:60px;background:#07c160;box-shadow:0 6px 20px rgba(7,193,96,.45);}',
      '.xqcall-ctrl-btn.active-on{background:#fff;color:#111;}',
      '.xqcall-ctrl-lbl{font-size:11.5px;color:rgba(255,255,255,.76);text-shadow:0 1px 4px rgba(0,0,0,.6);}',

      /* 微信风格双形态悬浮窗：语音=圆角矩形(上图标下时间)，视频=实时立绘画面小窗 */
      '#xqcall-pip{position:fixed;right:14px;top:110px;z-index:9650;display:none;cursor:pointer;touch-action:none;user-select:none;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;overflow:hidden;box-shadow:0 8px 26px rgba(0,0,0,.26),0 0 0 1px rgba(0,0,0,.06);}',
      '#xqcall-pip.show{display:flex;}',
      '#xqcall-pip.pip-voice{width:68px;height:70px;border-radius:16px;background:rgba(255,255,255,.96);color:#07c160;flex-direction:column;align-items:center;justify-content:center;gap:4px;}',
      '#xqcall-pip.pip-voice .pip-stage{display:none;}',
      '#xqcall-pip.pip-voice .pip-ico{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;color:#07c160;}',
      '#xqcall-pip.pip-voice .pip-time{font-size:12.5px;font-weight:600;font-variant-numeric:tabular-nums;color:#07c160;line-height:1;}',
      '#xqcall-pip.pip-voice .pip-dot{position:absolute;top:7px;right:7px;width:6px;height:6px;border-radius:50%;background:#07c160;opacity:0;}',
      '#xqcall-pip.pip-video{width:96px;height:142px;border-radius:16px;background:#121620;color:#fff;flex-direction:column;align-items:center;justify-content:flex-end;}',
      '#xqcall-pip.pip-video .pip-ico{display:none;}',
      '#xqcall-pip.pip-video .pip-stage{position:absolute;inset:0;overflow:hidden;background:radial-gradient(circle at 50% 30%,#273247,#10141c);}',
      '#xqcall-pip.pip-video .pip-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(.82);}',
      '#xqcall-pip.pip-video .pip-sp{position:absolute;left:50%;bottom:0;max-height:88%;max-width:96%;object-fit:contain;transform-origin:bottom center;}',
      '#xqcall-pip.pip-video .pip-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.05) 50%,rgba(0,0,0,.72) 100%);pointer-events:none;}',
      '#xqcall-pip.pip-video .pip-time{position:relative;z-index:2;font-size:11.5px;font-weight:600;font-variant-numeric:tabular-nums;color:#fff;margin-bottom:7px;text-shadow:0 1px 4px rgba(0,0,0,.85);}',
      '#xqcall-pip.pip-video .pip-dot{position:absolute;top:7px;right:7px;z-index:3;width:7px;height:7px;border-radius:50%;background:#07c160;box-shadow:0 0 0 2px rgba(7,193,96,.35);opacity:.85;}',
      '#xqcall-pip.speaking .pip-dot{opacity:1;animation:xqPipBlink 1s infinite;}',
      '@keyframes xqPipBlink{0%,100%{opacity:.25;}50%{opacity:1;}}',

      /* 底部弹窗（通话入口菜单 / 立绘场景管理 / 通话记录查看） */
      '.xqcall-sheet-mask{position:fixed;inset:0;z-index:9700;background:rgba(0,0,0,.48);display:none;align-items:flex-end;justify-content:center;backdrop-filter:blur(4px);}',
      '.xqcall-sheet-mask.show{display:flex;}',
      '.xqcall-sheet{width:100%;max-width:520px;max-height:82vh;background:#fff;color:#1b1e24;border-radius:22px 22px 0 0;padding:16px 16px calc(env(safe-area-inset-bottom,16px) + 14px);display:flex;flex-direction:column;gap:10px;overflow:hidden;box-shadow:0 -8px 30px rgba(0,0,0,.18);}',
      '.xqcall-sheet-hd{display:flex;align-items:center;justify-content:space-between;padding:2px 4px 6px;}',
      '.xqcall-sheet-title{font-size:16px;font-weight:600;}',
      '.xqcall-sheet-close{width:32px;height:32px;border-radius:50%;border:none;background:#f2f3f5;color:#555;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;}',
      '.xqcall-menu-btn{width:100%;padding:14px 16px;border-radius:14px;border:none;background:#f5f6f8;color:#1b1e24;font-size:15px;font-weight:500;display:flex;align-items:center;gap:12px;cursor:pointer;text-align:left;}',
      '.xqcall-menu-btn:active{background:#e9ecf0;}',
      '.xqcall-menu-btn .sub{font-size:12px;color:#888;font-weight:400;margin-top:2px;}',
      '.xqcall-menu-ico{width:38px;height:38px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}',
      '.xqcall-menu-ico.green{background:#e7f9ee;color:#07c160;}',
      '.xqcall-menu-ico.blue{background:#eaf3ff;color:#2b7cff;}',
      '.xqcall-menu-ico.gray{background:#eceef2;color:#555;}',

      /* 素材管理（仅立绘与场景） */
      '.xqcall-tabs{display:flex;gap:8px;margin-bottom:4px;}',
      '.xqcall-tab{flex:1;padding:9px;border-radius:11px;border:none;background:#f2f3f5;color:#666;font-size:14px;font-weight:600;cursor:pointer;}',
      '.xqcall-tab.on{background:#1b1e24;color:#fff;}',
      '.xqcall-asset-body{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding-right:2px;}',
      '.xqcall-asset-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;}',
      '.xqcall-asset-card{position:relative;border-radius:12px;overflow:hidden;background:#f2f3f5;border:2px solid transparent;cursor:pointer;aspect-ratio:3/4;display:flex;flex-direction:column;}',
      '.xqcall-asset-card.on{border-color:#07c160;}',
      '.xqcall-asset-card img,.xqcall-asset-card video{width:100%;height:100%;object-fit:cover;}',
      '.xqcall-asset-nm{position:absolute;left:0;right:0;bottom:0;padding:4px 6px;background:linear-gradient(transparent,rgba(0,0,0,.72));color:#fff;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.xqcall-asset-del{position:absolute;top:5px;right:5px;width:24px;height:24px;border-radius:50%;border:none;background:rgba(0,0,0,.55);color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;}',
      '.xqcall-prop-box{background:#f5f6f8;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:13px;}',
      '.xqcall-prop-row{display:flex;align-items:center;gap:8px;}',
      '.xqcall-prop-row label{width:60px;color:#666;flex-shrink:0;}',
      '.xqcall-prop-row input[type="text"]{flex:1;padding:7px 10px;border-radius:9px;border:1px solid #dcdfe6;background:#fff;font-size:13.5px;}',
      '.xqcall-prop-row input[type="range"]{flex:1;}',
      '.xqcall-upload-btn{width:100%;padding:11px;border-radius:12px;border:1.5px dashed #c5cbd6;background:#fafbfc;color:#333;font-size:14px;font-weight:500;cursor:pointer;}',

      /* 通话记录详情抽屉 */
      '.xqcall-log-list{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding:4px 2px;}',
      '.xqcall-log-row{display:flex;flex-direction:column;gap:3px;padding:10px 12px;border-radius:12px;background:#f6f7f9;}',
      '.xqcall-log-row.me{background:#e9f8ef;}',
      '.xqcall-log-top{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#777;}',
      '.xqcall-log-txt{font-size:14px;line-height:1.5;color:#1b1e24;word-break:break-word;}',
      '.xqcall-log-play{border:none;background:rgba(7,193,96,.14);color:#07c160;border-radius:14px;padding:3px 9px;font-size:11.5px;display:inline-flex;align-items:center;gap:4px;cursor:pointer;}'
    ].join('');
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* -------------------- 构建 DOM -------------------- */
  function buildDom() {
    if (document.getElementById(OVERLAY_ID)) return;

    // 1. 全屏通话 Overlay（保持 id="xqvn-overlay" 兼容扩展中心检测）
    var ov = document.createElement('div');
    ov.id = OVERLAY_ID;
    ov.innerHTML = [
      '<div class="xqcall-bg-layer" id="xqcall-bg-layer">',
      '  <img class="xqcall-bg-img" id="xqcall-bg-img" style="display:none" alt="">',
      '  <img class="xqcall-bg-blur" id="xqcall-bg-blur" style="display:none" alt="">',
      '  <div class="xqcall-bg-vignette"></div>',
      '</div>',
      '<div class="xqcall-stage" id="xqcall-stage">',
      '  <div class="xqcall-sprite-wrap" id="xqcall-sprite-wrap"></div>',
      '</div>',
      '<div class="xqcall-voice-center" id="xqcall-voice-center">',
      '  <div class="xqcall-avatar-ring" id="xqcall-avatar-ring">',
      '    <div class="xqcall-avatar-img" id="xqcall-avatar-box"></div>',
      '  </div>',
      '  <div class="xqcall-voice-name" id="xqcall-voice-name"></div>',
      '  <div class="xqcall-voice-sub" id="xqcall-voice-sub"></div>',
      '</div>',
      '<div class="xqcall-top">',
      '  <button type="button" class="xqcall-top-btn" id="xqcall-min-btn" title="收起为悬浮窗">' + ICO.minimize + '</button>',
      '  <div class="xqcall-top-mid">',
      '    <div class="xqcall-top-name" id="xqcall-top-name"></div>',
      '    <div class="xqcall-top-timer" id="xqcall-top-timer">00:00</div>',
      '  </div>',
      '  <button type="button" class="xqcall-top-btn" id="xqcall-tts-btn" title="自动语音播报开关">' + ICO.volumeOn + '</button>',
      '</div>',
      '<div class="xqcall-lyrics" id="xqcall-lyrics">',
      '  <div class="xqcall-lyric-list" id="xqcall-lyric-list"></div>',
      '</div>',
      '<div class="xqcall-dock" id="xqcall-dock">',
      '  <div class="xqcall-input-row" id="xqcall-input-row">',
      '    <button type="button" class="xqcall-mode-sw" id="xqcall-input-sw" title="切换语音/打字">' + ICO.keyboard + '</button>',
      '    <button type="button" class="xqcall-mic-btn" id="xqcall-mic-btn">' + ICO.mic + '<span id="xqcall-mic-lbl">点击说话</span></button>',
      '    <div class="xqcall-text-wrap" id="xqcall-text-wrap">',
      '      <input type="text" class="xqcall-text-in" id="xqcall-text-in" placeholder="说点什么…">',
      '      <button type="button" class="xqcall-send-btn" id="xqcall-send-btn" title="放入待发送">' + ICO.send + '</button>',
      '    </div>',
      '    <button type="button" class="xqcall-reply-btn" id="xqcall-reply-btn">' + ICO.spark + '<span id="xqcall-reply-lbl">回复</span></button>',
      '  </div>',
      '  <div class="xqcall-ctrl-row" id="xqcall-ctrl-row"></div>',
      '</div>'
    ].join('');
    document.body.appendChild(ov);

    // 2. 微信风格双形态悬浮窗（视频=立绘小窗，语音=圆角矩形上图标下时间）
    var pip = document.createElement('div');
    pip.id = 'xqcall-pip';
    pip.className = 'pip-voice';
    pip.innerHTML = [
      '<div class="pip-stage" id="xqcall-pip-stage">',
      '  <img class="pip-bg" id="xqcall-pip-bg" style="display:none" alt="">',
      '  <div id="xqcall-pip-sp-wrap"></div>',
      '  <div class="pip-shade"></div>',
      '</div>',
      '<span class="pip-ico">' + ICO.phoneFill + '</span>',
      '<span class="pip-time" id="xqcall-pip-time">00:00</span>',
      '<span class="pip-dot"></span>'
    ].join('');
    document.body.appendChild(pip);

    // 3. 通用底部弹层（入口菜单 / 素材管理 / 通话记录）
    var mask = document.createElement('div');
    mask.className = 'xqcall-sheet-mask';
    mask.id = 'xqcall-sheet-mask';
    mask.innerHTML = '<div class="xqcall-sheet" id="xqcall-sheet"></div>';
    document.body.appendChild(mask);

    ui = {
      ov: ov,
      bgImg: document.getElementById('xqcall-bg-img'),
      bgBlur: document.getElementById('xqcall-bg-blur'),
      stage: document.getElementById('xqcall-stage'),
      spriteWrap: document.getElementById('xqcall-sprite-wrap'),
      voiceCenter: document.getElementById('xqcall-voice-center'),
      avatarRing: document.getElementById('xqcall-avatar-ring'),
      avatarBox: document.getElementById('xqcall-avatar-box'),
      voiceName: document.getElementById('xqcall-voice-name'),
      voiceSub: document.getElementById('xqcall-voice-sub'),
      minBtn: document.getElementById('xqcall-min-btn'),
      topName: document.getElementById('xqcall-top-name'),
      topTimer: document.getElementById('xqcall-top-timer'),
      ttsBtn: document.getElementById('xqcall-tts-btn'),
      lyricsBox: document.getElementById('xqcall-lyrics'),
      lyricList: document.getElementById('xqcall-lyric-list'),
      inputRow: document.getElementById('xqcall-input-row'),
      inputSw: document.getElementById('xqcall-input-sw'),
      micBtn: document.getElementById('xqcall-mic-btn'),
      micLbl: document.getElementById('xqcall-mic-lbl'),
      textWrap: document.getElementById('xqcall-text-wrap'),
      textIn: document.getElementById('xqcall-text-in'),
      sendBtn: document.getElementById('xqcall-send-btn'),
      replyBtn: document.getElementById('xqcall-reply-btn'),
      replyLbl: document.getElementById('xqcall-reply-lbl'),
      ctrlRow: document.getElementById('xqcall-ctrl-row'),
      pip: pip,
      pipBg: document.getElementById('xqcall-pip-bg'),
      pipSpWrap: document.getElementById('xqcall-pip-sp-wrap'),
      pipTime: document.getElementById('xqcall-pip-time'),
      sheetMask: mask,
      sheet: document.getElementById('xqcall-sheet')
    };

    bindUiEvents();
  }

  /* -------------------- 事件绑定 -------------------- */
  function bindUiEvents() {
    ui.minBtn.onclick = function () { minimizeCall(); };

    ui.ttsBtn.onclick = function () {
      state.prefs.autoTts = !state.prefs.autoTts;
      savePrefs(state.prefs);
      updateTtsButton();
      if (!state.prefs.autoTts) muteCurrentAudioOnly();
      notify(state.prefs.autoTts ? '已开启自动语音念白' : '已静音（仅显示字幕，省额度）');
    };

    state.lyricUserScrolled = false;
    state.lyricAutoScrollUntil = 0;
    var markUserTouch = function () { state.lyricAutoScrollUntil = 0; };
    ui.lyricsBox.addEventListener('touchstart', markUserTouch, { passive: true });
    ui.lyricsBox.addEventListener('wheel', markUserTouch, { passive: true });
    ui.lyricsBox.addEventListener('scroll', function () {
      if (Date.now() < (state.lyricAutoScrollUntil || 0)) return;
      var gap = ui.lyricsBox.scrollHeight - ui.lyricsBox.scrollTop - ui.lyricsBox.clientHeight;
      state.lyricUserScrolled = gap > 26;
    }, { passive: true });

    var lyricTouchY = 0;
    var lyricSwiped = false;
    ui.lyricsBox.addEventListener('touchstart', function (ev) {
      lyricSwiped = false;
      lyricTouchY = (ev.touches && ev.touches[0]) ? ev.touches[0].clientY : 0;
    }, { passive: true });
    ui.lyricsBox.addEventListener('touchmove', function (ev) {
      var y = (ev.touches && ev.touches[0]) ? ev.touches[0].clientY : lyricTouchY;
      if (Math.abs(y - lyricTouchY) > 10) lyricSwiped = true;
    }, { passive: true });

    ui.lyricList.addEventListener('click', function (ev) {
      if (lyricSwiped) { lyricSwiped = false; return; }
      var item = ev.target && ev.target.closest ? ev.target.closest('.xqcall-lyric-item') : null;
      if (!item) return;
      var raw = item.getAttribute('data-raw-tts') || '';
      if (raw) playSingleTts(raw, true);
    });

    ui.inputSw.onclick = function () {
      state.prefs.inputMode = state.prefs.inputMode === 'voice' ? 'text' : 'voice';
      savePrefs(state.prefs);
      updateInputModeUi();
      if (state.prefs.inputMode === 'text') setTimeout(function () { ui.textIn.focus(); }, 60);
    };

    ui.micBtn.onclick = function () {
      if (state.recording) stopVoiceRecord();
      else startVoiceRecord();
    };

    var fullVh = window.innerHeight || 800;
    ui.ov.style.setProperty('--xqcall-vh', fullVh + 'px');
    window.addEventListener('resize', function () {
      var h = window.innerHeight || 800;
      if (h > fullVh) { fullVh = h; ui.ov.style.setProperty('--xqcall-vh', fullVh + 'px'); }
      if (document.activeElement !== ui.textIn && h >= fullVh - 80) ui.ov.classList.remove('kb-open');
    });
    ui.textIn.onfocus = function () { ui.ov.classList.add('kb-open'); };
    ui.textIn.onblur = function () { setTimeout(function () { if (document.activeElement !== ui.textIn) ui.ov.classList.remove('kb-open'); }, 120); };

    ui.sendBtn.onclick = function () { commitTypedInput(); };
    ui.textIn.onkeydown = function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        commitTypedInput();
      }
    };

    ui.replyBtn.onclick = function () { triggerAiReply(); };

    ui.sheetMask.onclick = function (e) {
      if (e.target === ui.sheetMask) closeSheet();
    };

    // 悬浮窗拖拽 + 点击展开
    setupPipDrag();
  }

  function setupPipDrag() {
    var dragging = false, moved = false, startX = 0, startY = 0, origL = 0, origT = 0;

    function onStart(cx, cy) {
      dragging = true;
      moved = false;
      var rect = ui.pip.getBoundingClientRect();
      startX = cx;
      startY = cy;
      origL = rect.left;
      origT = rect.top;
      ui.pip.style.right = 'auto';
      ui.pip.style.left = origL + 'px';
      ui.pip.style.top = origT + 'px';
    }

    function onMove(cx, cy) {
      if (!dragging) return;
      var dx = cx - startX, dy = cy - startY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
      var maxL = window.innerWidth - ui.pip.offsetWidth - 8;
      var maxT = window.innerHeight - ui.pip.offsetHeight - 8;
      var nl = Math.min(Math.max(8, origL + dx), maxL);
      var nt = Math.min(Math.max(8, origT + dy), maxT);
      ui.pip.style.left = nl + 'px';
      ui.pip.style.top = nt + 'px';
    }

    function onEnd() {
      if (!dragging) return;
      dragging = false;
      if (!moved) {
        expandCall();
        return;
      }
      // 自动贴近左右边缘
      var rect = ui.pip.getBoundingClientRect();
      var snapRight = (rect.left + rect.width / 2) > (window.innerWidth / 2);
      ui.pip.style.transition = 'left .22s ease';
      ui.pip.style.left = snapRight ? (window.innerWidth - rect.width - 12) + 'px' : '12px';
      setTimeout(function () { ui.pip.style.transition = ''; }, 240);
    }

    ui.pip.addEventListener('pointerdown', function (e) {
      ui.pip.setPointerCapture && ui.pip.setPointerCapture(e.pointerId);
      onStart(e.clientX, e.clientY);
    });
    ui.pip.addEventListener('pointermove', function (e) { onMove(e.clientX, e.clientY); });
    ui.pip.addEventListener('pointerup', onEnd);
    ui.pip.addEventListener('pointercancel', onEnd);
  }

  /* -------------------- 顶栏电话图标注入 -------------------- */
  function injectHeaderButton() {
    var header = document.querySelector('#s-chat > header.bar');
    if (!header) return;
    if (document.getElementById(TOGGLE_ID)) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = TOGGLE_ID;
    btn.className = 'icon';
    btn.title = '语音 / 视频通话';
    btn.setAttribute('aria-label', '语音 / 视频通话');
    btn.innerHTML = ICO.phone;
    btn.onclick = function (e) {
      e.stopPropagation();
      if (state.phase !== 'idle') {
        expandCall();
        return;
      }
      openCallEntrySheet();
    };
    var searchBtn = document.getElementById('b-search');
    if (searchBtn && searchBtn.parentNode === header) header.insertBefore(btn, searchBtn);
    else header.appendChild(btn);
  }

  function updateHeaderBtnState() {
    var btn = document.getElementById(TOGGLE_ID);
    if (!btn) return;
    btn.classList.toggle('in-call', state.phase !== 'idle');
  }

  /* -------------------- 弹层管理：通话入口 / 立绘场景 / 通话记录 -------------------- */
  function openSheet(html) {
    ui.sheet.innerHTML = html;
    ui.sheetMask.classList.add('show');
  }

  function closeSheet() {
    ui.sheetMask.classList.remove('show');
  }

  function openCallEntrySheet() {
    var char = window.cur;
    if (!char || !char.id) {
      notify('请先打开一个角色聊天');
      return;
    }
    openSheet([
      '<div class="xqcall-sheet-hd">',
      '  <div class="xqcall-sheet-title">与 ' + escHtml(char.name || '对方') + ' 通话</div>',
      '  <button type="button" class="xqcall-sheet-close" id="xqcall-sh-x">' + ICO.close + '</button>',
      '</div>',
      '<button type="button" class="xqcall-menu-btn" id="xqcall-go-video">',
      '  <span class="xqcall-menu-ico green">' + ICO.video + '</span>',
      '  <div><div>视频通话</div><div class="sub">展示立绘与场景 · AI 可自主切换</div></div>',
      '</button>',
      '<button type="button" class="xqcall-menu-btn" id="xqcall-go-voice">',
      '  <span class="xqcall-menu-ico blue">' + ICO.phone + '</span>',
      '  <div><div>语音通话</div><div class="sub">纯语音界面 · 无立绘</div></div>',
      '</button>',
      '<button type="button" class="xqcall-menu-btn" id="xqcall-go-assets">',
      '  <span class="xqcall-menu-ico gray">' + ICO.assets + '</span>',
      '  <div><div>管理立绘与场景</div><div class="sub">上传图片或动图、命名与位置微调</div></div>',
      '</button>'
    ].join(''));

    document.getElementById('xqcall-sh-x').onclick = closeSheet;
    document.getElementById('xqcall-go-video').onclick = function () {
      closeSheet();
      startOutgoingCall('video');
    };
    document.getElementById('xqcall-go-voice').onclick = function () {
      closeSheet();
      startOutgoingCall('voice');
    };
    document.getElementById('xqcall-go-assets').onclick = function () {
      openAssetManager('sprites');
    };
  }

  async function openAssetManager(tab) {
    var char = state.charObj || window.cur;
    if (!char || !char.id) { notify('未选择角色'); return; }
    var cid = char.id;
    var assets = (state.cid === cid && state.phase !== 'idle') ? state.assets : await loadCharVn(cid);
    if (state.cid === cid) state.assets = assets;
    var curTab = tab === 'bgs' ? 'bgs' : 'sprites';

    function render() {
      var list = curTab === 'sprites' ? assets.sprites : assets.bgs;
      var selIdx = curTab === 'sprites' ? assets.spriteIdx : assets.bgIdx;
      var sel = list[selIdx] || null;

      var cardsHtml = list.map(function (item, idx) {
        var isVid = isVideoUrl(item.dataUrl);
        var media = isVid
          ? '<video src="' + item.dataUrl + '" muted loop playsinline autoplay></video>'
          : '<img src="' + item.dataUrl + '" alt="">';
        return [
          '<div class="xqcall-asset-card' + (idx === selIdx ? ' on' : '') + '" data-idx="' + idx + '">',
          media,
          '<div class="xqcall-asset-nm">' + escHtml(item.name || ((curTab === 'sprites' ? '立绘' : '场景') + (idx + 1))) + '</div>',
          '<button type="button" class="xqcall-asset-del" data-del="' + idx + '" title="删除">' + ICO.trash + '</button>',
          '</div>'
        ].join('');
      }).join('');

      var propHtml = '';
      if (sel) {
        propHtml = [
          '<div class="xqcall-prop-box">',
          '  <div class="xqcall-prop-row"><label>名称</label><input type="text" id="xqcall-as-name" value="' + escAttr(sel.name || '') + '" placeholder="AI 切换用名称，如 开心 / 卧室"></div>',
          curTab === 'sprites' ? [
            '  <div class="xqcall-prop-row"><label>缩放</label><input type="range" id="xqcall-as-sc" min="0.5" max="1.8" step="0.02" value="' + (sel.scale || 1.02) + '"></div>',
            '  <div class="xqcall-prop-row"><label>左右</label><input type="range" id="xqcall-as-ox" min="-160" max="160" step="2" value="' + (sel.offsetX || 0) + '"></div>',
            '  <div class="xqcall-prop-row"><label>上下</label><input type="range" id="xqcall-as-oy" min="-160" max="200" step="2" value="' + (sel.offsetY || 20) + '"></div>'
          ].join('') : '',
          '</div>'
        ].join('');
      }

      openSheet([
        '<div class="xqcall-sheet-hd">',
        '  <div class="xqcall-sheet-title">管理立绘与场景</div>',
        '  <button type="button" class="xqcall-sheet-close" id="xqcall-sh-x">' + ICO.close + '</button>',
        '</div>',
        '<div class="xqcall-tabs">',
        '  <button type="button" class="xqcall-tab' + (curTab === 'sprites' ? ' on' : '') + '" id="xqcall-tab-sp">立绘 (' + assets.sprites.length + ')</button>',
        '  <button type="button" class="xqcall-tab' + (curTab === 'bgs' ? ' on' : '') + '" id="xqcall-tab-bg">场景 (' + assets.bgs.length + ')</button>',
        '</div>',
        '<div class="xqcall-asset-body">',
        '  <input type="file" id="xqcall-as-file" accept="' + (curTab === 'sprites' ? 'image/*,video/mp4,video/webm' : 'image/*') + '" style="display:none">',
        '  <button type="button" class="xqcall-upload-btn" id="xqcall-as-up">＋ 上传' + (curTab === 'sprites' ? '立绘（支持图片 / MP4 / WebM 动图）' : '场景背景图') + '</button>',
        list.length ? ('<div class="xqcall-asset-grid">' + cardsHtml + '</div>') : '<div style="text-align:center;color:#999;padding:24px 0;font-size:13.5px;">还没有上传' + (curTab === 'sprites' ? '立绘' : '场景') + '</div>',
        propHtml,
        '</div>'
      ].join(''));

      document.getElementById('xqcall-sh-x').onclick = closeSheet;
      document.getElementById('xqcall-tab-sp').onclick = function () { curTab = 'sprites'; render(); };
      document.getElementById('xqcall-tab-bg').onclick = function () { curTab = 'bgs'; render(); };

      var fileIn = document.getElementById('xqcall-as-file');
      document.getElementById('xqcall-as-up').onclick = function () { fileIn.click(); };
      fileIn.onchange = function () {
        var f = fileIn.files && fileIn.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = async function () {
          var baseName = String(f.name || '').replace(/\.[^.]+$/, '').slice(0, 18) || (curTab === 'sprites' ? ('立绘' + (assets.sprites.length + 1)) : ('场景' + (assets.bgs.length + 1)));
          if (curTab === 'sprites') {
            assets.sprites.push({
              id: 'sp_' + Date.now(),
              name: baseName,
              dataUrl: reader.result,
              scale: 1.02,
              offsetX: 0,
              offsetY: 20,
              fadeBottom: 0,
              bottomMist: 0,
              bindBgId: '',
              hotspots: []
            });
            assets.spriteIdx = assets.sprites.length - 1;
          } else {
            assets.bgs.push({
              id: 'bg_' + Date.now(),
              name: baseName,
              dataUrl: reader.result,
              bindSpriteId: ''
            });
            assets.bgIdx = assets.bgs.length - 1;
          }
          await saveCharVn(cid, assets);
          if (state.cid === cid) { state.assets = assets; renderStageVisuals(); }
          render();
          notify('已上传并保存');
        };
        reader.readAsDataURL(f);
      };

      ui.sheet.querySelectorAll('.xqcall-asset-card').forEach(function (card) {
        card.onclick = async function (e) {
          if (e.target.closest('.xqcall-asset-del')) return;
          var idx = Number(card.getAttribute('data-idx'));
          if (curTab === 'sprites') assets.spriteIdx = idx;
          else assets.bgIdx = idx;
          await saveCharVn(cid, assets);
          if (state.cid === cid) { state.assets = assets; renderStageVisuals(); }
          render();
        };
      });

      ui.sheet.querySelectorAll('.xqcall-asset-del').forEach(function (btn) {
        btn.onclick = async function (e) {
          e.stopPropagation();
          var idx = Number(btn.getAttribute('data-del'));
          if (curTab === 'sprites') {
            assets.sprites.splice(idx, 1);
            assets.spriteIdx = Math.max(0, Math.min(assets.spriteIdx, assets.sprites.length - 1));
          } else {
            assets.bgs.splice(idx, 1);
            assets.bgIdx = Math.max(0, Math.min(assets.bgIdx, assets.bgs.length - 1));
          }
          await saveCharVn(cid, assets);
          if (state.cid === cid) { state.assets = assets; renderStageVisuals(); }
          render();
        };
      });

      if (sel) {
        var nmIn = document.getElementById('xqcall-as-name');
        nmIn.onchange = async function () {
          sel.name = nmIn.value.trim() || sel.name;
          await saveCharVn(cid, assets);
          render();
        };
        if (curTab === 'sprites') {
          var scIn = document.getElementById('xqcall-as-sc');
          var oxIn = document.getElementById('xqcall-as-ox');
          var oyIn = document.getElementById('xqcall-as-oy');
          var saveSlider = async function () {
            sel.scale = Number(scIn.value);
            sel.offsetX = Number(oxIn.value);
            sel.offsetY = Number(oyIn.value);
            if (state.cid === cid) { state.assets = assets; renderStageVisuals(); }
            await saveCharVn(cid, assets);
          };
          scIn.oninput = saveSlider;
          oxIn.oninput = saveSlider;
          oyIn.oninput = saveSlider;
        }
      }
    }

    render();
  }

  function openCallLogSheet(rec, charName, msgId) {
    var modeTxt = rec.mode === 'video' ? '视频通话' : '语音通话';
    var durTxt = rec.durationSec > 0 ? fmtTimer(rec.durationSec) : '未接通';
    var logs = Array.isArray(rec.log) ? rec.log : [];
    var rowsHtml = logs.length ? logs.map(function (item, idx) {
      var isMe = item.role === 'user';
      var who = isMe ? '我' : (charName || '对方');
      var playBtn = !isMe && (item.rawText || item.text)
        ? '<button type="button" class="xqcall-log-play" data-lidx="' + idx + '">' + ICO.play + ' 播放</button>'
        : '';
      return [
        '<div class="xqcall-log-row' + (isMe ? ' me' : '') + '">',
        '  <div class="xqcall-log-top"><span>' + escHtml(who) + '</span>' + playBtn + '</div>',
        '  <div class="xqcall-log-txt">' + escHtml(cleanDisplayText(item.text || item.rawText || '')) + '</div>',
        '</div>'
      ].join('');
    }).join('') : '<div style="text-align:center;color:#999;padding:24px 0;font-size:13.5px;">本次通话没有对话记录</div>';

    var canAiRefine = logs.length > 0 && typeof window.callLLM === 'function';
    openSheet([
      '<div class="xqcall-sheet-hd">',
      '  <div class="xqcall-sheet-title">' + modeTxt + ' · ' + durTxt + '</div>',
      '  <button type="button" class="xqcall-sheet-close" id="xqcall-sh-x">' + ICO.close + '</button>',
      '</div>',
      '<div style="display:flex;align-items:flex-start;gap:8px;font-size:12.5px;color:#555;background:#f5f6f8;padding:8px 12px;border-radius:10px;">',
      '  <div id="xqcall-sh-sum" style="flex:1;min-width:0;line-height:1.55;max-height:140px;overflow-y:auto;-webkit-overflow-scrolling:touch;white-space:pre-wrap;word-break:break-word;">概要：' + escHtml(rec.summary || '简短通话') + '</div>',
      (canAiRefine ? '  <button type="button" id="xqcall-sh-ai-sum" style="flex:0 0 auto;border:0;background:#fff;color:#07c160;font-size:12px;font-weight:600;padding:4px 9px;border-radius:999px;box-shadow:0 1px 3px rgba(0,0,0,0.08);cursor:pointer;">✨ AI 润色</button>' : ''),
      '</div>',
      '<div class="xqcall-log-list">' + rowsHtml + '</div>'
    ].join(''));

    document.getElementById('xqcall-sh-x').onclick = closeSheet;
    var aiBtn = document.getElementById('xqcall-sh-ai-sum');
    if (aiBtn) {
      aiBtn.onclick = async function () {
        if (aiBtn.disabled) return;
        aiBtn.disabled = true;
        aiBtn.textContent = '总结中…';
        try {
          var cleanSum = await generateDetailedCallSummary(logs, charName);
          if (cleanSum) {
            rec.summary = cleanSum;
            var sumEl = document.getElementById('xqcall-sh-sum');
            if (sumEl) sumEl.textContent = '概要：' + cleanSum;
            if (msgId && typeof window.dbGet === 'function' && typeof window.dbPut === 'function') {
              var m = await window.dbGet('messages', msgId);
              if (m) {
                m.content = '[' + modeTxt + ' ' + durTxt + '] 概要：' + cleanSum;
                if (m.meta && m.meta.callRecord) m.meta.callRecord.summary = cleanSum;
                await window.dbPut('messages', m);
              }
            }
            aiBtn.textContent = '已更新';
          } else {
            aiBtn.disabled = false;
            aiBtn.textContent = '✨ AI 润色';
          }
        } catch (e) {
          aiBtn.disabled = false;
          aiBtn.textContent = '✨ AI 润色';
          notify('总结失败：' + (e && e.message ? e.message.slice(0, 32) : '请检查网络'));
        }
      };
    }
    ui.sheet.querySelectorAll('.xqcall-log-play').forEach(function (btn) {
      btn.onclick = function () {
        var idx = Number(btn.getAttribute('data-lidx'));
        var item = logs[idx];
        if (item) playSingleTts(item.rawText || item.text, true);
      };
    });
  }

  /* -------------------- 画面渲染（视频立绘 / 语音头像 / 控件） -------------------- */
  function renderAvatarInto(el, char) {
    if (!el) return;
    if (char && char.avatar) {
      el.innerHTML = '<img src="' + char.avatar + '" style="width:100%;height:100%;object-fit:cover;" alt="">';
    } else {
      el.textContent = (char && char.name ? char.name.slice(0, 1) : 'TA');
    }
  }

  function renderPipVisuals() {
    if (!ui.pip) return;
    var isVid = state.mode === 'video';
    ui.pip.classList.toggle('pip-video', isVid);
    ui.pip.classList.toggle('pip-voice', !isVid);
    if (!isVid) return;

    var char = state.charObj || window.cur || {};
    var assets = state.assets || defaultAssets();
    if (assets.bgs.length && assets.bgs[assets.bgIdx]) {
      ui.pipBg.src = assets.bgs[assets.bgIdx].dataUrl;
      ui.pipBg.style.display = 'block';
    } else if (char.avatar) {
      ui.pipBg.src = char.avatar;
      ui.pipBg.style.display = 'block';
    } else {
      ui.pipBg.style.display = 'none';
    }

    if (assets.sprites.length && assets.sprites[assets.spriteIdx]) {
      var sp = assets.sprites[assets.spriteIdx];
      var existing = ui.pipSpWrap.firstElementChild;
      if (!existing || existing.getAttribute('data-sp-id') !== sp.id) {
        ui.pipSpWrap.innerHTML = '';
        var el;
        if (isVideoUrl(sp.dataUrl)) {
          el = document.createElement('video');
          el.src = sp.dataUrl;
          el.muted = true; el.loop = true; el.playsInline = true; el.autoplay = true;
        } else {
          el = document.createElement('img');
          el.src = sp.dataUrl;
        }
        el.className = 'pip-sp';
        el.setAttribute('data-sp-id', sp.id);
        ui.pipSpWrap.appendChild(el);
      }
      var pEl = ui.pipSpWrap.firstElementChild;
      if (pEl) {
        // 等比继承全屏立绘的放大倍数与偏移，收成小窗时不再突然缩成一小团
        var pipScale = Number(sp.scale) || 1.02;
        var rx = 96 / Math.max(280, window.innerWidth || 390);
        var ry = 142 / Math.max(480, window.innerHeight || 844);
        var px = Math.round((Number(sp.offsetX) || 0) * rx);
        var py = Math.round((Number(sp.offsetY) || 20) * ry);
        pEl.style.transform = 'translate(calc(-50% + ' + px + 'px),' + py + 'px) scale(' + pipScale + ')';
      }
    } else {
      ui.pipSpWrap.innerHTML = '';
    }
  }

  function renderStageVisuals() {
    var char = state.charObj || window.cur || {};
    var assets = state.assets || defaultAssets();
    var isVideo = state.mode === 'video' && state.phase === 'connected';

    // 背景
    if (isVideo && assets.bgs.length && assets.bgs[assets.bgIdx]) {
      ui.bgImg.src = assets.bgs[assets.bgIdx].dataUrl;
      ui.bgImg.style.display = 'block';
      ui.bgBlur.style.display = 'none';
    } else if (char.avatar) {
      ui.bgBlur.src = char.avatar;
      ui.bgBlur.style.display = 'block';
      ui.bgImg.style.display = 'none';
    } else {
      ui.bgImg.style.display = 'none';
      ui.bgBlur.style.display = 'none';
    }

    // 立绘（仅视频通话且已接通显示）
    if (isVideo && assets.sprites.length && assets.sprites[assets.spriteIdx]) {
      var sp = assets.sprites[assets.spriteIdx];
      var existing = ui.spriteWrap.firstElementChild;
      var needRebuild = !existing || existing.getAttribute('data-sp-id') !== sp.id || existing.getAttribute('data-src-len') !== String((sp.dataUrl || '').length);
      if (needRebuild) {
        ui.spriteWrap.innerHTML = '';
        var media;
        if (isVideoUrl(sp.dataUrl)) {
          media = document.createElement('video');
          media.src = sp.dataUrl;
          media.muted = true;
          media.loop = true;
          media.playsInline = true;
          media.autoplay = true;
        } else {
          media = document.createElement('img');
          media.src = sp.dataUrl;
          media.alt = sp.name || '';
        }
        media.className = 'xqcall-sprite-media' + (state.speaking ? ' speaking' : '');
        media.setAttribute('data-sp-id', sp.id);
        media.setAttribute('data-src-len', String((sp.dataUrl || '').length));
        ui.spriteWrap.appendChild(media);
      }
      var mEl = ui.spriteWrap.firstElementChild;
      if (mEl) {
        mEl.style.transform = 'translate(' + (sp.offsetX || 0) + 'px,' + (sp.offsetY || 20) + 'px) scale(' + (sp.scale || 1.02) + ')';
        mEl.classList.toggle('speaking', !!state.speaking);
      }
      ui.stage.style.display = 'flex';
      ui.voiceCenter.classList.remove('show');
    } else {
      // 语音模式 / 呼叫中 / 未上传立绘时，显示居中头像与脉冲
      ui.stage.style.display = 'none';
      ui.voiceCenter.classList.add('show');
      renderAvatarInto(ui.avatarBox, char);
      ui.voiceName.textContent = char.name || '对方';
      if (state.phase === 'outgoing') ui.voiceSub.textContent = state.mode === 'video' ? '正在呼叫视频通话…' : '正在呼叫语音通话…';
      else if (state.phase === 'incoming') ui.voiceSub.textContent = state.mode === 'video' ? '邀请你进行视频通话…' : '邀请你进行语音通话…';
      else ui.voiceSub.textContent = state.speaking ? '正在说话…' : (state.mode === 'video' ? '未上传立绘 · 点下方可添加' : '语音通话中');
      ui.avatarRing.classList.toggle('pulsing', state.phase !== 'connected' || state.speaking);
    }

    ui.topName.textContent = char.name || '对方';
    updateTtsButton();
    updateInputModeUi();
    renderControls();
    renderPipVisuals();
  }

  function updateTtsButton() {
    ui.ttsBtn.innerHTML = state.prefs.autoTts ? ICO.volumeOn : ICO.volumeOff;
    ui.ttsBtn.classList.toggle('muted', !state.prefs.autoTts);
  }

  function updateInputModeUi() {
    var isText = state.prefs.inputMode === 'text';
    ui.micBtn.style.display = isText ? 'none' : 'flex';
    ui.textWrap.classList.toggle('show', isText);
    ui.inputSw.innerHTML = isText ? ICO.mic : ICO.keyboard;
    ui.replyBtn.classList.toggle('busy', state.busyLLM);
    if (state.busyLLM) {
      ui.replyLbl.textContent = '对方回应中…';
    } else if (state.pendingUser.length > 0) {
      ui.replyLbl.textContent = '回复 (' + state.pendingUser.length + ')';
    } else {
      ui.replyLbl.textContent = '回复';
    }
  }

  function renderControls() {
    if (state.phase === 'incoming') {
      ui.inputRow.style.display = 'none';
      ui.minBtn.style.visibility = 'hidden';
      ui.ttsBtn.style.visibility = 'hidden';
      ui.topTimer.textContent = state.mode === 'video' ? '视频来电' : '语音来电';
      ui.ctrlRow.innerHTML = [
        '<div class="xqcall-ctrl-item"><button type="button" class="xqcall-ctrl-btn hangup" id="xqcall-act-decline">' + ICO.hangup + '</button><span class="xqcall-ctrl-lbl">拒绝</span></div>',
        '<div class="xqcall-ctrl-item"><button type="button" class="xqcall-ctrl-btn accept" id="xqcall-act-accept">' + ICO.phoneFill + '</button><span class="xqcall-ctrl-lbl">接听</span></div>'
      ].join('');
      document.getElementById('xqcall-act-decline').onclick = function () { declineIncomingCall(); };
      document.getElementById('xqcall-act-accept').onclick = function () { acceptIncomingCall(); };
      return;
    }

    if (state.phase === 'outgoing') {
      ui.inputRow.style.display = 'none';
      ui.minBtn.style.visibility = 'hidden';
      ui.ttsBtn.style.visibility = 'hidden';
      ui.topTimer.textContent = '等待接听…';
      ui.ctrlRow.innerHTML = '<div class="xqcall-ctrl-item"><button type="button" class="xqcall-ctrl-btn hangup" id="xqcall-act-cancel">' + ICO.hangup + '</button><span class="xqcall-ctrl-lbl">取消</span></div>';
      document.getElementById('xqcall-act-cancel').onclick = function () { endCall('cancelled'); };
      return;
    }

    // connected
    ui.inputRow.style.display = 'flex';
    ui.minBtn.style.visibility = 'visible';
    ui.ttsBtn.style.visibility = 'visible';
    var isVid = state.mode === 'video';
    ui.ctrlRow.innerHTML = [
      '<div class="xqcall-ctrl-item"><button type="button" class="xqcall-ctrl-btn' + (isVid ? '' : ' active-on') + '" id="xqcall-act-mode">' + (isVid ? ICO.videoOff : ICO.video) + '</button><span class="xqcall-ctrl-lbl">' + (isVid ? '切到语音' : '切到视频') + '</span></div>',
      '<div class="xqcall-ctrl-item"><button type="button" class="xqcall-ctrl-btn hangup" id="xqcall-act-hangup">' + ICO.hangup + '</button><span class="xqcall-ctrl-lbl">挂断</span></div>',
      '<div class="xqcall-ctrl-item"><button type="button" class="xqcall-ctrl-btn" id="xqcall-act-assets">' + ICO.assets + '</button><span class="xqcall-ctrl-lbl">立绘/场景</span></div>'
    ].join('');

    document.getElementById('xqcall-act-mode').onclick = function () {
      state.mode = state.mode === 'video' ? 'voice' : 'video';
      renderStageVisuals();
      notify(state.mode === 'video' ? '已切到视频通话' : '已切到语音通话');
    };
    document.getElementById('xqcall-act-hangup').onclick = function () { endCall('ended'); };
    document.getElementById('xqcall-act-assets').onclick = function () { openAssetManager('sprites'); };
  }

  /* -------------------- 无框可滑动歌词滚动字幕 -------------------- */
  function pushLyric(text, speaker, rawTts, isUser) {
    var clean = cleanDisplayText(text);
    if (!clean) return;
    if (isUser) state.lyricUserScrolled = false;
    if (state.currLyric) state.prevLyric = state.currLyric;
    state.currLyric = clean;
    state.currSpeaker = speaker || '';
    state.currRawTts = isUser ? '' : (rawTts || clean);

    if (!ui.lyricList || !ui.lyricsBox) return;
    var prevCurr = ui.lyricList.querySelector('.xqcall-lyric-item.curr');
    if (prevCurr) prevCurr.classList.remove('curr');

    var row = document.createElement('div');
    row.className = 'xqcall-lyric-item curr' + (isUser ? ' user-line' : '');
    row.textContent = clean;
    if (!isUser) row.setAttribute('data-raw-tts', rawTts || clean);
    ui.lyricList.appendChild(row);

    // 保留最近 120 条字幕，防止长时间通话 DOM 过多
    while (ui.lyricList.children.length > 120) {
      ui.lyricList.removeChild(ui.lyricList.firstChild);
    }

    // 若用户没有主动往上翻看历史字幕，则丝滑滚到最新一句（加防误判保护，避免平滑滚动动画被误当成用户上滑）
    if (!state.lyricUserScrolled) {
      state.lyricAutoScrollUntil = Date.now() + 650;
      try {
        ui.lyricsBox.scrollTo({ top: ui.lyricsBox.scrollHeight, behavior: 'smooth' });
      } catch (_) {
        ui.lyricsBox.scrollTop = ui.lyricsBox.scrollHeight;
      }
    }
  }

  function clearLyrics() {
    state.prevLyric = '';
    state.currLyric = '';
    state.currSpeaker = '';
    state.currRawTts = '';
    state.lyricUserScrolled = false;
    if (ui.lyricList) ui.lyricList.innerHTML = '';
    if (ui.lyricsBox) ui.lyricsBox.scrollTop = 0;
  }

  /* -------------------- TTS 自动顺序念白 -------------------- */
  function ttsReadyNow() {
    if (typeof window.ttsCfg !== 'function' || typeof window.ttsBlob !== 'function') return false;
    var c = window.ttsCfg();
    return !!(c && c.key && c.voice && (c.format === 'elevenlabs' || c.url));
  }

  function setSpeakingUi(on) {
    state.speaking = !!on;
    ui.pip.classList.toggle('speaking', !!on);
    ui.avatarRing.classList.toggle('pulsing', state.phase !== 'connected' || !!on);
    var mEl = ui.spriteWrap.firstElementChild;
    if (mEl) mEl.classList.toggle('speaking', !!on);
    if (state.phase === 'connected' && state.mode === 'voice') {
      ui.voiceSub.textContent = on ? '正在说话…' : '语音通话中';
    }
  }

  function getCallAudioCtx() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!state.audioCtx || state.audioCtx.state === 'closed') {
      try { state.audioCtx = new AC(); } catch (_) { return null; }
    }
    return state.audioCtx;
  }

  function stopActiveAudioPlayback() {
    if (state.curSource) {
      try {
        state.curSource.onended = null;
        state.curSource.stop(0);
        state.curSource.disconnect();
      } catch (_) {}
      state.curSource = null;
    }
    if (state.curAudio) {
      try {
        state.curAudio.onended = null;
        state.curAudio.onerror = null;
        state.curAudio.ontimeupdate = null;
        state.curAudio.pause();
      } catch (_) {}
      state.curAudio = null;
    }
    if (typeof state.curAudioDone === 'function') {
      var fn = state.curAudioDone;
      state.curAudioDone = null;
      try { fn(); } catch (_) {}
    }
    if (state.curAudioUrl) {
      try { URL.revokeObjectURL(state.curAudioUrl); } catch (_) {}
      state.curAudioUrl = '';
    }
  }

  function muteCurrentAudioOnly() {
    stopActiveAudioPlayback();
    setSpeakingUi(false);
  }

  function stopCallTts() {
    state.playToken++;
    stopActiveAudioPlayback();
    state.playingTts = false;
    setSpeakingUi(false);
  }

  async function playBlobAudio(blob, token, onProgress) {
    if (token !== state.playToken) return;
    stopActiveAudioPlayback();

    // 优先使用 Web Audio 内存全解码播放（彻底消除安卓 <audio> 复用 + VBR MP3 解码造成的句中微卡顿）
    var ctx = getCallAudioCtx();
    if (ctx && blob && typeof blob.arrayBuffer === 'function') {
      try {
        if (ctx.state === 'suspended') {
          try { await ctx.resume(); } catch (_) {}
        }
        var ab = await blob.arrayBuffer();
        if (token !== state.playToken) return;
        var audioBuf = await new Promise(function (res, rej) {
          var ret = ctx.decodeAudioData(ab.slice(0), res, rej);
          if (ret && typeof ret.then === 'function') ret.then(res, rej);
        });
        if (token !== state.playToken) return;
        if (audioBuf && audioBuf.duration > 0) {
          return await new Promise(function (resolve) {
            if (token !== state.playToken) { resolve(); return; }
            var src = ctx.createBufferSource();
            src.buffer = audioBuf;
            src.connect(ctx.destination);
            state.curSource = src;
            setSpeakingUi(true);

            var dur = audioBuf.duration;
            var startAt = ctx.currentTime;
            var timer = null;
            var finished = false;
            var done = function () {
              if (finished) return;
              finished = true;
              if (timer) { clearInterval(timer); timer = null; }
              if (state.curAudioDone === done) state.curAudioDone = null;
              if (state.curSource === src) {
                try { src.onended = null; src.disconnect(); } catch (_) {}
                state.curSource = null;
              }
              resolve();
            };
            state.curAudioDone = done;
            if (typeof onProgress === 'function') {
              timer = setInterval(function () {
                if (finished || token !== state.playToken) return;
                var cur = Math.max(0, ctx.currentTime - startAt);
                onProgress(Math.min(1, cur / dur), cur, dur);
              }, 120);
            }
            src.onended = function () {
              if (!finished && typeof onProgress === 'function' && token === state.playToken) {
                onProgress(1, dur, dur);
              }
              done();
            };
            try {
              src.start(0);
            } catch (_) {
              done();
            }
          });
        }
      } catch (_) {
        // Web Audio 解码失败时自动回退到干净的新建 <audio> 播放
      }
    }

    if (token !== state.playToken) return;
    return await new Promise(function (resolve) {
      if (token !== state.playToken) { resolve(); return; }
      var url = URL.createObjectURL(blob);
      var audio = new Audio(url);
      audio.preload = 'auto';
      try { audio.playsInline = true; } catch (_) {}
      state.curAudio = audio;
      state.curAudioUrl = url;
      setSpeakingUi(true);

      var timer = null;
      var emit = function () {
        if (typeof onProgress !== 'function' || token !== state.playToken) return;
        var dur = audio.duration;
        var cur = audio.currentTime || 0;
        if (dur && isFinite(dur) && dur > 0) {
          onProgress(Math.min(1, Math.max(0, cur / dur)), cur, dur);
        } else {
          onProgress(-1, cur, 0);
        }
      };

      var finished = false;
      var done = function () {
        if (finished) return;
        finished = true;
        if (timer) { clearInterval(timer); timer = null; }
        if (state.curAudioDone === done) state.curAudioDone = null;
        if (state.curAudio === audio) {
          audio.ontimeupdate = null;
          audio.onended = null;
          audio.onerror = null;
          state.curAudio = null;
        }
        if (state.curAudioUrl === url) {
          try { URL.revokeObjectURL(url); } catch (_) {}
          state.curAudioUrl = '';
        }
        resolve();
      };
      state.curAudioDone = done;
      audio.ontimeupdate = emit;
      if (typeof onProgress === 'function') {
        timer = setInterval(emit, 120);
      }
      audio.onended = function () {
        if (typeof onProgress === 'function' && token === state.playToken) onProgress(1, audio.duration || 0, audio.duration || 0);
        done();
      };
      audio.onerror = done;
      var p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(done);
    });
  }

  async function playSingleTts(rawText, forceSpeak) {
    if (!forceSpeak && !state.prefs.autoTts) return;
    if (!ttsReadyNow()) {
      if (!state.ttsWarned) {
        state.ttsWarned = true;
        notify('未配置语音合成，当前以字幕模式通话');
      }
      return;
    }
    stopCallTts();
    state.idleSec = 0;
    var token = state.playToken;
    state.playingTts = true;
    try {
      var cfg = window.ttsCfg();
      var prep = prepareTtsCall(rawText, cfg);
      if (!prep.text) return;
      var blob = await window.ttsBlob(prep.text, cfg, prep.instructions || undefined);
      if (token !== state.playToken) return;
      await playBlobAudio(blob, token);
    } catch (e) {
      notify('语音播报失败：' + (e && e.message ? e.message.slice(0, 40) : '请检查语音设置'));
    } finally {
      if (token === state.playToken) {
        state.playingTts = false;
        setSpeakingUi(false);
      }
    }
  }

  function buildTtsBatches(lines, maxBatchVis) {
    var batches = [];
    var cur = [];
    var curVis = 0;
    lines.forEach(function (ln) {
      var v = visibleLen(ln);
      if (cur.length && curVis + v > maxBatchVis) {
        batches.push(cur);
        cur = [ln];
        curVis = v;
      } else {
        cur.push(ln);
        curVis += v;
      }
    });
    if (cur.length) batches.push(cur);
    return batches;
  }

  async function rollLyricsSilently(subLines, charName, token) {
    for (var k = 0; k < subLines.length; k++) {
      if (token !== state.playToken || state.phase !== 'connected') break;
      var rawLine = subLines[k];
      pushLyric(rawLine, charName, rawLine, false);
      await waitMs(Math.min(3600, Math.max(1450, visibleLen(rawLine) * 135)));
    }
  }

  async function playReplyLines(lines, charName, defaultIns) {
    stopCallTts();
    state.lyricUserScrolled = false;
    var token = state.playToken;
    state.playingTts = true;
    if (state.prefs.autoTts && !ttsReadyNow() && !state.ttsWarned) {
      state.ttsWarned = true;
      notify('未配置语音合成，当前以字幕模式通话');
    }

    var cfg = ttsReadyNow() ? window.ttsCfg() : null;
    // 按 ~48 字左右分批合成语音（单并发温和预拉 + 失败自动重试一次，兼顾连贯语气与首句响应）
    var batches = buildTtsBatches(lines, 48);
    var prefetched = {};
    var fetchBatch = function (bIdx) {
      if (bIdx >= batches.length || prefetched[bIdx]) return;
      if (!state.prefs.autoTts || !ttsReadyNow()) return;
      var curCfg = cfg || window.ttsCfg();
      var joined = batches[bIdx].join(' ');
      var prep = prepareTtsCall(joined, curCfg, defaultIns);
      if (!prep.text) { prefetched[bIdx] = Promise.resolve(null); return; }
      prefetched[bIdx] = (async function () {
        for (var attempt = 0; attempt < 2; attempt++) {
          if (token !== state.playToken || state.phase !== 'connected' || !state.prefs.autoTts) return null;
          try {
            var resBlob = await window.ttsBlob(prep.text, curCfg, prep.instructions || undefined);
            if (resBlob) return resBlob;
          } catch (_) {}
          if (attempt === 0) await waitMs(750);
        }
        return null;
      })();
    };

    for (var b = 0; b < batches.length; b++) {
      if (token !== state.playToken || state.phase !== 'connected') break;
      var subLines = batches[b];
      var canSpeakNow = state.prefs.autoTts && ttsReadyNow();

      // 静音或未配置语音时，平滑按字幕节奏滚动；一旦中途取消静音，下一批立刻恢复自动合成语音
      if (!canSpeakNow) {
        await rollLyricsSilently(subLines, charName, token);
        continue;
      }

      if (!cfg) cfg = window.ttsCfg();
      // 等待音频返回前先只展示第一句短歌词，绝不把整大段糊在屏幕上
      pushLyric(subLines[0], charName, subLines[0], false);
      fetchBatch(b);
      var blob = await prefetched[b];
      if (token !== state.playToken || state.phase !== 'connected') break;

      // 如果等待期间用户点了静音，直接把当前批剩余字幕平滑走完，不打断整轮队列
      if (!state.prefs.autoTts) {
        if (subLines.length > 1) {
          await waitMs(Math.min(2200, Math.max(900, visibleLen(subLines[0]) * 110)));
          await rollLyricsSilently(subLines.slice(1), charName, token);
        } else {
          await waitMs(Math.min(2200, Math.max(900, visibleLen(subLines[0]) * 110)));
        }
        continue;
      }

      if (!blob) {
        // 重试后仍失败时，剩余句子平滑字幕滚动
        if (subLines.length > 1) {
          await waitMs(Math.min(3400, Math.max(1400, visibleLen(subLines[0]) * 135)));
          await rollLyricsSilently(subLines.slice(1), charName, token);
        } else {
          await waitMs(Math.min(3400, Math.max(1400, visibleLen(subLines[0]) * 135)));
        }
        continue;
      }

      // 当前句已经拿到音频准备播放，此时再温和预拉下一句（始终保持最多 1 条在途请求，彻底防并发限流）
      if (b + 1 < batches.length && state.prefs.autoTts) {
        fetchBatch(b + 1);
      }

      if (subLines.length <= 1) {
        await playBlobAudio(blob, token);
      } else {
        // 计算每句短歌词在整段音频里的权重占比（字数 + 句间自然停顿权重）
        var weights = subLines.map(function (s) { return Math.max(4, visibleLen(s)) + 2.5; });
        var totalW = weights.reduce(function (acc, w) { return acc + w; }, 0);
        var thresholds = [];
        var cum = 0;
        for (var j = 0; j < weights.length; j++) {
          thresholds.push(cum / totalW);
          cum += weights[j];
        }
        var shownIdx = 0;
        var estTotalSec = Math.max(2.5, totalW * 0.17);
        await playBlobAudio(blob, token, function (ratio, curSec) {
          if (token !== state.playToken || state.phase !== 'connected') return;
          var r = ratio >= 0 ? ratio : Math.min(0.99, (curSec || 0) / estTotalSec);
          var targetIdx = shownIdx;
          while (targetIdx + 1 < subLines.length && r >= thresholds[targetIdx + 1]) {
            targetIdx++;
          }
          if (targetIdx > shownIdx) {
            shownIdx = targetIdx;
            pushLyric(subLines[shownIdx], charName, subLines[shownIdx], false);
          }
        });
        // 如果播放中途点了静音，把当前批还没显示出来的剩余歌词补展示完
        if (token === state.playToken && state.phase === 'connected' && !state.prefs.autoTts && shownIdx + 1 < subLines.length) {
          await rollLyricsSilently(subLines.slice(shownIdx + 1), charName, token);
        }
      }
      // 句间留 ~320ms 自然换气停顿，避免 Web Audio 0 延迟抢接下一句听起来像没说完就接上
      if (token === state.playToken && state.phase === 'connected' && state.prefs.autoTts && b + 1 < batches.length) {
        await waitMs(320);
      }
    }
    if (token === state.playToken) { state.playingTts = false; setSpeakingUi(false); }
  }

  function waitMs(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  /* -------------------- 用户语音录音 + 打字输入 -------------------- */
  function commitTypedInput() {
    var txt = String(ui.textIn.value || '').trim();
    if (!txt) return;
    ui.textIn.value = '';
    state.idleSec = 0;
    state.idleNudgeCount = 0;
    state.pendingUser.push({ text: txt, ts: Date.now() });
    state.sessionTurns.push({ role: 'user', text: txt, rawText: txt, ts: Date.now() });
    saveActiveCallDraft();
    pushLyric(txt, '我', '', true);
    updateInputModeUi();
  }

  async function startVoiceRecord() {
    if (state.recording) return;
    state.idleSec = 0;
    state.idleNudgeCount = 0;
    stopCallTts();
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      state.recStream = stream;
      state.recChunks = [];
      state.recStartAt = Date.now();
      var mr = new MediaRecorder(stream);
      state.recObj = mr;
      mr.ondataavailable = function (e) { if (e.data && e.data.size) state.recChunks.push(e.data); };
      mr.onstop = function () { handleRecordedAudio(); };
      mr.start();
      state.recording = true;
      ui.micBtn.classList.add('rec');
      ui.micLbl.textContent = '正在听你说话… 点此结束';
    } catch (e) {
      notify('无法打开麦克风，请检查浏览器权限');
    }
  }

  function stopVoiceRecord() {
    if (!state.recording) return;
    state.recording = false;
    ui.micBtn.classList.remove('rec');
    ui.micLbl.textContent = '点击说话';
    try { if (state.recObj && state.recObj.state !== 'inactive') state.recObj.stop(); } catch (_) {}
    if (state.recStream) {
      try { state.recStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      state.recStream = null;
    }
  }

  async function handleRecordedAudio() {
    var dur = Math.max(1, Math.round((Date.now() - state.recStartAt) / 1000));
    if (!state.recChunks.length) return;
    var blob = new Blob(state.recChunks, { type: state.recChunks[0].type || 'audio/webm' });
    state.recChunks = [];

    var dataUrl = await new Promise(function (resolve) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result || ''); };
      fr.onerror = function () { resolve(''); };
      fr.readAsDataURL(blob);
    });
    if (!dataUrl) return;

    // 1) 仅当用户在设置里明确选了「转文字发送 (voiceSend=text)」时才走 STT；默认与聊天页一致，直接发原始语音音频给模型
    var wantTextStt = window.settings && window.settings.voiceSend === 'text';
    if (wantTextStt && typeof window.sttReady === 'function' && window.sttReady() && typeof window.sttTranscribe === 'function') {
      ui.micLbl.textContent = '正在识别语音…';
      try {
        var text = String(await window.sttTranscribe(dataUrl) || '').trim();
        ui.micLbl.textContent = '点击说话';
        if (text) {
          state.pendingUser.push({ text: text, ts: Date.now() });
          state.sessionTurns.push({ role: 'user', text: text, rawText: text, ts: Date.now() });
          saveActiveCallDraft();
          pushLyric(text, '我', '', true);
          updateInputModeUi();
          return;
        }
      } catch (_) {
        ui.micLbl.textContent = '点击说话';
      }
    }

    // 2) 未配置 STT 时，复用原版 audioToWavB64 直接发音频给多模态模型
    var wavB64 = '';
    if (typeof window.audioToWavB64 === 'function') {
      try { wavB64 = await window.audioToWavB64(dataUrl); } catch (_) {}
    }
    var label = '🎤 语音消息 ' + dur + '″';
    var turnObj = { role: 'user', text: label, rawText: label, ts: Date.now() };
    state.pendingUser.push({ text: label, wavB64: wavB64, ts: Date.now(), turnRef: turnObj });
    state.sessionTurns.push(turnObj);
    saveActiveCallDraft();
    pushLyric(label, '我', '', true);
    updateInputModeUi();
  }

  /* -------------------- 通话内真实时间戳校准（防假“晾了几小时”提示） -------------------- */
  function getLastCallTs(roleFilter) {
    var turns = state.sessionTurns || [];
    for (var i = turns.length - 1; i >= 0; i--) {
      var t = turns[i];
      if (!t || !t.ts) continue;
      if (roleFilter && t.role !== roleFilter) continue;
      return Number(t.ts) || 0;
    }
    return 0;
  }

  function formatGapBrief(ms) {
    if (typeof window.fmtGap === 'function') return window.fmtGap(ms);
    var m = Math.round(ms / 60000);
    if (m < 60) return m + ' 分钟';
    var hh = Math.floor(m / 60);
    if (hh < 24) return hh + ' 小时' + (m % 60 ? ' ' + (m % 60) + ' 分钟' : '');
    var d = Math.floor(hh / 24);
    return d + ' 天' + (hh % 24 ? ' ' + (hh % 24) + ' 小时' : '');
  }

  function fixStaleTimeGapInSystem(sysText) {
    var s = String(sysText || '');
    var lastAiTs = getLastCallTs('assistant');
    // 通话里 AI 还没开过口（比如刚接通第 1 句），保留主程序真实的通话前间隔
    if (!lastAiTs) return s;
    var realGap = Date.now() - lastAiTs;
    var gapRe = /\n?距离你上一次回复已经过去了[^\n]*/g;
    if (realGap > 10 * 60 * 1000) {
      var replacement = '\n距离你上一次回复已经过去了 ' + formatGapBrief(realGap) + '。请按这个时间感来说话（比如隔了很久会问候、半夜会说该睡了、饭点会提吃饭），自然就好，不要机械地报时。';
      return gapRe.test(s) ? s.replace(gapRe, replacement) : s;
    }
    return s.replace(gapRe, '');
  }

  function stripStaleLeadingGap(text) {
    return String(text || '').replace(/^\[间隔\s+[^\]]+\]\s*/, '');
  }

  function stripStaleGapOnLastUserMsg(body) {
    var lastTurnTs = getLastCallTs();
    if (!lastTurnTs || (Date.now() - lastTurnTs > 30 * 60 * 1000)) return false;
    var changed = false;
    // OpenAI 格式: body.messages
    if (body && Array.isArray(body.messages)) {
      for (var i = body.messages.length - 1; i >= 0; i--) {
        var m = body.messages[i];
        if (!m || m.role !== 'user') continue;
        if (typeof m.content === 'string') {
          var n1 = stripStaleLeadingGap(m.content);
          if (n1 !== m.content) { m.content = n1; changed = true; }
        } else if (Array.isArray(m.content)) {
          for (var j = 0; j < m.content.length; j++) {
            var part = m.content[j];
            if (part && part.type === 'text' && typeof part.text === 'string') {
              var n2 = stripStaleLeadingGap(part.text);
              if (n2 !== part.text) { part.text = n2; changed = true; }
              break;
            }
          }
        }
        break;
      }
    }
    // Gemini 格式: body.contents
    if (body && Array.isArray(body.contents)) {
      for (var k = body.contents.length - 1; k >= 0; k--) {
        var c = body.contents[k];
        if (!c || (c.role && c.role !== 'user')) continue;
        if (Array.isArray(c.parts)) {
          for (var p = 0; p < c.parts.length; p++) {
            var pt = c.parts[p];
            if (pt && typeof pt.text === 'string') {
              var n3 = stripStaleLeadingGap(pt.text);
              if (n3 !== pt.text) { pt.text = n3; changed = true; }
              break;
            }
          }
        }
        break;
      }
    }
    return changed;
  }

  /* -------------------- 调用 LLM 生成通话回复 -------------------- */
  function buildCallSystemAddon() {
    var isVid = state.mode === 'video';
    var spNames = (state.assets.sprites || []).map(function (s) { return s.name; }).filter(Boolean);
    var bgNames = (state.assets.bgs || []).map(function (b) { return b.name; }).filter(Boolean);
    var curSp = state.assets.sprites[state.assets.spriteIdx] ? state.assets.sprites[state.assets.spriteIdx].name : '';
    var curBg = state.assets.bgs[state.assets.bgIdx] ? state.assets.bgs[state.assets.bgIdx].name : '';

    var lines = [
      '\n\n【当前状态：实时' + (isVid ? '视频通话' : '语音通话') + '中（已通话 ' + fmtTimer(state.durationSec) + '）】',
      '- 你正在和对方通电话，每一句话都会直接念出来。按你平时的人设和聊天习惯自然说话即可，不要写括号里的旁白或动作描写，也不要输出 <状态>、<心声>、<朋友圈> 等标签。',
      (ttsReadyNow() && window.ttsCfg().format === 'elevenlabs'
        ? '- 当前使用 ElevenLabs 语音：可自然夹带少量英文方括号语气词如 [sighs] [laughs] [whispers] 来控制情绪与停顿（字幕会自动隐藏）。'
        : '- 当前使用 OpenAI 兼容语音：如需控制音量/语速/情绪强度，可在回复开头写 [语气:语速放慢，轻声带着点委屈]（不会读出）；正文里可自然穿插声音表情标签（字幕会自动隐藏），请从词表原样选用：' + (Array.isArray(window.TTS_TAGS) ? window.TTS_TAGS.map(function (x) { return '[' + x + ']'; }).join('、') : '[笑]、[轻笑]、[叹气]、[喘息]、[耳语]、[停顿]、[哽咽]、[闷哼]') + '。')
    ];
    lines.push(isVid
      ? '- 如想关闭画面切回语音通话，可在回复里写 [切到语音通话]。'
      : '- 如想打开画面切到视频通话，可在回复里写 [切到视频通话]。');
    lines.push('- 如果觉得聊完了、要忙了或想主动挂掉电话，可在说完道别后加上 [挂断电话]（系统会等你把告别说完再自动挂断）。');
    if (isVid && (spNames.length || bgNames.length)) {
      if (spNames.length) lines.push('- 可用立绘：' + spNames.join('、') + (curSp ? ('（当前：' + curSp + '）') : '') + '。需要切换表情/姿势时在回复开头写 [立绘:名称]。');
      if (bgNames.length) lines.push('- 可用场景：' + bgNames.join('、') + (curBg ? ('（当前：' + curBg + '）') : '') + '。需要切换画面背景时写 [场景:名称]。');
    }
    return lines.join('\n');
  }

  async function triggerAiReply(autoHint, isAutoNudge, opts) {
    var isOutgoingRing = !!(opts && opts.isOutgoingRing);
    if (isOutgoingRing ? state.phase !== 'outgoing' : state.phase !== 'connected') return;
    if (state.busyLLM) {
      // 用户主动点击回复时，若当前只是后台冷场主动搭话在请求，立即让路打断它，绝不卡住用户
      if (!isAutoNudge && state.busyIsAutoNudge) {
        if (state.abortCtrl) { try { state.abortCtrl.abort(); } catch (_) {} state.abortCtrl = null; }
        stopCallTts();
        state.busyLLM = false;
        state.busyIsAutoNudge = false;
      } else {
        return;
      }
    }
    state.idleSec = 0;
    if (!isAutoNudge) state.idleNudgeCount = 0;
    var char = state.charObj || window.cur;
    if (!char || typeof window.buildPrompt !== 'function' || typeof window.callLLM !== 'function') {
      notify('当前无法连接模型接口');
      return;
    }

    // 把文本框里还没点的文字也一并收进来
    if (ui.textIn && ui.textIn.value.trim()) commitTypedInput();

    var reqId = ++state.llmReqSeq;
    state.busyLLM = true;
    state.busyIsAutoNudge = !!isAutoNudge;
    updateInputModeUi();
    stopCallTts();

    var pendingSnapshot = state.pendingUser.splice(0);
    updateInputModeUi();

    try {
      var prompt = await window.buildPrompt(char, { preview: true });
      var sys = fixStaleTimeGapInSystem(String(prompt.system || '')) + buildCallSystemAddon();
      var msgs = Array.isArray(prompt.messages) ? prompt.messages.slice() : [];

      // 追加本次通话内已经发生的轮次（不写进全局历史，只供本次通话连贯记忆；超过 30 分钟真实冷场才打 [间隔 X]）
      var priorTurns = state.sessionTurns.slice(0, Math.max(0, state.sessionTurns.length - pendingSnapshot.length));
      var prevTurnTs = 0;
      priorTurns.slice(-16).forEach(function (t) {
        var txt = cleanDisplayText(t.text || t.rawText || '');
        if (!txt) return;
        var tTs = Number(t.ts) || 0;
        if (prevTurnTs && tTs && (tTs - prevTurnTs > 30 * 60 * 1000)) {
          txt = '[间隔 ' + formatGapBrief(tTs - prevTurnTs) + '] ' + txt;
        }
        if (tTs) prevTurnTs = tTs;
        var prev = msgs.length ? msgs[msgs.length - 1] : null;
        if (prev && prev.role === t.role && typeof prev.content === 'string') {
          prev.content += '\n' + txt;
        } else {
          msgs.push({ role: t.role, content: txt });
        }
      });

      // 加入当前待回复的用户发言（支持文本或音频）
      var audioItems = [];
      if (pendingSnapshot.length) {
        var hasAudio = pendingSnapshot.some(function (x) { return !!x.wavB64; });
        if (hasAudio) {
          var parts = [];
          pendingSnapshot.forEach(function (x) {
            if (x.wavB64) {
              audioItems.push(x);
              parts.push({ type: 'audio_data', data: x.wavB64, mime: 'audio/wav' });
            } else if (x.text) {
              parts.push({ type: 'text', text: x.text });
            }
          });
          msgs.push({ role: 'user', content: parts });
          // 与主程序聊天页一致：0 额外请求顺带听写用户语音，写入通话记录和概要
          sys += '\n- 听写要求：本轮用户发来了 ' + audioItems.length + ' 条语音。请在回复最最开头按语音顺序为每条语音写一对独立的 <听写>用户原话</听写> 标签（共 ' + audioItems.length + ' 对，不要合并，也不要把你自己的回复写进标签里），然后再正常开口回复。';
        } else {
          msgs.push({ role: 'user', content: pendingSnapshot.map(function (x) { return x.text; }).join('\n') });
        }
      } else if (autoHint) {
        msgs.push({ role: 'user', content: autoHint });
      } else {
        msgs.push({ role: 'user', content: '（电话那头安静了几秒，等你开口继续说）' });
      }
      // 本轮通话没有新语音时，剥离从聊天页继承来的「# 听写（必须）」指令，防止模型把聊天页旧语音听写重新吐进通话字幕
      if (!audioItems.length) {
        sys = sys.replace(/\n*#\s*听写（必须）[\s\S]*?(?=\n#\s|\n【当前状态|$)/g, '');
      }

      var ctrl = new AbortController();
      state.abortCtrl = ctrl;
      var s = window.settings || {};
      state.inCallRequest = true;
      var reply;
      try {
        reply = await window.callLLM({
        base: s.baseUrl,
        key: s.apiKey,
        model: s.model,
        temperature: Number(s.temperature),
        maxTokens: Number(s.maxOutTokens) || 0,
        system: sys,
        messages: msgs,
        stream: !!s.stream,
        signal: ctrl.signal,
        onUsage: typeof window.saveLastUsage === 'function' ? function (u) { window.saveLastUsage(char.id, u, s.model); } : undefined
      });
      } finally {
        state.inCallRequest = false;
      }
      if (reqId === state.llmReqSeq) state.abortCtrl = null;

      if (reqId !== state.llmReqSeq) return;
      if (isOutgoingRing) {
        if (state.phase !== 'outgoing') return;
        reply = typeof window.cleanModelText === 'function' ? window.cleanModelText(reply) : String(reply || '');
        if (detectRejectTag(reply)) {
          var rejCid = state.cid;
          var rejMode = state.mode;
          stopRingtone();
          playHangupBeep();
          resetToIdle();
          notify('对方已拒绝');
          await saveCallRecordMessage(rejCid, {
            mode: rejMode,
            dir: 'out',
            status: 'rejected',
            durationSec: 0,
            summary: '对方已拒绝',
            log: []
          });
          // 如果拒接时 AI 顺带留了一句文字理由（如“在开会呢等会儿回你”），自动发一条普通文字气泡到聊天框
          var reasonTxt = cleanDisplayText(reply).replace(/^\s+|\s+$/g, '');
          if (reasonTxt && typeof window.dbPut === 'function') {
            var rm = {
              id: typeof window.uid === 'function' ? window.uid('m') : ('m_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
              characterId: rejCid,
              role: 'assistant',
              type: 'text',
              content: reasonTxt,
              ts: Date.now() + 10
            };
            try {
              await window.dbPut('messages', rm);
              if (window.cur && window.cur.id === rejCid) {
                var rBox = document.getElementById('msgs');
                if (rBox && typeof window.msgNode === 'function') {
                  var rNode = window.msgNode(rm);
                  if (rNode) { rBox.appendChild(rNode); rBox.scrollTop = rBox.scrollHeight; }
                }
              }
            } catch (_) {}
          }
          return;
        }
        // AI 愿意接听：停响铃、进入接通状态并立刻播报开场白
        stopRingtone();
        state.phase = 'connected';
        startTimer();
        renderStageVisuals();
      } else {
        if (state.phase !== 'connected') return;
      }
      reply = typeof window.cleanModelText === 'function' ? window.cleanModelText(reply) : String(reply || '');

      // 剥离全部 <听写> 标签：仅回填给本轮通话里的用户语音，绝不把多余的聊天页听写拼回 AI 字幕或语音里
      if (audioItems.length || /<听写>/.test(reply)) {
        var dict = extractCallDictation(reply);
        audioItems.forEach(function (item, idx) {
          var txt = dict.texts[idx];
          if (txt && item.turnRef) {
            item.turnRef.text = txt;
            item.turnRef.rawText = txt;
          }
        });
        reply = dict.reply;
      }

      // 解析并自动切换立绘 / 场景
      var dir = parseAssetDirectives(reply);
      var changed = false;
      if (dir.sprite) {
        var sIdx = matchAssetByName(state.assets.sprites, dir.sprite);
        if (sIdx >= 0 && sIdx !== state.assets.spriteIdx) {
          state.assets.spriteIdx = sIdx;
          changed = true;
        }
      }
      if (dir.bg) {
        var bIdx = matchAssetByName(state.assets.bgs, dir.bg);
        if (bIdx >= 0 && bIdx !== state.assets.bgIdx) {
          state.assets.bgIdx = bIdx;
          changed = true;
        }
      }
      if (changed) {
        saveCharVn(state.cid, state.assets);
        renderStageVisuals();
      }

      // 解析并执行 AI 主动切换语音/视频模式与主动挂断
      var callCtrl = parseCallControlDirectives(reply);
      if (callCtrl.switchMode) applyCallModeSwitch(callCtrl.switchMode);

      var lines = splitSentences(reply);
      if (!lines.length) {
        if (callCtrl.hangup && state.phase === 'connected') {
          notify('对方已挂断');
          await endCall('ended');
          return;
        }
        if (!callCtrl.switchMode) notify('对方没有说话');
        return;
      }

      var joinedRaw = lines.join('\n');
      state.sessionTurns.push({
        role: 'assistant',
        text: cleanDisplayText(joinedRaw),
        rawText: joinedRaw,
        ts: Date.now()
      });
      saveActiveCallDraft();

      // 模型文本已生成完毕，立刻解除请求锁，允许用户随时插话或点回复（冷场计时仍受 state.playingTts 保护不会冲突）
      if (reqId === state.llmReqSeq) {
        state.busyLLM = false;
        state.busyIsAutoNudge = false;
        updateInputModeUi();
      }

      await playReplyLines(lines, char.name || '对方', extractToneInstruction(reply));

      if (callCtrl.hangup && state.phase === 'connected') {
        await new Promise(function (r) { setTimeout(r, 600); });
        if (state.phase === 'connected') {
          notify('对方已挂断');
          await endCall('ended');
        }
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      if (isOutgoingRing && state.phase === 'outgoing') {
        stopRingtone();
        resetToIdle();
      }
      notify('回复失败：' + (e && e.message ? e.message.slice(0, 48) : '请检查网络或模型设置'));
    } finally {
      if (reqId === state.llmReqSeq) {
        state.busyLLM = false;
        state.busyIsAutoNudge = false;
        state.abortCtrl = null;
        updateInputModeUi();
      }
    }
  }

  /* -------------------- 通话生命周期（呼出 / 来电 / 接通 / 挂断） -------------------- */
  function startTimer() {
    stopTimer();
    state.connectedAt = Date.now();
    state.durationSec = 0;
    state.idleSec = 0;
    state.idleNudgeCount = 0;
    ui.topTimer.textContent = '00:00';
    ui.pipTime.textContent = '00:00';
    saveActiveCallDraft();
    state.timerId = setInterval(function () {
      if (state.phase !== 'connected') return;
      state.durationSec = Math.floor((Date.now() - state.connectedAt) / 1000);
      var t = fmtTimer(state.durationSec);
      ui.topTimer.textContent = t;
      ui.pipTime.textContent = t;
      if (state.durationSec > 0 && state.durationSec % 10 === 0) saveActiveCallDraft();
    }, 1000);
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  async function startOutgoingCall(mode) {
    var char = window.cur;
    if (!char || !char.id) { notify('请先打开一个角色聊天'); return; }
    if (state.phase !== 'idle') { expandCall(); return; }

    state.cid = char.id;
    state.charObj = char;
    state.mode = mode === 'voice' ? 'voice' : 'video';
    state.dir = 'out';
    state.phase = 'outgoing';
    state.minimized = false;
    state.sessionTurns = [];
    state.pendingUser = [];
    state.ttsWarned = false;
    state.assets = await loadCharVn(char.id);

    if (typeof window.muHold === 'function') window.muHold('xqcall');
    if (typeof window.ttsStop === 'function') window.ttsStop();

    clearLyrics();
    ui.ov.classList.add('show');
    ui.pip.classList.remove('show');
    renderStageVisuals();
    updateHeaderBtnState();
    startRingtone('outgoing');

    // 保持响铃并由 AI 结合人设/情绪/当下状态决定接听或拒接（0 额外请求）
    setTimeout(function () {
      if (state.phase !== 'outgoing') return;
      var callType = state.mode === 'video' ? '视频' : '语音';
      triggerAiReply(
        '（我刚给你拨通了' + callType + '电话，电话正在响铃。请完全结合你的人设、刚才聊天的情绪和当下状态决定要不要接：'
        + '如果你现在不想接、在生气、正在忙或不方便接听，请在回复最开头写 [拒绝通话] 挂断电话（后面可以顺便附一句发到文字聊天框的简短理由，也可以只写 [拒绝通话] 不留文字）；'
        + '如果你愿意接听，就直接自然地接起电话开口打招呼，不要写 [拒绝通话]。）',
        false,
        { isOutgoingRing: true }
      );
    }, 600);
  }

  async function startIncomingCall(mode, charObj, openingText) {
    if (state.phase !== 'idle') return;
    var char = charObj || window.cur;
    if (!char || !char.id) return;

    state.cid = char.id;
    state.charObj = char;
    state.mode = mode === 'voice' ? 'voice' : 'video';
    state.dir = 'in';
    state.phase = 'incoming';
    state.minimized = false;
    state.sessionTurns = [];
    state.pendingUser = [];
    state.incomingOpening = openingText || '';
    state.ttsWarned = false;
    state.assets = await loadCharVn(char.id);

    if (typeof window.muHold === 'function') window.muHold('xqcall');
    if (typeof window.ttsStop === 'function') window.ttsStop();

    clearLyrics();
    ui.ov.classList.add('show');
    ui.pip.classList.remove('show');
    renderStageVisuals();
    updateHeaderBtnState();
    startRingtone('incoming');
  }

  function acceptIncomingCall() {
    if (state.phase !== 'incoming') return;
    stopRingtone();
    state.phase = 'connected';
    startTimer();
    renderStageVisuals();
    if (state.incomingOpening) {
      var lines = splitSentences(state.incomingOpening);
      if (lines.length) {
        state.sessionTurns.push({
          role: 'assistant',
          text: cleanDisplayText(lines.join('\n')),
          rawText: lines.join('\n'),
          ts: Date.now()
        });
        playReplyLines(lines, (state.charObj && state.charObj.name) || '对方');
        return;
      }
    }
    triggerAiReply('（你主动给我打来了' + (state.mode === 'video' ? '视频' : '语音') + '电话，我刚接听，你开口说第一句话）');
  }

  async function declineIncomingCall() {
    stopRingtone();
    var cid = state.cid;
    var mode = state.mode;
    resetToIdle();
    await saveCallRecordMessage(cid, {
      mode: mode,
      dir: 'in',
      status: 'declined',
      durationSec: 0,
      summary: '已拒绝来电',
      log: []
    });
  }

  async function endCall(status) {
    var wasConnected = state.phase === 'connected';
    var cid = state.cid;
    var mode = state.mode;
    var dir = state.dir;
    var dur = wasConnected ? Math.max(1, state.durationSec || Math.round((Date.now() - state.connectedAt) / 1000)) : 0;
    var turns = state.sessionTurns.slice();

    stopRingtone();
    stopTimer();
    stopCallTts();
    stopVoiceRecord();
    if (state.abortCtrl) {
      try { state.abortCtrl.abort(); } catch (_) {}
      state.abortCtrl = null;
    }
    playHangupBeep();
    resetToIdle();

    if (wasConnected) {
      var charObj = state.charObj || window.cur;
      var charName = (charObj && charObj.name) || '对方';
      var localSum = buildLocalSummary(turns);
      var savedMsg = await saveCallRecordMessage(cid, {
        mode: mode,
        dir: dir,
        status: 'ended',
        durationSec: dur,
        summary: localSum,
        log: turns
      });
      // 方案 A：挂断后后台自动用副 API（未配置则用主 API）生成 150~350 字详细通话纪要，写回记录供后续聊天与记忆库使用
      if (savedMsg && turns.length >= 2) {
        refineSummaryAsync(savedMsg, turns, charName);
      }
    } else if (status === 'cancelled') {
      await saveCallRecordMessage(cid, {
        mode: mode,
        dir: dir,
        status: 'cancelled',
        durationSec: 0,
        summary: '已取消通话',
        log: []
      });
    }
  }

  function resetToIdle() {
    clearActiveCallDraft();
    state.phase = 'idle';
    state.minimized = false;
    state.busyLLM = false;
    state.sessionTurns = [];
    state.pendingUser = [];
    state.incomingOpening = '';
    ui.ov.classList.remove('show');
    ui.pip.classList.remove('show');
    updateHeaderBtnState();
    if (typeof window.muRelease === 'function') window.muRelease('xqcall');
  }

  function minimizeCall() {
    if (state.phase === 'idle') return;
    state.minimized = true;
    ui.ov.classList.remove('show');
    renderPipVisuals();
    ui.pip.classList.add('show');
    ui.pipTime.textContent = fmtTimer(state.durationSec);
  }

  function expandCall() {
    if (state.phase === 'idle') return;
    state.minimized = false;
    ui.pip.classList.remove('show');
    ui.ov.classList.add('show');
    renderStageVisuals();
  }

  /* -------------------- 意外退出自动存档与重进自动挂断补存 -------------------- */
  function saveActiveCallDraft() {
    if (state.phase !== 'connected' || !state.cid) return;
    try {
      var dur = Math.max(1, state.durationSec || (state.connectedAt ? Math.round((Date.now() - state.connectedAt) / 1000) : 1));
      var payload = {
        cid: state.cid,
        mode: state.mode || 'voice',
        dir: state.dir || 'out',
        durationSec: dur,
        updatedAt: Date.now(),
        turns: (state.sessionTurns || []).slice(-120).map(function (t) {
          return { role: t.role, text: t.text || '', rawText: t.rawText || t.text || '', ts: t.ts || Date.now() };
        })
      };
      localStorage.setItem(ACTIVE_CALL_DRAFT_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function clearActiveCallDraft() {
    try { localStorage.removeItem(ACTIVE_CALL_DRAFT_KEY); } catch (_) {}
  }

  var _draftRecoveryStarted = false;
  function recoverInterruptedCall(attempt) {
    if (_draftRecoveryStarted && !attempt) return;
    var raw = '';
    try { raw = localStorage.getItem(ACTIVE_CALL_DRAFT_KEY) || ''; } catch (_) { return; }
    if (!raw) return;
    // 必须等 core.js 的 IndexedDB (window.db) 真正打开后再写入，否则 dbPut 会因为 db===null 静默失败
    if (typeof window.dbPut !== 'function' || !window.db) {
      if ((attempt || 0) < 35) {
        _draftRecoveryStarted = true;
        setTimeout(function () { recoverInterruptedCall((attempt || 0) + 1); }, 300);
      }
      return;
    }
    _draftRecoveryStarted = true;
    var draft = null;
    try { draft = JSON.parse(raw); } catch (_) { clearActiveCallDraft(); return; }
    if (!draft || !draft.cid) { clearActiveCallDraft(); return; }
    var turns = Array.isArray(draft.turns) ? draft.turns : [];
    var localSum = buildLocalSummary(turns);
    saveCallRecordMessage(draft.cid, {
      mode: draft.mode || 'voice',
      dir: draft.dir || 'out',
      status: 'ended',
      durationSec: Math.max(1, Number(draft.durationSec) || 1),
      summary: localSum,
      log: turns,
      ts: draft.updatedAt || Date.now()
    }).then(function (saved) {
      if (saved) {
        // 确认真正写进数据库后才清理草稿，绝不提前删掉导致丢失
        clearActiveCallDraft();
        notify('已自动保存上次意外中断的通话记录');
        if (turns.length >= 2) {
          var cName = (window.cur && window.cur.id === draft.cid && window.cur.name) || '对方';
          refineSummaryAsync(saved, turns, cName);
        }
      } else if ((attempt || 0) < 35) {
        setTimeout(function () { recoverInterruptedCall((attempt || 0) + 1); }, 500);
      }
    });
  }

  /* -------------------- 写入单条干净通话记录（不撑爆上下文） -------------------- */
  async function saveCallRecordMessage(cid, rec) {
    if (!cid || typeof window.dbPut !== 'function') return null;
    var modeTxt = rec.mode === 'video' ? '视频通话' : '语音通话';
    var contentLine;
    if (rec.status === 'ended') {
      contentLine = '[' + modeTxt + ' ' + fmtTimer(rec.durationSec) + '] 概要：' + (rec.summary || '简短通话');
    } else if (rec.status === 'rejected') {
      contentLine = '[对方已拒绝' + modeTxt + ']';
    } else if (rec.status === 'declined') {
      contentLine = '[已拒绝' + modeTxt + ']';
    } else {
      contentLine = '[已取消' + modeTxt + ']';
    }

    var m = {
      id: typeof window.uid === 'function' ? window.uid('m') : ('m_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
      characterId: cid,
      role: rec.dir === 'in' ? 'assistant' : 'user',
      type: 'text',
      content: contentLine,
      ts: rec.ts || Date.now(),
      meta: {
        callRecord: {
          mode: rec.mode,
          dir: rec.dir,
          status: rec.status,
          durationSec: rec.durationSec,
          summary: rec.summary || '',
          log: (rec.log || []).map(function (x) {
            return { role: x.role, text: x.text, rawText: x.rawText, ts: x.ts };
          })
        }
      }
    };

    try {
      await window.dbPut('messages', m);
      if (window.cur && window.cur.id === cid) {
        var box = document.getElementById('msgs');
        if (box && typeof window.msgNode === 'function') {
          var node = window.msgNode(m);
          if (node) {
            box.appendChild(node);
            box.scrollTop = box.scrollHeight;
          }
        }
      }
      return m;
    } catch (_) {
      return null;
    }
  }

  function getSummaryApiCfg() {
    var s = window.settings || {};
    if (typeof window.secondaryApi === 'function') {
      try {
        var sec = window.secondaryApi();
        if (sec && sec.base && sec.model) return sec;
      } catch (_) {}
    }
    return {
      base: s.secBaseUrl || s.baseUrl || '',
      key: s.secBaseUrl ? (s.secApiKey || '') : (s.apiKey || ''),
      model: s.secModel || s.model || ''
    };
  }

  async function generateDetailedCallSummary(turns, charName) {
    var api = getSummaryApiCfg();
    var s = window.settings || {};
    if (!api.base || !api.model || typeof window.callLLM !== 'function') return '';
    var lines = (turns || []).slice(-100).map(function (t) {
      var txt = cleanDisplayText(t.text || t.rawText || '').replace(/\s+/g, ' ').trim();
      if (!txt || /^🎤/.test(txt)) return '';
      return (t.role === 'user' ? '用户' : (charName || '对方')) + '：' + txt;
    }).filter(Boolean);
    if (!lines.length) return '';
    var transcript = lines.join('\n');
    if (transcript.length > 12000) transcript = transcript.slice(-12000);
    var temp = (s.memTemp != null && s.memTemp !== '' && !isNaN(Number(s.memTemp))) ? Number(s.memTemp) : 0.25;
    var prevInCall = state.inCallRequest;
    state.inCallRequest = true;
    var out = '';
    try {
      out = await window.callLLM({
        base: api.base,
        key: api.key,
        model: api.model,
        temperature: temp,
        maxTokens: Number(s.maxOutTokens) || 0,
        system: '你是客观的通话纪要整理助手。请把下面这通语音/视频通话的完整对话整理成一段条理清晰、信息完整的中文纪要（150~350字；如果对话本来就很短，就按实际内容如实精简，不要编造）：\n- 覆盖聊过的所有主要话题、关键细节、双方态度与情绪变化，以及达成的约定或决定；\n- 直接输出纯文本纪要，不要加“概要：”等前缀，不要分点编号，不要使用 Markdown 符号。',
        messages: [{ role: 'user', content: transcript }],
        stream: !!s.stream
      });
    } finally {
      state.inCallRequest = prevInCall;
    }
    return String(out || '').replace(/\s+/g, ' ').replace(/^(?:通话)?(?:概要|纪要|总结)[：:]\s*/, '').trim();
  }

  async function refineSummaryAsync(msgObj, turns, charName) {
    try {
      if (!msgObj || !msgObj.id || !msgObj.meta || !msgObj.meta.callRecord) return;
      var sum = await generateDetailedCallSummary(turns, charName);
      if (!sum || sum.length > 2000) return;
      var rec = msgObj.meta.callRecord;
      rec.summary = sum;
      var modeTxt = rec.mode === 'video' ? '视频通话' : '语音通话';
      msgObj.content = '[' + modeTxt + ' ' + fmtTimer(rec.durationSec) + '] 概要：' + sum;
      await window.dbPut('messages', msgObj);
      var sumEl = document.getElementById('xqcall-sh-sum');
      if (sumEl && sumEl.isConnected) {
        sumEl.textContent = '概要：' + sum;
      }
      notify('通话纪要已自动生成');
    } catch (_) {}
  }

  /* -------------------- 接管 msgNode：把通话记录渲染为微信通话气泡 -------------------- */
  function installMsgNodeHook() {
    if (window.__xqcallMsgHooked || typeof window.msgNode !== 'function') return;
    window.__xqcallMsgHooked = true;
    var origMsgNode = window.msgNode;
    window.msgNode = function (m) {
      var node = origMsgNode.apply(this, arguments);
      if (!node || !m || !m.meta || !m.meta.callRecord) return node;
      var rec = m.meta.callRecord;
      var bub = node.querySelector('.bubble');
      if (!bub) return node;

      var modeTxt = rec.mode === 'video' ? '视频通话' : '语音通话';
      var label;
      if (rec.status === 'ended') label = '通话时长 ' + fmtTimer(rec.durationSec);
      else if (rec.status === 'rejected') label = '对方已拒绝';
      else if (rec.status === 'declined') label = '已拒绝' + modeTxt;
      else label = '已取消' + modeTxt;

      bub.innerHTML = '';
      var wrap = document.createElement('div');
      wrap.className = 'xqcall-bubble';
      wrap.innerHTML =
        '<span class="xqcall-bubble-ico">' + (rec.mode === 'video' ? ICO.video : ICO.phone) + '</span>' +
        '<span class="xqcall-bubble-txt">' + escHtml(label) + '</span>' +
        (rec.log && rec.log.length ? '<span class="xqcall-bubble-sub">查看</span>' : '');
      wrap.onclick = function (e) {
        e.stopPropagation();
        openCallLogSheet(rec, (window.cur && window.cur.name) || '对方', m.id);
      };
      bub.appendChild(wrap);
      return node;
    };
  }

  /* -------------------- AI 主动来电：fetch 系统提示词轻量注入 + #msgs 监听 -------------------- */
  function installFetchHook() {
    if (window.__xqcallFetchHooked || typeof window.fetch !== 'function') return;
    window.__xqcallFetchHooked = true;
    var origFetch = window.fetch;
    window.fetch = function (input, init) {
      try {
        if (!state.inCallRequest && init && typeof init.body === 'string' && init.method && init.method.toUpperCase() === 'POST') {
          var urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
          var isChatApi = /chat\/completions|generateContent|messages/i.test(urlStr);
          if (isChatApi) {
            var body = JSON.parse(init.body);
            var hint = '';
            if (state.phase === 'idle') {
              hint = '\n[通话能力] 如剧情非常自然地需要直接给对方打电话，可在回复末尾附带 [发起视频通话] 或 [发起语音通话]（仅在确实要打电话时使用，不要频繁触发）。';
            } else if (state.phase === 'connected' && (!window.cur || !state.cid || window.cur.id === state.cid)) {
              var modeTxt = state.mode === 'video' ? '视频通话' : '语音通话';
              var recentCall = state.sessionTurns.slice(-12).map(function (t) {
                return (t.role === 'user' ? '对方(语音)' : '你(语音)') + '：' + cleanDisplayText(t.text || t.rawText || '');
              }).join('\n');
              hint = '\n\n【实时连麦同步】你和对方此刻正连着' + modeTxt + '（已通话 ' + fmtTimer(state.durationSec) + '），对方把通话收成了悬浮窗并在文字聊天框发消息给你。\n'
                + (recentCall ? ('刚才电话里刚聊的内容：\n' + recentCall + '\n') : '')
                + '你可以自由决定怎么回应：\n'
                + '- 如果这句话你是直接在电话里开口说的，请在回复最前面加上 [通话回复]（程序会直接用语音念出并在通话字幕显示，不在文字框刷屏）。\n'
                + '- 如果这句话你是打字发在文字聊天框的，就直接正常输出文字，不要加 [通话回复]。';
            }
            if (hint) {
              var bodyChanged = false;
              var inActiveCall = state.phase === 'connected' && (!window.cur || !state.cid || window.cur.id === state.cid);
              var tagKey = state.phase === 'idle' ? '[通话能力]' : '【实时连麦同步】';
              if (Array.isArray(body.messages) && body.messages.length && body.messages[0].role === 'system' && typeof body.messages[0].content === 'string') {
                if (inActiveCall) {
                  var fixedOaiSys = fixStaleTimeGapInSystem(body.messages[0].content);
                  if (fixedOaiSys !== body.messages[0].content) { body.messages[0].content = fixedOaiSys; bodyChanged = true; }
                }
                if (body.messages[0].content.indexOf(tagKey) < 0) {
                  body.messages[0].content += hint;
                  bodyChanged = true;
                }
              } else if (body.systemInstruction && Array.isArray(body.systemInstruction.parts) && body.systemInstruction.parts[0] && typeof body.systemInstruction.parts[0].text === 'string') {
                if (inActiveCall) {
                  var fixedGemSys = fixStaleTimeGapInSystem(body.systemInstruction.parts[0].text);
                  if (fixedGemSys !== body.systemInstruction.parts[0].text) { body.systemInstruction.parts[0].text = fixedGemSys; bodyChanged = true; }
                }
                if (body.systemInstruction.parts[0].text.indexOf(tagKey) < 0) {
                  body.systemInstruction.parts[0].text += hint;
                  bodyChanged = true;
                }
              }
              if (inActiveCall && stripStaleGapOnLastUserMsg(body)) {
                bodyChanged = true;
              }
              if (bodyChanged) {
                init = Object.assign({}, init, { body: JSON.stringify(body) });
              }
            }
          }
        }
      } catch (_) {}
      return origFetch.call(this, input, init);
    };
  }

  function observeIncomingCalls() {
    var box = document.getElementById('msgs');
    if (!box || box.__xqcallObserved) return;
    box.__xqcallObserved = true;

    // 页面首次打开时把历史消息都标为已处理，避免把旧消息当新来电弹出
    box.querySelectorAll('.row[data-id]').forEach(function (el) {
      var id = el.getAttribute('data-id');
      if (id) state.handledIncomingIds[id] = true;
      stripIncomingTagFromRow(el);
    });

    // 连续气泡合并拦截 + 单并发边播边预拉队列：
    // 1) AI 在回复开头写了 [通话回复] 后，后续被拆成多个气泡的消息也一并隐藏并转入通话
    // 2) 全局最多只有 1 条 TTS 请求在飞，播上一句时提前合成下一句，彻底去掉句间干等
    var burstActive = false;
    var burstLastAt = 0;
    var burstTimer = null;
    var burstLines = [];
    var burstTone = '';
    var burstHangup = false;
    var burstTurnRef = null;
    var qPlaying = false;
    var qInFlight = false;
    var qPrefetch = null; // { subLines, promise }
    var qToken = 0;
    var BURST_WINDOW_MS = 6500;
    var BURST_DEBOUNCE_MS = 320;

    function resetCallReplyBurst() {
      burstActive = false;
      burstLastAt = 0;
      burstTurnRef = null;
      if (burstTimer) { clearTimeout(burstTimer); burstTimer = null; }
      if (!qPlaying) {
        burstLines = [];
        burstTone = '';
        burstHangup = false;
        qPrefetch = null;
        qInFlight = false;
      }
    }

    function takeNextBurstBatch() {
      if (!burstLines.length) return [];
      var packed = buildTtsBatches(burstLines, 48);
      var sub = packed[0] || [];
      if (sub.length) burstLines.splice(0, sub.length);
      return sub;
    }

    function startTtsFetchForBatch(subLines, token, toneIns) {
      var curCfg = ttsReadyNow() ? window.ttsCfg() : null;
      if (!curCfg || !state.prefs.autoTts) return Promise.resolve(null);
      var joined = subLines.join(' ');
      var prep = prepareTtsCall(joined, curCfg, toneIns);
      if (!prep.text) return Promise.resolve(null);
      qInFlight = true;
      var p = (async function () {
        try {
          for (var attempt = 0; attempt < 2; attempt++) {
            if (token !== state.playToken || state.phase !== 'connected' || !state.prefs.autoTts) return null;
            try {
              var resBlob = await window.ttsBlob(prep.text, curCfg, prep.instructions || undefined);
              if (resBlob) return resBlob;
            } catch (_) {}
            if (attempt === 0) await waitMs(750);
          }
          return null;
        } finally {
          qInFlight = false;
        }
      })();
      return p;
    }

    function maybePrefetchNextBurst(token) {
      if (!qPlaying || qInFlight || qPrefetch) return;
      if (token !== state.playToken || state.phase !== 'connected') return;
      if (!state.prefs.autoTts || !ttsReadyNow() || !burstLines.length) return;
      var nextSub = takeNextBurstBatch();
      if (!nextSub.length) return;
      qPrefetch = {
        subLines: nextSub,
        promise: startTtsFetchForBatch(nextSub, token, burstTone)
      };
    }

    async function runBurstQueue() {
      burstTimer = null;
      if (qPlaying) {
        maybePrefetchNextBurst(qToken);
        return;
      }
      if (state.phase !== 'connected') {
        burstLines = [];
        burstTone = '';
        burstHangup = false;
        qPrefetch = null;
        qInFlight = false;
        return;
      }
      if (!burstLines.length && !qPrefetch) {
        if (burstHangup) {
          burstHangup = false;
          setTimeout(function () {
            if (state.phase === 'connected') { notify('对方已挂断'); endCall('ended'); }
          }, 600);
        }
        return;
      }

      qPlaying = true;
      stopCallTts();
      state.lyricUserScrolled = false;
      var token = state.playToken;
      qToken = token;
      state.playingTts = true;
      var charName = (state.charObj && state.charObj.name) || '对方';

      if (state.prefs.autoTts && !ttsReadyNow() && !state.ttsWarned) {
        state.ttsWarned = true;
        notify('未配置语音合成，当前以字幕模式通话');
      }

      try {
        while (token === state.playToken && state.phase === 'connected' && (qPrefetch || burstLines.length)) {
          var subLines = null;
          var blobPromise = null;
          if (qPrefetch) {
            subLines = qPrefetch.subLines;
            blobPromise = qPrefetch.promise;
            qPrefetch = null;
          } else {
            subLines = takeNextBurstBatch();
            if (!subLines.length) break;
          }

          var canSpeakNow = state.prefs.autoTts && ttsReadyNow();
          if (!canSpeakNow) {
            await rollLyricsSilently(subLines, charName, token);
            continue;
          }

          pushLyric(subLines[0], charName, subLines[0], false);
          if (!blobPromise) {
            blobPromise = startTtsFetchForBatch(subLines, token, burstTone);
          }
          var blob = await blobPromise;
          if (token !== state.playToken || state.phase !== 'connected') break;

          if (!state.prefs.autoTts) {
            await waitMs(Math.min(2200, Math.max(900, visibleLen(subLines[0]) * 110)));
            if (subLines.length > 1) await rollLyricsSilently(subLines.slice(1), charName, token);
            continue;
          }
          if (!blob) {
            await waitMs(Math.min(3400, Math.max(1400, visibleLen(subLines[0]) * 135)));
            if (subLines.length > 1) await rollLyricsSilently(subLines.slice(1), charName, token);
            continue;
          }

          // 当前句已拿到音频准备播放，立刻单并发预拉下一批（最多 1 条在途请求）
          maybePrefetchNextBurst(token);

          if (subLines.length <= 1) {
            await playBlobAudio(blob, token);
          } else {
            var weights = subLines.map(function (s) { return Math.max(4, visibleLen(s)) + 2.5; });
            var totalW = weights.reduce(function (acc, w) { return acc + w; }, 0);
            var thresholds = [];
            var cum = 0;
            for (var j = 0; j < weights.length; j++) {
              thresholds.push(cum / totalW);
              cum += weights[j];
            }
            var shownIdx = 0;
            var estTotalSec = Math.max(2.5, totalW * 0.17);
            await playBlobAudio(blob, token, function (ratio, curSec) {
              if (token !== state.playToken || state.phase !== 'connected') return;
              var r = ratio >= 0 ? ratio : Math.min(0.99, (curSec || 0) / estTotalSec);
              var targetIdx = shownIdx;
              while (targetIdx + 1 < subLines.length && r >= thresholds[targetIdx + 1]) {
                targetIdx++;
              }
              if (targetIdx > shownIdx) {
                shownIdx = targetIdx;
                pushLyric(subLines[shownIdx], charName, subLines[shownIdx], false);
              }
            });
            if (token === state.playToken && state.phase === 'connected' && !state.prefs.autoTts && shownIdx + 1 < subLines.length) {
              await rollLyricsSilently(subLines.slice(shownIdx + 1), charName, token);
            }
          }

          // 句间保留 320ms 自然换气停顿
          if (token === state.playToken && state.phase === 'connected' && state.prefs.autoTts && (qPrefetch || burstLines.length)) {
            await waitMs(320);
          }
        }
      } finally {
        qPlaying = false;
        if (token === state.playToken) {
          state.playingTts = false;
          setSpeakingUi(false);
        }
        var doHangup = burstHangup && !burstLines.length && !qPrefetch;
        if (token === state.playToken && state.phase === 'connected' && (qPrefetch || burstLines.length)) {
          runBurstQueue();
        } else if (doHangup && state.phase === 'connected') {
          burstHangup = false;
          setTimeout(function () {
            if (state.phase === 'connected') { notify('对方已挂断'); endCall('ended'); }
          }, 600);
        }
      }
    }

    var mo = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        m.addedNodes.forEach(function (node) {
          if (!node || node.nodeType !== 1 || !node.classList.contains('row')) return;
          var id = node.getAttribute('data-id');
          if (!id) return;
          if (node.classList.contains('me')) {
            // 用户在聊天框发了新消息，结束上一轮 [通话回复] 的连续拦截窗口
            resetCallReplyBurst();
            return;
          }

          var bub = node.querySelector('.bubble');
          if (!bub) return;
          var rawText = bub.textContent || '';

          // 非实时新到达的气泡（退出再进聊天页/翻历史重渲染的气泡没有 pop 类）：只清理残留标签，绝不重弹来电
          var isLiveNew = node.classList.contains('pop');
          if (!isLiveNew) {
            state.handledIncomingIds[id] = true;
            stripIncomingTagFromRow(node);
            return;
          }
          if (isIncomingHandled(id)) {
            stripIncomingTagFromRow(node);
            return;
          }
          markIncomingHandled(id);

          // 情况 A：连麦中，AI 在聊天页选择了 [通话回复] → 整轮连续气泡隐藏并送入单并发边播边预拉队列
          var hasCallReplyTag = /[\[［]\s*通话回复\s*[\]］]/.test(rawText);
          var inBurstWindow = burstActive && (Date.now() - burstLastAt) < BURST_WINDOW_MS;
          if (state.phase === 'connected' && (hasCallReplyTag || inBurstWindow)) {
            state.idleSec = 0;
            state.idleNudgeCount = 0;
            var isNewBurst = hasCallReplyTag || !burstActive;
            if (isNewBurst) {
              burstTurnRef = null;
              burstTone = '';
            }
            burstActive = true;
            burstLastAt = Date.now();
            var spokenRaw = rawText.replace(/[\[［]\s*通话回复\s*[\]］]/g, '').trim();
            // 隐藏该文字气泡并把数据库里对应消息标为 hidden，避免在聊天框刷屏
            node.style.display = 'none';
            if (typeof window.dbGet === 'function' && typeof window.dbPut === 'function') {
              window.dbGet('messages', id).then(function (rec) {
                if (rec) { rec.hidden = true; window.dbPut('messages', rec); }
              }).catch(function () {});
            }
            if (spokenRaw) {
              var dir = parseAssetDirectives(spokenRaw);
              var changed = false;
              if (dir.sprite) {
                var sIdx = matchAssetByName(state.assets.sprites, dir.sprite);
                if (sIdx >= 0 && sIdx !== state.assets.spriteIdx) { state.assets.spriteIdx = sIdx; changed = true; }
              }
              if (dir.bg) {
                var bIdx = matchAssetByName(state.assets.bgs, dir.bg);
                if (bIdx >= 0 && bIdx !== state.assets.bgIdx) { state.assets.bgIdx = bIdx; changed = true; }
              }
              if (changed) { saveCharVn(state.cid, state.assets); renderStageVisuals(); }
              var chatCtrl = parseCallControlDirectives(spokenRaw);
              if (chatCtrl.switchMode) applyCallModeSwitch(chatCtrl.switchMode);
              if (chatCtrl.hangup) burstHangup = true;
              var tIns = extractToneInstruction(spokenRaw);
              if (tIns && !burstTone) burstTone = tIns;
              var lines = splitSentences(spokenRaw);
              if (lines.length) {
                var joinedSeg = lines.join('\n');
                if (!burstTurnRef) {
                  burstTurnRef = {
                    role: 'assistant',
                    text: cleanDisplayText(joinedSeg),
                    rawText: joinedSeg,
                    ts: Date.now()
                  };
                  state.sessionTurns.push(burstTurnRef);
                } else {
                  burstTurnRef.rawText = (burstTurnRef.rawText ? burstTurnRef.rawText + '\n' : '') + joinedSeg;
                  burstTurnRef.text = cleanDisplayText(burstTurnRef.rawText);
                  burstTurnRef.ts = Date.now();
                }
                saveActiveCallDraft();
                lines.forEach(function (ln) { burstLines.push(ln); });
              }
              if (qPlaying) {
                // 正在念上一句：若后台空闲，立刻提前合成新到达的这一批
                maybePrefetchNextBurst(qToken);
              } else {
                if (burstTimer) clearTimeout(burstTimer);
                burstTimer = setTimeout(runBurstQueue, BURST_DEBOUNCE_MS);
              }
            }
            return;
          }
          if (state.phase !== 'connected' && burstActive) {
            resetCallReplyBurst();
          }

          // 情况 B：空闲时，AI 主动发起 [发起视频通话] / [发起语音通话]
          var mode = detectIncomingTag(rawText);
          if (!mode) return;

          var cleanText = stripIncomingTagFromRow(node);
          if (state.phase === 'idle' && window.cur) {
            startIncomingCall(mode, window.cur, cleanText);
          }
        });
      });
    });
    mo.observe(box, { childList: true });
  }

  function stripIncomingTagFromRow(rowEl) {
    var bub = rowEl && rowEl.querySelector('.bubble');
    if (!bub) return '';
    var txt = bub.textContent || '';
    if (!detectIncomingTag(txt)) return txt;
    var cleaned = txt.replace(/[\[［]\s*发起(?:视频|语音)通话\s*[\]］]/g, '').trim();
    var id = rowEl.getAttribute('data-id');
    if (!cleaned) {
      // 该条消息仅包含发起通话指令，直接隐藏整行并在库中标为 hidden，避免留下空白气泡
      rowEl.style.display = 'none';
      if (id && typeof window.dbGet === 'function' && typeof window.dbPut === 'function') {
        window.dbGet('messages', id).then(function (rec) {
          if (rec && !rec.hidden) { rec.hidden = true; window.dbPut('messages', rec); }
        }).catch(function () {});
      }
      return '';
    }
    // 仅替换纯文本节点，不破坏引用框或按钮，并把清洗后的正文写回库中
    bub.childNodes.forEach(function (n) {
      if (n.nodeType === 3 && n.nodeValue) {
        n.nodeValue = n.nodeValue.replace(/[\[［]\s*发起(?:视频|语音)通话\s*[\]］]/g, '').trim();
      }
    });
    if (id && typeof window.dbGet === 'function' && typeof window.dbPut === 'function') {
      window.dbGet('messages', id).then(function (rec) {
        if (rec && typeof rec.content === 'string' && detectIncomingTag(rec.content)) {
          rec.content = rec.content.replace(/[\[［]\s*发起(?:视频|语音)通话\s*[\]］]/g, '').trim();
          window.dbPut('messages', rec);
        }
      }).catch(function () {});
    }
    return cleaned;
  }

  /* -------------------- 通话中自动静音聊天消息提示音 -------------------- */
  function installNotifyMuteHook() {
    if (window.__xqcallNotifyHooked || typeof window.playNotify !== 'function') return;
    window.__xqcallNotifyHooked = true;
    var origPlayNotify = window.playNotify;
    window.playNotify = function () {
      // 正在响铃或通话中时静音聊天页提示音，避免叮叮叮打断通话，挂断后自动恢复
      if (state.phase && state.phase !== 'idle') return;
      return origPlayNotify.apply(this, arguments);
    };
  }

  function escHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escAttr(s) {
    return escHtml(s).replace(/"/g, '&quot;');
  }

  /* -------------------- 初始化与保活监听 -------------------- */
  function boot() {
    injectStyles();
    buildDom();
    injectHeaderButton();
    installNativeBackupHook();
    installMsgNodeHook();
    installFetchHook();
    installNotifyMuteHook();
    observeIncomingCalls();

    // 监听聊天页切换，确保顶栏电话图标与消息监听始终存在
    var chatScreen = document.getElementById('s-chat');
    if (chatScreen && !chatScreen.__xqcallWatch) {
      chatScreen.__xqcallWatch = true;
      var mo = new MutationObserver(function () {
        injectHeaderButton();
        observeIncomingCalls();
      });
      mo.observe(chatScreen, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
  }

  window.addEventListener('pagehide', saveActiveCallDraft);
  window.addEventListener('beforeunload', saveActiveCallDraft);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') saveActiveCallDraft();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { boot(); recoverInterruptedCall(0); });
  else { boot(); recoverInterruptedCall(0); }
  setTimeout(boot, 600);
  setTimeout(boot, 1800);

  // 暴露轻量调试/测试接口
  window.XQCall = {
    version: VERSION,
    startOutgoingCall: startOutgoingCall,
    startIncomingCall: startIncomingCall,
    openAssetManager: openAssetManager,
    _utils: {
      stripCallTags: stripCallTags,
      splitSentences: splitSentences,
      parseAssetDirectives: parseAssetDirectives,
      matchAssetByName: matchAssetByName,
      detectIncomingTag: detectIncomingTag,
      buildLocalSummary: buildLocalSummary,
      fmtTimer: fmtTimer,
      extractToneInstruction: extractToneInstruction,
      prepareTtsCall: prepareTtsCall
    }
  };
})();
