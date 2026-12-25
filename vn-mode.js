/* ==========================================================================
 * 夏青Phone · 文游模式扩展 v2.1 (vn-mode.js)
 * --------------------------------------------------------------------------
 * v2.0 全面升级（依然零侵入 app.js）：
 * 1. 单句轮播 + 渐隐转场 + 打字机动画 + 说完自动渐隐隐藏（不常驻遮挡立绘）。
 * 2. 对话框昵称支持点击自定义，仅作用于文游模式，不修改原聊天备注。
 * 3. 支持上传多张角色立绘 & 多个场景背景，缩略图一键切换，各自保存缩放/位置。
 * 4. 角色身体部位点击互动（头/脸/肩/手/胸/腰/腿），带点击反馈并发送给 AI。
 * 5. 底部输入框新增「发图片」「发语音」快捷按钮，直接调用主聊天原生能力。
 * 6. 语音条样式贴近主聊天页（SVG 声波动画 + 时长 + 文本），支持点击直接播放。
 * 7. 全套界面图标统一替换为精致的 SVG 线条图标。
 * ========================================================================== */
(function () {
  'use strict';

  var VERSION = '2.1';
  var DB_NAME = 'xiaqing-vn-assets';
  var DB_STORE = 'char_vn';
  var DB_VER = 1;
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
    plus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
    image: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="M21 15.5l-4.8-4.8-4.7 4.7-2.5-2.4L3 19"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3M8.5 21h7"/></svg>',
    regen: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 4v5h-5"/></svg>',
    edit: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    wave: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12h.01"/><path d="M10 9.5a3.5 3.5 0 0 1 0 5"/><path d="M14 7a7 7 0 0 1 0 10"/><path d="M18 4.5a10.5 10.5 0 0 1 0 15"/></svg>',
    dialog: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 3V6z"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>'
  };

  var state = {
    active: false,
    cid: null,
    thoughtOpen: false,
    touchEnabled: true,
    messages: [],
    aiList: [],
    aiCursor: -1,
    seenIds: {},
    queue: [],
    playingQueue: false,
    typeTimer: null,
    hideTimer: null,
    dlgVisible: false,
    dlgPinned: false,
    typingPoll: null,
    assets: defaultAssets(),
    customButtons: []
  };

  function defaultAssets() {
    return {
      vnName: '',
      enabled: false,
      sprites: [], // [{ id, dataUrl, scale, offsetY }]
      spriteIdx: 0,
      bgs: [],     // [{ id, dataUrl }]
      bgIdx: 0
    };
  }

  function normalizeAssets(raw) {
    var a = defaultAssets();
    if (!raw) return a;
    a.vnName = raw.vnName || '';
    a.enabled = !!raw.enabled;
    // 兼容 v1.x 单张立绘/背景旧数据
    if (Array.isArray(raw.sprites) && raw.sprites.length) {
      a.sprites = raw.sprites;
      a.spriteIdx = Math.min(Math.max(0, Number(raw.spriteIdx) || 0), a.sprites.length - 1);
    } else if (raw.sprite) {
      a.sprites = [{ id: 's0', dataUrl: raw.sprite, scale: Number(raw.scale) || 1.02, offsetY: isNaN(Number(raw.offsetY)) ? 20 : Number(raw.offsetY) }];
      a.spriteIdx = 0;
    }
    if (Array.isArray(raw.bgs) && raw.bgs.length) {
      a.bgs = raw.bgs;
      a.bgIdx = Math.min(Math.max(0, Number(raw.bgIdx) || 0), a.bgs.length - 1);
    } else if (raw.bg) {
      a.bgs = [{ id: 'b0', dataUrl: raw.bg }];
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

  function readImageFile(file, isBg) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('读取失败')); };
      reader.onload = function () {
        var dataUrl = reader.result;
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

  function formatPlainText(m) {
    if (!m) return '';
    if (m.type === 'sticker') return '[表情包]';
    if (m.type === 'image') return '[图片]';
    if (m.type === 'voice') {
      var vt = (m.meta && (m.meta.text || m.meta.transcript)) || (typeof m.content === 'string' && !/^data:|^https?:/.test(m.content) ? m.content : '');
      return vt ? '语音：' + String(vt).trim() : '[语音消息]';
    }
    return String(m.content || '').trim();
  }

  function triggerNativeVoicePlay(msgId, btnEl) {
    if (!msgId) return false;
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

  /* 调用主聊天 #plusmenu 中的「图片」或「语音」原生功能 */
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
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: 1;
  transition: opacity 0.35s ease;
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
  position: absolute; inset: 0; z-index: 5;
  display: flex; align-items: flex-end; justify-content: center;
  pointer-events: none; overflow: hidden;
}
.xqvn-sprite-wrap {
  max-height: 85%; max-width: 94%;
  display: flex; align-items: flex-end; justify-content: center;
  transform-origin: bottom center;
  transform: translateY(var(--xqvn-y, 20px)) scale(var(--xqvn-s, 1.02));
  transition: transform 0.2s ease;
  pointer-events: none;
}
.xqvn-sprite-wrap[hidden] { display: none !important; }
.xqvn-sprite {
  max-height: 82vh; max-width: 100%; object-fit: contain; transform-origin: bottom center;
  filter: drop-shadow(0 12px 24px rgba(15, 23, 42, 0.28));
  transition: opacity 0.25s ease;
  animation: xqvnBreathe 3.8s ease-in-out infinite;
  will-change: transform;
  pointer-events: auto;
  cursor: pointer;
}
@keyframes xqvnBreathe {
  0%, 100% { transform: translateY(0px) scale(1, 1); }
  50% { transform: translateY(-4px) scale(1.005, 1.013); }
}
.xqvn-touch-fx {
  position: absolute; z-index: 28; pointer-events: none;
  padding: 5px 11px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid rgba(91, 164, 230, 0.5);
  color: #2563eb; font-size: 12px; font-weight: 600;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.16);
  transform: translate(-50%, -100%);
  animation: xqvnFloatUp 1.3s ease forwards;
  white-space: nowrap;
}
@keyframes xqvnFloatUp {
  0% { opacity: 0; transform: translate(-50%, -40%) scale(0.85); }
  18% { opacity: 1; transform: translate(-50%, -95%) scale(1); }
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
.xqvn-rail-btn.slot {
  border-style: dashed; border-color: rgba(91, 164, 230, 0.75);
  background: rgba(255, 255, 255, 0.6); color: #2563eb;
}
.xqvn-spacer { flex: 1; min-height: 0; pointer-events: none; }
.xqvn-bottom {
  position: relative; z-index: 22; flex-shrink: 0;
  padding: 0 11px calc(10px + env(safe-area-inset-bottom, 0px));
  display: flex; flex-direction: column; gap: 7px;
}
.xqvn-user-strip {
  align-self: flex-end; max-width: 84%; padding: 6px 12px;
  border-radius: 14px 14px 4px 14px;
  background: rgba(215, 245, 238, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.12);
  font-size: 12.5px; color: #134e4a;
  transition: opacity 0.3s ease;
}
.xqvn-user-strip[hidden] { display: none; }

/* 对话框整体容器：支持渐隐消失与重新唤出 */
.xqvn-dlg-wrap {
  display: flex; flex-direction: column;
  transition: opacity 0.45s ease, transform 0.45s ease;
  opacity: 1; transform: translateY(0);
}
.xqvn-dlg-wrap.faded {
  opacity: 0;
  transform: translateY(10px);
  pointer-events: none;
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
.xqvn-dlg-tools { display: flex; align-items: center; gap: 5px; }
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
  min-height: 94px;
  max-height: 168px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.84);
  backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
  border: 1.5px solid rgba(255, 255, 255, 0.9);
  box-shadow: 0 8px 26px rgba(15, 23, 42, 0.16);
  display: flex; flex-direction: column; justify-content: space-between;
}
/* 单句内容切换渐隐过渡 */
.xqvn-dlg-content {
  overflow-y: auto;
  max-height: 112px;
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
  max-height: 108px; max-width: 180px; object-fit: cover; border-radius: 12px;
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
.xqvn-dlg-foot {
  display: flex; justify-content: space-between; align-items: center;
  margin-top: 7px; font-size: 11px; color: #64748b;
}

/* 底部输入框（含图片、语音、输入框、发送、点击回复） */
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
.xqvn-cbtn.send { background: #e2e8f0; color: #334155; }
.xqvn-cbtn.reply { background: linear-gradient(135deg, #5ba4e6, #4b8fe2); color: #fff; }

/* 抽屉与多图画廊 */
.xqvn-sheet-bg {
  position: absolute; inset: 0; z-index: 40;
  background: rgba(15, 23, 42, 0.42); backdrop-filter: blur(4px);
  display: flex; align-items: flex-end;
}
.xqvn-sheet-bg[hidden] { display: none !important; }
.xqvn-sheet {
  width: 100%; max-height: 78%; background: rgba(255, 255, 255, 0.96);
  border-radius: 22px 22px 0 0;
  padding: 15px 15px calc(18px + env(safe-area-inset-bottom, 0px));
  display: flex; flex-direction: column; gap: 12px;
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
  position: relative; flex: none; width: 72px; height: 96px;
  border-radius: 12px; overflow: hidden;
  border: 2px solid #e2e8f0; background: #f1f5f9;
  cursor: pointer; display: flex; align-items: center; justify-content: center;
}
.xqvn-thumb.active { border-color: #5ba4e6; box-shadow: 0 0 0 2px rgba(91, 164, 230, 0.25); }
.xqvn-thumb img { width: 100%; height: 100%; object-fit: cover; }
.xqvn-thumb.sprite-thumb img { object-fit: contain; }
.xqvn-thumb-del {
  position: absolute; top: 3px; right: 3px; width: 20px; height: 20px;
  border-radius: 50%; border: none; background: rgba(15, 23, 42, 0.65); color: #fff;
  font-size: 11px; display: flex; align-items: center; justify-content: center; cursor: pointer;
}
.xqvn-thumb-add {
  border-style: dashed; border-color: #94a3b8; color: #475569;
  flex-direction: column; gap: 4px; font-size: 11px; font-weight: 600;
}
.xqvn-hist-list { overflow-y: auto; display: flex; flex-direction: column; gap: 8px; max-height: 360px; }
.xqvn-hist-item { padding: 9px 11px; border-radius: 12px; background: #f8fafc; font-size: 13px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
.xqvn-hist-item.user { background: #ecfdf5; }
.xqvn-hist-role { font-size: 11px; font-weight: 700; color: #64748b; margin-bottom: 2px; }
.xqvn-slider-row { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #334155; }
.xqvn-slider-row input { flex: 1; accent-color: #5ba4e6; }
.xqvn-name-input {
  width: 100%; padding: 10px 12px; border-radius: 12px;
  border: 1.2px solid #cbd5e1; font-size: 14px; outline: none; color: #1e293b;
}
.xqvn-name-input:focus { border-color: #5ba4e6; }
.xqvn-sheet-btns { display: flex; gap: 8px; }
.xqvn-btn-primary {
  flex: 1; padding: 10px; border-radius: 12px; border: none;
  background: linear-gradient(135deg, #5ba4e6, #4b8fe2); color: #fff;
  font-size: 13.5px; font-weight: 600; cursor: pointer;
}
.xqvn-btn-ghost {
  padding: 10px 14px; border-radius: 12px; border: 1px solid #cbd5e1;
  background: #fff; color: #475569; font-size: 13px; font-weight: 600; cursor: pointer;
}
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
      tbtn.addEventListener('click', function () { setVnMode(true, true); });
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
      '  <div class="xqvn-sprite-wrap" id="xqvn-sprite-wrap" hidden><img class="xqvn-sprite" id="xqvn-sprite" alt="角色立绘"></div>',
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
      '  <button type="button" class="xqvn-rail-btn active" id="xqvn-btn-touch"><span class="xqvn-rail-ico">' + ICO.touch + '</span><span class="xqvn-rail-txt">互动</span></button>',
      '  <button type="button" class="xqvn-rail-btn" id="xqvn-btn-hist"><span class="xqvn-rail-ico">' + ICO.history + '</span><span class="xqvn-rail-txt">历史</span></button>',
      '  <button type="button" class="xqvn-rail-btn slot" id="xqvn-btn-slot"><span class="xqvn-rail-ico">' + ICO.plus + '</span><span class="xqvn-rail-txt">扩展位</span></button>',
      '</div>',
      '<div class="xqvn-spacer"></div>',
      '<div class="xqvn-bottom">',
      '  <div class="xqvn-user-strip" id="xqvn-user-strip" hidden></div>',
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
      '    </div>',
      '  </div>',
      '  <div class="xqvn-composer">',
      '    <button type="button" class="xqvn-icon-cbtn" id="xqvn-btn-showdlg" title="显示/隐藏对话框">' + ICO.dialog + '</button>',
      '    <button type="button" class="xqvn-icon-cbtn" id="xqvn-btn-sendimg" title="发送图片">' + ICO.image + '</button>',
      '    <button type="button" class="xqvn-icon-cbtn" id="xqvn-btn-sendvoice" title="发送语音">' + ICO.mic + '</button>',
      '    <input class="xqvn-input" id="xqvn-input" type="text" placeholder="说点什么…">',
      '    <button type="button" class="xqvn-cbtn send" id="xqvn-send">发送</button>',
      '    <button type="button" class="xqvn-cbtn reply" id="xqvn-reply">回复</button>',
      '  </div>',
      '</div>',
      /* 历史记录抽屉 */
      '<div class="xqvn-sheet-bg" id="xqvn-hist-sheet" hidden>',
      '  <div class="xqvn-sheet">',
      '    <div class="xqvn-sheet-head"><span>聊天记录</span><button type="button" class="xqvn-sheet-x" id="xqvn-hist-x">' + ICO.close + '</button></div>',
      '    <div class="xqvn-hist-list" id="xqvn-hist-list"></div>',
      '  </div>',
      '</div>',
      /* 多立绘管理抽屉 */
      '<div class="xqvn-sheet-bg" id="xqvn-sprite-sheet" hidden>',
      '  <div class="xqvn-sheet">',
      '    <div class="xqvn-sheet-head"><span>角色立绘库（点击一键切换）</span><button type="button" class="xqvn-sheet-x" id="xqvn-sprite-x">' + ICO.close + '</button></div>',
      '    <div class="xqvn-gallery" id="xqvn-sprite-gallery"></div>',
      '    <div class="xqvn-slider-row"><span>当前大小</span><input type="range" id="xqvn-scale" min="0.55" max="1.6" step="0.02" value="1.02"><span id="xqvn-scale-v">102%</span></div>',
      '    <div class="xqvn-slider-row"><span>上下位置</span><input type="range" id="xqvn-y" min="-120" max="160" step="2" value="20"><span id="xqvn-y-v">20px</span></div>',
      '  </div>',
      '</div>',
      /* 多场景背景管理抽屉 */
      '<div class="xqvn-sheet-bg" id="xqvn-bg-sheet" hidden>',
      '  <div class="xqvn-sheet">',
      '    <div class="xqvn-sheet-head"><span>场景背景库（点击一键切换）</span><button type="button" class="xqvn-sheet-x" id="xqvn-bg-x">' + ICO.close + '</button></div>',
      '    <div class="xqvn-gallery" id="xqvn-bg-gallery"></div>',
      '  </div>',
      '</div>',
      /* 自定义文游昵称弹窗 */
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
      sprite: document.getElementById('xqvn-sprite'),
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
      btnHist: document.getElementById('xqvn-btn-hist'),
      btnSlot: document.getElementById('xqvn-btn-slot'),
      userStrip: document.getElementById('xqvn-user-strip'),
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
      scale: document.getElementById('xqvn-scale'),
      scaleV: document.getElementById('xqvn-scale-v'),
      y: document.getElementById('xqvn-y'),
      yV: document.getElementById('xqvn-y-v'),
      bgSheet: document.getElementById('xqvn-bg-sheet'),
      bgGallery: document.getElementById('xqvn-bg-gallery'),
      bgX: document.getElementById('xqvn-bg-x'),
      nameSheet: document.getElementById('xqvn-name-sheet'),
      nameInput: document.getElementById('xqvn-name-input'),
      nameX: document.getElementById('xqvn-name-x'),
      nameSave: document.getElementById('xqvn-name-save'),
      nameReset: document.getElementById('xqvn-name-reset'),
      lightbox: document.getElementById('xqvn-lightbox'),
      lbImg: document.getElementById('xqvn-lb-img'),
      fileSprite: document.getElementById('xqvn-file-sprite'),
      fileBg: document.getElementById('xqvn-file-bg')
    };

    bindEvents();
    updateClock();
    setInterval(updateClock, 30000);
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

  function applyVisualAssets() {
    var bg = currentBg();
    if (bg && bg.dataUrl) {
      ui.bg.src = bg.dataUrl;
      ui.bg.hidden = false;
    } else {
      ui.bg.hidden = true;
      ui.bg.removeAttribute('src');
    }

    var sp = currentSprite();
    if (sp && sp.dataUrl) {
      ui.sprite.src = sp.dataUrl;
      ui.spriteWrap.hidden = false;
      ui.emptySprite.hidden = true;
      var s = Number(sp.scale) || 1.02;
      var y = isNaN(Number(sp.offsetY)) ? 20 : Number(sp.offsetY);
      ui.spriteWrap.style.setProperty('--xqvn-s', s);
      ui.spriteWrap.style.setProperty('--xqvn-y', y + 'px');
      ui.scale.value = s;
      ui.scaleV.textContent = Math.round(s * 100) + '%';
      ui.y.value = y;
      ui.yV.textContent = y + 'px';
    } else {
      ui.spriteWrap.hidden = true;
      ui.sprite.removeAttribute('src');
      ui.emptySprite.hidden = false;
    }

    ui.nameTxt.textContent = getDisplayName();
  }

  function renderSpriteGallery() {
    ui.spriteGallery.innerHTML = '';
    var list = state.assets.sprites || [];
    list.forEach(function (sp, idx) {
      var card = document.createElement('div');
      card.className = 'xqvn-thumb sprite-thumb' + (idx === state.assets.spriteIdx ? ' active' : '');
      var img = document.createElement('img');
      img.src = sp.dataUrl;
      card.appendChild(img);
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
        state.assets.spriteIdx = idx;
        saveCharVn(state.cid, state.assets);
        applyVisualAssets();
        renderSpriteGallery();
      });
      ui.spriteGallery.appendChild(card);
    });
    var add = document.createElement('div');
    add.className = 'xqvn-thumb xqvn-thumb-add';
    add.innerHTML = ICO.plus + '<span>添加立绘</span>';
    add.addEventListener('click', function () { ui.fileSprite.click(); });
    ui.spriteGallery.appendChild(add);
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
        state.assets.bgIdx = idx;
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
  }

  /* -------------------- 对话框显示/渐隐 + 单句轮播队列 + 打字机 -------------------- */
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
    state.hideTimer = setTimeout(function () {
      var c = getCurChar();
      // 若正在输入中、或队列还有下一句、或用户手动固定，则暂不隐藏
      if (state.playingQueue || state.queue.length || (c && checkTyping(c.id)) || state.dlgPinned) return;
      hideDialogueBox();
    }, delayMs || 4800);
  }

  function renderSingleMessage(m, useTypewriter, onDone) {
    clearInterval(state.typeTimer);
    ui.dlgContent.classList.add('switching');

    setTimeout(function () {
      ui.dlgContent.innerHTML = '';
      ui.dlgContent.classList.remove('switching');

      if (!m) {
        ui.dlgContent.textContent = '暂无回复，发句话再点「回复」吧～';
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

      var text = formatPlainText(m) || '（空消息）';
      var textSpan = document.createElement('span');
      ui.dlgContent.appendChild(textSpan);
      var ttsBtn = null;
      if (hasNativeTtsButton(m.id)) {
        ttsBtn = document.createElement('button');
        ttsBtn.type = 'button';
        ttsBtn.className = 'xqvn-line-tts';
        ttsBtn.innerHTML = ICO.wave + '<span>播报</span>';
        ttsBtn.addEventListener('click', function () { triggerNativeVoicePlay(m.id, ttsBtn); });
      }

      if (useTypewriter) {
        var i = 0;
        var step = text.length > 80 ? 3 : 1;
        state.typeTimer = setInterval(function () {
          i += step;
          textSpan.textContent = text.slice(0, i);
          ui.dlgContent.scrollTop = ui.dlgContent.scrollHeight;
          if (i >= text.length) {
            textSpan.textContent = text;
            clearInterval(state.typeTimer);
            if (ttsBtn) ui.dlgContent.appendChild(ttsBtn);
            if (onDone) onDone();
          }
        }, 28);
      } else {
        textSpan.textContent = text;
        if (ttsBtn) ui.dlgContent.appendChild(ttsBtn);
        if (onDone) onDone();
      }
    }, 180);
  }

  function processQueue() {
    if (state.playingQueue) return;
    if (!state.queue.length) {
      scheduleAutoHide(4800);
      return;
    }
    state.playingQueue = true;
    var nextItem = state.queue.shift();
    var idx = state.aiList.findIndex(function (x) { return x.id === nextItem.id; });
    if (idx >= 0) state.aiCursor = idx;
    ui.pager.textContent = (state.aiCursor + 1) + '/' + state.aiList.length;
    showDialogueBox(0);

    renderSingleMessage(nextItem, true, function () {
      var holdMs = state.queue.length ? 1500 : 200;
      setTimeout(function () {
        state.playingQueue = false;
        processQueue();
      }, holdMs);
    });
  }

  async function syncMessages(isInit) {
    var c = getCurChar();
    if (!c) return;
    ui.title.textContent = c.name + (c.offlineMode ? ' · 线下' : '');
    ui.nameTxt.textContent = getDisplayName();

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

    if (isInit) {
      state.seenIds = {};
      state.queue = [];
      state.playingQueue = false;
      state.aiList.forEach(function (m) { state.seenIds[m.id] = true; });
      state.aiCursor = state.aiList.length - 1;
      ui.pager.textContent = state.aiList.length ? ((state.aiCursor + 1) + '/' + state.aiList.length) : '0/0';
      // 刚切入文游模式时，安静展示立绘；如果有最新回复则短暂淡入展示 4 秒后自动渐隐
      if (state.aiList.length) {
        showDialogueBox(0);
        renderSingleMessage(state.aiList[state.aiCursor], false, function () {
          scheduleAutoHide(4000);
        });
      } else {
        hideDialogueBox();
      }
    } else {
      // 找出刚刚新到达的 AI 消息，按顺序排入渐隐轮播队列
      var newlyArrived = [];
      state.aiList.forEach(function (m) {
        if (!state.seenIds[m.id]) {
          state.seenIds[m.id] = true;
          newlyArrived.push(m);
        }
      });
      if (newlyArrived.length) {
        state.dlgPinned = false;
        newlyArrived.forEach(function (m) { state.queue.push(m); });
        processQueue();
      }
    }

    var last = list[list.length - 1];
    if (last && last.role === 'user') {
      ui.userStrip.textContent = '我：' + formatPlainText(last);
      ui.userStrip.hidden = false;
    } else {
      ui.userStrip.hidden = true;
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

  /* -------------------- 角色部位点击互动 -------------------- */
  function handleSpriteTouch(e) {
    if (!state.touchEnabled) return;
    var rect = ui.sprite.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var rx = (e.clientX - rect.left) / rect.width;
    var ry = (e.clientY - rect.top) / rect.height;
    if (rx < 0 || rx > 1 || ry < 0 || ry > 1) return;

    var partLabel = '碰了碰你';
    var actionText = '（轻轻碰了碰你）';
    if (ry < 0.17) {
      partLabel = '摸了摸脑袋';
      actionText = '（伸手轻轻摸了摸你的脑袋）';
    } else if (ry < 0.30) {
      partLabel = '摸了摸脸颊';
      actionText = '（伸手轻轻摸了摸你的脸颊）';
    } else if (ry < 0.43) {
      partLabel = '拍了拍肩膀';
      actionText = '（轻轻拍了拍你的肩膀）';
    } else if (ry < 0.63) {
      if (rx < 0.29 || rx > 0.71) {
        partLabel = '牵住了手';
        actionText = '（轻轻牵住了你的手）';
      } else {
        partLabel = '戳了戳胸口';
        actionText = '（伸手轻轻戳了戳你的胸口）';
      }
    } else if (ry < 0.78) {
      partLabel = '碰了碰腰';
      actionText = '（轻轻碰了碰你的腰）';
    } else {
      partLabel = '碰了碰腿';
      actionText = '（轻轻碰了碰你的腿）';
    }

    // 漂浮互动提示
    var fx = document.createElement('div');
    fx.className = 'xqvn-touch-fx';
    fx.textContent = '✦ ' + partLabel;
    var ovRect = ui.overlay.getBoundingClientRect();
    fx.style.left = (e.clientX - ovRect.left) + 'px';
    fx.style.top = (e.clientY - ovRect.top) + 'px';
    ui.overlay.appendChild(fx);
    setTimeout(function () { fx.remove(); }, 1350);

    // 直接发送给主聊天，再点「回复」即可让 AI 给出反应
    sendTextViaNative(actionText);
  }

  /* -------------------- 原生发送 / 回复 / 重说 -------------------- */
  function sendTextViaNative(text) {
    var v = String(text || '').trim();
    if (!v) return;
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
      if (persist) {
        state.assets.enabled = true;
        saveCharVn(c.id, state.assets);
      }
      applyVisualAssets();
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
      if (ui.thoughtCard) ui.thoughtCard.hidden = true;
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
    ui.btnTouch.addEventListener('click', function () {
      state.touchEnabled = !state.touchEnabled;
      ui.btnTouch.classList.toggle('active', state.touchEnabled);
      notify(state.touchEnabled ? '已开启角色点击互动' : '已关闭角色点击互动');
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

    // 自定义文游昵称
    ui.nameBadge.addEventListener('click', function () {
      clearTimeout(state.hideTimer);
      ui.nameInput.value = state.assets.vnName || '';
      ui.nameSheet.hidden = false;
    });
    ui.nameX.addEventListener('click', function () { ui.nameSheet.hidden = true; });
    ui.nameSheet.addEventListener('click', function (e) { if (e.target === ui.nameSheet) ui.nameSheet.hidden = true; });
    ui.nameSave.addEventListener('click', function () {
      state.assets.vnName = ui.nameInput.value.trim();
      saveCharVn(state.cid, state.assets);
      ui.nameTxt.textContent = getDisplayName();
      ui.nameSheet.hidden = true;
      notify('文游昵称已更新（原备注不变）');
    });
    ui.nameReset.addEventListener('click', function () {
      state.assets.vnName = '';
      ui.nameInput.value = '';
      saveCharVn(state.cid, state.assets);
      ui.nameTxt.textContent = getDisplayName();
      ui.nameSheet.hidden = true;
      notify('已恢复默认备注名');
    });

    // 手动显示/隐藏对话框 + 翻看上一句/下一句
    ui.btnShowDlg.addEventListener('click', function () {
      if (state.dlgVisible) {
        hideDialogueBox();
      } else {
        state.dlgPinned = true;
        showDialogueBox(0);
        if (state.aiList.length && state.aiCursor >= 0) {
          ui.pager.textContent = (state.aiCursor + 1) + '/' + state.aiList.length;
          renderSingleMessage(state.aiList[state.aiCursor], false);
        }
      }
    });
    ui.prev.addEventListener('click', function () {
      if (state.aiCursor > 0) {
        state.dlgPinned = true;
        state.aiCursor -= 1;
        ui.pager.textContent = (state.aiCursor + 1) + '/' + state.aiList.length;
        showDialogueBox(0);
        renderSingleMessage(state.aiList[state.aiCursor], false);
      }
    });
    ui.next.addEventListener('click', function () {
      if (state.aiCursor < state.aiList.length - 1) {
        state.dlgPinned = true;
        state.aiCursor += 1;
        ui.pager.textContent = (state.aiCursor + 1) + '/' + state.aiList.length;
        showDialogueBox(0);
        renderSingleMessage(state.aiList[state.aiCursor], false);
      }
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
      triggerNativePlusAction(/图|相册|照片/, '请切回气泡模式使用图片发送');
    });
    ui.btnSendVoice.addEventListener('click', function () {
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

    ui.fileSprite.addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f || !state.cid) return;
      try {
        var url = await readImageFile(f, false);
        state.assets.sprites.push({ id: 'sp_' + Date.now(), dataUrl: url, scale: 1.02, offsetY: 20 });
        state.assets.spriteIdx = state.assets.sprites.length - 1;
        await saveCharVn(state.cid, state.assets);
        applyVisualAssets();
        renderSpriteGallery();
        notify('已添加新立绘');
      } catch (_) {
        notify('立绘上传失败');
      }
    });

    // 多场景背景抽屉
    ui.btnBg.addEventListener('click', function () {
      renderBgGallery();
      ui.bgSheet.hidden = false;
    });
    ui.bgX.addEventListener('click', function () { ui.bgSheet.hidden = true; });
    ui.bgSheet.addEventListener('click', function (e) { if (e.target === ui.bgSheet) ui.bgSheet.hidden = true; });

    ui.fileBg.addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f || !state.cid) return;
      try {
        var url = await readImageFile(f, true);
        state.assets.bgs.push({ id: 'bg_' + Date.now(), dataUrl: url });
        state.assets.bgIdx = state.assets.bgs.length - 1;
        await saveCharVn(state.cid, state.assets);
        applyVisualAssets();
        renderBgGallery();
        notify('已添加新场景背景');
      } catch (_) {
        notify('背景上传失败');
      }
    });

    // 历史记录抽屉
    ui.btnHist.addEventListener('click', async function () {
      await syncMessages(false);
      var cname = getDisplayName();
      ui.histList.innerHTML = '';
      if (!state.messages.length) {
        ui.histList.innerHTML = '<div class="xqvn-hist-item">暂无聊天记录</div>';
      } else {
        state.messages.forEach(function (m) {
          var div = document.createElement('div');
          div.className = 'xqvn-hist-item ' + (m.role === 'user' ? 'user' : 'ai');
          var r = document.createElement('div');
          r.className = 'xqvn-hist-role';
          r.textContent = m.role === 'user' ? '我' : cname;
          div.appendChild(r);
          if (m.type === 'sticker' && m.content) {
            var si = document.createElement('img');
            si.className = 'xqvn-sticker';
            si.src = m.content;
            div.appendChild(si);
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

    ui.btnSlot.addEventListener('click', function () {
      notify('预留扩展插槽（v' + VERSION + '）：后续可挂载衣柜/好感度/约会等插件');
    });
  }

  function startObservers() {
    var sc = document.getElementById('s-chat');
    var msgs = document.getElementById('msgs');
    if (!sc || !msgs) return;

    var syncTimer = null;
    function scheduleSync() {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(function () {
        if (state.active && isChatActive()) syncMessages(false);
      }, 90);
    }

    new MutationObserver(scheduleSync).observe(msgs, { childList: true });

    new MutationObserver(async function () {
      if (!isChatActive()) {
        if (state.active) setVnMode(false, false);
        return;
      }
      var c = getCurChar();
      if (!c) return;
      var saved = await loadCharVn(c.id);
      if (saved && saved.enabled) setVnMode(true, false);
      else setVnMode(false, false);
    }).observe(sc, { attributes: true, attributeFilter: ['class'] });
  }

  window.XQ_VN = {
    version: VERSION,
    isActive: function () { return state.active; },
    enter: function () { return setVnMode(true, true); },
    exit: function () { return setVnMode(false, true); },
    getChar: getCurChar,
    refresh: function () { return syncMessages(false); },
    registerButton: function (cfg) {
      if (!cfg || !cfg.label || typeof cfg.onClick !== 'function') return;
      if (!ui.rail) {
        state.customButtons.push(cfg);
        return;
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'xqvn-rail-btn';
      btn.innerHTML = '<span class="xqvn-rail-ico">' + (cfg.icon || ICO.plus) + '</span><span class="xqvn-rail-txt"></span>';
      btn.querySelector('.xqvn-rail-txt').textContent = cfg.label;
      btn.addEventListener('click', function () { cfg.onClick(getCurChar()); });
      ui.rail.insertBefore(btn, ui.btnSlot);
    }
  };

  function init() {
    injectStyles();
    buildOverlay();
    startObservers();
    if (state.customButtons.length) {
      state.customButtons.splice(0).forEach(function (cfg) { window.XQ_VN.registerButton(cfg); });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
