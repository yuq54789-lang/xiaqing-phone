/* ==========================================================================
 * 夏青Phone · 文游模式扩展 v1.3 (vn-mode.js)
 * --------------------------------------------------------------------------
 * v1.3 完整修复版：
 * 1. 全屏 fixed 挂载于 document.body（z-index: 45，压住 #s-chat 与原输入框，
 *    同时让位于原版确认弹窗 #sheet(50) 与 #toast(99)）。
 * 2. 适配安卓 APK 沉浸式状态栏变量 --apk-top，顶部按钮不被状态栏遮挡。
 * 3. 多句回复按轮次自动接力流式出现（配合 filterPending 与真实打字延迟）。
 * 4. 完整显示表情包（sticker）与图片（可点击放大），支持点击直接播放语音 / TTS。
 * 5. 依然零侵入 app.js。
 * ========================================================================== */
(function () {
  'use strict';

  var VERSION = '1.3';
  var DB_NAME = 'xiaqing-vn-assets';
  var DB_STORE = 'char_vn';
  var DB_VER = 1;
  var STYLE_ID = 'xqvn-style';
  var OVERLAY_ID = 'xqvn-overlay';
  var TOGGLE_ID = 'xqvn-toggle-btn';

  var state = {
    active: false,
    cid: null,
    thoughtOpen: false,
    messages: [],
    aiTurns: [],
    turnCursor: -1,
    lastTurnCount: 0,
    renderedIds: {},
    typingPoll: null,
    assets: { sprite: '', bg: '', scale: 1.02, offsetY: 20 },
    customButtons: []
  };

  /* -------------------- 独立 IndexedDB（只存立绘/背景/位置配置） -------------------- */
  function openVnDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE, { keyPath: 'cid' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function loadCharVn(cid) {
    if (!cid) return Promise.resolve(null);
    return openVnDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var req = tx.objectStore(DB_STORE).get(cid);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  function saveCharVn(cid, patch) {
    if (!cid) return Promise.resolve();
    return loadCharVn(cid).then(function (old) {
      var rec = Object.assign({ cid: cid, sprite: '', bg: '', scale: 1.02, offsetY: 20, enabled: false }, old || {}, patch || {});
      return openVnDb().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).put(rec);
          tx.oncomplete = function () { resolve(rec); };
          tx.onerror = function () { reject(tx.error); };
        });
      });
    }).catch(function () {});
  }

  /* -------------------- 工具函数 -------------------- */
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

  function readImageFile(file, isBg) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('读取图片失败')); };
      reader.onload = function () {
        var dataUrl = reader.result;
        if (!isBg) {
          var img = new Image();
          img.onload = function () {
            var maxSide = 1600;
            if (img.width <= maxSide && img.height <= maxSide) {
              resolve(dataUrl);
              return;
            }
            var ratio = Math.min(maxSide / img.width, maxSide / img.height);
            var c = document.createElement('canvas');
            c.width = Math.round(img.width * ratio);
            c.height = Math.round(img.height * ratio);
            var ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, c.width, c.height);
            resolve(c.toDataURL('image/png'));
          };
          img.onerror = function () { resolve(dataUrl); };
          img.src = dataUrl;
          return;
        }
        var bgImg = new Image();
        bgImg.onload = function () {
          var maxSide = 1600;
          var ratio = Math.min(1, maxSide / Math.max(bgImg.width, bgImg.height));
          var c = document.createElement('canvas');
          c.width = Math.round(bgImg.width * ratio);
          c.height = Math.round(bgImg.height * ratio);
          var ctx = c.getContext('2d');
          ctx.drawImage(bgImg, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.88));
        };
        bgImg.onerror = function () { resolve(dataUrl); };
        bgImg.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function formatPlainText(m) {
    if (!m) return '';
    if (m.type === 'sticker') return '[表情包]';
    if (m.type === 'image') return '[图片]';
    if (m.type === 'voice') {
      var vt = (m.meta && (m.meta.text || m.meta.transcript)) || m.content || '';
      return vt ? '🎙 ' + String(vt).trim() : '[语音消息]';
    }
    return String(m.content || '').trim();
  }

  function triggerNativeVoicePlay(msgId) {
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

  /* -------------------- 样式注入 -------------------- */
  function injectStyles() {
    var old = document.getElementById(STYLE_ID);
    if (old) old.remove();
    var SAFE_TOP = 'max(env(safe-area-inset-top, 0px), var(--apk-top, 0px))';
    var css = `
#${TOGGLE_ID} {
  font-size: 12px !important;
  font-weight: 600 !important;
  padding: 0 10px !important;
  height: 30px !important;
  width: auto !important;
  border-radius: 999px !important;
  background: rgba(91, 164, 230, 0.16) !important;
  color: #2563eb !important;
  border: 1px solid rgba(91, 164, 230, 0.35) !important;
  margin-right: 4px !important;
  white-space: nowrap !important;
  flex-shrink: 0 !important;
}
body.xqvn-open #s-chat > header.bar,
body.xqvn-open #s-chat > #msgs,
body.xqvn-open #s-chat > #composer,
body.xqvn-open #s-chat > #quote-bar,
body.xqvn-open #s-chat > #selbar,
body.xqvn-open #s-chat > #plusmenu,
body.xqvn-open #s-chat > #listen-pop {
  visibility: hidden !important;
  pointer-events: none !important;
}
#${OVERLAY_ID} {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  width: 100% !important;
  max-width: 720px !important;
  margin: 0 auto !important;
  height: 100% !important;
  z-index: 45 !important;
  display: flex !important;
  flex-direction: column !important;
  overflow: hidden !important;
  background: linear-gradient(160deg, #1b2a4a 0%, #2b3f6b 52%, #1a243d 100%) !important;
  color: #1e293b;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  box-sizing: border-box;
}
#${OVERLAY_ID} * { box-sizing: border-box; }
#${OVERLAY_ID}[hidden] { display: none !important; }
.xqvn-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: 1; }
.xqvn-bg[hidden] { display: none; }
.xqvn-vignette {
  position: absolute; inset: 0; z-index: 2; pointer-events: none;
  background: linear-gradient(to bottom, rgba(15, 23, 42, 0.22) 0%, transparent 22%, transparent 54%, rgba(15, 23, 42, 0.5) 100%);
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
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
}
.xqvn-pill:active { transform: scale(0.94); }
.xqvn-title-pill {
  max-width: 48%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  padding: 6px 14px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.74);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 255, 255, 0.8);
  font-size: 14px; font-weight: 700; color: #1e293b;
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
  color: #fff; display: flex; align-items: center; justify-content: center; font-size: 11px;
}
.xqvn-stage {
  position: absolute; inset: 0; z-index: 5;
  display: flex; align-items: flex-end; justify-content: center;
  pointer-events: none; overflow: hidden;
}
.xqvn-sprite {
  max-height: 84%; max-width: 94%; object-fit: contain; transform-origin: bottom center;
  transform: translateY(var(--xqvn-y, 20px)) scale(var(--xqvn-s, 1.02));
  filter: drop-shadow(0 12px 24px rgba(15, 23, 42, 0.28));
  transition: transform 0.18s ease;
}
.xqvn-sprite[hidden] { display: none; }
.xqvn-empty-sprite {
  position: absolute; top: 40%; left: 50%; transform: translate(-50%, -50%); z-index: 12;
  padding: 10px 16px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  border: 1px dashed rgba(255, 255, 255, 0.7);
  color: #fff; font-size: 13px; cursor: pointer;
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
}
.xqvn-rail-btn:active { transform: scale(0.92); }
.xqvn-rail-ico { font-size: 15px; line-height: 1; }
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
}
.xqvn-user-strip[hidden] { display: none; }
.xqvn-dlg-bar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 4px; margin-bottom: -14px; position: relative; z-index: 2;
}
.xqvn-name-badge {
  display: inline-flex; align-items: center; gap: 4px; padding: 4px 13px; border-radius: 999px;
  background: linear-gradient(135deg, #5ba4e6, #76b6f0);
  color: #fff; font-size: 13px; font-weight: 700;
  border: 1.5px solid rgba(255, 255, 255, 0.88);
  box-shadow: 0 4px 12px rgba(91, 164, 230, 0.35);
}
.xqvn-dlg-tools { display: flex; align-items: center; gap: 5px; }
.xqvn-mini {
  height: 27px; padding: 0 9px; border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.86);
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  color: #334155; font-size: 11.5px; font-weight: 600;
  display: inline-flex; align-items: center; cursor: pointer;
}
.xqvn-dlg-box {
  padding: 20px 14px 10px;
  min-height: 124px;
  max-height: 205px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.84);
  backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
  border: 1.5px solid rgba(255, 255, 255, 0.9);
  box-shadow: 0 8px 26px rgba(15, 23, 42, 0.16);
  display: flex; flex-direction: column; justify-content: space-between;
}
.xqvn-dlg-stream {
  overflow-y: auto;
  max-height: 146px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-right: 2px;
}
.xqvn-line {
  font-size: 14.5px;
  line-height: 1.6;
  color: #1e293b;
  white-space: pre-wrap;
  word-break: break-word;
  animation: xqvnFadeUp 0.25s ease;
}
@keyframes xqvnFadeUp {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
.xqvn-line-row { display: flex; align-items: flex-start; gap: 6px; }
.xqvn-inline-tts {
  flex-shrink: 0; margin-top: 2px;
  border: 1px solid rgba(91, 164, 230, 0.45);
  background: rgba(91, 164, 230, 0.14);
  color: #2563eb; border-radius: 999px;
  padding: 2px 8px; font-size: 11.5px; font-weight: 600; cursor: pointer;
}
.xqvn-sticker { max-height: 96px; max-width: 130px; object-fit: contain; border-radius: 10px; display: block; }
.xqvn-msg-img {
  max-height: 120px; max-width: 180px; object-fit: cover; border-radius: 12px;
  display: block; cursor: pointer; border: 1px solid rgba(255, 255, 255, 0.8);
}
.xqvn-voice-btn {
  display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px;
  border: 1px solid rgba(91, 164, 230, 0.45); background: rgba(91, 164, 230, 0.16);
  color: #1d4ed8; font-size: 13px; font-weight: 600; cursor: pointer; align-self: flex-start;
}
.xqvn-voice-btn:active { transform: scale(0.96); }
.xqvn-voice-sub { font-size: 12.5px; color: #475569; margin-top: 3px; }
.xqvn-dlg-foot {
  display: flex; justify-content: space-between; align-items: center;
  margin-top: 7px; font-size: 11px; color: #64748b;
}
.xqvn-composer {
  display: flex; align-items: center; gap: 6px; padding: 5px 7px; border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
  border: 1.5px solid rgba(255, 255, 255, 0.94);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
}
.xqvn-input {
  flex: 1; min-width: 0; border: none; background: transparent; outline: none;
  font-size: 14px; color: #1e293b; padding: 6px 8px;
}
.xqvn-cbtn {
  height: 34px; padding: 0 12px; border-radius: 999px; border: none;
  font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap;
}
.xqvn-cbtn.send { background: #e2e8f0; color: #334155; }
.xqvn-cbtn.reply { background: linear-gradient(135deg, #5ba4e6, #4b8fe2); color: #fff; }
.xqvn-sheet-bg {
  position: absolute; inset: 0; z-index: 40;
  background: rgba(15, 23, 42, 0.42); backdrop-filter: blur(4px);
  display: flex; align-items: flex-end;
}
.xqvn-sheet-bg[hidden] { display: none !important; }
.xqvn-sheet {
  width: 100%; max-height: 74%; background: rgba(255, 255, 255, 0.95);
  border-radius: 22px 22px 0 0;
  padding: 15px 15px calc(18px + env(safe-area-inset-bottom, 0px));
  display: flex; flex-direction: column; gap: 12px;
}
.xqvn-sheet-head { display: flex; justify-content: space-between; align-items: center; font-size: 15px; font-weight: 700; color: #1e293b; }
.xqvn-sheet-x { width: 28px; height: 28px; border-radius: 50%; border: none; background: #f1f5f9; color: #475569; font-size: 15px; cursor: pointer; }
.xqvn-hist-list { overflow-y: auto; display: flex; flex-direction: column; gap: 8px; max-height: 360px; }
.xqvn-hist-item { padding: 9px 11px; border-radius: 12px; background: #f8fafc; font-size: 13px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
.xqvn-hist-item.user { background: #ecfdf5; }
.xqvn-hist-role { font-size: 11px; font-weight: 700; color: #64748b; margin-bottom: 2px; }
.xqvn-slider-row { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #334155; }
.xqvn-slider-row input { flex: 1; accent-color: #5ba4e6; }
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

    // 清理可能残留的旧 DOM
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
      '  <button type="button" class="xqvn-pill" id="xqvn-back" aria-label="返回">‹</button>',
      '  <div class="xqvn-title-pill" id="xqvn-title">聊天</div>',
      '  <button type="button" class="xqvn-pill xqvn-switch-back" id="xqvn-to-chat">切回气泡</button>',
      '</div>',
      '<div class="xqvn-clock">',
      '  <div><div class="xqvn-clock-t" id="xqvn-ct">00:00</div><div class="xqvn-clock-d" id="xqvn-cd">今天</div></div>',
      '  <div class="xqvn-clock-dot">☾</div>',
      '</div>',
      '<div class="xqvn-stage">',
      '  <img class="xqvn-sprite" id="xqvn-sprite" alt="角色立绘" hidden>',
      '</div>',
      '<button type="button" class="xqvn-empty-sprite" id="xqvn-empty-sprite">＋ 点击上传角色立绘</button>',
      '<button type="button" class="xqvn-thought-btn" id="xqvn-thought-btn">💭 查看心声</button>',
      '<div class="xqvn-thought-card" id="xqvn-thought-card" hidden>',
      '  <div class="xqvn-thought-head"><span id="xqvn-thought-cap">✦ 角色心声</span><span id="xqvn-thought-x" style="cursor:pointer;">✕</span></div>',
      '  <div class="xqvn-thought-voice" id="xqvn-thought-voice"></div>',
      '  <div class="xqvn-thought-jot" id="xqvn-thought-jot"></div>',
      '  <button type="button" class="xqvn-thought-more" id="xqvn-thought-more">查看全部心声 ›</button>',
      '</div>',
      '<div class="xqvn-rail" id="xqvn-rail">',
      '  <button type="button" class="xqvn-rail-btn" id="xqvn-btn-sprite"><span class="xqvn-rail-ico">🧍</span><span class="xqvn-rail-txt">立绘</span></button>',
      '  <button type="button" class="xqvn-rail-btn" id="xqvn-btn-bg"><span class="xqvn-rail-ico">🖼️</span><span class="xqvn-rail-txt">背景</span></button>',
      '  <button type="button" class="xqvn-rail-btn" id="xqvn-btn-hist"><span class="xqvn-rail-ico">📜</span><span class="xqvn-rail-txt">历史</span></button>',
      '  <button type="button" class="xqvn-rail-btn slot" id="xqvn-btn-slot"><span class="xqvn-rail-ico">＋</span><span class="xqvn-rail-txt">扩展位</span></button>',
      '</div>',
      '<div class="xqvn-spacer"></div>',
      '<div class="xqvn-bottom">',
      '  <div class="xqvn-user-strip" id="xqvn-user-strip" hidden></div>',
      '  <div class="xqvn-dlg-bar">',
      '    <div class="xqvn-name-badge" id="xqvn-name-badge">✦ 角色</div>',
      '    <div class="xqvn-dlg-tools">',
      '      <button type="button" class="xqvn-mini" id="xqvn-prev" title="上一轮回复">‹</button>',
      '      <span class="xqvn-mini" id="xqvn-pager" style="cursor:default;">0/0</span>',
      '      <button type="button" class="xqvn-mini" id="xqvn-next" title="下一轮回复">›</button>',
      '      <button type="button" class="xqvn-mini" id="xqvn-regen">↻ 重说</button>',
      '    </div>',
      '  </div>',
      '  <div class="xqvn-dlg-box" id="xqvn-dlg-box">',
      '    <div class="xqvn-dlg-stream" id="xqvn-dlg-stream"></div>',
      '    <div class="xqvn-dlg-foot"><span id="xqvn-status-hint">已关联主聊天记忆与心声</span><span>多句自动接力 · v' + VERSION + '</span></div>',
      '  </div>',
      '  <div class="xqvn-composer">',
      '    <input class="xqvn-input" id="xqvn-input" type="text" placeholder="说点什么…">',
      '    <button type="button" class="xqvn-cbtn send" id="xqvn-send">发送</button>',
      '    <button type="button" class="xqvn-cbtn reply" id="xqvn-reply">点击回复</button>',
      '  </div>',
      '</div>',
      '<div class="xqvn-sheet-bg" id="xqvn-hist-sheet" hidden>',
      '  <div class="xqvn-sheet">',
      '    <div class="xqvn-sheet-head"><span>最近聊天记录</span><button type="button" class="xqvn-sheet-x" id="xqvn-hist-x">✕</button></div>',
      '    <div class="xqvn-hist-list" id="xqvn-hist-list"></div>',
      '  </div>',
      '</div>',
      '<div class="xqvn-sheet-bg" id="xqvn-sprite-sheet" hidden>',
      '  <div class="xqvn-sheet">',
      '    <div class="xqvn-sheet-head"><span>立绘与背景设置 · v' + VERSION + '</span><button type="button" class="xqvn-sheet-x" id="xqvn-sprite-x">✕</button></div>',
      '    <div class="xqvn-slider-row"><span>立绘大小</span><input type="range" id="xqvn-scale" min="0.55" max="1.6" step="0.02" value="1.02"><span id="xqvn-scale-v">102%</span></div>',
      '    <div class="xqvn-slider-row"><span>上下位置</span><input type="range" id="xqvn-y" min="-120" max="160" step="2" value="20"><span id="xqvn-y-v">20px</span></div>',
      '    <div class="xqvn-sheet-btns">',
      '      <button type="button" class="xqvn-btn-primary" id="xqvn-pick-sprite">上传角色立绘</button>',
      '      <button type="button" class="xqvn-btn-ghost" id="xqvn-clear-sprite">清除立绘</button>',
      '    </div>',
      '    <div class="xqvn-sheet-btns">',
      '      <button type="button" class="xqvn-btn-ghost" style="flex:1;" id="xqvn-pick-bg">更换场景背景</button>',
      '      <button type="button" class="xqvn-btn-ghost" id="xqvn-clear-bg">清除背景</button>',
      '    </div>',
      '  </div>',
      '</div>',
      '<div class="xqvn-lightbox" id="xqvn-lightbox" hidden><img id="xqvn-lb-img" alt="预览"></div>',
      '<input type="file" accept="image/*" id="xqvn-file-sprite" hidden>',
      '<input type="file" accept="image/*" id="xqvn-file-bg" hidden>'
    ].join('');

    var sheetEl = document.getElementById('sheet');
    if (sheetEl && sheetEl.parentNode) {
      sheetEl.parentNode.insertBefore(wrap, sheetEl);
    } else {
      document.body.appendChild(wrap);
    }

    ui = {
      overlay: wrap,
      bg: document.getElementById('xqvn-bg'),
      back: document.getElementById('xqvn-back'),
      title: document.getElementById('xqvn-title'),
      toChat: document.getElementById('xqvn-to-chat'),
      ct: document.getElementById('xqvn-ct'),
      cd: document.getElementById('xqvn-cd'),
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
      btnHist: document.getElementById('xqvn-btn-hist'),
      btnSlot: document.getElementById('xqvn-btn-slot'),
      userStrip: document.getElementById('xqvn-user-strip'),
      nameBadge: document.getElementById('xqvn-name-badge'),
      prev: document.getElementById('xqvn-prev'),
      next: document.getElementById('xqvn-next'),
      pager: document.getElementById('xqvn-pager'),
      regen: document.getElementById('xqvn-regen'),
      dlgStream: document.getElementById('xqvn-dlg-stream'),
      statusHint: document.getElementById('xqvn-status-hint'),
      input: document.getElementById('xqvn-input'),
      send: document.getElementById('xqvn-send'),
      reply: document.getElementById('xqvn-reply'),
      histSheet: document.getElementById('xqvn-hist-sheet'),
      histList: document.getElementById('xqvn-hist-list'),
      histX: document.getElementById('xqvn-hist-x'),
      spriteSheet: document.getElementById('xqvn-sprite-sheet'),
      spriteX: document.getElementById('xqvn-sprite-x'),
      scale: document.getElementById('xqvn-scale'),
      scaleV: document.getElementById('xqvn-scale-v'),
      y: document.getElementById('xqvn-y'),
      yV: document.getElementById('xqvn-y-v'),
      pickSprite: document.getElementById('xqvn-pick-sprite'),
      clearSprite: document.getElementById('xqvn-clear-sprite'),
      pickBg: document.getElementById('xqvn-pick-bg'),
      clearBg: document.getElementById('xqvn-clear-bg'),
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
    var days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    ui.ct.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    ui.cd.textContent = (now.getMonth() + 1) + '月' + now.getDate() + '日 ' + days[now.getDay()];
  }

  function applyVisualAssets() {
    var a = state.assets || {};
    if (a.bg) {
      ui.bg.src = a.bg;
      ui.bg.hidden = false;
    } else {
      ui.bg.hidden = true;
      ui.bg.removeAttribute('src');
    }
    if (a.sprite) {
      ui.sprite.src = a.sprite;
      ui.sprite.hidden = false;
      ui.emptySprite.hidden = true;
    } else {
      ui.sprite.hidden = true;
      ui.sprite.removeAttribute('src');
      ui.emptySprite.hidden = false;
    }
    var s = Number(a.scale) || 1.02;
    var y = Number(a.offsetY);
    if (isNaN(y)) y = 20;
    ui.sprite.style.setProperty('--xqvn-s', s);
    ui.sprite.style.setProperty('--xqvn-y', y + 'px');
    ui.scale.value = s;
    ui.scaleV.textContent = Math.round(s * 100) + '%';
    ui.y.value = y;
    ui.yV.textContent = y + 'px';
  }

  function groupAiTurns(list) {
    var turns = [];
    var curGroup = null;
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.role === 'assistant') {
        if (!curGroup) {
          curGroup = [];
          turns.push(curGroup);
        }
        curGroup.push(m);
      } else {
        curGroup = null;
      }
    }
    return turns;
  }

  async function syncMessages(jumpToLatest) {
    var c = getCurChar();
    if (!c) return;
    ui.title.textContent = c.name + (c.offlineMode ? ' · 线下' : '');
    ui.nameBadge.textContent = '✦ ' + c.name;

    var list = [];
    try {
      if (typeof pageMessages === 'function') {
        var raw = await pageMessages(c.id, null, 80);
        if (typeof filterPending === 'function') raw = filterPending(c.id, raw);
        list = (raw || []).filter(function (m) { return !m.hidden; });
      }
    } catch (_) {}

    state.messages = list;
    state.aiTurns = groupAiTurns(list);

    if (jumpToLatest || state.turnCursor < 0 || state.aiTurns.length > state.lastTurnCount) {
      state.turnCursor = state.aiTurns.length - 1;
    }
    state.lastTurnCount = state.aiTurns.length;

    if (jumpToLatest) {
      state.renderedIds = {};
      list.forEach(function (m) { state.renderedIds[m.id] = true; });
    }

    var last = list[list.length - 1];
    if (last && last.role === 'user') {
      ui.userStrip.textContent = '我：' + formatPlainText(last);
      ui.userStrip.hidden = false;
    } else {
      ui.userStrip.hidden = true;
    }

    renderDialogue();
    if (state.thoughtOpen) syncThought();
  }

  function typewriteInto(node, fullText) {
    var i = 0;
    node.textContent = '';
    var step = fullText.length > 60 ? 3 : 2;
    var tm = setInterval(function () {
      i += step;
      node.textContent = fullText.slice(0, i);
      ui.dlgStream.scrollTop = ui.dlgStream.scrollHeight;
      if (i >= fullText.length) {
        node.textContent = fullText;
        clearInterval(tm);
      }
    }, 24);
  }

  function buildLineNode(m, animateNew) {
    var wrap = document.createElement('div');
    wrap.className = 'xqvn-line';

    if (m.type === 'sticker' && m.content) {
      var simg = document.createElement('img');
      simg.className = 'xqvn-sticker';
      simg.src = m.content;
      simg.alt = '表情包';
      wrap.appendChild(simg);
      return wrap;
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
      wrap.appendChild(img);
      return wrap;
    }

    if (m.type === 'voice') {
      var vbtn = document.createElement('button');
      vbtn.type = 'button';
      vbtn.className = 'xqvn-voice-btn';
      var dur = m.meta && m.meta.dur ? ' ' + m.meta.dur + '"' : '';
      vbtn.textContent = '🎙 播放语音' + dur;
      vbtn.addEventListener('click', function () { triggerNativeVoicePlay(m.id); });
      wrap.appendChild(vbtn);
      var subText = (m.meta && (m.meta.text || m.meta.transcript)) || (typeof m.content === 'string' && !/^data:|^https?:/.test(m.content) ? m.content : '');
      if (subText) {
        var sub = document.createElement('div');
        sub.className = 'xqvn-voice-sub';
        sub.textContent = subText;
        wrap.appendChild(sub);
      }
      return wrap;
    }

    var text = formatPlainText(m) || '（空消息）';
    if (hasNativeTtsButton(m.id)) {
      var row = document.createElement('div');
      row.className = 'xqvn-line-row';
      var span = document.createElement('div');
      span.style.flex = '1';
      row.appendChild(span);
      var playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'xqvn-inline-tts';
      playBtn.textContent = '🔊 播放';
      playBtn.addEventListener('click', function () { triggerNativeVoicePlay(m.id); });
      row.appendChild(playBtn);
      wrap.appendChild(row);
      if (animateNew) typewriteInto(span, text);
      else span.textContent = text;
    } else {
      if (animateNew) typewriteInto(wrap, text);
      else wrap.textContent = text;
    }
    return wrap;
  }

  function renderDialogue() {
    var c = getCurChar();
    var typing = c && checkTyping(c.id);
    ui.statusHint.textContent = typing ? '对方正在输入中…' : '已关联主聊天记忆与心声';

    if (!state.aiTurns.length) {
      ui.pager.textContent = '0/0';
      ui.dlgStream.innerHTML = '<div class="xqvn-line">' + (typing ? '对方正在组织回复…' : '暂无回复，在下方发句话再点「点击回复」吧～') + '</div>';
      return;
    }

    if (state.turnCursor < 0) state.turnCursor = 0;
    if (state.turnCursor >= state.aiTurns.length) state.turnCursor = state.aiTurns.length - 1;

    var turnMsgs = state.aiTurns[state.turnCursor] || [];
    ui.pager.textContent = (state.turnCursor + 1) + '/' + state.aiTurns.length;

    ui.dlgStream.innerHTML = '';
    turnMsgs.forEach(function (m) {
      var isNew = !state.renderedIds[m.id];
      state.renderedIds[m.id] = true;
      ui.dlgStream.appendChild(buildLineNode(m, isNew));
    });

    ui.dlgStream.scrollTop = ui.dlgStream.scrollHeight;
  }

  async function syncThought() {
    var c = getCurChar();
    if (!c) return;
    try {
      if (typeof charThoughts === 'function') {
        var rows = await charThoughts(c.id);
        if (!rows || !rows.length) {
          ui.thoughtCap.textContent = '💭 ' + c.name + ' 的心声';
          ui.thoughtVoice.textContent = '还没有心声记录';
          ui.thoughtJot.textContent = '在角色设置里开启「自动更新心声」后，每次回复都会自动同步到这里。';
          return;
        }
        var t = rows[0].value;
        ui.thoughtCap.textContent = '💭 ' + c.name + ' 的最新心声';
        ui.thoughtVoice.textContent = t.heartfeltVoice ? '“' + t.heartfeltVoice + '”' : '';
        ui.thoughtJot.textContent = t.randomJottings || '';
        return;
      }
    } catch (_) {}
    ui.thoughtVoice.textContent = '暂未读取到心声';
    ui.thoughtJot.textContent = '';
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
    if (c && persist) {
      saveCharVn(c.id, { enabled: state.active });
    }
    if (state.active && c) {
      state.cid = c.id;
      var saved = await loadCharVn(c.id);
      state.assets = saved || { sprite: '', bg: '', scale: 1.02, offsetY: 20 };
      applyVisualAssets();
      state.lastTurnCount = 0;
      await syncMessages(true);
      startTypingWatcher();
    } else {
      stopTypingWatcher();
      state.thoughtOpen = false;
      if (ui.thoughtCard) ui.thoughtCard.hidden = true;
    }
  }

  function startTypingWatcher() {
    stopTypingWatcher();
    state.typingPoll = setInterval(function () {
      if (!state.active || !isChatActive()) return;
      var c = getCurChar();
      ui.statusHint.textContent = (c && checkTyping(c.id)) ? '对方正在输入中…' : '已关联主聊天记忆与心声';
    }, 600);
  }

  function stopTypingWatcher() {
    if (state.typingPoll) {
      clearInterval(state.typingPoll);
      state.typingPoll = null;
    }
  }

  function sendViaNative() {
    var v = ui.input.value.trim();
    if (!v) return;
    var nativeInput = document.getElementById('input');
    var nativeForm = document.getElementById('composer');
    if (!nativeInput || !nativeForm) {
      notify('未找到主聊天输入框');
      return;
    }
    nativeInput.value = v;
    ui.input.value = '';
    if (typeof nativeForm.requestSubmit === 'function') {
      nativeForm.requestSubmit();
    } else {
      nativeForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }
    setTimeout(function () { syncMessages(false); }, 180);
  }

  function replyViaNative() {
    var waitBtn = document.getElementById('b-wait');
    if (waitBtn) waitBtn.click();
    else if (typeof generateReply === 'function') generateReply();
    ui.statusHint.textContent = '对方正在输入中…';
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

  function bindEvents() {
    ui.back.addEventListener('click', function () {
      setVnMode(false, false);
      var nativeBack = document.querySelector('#s-chat header.bar [data-back]');
      if (nativeBack) nativeBack.click();
    });

    ui.toChat.addEventListener('click', function () { setVnMode(false, true); });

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

    ui.prev.addEventListener('click', function () {
      if (state.turnCursor > 0) {
        state.turnCursor -= 1;
        renderDialogue();
      }
    });
    ui.next.addEventListener('click', function () {
      if (state.turnCursor < state.aiTurns.length - 1) {
        state.turnCursor += 1;
        renderDialogue();
      }
    });
    ui.regen.addEventListener('click', regenViaNative);

    ui.send.addEventListener('click', sendViaNative);
    ui.input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendViaNative();
      }
    });
    ui.reply.addEventListener('click', replyViaNative);

    function openSpriteSheet() { ui.spriteSheet.hidden = false; }
    ui.btnSprite.addEventListener('click', openSpriteSheet);
    ui.emptySprite.addEventListener('click', openSpriteSheet);
    ui.spriteX.addEventListener('click', function () { ui.spriteSheet.hidden = true; });
    ui.spriteSheet.addEventListener('click', function (e) {
      if (e.target === ui.spriteSheet) ui.spriteSheet.hidden = true;
    });

    ui.btnBg.addEventListener('click', function () { ui.fileBg.click(); });
    ui.pickBg.addEventListener('click', function () { ui.fileBg.click(); });
    ui.pickSprite.addEventListener('click', function () { ui.fileSprite.click(); });

    ui.scale.addEventListener('input', function () {
      var v = parseFloat(ui.scale.value) || 1.02;
      state.assets.scale = v;
      ui.sprite.style.setProperty('--xqvn-s', v);
      ui.scaleV.textContent = Math.round(v * 100) + '%';
    });
    ui.scale.addEventListener('change', function () {
      if (state.cid) saveCharVn(state.cid, { scale: state.assets.scale });
    });

    ui.y.addEventListener('input', function () {
      var v = parseInt(ui.y.value, 10) || 0;
      state.assets.offsetY = v;
      ui.sprite.style.setProperty('--xqvn-y', v + 'px');
      ui.yV.textContent = v + 'px';
    });
    ui.y.addEventListener('change', function () {
      if (state.cid) saveCharVn(state.cid, { offsetY: state.assets.offsetY });
    });

    ui.fileSprite.addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f || !state.cid) return;
      try {
        var url = await readImageFile(f, false);
        state.assets.sprite = url;
        await saveCharVn(state.cid, { sprite: url });
        applyVisualAssets();
        ui.spriteSheet.hidden = true;
        notify('立绘已保存');
      } catch (err) {
        notify('立绘上传失败');
      }
    });

    ui.fileBg.addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f || !state.cid) return;
      try {
        var url = await readImageFile(f, true);
        state.assets.bg = url;
        await saveCharVn(state.cid, { bg: url });
        applyVisualAssets();
        ui.spriteSheet.hidden = true;
        notify('场景背景已保存');
      } catch (err) {
        notify('背景上传失败');
      }
    });

    ui.clearSprite.addEventListener('click', async function () {
      if (!state.cid) return;
      state.assets.sprite = '';
      await saveCharVn(state.cid, { sprite: '' });
      applyVisualAssets();
      notify('已清除当前角色立绘');
    });

    ui.clearBg.addEventListener('click', async function () {
      if (!state.cid) return;
      state.assets.bg = '';
      await saveCharVn(state.cid, { bg: '' });
      applyVisualAssets();
      notify('已清除当前角色背景');
    });

    ui.btnHist.addEventListener('click', async function () {
      await syncMessages(false);
      var c = getCurChar();
      var cname = c ? c.name : '角色';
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
    ui.histSheet.addEventListener('click', function (e) {
      if (e.target === ui.histSheet) ui.histSheet.hidden = true;
    });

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
    function scheduleSync(jump) {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(function () {
        if (state.active && isChatActive()) syncMessages(jump);
      }, 90);
    }

    new MutationObserver(function () { scheduleSync(false); }).observe(msgs, { childList: true });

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
      btn.innerHTML = '<span class="xqvn-rail-ico">' + (cfg.icon || '✦') + '</span><span class="xqvn-rail-txt"></span>';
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
