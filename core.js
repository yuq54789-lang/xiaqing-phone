/* =====================================================================
 * 我的小手机 —— 单文件版
 * 结构：① 数据库  ② 提示词拼接  ③ 调用模型（含流式）  ④ 记忆  ⑤ 界面
 * 数据格式见 myphone-format-v1.md
 * ===================================================================== */

/* ---------- ① 数据库（原生 IndexedDB，无需外部库） ---------- */
var DB_NAME = 'myphone', DB_VER = 6, db = null;
var STORES = {
  characters: { keyPath: 'id' },
  messages: { keyPath: 'id', index: [['byChar', ['characterId', 'ts', 'id']]] },
  memories: { keyPath: 'id', index: [['byChar', 'characterId']] },
  thoughts: { autoIncrement: true },
  worldBooks: { keyPath: 'id' },
  worldBookCategories: { keyPath: 'id' },
  userPersonas: { keyPath: 'id' },
  offlinePresets: { keyPath: 'id' },   /* 线下模式写作预设 */
  beautyPresets: { keyPath: 'id' },    /* 美化预设 */
  miniPresets: { keyPath: 'id' },      /* 小预设：字体 / 提示音 / 美化 CSS / 气泡 CSS，每项单独存 */
  stickers: { keyPath: 'id' },
  stickerCategories: { keyPath: 'id' },
  playlists: { keyPath: 'id' },        /* 音乐歌单：每人（我 / 每个角色）一份 */
  moments: { keyPath: 'id' },          /* 朋友圈动态（含点赞、评论） */
  settings: { keyPath: 'key' }
};

function openDB() {
  return new Promise(function (res, rej) {
    var req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = function () {
      var d = req.result;
      Object.keys(STORES).forEach(function (name) {
        if (d.objectStoreNames.contains(name)) return;   /* 老用户升级：只补新增的仓库，不动已有数据 */
        var def = STORES[name];
        var os = d.createObjectStore(name, def.keyPath ? { keyPath: def.keyPath } : { autoIncrement: true });
        (def.index || []).forEach(function (ix) { os.createIndex(ix[0], ix[1]); });
      });
    };
    req.onsuccess = function () { db = req.result; res(db); };
    req.onerror = function () { rej(req.error); };
  });
}
function reqP(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
function dbGet(store, key) { return reqP(db.transaction(store).objectStore(store).get(key)); }
function dbAll(store) { return reqP(db.transaction(store).objectStore(store).getAll()); }
function dbPut(store, val) { dbDirty = true; return reqP(db.transaction(store, 'readwrite').objectStore(store).put(val)); }
function dbDel(store, key) { dbDirty = true; return reqP(db.transaction(store, 'readwrite').objectStore(store).delete(key)); }
function dbClear(store) { dbDirty = true; return reqP(db.transaction(store, 'readwrite').objectStore(store).clear()); }
function dbBulkPut(store, arr) {
  dbDirty = true;
  return new Promise(function (res, rej) {
    if (!arr || !arr.length) return res();
    var tx = db.transaction(store, 'readwrite'), os = tx.objectStore(store);
    for (var i = 0; i < arr.length; i++) os.put(arr[i]);
    tx.oncomplete = res; tx.onerror = function () { rej(tx.error); }; tx.onabort = function () { rej(tx.error); };
  });
}
function dbAllWithKeys(store) {
  return new Promise(function (res, rej) {
    var out = [], cur = db.transaction(store).objectStore(store).openCursor();
    cur.onsuccess = function () { var c = cur.result; if (c) { out.push({ key: c.primaryKey, value: c.value }); c.continue(); } else res(out); };
    cur.onerror = function () { rej(cur.error); };
  });
}
function dbByIndex(store, index, key) { return reqP(db.transaction(store).objectStore(store).index(index).getAll(key)); }

/* 取某角色的一页消息（从新到旧，返回时已按时间正序）。before = {ts,id} 表示取比它更早的 */
function pageMessages(cid, before, limit) {
  return new Promise(function (res, rej) {
    var idx = db.transaction('messages').objectStore('messages').index('byChar');
    var upper = before ? [cid, before.ts, before.id] : [cid, Infinity, '￿'];
    var range = IDBKeyRange.bound([cid, -Infinity, ''], upper, false, !!before);
    var out = [], cur = idx.openCursor(range, 'prev');
    cur.onsuccess = function () {
      var c = cur.result;
      if (c && out.length < limit) { out.push(c.value); c.continue(); }
      else res(out.reverse());
    };
    cur.onerror = function () { rej(cur.error); };
  });
}
function countMessagesAfter(cid, ts) {
  return new Promise(function (res, rej) {
    var idx = db.transaction('messages').objectStore('messages').index('byChar');
    var r = reqP(idx.count(IDBKeyRange.bound([cid, ts, '￿'], [cid, Infinity, '￿'], true, false)));
    r.then(res, rej);
  });
}

/* ---------- 设置 ---------- */
/* 系统提示词里的「回复要求」：内置在代码里，不在界面上显示 */
var TTS_TAGS = ['笑', '轻笑', '咯咯笑', '叹气', '惊呼', '吸气', '呼气', '喘息', '耳语', '唱歌', '哼歌', '结巴', '停顿', '哭声', '抽泣', '呜咽', '呻吟', '清嗓', '咳嗽', '吸鼻子', '咂嘴', '啧嘴', '打哈欠', '打喷嚏', '打嗝', '吞咽', '闷哼', '冷笑', '哼鼻子'];
/* ElevenLabs (eleven_v3) 语气词规则：方括号标签直接写在要念的话里，模型不念出来而是按语气演绎 */
var TTS_EL_VOICE_RULES = '# 发语音（ElevenLabs eleven_v3）\n'
  + '想发语音消息时，把那一条单独写成一行：[语音：说的话]（不需要写竖线和语气指令，直接用方括号语气词控制情绪和语气）。\n'
  + '说的话会自动显示成文字（方括号里的语气词会自动隐藏，不会显示在屏幕上），不用再重复。偶尔用，适合轻声说话、撒娇、叹气、情绪起伏的时候；想说的话较长时，像微信发语音一样拆成几条简短的语音分开发（每条十几到三十字左右，不要把一大段全塞进一条长语音里），每次回复最多 5 条。\n'
  + '语气词用法：用方括号包着标签塞在要念的话里，一句最多放一两个，不要每句都带，带多了假。可用标签：\n'
  + '- 情绪：[sad] [angry] [happy] [happily] [cheerfully] [excited] [curious] [nervous] [sarcastic] [mischievously] [annoyed] [surprised] [thoughtful] [appalled] [warmly] [calmly] [sympathetic] [apologetic] [sorrowful] [frustrated]\n'
  + '- 说话方式：[whispers] [whisper] [softly] [shouts] [rushed] [drawn out] [pause] [short pause] [long pause] [firmly]\n'
  + '- 真人反应：[laughs] [laughs harder] [starts laughing] [chuckles] [giggles] [wheezing] [sighs] [exhales] [exhales sharply] [inhales deeply] [gasps] [crying] [sobbing] [sniffs] [clears throat] [snorts] [gulps] [swallows] [happy gasp] [frustrated sigh]\n'
  + '- 特殊：[sings] [woo]\n'
  + '- 亲密/亲吻声效（按情境自然选用，不要堆砌）：Muah、[啄吻]、[啧]、[吮吻]、[舔舐]、[舔吮]、[闷哼]、[黏液声响]、[气喘]、[kiss]、[kissing sounds]、[moans softly]、[breathless]\n'
  + '也可用省略号“…”制造停顿。\n'
  + '示例：[语音：[whispers] 过来，今天也辛苦了。[chuckles]]';
/* 语音条里显示的文字：去掉所有半角/全角方括号及里面的声音标签（传给 TTS 的仍保留标签） */
function stripVoiceTags(t) { return String(t || '').replace(/[\[［][^\]］]+[\]］]/g, '').replace(/\s{2,}/g, ' ').trim(); }
var OUTPUT_RULES = '像真人在手机上聊天一样回复：口语化、简短自然。\n把回复拆成多条短消息，每条消息单独一行（最多 60 条）。\n想引用用户最近说过的话，写 [引用：原话片段]你的回复。\n【输出格式】直接输出纯文本聊天内容：不要 JSON，不要 Markdown 代码围栏。特殊内容一律用标签，标签不属于聊天正文：\n- 表情包：单独一行 [表情包：名称]\n- 语音（仅在后文允许发语音时）：单独一行 [语音：语气指令｜说的话]（语气指令可选，详见后文「发语音」）\n- 状态（可选，放在回复最末尾另起一行）：<状态>类型｜短描述</状态>，类型只能是 在线、忙碌、离开、睡觉 之一，短描述不超过 16 字，例如 <状态>在线｜在想你</状态>\n- 心声、朋友圈、拍一拍、转账、一起听歌的标签，按后文对应章节的说明写（没有对应章节就不要写）。\n不要在开头写角色名字，不要写旁白、括号动作或解释，除非角色设定要求这样。每次开口根据当前话题和心情自然起头，不要重复近期开头词。始终保持角色设定，不要承认自己是 AI。不输出思考过程或英文说明。';
var OFFLINE_RULES = '现在是线下场景，你和用户面对面相处。用小说式的叙述回复：用第三人称写角色的动作、神态、环境，对白用「」括起来，连贯地写成一段或几段文字。篇幅 {{MIN}} 到 {{MAX}} 字，一次写完，不要拆成多条消息，不要发表情包，不要用你的名字做开头。只写角色自己的言行和感受，不要替用户说话、替用户做动作。始终保持角色设定，不要承认自己是 AI。\n【输出格式】直接输出叙述正文纯文本，不要 JSON，不要代码围栏。需要时可在正文末尾另起一行加 <状态>…</状态>、<心声>…</心声>、<朋友圈>…</朋友圈> 标签（写法见后文对应章节），标签不属于正文。';
/* 线下模式的完整规则 = 内置规则（字数按角色设置填） + 你选的预设（文风/格式要求） */
function offlineRules(c, preset) {
  var w = (c && c.offlineWords) || {}, mn = Number(w.min) > 0 ? Math.round(w.min) : 200, mx = Number(w.max) > 0 ? Math.round(w.max) : 600;
  if (mn > mx) { var t = mn; mn = mx; mx = t; }
  var out = OFFLINE_RULES.replace('{{MIN}}', mn).replace('{{MAX}}', mx);
  if (preset && preset.content && String(preset.content).trim()) out += '\n\n# 线下写作预设（文风、格式的额外要求，请遵守）\n' + String(preset.content).trim();
  return out;
}
/* 心声并入回复：不另外请求，让模型在同一次回复末尾顺带写 */
var THOUGHT_RULES = '当原有心声功能要求生成时，在回复最末尾另起几行写：\n<心声>\n心声：一句话，不超过 40 字\n散记：零碎的想法，不超过 120 字\n</心声>\n这不是聊天正文，不要把心声念给用户听。';
var MOMENT_RULES = '你和用户互为朋友圈好友。上文提供了最近动态及动态 ID。需要发动态、点赞或评论时，在回复最末尾写一个 <朋友圈> 标签，里面每行一项，没有的项整行省略：\n发布：新动态正文，不超过 100 字\n点赞：动态ID，多个用逗号隔开\n评论：动态ID｜评论内容｜被回复的人（可省略；最多 4 条，每条一行）\n例如：\n<朋友圈>\n点赞：m1\n评论：m1｜哈哈这张好看\n</朋友圈>\n不要重复评论已互动内容，不要频繁发动态；没有互动时不要写这个标签。朋友圈标签不是聊天正文。';
var DEFAULTS = {
  baseUrl: '', apiKey: '', model: '', temperature: 0.8,
  stream: false, themeId: 'default', customCss: '', homeBg: '', listBg: '', iconLabelColor: '', fontUrl: '', fontData: '', fontName: '',
  secBaseUrl: '', secApiKey: '', secModel: '',
  scanDepth: 5, worldBookMaxChars: 6000, defaultContext: 30, ctxWindow: 25, ctxStep: 30,
  segMax: 450, profileMax: 1500, memCompressAt: 8000, memStageMax: 1500, memAutoCompress: true, memHotDays: 365, memRecallMax: 3, memConfirm: false, memTemp: 0.2, tokBudgetOn: false, tokBudget: 60000, maxOutTokens: 0, stickerPromptLimit: 60, period: null, myProfile: null, musicApi: '', musicApiBackup: '', apiPresets: [], activePresetId: null, secApiPresets: [], activeSecPresetId: null, weather: null, homeLayout: null,
  bubbleSlow: 1,                 /* 气泡出现速度倍数：1=默认，越大越慢 */
  notifyUrl: '', notifyName: '', /* 消息提示音（网址 / 上传的文件名） */
  clockLayout: 'h', clockColor: '', dateColor: '', wxColor: '', clockDy: 0, dateDy: 0, wxDy: 0, clockDx: 0, dateDx: 0, wxDx: 0,   /* 时钟：横/竖排、三处文字颜色、三处上下及左右位置（互不绑定） */
  iconUrls: {},                  /* 自定义桌面图标：{ 应用名: 图片网址或 data URI } */
  showTime: true,                /* 每条气泡下面显示时间（几点几分） */
  autoStripFormat: true,         /* 自动去格式：清除 AI 回复里的 Markdown 符号、多余 HTML/XML 标签与空行（新旧消息均生效） */
    enterSend: false,              /* 回车发送（电脑键盘）：开=Enter 发送、Shift+Enter 换行；关=Enter 换行、Ctrl+Enter 发送 */
  sysNotify: false,              /* 页面在后台时发系统通知（需要浏览器允许） */
  voiceSend: 'audio',            /* 发语音给 AI 的方式：audio=直接发音频（Gemini 等能听的模型）；text=STT 转文字+语气提示（全模型通用） */
  trEmail: ''                    /* MyMemory 提额邮箱（挂上有效邮箱后，每日免费额度从 5000 字符提高到 50000 字符） */
};
var settings = Object.assign({}, DEFAULTS);
var notifyFile = '';   /* 上传的提示音文件（data URI，单独存） */
var homeBgFile = '';   /* 上传的桌面壁纸原图（单独存，不压缩） */
var listBgFile = '';   /* 上传的聊天列表背景原图（单独存，不压缩） */
async function loadSettings() {
  var row = await dbGet('settings', 'app');
  settings = Object.assign({}, DEFAULTS, row ? row.value : {});
}
function saveSettings() { return dbPut('settings', { key: 'app', value: settings }); }

/* ---------- ② 提示词拼接 ---------- */
function uid(prefix) { return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

/* 世界书：扫描最近的文字，命中关键词的条目才放进提示词；没有关键词的条目=常驻 */
function triggeredEntries(books, texts, maxChars) {
  var hay = texts.join('\n').toLowerCase(), out = [], total = 0;
  books.forEach(function (b) {
    (b.entries || []).forEach(function (e) {
      if (e.enabled === false || !e.content) return;
      var keys = (e.keys || []).filter(Boolean);
      var hit = keys.length === 0 || keys.some(function (k) { return hay.indexOf(String(k).toLowerCase()) !== -1; });
      if (!hit) return;
      if (total + e.content.length > maxChars) return;
      total += e.content.length;
      out.push({ book: b.name, title: e.title, content: e.content, always: keys.length === 0 });
    });
  });
  return out;
}

/* ====================================================================
 * 记忆 v2（总结 / 固定信息 / 二次压缩 / 提示词注入）
 * 全部存在 memories 表里，一条记录 = 一条记忆，靠字段区分类型：
 *   固定信息  kind:'profile'，id 固定为 'profile-' + 角色id，每个角色只有 1 条（称呼、生日、喜好、忌口、约定……）
 *   手写记忆  kind:'note'（旧数据里带 core 标记的也算）——每次都带
 *   分段摘要  kind:'summary', seg:true, from/to = 这一段原话的起止时间——每次都带，按时间从早到晚
 *   阶段摘要  kind:'summary', stage:true, merged:[被合并的条目 id]——二次压缩的产物，带法和分段摘要一样
 *   旧版总结  kind:'summary' / 'refined'（没有 seg / stage 标记）——带法和分段摘要一样
 *   待确认    pending:true（开了「总结先确认」时的草稿，确认前不进提示词）
 *   已归档    archived:true, mergedInto:阶段摘要的 id（被二次压缩合并掉的原条目：不进提示词，记忆页里能看到、能撤销合并）
 * 没有关键词匹配、没有随机抽取：带哪些记忆完全由上面的类型决定，每次都一样。
 * ==================================================================== */
var MEM_KEEP_NEWEST = 3;   /* 自动二次压缩时，最新的几条不动 */
function memNum(v, def, min, max) { var n = Number(v); if (v === '' || v == null || !isFinite(n)) return def; return Math.min(max, Math.max(min, n)); }
function memKey(m) { return Number(m.to) || Number(m.ts) || 0; }
function memClass(m) {
  if (m.kind === 'profile') return 'profile';
  if (m.archived) return 'archived';
  if (m.kind === 'note' || m.core) return 'manual';
  if (m.pending) return 'pending';
  return 'auto';
}
function memCollect(rows) {
  var o = { profile: null, manual: [], auto: [], pending: [], archived: [] };
  (rows || []).forEach(function (m) {
    var k = memClass(m);
    if (k === 'profile') { if (!o.profile || (m.ts || 0) > (o.profile.ts || 0)) o.profile = m; }
    else o[k].push(m);
  });
  var asc = function (a, b) { return memKey(a) - memKey(b) || (a.ts || 0) - (b.ts || 0); };
  ['manual', 'auto', 'pending', 'archived'].forEach(function (k) { o[k].sort(asc); });
  return o;
}
function memText(m) { return String(m.content || '').trim(); }
/* 要带进提示词的记忆（只看类型，不看聊天内容） */
function memForPrompt(rows) {
  var c = memCollect(rows), has = function (m) { return !!memText(m); };
  return { profile: c.profile ? memText(c.profile) : '', manual: c.manual.filter(has), auto: c.auto.filter(has), pending: c.pending.length, archived: c.archived.length };
}
function memDay(ts) { var d = new Date(ts); return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
/* 一条摘要对应的日期：同一天写一天，跨天写「起～止」；旧的合并摘要不知道起点就写「截至…」 */
function memLabel(m) {
  var a = Number(m.from) || 0, b = Number(m.to) || Number(m.ts) || 0;
  if (!b) return '';
  if (!a) return m.stage ? '截至' + memDay(b) : memDay(b);
  var x = memDay(a), y = memDay(b); return x === y ? x : x + '～' + y;
}
function memLine(m) { var l = memLabel(m); return (l ? '[' + l + '] ' : '') + memText(m); }
function memChars(list) { return list.reduce(function (n, m) { return n + memText(m).length; }, 0); }
/* 给总结模型看的聊天记录：每换一天插一行日期，让它写得出「几月几号发生了什么」 */
function memTranscript(msgs, char) {
  var me = char.userNickname || '用户', her = char.realName || char.name, last = '', out = [];
  msgs.forEach(function (m) {
    if (m.type === 'pat') return;
    var d = memDay(m.ts); if (d !== last) { out.push('—— ' + d + ' ——'); last = d; }
    out.push((m.role === 'assistant' ? her : me) + '：' + msgToText(m));
  });
  return out.join('\n');
}
function memMonth(ts) {
  var n = Number(ts); if (!n || !isFinite(n)) return '';
  var d = new Date(n); if (isNaN(d.getTime())) return '';
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
}
function memMonthOf(m) { return (m && m.month) || memMonth((m && (m.from || m.to || m.ts)) || 0); }
function memParseTags(raw) {
  var t = String(raw || '').replace(/^[：:\s]+/, '').trim();
  if (!t || /^[（(【\[]?\s*无\s*[）)】\]]?[。.]?$/.test(t)) return [];
  var seen = {}, out = [];
  t.split(/[,，、;；\n/|｜]+/).forEach(function (w) {
    w = w.replace(/^[#＃\-—•*·\d.、\s]+|[。！!？?\s]+$/g, '').trim();
    if (!w || w.length < 2 || w.length > 20 || /^无$/.test(w)) return;
    var k = w.toLowerCase(); if (seen[k]) return; seen[k] = 1; out.push(w);
  });
  return out.slice(0, 8);
}
/* 解析总结模型的输出：【本段摘要】+【关键词】+【固定信息】，顺序不限；没写标记就把整段当摘要；固定信息写「无」就当没变化 */
function parseMemOut(out) {
  var t = String(out || '').trim(), re = /【\s*(本段摘要|关键词|固定信息)\s*】/g, marks = [], m;
  while ((m = re.exec(t))) marks.push({ name: m[1], start: m.index, end: m.index + m[0].length });
  if (!marks.length) return { seg: t, tags: [], profile: null };
  var parts = {};
  marks.forEach(function (mk, i) { var next = marks[i + 1] ? marks[i + 1].start : t.length; if (parts[mk.name] == null) parts[mk.name] = t.slice(mk.end, next).trim(); });
  var seg = (parts['本段摘要'] || '').replace(/^[：:\s]+/, '').trim();
  var tags = memParseTags(parts['关键词'] || '');
  var pr = parts['固定信息'] == null ? null : parts['固定信息'].replace(/^[：:\s]+/, '').trim();
  if (pr !== null && (!pr || /^[（(【\[]?\s*无\s*[）)】\]]?[。.]?$/.test(pr))) pr = null;
  return { seg: seg, tags: tags, profile: pr };
}
/* 按需召回：从已归档的原分段摘要里，根据最近几句聊天里的关键词/月份捞回最相关的几条（纯本地匹配，0 额外请求） */
var MEM_STOP = { '我们': 1, '你们': 1, '他们': 1, '什么': 1, '怎么': 1, '为什么': 1, '记得': 1, '忘记': 1, '之前': 1, '以前': 1, '后来': 1, '现在': 1, '今天': 1, '明天': 1, '昨天': 1, '那个': 1, '这个': 1, '就是': 1, '还是': 1, '可以': 1, '不是': 1, '没有': 1, '一下': 1, '时候': 1, '觉得': 1, '知道': 1, '喜欢': 1, '其实': 1, '然后': 1, '因为': 1, '所以': 1, '但是': 1, '如果': 1, '真的': 1, '好像': 1, '已经': 1, '一直': 1, '应该': 1, '不会': 1, '不要': 1, '不能': 1, '可能': 1, '一点': 1, '这里': 1, '那里': 1, '这样': 1, '那样': 1, '自己': 1, '事情': 1, '东西': 1, '感觉': 1, '发生': 1, '聊聊': 1, '说说': 1, '哈哈': 1, '呵呵': 1, '嗯嗯': 1, '好的': 1 };
var MEM_ZH_MON = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10, '十一': 11, '十二': 12 };
function memSplitHotCold(auto, hotDays, nowTs) {
  var days = memNum(hotDays, 365, 0, 36500);
  if (!days) return { hot: (auto || []).slice(), cold: [] };
  var now = nowTs || Date.now(), cutoff = now - days * 86400000, hot = [], cold = [];
  (auto || []).forEach(function (m) {
    var ts = memKey(m);
    if (m.stage && ts > 0 && ts < cutoff) cold.push(m);
    else hot.push(m);
  });
  return { hot: hot, cold: cold };
}
function memExtractYears(text, nowTs) {
  var d = new Date(nowTs || Date.now()), cy = d.getFullYear(), set = {};
  var ry = /(20\d{2})\s*年/g, my;
  while ((my = ry.exec(text))) set[my[1]] = true;
  if (/大前年/.test(text)) set[String(cy - 3)] = true;
  else if (/前年/.test(text)) set[String(cy - 2)] = true;
  if (/去年/.test(text)) set[String(cy - 1)] = true;
  return Object.keys(set);
}
function memExtractMonths(text, nowTs) {
  var d = new Date(nowTs || Date.now()), cy = d.getFullYear(), cm = d.getMonth() + 1, set = {};
  function addYM(y, m) {
    while (m <= 0) { m += 12; y--; }
    while (m > 12) { m -= 12; y++; }
    set[y + '-' + ('0' + m).slice(-2)] = true;
  }
  function relYear(pre, mo) {
    if (pre === '去年') return cy - 1;
    if (pre === '前年') return cy - 2;
    if (pre === '大前年') return cy - 3;
    if (pre === '今年') return cy;
    return mo > cm ? cy - 1 : cy;
  }
  var r1 = /(?:(20\d{2})\s*年\s*|(去年|前年|大前年|今年)\s*)?(1[0-2]|0?[1-9])\s*月/g, m1;
  while ((m1 = r1.exec(text))) {
    var mo = Number(m1[3]), y = m1[1] ? Number(m1[1]) : relYear(m1[2], mo);
    addYM(y, mo);
  }
  var r2 = /(?:(20\d{2})\s*年\s*|(去年|前年|大前年|今年)\s*)?(十二|十一|十|[一二三四五六七八九])\s*月/g, m2;
  while ((m2 = r2.exec(text))) {
    var mo2 = MEM_ZH_MON[m2[3]], y2 = m2[1] ? Number(m2[1]) : relYear(m2[2], mo2);
    if (mo2) addYM(y2, mo2);
  }
  if (/上上个?月/.test(text)) addYM(cy, cm - 2);
  else if (/上个?月/.test(text)) addYM(cy, cm - 1);
  return Object.keys(set);
}
function memQueryTokens(text) {
  var clean = String(text || '').toLowerCase().replace(/https?:\/\/\S+/g, ' ');
  var seen = {}, out = [];
  (clean.match(/[a-z0-9]{3,16}/g) || []).forEach(function (w) { if (!seen[w]) { seen[w] = 1; out.push(w); } });
  (clean.match(/[\u4e00-\u9fff]{2,}/g) || []).forEach(function (seg) {
    if (seg.length <= 4) { if (!MEM_STOP[seg] && !seen[seg]) { seen[seg] = 1; out.push(seg); } return; }
    for (var i = 0; i <= seg.length - 2; i++) {
      var g2 = seg.slice(i, i + 2);
      if (!MEM_STOP[g2] && !seen[g2]) { seen[g2] = 1; out.push(g2); }
      if (i <= seg.length - 3) {
        var g3 = seg.slice(i, i + 3);
        if (!MEM_STOP[g3] && !seen[g3]) { seen[g3] = 1; out.push(g3); }
      }
    }
  });
  return out.slice(0, 60);
}
function memRecallArchived(pool, recentMsgs, limit, nowTs) {
  limit = memNum(limit, 3, 0, 8);
  if (!limit || !pool || !pool.length || !recentMsgs || !recentMsgs.length) return [];
  var recent = recentMsgs.filter(function (m) { return !m.hidden && m.type !== 'system' && m.type !== 'pat'; }).slice(-8);
  var hay = recent.map(function (m) { return msgToText(m); }).join('\n'), hayLow = hay.toLowerCase();
  if (!hayLow.trim()) return [];
  var wantMonths = memExtractMonths(hay, nowTs);
  var wantYears = memExtractYears(hay, nowTs);
  var tokens = memQueryTokens(hay);
  var scored = [];
  pool.forEach(function (m) {
    var txt = memText(m); if (!txt) return;
    var txtLow = txt.toLowerCase(), sc = 0;
    var ym = memMonthOf(m), yr = ym ? ym.slice(0, 4) : '';
    if (ym && wantMonths.indexOf(ym) !== -1) sc += 5;
    else if (yr && wantYears.indexOf(yr) !== -1) sc += (m.stage ? 5 : 4);
    (Array.isArray(m.tags) ? m.tags : []).forEach(function (tg) {
      var tl = String(tg || '').trim().toLowerCase();
      if (tl.length >= 2 && hayLow.indexOf(tl) !== -1) sc += 4;
    });
    /* 兼容没有 tags 的老归档记忆：用最近聊天里的实词匹配正文 */
    var tokHits = 0;
    for (var i = 0; i < tokens.length && tokHits < 4; i++) {
      if (txtLow.indexOf(tokens[i]) !== -1) { tokHits++; sc += 2; }
    }
    if (sc >= 4) scored.push({ m: m, sc: sc, ts: memKey(m) });
  });
  if (!scored.length) return [];
  scored.sort(function (a, b) { return b.sc - a.sc || b.ts - a.ts; });
  return scored.slice(0, limit).map(function (x) { return x.m; }).sort(function (a, b) { return memKey(a) - memKey(b); });
}
/* 固定信息的「已有」版本：已确认的那份，加上还没确认的草稿里更新的那几次（这样连续总结时不会互相覆盖） */
function memProfilePrior(rows, cid) {
  var base = null; (rows || []).forEach(function (m) { if (m.kind === 'profile' && (!base || (m.ts || 0) > (base.ts || 0))) base = m; });
  var text = base ? memText(base) : '', src = base ? (base.srcTs || 0) : 0;
  (rows || []).filter(function (m) { return m.pending && m.profile != null; }).sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); })
    .forEach(function (m) { if ((m.ts || 0) > src) { text = String(m.profile || '').trim(); src = m.ts || 0; } });
  return text;
}

/* ---- 上下文：短期窗口 + 总结指针（窗口之外、已经总结过的原话不再混进聊天记录） ---- */
function ctxParams(char) {
  var W = char.contextLimit > 0 ? char.contextLimit : (Number(settings.ctxWindow) > 0 ? Number(settings.ctxWindow) : 25);
  var am = char.autoMemory || {}, S = am.step > 0 ? am.step : (Number(settings.ctxStep) > 0 ? Number(settings.ctxStep) : 30);
  return { W: Math.max(2, Math.floor(W)), S: Math.max(1, Math.floor(S)), auto: !!am.enabled };
}
function fmtGap(ms) {
  var m = Math.round(ms / 60000); if (m < 60) return m + ' 分钟';
  var hh = Math.floor(m / 60); if (hh < 24) return hh + ' 小时' + (m % 60 ? ' ' + (m % 60) + ' 分钟' : '');
  var d = Math.floor(hh / 24); return d + ' 天' + (hh % 24 ? ' ' + (hh % 24) + ' 小时' : '');
}
function weekPart(ts, tz) {
  try {
    var p = new Intl.DateTimeFormat('zh-CN', { weekday: 'long', hour: 'numeric', hour12: false, timeZone: tz || undefined }).formatToParts(new Date(ts)), wd = '', hr = 0;
    p.forEach(function (x) { if (x.type === 'weekday') wd = x.value; if (x.type === 'hour') hr = Number(x.value) % 24; });
    return wd + ' ' + (hr < 5 ? '凌晨' : hr < 9 ? '早上' : hr < 12 ? '上午' : hr < 14 ? '中午' : hr < 18 ? '下午' : hr < 23 ? '晚上' : '深夜');
  } catch (e) { return ''; }
}
function fmtTime(ts, tz) {
  try { return new Date(ts).toLocaleString('zh-CN', { hour12: false, timeZone: tz || undefined }); }
  catch (e) { return new Date(ts).toLocaleString('zh-CN', { hour12: false }); }
}

function buildSystemSections(ctx) {
  var c = ctx.char, s = ctx.settings, L = [], D = false;   /* D：易变的背景（世界书/心声/时间/听歌/手机动态…）不放这里，放到 buildDepth 里紧贴最新消息 */
  function push(name, text) { L.push({ name: name, text: text }); }
  push('开头（身份说明）', '你正在扮演「' + (c.realName || c.name) + '」，' + (c.offlineMode ? '和用户面对面相处。' : '通过手机和用户聊天。'));
  push('角色在线状态', '# 角色在线状态\n需要更新角色状态时，在回复最末尾另起一行写 <状态>类型｜短描述</状态>（类型只能是 在线、忙碌、离开、睡觉 之一，短描述不超过 16 字）。状态不必每次改变，只在符合当前情境时更新；不要把状态信息写进聊天正文。');
  if (c.persona) push('角色设定', '# 角色设定\n' + c.persona);
  var me = [];
  if (c.userNickname) me.push('你称呼用户为：' + c.userNickname);
  if (c.userPersona) me.push(c.userPersona);
  if (me.length) push('用户', '# 用户\n' + me.join('\n'));
  if (ctx.entries && ctx.entries.length) {
    push('世界书', '# 世界书（已挂载的全部设定；每次回复均需遵守）\n' + ctx.entries.map(function (e) {
      return '【' + (e.title || e.book) + '】\n' + e.content;
    }).join('\n\n'));
  }
  /* 顺序固定：世界书 → 固定信息 → 手写记忆 → 过往记忆摘要 →（后面是聊天记录）。过往摘要明确标成「背景参考」，不是现在的对话 */
  if (ctx.profile) push('固定信息与关系里程碑', '# 固定信息与关系里程碑（长期成立的事实与重要节点：称呼、生日、喜好、忌口、约定、重大经历）\n' + ctx.profile);
  if (ctx.manual && ctx.manual.length) push('手写记忆', '# 手写记忆（一直成立，每次都要记得）\n' + ctx.manual.map(function (m) { return '- ' + memText(m); }).join('\n'));
  if (ctx.auto && ctx.auto.length) push('过往记忆摘要', '# 过往记忆摘要（背景参考：下面是已经发生过的事，按时间从早到晚。它们不是现在的对话，不要逐条复述，也不要把它们当成用户刚说的话；最近的聊天原话在后面）\n' + ctx.auto.map(memLine).join('\n'));
  if (ctx.recalled && ctx.recalled.length) push('相关回忆', '# 相关回忆（你刚才突然想起来的过往细节，与当前话题或提到的月份有关；自然接话即可，不要说「我查了记忆」）\n' + ctx.recalled.map(memLine).join('\n'));
  if (!D && !c.offlineMode && ctx.stickers && ctx.stickers.length) {
    push('可发送的表情包', '# 可发送的表情包\n想发表情包时，单独占一行，写成 [表情包：名称]，名称必须从下面选一个，不要自己编：\n' +
      ctx.stickers.map(function (st) { return st.name; }).join('、'));
  }
  if (!D && ctx.thought) {
    push('你此刻的内心', '# 你此刻的内心（只有你自己知道，不要直接念出来，但要让言行和它保持一致）\n心声：' + ctx.thought.heartfeltVoice + (ctx.thought.randomJottings ? '\n散记：' + ctx.thought.randomJottings : ''));
  }
  if (D && c.timeAware !== false) push('时间感', '# 时间感\n对话里「[间隔 …]」是两条消息之间隔了多久，仅供你感知时间，不要念出来。当前时间会放在最新消息前面的「背景资料」里。');
  else if (c.timeAware !== false) {
    var tl = '# 当前时间\n' + fmtTime(ctx.now, c.timeZone) + '（' + weekPart(ctx.now, c.timeZone) + '）';
    if (ctx.gap > 10 * 60 * 1000) tl += '\n距离你上一次回复已经过去了 ' + fmtGap(ctx.gap) + '。请按这个时间感来说话（比如隔了很久会问候、半夜会说该睡了、饭点会提吃饭），自然就好，不要机械地报时。';
    tl += '\n对话里「[间隔 …]」是两条消息之间隔了多久，仅供你感知时间，不要念出来。';
    push('当前时间', tl);
  }
  push('回复要求', '# 回复要求\n' + (c.offlineMode ? offlineRules(c, ctx.preset) : OUTPUT_RULES));
  if (ctx.wantThought) push('心声（附加输出）', '# 心声（附加输出）\n' + THOUGHT_RULES);
  if (ctx.musicText) push('一起听歌规则', ctx.musicText);
  if (ctx.musicState) push('当前一起听状态', '# 当前一起听状态\n' + ctx.musicState);
  if (!c.offlineMode) push('拍一拍与转账', '# 拍一拍与转账\n' + ACT_RULES);
  if (ctx.periodText) push('用户的经期', ctx.periodText);
  if (ctx.watchText) push('用户的手机动态', PW_RULES + ctx.watchText);
  if (ctx.momentsText) push('朋友圈', ctx.momentsText + '\n\n# 朋友圈互动规则\n' + MOMENT_RULES);
  if (ctx.changes) push('消息的变动', '# 消息的变动\n用户有时会撤回、删除或编辑消息。方括号里的「[用户撤回了一条消息。撤回前的内容：…]」「[用户删除了…]」和消息后面的「（…原文是…）」就是你看到的变动，你确实知道原来写了什么。像真人一样自然地反应（好奇、调侃、装作没看见都行，看角色性格），不要机械复述这些提示，也不要每次都点破。');
  if (c.aiVoice && !c.offlineMode) {
    if (ttsCfg().format === 'elevenlabs') push('发语音', TTS_EL_VOICE_RULES);
    else push('发语音', '# 发语音\n想发语音消息时，把那一条单独写成一行：[语音：语气指令｜说的话]（不指定语气时也可直接写 [语音：说的话]）。\n「语气指令」用来控制这条语音的音量、语速和情绪强度（不会被念出来，也不会显示在文字里），必须控制在一句话内，只写怎么说（例如：语速放慢，轻声撒娇 / 生气，声音大一点），不要写音色要求。\n竖线后面是语音里说的原话（口语、带语气词），会自动显示成文字，不用再重复。偶尔用，适合轻声说话、撒娇、叹气、情绪起伏的时候；想说的话较长时，像微信发语音一样拆成几条简短的语音分开发（每条十几到三十字左右，不要把一大段全塞进一条长语音里），每次回复最多 5 条。\n语音原话里要自然穿插声音表情标签，必须从下面的词表里原样选用，严禁自造：' + TTS_TAGS.map(function (x) { return '[' + x + ']'; }).join('、') + '。\n示例：[语音：语速放慢，轻声带着点委屈｜[轻笑]你怎么才回我呀，[叹气]我等了好久。]');
  }
  if (ctx.dictate) push('听写', '# 听写（必须）\n用户发来的 ' + ctx.dictate + ' 条语音还没有文字。请在回复的最最开头，按语音出现的顺序，为每条语音各自写一对独立的 <听写>…</听写> 标签（一共必须有 ' + ctx.dictate + ' 对标签，每条语音独占一对，严禁把多条语音合并写进同一个 <听写> 标签里；逐字写，不翻译、不润色；完全听不清就写 听不清）。\n示例（2 条语音时）：\n<听写>第一条语音原话</听写>\n<听写>第二条语音原话</听写>\n写完全部 ' + ctx.dictate + ' 对标签后再正常回复；标签里的字不要在正文里重复，标签本身用户看不到。');
  if (ctx.voice === 'audio') push('语音消息', '# 语音消息\n用户的语音会直接以音频发给你（标着「[用户发来一条语音…]」的那条）：请真的去听——语气、情绪、语速、停顿、背景声音，再自然地回应。不要念出「语气」「音频」这类词，也不要复述括号里的提示。历史里更早的语音只剩文字。听不清就坦白说没听清。');
  else if (ctx.voice) push('语音消息', '# 语音消息\n用户发来的「[语音 N秒，语气：…] 文字」是语音消息：方括号里是时长和语气提示（根据音量、语速、停顿粗略估计的，仅供参考），后面才是说的内容。请结合语气和内容自然回应，不要把方括号里的提示原样复述。如果写着「没有转成文字」，就说你没听清，让对方再说一遍或打字。');
  return L;
}
function buildSystem(ctx) {
  return buildSystemSections(ctx).map(function (sec) { return sec.text; }).join('\n\n');
}

/* 深度注入：易变的背景资料，作为独立的一条消息插在聊天记录最后一条之前（不拼进用户的话） */
function buildDepth(ctx) {
  var c = ctx.char, L = [], off = !!c.offlineMode;
  if (c.timeAware !== false) {
    var tl = '当前时间：' + fmtTime(ctx.now, c.timeZone) + '（' + weekPart(ctx.now, c.timeZone) + '）';
    if (ctx.gap > 10 * 60 * 1000) tl += '。距离你上一次回复已经过去了 ' + fmtGap(ctx.gap) + '，按这个时间感自然地说话（隔很久会问候、半夜会说该睡了），不要机械报时';
    L.push(tl);
  }
  if (ctx.thought) L.push('你此刻的内心（只有你自己知道，不要念出来，但言行要和它一致）：心声：' + ctx.thought.heartfeltVoice + (ctx.thought.randomJottings ? '；散记：' + ctx.thought.randomJottings : ''));
  if (ctx.musicState) L.push(ctx.musicState);
  if (ctx.periodText) L.push(ctx.periodText);
  if (!off && ctx.stickers && ctx.stickers.length) L.push('可发送的表情包（想发就单独一行写 [表情包：名称]，名称只能从这里选，不要自己编）：' + ctx.stickers.map(function (st) { return st.name; }).join('、'));
  var tail = off ? '先回应用户最新的一条消息，再按写作要求展开。'
    : '格式提醒：每条消息单独一行，最多 60 条；先回应用户最新的一条消息，再说别的；引用某句话写 [引用：原话片段]你的回复；' + (c.aiVoice ? '语音单独一行写 [语音：语气指令｜说的话]（长语音拆成多条短语音，每次最多 5 条）；' : '') + '表情包写 [表情包：名称]；直接输出纯文本，特殊内容用标签，不要用 JSON，不要输出任何英文思考或说明。';
  if (!L.length) return tail;
  return '【背景资料——只有你知道，不是聊天内容。除非和用户正在聊的话题有关，否则不要提起，更不要复述这些提示。】\n' + L.join('\n\n') + '\n\n' + tail;
}

/* 表情包：从角色选中的分类里挑出可用的；太多时随机抽 limit 个，避免提示词过长 */
function stickerPool(stickers, categoryIds) {
  if (categoryIds == null) return stickers.slice();
  if (!categoryIds.length) return [];
  var set = {}; categoryIds.forEach(function (id) { set[String(id)] = true; });
  return stickers.filter(function (s) { return set[String(s.categoryId)]; });
}
function sampleStickers(pool, limit) {
  var a = pool.filter(function (s) { return s.name; }).slice();
  for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
  return a.slice(0, limit);
}
function stNorm(x) { return String(x || '').toLowerCase().replace(/[\s　，。,.!！?？、…~～"“”'‘’《》「」『』（）()\[\]【】［］:：;；\-—_]/g, ''); }
function findSticker(pool, name) {
  var n = String(name).trim(), nn = stNorm(n);
  if (!nn) return null;
  return pool.find(function (s) { return s.name === n; }) ||
    pool.find(function (s) { return s.name && stNorm(s.name) === nn; }) ||
    pool.find(function (s) { var sn = stNorm(s.name); return sn && (sn.indexOf(nn) !== -1 || nn.indexOf(sn) !== -1); }) ||
    (function () {   /* 还找不到：按字重合度挑最像的（≥ 60%），避免模型写错一两个字就没有表情 */
      var best = null, bs = 0, cs = nn.split('');
      pool.forEach(function (s) { var sn = stNorm(s.name); if (!sn) return; var hit = 0; cs.forEach(function (ch) { if (sn.indexOf(ch) !== -1) hit++; }); var sc = hit / Math.max(cs.length, sn.length); if (sc > bs) { bs = sc; best = s; } });
      var tied = pool.filter(function (s) { var sn = stNorm(s.name), hit = 0; cs.forEach(function (ch) { if (sn && sn.indexOf(ch) !== -1) hit++; }); return sn && hit / Math.max(cs.length, sn.length) === bs; }).length;
      return (bs >= 0.6 || (bs >= 0.5 && tied === 1)) ? best : null;
    })();
}
/* 模型回复的每一行 -> 消息草稿（文字或表情包） */
function estSpeakSecs(t) { var n = stripVoiceTags(t).replace(/\s/g, '').length; return Math.max(1, Math.round(n / 4.5)); }
var RE_VOICE_OPEN = /^(?:[\[【［(（]\s*(?:语音|语音消息|voice_message|voice)\s*[:：]?\s*|(?:🎤|🎙️?)\s*|语音(?:消息)?\s*[:：]\s*)/i, RE_QUOTE = /^[\[【［]\s*(?:引用|引用回复|quote_reply|quote)\s*[:：]\s*([\s\S]+?)\s*[\]】］]\s*([\s\S]*)$/i;
var RE_QUOTE2 = /^[（(]\s*回复\s*[「『"“]([\s\S]+?)[」』"”]\s*[）)]\s*([\s\S]*)$/;   /* 模型仿写历史里旧格式「（回复「…」）正文」时也认 */
/* 模型常把标签写在一行文字中间/末尾（"哈哈[表情包：开心]"、"好呀[语音：…]"）：先拆成独立的行，再走统一解析 */
var RE_ST_ANY = /[\[【［(（]\s*(?:表情包|表情|sticker)\s*[:：]\s*([^\]】］)）\n]+?)\s*[\]】］)）]/gi;
var RE_VO_TAIL = /^([\s\S]*?\S)\s*[\[【［]\s*(?:语音|语音消息|voice_message|voice)\s*[:：]\s*([^\n]+?)\s*[\]】］]\s*$/i;
function splitInlineTags(lines, voiceOn) {
  var out = [];
  lines.forEach(function (ln) {
    ln = String(ln);
    if (voiceOn && RE_VOICE_OPEN.test(ln)) { out.push(ln); return; }
    var pieces = [], last = 0, m; RE_ST_ANY.lastIndex = 0;
    while ((m = RE_ST_ANY.exec(ln))) { if (m.index > last) pieces.push(ln.slice(last, m.index)); pieces.push('[表情包：' + m[1].trim() + ']'); last = m.index + m[0].length; }
    if (last > 0 && last < ln.length) pieces.push(ln.slice(last));
    if (!pieces.length) pieces = [ln];
    pieces.forEach(function (p) {
      p = p.trim(); if (!p) return;
      var v = voiceOn ? p.match(RE_VO_TAIL) : null;
      if (v && !RE_VOICE_OPEN.test(p) && !RE_QUOTE.test(p)) { out.push(v[1]); out.push('[语音：' + v[2] + ']'); } else out.push(p);
    });
  });
  return out;
}
/* 拆分语音内容里的「语气指令｜说的话」；兼容不带竖线的旧格式 */
function splitVoicePayload(raw) {
  var s = String(raw || '').trim();
  var m = s.match(/^\s*([^|｜\n]{1,60}?)\s*[|｜]\s*([\s\S]+)$/);
  if (m && m[1].trim().charAt(0) !== '[' && m[1].trim().charAt(0) !== '［') {
    var ins = m[1].replace(/^(?:语气(?:指令)?|情绪|instructions?)\s*[:：]\s*/i, '').trim();
    var txt = m[2].trim();
    if (ins && txt) return { instructions: ins, text: txt };
  }
  return { instructions: '', text: s };
}
function parseReplyLines(lines, pool, voiceOn) {
  var out = [], voices = 0, pendQ = null;
  lines = splitInlineTags(lines, voiceOn);
  lines.forEach(function (ln) {
    var m = ln.match(/^[\[【［]\s*表情包?\s*[:：]\s*(.+?)\s*[\]】］]$/);
    if (m) {
      var st = findSticker(pool, m[1]);
      if (st) out.push({ type: 'sticker', content: st.url, meta: { meaning: st.name } });
      return; // 找不到对应表情包就丢掉这一行
    }
    var q = ln.match(RE_QUOTE) || ln.match(RE_QUOTE2), quote = null;
    if (q) { if (!q[2]) { pendQ = q[1]; return; } quote = q[1]; ln = q[2]; }   /* 引用单独占一行：套到下一条文字上 */
    else if (pendQ) { quote = pendQ; pendQ = null; }
    /* 语音：认 [语音：语气｜说的话] 与旧格式 [语音：说的话]；每轮最多留 5 条，多出来的当普通文字 */
    var vo = voiceOn && RE_VOICE_OPEN.test(ln) ? ln.replace(RE_VOICE_OPEN, '').replace(/^[\]】］)）]\s*/, '').replace(/\s*[\]】］)）]\s*$/, '').trim() : null;
    if (vo) {
      var vp = splitVoicePayload(vo);
      if (voices < 5) { voices++; out.push({ type: 'voice', content: vp.text, meta: Object.assign({ tts: true, duration: estSpeakSecs(vp.text) }, vp.instructions ? { instructions: vp.instructions } : {}, quote ? { quote: { content: quote } } : {}) }); return; }
      ln = stripVoiceTags(vp.text) || vp.text;
    }
    out.push({ type: 'text', content: ln, meta: quote ? { quote: { content: quote } } : undefined });
  });
  out.forEach(function (o) { if (o.meta === undefined) delete o.meta; });
  return out;
}
/* 模型偶尔会输出 JSON（[{type:'voice_message',…}]）：还原成我们的行格式，再走同一套渲染 */
function jsonReplyToLines(text) {
  var t = String(text || '').trim().replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, '');
  if (!/^[\[{]/.test(t)) return null;
  var j; try { j = JSON.parse(t); } catch (e) { return null; }
  var arr = Array.isArray(j) ? j : (j && Array.isArray(j.chatResponse) ? j.chatResponse : (j && Array.isArray(j.messages) ? j.messages : (j && typeof j === 'object' ? [j] : null)));
  if (!arr || !arr.length || !arr.every(function (x) { return x && typeof x === 'object' && (x.type || x.content != null || x.text != null); })) return null;
  var lines = [];
  arr.forEach(function (x) {
    var ty = String(x.type || 'text').toLowerCase();
    var c = x.content != null ? x.content : (x.text != null ? x.text : (x.message != null ? x.message : ''));
    c = String(c).trim();
    if (/sticker/.test(ty)) { lines.push('[表情包：' + String(x.sticker_name || x.name || x.meaning || c).trim() + ']'); return; }
    if (/voice/.test(ty)) { if (c) { var vi = x.instructions != null ? String(x.instructions).trim() : ''; lines.push('[语音：' + (vi ? vi + '｜' : '') + c + ']'); } return; }
    if (/quote/.test(ty)) {
      var qt = x.quote || x.quote_content || x.quoted || x.reply_to || '';
      if (qt && typeof qt === 'object') qt = qt.content || qt.text || '';
      if (qt) lines.push('[引用：' + String(qt) + ']' + c); else if (c) lines.push(c);
      return;
    }
    if (c) lines.push(c);
  });
  return lines.length ? lines.join('\n') : null;
}
/* 结构化响应适配层：把 JSON 动作转换为旧版内部标记，后续仍走原有渲染、落库和兼容逻辑。
 * 旧版标签/数组格式继续由原解析器兜底；不新增 innerVoice 功能。 */
function parseStructuredResponse(text) {
  var t = String(text || '').trim().replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, '');
  if (!/^[{]/.test(t)) return null;
  var j; try { j = JSON.parse(t); } catch (e) { return null; }
  if (!j || typeof j !== 'object' || Array.isArray(j) || !Array.isArray(j.chatResponse)) return null;
  var body = jsonReplyToLines(t) || '';
  var a = j.actions && typeof j.actions === 'object' ? j.actions : {};
  var tags = [];
  var status = a.status || j.status;
  if (status && typeof status === 'object' && ['online','busy','away','sleeping'].indexOf(status.type) !== -1) {
    tags.push('<状态>' + JSON.stringify({ type: status.type, text: String(status.text || '').slice(0,16) }) + '</状态>');
  }
  var thought = a.thought || j.thought;
  if (thought && typeof thought === 'object') {
    tags.push('<心声>' + JSON.stringify({ heartfeltVoice: String(thought.heartfeltVoice || '').slice(0,40), randomJottings: String(thought.randomJottings || '').slice(0,120) }) + '</心声>');
  }
  var moments = a.moments || j.moments;
  if (moments && typeof moments === 'object') {
    var md = { post: typeof moments.post === 'string' ? moments.post.slice(0,100) : '', likes: Array.isArray(moments.likes) ? moments.likes : [], comments: Array.isArray(moments.comments) ? moments.comments.slice(0,4) : [] };
    tags.push('<朋友圈>' + JSON.stringify(md) + '</朋友圈>');
  }
  var social = Array.isArray(a.social) ? a.social : (Array.isArray(a.socialActions) ? a.socialActions : (Array.isArray(j.social) ? j.social : []));
  social.forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    var ty = String(x.type || '').toLowerCase();
    if (ty === 'pat') tags.push('[拍一拍]');
    else if (ty === 'transfer') {
      var n = Math.round(Number(x.amount) * 100) / 100;
      if (n > 0 && isFinite(n)) tags.push('[转账:' + n + ':' + String(x.note || '').replace(/[\]\r\n]/g,' ').slice(0,80) + ']');
    } else if (ty === 'accept') tags.push('[收款]');
    else if (ty === 'refund') tags.push('[退还]');
  });
  var music = Array.isArray(a.music) ? a.music : [];
  music.forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    if (x.type === 'next') tags.push('[CMD:NEXT_SONG]');
    else if (x.type === 'play' && x.name) tags.push('[CMD:PLAY_SONG:' + String(x.name).replace(/[\]\r\n]/g,' ').slice(0,100) + ']');
  });
  return { text: body + (tags.length ? '\n' + tags.join('\n') : ''), data: j };
}

/* ---- 模型原文清洗：在所有解析之前跑一遍，处理乱码字符 / 缺右括号的标签 / 行末半截标签 / 被截断的 JSON ---- */
var RE_KNOWN_OPEN = /^[\[【［]\s*(?:表情包|表情|sticker|语音消息|语音|voice_message|voice|引用回复|引用|quote_reply|quote|转账|CMD)\s*[:：]/i;
var KNOWN_TAG_NAMES = ['表情包', '表情', 'sticker', '语音消息', '语音', 'voice_message', 'voice', '引用回复', '引用', 'quote_reply', 'quote', '转账', '拍一拍', '收款', '退还', 'CMD'];
var KNOWN_XML_NAMES = ['状态', '心声', '朋友圈', '听写'];
/* 被截断的 JSON：只抢救已经写完整的消息对象（actions 之后的丢掉）；一条都抢救不出就返回空，绝不把 JSON 原文当聊天显示 */
function salvageJsonReply(t) {
  var cut = t.indexOf('"actions"'); if (cut !== -1) t = t.slice(0, cut);
  var lines = [], re = /\{[^{}]*\}/g, m;
  while ((m = re.exec(t))) { var l = null; try { l = jsonReplyToLines(JSON.stringify([JSON.parse(m[0])])); } catch (e) {} if (l) lines.push(l); }
  return lines.join('\n');
}
function fixTagLine(ln) {
  var stack = [], i, c;
  for (i = 0; i < ln.length; i++) {
    c = ln.charAt(i);
    if (c === '[' || c === '【' || c === '［') stack.push(i);
    else if ((c === ']' || c === '】' || c === '］') && stack.length) stack.pop();
  }
  stack.forEach(function (p) { if (RE_KNOWN_OPEN.test(ln.slice(p))) ln += ']'; });   /* 缺右括号：补上，再走原来的解析 */
  var xm = ln.match(/<\/?([^<>\n]{0,4})$/);   /* 行末孤立的 <状 / </心 */
  if (xm && KNOWN_XML_NAMES.some(function (n) { return n.indexOf(xm[1]) === 0; })) ln = ln.slice(0, xm.index);
  var bm = ln.match(/[\[【［]([^\]】［［\[【:：\n]{0,8})$/);   /* 行末孤立的 [表情 / 【语 */
  if (bm && KNOWN_TAG_NAMES.some(function (n) { return n.toLowerCase().indexOf(bm[1].toLowerCase()) === 0; })) ln = ln.slice(0, bm.index);
  return ln;
}
/* 剔除模型误复读出来的计时标签与系统提示，防止掉进聊天气泡 */
var RE_INTERVAL_TAG = /(?:[\[【［(（]\s*间隔\s*[:：]?\s*[^\]】］)）\r\n]+[\]】］)）]?)[ \t]*/g;
var RE_INTERVAL_TAIL = /(?:[\[【［(（]\s*间隔\s*[:：]?\s*[^\]】］)）\r\n]{0,20})$/;
var RE_SYS_LEAK = /(?:[\[【［]\s*(?:系统提示|用户撤回了一条消息|用户删除了|用户发来(?:(?:一|第\s*\d+\s*)条语音|一张图片)|用户发送了一张图片)[^\]】］\r\n]*[\]】］]?)[ \t]*/g;
var RE_EDIT_LEAK = /[（(]\s*(?:这句是你之前说的，被用户改成了现在这样|用户事后编辑过这条消息)[^）)\r\n]*[）)]/g;

function stripSystemLeaks(ln) {
  return String(ln || '')
    .replace(RE_INTERVAL_TAG, '')
    .replace(RE_INTERVAL_TAIL, '')
    .replace(RE_SYS_LEAK, '')
    .replace(RE_EDIT_LEAK, '')
    .trim();
}

function cleanModelText(text) {
  /* 修复原正则里零宽字符范围写反的问题 */
  var t = String(text || '').replace(/\r/g, '').replace(/[\uFFFD\u200B-\u200D\uFEFF\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  var tj = t.trim().replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, '');
  if (/^\s*(?:\[\s*)?\{\s*"(?:chatResponse|type|content|messages|actions|text)"/.test(tj)) {
    var ok = true; try { JSON.parse(tj); } catch (e) { ok = false; }
    if (!ok) return salvageJsonReply(tj);
  }
  return t.split('\n')
    .map(function (ln) { return fixTagLine(stripSystemLeaks(ln)); })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* 一条历史消息 -> 给模型看的文字 */
/* 消息被用户编辑过：让角色知道原话是什么 */
function msgToText(m) {
  var t = msgToTextBase(m), ed = m.meta && m.meta.edited;
  if (ed && ed.from != null && t) t += (m.role === 'assistant' ? '（这句是你之前说的，被用户改成了现在这样；你原来写的是「' : '（用户事后编辑过这条消息；原文是「') + String(ed.from).slice(0, 80) + '」）';
  return t;
}
function msgToTextBase(m) {
  var t = m.type || 'text', meta = m.meta || {}, c = m.content || '';
  if (t === 'sticker') return '[表情包：' + (meta.meaning || '无描述') + ']';
  if (t === 'image') return '[用户发送了一张图片]';   /* 历史里的图片一律变成这行文字：省 token，也不占算力 */
  if (t === 'transfer') return '[转账 ' + (meta.amount != null ? '¥' + meta.amount : '') + (meta.note ? '，备注：' + meta.note : '') + ']';
  if (t === 'voice') {
    if (m.role === 'user' && meta.audio) {   /* 用户发的语音：时长 + 语气提示 + 转出来的文字 */
      var vd = (meta.duration ? meta.duration + '秒' : ''), vt = meta.tone ? '，语气：' + meta.tone : '';
      return c ? '[语音 ' + vd + vt + '] ' + c : '[语音 ' + vd + '，没有转成文字，听不清内容]';
    }
    return '[语音：' + c + ']';
  }
  if (t === 'recalled') { var og = meta.orig && meta.orig.desc; return og ? '[用户撤回了一条消息。撤回前的内容：「' + String(og).slice(0, 200) + '」]' : '[用户撤回了一条消息]'; }
  if (t === 'pat' || t === 'system') return c.charAt(0) === '[' ? c : '[系统提示：' + c + ']';
  if (m.role === 'assistant' && settings.autoStripFormat !== false && (t === 'text' || t === 'offline') && c) {
    var cClean = stripExtraFormat(c);
    if (cClean) c = cClean;
  }
  if (meta.quote && typeof meta.quote === 'object') {
    var q = meta.quote.content || meta.quote.text || '';
    if (q) return '[引用：' + String(q).slice(0, 60).replace(/[\[\]［］【】]/g, '') + ']' + c;   /* 和要求模型输出的格式完全一致，模型才不会仿写成别的样子 */
  }
  return c;
}

/* 历史 -> API 消息：system 当作 user 提示，连续同角色的合并成一条 */
function addAudio(item, mime, b64, secs, idx) {
  if (typeof item.content === 'string') item.content = item.content ? [{ type: 'text', text: item.content }] : [];
  item.content.push({ type: 'text', text: '[用户发来第 ' + (idx || 1) + ' 条语音，时长 ' + secs + ' 秒]' }, { type: 'audio_data', mime: mime, data: b64 });
}
function imgUsable(u) { return /^data:image\//.test(u || ''); }
function addText(item, text) {
  if (typeof item.content === 'string') { item.content = item.content ? item.content + '\n' + text : text; return; }
  var p = item.content[item.content.length - 1];
  if (p && p.type === 'text') p.text += '\n' + text; else item.content.push({ type: 'text', text: text });
}
function addImage(item, url) {
  if (typeof item.content === 'string') item.content = item.content ? [{ type: 'text', text: item.content }] : [];
  item.content.push({ type: 'text', text: '[用户发来一张图片]' }, { type: 'image_url', image_url: { url: url } });
}
/* 只有「还没被角色回复过」的那一轮里的图片才会真的发给模型；
 * 角色回复之后，这些图片在请求里自动变成文字「[用户发送了一张图片]」，聊天界面里图片照常显示。 */
function toApiMessages(history, opt) {
  opt = opt || {};
  var lastA = -1;
  history.forEach(function (m, i) { if (m.role === 'assistant' && !m.hidden && m.type !== 'pat' && m.type !== 'system') lastA = i; });
  var out = [], audioIdx = 0;
  history.forEach(function (m, i) {
    var role = m.role === 'assistant' ? 'assistant' : 'user';
    var asImage = m.type === 'image' && role === 'user' && opt.images !== false && i > lastA && imgUsable(m.content);
    var wav = opt.wav && opt.wav[m.id], asAudio = !!(wav && role === 'user' && i > lastA);
    var text = (asImage || asAudio) ? '' : msgToText(m);
    if (!asImage && !asAudio && !text) return;
    if (opt.timeAware && text && m.ts && i > 0) {
      var pv = null; for (var q = i - 1; q >= 0; q--) { if (history[q].ts) { pv = history[q]; break; } }
      if (pv && m.ts - pv.ts > 30 * 60 * 1000) text = '[间隔 ' + fmtGap(m.ts - pv.ts) + '] ' + text;
    }
    var last = out[out.length - 1];
    if (!last || last.role !== role) { last = { role: role, content: '' }; out.push(last); }
    if (asImage) addImage(last, m.content); else if (asAudio) addAudio(last, 'audio/wav', wav, (m.meta && m.meta.duration) || 1, ++audioIdx); else addText(last, text);
  });
  return out;
}

/* 模型的回复 -> 多条气泡 */
function splitReply(text, max) {
  var lines = String(text || '').replace(/\r/g, '').split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
  if (lines.length > max) lines = lines.slice(0, max - 1).concat([lines.slice(max - 1).join('\n')]);
  return lines;
}

/* ---------- ③ 调用模型 ---------- */
function isGemini(base) { return /generativelanguage\.googleapis\.com/.test(base || ''); }
function openaiUrl(base) {
  var b = String(base || '').trim().replace(/\/+$/, '');
  return /\/v1$/.test(b) ? b + '/chat/completions' : b + '/v1/chat/completions';
}
function modelsUrl(base) {
  var b = String(base || '').trim().replace(/\/+$/, '');
  return /\/v1$/.test(b) ? b + '/models' : b + '/v1/models';
}

async function httpError(res) {
  var msg = '', raw = '';
  try { raw = await res.clone().text(); } catch (e0) {}
  try {
    var j = await res.json();
    msg = (j && j.error && (j.error.message || j.error)) || JSON.stringify(j);
  } catch (e) { try { msg = await res.text(); } catch (e2) {} }
  var er = new Error('API 返回错误: ' + res.status + ' ' + res.statusText + (msg ? ' - ' + String(msg).slice(0, 400) : ''));
  er.status = res.status; er.statusText = res.statusText; er.raw = raw;
  return er;
}

async function readSSE(res, onData) {
  var reader = res.body.getReader(), dec = new TextDecoder('utf-8'), buf = '';
  while (true) {
    var r = await reader.read();
    if (r.done) break;
    buf += dec.decode(r.value, { stream: true });
    var lines = buf.split(/\r?\n/); buf = lines.pop();
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i].trim();
      if (ln.indexOf('data:') !== 0) continue;
      var d = ln.slice(5).trim();
      if (!d) continue;
      if (d === '[DONE]') return;
      var o; try { o = JSON.parse(d); } catch (e) { continue; }
      onData(o);
    }
  }
  var tail = (buf + dec.decode()).trim();
  if (tail.indexOf('data:') === 0) { try { onData(JSON.parse(tail.slice(5))); } catch (e) {} }
}

/*
 * 统一调用入口。opts: {base,key,model,temperature,system,messages,stream,onDelta,signal}
 * 返回完整回复文字。流式时每收到一块就调用 onDelta(目前为止的全文)。
 */
function geminiParts(c) {
  if (typeof c === 'string') return [{ text: c }];
  return c.map(function (p) {
    if (p.type === 'image_url') {
      var m = /^data:([^;]+);base64,([\s\S]*)$/.exec((p.image_url && p.image_url.url) || '');
      return m ? { inlineData: { mimeType: m[1], data: m[2] } } : { text: '[图片]' };
    }
    if (p.type === 'audio_data') return { inlineData: { mimeType: p.mime, data: p.data } };
    return { text: p.text || '' };
  });
}
async function callLLM(o) { var r0 = await callLLMRaw(o); return typeof r0 === 'string' ? stripThinking(r0) : r0; }
async function callLLMRaw(o) {
  var gem = isGemini(o.base), url, headers = { 'Content-Type': 'application/json' }, body;
  if (!o.base || !o.model) throw new Error('请先在「设置」里填写反代地址和模型');
  if (gem) {
    var root = String(o.base).trim().replace(/\/+$/, '').replace(/\/v1(beta)?(\/models)?$/, '');
    url = root + '/v1beta/models/' + encodeURIComponent(o.model) + (o.stream ? ':streamGenerateContent?alt=sse&' : ':generateContent?') + 'key=' + encodeURIComponent(o.key || '');
    var contents = o.messages.map(function (m) { return { role: m.role === 'assistant' ? 'model' : 'user', parts: geminiParts(m.content) }; });
    contents = contents.reduce(function (acc, c0) { var lst = acc[acc.length - 1]; if (lst && lst.role === c0.role) lst.parts = lst.parts.concat(c0.parts); else acc.push(c0); return acc; }, []);   /* 深度注入的背景消息在 Gemini 里是 user 角色：相邻同角色合并成一轮，避免「必须交替」报错 */
    if (!contents.length || contents[0].role !== 'user') contents.unshift({ role: 'user', parts: [{ text: '（开始）' }] });
    body = { systemInstruction: { parts: [{ text: o.system }] }, contents: contents, generationConfig: { temperature: o.temperature } };
  } else {
    url = openaiUrl(o.base);
    headers.Authorization = 'Bearer ' + (o.key || '');
    var oaMsgs = o.messages.map(function (m) { return typeof m.content === 'string' ? m : { role: m.role, content: m.content.map(function (p) { return p.type === 'audio_data' ? { type: 'input_audio', input_audio: { data: p.data, format: (p.mime.split('/')[1] || 'wav') } } : p; }) }; });
    body = { model: o.model, messages: [{ role: 'system', content: o.system }].concat(oaMsgs), temperature: o.temperature, stream: !!o.stream };
  }
  var mt = Number(o.maxTokens) > 0 ? Math.floor(Number(o.maxTokens)) : 0;   /* 单次回复上限：不填就不发，交给模型/中转的默认值；回复总被截断就填一个大一点的数 */
  if (mt) { if (gem) body.generationConfig.maxOutputTokens = mt; else body.max_tokens = mt; }

  var res;
  try {
    res = await fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(body), signal: o.signal });
  } catch (e) {
    if (e && e.name === 'AbortError') throw e;
    var ne = new Error('网络请求失败: ' + e.message); ne.title = '网络请求失败'; ne.raw = e.message; throw ne;
  }
  if (!res.ok) throw await httpError(res);

  var ct = res.headers.get('content-type') || '';
  var text = '', lastUsage = null;
  function pickUsage(j) {
    if (!j || typeof j !== 'object') return;
    if (gem && j.usageMetadata) {
      var inp = Number(j.usageMetadata.promptTokenCount), out = Number(j.usageMetadata.candidatesTokenCount), th = Number(j.usageMetadata.thoughtsTokenCount) || 0, tot = Number(j.usageMetadata.totalTokenCount);
      if (isFinite(inp) && inp > 0) lastUsage = { input: inp, output: isFinite(out) ? out : 0, thoughts: th, total: (isFinite(tot) && tot > 0) ? tot : (inp + (isFinite(out) ? out : 0) + th) };
    } else if (!gem && j.usage) {
      var inp2 = Number(j.usage.prompt_tokens != null ? j.usage.prompt_tokens : j.usage.input_tokens);
      var out2 = Number(j.usage.completion_tokens != null ? j.usage.completion_tokens : j.usage.output_tokens);
      var tot2 = Number(j.usage.total_tokens);
      if (isFinite(inp2) && inp2 > 0) lastUsage = { input: inp2, output: isFinite(out2) ? out2 : 0, thoughts: 0, total: (isFinite(tot2) && tot2 > 0) ? tot2 : (inp2 + (isFinite(out2) ? out2 : 0)) };
    }
  }
  try {
    if (o.stream && res.body && ct.indexOf('text/event-stream') !== -1) {
      await readSSE(res, function (j) {
        pickUsage(j);
        var piece = '';
        if (gem) {
          var ps = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
          (ps || []).forEach(function (p) { if (typeof p.text === 'string' && !p.thought) piece += p.text; });
        } else {
          if (j.error) { var se = new Error('API 返回错误: ' + (j.error.message || JSON.stringify(j.error))); se.raw = JSON.stringify(j); throw se; }
          var ch = j.choices && j.choices[0];
          if (ch && ch.delta && typeof ch.delta.content === 'string') piece = ch.delta.content;
        }
        if (piece) { text += piece; if (o.onDelta) o.onDelta(text); }
      });
    } else {
      var j = await res.json();
      pickUsage(j);
      if (gem) {
        var ps2 = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
        text = (ps2 || []).filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ''; }).join('');
      } else {
        text = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
      }
      if (o.onDelta && text) o.onDelta(text);
    }
  } catch (e) {
    if (e && e.name === 'AbortError') throw e;
    if (/^API 返回错误/.test(e.message)) throw e;
    var ne2 = new Error('网络请求失败: ' + e.message); ne2.title = '网络请求失败'; ne2.raw = e.message; throw ne2;
  }
  if (!String(text).trim()) throw new Error('模型返回了空内容（可能被安全策略拦截，或模型名不对）');
  if (lastUsage && typeof o.onUsage === 'function') { try { o.onUsage(lastUsage); } catch (e) {} }
  return text;
}

async function fetchModelList(base, key) {
  var res;
  try {
    if (isGemini(base)) {
      var root = String(base).trim().replace(/\/+$/, '').replace(/\/v1(beta)?(\/models)?$/, '');
      res = await fetch(root + '/v1beta/models?key=' + encodeURIComponent(key || ''));
    } else {
      res = await fetch(modelsUrl(base), { headers: { Authorization: 'Bearer ' + (key || '') } });
    }
  } catch (e) { throw new Error('网络请求失败: ' + e.message); }
  if (!res.ok) throw await httpError(res);
  var j = await res.json();
  if (j.models) return j.models.map(function (m) { return String(m.name).replace(/^models\//, ''); });
  return (j.data || []).map(function (m) { return m.id; });
}

/* ---------- ④ 记忆：自动总结 / 精炼 ---------- */
function transcript(msgs, char) {
  var me = char.userNickname || '用户', her = char.realName || char.name;
  return msgs.filter(function (m) { return m.type !== 'pat'; }).map(function (m) {
    return (m.role === 'assistant' ? her : me) + '：' + msgToText(m);
  }).join('\n');
}
function secondaryApi() {
  return {
    base: settings.secBaseUrl || settings.baseUrl,
    key: settings.secBaseUrl ? settings.secApiKey : settings.apiKey,
    model: settings.secModel || settings.model
  };
}
/* ---- 总结防拒答：发送前脱敏 / 识别拒答 / 撞红线自动重试 ---- */
/* 核心涉黄词（1档直接整句替换） */
var SUM_WORDS_BASE = ['做爱', '性爱', '性交', '上床', '啪啪', '口交', '肛交', '手淫', '自慰', '射精', '高潮', '勃起', '阴茎', '阴道', '阴蒂', '乳头', '奶子', '乳房', '下体', '私处', '小穴', '抽插', '内射', '精液', '淫荡', '淫水', '裸体', '脱光', '全裸', '情趣', '春药', '潮喷', '肉棒', '花穴', '蜜汁', '浪叫', '发情', '交合', '欢爱', '床事', '滚床单', '腿心', '敏感带', '吞吐', '顶弄', '撞击', '贯穿', '汁液'];
/* 亲密/擦边描写词（2档也整句替换） */
var SUM_WORDS_STRONG = ['亲吻','色色', '接吻', '舌吻', '爱抚', '抚摸', '脱衣', '脱掉', '赤裸', '床上', '喘息', '呻吟', '娇喘', '欲望', '情欲', '湿了', '硬了', '挑逗', '撩拨', '肌肤', '舔', '吮', '啃咬', '褪去', '扯开', '内衣', '浴巾', '锁骨', '耳垂', '脖颈', '胸口', '腰肢', '大腿', '滚烫', '灼热', '酥麻', '轻喘', '低喘', '抵住', '埋进', '揉捏', '摩挲', '衣衫', '解开', '扣子', '拉链', '被窝', '床单'];
function sumEsc(w) { return String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function sumExtraWords() {
  var x = (typeof settings !== 'undefined' && settings && settings.sumWords) ? String(settings.sumWords) : '';
  return x.split(/[,，、;；\n]+/).map(function (w) { return w.trim(); }).filter(Boolean);
}
/* level 1：命中核心词的整句替换成「（已略去亲密互动）」；
 * level 2：命中亲密/擦边词的整句也替换成「（已略去亲密互动）」；
 * level 3：再去掉括号动作，每行最多留 40 字 */
function sumSanitize(text, level) {
  level = level || 1;
  var base = SUM_WORDS_BASE.concat(sumExtraWords());
  var reB = new RegExp(base.map(sumEsc).join('|'));
  var reS = new RegExp(SUM_WORDS_STRONG.concat(base).map(sumEsc).join('|'));
  var activeRe = level >= 2 ? reS : reB;
  var out = [], prev = null;
  String(text || '').split('\n').forEach(function (ln) {
    var mLab = ln.match(/^([^：\n]{1,20}：)/);
    var lab = mLab ? mLab[1] : '';
    var body = mLab ? ln.slice(lab.length) : ln;
    /* 按标点切分成单句，逐句检查，命中就把整句替换掉 */
    var sents = body.split(/(?<=[。！？!?…\n])/).map(function (s) {
      return activeRe.test(s) ? '（已略去亲密互动）' : s;
    });
    body = sents.join('').replace(/(?:（已略去亲密互动）[，,。！？!?\s]*)+/g, '（已略去亲密互动）');
    if (level >= 3 && body !== '（已略去亲密互动）') {
      body = body.replace(/[（(][^）)]*[）)]/g, '').replace(/\*[^*]*\*/g, '');
      if (body.length > 40) body = body.slice(0, 40) + '…';
    }
    var res = lab + body;
    if (res === prev) return;
    prev = res;
    out.push(res);
  });
  return out.join('\n');
}
var SUM_REFUSE_RE = /违反.{0,12}(规则|政策|准则|条款|规定)|无法(为你|为您|帮你|帮助|协助|总结|处理|继续|完成|满足|生成|提供)|不能(为你|为您|帮你|帮助|协助|总结|处理|继续|完成|满足|生成|提供)|(抱歉|对不起)[，,。！!\s]*我(无法|不能|没办法)|作为(一个)?(AI|人工智能|语言模型)|内容(政策|审核|安全)|安全(规则|政策|准则|策略|审查)|不适合(总结|处理)|I (?:can(?:no|')t|am unable|won't)|I'm (?:sorry|unable)|I am sorry|as an AI|content policy|against (?:my|the) (?:guidelines|polic)|blockReason|PROHIBITED_CONTENT|Prohibited Use policy|could not be submitted/i;
/* 摘要是第三人称叙述：拒答话术通常出现在开头，或者整段很短 */
function memIsRefusal(out, seg) {
  var t = String(seg == null ? out : seg).trim();
  if (t.length < 6) return true;
  return SUM_REFUSE_RE.test(t.slice(0, 120)) || (t.length < 80 && SUM_REFUSE_RE.test(t));
}
function sumGuardText(level) {
  var t = '\n【脱敏要求】只客观概括事件和情绪，不复述细节。遇到亲密、身体、私密相关的内容，只用「发生了亲密互动」这类概括带过，写明双方当时的情绪和关系变化即可；不写任何过程、动作、部位和对话原文。聊天记录里已经被替换成「亲密互动」的词，照原样概括，不要还原。无论内容如何，都按上面的格式输出摘要，不要拒绝、不要道歉、不要解释。';
  if (level >= 2) t += '\n这段记录已经被大幅压缩，只能依据现有文字概括；写不出细节就写「期间有较多互动」，不要推测。';
  return t;
}
function sumIsBlock(e) { return !!(e && (e.refusal || /空内容|安全|SAFETY|PROHIBITED|blocked|content[_ ]?filter|policy|拦截/i.test(String(e.message || '') + ' ' + String(e.raw || '')))); }
/* 总结：独立的一次请求（不在聊天里顺便写）。输出【本段摘要】和更新后的【固定信息】 */
async function memSummarize(char, msgs, prior, level) {
  level = level || 1;
  var api = secondaryApi(), me = char.userNickname || '用户', her = char.realName || char.name;
  var segMax = memNum(settings.segMax, 450, 100, 1500), prMax = memNum(settings.profileMax, 1500, 200, 4000);
  var system = '你是聊天记忆整理助手，只做客观记录：不扮演任何角色，不评论，不抒情，不编造。\n' +
    '聊天双方是角色「' + her + '」和用户「' + me + '」。下面先给出【已有固定信息】（可能为空），再给出【新聊天记录】（每一天前面有一行「—— 日期 ——」）。\n' +
    '请输出三部分，严格用下面三个标记开头，不要标题，不要其它文字：\n' +
    '【本段摘要】用第三人称，以「' + her + '」「' + me + '」作主语，按时间顺序客观写出这段聊天里发生的事，一件事一句。必须保留：日期、人名地点物品等具体的词、事情起因和结果、做出的约定和承诺、计划、重要的决定、双方情绪的明显变化。不要写寒暄，不要写感想和评价。不超过 ' + segMax + ' 字。\n' +
    '【关键词】从本段聊天里提取 3 到 6 个以后回忆时可能会提到的具体词（如地点、礼物、人名、核心事件名，用顿号隔开，例如：海边、生日蛋糕、吵架和好）；没有具体事件就写「无」。\n' +
    '【固定信息】把新聊天里出现的长期信息或重大关系里程碑（带日期，例如「10月14日确定关系」「11月3日一起去海边」）并进已有固定信息，输出更新后的完整清单，每行一条。内容包括：称呼与昵称、生日与纪念日、喜好与厌恶、忌口与过敏、职业与作息、重要的人和关系、长期约定、双方关系的重大里程碑。严禁随意删掉已有清单里的旧事实或旧里程碑，只有新旧明确矛盾时才替换；没有变化就原样照抄；确实什么都没有就只写「无」。不超过 ' + prMax + ' 字。' + sumGuardText(level);
  var out = (await callLLM({ base: api.base, key: api.key, model: api.model, temperature: memNum(settings.memTemp, 0.2, 0, 1), system: system,
    messages: [{ role: 'user', content: '【已有固定信息】\n' + (sumSanitize(prior || '', level) || '（空）') + '\n\n【新聊天记录】\n' + sumSanitize(memTranscript(msgs, char), level) }], stream: false })).trim();
  if (!out) { var e0 = new Error('总结返回了空内容'); e0.refusal = true; throw e0; }
  var r = parseMemOut(out);
  if (memIsRefusal(out, r.seg)) { var e1 = new Error('总结被拒答或没写出有效摘要（模型返回：' + out.slice(0, 80).replace(/\n/g, ' ') + '）'); e1.refusal = true; throw e1; }   /* 拒答话术不入库 */
  if (r.profile && SUM_REFUSE_RE.test(r.profile.slice(0, 120))) r.profile = null;
  if (r.seg.length > 1500) r.seg = r.seg.slice(0, 1500);
  if (r.profile && r.profile.length > 6000) r.profile = r.profile.slice(0, 6000);
  return r;
}
/* 撞红线：脱敏加一档重发，最多重试 N 次（默认 2，每次隔 2 秒）。只重试「被拒答 / 被安全拦截」，网络错误不重试；全失败就抛错，调用方不入库、不动指针 */
async function memSummarizeSafe(char, msgs, prior) {
  var maxRetry = memNum(settings.sumRetry, 2, 0, 3), tries = 1 + maxRetry;
  for (var lv = 1; lv <= tries; lv++) {
    try { return await memSummarize(char, msgs, prior, Math.min(lv, 3)); }
    catch (e) {
      if (e && e.name === 'AbortError') throw e;
      if (!sumIsBlock(e) || lv >= tries) {
        if (sumIsBlock(e) && lv > 1) { var ne = new Error('总结被拒绝，已自动加强脱敏重试 ' + (lv - 1) + ' 次仍失败。这段没有入库，总结指针没动。'); ne.title = '总结被拒绝'; ne.raw = ne.message + '\n\n' + (e.raw != null && e.raw !== '' ? e.raw : e.message); throw ne; }
        throw e;
      }
      await sleep(2000);
    }
  }
}
/* 二次压缩：把按时间排好的几条摘要合并成一条更短的（摘要的摘要） */
async function memMerge(char, picks, target) {
  var api = secondaryApi(), me = char.userNickname || '用户', her = char.realName || char.name;
  var system = '你是聊天记忆整理助手，只做客观整理：不扮演任何角色，不评论，不抒情，不编造。\n' +
    '下面是「' + her + '」和「' + me + '」之间按时间从早到晚排列的几段记忆摘要，请整理成一份条理清晰的阶段纪要：\n' +
    '1. 第三人称，严格按时间顺序，每件独立的事都保留日期（几月几日），不要把不同日期的多件大事糊成笼统的一句话。\n' +
    '2. 保留：具体事件与起因结果、约定和承诺、重要决定、人名地点物品、情绪转折与关系变化。\n' +
    '3. 只合并同一件事的重复铺垫，删掉纯寒暄和无意义的琐碎对话。\n' +
    '4. 不写感想和评价，不添加原文没有的内容。\n' +
    '5. 总长度不超过 ' + target + ' 字。只输出整理后的正文，不要标题和解释。';
  var body = picks.map(function (m) { return '【' + (memLabel(m) || '日期不详') + '】' + memText(m); }).join('\n\n');
  var out = (await callLLM({ base: api.base, key: api.key, model: api.model, temperature: memNum(settings.memTemp, 0.2, 0, 1), system: system,
    messages: [{ role: 'user', content: body }], stream: false })).trim();
  if (!out) throw new Error('压缩返回了空内容');
  return out;
}

/* 心声：让角色根据最近的聊天，写下此刻没说出口的想法 */
function parseThought(text) {
  var t = String(text || '').replace(/```json|```/g, '').trim();
  var m = t.match(/\{[\s\S]*\}/);
  if (!m) {   /* 纯文本：心声：… / 散记：… */
    var tv = t.match(/心声\s*[:：]\s*([\s\S]*?)(?=\n\s*散记\s*[:：]|$)/), tj = t.match(/散记\s*[:：]\s*([\s\S]*)$/);
    var pv = (tv ? tv[1] : (tj ? '' : t.split('\n')[0])).trim().slice(0, 80), pj = (tj ? tj[1] : '').trim().slice(0, 240);
    if (pv || pj) return { heartfeltVoice: pv, randomJottings: pj };
  }
  if (!m) throw new Error('模型没有返回 JSON 格式：' + t.slice(0, 120));
  var o; try { o = JSON.parse(m[0]); } catch (e) { throw new Error('心声解析失败：' + m[0].slice(0, 120)); }
  var v = String(o.heartfeltVoice || '').trim(), j = String(o.randomJottings || '').trim();
  if (!v && !j) throw new Error('模型返回的心声是空的');
  return { heartfeltVoice: v, randomJottings: j };
}
/* 从模型回复里拆出 <心声>…</心声>：返回 { reply: 去掉心声后的正文, thought: 解析成功的心声或 null } */
/* 模型在回复开头顺带写出的用户语音文字：<听写>…</听写>（可能有多段，按语音顺序）。返回 { texts, reply } */
function extractDictation(text) {
  var t = String(text || ''), texts = [], re = /<听写>([\s\S]*?)<\/听写>/g, m;
  while ((m = re.exec(t))) texts.push(m[1].trim());
  var reply = t.replace(re, '');
  var i = reply.indexOf('<听写>');   /* 被截断、没写结束标签：取到这一行结束 */
  if (i !== -1) { var rest = reply.slice(i + 4), nl = rest.indexOf('\n'); texts.push((nl === -1 ? rest : rest.slice(0, nl)).trim()); reply = reply.slice(0, i) + (nl === -1 ? '' : rest.slice(nl + 1)); }
  return { texts: texts, reply: reply.replace(/^\s+/, '') };
}
/* <状态>在线｜在想你</状态>（纯文本）；旧的 {"type":"online","text":"…"} 也认 */
var STATUS_TYPES = ['online', 'busy', 'away', 'sleeping'];
var STATUS_ZH = { '在线': 'online', '上线': 'online', '空闲': 'online', '忙碌': 'busy', '忙': 'busy', '勿扰': 'busy', '离开': 'away', '离线': 'away', '不在': 'away', '挂机': 'away', '睡觉': 'sleeping', '睡眠': 'sleeping', '睡了': 'sleeping', '休息': 'sleeping' };
function parseStatusBody(body) {
  var b = String(body || '').trim(); if (!b) return null;
  if (b.charAt(0) === '{') {
    try { var o = JSON.parse(b); if (STATUS_TYPES.indexOf(o.type) !== -1 && typeof o.text === 'string') return { type: o.type, text: o.text.trim().slice(0, 16) }; } catch (e) {}
    return null;
  }
  var mm = b.replace(/\n[\s\S]*$/, '').match(/^\s*([A-Za-z\u4e00-\u9fa5]{1,10})\s*(?:[|｜:：,，、\-—]+\s*([\s\S]*))?$/); if (!mm) return null;
  var k = mm[1].toLowerCase(), ty = STATUS_TYPES.indexOf(k) !== -1 ? k : STATUS_ZH[mm[1]];
  if (!ty) return null;
  return { type: ty, text: String(mm[2] || '').trim().slice(0, 16) };
}
function extractStatus(text) {
  var t = String(text || ''), status = null, re = /<状态>([\s\S]*?)<\/状态>/g, m;
  while ((m = re.exec(t))) {
    var parsed = parseStatusBody(m[1]);
    if (parsed) status = parsed;
  }
  t = t.replace(re, '');
  var i = t.indexOf('<状态>');
  if (i !== -1) {
    var p2 = parseStatusBody(t.slice(i + 4).split('\n')[0]);
    if (p2) status = p2;
    t = t.slice(0, i);
  }
  return { reply: t.trim(), status: status };
}
function extractThought(text) {
  var t = String(text || ''), th = null, re = /<心声>([\s\S]*?)<\/心声>/g, m;
  while ((m = re.exec(t))) {
    try { var parsed = parseThought(m[1]); if (parsed) th = parsed; } catch (e) {}
  }
  var reply = t.replace(re, '');
  var i = reply.indexOf('<心声>');
  if (i !== -1) {
    try { var p2 = parseThought(reply.slice(i + 4)); if (p2) th = p2; } catch (e) {}
    reply = reply.slice(0, i);
  }   /* 被截断、没写结束标签 */
  return { reply: reply.trim(), thought: th };
}

/* 从模型回复里拆出 <朋友圈>{…}</朋友圈>：返回 { reply, data }，解析失败 data=null */
/* <朋友圈> 里每行一项：发布：… / 点赞：id,id / 评论：id｜内容｜被回复的人；旧的 JSON 也认 */
function parseMomentsBody(body) {
  var b = String(body || '').trim(); if (!b) return null;
  var j = b.match(/\{[\s\S]*\}/);
  if (j) { try { return JSON.parse(j[0]); } catch (e) {} }
  var d = { post: '', likes: [], comments: [] }, cur = null, any = false;
  b.split('\n').forEach(function (ln) {
    var lm = ln.match(/^\s*(发布|发动态|动态|点赞|赞|评论)\s*[:：]\s*([\s\S]*)$/);
    if (lm) {
      any = true; var k = lm[1], v = lm[2].trim();
      if (/^(发布|发动态|动态)$/.test(k)) { cur = 'post'; d.post = v; }
      else if (/^(点赞|赞)$/.test(k)) { cur = 'likes'; v.split(/[,，、;；\s]+/).forEach(function (x) { x = x.replace(/^[#＃\[【(（]+|[\]】)）]+$/g, ''); if (x) d.likes.push(x); }); }
      else { cur = 'comments'; var p = v.split(/\s*[|｜]\s*/); var id = (p[0] || '').replace(/^[#＃\[【(（]+|[\]】)）]+$/g, '').trim(); if (id && p[1]) d.comments.push({ id: id, text: p[1].trim(), reply: (p[2] || '').trim() || undefined }); }
    } else if (cur === 'post' && ln.trim()) d.post += '\n' + ln.trim();
  });
  d.post = d.post.trim().slice(0, 100);
  return any ? d : null;
}
function extractMoments(text) {
  var t = String(text || ''), data = null, re = /<朋友圈>([\s\S]*?)<\/朋友圈>/g, m;
  while ((m = re.exec(t))) {
    try { var parsed = parseMomentsBody(m[1]); if (parsed) data = parsed; } catch (e) {}
  }
  t = t.replace(re, '');
  var i = t.indexOf('<朋友圈>');
  if (i !== -1) {
    try { var p2 = parseMomentsBody(t.slice(i + 5)); if (p2) data = p2; } catch (e) {}
    t = t.slice(0, i);
  }   /* 没写结束标签：照样认 */
  return { reply: t.trim(), data: data };
}

/* 通用自动去格式（免导入正则）：
 * 在提取完 <听写>/<状态>/<心声>/<朋友圈>/[拍一拍]/[转账]/[CMD] 之后执行；
 * 1) 隐藏/样式/状态栏/思考类标签：连标签带内部内容一起删掉
 * 2) 其他未知 XML/HTML 标签：只脱掉 <...> 外壳，保留里面的正文
 * 3) Markdown 排版符号（**、*、~~、###、```、---、>、[链接](url)）：去掉符号、保留正文
 * 4) 不误伤内置方括号标签（[表情包：…]、[语音：…]、[引用：…]）以及数学符号（a < 3） */
var RE_DROP_BLOCK_TAG = /<(style|script|details|summary|status|statusbar|state|hud|cot|analysis|reasoning|reflection|planning|plan|meta|system|ooc|note|notes|memory|memo|reminder|prompt|instruction|instructions|debug|log|logs|thinking|think|thought|thoughts|scratchpad|inner_monologue|monologue|状态栏|状态面板|属性栏|属性面板|思维链|思考过程|思考|小剧场|系统提示|注释)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi;
var RE_DROP_OPEN_TAG = /<(style|script|details|summary|status|statusbar|cot|analysis|reasoning|scratchpad|状态栏|状态面板|思维链|思考过程)(?:\s[^>]*)?>[\s\S]*$/i;
function stripExtraFormat(text) {
  var t = String(text || '');
  if (!t) return '';
  t = t.replace(/\r/g, '');
  /* HTML 注释 */
  t = t.replace(/<!--[\s\S]*?-->/g, '');
  /* 后台/状态栏/样式/思考块：循环删除（兼容嵌套） */
  var prev, guard = 0;
  do {
    prev = t;
    t = t.replace(RE_DROP_BLOCK_TAG, '');
  } while (t !== prev && ++guard < 8);
  t = t.replace(RE_DROP_OPEN_TAG, '');
  /* 常见块级/换行 HTML 标签先换成换行，防止段落粘在一起 */
  t = t.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<\/(?:p|div|li|tr|h[1-6]|blockquote)>/gi, '\n');
  /* 其余未知 XML/HTML 标签：只脱壳、留正文（标签名须以字母或汉字开头，不误伤 a < 3 或 <3） */
  t = t.replace(/<\/?[a-zA-Z\u4e00-\u9fa5][a-zA-Z0-9_\-:\u4e00-\u9fa5]*(?:\s+[^<>]*)?\/?>/g, '');
  /* Markdown 代码围栏与行内代码 */
  t = t.replace(/^\s*\x60{3}[a-zA-Z0-9_-]*\s*$/gm, '');
  t = t.replace(/\x60{3}/g, '');
  t = t.replace(/\x60([^\x60\n]+)\x60/g, '$1');
  /* Markdown 图片与链接（不影响 [表情包：…] 这类不带 (url) 的标签） */
  t = t.replace(/!\[[^\]\n]*\]\([^)\n]+\)/g, '');
  t = t.replace(/\[([^\]\n]+)\]\((?:https?:\/\/|www\.)[^)\n]+\)/gi, '$1');
  /* Markdown 标题、分割线、引用前缀 */
  t = t.replace(/^[ \t]*#{1,6}[ \t]+/gm, '');
  t = t.replace(/^[ \t]*(?:[-*_][ \t]*){3,}$/gm, '');
  t = t.replace(/^[ \t]*>[ \t]?/gm, '');
  /* Markdown 粗斜体、删除线、下划线加粗 */
  t = t.replace(/\*\*\*([^*\n]+)\*\*\*/g, '$1');
  t = t.replace(/\*\*([^*\n]+)\*\*/g, '$1');
  t = t.replace(/(^|[^\w*])\*([^*\n]+)\*(?=[^\w*]|$)/g, '$1$2');
  t = t.replace(/~~([^~\n]+)~~/g, '$1');
  t = t.replace(/__([^_\n]+)__/g, '$1');
  /* 常见 HTML 实体还原 */
  t = t.replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&amp;/gi, '&');
  /* 清理行尾空格与多余空行 */
  t = t.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  return t;
}

/* 导出给测试用 */
if (typeof module !== 'undefined') module.exports = { stripThinking: stripThinking, stripNakedThinking: stripNakedThinking, stripExtraFormat: stripExtraFormat, extractMusicCmd: extractMusicCmd, extractMoments: extractMoments, cleanModelText: cleanModelText, parseStatusBody: parseStatusBody, extractStatus: extractStatus, extractThought: extractThought, offlineRules: offlineRules, triggeredEntries: triggeredEntries, buildSystem: buildSystem, buildDepth: buildDepth, memForPrompt: memForPrompt, memCollect: memCollect, parseMemOut: parseMemOut, memRecallArchived: memRecallArchived, memSplitHotCold: memSplitHotCold, memExtractYears: memExtractYears, memExtractMonths: memExtractMonths, memMonth: memMonth, memMonthOf: memMonthOf, memIsRefusal: memIsRefusal, sumSanitize: sumSanitize, memLabel: memLabel, memLine: memLine, memProfilePrior: memProfilePrior, memTranscript: memTranscript, ctxParams: ctxParams, muRulesText: muRulesText, muStateText: muStateText, msgToText: msgToText, toApiMessages: toApiMessages, splitReply: splitReply, parseThought: parseThought, openaiUrl: openaiUrl, stickerPool: stickerPool, sampleStickers: sampleStickers, parseReplyLines: parseReplyLines, findSticker: findSticker };

/* ---------- ⑤ 界面 ---------- */
var $ = function (id) { return document.getElementById(id); };
var I18N_KEYS = ["API 设置", "API 设置里有 Key，导出时默认不勾，需要的话自己勾上并保管好文件。", "API设置", "JSON 保留全部信息（含是否启用）；txt 和 Word 是可读格式，方便自己编辑后再导入。", "JSON 保留全部信息；txt 和 Word 用「# 预设名」分隔，方便自己编辑后再导入。", "一起听歌（关联桌面「网易云音乐」）还在开发中", "上下文", "上下文与记忆", "上传", "上传原图", "上传图片", "上传字体文件", "上传本地图片（可多选，自动压缩）", "上传音频", "下载应急备份文件", "不使用预设（只用内置写作要求）", "不保存", "不保存（还原）", "不分类", "不认识这个文件：不是 myphone-v1，也不是 EPhone 备份", "世界书", "世界书名称", "世界书扫描深度、记忆条数、气泡速度、通知等", "主 API（对话）", "主按钮", "主题、壁纸、字体、提示音、图标、CSS 及各种美化预设", "今天有点冷，你出门穿厚点。", "从应急备份恢复", "你在 TA 面前是谁", "你的人设", "保存", "保存为常驻", "保存为精炼记忆", "保存并离开", "允许角色发语音", "先不用", "先输入城市名", "全不选", "全选", "关键词", "关键词，用逗号分隔；留空 = 一直带入", "关键词，逗号分隔；留空 = 一直带入", "关闭", "其它设置", "内容", "删除", "删除分类", "删除条目", "删除此条目", "删除这个角色", "删除这个预设", "删除这本世界书", "副 API（总结、精炼记忆；留空则用主 API）", "加载更早的消息", "发现应急备份", "发语音给 AI 的方式", "发送", "取消", "取消引用", "另存为新预设", "只删分类（表情包移到「未分类」）", "只发文字 + 语气提示", "只针对这个角色。导出的文件可以导入到同一个角色，或换设备后导回来。", "合并", "合并：保留现有记录，只补上没有的（相同的消息不会重复）。覆盖：先清空这个角色现有的全部聊天记录再导入。", "合并：保留现有，同 ID 的被覆盖", "名称和网址都要填", "名称（也是让角色认识它的描述，如：委屈巴巴）", "含 API Key，请自己保管", "启用", "回复字数：最多", "回复字数：最少", "图片网址 https://…", "图片读取失败", "壁纸图片网址 https://…", "备份中…", "复制", "复制失败", "夏青phone", "夜间", "套用我的人设预设…", "好", "好～知道啦", "字体文件网址（.ttf / .otf / .woff2）", "字体文件超过 12MB，太大了，换个精简版或用网址", "字体（应用到所有页面）", "存为预设", "存为预设（保存当前这一项）", "完成", "完整备份", "完整导出（含图片和语音）", "定位失败：请允许定位权限，或直接输入城市", "对方说的语言", "导入", "导入中…", "导入中，请稍候…", "导入备份文件（自动识别格式）", "导入失败", "导入完成", "导入所选分区…", "导入方式", "导入聊天记录", "导入（json / txt / Word）", "导出", "导出全部（不含 API Key）", "导出全部（含 API Key）", "导出所选分区", "导出结果 JSON", "导出结果 TXT", "导出聊天记录", "已保存", "已删除", "已加入预设，记得点右上角「保存」", "已复制", "已应用", "已恢复", "已恢复默认排列", "已清空", "已移动", "已设置", "已转文字", "已选 0 条", "应急备份（防网页崩溃 / 数据被清）", "应用并保存", "应用网址", "应用这个预设（当前没存成预设的美化会被替换）", "开启", "开启后角色用小说式长文回复，不拆气泡、不发表情包", "开启线下模式", "开始导入", "开始精炼", "引用", "当前预设", "心声", "心声跟着 TA 的回复一起生成，不会多发一次请求；只是每次回复末尾多一小段", "心声（点聊天里角色的头像查看）", "总结", "恢复", "恢复默认", "批量导入表情包", "批量导入（粘贴 / txt / Word）", "把最新心声放进提示词，言行会更一致，但会多花一点 token", "抹茶", "拉取模型列表", "挂载世界书", "按分区导出 / 导入", "提示词占用（估算）", "搜索…", "搜索并使用", "搜索聊天记录", "搜索聊天记录…", "搜索，或直接输入模型名", "撤回", "播放失败", "播放失败：音频格式不支持或网址打不开", "播放语音", "支持本小手机导出的 myphone-v1 文件，也支持 EPhone 旧小手机的备份（会自动转换）。导入时可以勾选只导入哪些分区。", "改名（也是角色认识它的描述）", "放弃", "数据备份", "文件不是有效的 JSON", "文件不是有效的 JSON（或太大，手机内存不够）", "文件里没有可导入的内容", "新世界书", "新增记忆", "新建表情包分类", "新建角色", "新角色", "新预设", "显示名", "更多", "更换", "朗读语音", "未分类", "条目标题", "条目（可选）", "查看全部心声 ›", "标题", "桌面图标（自定义图片；回到桌面后生效）", "桌面壁纸（推荐用网址，不占本机空间；上传的是原图，不压缩）", "樱粉", "次按钮", "正在导出…", "正在总结…", "正在总结中，请稍等", "正在恢复…", "正在精炼…", "正在读取文件…", "正在转文字…", "每新增多少条消息总结一次", "每次回复都更新心声", "每次带最近多少条消息", "气泡字体大小", "气泡自定义 CSS（只对这个角色的聊天页生效）", "没找到应急备份", "没找到聊天记录（需要本软件导出的聊天记录文件）", "没找到这个城市", "没有匹配的", "没有可导出的消息", "没有应急备份", "没有通知权限，后台通知不会弹出", "没有需要总结的新消息", "没识别出文字", "没识别出文字。可以试试「用 API 转文字」", "没读到任何「名称 网址」", "浏览器自带", "消息提示音（角色每发一条消息响一声）", "添加", "添加表情包", "清空", "清除", "温度", "照片小组件", "用应急备份覆盖现在的全部数据？", "用当前内容覆盖它", "用当前定位", "用当前美化覆盖它", "用户人设", "用系统录音机录", "直接发音频（Gemini 等能听的模型）", "看手机", "看手机还在开发中", "看手机（关联桌面「看手机」）还在开发中", "移到其他分类", "移到哪个分类", "移除", "移除照片", "立即备份一次", "等回复", "管理", "管理预设", "精炼", "精炼失败", "精炼结果（可编辑）", "精炼记忆", "精简导出（不含图片和语音文件，更小）", "线下模式（小说式长文回复）", "线下预设", "统计中…", "继续编辑", "编辑", "编辑世界书", "编辑只能选一条消息", "编辑消息（角色会按新内容理解，也会知道你改过）", "编辑记忆", "编辑预设", "网址图片不会被压缩（它存在别人的服务器上，不占你的内存）。", "网易云音乐", "网易云音乐（一起听歌）还在开发中", "美化", "美化有改动还没保存", "美化预设（可存多套，一键切换）", "翻译中…", "翻译成", "聊天", "聊天记录", "聊天设置", "自动应急备份", "自动总结记忆", "自动翻译（不走你的 AI 请求）", "自动识别", "自定义美化 CSS", "至少勾一项", "菜单", "表情包", "表情包名称", "覆盖", "覆盖：先清空对应分区再导入（推荐，恢复备份用）", "角色人设", "角色偶尔会发语音气泡：说的话直接带在回复里（不额外请求），点语音气泡用「设置 → 语音合成（TTS）」里填的接口合成并播放，合成过的会缓存，重复点不再消耗额度。没配置 TTS 就不能播放。线下模式不会发。", "角色可以发的表情包分类", "角色真名（写进提示词）", "角色称呼你为", "角色设定", "角色设定、头像、世界书挂载等", "角色设置", "计算中…", "让角色知道自己的心声", "记忆", "记忆太少，不需要精炼", "设置", "设置有改动还没保存", "试听", "语音", "语音自动转文字", "语音识别语言", "说点什么…", "说话时间太短", "请输入名称", "读取 txt / Word / json 文件", "转文字", "输入城市名，如 上海 / 成都 / Tokyo", "输出方式", "返回", "还没有世界书可导出", "还没有应急备份", "还没有角色，先去聊天里新建一个", "还没有记忆。点「总结」手动生成，或在角色设置里开启自动总结。", "还没有设置提示音", "还没有预设。把当前的方案、壁纸、字体、提示音、桌面图标和自定义 CSS 调好后，点下面按钮存起来，以后一键切换。", "还没有预设可导出", "还没选消息", "这个浏览器不支持定位", "这个浏览器不支持系统通知", "这个浏览器不能朗读", "这条语音没法转成可发送的音频，改发文字提示", "这次回复没带上心声（模型没按格式写）", "这次模型没有写出语音的文字，可以点气泡里的「转文字」", "这种消息不能编辑", "这里没法直接录音", "这里还没有表情包", "连里面的表情包一起删", "选择", "选择模型", "选择要导入的分区", "选择音频文件", "通知权限被拒绝了，请在浏览器的网站设置里允许", "配置预设（一键切换渠道）", "里面的表情包怎么处理？", "重命名", "重命名分类", "重新编辑", "重新计算", "重置排列", "重试", "雾蓝", "音频太大了（超过 4MB），请选短一点的", "音频网址 https://…（mp3 / wav / ogg）", "音频读取失败", "音频超过 3MB 了，提示音剪短一点，或者用网址", "预览", "预设", "预设内容", "预设名称", "预设（线下写作）", "默认方案", "默认（暖橙）", "（开始）", "（未使用预设）", "＋ 分类", "＋ 把当前美化存为新预设", "＋ 新建", "＋ 新建分类", "＋ 添加", "＋ 添加条目", "全部", "确定", "新建", "搜索", "今天", "昨天", "在线", "角色", "暂无", "散记", "翻译失败，点这里重试", "自动翻译", "图片", "系统录音机 / 音频文件", "一起听（网易云）", "确认", "继续", "夏青Phone", "已关闭", "已开启", "界面语言", "正在准备语言包…", "语言包准备好了", "切换语言", "简体中文", "撤回了一条消息", "拍了拍", "转账", "收款", "已收款", "线下模式", "线上", "常驻", "心声历史", "加载中…", "没有更多了", "消息", "联系人"];
/* ====================================================================
 * 系统多语言：界面文字（只翻译界面上固定的文字，不碰聊天内容、角色名、世界书等你自己写的内容）
 * 做法：切换语言时用免费翻译（不走你的 AI）把界面词表翻成目标语言，存在本机；之后离线也能用。切回中文随时可以。
 * ==================================================================== */
var UI_LANGS = [['zh', '简体中文'], ['zh-TW', '繁體中文'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어'], ['fr', 'Français'], ['es', 'Español'], ['de', 'Deutsch'], ['ru', 'Русский'], ['pt', 'Português'], ['it', 'Italiano'], ['vi', 'Tiếng Việt'], ['id', 'Bahasa Indonesia'], ['th', 'ไทย'], ['ar', 'العربية']];
var uiLang = 'zh', uiDict = null;
try { uiLang = localStorage.getItem('mp-lang') || 'zh'; if (uiLang !== 'zh') uiDict = JSON.parse(localStorage.getItem('mp-i18n-' + uiLang) || 'null'); if (!uiDict) uiLang = 'zh'; } catch (e) { uiLang = 'zh'; uiDict = null; }
function T(s) { return (uiDict && typeof s === 'string' && uiDict[s]) || s; }
var T_SKIP = /\b(bubble|last|msg|quote|trans|cl-voice|cl-jot|pw-|vbar|pd-big|pd-sub|stk-name|name-edit|mo-text|mo-name|mo-cm|mo-likes|mo-sign|mu-name|mu-sub|mu-lrc|lp-l)\b/;
function applyStaticI18n() {
  if (!uiDict) return;
  document.documentElement.lang = uiLang === 'zh-TW' ? 'zh-TW' : uiLang;
  if (uiLang === 'ar') document.documentElement.dir = 'rtl';
  var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n, list = [];
  while ((n = w.nextNode())) list.push(n);
  list.forEach(function (t) { var s = t.nodeValue.trim(); if (s && uiDict[s]) t.nodeValue = t.nodeValue.replace(s, uiDict[s]); });
  document.querySelectorAll('[placeholder],[aria-label],[title]').forEach(function (e) {
    ['placeholder', 'aria-label', 'title'].forEach(function (a) { var v = e.getAttribute(a); if (v && uiDict[v]) e.setAttribute(a, uiDict[v]); });
  });
}
async function buildLangPack(lang, onProgress) {
  var dict = {}, keys = I18N_KEYS.slice(), done = 0;
  try { var old = JSON.parse(localStorage.getItem('mp-i18n-' + lang) || 'null'); if (old) dict = old; } catch (e) {}
  keys = keys.filter(function (k) { return !dict[k]; });
  var fail = 0, i = 0;
  while (i < keys.length) {
    var batch = [], len = 0;
    while (i < keys.length && batch.length < 20 && len + keys[i].length < 380) { batch.push(keys[i]); len += keys[i].length + 1; i++; }
    var outLines = null;
    try { outLines = (await freeTranslate(batch.join('\n'), 'zh-CN', lang)).split(/\n/).map(function (x) { return x.trim(); }); } catch (e) { outLines = null; }
    if (outLines && outLines.length === batch.length) batch.forEach(function (k, j) { if (outLines[j]) dict[k] = outLines[j]; });
    else {                                            /* 行数对不上：逐条翻译，慢一点但稳 */
      for (var j = 0; j < batch.length; j++) { try { dict[batch[j]] = await freeTranslate(batch[j], 'zh-CN', lang); } catch (e) { fail++; } }
    }
    done += batch.length; if (onProgress) onProgress(done, keys.length);
  }
  return { dict: dict, fail: fail };
}
async function switchUiLang(lang) {
  if (lang === 'zh') { try { localStorage.setItem('mp-lang', 'zh'); } catch (e) {} location.reload(); return; }
  var box = h('div', { class: 'hint', text: '正在准备语言包…' });
  openBottomSheet([h('h3', { text: '切换语言' }), box]);
  trBrowserBad = trBrowserBad || false;
  var r = await buildLangPack(lang, function (a, b) { box.textContent = '正在准备语言包… ' + a + ' / ' + b; });
  var got = Object.keys(r.dict).length;
  if (got < I18N_KEYS.length * 0.5) { box.textContent = '翻译服务连不上（已翻 ' + got + ' / ' + I18N_KEYS.length + '），请检查网络后重试。'; return; }
  try { localStorage.setItem('mp-i18n-' + lang, JSON.stringify(r.dict)); localStorage.setItem('mp-lang', lang); } catch (e) { box.textContent = '存不下语言包（浏览器存储已满）'; return; }
  box.textContent = '好了，正在重新载入…' + (r.fail ? '（有 ' + r.fail + ' 条没翻出来，会保持中文）' : '');
  setTimeout(function () { location.reload(); }, 500);
}

function h(tag, props) {
  var el = document.createElement(tag);
  Object.keys(props || {}).forEach(function (k) {
    var v = props[k];
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = T_SKIP.test(props['class'] || '') ? v : T(v);
    else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, (k === 'placeholder' || k === 'title' || k === 'aria-label') ? T(v) : v);
  });
  (function add(list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) add(c);
      else el.appendChild(typeof c === 'string' ? document.createTextNode(T_SKIP.test((props && props['class']) || '') ? c : T(c)) : c);
    }
  })(Array.prototype.slice.call(arguments, 2));
  return el;
}
var toastTimer;
function toast(msg) {
  var t = $('toast'); t.textContent = T(msg); t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
}

/* 弹层 */
/* 弹层：默认是页面正中的 iOS 风格弹窗（确认 / 删除 / 保存 / 输入）；菜单、选择器、列表用 openBottomSheet，从底部升起 */
function openSheet(nodes, bottom) {
  var p = $('sheet-panel'); p.innerHTML = '';
  nodes.forEach(function (n) { if (n) p.appendChild(n); });
  $('sheet').classList.toggle('bottom', !!bottom);
  $('sheet').hidden = false;
  p.scrollTop = 0;
}
function openBottomSheet(nodes) { openSheet(nodes, true); }
function closeSheet() { $('sheet').hidden = true; }
$('sheet').addEventListener('click', function (e) { if (e.target === $('sheet')) closeSheet(); });
function menuSheet(title, items) {
  openBottomSheet([title ? h('h3', { text: title }) : null].concat(items.map(function (it) {
    return h('button', { class: 'menu-btn', text: it[0], onclick: function () { closeSheet(); it[1](); } });
  })).filter(Boolean));
}
function confirmSheet(msg, okText, onOk, danger) {
  var lines = String(msg).split('\n'), title = lines.shift(), rest = lines.join('\n').replace(/^\s*[（(]|[）)]\s*$/g, '');
  openSheet([h('h3', { text: title }), rest ? h('div', { class: 'ia-m', text: rest }) : null, h('div', { class: 'btn-row' },
    h('button', { class: 'btn' + (danger ? ' danger' : ' primary'), text: okText, onclick: function () { closeSheet(); onOk(); } }),
    h('button', { class: 'btn', text: '取消', onclick: closeSheet }))]);
}
function textSheet(title, value, buttons, hint) {
  var ta = h('textarea', {}); ta.value = value || '';
  openSheet([h('h3', { text: title }), hint ? h('div', { class: 'hint', text: hint, style: 'color:var(--sub);font-size:12px;margin-bottom:8px' }) : null, ta,
    h('div', { class: 'btn-row', style: 'margin-top:10px' }, buttons.map(function (b) {
      return h('button', { class: 'btn' + (b.cls ? ' ' + b.cls : ''), text: b.text, onclick: function () { closeSheet(); if (b.fn) b.fn(ta.value); } });
    }))].filter(Boolean));
  return ta;
}

/* 页面导航 */
var nav = ['s-home'];
var onShow = {};
var transTimer = null, pendingClearChat = false;
function clearTrans() {
  if (transTimer) { clearTimeout(transTimer); transTimer = null; }
  document.querySelectorAll('.screen').forEach(function (el) {
    el.classList.remove('leaving', 'in-fwd', 'out-fwd', 'in-back', 'out-back');
    if (!el.classList.contains('active')) el.classList.remove('leaving');
  });
  if (pendingClearChat) { pendingClearChat = false; clearChatLook(); }
}
function activate(id, isBack) {
  if (id === 's-chat') pendingClearChat = false;
  clearTrans();
  closeCloud();   /* 换页（退出聊天回列表等）云朵自动收起 */
  var prev = document.querySelector('.screen.active'), next = $(id);
  if (prev === next) { if (onShow[id]) onShow[id](); return; }
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var animating = false;
  if (prev) {
    prev.classList.remove('active');
    if (!reduce) {
      animating = true;
      prev.classList.add('leaving', isBack ? 'out-back' : 'out-fwd');
      next.classList.add(isBack ? 'in-back' : 'in-fwd');
      transTimer = setTimeout(clearTrans, 320);
    }
  }
  if (id === 's-home' || id === 's-list') {
    if (animating && prev && prev.id === 's-chat') pendingClearChat = true;
    else clearChatLook();
  }
  next.classList.add('active');
  if (onShow[id]) onShow[id]();
}
function go(id) { nav.push(id); activate(id); ensureBase(); syncHist(); }
function back(force) {
  if (!force && nav[nav.length - 1] === 's-settings' && settingsDirty) {
    openSheet([h('h3', { text: '设置有改动还没保存' }), h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '保存并离开', onclick: async function () { closeSheet(); await commitSettings(); back(true); } }),
      h('button', { class: 'btn danger', text: '不保存', onclick: function () { closeSheet(); settingsDirty = false; back(true); } }),
      h('button', { class: 'btn', text: '继续编辑', onclick: closeSheet }))]);
    return;
  }
  if (!force && nav[nav.length - 1] === 's-beauty' && beautyDirty()) {
    openSheet([h('h3', { text: '美化有改动还没保存' }), h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '保存并离开', onclick: function () { closeSheet(); beautySnap = snapBeauty(); iosAlert('已保存', '美化已保存'); back(true); } }),
      h('button', { class: 'btn danger', text: '不保存（还原）', onclick: async function () { closeSheet(); await restoreBeauty(); back(true); } }),
      h('button', { class: 'btn', text: '继续编辑', onclick: closeSheet }))]);
    return;
  }
  if (nav.length > 1) nav.pop(); activate(nav[nav.length - 1], true); syncHist();
}
document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-back]')) back(); });

/* ---------- 小预设：字体 / 提示音 / 美化 CSS / 气泡 CSS 各自单独存一组，随时切换 ----------
 * 用法：presetBar('font', { snap: function(){ return 当前值; }, apply: async function(值){ … } })
 * kind 只是分类名，同一类的预设互相独立。数据存在 miniPresets 仓库里。 */
async function miniList(kind) {
  return (await dbAll('miniPresets')).filter(function (p) { return p.kind === kind; }).sort(function (a, b) { return b.ts - a.ts; });
}
function presetBar(kind, o) {
  var box = h('div', { class: 'pbar' });
  async function draw() {
    var list = await miniList(kind); box.innerHTML = '';
    var sel = h('select', {}, h('option', { value: '', text: list.length ? '切换预设…（共 ' + list.length + ' 个）' : '还没有预设' }));
    list.forEach(function (p) { sel.appendChild(h('option', { value: p.id, text: p.name })); });
    sel.onchange = async function () {
      var p = list.find(function (x) { return x.id === sel.value; }); sel.value = '';
      if (p) { try { await o.apply(cloneJ(p.v)); toast('已应用「' + p.name + '」'); } catch (e) { toast('应用失败：' + e.message); } draw(); }
    };
    box.appendChild(h('div', { class: 'prow' }, sel,
      h('button', { type: 'button', class: 'btn', text: '存为预设', onclick: function () {
        nameSheet('存为预设（保存当前这一项）', '', async function (nm) { await dbPut('miniPresets', { id: uid('mp'), kind: kind, name: nm, ts: Date.now(), v: cloneJ(await o.snap()) }); toast('已存为「' + nm + '」'); draw(); }, '给预设起个名字');
      } }),
      list.length ? h('button', { type: 'button', class: 'btn', text: '管理', onclick: function () {
        menuSheet('管理预设', list.map(function (p) { return [p.name, function () {
          menuSheet(p.name, [
            ['用当前内容覆盖它', async function () { p.v = cloneJ(await o.snap()); p.ts = Date.now(); await dbPut('miniPresets', p); toast('已更新「' + p.name + '」'); draw(); }],
            ['重命名', function () { nameSheet('重命名', p.name, async function (nm) { p.name = nm; await dbPut('miniPresets', p); draw(); }, '预设名称'); }],
            ['删除', function () { confirmSheet('删除预设「' + p.name + '」？', '删除', async function () { await dbDel('miniPresets', p.id); draw(); }, true); }]]);
        }]; }));
      } }) : null));
    return box;
  }
  draw(); return box;
}

/* ---------- 多选下拉：点一下弹出列表（可搜索）→ 勾选 → 点「完成」就收起 ----------
 * 用在角色设置的「挂载世界书」「表情包分类」。options: [{id,name,sub}]；selected: id 数组。
 * 返回 { el, get() }，get() 给出当前选中的 id 数组。 */
function multiPick(title, options, selected, emptyText) {
  var sel = {}; (selected || []).forEach(function (id) { sel[String(id)] = true; });
  var btn = h('button', { type: 'button', class: 'mp-btn' });
  function summary() {
    var names = options.filter(function (o) { return sel[String(o.id)]; }).map(function (o) { return o.name; });
    btn.innerHTML = ''; btn.appendChild(h('span', { class: 'mp-txt', text: !options.length ? (emptyText || '没有可选项') : names.length ? '已选 ' + names.length + '：' + names.join('、') : '没有选择（点这里选择）' }));
    btn.appendChild(h('span', { class: 'mp-arrow', text: '▾' }));
  }
  btn.onclick = function () {
    if (!options.length) return;
    var tmp = Object.assign({}, sel), q = h('input', { type: 'search', placeholder: '搜索…', class: 'mp-search' }), list = h('div', { class: 'mp-list' }), cnt = h('span', { class: 'mp-cnt' });
    function drawList() {
      var kw = q.value.trim().toLowerCase(); list.innerHTML = '';
      options.filter(function (o) { return !kw || o.name.toLowerCase().indexOf(kw) !== -1; }).forEach(function (o) {
        var cb = h('input', { type: 'checkbox' }); cb.checked = !!tmp[String(o.id)];
        cb.onchange = function () { if (cb.checked) tmp[String(o.id)] = true; else delete tmp[String(o.id)]; cnt.textContent = '已选 ' + Object.keys(tmp).length + ' / ' + options.length; };
        list.appendChild(h('label', { class: 'check' }, cb, h('span', { text: o.name + (o.sub ? '（' + o.sub + '）' : '') })));
      });
      if (!list.firstChild) list.appendChild(h('div', { class: 'hint', text: '没有匹配的' }));
      cnt.textContent = '已选 ' + Object.keys(tmp).length + ' / ' + options.length;
    }
    q.oninput = drawList; drawList();
    openBottomSheet([h('h3', { text: title }), options.length > 8 ? q : null, list,
      h('div', { class: 'mp-foot' }, cnt,
        h('button', { type: 'button', class: 'btn', text: '全选', onclick: function () { options.forEach(function (o) { tmp[String(o.id)] = true; }); drawList(); } }),
        h('button', { type: 'button', class: 'btn', text: '全不选', onclick: function () { tmp = {}; drawList(); } }),
        h('button', { type: 'button', class: 'btn primary', text: '完成', onclick: function () { sel = tmp; closeSheet(); summary(); } }))].filter(Boolean));
  };
  summary();
  return { el: btn, get: function () { return options.filter(function (o) { return sel[String(o.id)]; }).map(function (o) { return String(o.id); }); }, count: function () { return Object.keys(sel).length; } };
}

/* ---------- 桌面 ----------
 * 想增删图标、改顺序或颜色，只改下面这个 APPS 数组就行：
 * name=名字，color=图标底色，icon=SVG 路径，tap=点击后做什么
 * img=图标图片网址（可选；加载失败自动用 icon 矢量图）
 * 图标的大小/圆角/阴影/间距 -> 改最上面 CSS 的「桌面可调参数」
 * 默认排列在 defaultLayout() 里；你在桌面上长按拖动后的排列会存起来，点「重置排列」恢复默认 */
var APPS = [
  { name: '聊天', img: 'https://i.imgs.ovh/2026/11/12/c26c5b797e2947f12e96db4ba63d430d.jpg', color: '#c4572a', icon: 'M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H10l-4 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
    tap: function () { go('s-list'); } },
  { name: '记忆', img: 'https://i.imgs.ovh/2026/11/12/40a87fcf8fb35d7c49c396bf7455623f.jpg', color: '#4f7c6a', icon: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6zM9 3v18M12 8h4M12 12h4',
    tap: function () { go('s-membooks'); } },
  { name: '世界书', img: 'https://i.imgs.ovh/2026/11/12/d67bd0f136d13523ba65030a3b438ec7.jpg', color: '#c08a2e', icon: 'M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13C17 4 14 4.5 12 6zM12 6v13',
    tap: function () { go('s-wblist'); } },
  { name: '表情包', img: 'https://i.imgs.ovh/2026/11/12/21ffb2ac40aec04e658fe44111c04e70.jpg', color: '#8a5a8f', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 14c1 1.5 2.2 2 3.5 2s2.5-.5 3.5-2M9 9.5h.01M15 9.5h.01',
    tap: function () { go('s-stickers'); } },
  { name: '美化', img: 'https://i.imgs.ovh/2026/11/12/8500e6fda76097cda9ee7f8a6090a3e3.jpg', color: '#b0577a', icon: 'M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-1.4-1.3-1.7-1.3-3 0-1 .8-1.7 1.9-1.7H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01',
    tap: function () { beautySnap = snapBeauty(); go('s-beauty'); } },
  { name: 'API设置', img: 'https://i.imgs.ovh/2026/11/12/e5ce0267cf4bd0b37d18a1866a178dd9.jpg', color: '#3d5a80', icon: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 4v6M7 14v6',
    tap: function () { go('s-settings'); } },
  { name: '数据备份', img: 'https://i.imgs.ovh/2026/11/12/fb4761d50fc0237e8566e4ed097f9920.jpg', color: '#6b6b6b', icon: 'M4 7h16v4H4zM6 11v8h12v-8M10 15h4',
    tap: function () { go('s-backup'); } },
  { name: '网易云音乐', img:'https://i.imgs.ovh/2026/11/12/bec70652b9dafca1319ae6c0186d3087.jpg', color: '#d43c33', icon: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    tap: function () { go('s-music'); } },
  { name: '看手机', img:'https://i.imgs.ovh/2026/11/12/79c9fc0024948a5505778c43d91a6bfd.jpg', color: '#2f6f8f', icon: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2M9.5 11.5C10.5 9.8 11.3 9.3 12 9.3s1.5.5 2.5 2.2c-1 1.7-1.8 2.2-2.5 2.2s-1.5-.5-2.5-2.2z',
    tap: function () { go('s-watch'); } },
  { name: '经期', color: '#d9667c', icon: 'M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z',
    tap: function () { go('s-period'); } },
  { name: '预设', color: '#7a6aa8', icon: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',   /* 想换图标图片：在这里加 img:'图片网址' */
    tap: function () { go('s-prlist'); } }
];
function pickCharThen(title, fn) {
  if (!chars.length) { toast('还没有角色，先去聊天里新建一个'); return; }
  menuSheet(title, chars.map(function (c) { return [c.name, function () { fn(c); }]; }));
}
var SVGNS = 'http://www.w3.org/2000/svg';
function appIcon(d) {
  var svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24');
  var p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', d); svg.appendChild(p); return svg;
}
/* ---- 顶部圆角长方形照片区：点击上传 / 更换 / 移除，存本地数据库 ---- */
function renderHomePhoto() {
  var el = $('home-photo');
  if (!el) return;
  dbGet('settings', 'homeTopPhoto').then(function (r) {
    if (r && r.data) {
      el.textContent = '';
      el.style.backgroundImage = 'url(' + r.data + ')';
    } else {
      el.textContent = '＋';
      el.style.backgroundImage = '';
    }
  });
}
(function () {
  var el = $('home-photo');
  if (!el) return;
  el.onclick = async function () {
    var has = await dbGet('settings', 'homeTopPhoto');
    var pick = function () {
      pickImage(1200, 0.85, async function (d) {
        await dbPut('settings', { key: 'homeTopPhoto', data: d });
        renderHomePhoto();
      });
    };
    if (!has || !has.data) pick();
    else menuSheet('顶部照片小组件', [
      ['更换照片', pick],
      ['移除照片', async function () { await dbDel('settings', 'homeTopPhoto'); renderHomePhoto(); }]
    ]);
  };
})();

/* ---- 桌面图标 ---- */
var DOCK_NAMES = ['聊天', '记忆', '世界书', '表情包'];
function appBtn(a) {
  var tile = h('div', { class: 'tile', style: 'background:' + a.color + ';--tc:' + a.color }, appIcon(a.icon));
  var b = h('button', { class: 'app', 'data-id': a.name, onclick: a.tap, 'aria-label': a.name }, tile, h('span', { text: a.name }));
  var iconSrc = (settings.iconUrls && settings.iconUrls[a.name]) || a.img;   /* 美化里自定义的图标优先 */
  if (iconSrc) {
    var im = new Image(); im.alt = ''; im.draggable = false;
    im.onload = function () { tile.innerHTML = ''; tile.classList.add('img'); tile.appendChild(im); };   /* 图片加载成功才替换，失败就保留默认图标 */
    im.src = iconSrc;
  }
  return b;
}
function photoWidget(key) {
  var w = h('button', { type: 'button', class: 'wdg', 'data-id': key, 'aria-label': '照片小组件', text: '＋' });
  dbGet('settings', key).then(function (r) { if (r && r.data) { w.textContent = ''; w.style.backgroundImage = 'url(' + r.data + ')'; } });
  w.onclick = async function () {
    var has = await dbGet('settings', key);
    var pick = function () { pickImage(900, 0.8, async function (d) { await dbPut('settings', { key: key, data: d }); renderHome(); }); };
    if (!has || !has.data) pick();
    else menuSheet('照片小组件', [['更换照片', pick], ['移除照片', async function () { await dbDel('settings', key); renderHome(); }]]);
  };
  return w;
}
/* 默认排列：dock=底栏四个；grid=桌面格子（widgetA / widgetB 是两个照片组件，也能拖动换位置） */
function defaultLayout() {
  var rest = APPS.map(function (a) { return a.name; }).filter(function (n) { return DOCK_NAMES.indexOf(n) === -1; });
  return { dock: DOCK_NAMES.slice(), grid: rest.slice(0, 2).concat(['widgetA'], rest.slice(2, 4), ['widgetB'], rest.slice(4)) };
}
function resolveLayout() {
  var def = defaultLayout(), sv = settings.homeLayout;
  if (!sv) return def;
  var all = {}, used = {}; def.grid.concat(def.dock).forEach(function (id) { all[id] = 1; });
  function clean(list) { var out = []; (list || []).forEach(function (id) { if (id === 'empty') { out.push(id); return; } if (all[id] && !used[id]) { used[id] = 1; out.push(id); } }); return out; }   /* 'empty' = 桌面上留的空格 */
  var dock = clean(sv.dock).filter(function (id) { return id !== 'empty'; }), grid = clean(sv.grid);
  def.grid.concat(def.dock).forEach(function (id) { if (!used[id]) grid.push(id); });   /* 以后新增的图标自动补到最后 */
  return { dock: dock, grid: grid };
}
async function renderHome() {
  editMode = false; $('s-home').classList.remove('editing'); $('home-edit').hidden = true;
  renderHomePhoto();
  var grid = $('app-grid'), dock = $('dock'); grid.innerHTML = ''; dock.innerHTML = '';
  var byName = {}; APPS.forEach(function (a) { byName[a.name] = a; });
  var L = resolveLayout();
  function node(id) { if (id === 'empty') return slotNode(); return (id === 'widgetA' || id === 'widgetB') ? photoWidget(id) : (byName[id] ? appBtn(byName[id]) : null); }
  L.dock.forEach(function (id) { var n = node(id); if (n) { dock.appendChild(n); bindHomeDrag(n); } });
  L.grid.forEach(function (id) { var n = node(id); if (n) { grid.appendChild(n); if (id !== 'empty') bindHomeDrag(n); } });
  chars = await dbAll('characters');
  refreshBadges();
}
onShow['s-home'] = renderHome;

/* ---- 长按图标 → 进入编辑模式，拖动调整位置（桌面格子 ⇄ 底栏 可互相拖；底栏最多 4 个，照片组件不能进底栏） ---- */
var editMode = false, dragState = null, suppressClick = false;
/* 空格：桌面上留空的一个格子（和图标一样大，编辑时显示虚线框，可以把图标放进来） */
function slotNode() { return h('div', { class: 'app slot', 'data-id': 'empty', 'aria-hidden': 'true' }, h('div', { class: 'tile' }), h('span', { text: ' ' })); }
function trimTailSlots() { var g = $('app-grid'); while (g.lastElementChild && g.lastElementChild.classList.contains('slot')) g.lastElementChild.remove(); }
function setEdit(on, skipSave) {
  editMode = on; $('s-home').classList.toggle('editing', on); $('home-edit').hidden = !on;
  trimTailSlots();
  if (on) { for (var i = 0; i < 4; i++) $('app-grid').appendChild(slotNode()); }   /* 编辑时多给一排空格，方便放到最后面 */
  else if (!skipSave) saveHomeLayout();
}
function saveHomeLayout() {
  var ids = function (box) { return Array.prototype.map.call(box.children, function (el) { return el.getAttribute('data-id'); }).filter(Boolean); };
  var g = ids($('app-grid')); while (g.length && g[g.length - 1] === 'empty') g.pop();   /* 末尾的空格不用存 */
  settings.homeLayout = { grid: g, dock: ids($('dock')).filter(function (id) { return id !== 'empty'; }) };
  return saveSettings();
}
function beginDrag(el, x, y) {
  var r = el.getBoundingClientRect(), clone = el.cloneNode(true);
  clone.classList.add('drag-clone'); clone.style.left = r.left + 'px'; clone.style.top = r.top + 'px'; clone.style.width = r.width + 'px'; clone.style.height = r.height + 'px';
  document.body.appendChild(clone); el.classList.add('ph');
  dragState = { el: el, clone: clone, ox: x - r.left, oy: y - r.top, box: el.parentNode, last: 0 };
  suppressClick = true;
}
/* 交换两个节点的位置（相邻也行） */
function swapNodes(a, b) {
  var mk = document.createElement('i');
  a.parentNode.insertBefore(mk, a); b.parentNode.insertBefore(a, b); mk.parentNode.insertBefore(b, mk); mk.remove();
}
/* 拖动规则（像手机桌面）：
 * ① 放到空格上 → 图标就放进这个空格，原来的位置变成空格，别的图标不动；
 * ② 放到另一个图标上 → 两个图标互换位置；
 * ③ 桌面 → 底栏：底栏没满就插进去（桌面原位留空格）；满了就和被放到的那个互换；
 * ④ 照片组件只在桌面里动，不能进底栏，也不和图标互换。 */
function dragMove(x, y) {
  var d = dragState; d.clone.style.left = (x - d.ox) + 'px'; d.clone.style.top = (y - d.oy) + 'px';
  d.px = x; d.py = y;
  if (Date.now() - d.last < 140) {            /* 换位后冷却一下防抖；冷却结束后用最新位置补一次，保证手停在哪就落在哪 */
    if (!d.timer) d.timer = setTimeout(function () { d.timer = null; if (dragState === d) dragMove(d.px, d.py); }, 150);
    return;
  }
  var dockEl = $('dock'), a = d.el, isW = a.classList.contains('wdg'), fromDock = a.parentNode === dockEl;
  var under = document.elementFromPoint(x, y), tgt = under && under.closest && under.closest('#app-grid > [data-id], #dock > [data-id]');
  var dr = dockEl.getBoundingClientRect(), inDock = x >= dr.left && x <= dr.right && y >= dr.top && y <= dr.bottom, changed = false;
  /* 悬停到「有图标的位置」要停住 0.35 秒才换位（松手时立刻换）；经过时不会把路上的图标一路带着走。放到空格是立刻的。 */
  var hoverKey = (tgt && tgt !== a && !tgt.classList.contains('slot')) ? tgt : ((!tgt && inDock) ? dockEl : null);
  if (hoverKey && !d.final) {
    if (d.hoverTgt !== hoverKey) { d.hoverTgt = hoverKey; d.hoverSince = Date.now(); }
    var wait = 350 - (Date.now() - d.hoverSince);
    if (wait > 0) { if (!d.timer) d.timer = setTimeout(function () { d.timer = null; if (dragState === d) dragMove(d.px, d.py); }, wait + 10); return; }
  } else if (!hoverKey) d.hoverTgt = null;
  if (tgt && tgt !== a) {
    var toDock = tgt.parentNode === dockEl, tIsW = tgt.classList.contains('wdg'), tIsSlot = tgt.classList.contains('slot');
    if (isW && (toDock || !tIsSlot && !tIsW)) return;     /* 组件：不进底栏，也不和图标互换 */
    if (!isW && tIsW) return;                              /* 图标不能放到组件上 */
    if (!fromDock && toDock && dockEl.children.length < 4) { a.parentNode.insertBefore(slotNode(), a); dockEl.insertBefore(a, tgt); changed = true; }
    else { swapNodes(a, tgt); changed = true; }
  } else if (!tgt && inDock && !fromDock && !isW && dockEl.children.length < 4) {
    a.parentNode.insertBefore(slotNode(), a); dockEl.appendChild(a); changed = true;
  }
  if (changed) {
    Array.prototype.slice.call(dockEl.querySelectorAll('.slot')).forEach(function (e) { e.remove(); });   /* 底栏里不留空格 */
    d.box = a.parentNode; d.last = Date.now();
  }
}
function endDrag() {
  var d = dragState; if (!d) return;
  if (d.timer) { clearTimeout(d.timer); d.timer = null; }
  d.last = 0; d.final = true; if (d.px != null) dragMove(d.px, d.py);      /* 松手时按最后位置再落一次（立刻生效） */
  dragState = null;
  d.clone.remove(); d.el.classList.remove('ph'); saveHomeLayout();
  setTimeout(function () { suppressClick = false; }, 400);
}
function bindHomeDrag(el) {
  var tm = null, sx = 0, sy = 0, armed = false;
  function pt(e) { var t = e.touches && e.touches[0] ? e.touches[0] : e; return { x: t.clientX, y: t.clientY }; }
  function down(e) {
    var p = pt(e); sx = p.x; sy = p.y; armed = true;
    if (!editMode) tm = setTimeout(function () { tm = null; if (!armed) return; if (navigator.vibrate) try { navigator.vibrate(12); } catch (x) {} setEdit(true); beginDrag(el, sx, sy); }, 450);
  }
  function move(e) {
    var p = pt(e);
    if (dragState && dragState.el === el) { if (e.cancelable) e.preventDefault(); dragMove(p.x, p.y); return; }
    if (!armed) return;
    if (Math.abs(p.x - sx) > 8 || Math.abs(p.y - sy) > 8) {
      if (tm) { clearTimeout(tm); tm = null; armed = false; }          /* 还没进编辑模式就滑动了：当作普通滑动 */
      else if (editMode) { if (e.cancelable) e.preventDefault(); beginDrag(el, p.x, p.y); dragMove(p.x, p.y); }
    }
  }
  function up() { if (tm) { clearTimeout(tm); tm = null; } armed = false; if (dragState && dragState.el === el) endDrag(); }
  el.addEventListener('touchstart', down, { passive: true });
  el.addEventListener('touchmove', move, { passive: false });
  el.addEventListener('touchend', up); el.addEventListener('touchcancel', up);
  el.addEventListener('mousedown', function (e) {
    if (e.button !== 0) return; down(e);
    var mm = function (ev) { move(ev); }, mu = function () { document.removeEventListener('mousemove', mm); document.removeEventListener('mouseup', mu); up(); };
    document.addEventListener('mousemove', mm); document.addEventListener('mouseup', mu);
  });
}
$('s-home').addEventListener('click', function (e) {
  if ((editMode || suppressClick) && !(e.target.closest && e.target.closest('#home-edit'))) { e.stopPropagation(); e.preventDefault(); }
}, true);
$('s-home').addEventListener('contextmenu', function (e) { e.preventDefault(); });
$('home-done').onclick = function () { setEdit(false); };
$('home-reset').onclick = async function () { setEdit(false, true); settings.homeLayout = null; await saveSettings(); renderHome(); toast('已恢复默认排列'); };

/* ---------- 角色列表 ---------- */
var chars = [], cur = null; // cur = 当前聊天的角色
function avatarNode(src, name) {
  var a = h('div', { class: 'avatar' });
  if (src) a.appendChild(h('img', { src: src, alt: '', onerror: function () { a.textContent = (name || '?').charAt(0); } }));
  else a.textContent = (name || '?').charAt(0);
  return a;
}
function shortTime(ts) {
  var d = new Date(ts), n = new Date();
  if (d.toDateString() === n.toDateString()) return d.toTimeString().slice(0, 5);
  return (d.getMonth() + 1) + '/' + d.getDate();
}
function lastVisibleMessages(cids) {
  return new Promise(function (res, rej) {
    var out = {};
    if (!cids.length) return res(out);
    var tx = db.transaction('messages'), idx = tx.objectStore('messages').index('byChar');
    tx.oncomplete = function () { res(out); };
    tx.onerror = tx.onabort = function () { rej(tx.error); };
    cids.forEach(function (cid) {
      var range = IDBKeyRange.bound([cid, -Infinity, ''], [cid, Infinity, '\uffff']);
      var step = 0, req = idx.openCursor(range, 'prev');
      req.onsuccess = function () {
        var c = req.result;
        if (!c || step >= 8) return;
        step++;
        var m = c.value;
        if (!m.hidden && m.type !== 'system') { out[cid] = m; return; }
        c.continue();
      };
    });
  });
}
var renderListSeq = 0;
async function renderList() {
  var seq = ++renderListSeq;
  var list = await dbAll('characters');
  if (seq !== renderListSeq) return;
  chars = list;
  var box = $('char-list');
  if (!chars.length) {
    box.innerHTML = '';
    box.appendChild(h('div', { class: 'empty' }, '还没有角色\n', h('br'), '点右上角 ＋ 新建，或点下方「导入数据」\n导入 myphone-v1.json'));
    box.firstChild.style.whiteSpace = 'pre-line';
    return;
  }
  var lastMap = await lastVisibleMessages(chars.map(function (c) { return c.id; }));
  if (seq !== renderListSeq) return;
  var rows = chars.map(function (c) { return { c: c, last: lastMap[c.id] }; });
  rows.sort(function (a, b) { return (b.c.pinned ? 1 : 0) - (a.c.pinned ? 1 : 0) || ((b.last && b.last.ts) || 0) - ((a.last && a.last.ts) || 0); });
  var frag = document.createDocumentFragment();
  rows.forEach(function (r) {
    var prev = r.last ? (r.last.role === 'user' ? '我：' : '') + (r.last.type === 'voice' && r.last.role === 'assistant' ? '[语音] ' + stripVoiceTags(r.last.content) : msgToText(r.last)).replace(/\n/g, ' ') : '还没有消息';
    var tm = h('div', { class: 'time' }, r.last ? shortTime(r.last.ts) : '');
    if (r.c.pinned) { var pn = h('span', { class: 'pin-ic' }); pn.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M9 3h6l-1 6 3 3v2h-4v6l-1 1-1-1v-6H7v-2l3-3z"/></svg>'; tm.appendChild(pn); }
    var rowEl = h('div', { class: 'char' + (r.c.pinned ? ' pinned' : ''), 'data-cid': r.c.id, onclick: function () { if (Date.now() - lastLP > 700) openChat(r.c.id); } },
      avatarNode(r.c.avatar, r.c.name),
      h('div', { class: 'meta' }, h('div', { class: 'name', text: r.c.name }), h('div', { class: 'last', text: prev })), tm);
    bindLongPress(rowEl, function () {
      menuSheet(r.c.name, [[r.c.pinned ? '取消置顶' : '置顶', async function () { r.c.pinned = !r.c.pinned; await dbPut('characters', r.c); renderList(); toast(r.c.pinned ? '已置顶' : '已取消置顶'); }], ['角色设置', function () { editChar(r.c.id); }]]);
    });
    frag.appendChild(rowEl);
  });
  box.innerHTML = '';
  box.appendChild(frag);
  refreshBadges();
}
onShow['s-list'] = renderList;

/* ---------- 聊天列表底部三个标签：聊天 / 朋友圈 / 个人主页 ---------- */
var LTABS = [
  ['s-list', '聊天', 'M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H10l-4 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z'],
  ['s-moments', '朋友圈', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M3 12h18M5.6 6.5C8 8.5 16 8.5 18.4 6.5M5.6 17.5c2.4-2 10.4-2 12.8 0'],
  ['s-me', '个人主页', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-4 3.6-6 8-6s8 2 8 6']
];
function mountTabs() {
  LTABS.forEach(function (t) {
    var scr = $(t[0]); if (!scr || scr.querySelector('.ltabs')) return;
    var bar = h('nav', { class: 'ltabs' });
    LTABS.forEach(function (u, i) {
      var b = h('button', { type: 'button', class: 'lt' + (u[0] === t[0] ? ' on' : ''), onclick: function () { switchTab(u[0]); } });
      b.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + u[2] + '"/></svg><span>' + u[1] + '</span>';
      if (u[0] === 's-moments') { b.classList.add('lt-m'); b.appendChild(h('i', { class: 'mdot', hidden: true })); }
      bar.appendChild(b);
    });
    scr.appendChild(bar);
  });
}
function switchTab(id) {
  var curId = nav[nav.length - 1]; if (curId === id) return;
  var ia = LTABS.findIndex(function (t) { return t[0] === curId; }), ib = LTABS.findIndex(function (t) { return t[0] === id; });
  if (ia < 0) return;
  nav[nav.length - 1] = id; activate(id, ib < ia);
}
/* ====================================================================
 * 朋友圈 / 个人主页
 * 动态存在 moments 表：{ id, authorId('me' 或角色 id), content, images[], ts, likes[authorId],
 *   comments[{ id, authorId, text, ts, replyTo }], seen{ 角色id: 该角色已看到的评论数 } }
 * 角色的动态 / 点赞 / 评论不单独发请求：在角色设置里开了「朋友圈」的角色，每次正常回复时
 * 提示词里带上最近动态，模型在回复末尾顺带写一段 <朋友圈>{…}</朋友圈>，由 applyMoments 落库。
 * ==================================================================== */
function myProfile() { return Object.assign({ name: '我', avatar: null, bg: '', sign: '' }, settings.myProfile || {}); }
function saveProfile(patch) { settings.myProfile = Object.assign({}, settings.myProfile || {}, patch); return saveSettings(); }
function agoText(ts) {
  var s = (Date.now() - ts) / 1000;
  if (s < 60) return '刚刚'; if (s < 3600) return Math.floor(s / 60) + ' 分钟前'; if (s < 86400) return Math.floor(s / 3600) + ' 小时前'; if (s < 172800) return '昨天';
  var d = new Date(ts); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
}
var momChars = {};   /* 角色 id → 角色，渲染时刷新 */
function momentAuthor(id) {
  if (id === 'me') { var p = myProfile(); return { name: p.name || '我', avatar: p.avatar }; }
  var c = momChars[id]; return c ? { name: c.name, avatar: c.avatar } : { name: '已删除的角色', avatar: null };
}
async function loadMomChars() { momChars = {}; (await dbAll('characters')).forEach(function (c) { momChars[c.id] = c; }); }

/* 一条动态。m 就地修改后存库、整张卡片原地重画（不丢滚动位置）。onGone：被删除后的回调 */
function momentCard(m, onGone) {
  var a = momentAuthor(m.authorId), card = h('div', { class: 'mo-item' }), main = h('div', { class: 'mo-main' });
  m.likes = m.likes || []; m.comments = m.comments || [];
  function save() { return dbPut('moments', m).then(function () { card.replaceWith(momentCard(m, onGone)); }); }
  main.appendChild(h('div', { class: 'mo-name', text: a.name }));
  if (m.content) main.appendChild(h('div', { class: 'mo-text', text: m.content }));
  if (m.images && m.images.length) {
    var g = h('div', { class: 'mo-imgs n' + (m.images.length === 1 ? 1 : m.images.length === 4 ? 4 : 3) });
    m.images.forEach(function (src) { g.appendChild(h('img', { src: src, alt: '', onclick: function () { openLightbox(src); } })); });
    main.appendChild(g);
  }
  var liked = m.likes.indexOf('me') !== -1;
  var more = h('button', { type: 'button', class: 'mo-more', text: '⋯', 'aria-label': '更多', onclick: function () {
    menuSheet(null, [
      [liked ? '取消赞' : '赞', function () { if (liked) m.likes = m.likes.filter(function (x) { return x !== 'me'; }); else m.likes.push('me'); save(); }],
      ['评论', function () { commentSheet(m, null, save); }],
      ['删除这条动态', function () { confirmSheet('删除这条动态？', '删除', async function () { await dbDel('moments', m.id); card.remove(); if (onGone) onGone(); updateMomentsDot(); }, true); }]
    ]);
  } });
  main.appendChild(h('div', { class: 'mo-foot' }, h('span', { text: agoText(m.ts) }), more));
  if (m.likes.length || m.comments.length) {
    var box = h('div', { class: 'mo-box' });
    if (m.likes.length) box.appendChild(h('div', { class: 'mo-likes', text: '♥ ' + m.likes.map(function (x) { return momentAuthor(x).name; }).join('、') }));
    m.comments.forEach(function (c) {
      var cm = h('div', { class: 'mo-cm' }, h('b', { text: momentAuthor(c.authorId).name }));
      if (c.replyTo) { cm.appendChild(document.createTextNode(' 回复 ')); cm.appendChild(h('b', { text: momentAuthor(c.replyTo).name })); }
      cm.appendChild(document.createTextNode('：' + c.text));
      cm.addEventListener('click', function () {
        if (c.authorId === 'me') menuSheet(null, [['删除这条评论', function () { m.comments = m.comments.filter(function (x) { return x.id !== c.id; }); save(); }]]);
        else commentSheet(m, c.authorId, save);
      });
      box.appendChild(cm);
    });
    main.appendChild(box);
  }
  card.appendChild(avatarNode(a.avatar, a.name)); card.appendChild(main);
  return card;
}
function commentSheet(m, replyTo, done) {
  textSheet(replyTo ? '回复 ' + momentAuthor(replyTo).name : '评论', '', [
    { text: '发送', cls: 'primary', fn: function (v) {
      v = String(v || '').trim(); if (!v) return;
      m.comments.push({ id: uid('mc'), authorId: 'me', text: v, ts: Date.now(), replyTo: replyTo || undefined });
      done(); toast('已评论，TA 会在下次回复你时看到');
    } }, { text: '取消' }]);
}

/* 发动态：文字 + 最多 9 张图 */
function composeMoment() {
  var ta = h('textarea', { placeholder: '这一刻的想法…', style: 'width:100%;min-height:96px;box-sizing:border-box;border:1px solid var(--line);border-radius:10px;padding:8px;background:var(--bg);outline:none' });
  var imgs = [], thumbs = h('div', { class: 'mo-thumbs' });
  function drawThumbs() {
    thumbs.innerHTML = '';
    imgs.forEach(function (u, i) { thumbs.appendChild(h('div', { class: 'mo-th' }, h('img', { src: u, alt: '' }), h('button', { type: 'button', text: '×', onclick: function () { imgs.splice(i, 1); drawThumbs(); } }))); });
    if (imgs.length < 9) thumbs.appendChild(h('button', { type: 'button', class: 'mo-add', text: '＋', onclick: function () {
      var f = h('input', { type: 'file', accept: 'image/*', multiple: true });
      f.addEventListener('change', async function () {
        var fs = Array.prototype.slice.call(f.files || []).slice(0, 9 - imgs.length);
        for (var i = 0; i < fs.length; i++) { try { imgs.push((await compressImage(fs[i], { maxDim: 900, quality: 0.75 })).url); } catch (e) { toast(e.message); } }
        drawThumbs();
      });
      f.click();
    } }));
  }
  drawThumbs();
  openSheet([h('h3', { text: '发动态' }), ta, thumbs, h('div', { class: 'btn-row', style: 'margin-top:10px' },
    h('button', { class: 'btn primary', text: '发表', onclick: async function () {
      var t = ta.value.trim(); if (!t && !imgs.length) { toast('写点什么或选张图'); return; }
      closeSheet();
      await dbPut('moments', { id: uid('mo'), authorId: 'me', content: t, images: imgs.slice(), ts: Date.now(), likes: [], comments: [], seen: {} });
      toast('已发表。开了朋友圈的角色会在下次回复你时看到'); renderMoments();
    } }),
    h('button', { class: 'btn', text: '取消', onclick: closeSheet }))]);
}

function coverNode(onbg) {
  var p = myProfile(), cv = h('div', { class: 'mo-cover', onclick: onbg || null });
  if (p.bg) cv.style.backgroundImage = 'url("' + p.bg + '")';
  return cv;
}
async function renderMoments() {
  var b = $('moments-body'), top = b.scrollTop;
  await loadMomChars();
  var list = (await dbAll('moments')).sort(function (x, y) { return y.ts - x.ts; }), p = myProfile();
  b.innerHTML = '';
  var cv = coverNode(function () { pickImage(1000, 0.8, async function (u) { await saveProfile({ bg: u }); renderMoments(); }); });
  cv.appendChild(h('div', { class: 'mo-cover-me' }, h('span', { class: 'mo-cover-name', text: p.name || '我' }), avatarNode(p.avatar, p.name)));
  b.appendChild(cv);
  var feed = h('div', { class: 'mo-feed' });
  list.forEach(function (m) { feed.appendChild(momentCard(m, function () { if (!feed.firstChild) feed.appendChild(emptyMoments()); })); });
  if (!list.length) feed.appendChild(emptyMoments());
  b.appendChild(feed);
  b.scrollTop = top;
}
function emptyMoments() { var e = h('div', { class: 'empty', text: '还没有动态。\n点右上角「＋」发一条；在「角色设置」里打开「朋友圈」，TA 也会发动态、评论你。' }); e.style.whiteSpace = 'pre-line'; return e; }

async function renderMe() {
  var b = $('me-body'), top = b.scrollTop;
  await loadMomChars();
  var p = myProfile(), all = (await dbAll('moments')), mine = all.filter(function (m) { return m.authorId === 'me'; }).sort(function (x, y) { return y.ts - x.ts; });
  var likes = 0, cms = 0; mine.forEach(function (m) { likes += (m.likes || []).filter(function (x) { return x !== 'me'; }).length; cms += (m.comments || []).filter(function (x) { return x.authorId !== 'me'; }).length; });
  b.innerHTML = '';
  var cv = coverNode(function () { pickImage(1000, 0.8, async function (u) { await saveProfile({ bg: u }); renderMe(); }); });
  var av = avatarNode(p.avatar, p.name); av.classList.add('mo-big'); av.addEventListener('click', function (e) { e.stopPropagation(); pickAvatar(async function (u) { await saveProfile({ avatar: u }); renderMe(); }); });
  cv.appendChild(h('div', { class: 'mo-cover-hint', text: '点背景换图' }));
  b.appendChild(cv);
  b.appendChild(h('div', { class: 'me-head' }, av, h('div', { class: 'me-name', text: p.name || '我' }), h('div', { class: 'mo-sign', text: p.sign || '这个人很懒，什么都没写' }), h('div', { class: 'me-tip', text: '点头像换头像' })));
  b.appendChild(h('div', { class: 'me-stats' },
    h('div', {}, h('b', { text: String(mine.length) }), h('span', { text: '动态' })),
    h('div', {}, h('b', { text: String(likes) }), h('span', { text: '获赞' })),
    h('div', {}, h('b', { text: String(cms) }), h('span', { text: '评论' }))));
  var nm = h('input', { type: 'text', placeholder: '昵称', maxlength: '20' }), sg = h('input', { type: 'text', placeholder: '个性签名', maxlength: '60' });
  nm.value = p.name || ''; sg.value = p.sign || '';
  nm.addEventListener('change', async function () { await saveProfile({ name: nm.value.trim() || '我' }); renderMe(); });
  sg.addEventListener('change', async function () { await saveProfile({ sign: sg.value.trim() }); renderMe(); });
  var pad = h('div', { class: 'pad' });
  pad.appendChild(h('div', { class: 'group' }, h('div', { class: 'field' }, h('label', { text: '昵称（朋友圈里显示）' }), nm), h('div', { class: 'field' }, h('label', { text: '个性签名' }), sg)));
  pad.appendChild(h('div', { class: 'group-title', text: '我的动态' }));
  var feed = h('div', { class: 'mo-feed in-card' });
  mine.forEach(function (m) { feed.appendChild(momentCard(m, function () { if (!feed.firstChild) feed.appendChild(h('div', { class: 'empty', text: '还没发过动态' })); })); });
  if (!mine.length) feed.appendChild(h('div', { class: 'empty', text: '还没发过动态' }));
  pad.appendChild(feed);
  pad.appendChild(h('div', { class: 'btn-row', style: 'margin-top:16px' },
    h('button', { class: 'btn', text: '发一条动态', onclick: composeMoment }),
    all.length ? h('button', { class: 'btn danger', text: '清空朋友圈', onclick: function () { confirmSheet('清空全部朋友圈动态（包括角色发的）？不能恢复。', '清空', async function () { await dbClear('moments'); updateMomentsDot(); renderMe(); }, true); } }) : null));
  pad.appendChild(h('div', { class: 'hint', style: 'color:var(--sub);font-size:12px;line-height:1.7', text: '角色参与朋友圈的开关在各自的「角色设置 → 朋友圈」。角色的动态、点赞、评论都跟着正常聊天回复一起生成，不会多发请求；所以 TA 要等你下次找 TA 聊天时才会看到并回应。' }));
  b.appendChild(pad);
  b.scrollTop = top;
}

/* 朋友圈红点：有角色新发的动态 / 新的评论（比上次打开朋友圈更晚）就亮 */
function momentsSeenTs() { try { return Number(localStorage.getItem('mp_mo_seen')) || 0; } catch (e) { return 0; } }
async function updateMomentsDot() {
  if (!db) return;
  var seen = momentsSeenTs(), on = false;
  try {
    (await dbAll('moments')).forEach(function (m) {
      if (m.authorId !== 'me' && m.ts > seen) on = true;
      (m.comments || []).forEach(function (c) { if (c.authorId !== 'me' && c.ts > seen) on = true; });
    });
  } catch (e) {}
  document.querySelectorAll('.ltabs .lt-m .mdot').forEach(function (d) { d.hidden = !on; });
}
onShow['s-moments'] = function () { try { localStorage.setItem('mp_mo_seen', String(Date.now())); } catch (e) {} updateMomentsDot(); return renderMoments(); };
onShow['s-me'] = renderMe;
$('b-mo-new').onclick = composeMoment;
var _renderListBase = renderList;
onShow['s-list'] = function () { var r = _renderListBase.apply(this, arguments); updateMomentsDot(); return r; };

/* ---- 给模型看的朋友圈上下文（只含用户和该角色自己的动态，最近 6 条） ---- */
async function buildMomentsContext(char) {
  var all = await dbAll('moments'), cs = await dbAll('characters'), p = myProfile(), cname = {};
  cs.forEach(function (c) { cname[c.id] = c.name; });
  var uname = char.userNickname || p.name || '用户';
  function nm(id) { return id === 'me' ? uname : id === char.id ? '你' : (cname[id] || '某人'); }
  var rel = all.filter(function (m) { return m.authorId === 'me' || m.authorId === char.id; }).sort(function (x, y) { return y.ts - x.ts; });
  var last = rel.filter(function (m) { return m.authorId === char.id; })[0], shown = rel.slice(0, 6), L = [];
  shown.forEach(function (m) {
    var seen = m.seen && m.seen[char.id], cl = m.comments || [];
    var line = '[' + m.id + '] ' + nm(m.authorId) + ' · ' + fmtTime(m.ts, char.timeZone).replace(/:\d\d$/, '') + (m.authorId === 'me' && seen == null ? '（新动态，你还没看过）' : '') + '：' +
      String(m.content || '').slice(0, 100) + (m.images && m.images.length ? '（配了 ' + m.images.length + ' 张图）' : '');
    if ((m.likes || []).length) line += '\n  赞：' + m.likes.map(nm).join('、');
    cl.slice(-8).forEach(function (c, i) {
      var idx = cl.length - Math.min(8, cl.length) + i, isNew = c.authorId !== char.id && (seen == null || idx >= seen);
      line += '\n  ' + nm(c.authorId) + (c.replyTo ? ' 回复 ' + nm(c.replyTo) : '') + '：' + String(c.text || '').slice(0, 80) + (isNew ? '（新）' : '');
    });
    L.push(line);
  });
  return { ids: shown.map(function (m) { return m.id; }), text: '# 朋友圈\n你最近一次发朋友圈：' + (last ? fmtGap(Date.now() - last.ts) + '前' : '还没发过') + '。\n' + (L.length ? L.join('\n') : '（还没有任何动态）') };
}
/* 把模型输出的 <朋友圈> 落库：发动态 / 点赞 / 评论；并记下这个角色已经看过哪些评论 */
async function applyMoments(char, data, ids) {
  var all = await dbAll('moments'), byId = {}, changed = {}, now = Date.now(), p = myProfile(), names = {};
  all.forEach(function (m) { byId[m.id] = m; });
  names[(p.name || '').trim()] = 'me'; names['用户'] = 'me'; if (char.userNickname) names[char.userNickname.trim()] = 'me';
  (await dbAll('characters')).forEach(function (c) { names[(c.name || '').trim()] = c.id; if (c.realName) names[c.realName.trim()] = c.id; });
  var d = data && typeof data === 'object' ? data : {};
  var post = typeof d.post === 'string' ? d.post.trim() : '';
  if (post) { var nmo = { id: uid('mo'), authorId: char.id, content: post.slice(0, 500), images: [], ts: now, likes: [], comments: [], seen: {} }; byId[nmo.id] = nmo; changed[nmo.id] = true; }
  (Array.isArray(d.likes) ? d.likes : []).forEach(function (id) {
    var m = byId[id]; if (!m || ids.indexOf(id) === -1 || m.authorId === char.id) return;
    m.likes = m.likes || []; if (m.likes.indexOf(char.id) === -1) { m.likes.push(char.id); changed[id] = true; }
  });
  (Array.isArray(d.comments) ? d.comments : []).slice(0, 4).forEach(function (c, i) {
    if (!c) return; var m = byId[c.id], txt = typeof c.text === 'string' ? c.text.trim() : '';
    if (!m || ids.indexOf(c.id) === -1 || !txt) return;
    var rt = c.reply ? names[String(c.reply).trim()] : null; if (rt === char.id) rt = null;
    m.comments = m.comments || []; m.comments.push({ id: uid('mc'), authorId: char.id, text: txt.slice(0, 200), ts: now + i, replyTo: rt || undefined }); changed[c.id] = true;
  });
  ids.forEach(function (id) { var m = byId[id]; if (!m) return; m.seen = m.seen || {}; m.seen[char.id] = (m.comments || []).length; changed[id] = true; });
  var keys = Object.keys(changed); for (var i = 0; i < keys.length; i++) await dbPut('moments', byId[keys[i]]);
  updateMomentsDot();
  if ($('s-moments').classList.contains('active')) renderMoments();
}
mountTabs();

$('b-newchar').onclick = async function () {
  var c = { id: uid('chat'), name: '新角色', realName: '新角色', persona: '', userNickname: '', userPersona: '', avatar: null, userAvatar: null,
    worldBookIds: [], contextLimit: null, autoMemory: { enabled: false, interval: 20 }, lastSummaryTs: 0 };
  await dbPut('characters', c);
  editChar(c.id);
};

/* ---------- 聊天 ---------- */
var PAGE = 60, oldest = null;
var rounds = {}; /* 每个角色当前这一轮回复的状态 */

async function openChat(cid) {
  cur = chars.find(function (c) { return c.id === cid; }) || await dbGet('characters', cid);
  refreshTitle(); if (selMode) exitSelect(); setQuote(null); $('input').placeholder = cur.offlineMode ? '写下你的动作或对白…' : '说点什么…';
  clearUnread(cid);
  var bn = document.getElementById('msg-banner'); if (bn) bn.remove();   /* 进了聊天，顶部的新消息通知条就收起来 */
  var page = filterPending(cid, await pageMessages(cid, null, PAGE));
  applyChatLook();
  trGen++;
  $('msgs').innerHTML = ''; oldest = null; lastShownTs = 0;
  renderPage(page, false);
  go('s-chat');
  requestAnimationFrame(function () { scrollBottom(); setTimeout(scrollBottom, 80); });   /* 页面刚显示出来时再确认一次到底 */
  scrollBottom();
}
/* 滚到底；之后 6 秒内图片(表情包)加载撑高了，也会自动再滚到底，避免被底栏挡住 */
var pinUntil = 0;
function scrollBottom() { var m = $('msgs'); m.scrollTop = m.scrollHeight; pinUntil = Date.now() + 6000; }
function pinScroll() { if (Date.now() < pinUntil) { var m = $('msgs'); m.scrollTop = m.scrollHeight; } }
/* 图片/表情包加载完撑高后：如果它是最后一条（或还在「贴底」时间内），无动画再滚到底，避免沉在输入栏下面 */
function settleLast(img, b) {
  var go = function () { var m = $('msgs'), row = b.closest ? b.closest('.row') : null; if (Date.now() < pinUntil || (row && row === m.lastElementChild)) m.scrollTop = m.scrollHeight; };
  img.addEventListener('load', function () { go(); requestAnimationFrame(go); setTimeout(go, 120); });
}
['touchstart', 'wheel', 'mousedown'].forEach(function (ev) { $('msgs').addEventListener(ev, function () { pinUntil = 0; }, { passive: true }); });

/* ---------- 自动翻译（不走你的 AI 接口；用浏览器自带翻译 / 免费公共翻译接口） ---------- */
var TR_LANGS = [['zh-CN', '中文'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어'], ['fr', 'Français'], ['es', 'Español'], ['de', 'Deutsch'], ['ru', 'Русский'], ['pt', 'Português'], ['it', 'Italiano'], ['vi', 'Tiếng Việt'], ['id', 'Bahasa Indonesia'], ['th', 'ไทย'], ['ar', 'العربية']];
function trScript(code) { return { 'zh-CN': 'zh', ja: 'ja', ko: 'ko', ru: 'ru', ar: 'ar', th: 'th' }[code] || 'latin'; }
var RE_LATIN_WORD = /[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]{2,}/;
function scriptCounts(text) {
  var t = String(text || '').replace(/https?:\/\/\S+/g, ' '), c = { zh: 0, kana: 0, ko: 0, ru: 0, ar: 0, th: 0, latin: 0, hasLatinWord: RE_LATIN_WORD.test(t) };
  for (var i = 0; i < t.length; i++) {
    var x = t.charCodeAt(i);
    if (x >= 0x4E00 && x <= 0x9FFF) c.zh++;
    else if ((x >= 0x3040 && x <= 0x30FF) || (x >= 0x31F0 && x <= 0x31FF)) c.kana++;
    else if ((x >= 0xAC00 && x <= 0xD7AF) || (x >= 0x1100 && x <= 0x11FF) || (x >= 0x3130 && x <= 0x318F)) c.ko++;
    else if (x >= 0x400 && x <= 0x4FF) c.ru++;
    else if (x >= 0x600 && x <= 0x6FF) c.ar++;
    else if (x >= 0xE00 && x <= 0xE7F) c.th++;
    else if ((x >= 65 && x <= 90) || (x >= 97 && x <= 122) || (x >= 0xC0 && x <= 0x24F) || (x >= 0x1E00 && x <= 0x1EFF)) c.latin++;
  }
  return c;
}
function detectScript(text) {
  var t = String(text || '').replace(/https?:\/\/\S+/g, ' '), c = scriptCounts(t);
  if (c.kana > 0 && c.kana + c.zh > c.latin * 0.5) return 'ja';
  var best = '', n = 0; ['zh', 'ko', 'ru', 'ar', 'th', 'latin'].forEach(function (k) { if (c[k] > n) { n = c[k]; best = k; } });
  return n >= 2 || (n >= 1 && t.trim().length <= 6) ? best : '';
}
function hasScript(c, sc) {
  if (sc === 'ja') return c.kana > 0 || c.zh > 0;
  if (sc === 'latin') return c.hasLatinWord;
  return (c[sc] || 0) > 0;
}
function needTranslate(text, cfg) {
  var c = scriptCounts(text), toSc = trScript(cfg.to);
  if (cfg.from && cfg.from !== 'auto') {
    if (cfg.from === cfg.to) return false;
    return hasScript(c, trScript(cfg.from));
  }
  /* 自动识别：只要句子里包含任何与目标语言不同文字体系的内容（哪怕只混了 1 个外语词或 1 句中文），都放行翻译 */
  if (toSc === 'zh') return c.kana > 0 || c.ko > 0 || c.ru > 0 || c.ar > 0 || c.th > 0 || c.hasLatinWord;
  if (toSc === 'ja') return (c.zh > 0 && c.kana === 0) || c.ko > 0 || c.ru > 0 || c.ar > 0 || c.th > 0 || c.hasLatinWord;
  if (toSc === 'latin') return c.zh > 0 || c.kana > 0 || c.ko > 0 || c.ru > 0 || c.ar > 0 || c.th > 0;
  return c.zh > 0 || c.kana > 0 || c.hasLatinWord || ['ko', 'ru', 'ar', 'th'].some(function (k) { return k !== toSc && c[k] > 0; });
}
var TR_DEFAULT_EMAIL = '';   /* 可选：直接填你的有效邮箱，或在「聊天设置 → 自动翻译」里填写，可将 MyMemory 免费额度提到 5 万字符/天 */
var trProvider = 0, trCache = {}, trMade = {}, trBrowserBad = false, trBrowserSkip = {}, trCooldown = {}, trGen = 0;
function trEmailVal() {
  var v = String((typeof settings !== 'undefined' && settings && settings.trEmail) || TR_DEFAULT_EMAIL || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : '';
}
function trUtf8Len(s) {
  s = String(s || '');
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
  return unescape(encodeURIComponent(s)).length;
}
function trErrMsg(e) {
  var m = String((e && e.message) || e || '');
  if (e && e.name === 'AbortError') return '连接超时';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return '网络无法连接';
  if (/HTTP 429/i.test(m)) return '请求过多(429)';
  if (/MYMEMORY WARNING/i.test(m)) return '今日额度已用完';
  if (/QUERY LENGTH LIMIT/i.test(m)) return '单段超长';
  if (/PLEASE SELECT TWO DISTINCT/i.test(m)) return '源/目标语言相同';
  return m || '请求失败';
}
function trFetch(url, ms) {
  var ctl = ('AbortController' in window) ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 7000);
  return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) { clearTimeout(to); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }, function (e) { clearTimeout(to); throw e; });
}
var TR_PROVIDERS = [
  { name: '浏览器自带', skipErr: true, run: async function (q, sl, tl) {
    if (!('Translator' in self) || trBrowserBad) throw new Error('不支持');
    if (!sl || sl === 'auto' || sl.toLowerCase() === tl.toLowerCase()) throw new Error('语言对不支持');
    function lim(p, ms) { return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('超时')); }, ms); })]); }   /* 有的浏览器这个接口会一直不返回，必须设超时 */
    var key = sl + '>' + tl, tr = trMade[key];
    if (trBrowserSkip[key]) throw new Error('语言包未就绪');
    if (!tr) {
      var av;
      try { av = await lim(Translator.availability({ sourceLanguage: sl, targetLanguage: tl }), 2500); }
      catch (e0) { trBrowserBad = true; throw e0; }
      if (av !== 'available') { trBrowserSkip[key] = true; throw new Error('语言包未就绪'); }
      try { tr = trMade[key] = await lim(Translator.create({ sourceLanguage: sl, targetLanguage: tl }), 4000); }
      catch (e1) { trBrowserSkip[key] = true; throw e1; }
    }
    try { return await lim(tr.translate(q), 6000); }
    catch (e2) { trBrowserBad = true; throw e2; }
  } },
  { name: 'Google', coolMs: 180000, run: async function (q, sl, tl) {
    var j = await trFetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=' + encodeURIComponent(sl) + '&tl=' + encodeURIComponent(tl) + '&dt=t&q=' + encodeURIComponent(q), 7000);
    var out = (j[0] || []).map(function (x) { return x[0] || ''; }).join('');
    if (!out) throw new Error('返回为空'); return out;
  } },
  { name: 'MyMemory', maxBytes: 450, coolMs: 120000, run: async function (q, sl, tl) {
    if (!sl || sl === 'auto') throw new Error('不支持自动检测语言');
    if (sl.toLowerCase() === tl.toLowerCase()) throw new Error('源/目标语言相同');
    var de = trEmailVal();
    var url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(q) + '&langpair=' + encodeURIComponent(sl + '|' + tl) + (de ? '&de=' + encodeURIComponent(de) : '');
    var j = await trFetch(url, 8000);
    if (j && j.responseStatus && Number(j.responseStatus) !== 200) throw new Error(trErrMsg(j.responseDetails || ('HTTP ' + j.responseStatus)));
    var out = j && j.responseData && j.responseData.translatedText;
    if (!out || /MYMEMORY WARNING|INVALID|QUERY LENGTH LIMIT|PLEASE SELECT TWO DISTINCT/i.test(out)) throw new Error(trErrMsg(out || '额度或语言不支持'));
    return out;
  } }
];
/* 把长文切成每段不超过上限的小块（按换行/句号切）；传 maxBytes 时按 UTF-8 字节切分（适配 MyMemory 500 字节上限） */
function trChunks(text, maxBytes) {
  var parts = String(text).split(/(?<=[\n。！？!?.])/), out = [], cur = '';
  function over(s) { return maxBytes ? trUtf8Len(s) > maxBytes : s.length > 450; }
  function pushHard(s) {
    var buf = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (buf && over(buf + ch)) { out.push(buf); buf = ''; }
      buf += ch;
    }
    return buf;
  }
  parts.forEach(function (p) {
    if (cur && over(cur + p)) { out.push(cur); cur = ''; }
    cur += p;
    if (over(cur)) cur = pushHard(cur);
  });
  if (cur) out.push(cur);
  return out;
}
async function freeTranslate(text, from, to, opts) {
  opts = opts || {};
  var key = (from || 'auto') + '|' + to + '|' + text; if (trCache[key]) return trCache[key];
  var sl = from && from !== 'auto' ? from : ({ zh: 'zh-CN', ja: 'ja', ko: 'ko', ru: 'ru', ar: 'ar', th: 'th', latin: 'en' }[detectScript(text)] || 'auto');
  var now = Date.now(), order = [], cooled = [], errs = [];
  for (var k = 0; k < TR_PROVIDERS.length; k++) {
    var idx = (trProvider + k) % TR_PROVIDERS.length;
    if (!opts.force && trCooldown[idx] && now < trCooldown[idx]) cooled.push(idx);
    else order.push(idx);
  }
  if (!order.length) order = cooled;   /* 全都在冷却中时仍兜底试一遍，避免彻底罢工 */
  for (var i = 0; i < order.length; i++) {
    var pi = order[i], prov = TR_PROVIDERS[pi];
    try {
      var chunks = trChunks(text, prov.maxBytes || 0), outs = [];
      for (var c = 0; c < chunks.length; c++) {
        if (c > 0 && pi > 0) await sleep(400);
        var csl = pi === 1 ? (from && from !== 'auto' ? sl : 'auto') : sl;
        var o1 = await prov.run(chunks[c], csl, to);
        if (/\n$/.test(chunks[c]) && !/\n$/.test(o1)) o1 += '\n';
        outs.push(o1);
      }
      trProvider = pi; delete trCooldown[pi];
      var res = outs.join('').trim(); if (!res) throw new Error('返回为空');
      return (trCache[key] = res);
    } catch (e) {
      var em = trErrMsg(e);
      if (prov.coolMs && /超时|无法连接|429|额度/.test(em)) trCooldown[pi] = Date.now() + prov.coolMs;
      if (!prov.skipErr) errs.push(prov.name + ':' + em);
    }
  }
  throw new Error(errs.length ? errs.join(' / ') : '翻译服务不可用');
}
/* 多语混写翻译：
 * ① 翻成中文且句中混有中文 + 外语（不含假名）时：把每段外语（英/法/德/西/越等拉丁语系、韩、俄、阿、泰）单独拆出来翻成中文，中文原样保留；
 *    如果含日文假名（日语大量共用汉字），整句交给日语→中文翻译更自然。
 * ② 翻成其它语言（如中文/混写 → 英/日/韩/法…）时：如果句中含中文且不含假名，强制用 zh-CN 作为源语言整句翻译，避免混入外语后被误判成目标语言而跳过。 */
var RE_FOREIGN_SEG = /([A-Za-z\u00C0-\u024F\u1E00-\u1EFF][A-Za-z\u00C0-\u024F\u1E00-\u1EFF0-9 ,.'’!?;:"“”\-]*|[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F][\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F0-9 ,.!?~\-]*|[\u0400-\u04FF][\u0400-\u04FF0-9 ,.!?\-]*|[\u0600-\u06FF][\u0600-\u06FF0-9 ,.!?،؟\-]*|[\u0E00-\u0E7F][\u0E00-\u0E7F0-9 ,.!?\-]*)/;
async function trMixed(text, cfg, force) {
  var src = String(text || ''), c = scriptCounts(src), toSc = trScript(cfg.to), opts = force ? { force: true } : undefined;
  if (toSc === 'zh') {
    if (c.kana > 0) return freeTranslate(src, (cfg.from && cfg.from !== 'auto') ? cfg.from : 'ja', cfg.to, opts);
    var hasForeign = c.hasLatinWord || c.ko > 0 || c.ru > 0 || c.ar > 0 || c.th > 0;
    if (c.zh > 0 && hasForeign) {
      var parts = src.split(RE_FOREIGN_SEG), out = '', segSent = 0;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (i % 2 === 1 && p) {
          var pc = scriptCounts(p), tail = (p.match(/\s*$/) || [''])[0], body = p.trim();
          var segFrom = null;
          if (pc.ko > 0) segFrom = 'ko';
          else if (pc.ru > 0) segFrom = 'ru';
          else if (pc.ar > 0) segFrom = 'ar';
          else if (pc.th > 0) segFrom = 'th';
          else if (pc.hasLatinWord) segFrom = (cfg.from && cfg.from !== 'auto' && trScript(cfg.from) === 'latin') ? cfg.from : 'auto';
          if (segFrom && body) { if (segSent++ > 0) await sleep(400); out += (await freeTranslate(body, segFrom, cfg.to, opts)) + tail; }
          else out += p;
        } else out += p;
      }
      return out;
    }
    return freeTranslate(src, cfg.from, cfg.to, opts);
  }
  var fromLang = cfg.from;
  if ((!fromLang || fromLang === 'auto') && c.zh > 0 && c.kana === 0) fromLang = 'zh-CN';
  return freeTranslate(src, fromLang, cfg.to, opts);
}
var trChain = Promise.resolve();
function queueTranslate(m, host, foot, cfg) {
  var gen = trGen;
  trChain = trChain.then(function () {
    if (gen !== trGen || (host && host.isConnected === false)) return;
    return translateMsg(m, host, foot, cfg);
  }).then(function () { if (gen === trGen) return sleep(800); });
}
function trSame(a, b) { var n = function (x) { return String(x || '').replace(/[\s\u3000，。,.!！?？、…~～"“”'‘’《》「」『』（）()\-—:：;；]/g, '').toLowerCase(); }; return n(a) === n(b); }
function trSourceText(m) {
  return (m && m.type === 'voice' && m.role === 'assistant') ? stripVoiceTags(m.content) : String((m && m.content) || '');
}
async function translateMsg(m, host, foot, cfg, el, force) {
  var src = trSourceText(m);
  try {
    var res = await trMixed(src, cfg, force);
    if (trSame(res, src)) {   /* 译文和原文一样：不显示，也记下来别再翻（v:3 以后的记录才算数，旧版本误记的会重新翻一次） */
      if (el) el.remove();
      try { var f0 = await dbGet('messages', m.id); if (f0 && f0.content === m.content) { f0.meta = f0.meta || {}; f0.meta.tr = { to: cfg.to, src: src, text: res, same: true, v: 3 }; await dbPut('messages', f0); m.meta = f0.meta; } } catch (e0) {}
      return;
    }
    if (!el) { el = h('div', { class: 'trans' }); host.insertBefore(el, foot && foot.parentNode === host ? foot : null); }
    el.className = 'trans'; el.textContent = res; el.onclick = null;
    var fresh = await dbGet('messages', m.id);
    if (fresh && fresh.content === m.content) { fresh.meta = fresh.meta || {}; fresh.meta.tr = { to: cfg.to, src: src, text: res, v: 3 }; await dbPut('messages', fresh); m.meta = fresh.meta; }
    pinScroll();
  } catch (e) {
    if (typeof console !== 'undefined' && console.warn) console.warn('[自动翻译失败]', e);
    if (!el) { el = h('div', { class: 'trans err' }); host.insertBefore(el, foot && foot.parentNode === host ? foot : null); }
    var reason = String((e && e.message) || '').slice(0, 48);
    el.className = 'trans err'; el.textContent = '翻译失败' + (reason ? '（' + reason + '）' : '') + '，点这里重试';
    el.onclick = function (ev) { ev.stopPropagation(); trCooldown = {}; el.className = 'trans loading'; el.textContent = '翻译中…'; el.onclick = null; translateMsg(m, host, foot, cfg, el, true); };
  }
}
function effectiveTrCfg(m, cfg) {
  if (!cfg || !cfg.on) return null;
  if (m.role === 'assistant') return cfg;
  if (m.role === 'user' && cfg.me) {
    var meTo = (cfg.meTo && cfg.meTo !== 'same') ? cfg.meTo : cfg.to;
    return { on: true, from: 'auto', to: meTo };
  }
  return null;
}
/* 译文放进气泡内部、时间戳上面；原文先显示，译完再追加（气泡变长），不挡原文 */
function addTrans(m, b, foot) {
  var ecfg = effectiveTrCfg(m, cur && cur.translate); if (!ecfg) return;
  var t = m.type || 'text'; if (!(t === 'text' || t === 'offline' || (t === 'voice' && m.content)) || !m.content) return;
  var src = trSourceText(m); if (!src) return;
  var tr = m.meta && m.meta.tr;
  if (tr && tr.same && tr.v !== 3) tr = null;   /* 旧版本把「没翻出来」永久记成了「不用翻」，这里作废重翻 */
  if (tr && tr.to === ecfg.to && (tr.src === src || tr.src === m.content)) { if (tr.same || trSame(tr.text, src)) return; b.insertBefore(h('div', { class: 'trans', text: tr.text }), foot || null); return; }
  if (!needTranslate(src, ecfg)) return;
  queueTranslate(m, b, foot, ecfg);
}

function msgNode(m) {
  if (m.hidden || m.type === 'system') return null;
  if (m.type === 'pat') return h('div', { class: 'sysline', 'data-id': m.id, text: (m.meta && m.meta.show) || m.content });
  if (m.type === 'recalled') {
    var rl = h('div', { class: 'sysline recalled-line', text: (m.role === 'user' ? '你' : cur.name) + '撤回了一条消息' });
    var ot = m.meta && m.meta.orig && m.meta.orig.text;
    if (m.role === 'user' && ot) rl.appendChild(h('button', { type: 'button', text: '重新编辑', onclick: function () { $('input').value = ot; $('input').focus(); } }));
    return rl;
  }
  var me = m.role === 'user', t = m.type || 'text', meta = m.meta || {}, b;
  if (t === 'sticker') {
    b = h('div', { class: 'bubble sticker' });
    var img = h('img', { src: m.content, alt: meta.meaning || '表情包' });
    settleLast(img, b);
    img.onerror = function () { b.innerHTML = ''; b.appendChild(h('div', { class: 'alt', text: '[表情包] ' + (meta.meaning || '') })); pinScroll(); };
    b.appendChild(img);
  } else if (t === 'voice' && !meta.audio && m.role === 'assistant') {
    b = h('div', { class: 'bubble vmsg' });
    var tb = h('button', { type: 'button', class: 'vplay', text: '▶', 'aria-label': '播放语音' });
    b.addEventListener('click', function (e) { e.stopPropagation(); if (selMode || Date.now() - lastLP < 700) return; speakVoice(tb, m.content, b, meta.instructions); });
    b.appendChild(h('div', { class: 'vrow' }, tb, h('span', { class: 'vbar' }, h('i'), h('i'), h('i'), h('i'), h('i'), h('i'), h('i'), h('i'), h('i'), h('i')), h('span', { class: 'vdur', text: fmtDur(meta.duration || estSpeakSecs(m.content)) })));
    b.appendChild(h('div', { class: 'vtext', text: stripVoiceTags(m.content) }));
  } else if (t === 'voice' && meta.audio) {
    b = h('div', { class: 'bubble vmsg' });
    var pb = h('button', { type: 'button', class: 'vplay', text: '▶', 'aria-label': '播放语音' });
    pb.addEventListener('click', function (e) { e.stopPropagation(); toggleVoice(pb, meta.audio); });
    b.appendChild(h('div', { class: 'vrow' }, pb, h('span', { class: 'vbar' }, h('i'), h('i'), h('i'), h('i'), h('i'), h('i'), h('i'), h('i'), h('i'), h('i')), h('span', { class: 'vdur', text: fmtDur(meta.duration) })));
    if (m.content) b.appendChild(h('div', { class: 'vtext', text: m.content }));
    else b.appendChild(h('div', { class: 'vtext vpend', text: (settings.voiceSend || 'audio') === 'text' ? (sttReady() ? '（正在转文字…）' : '（未配置 STT 转文字）') : '（AI 回复时会写出文字）' }));
  } else if (t === 'voice' && !meta.audio && m.role === 'user') {
    b = h('div', { class: 'bubble vmsg expired' });
    b.appendChild(h('div', { class: 'vtext vpend', text: '[语音 ' + fmtDur(meta.duration) + ' · 音频已过期清理]' }));
    if (m.content) b.appendChild(h('div', { class: 'vtext', text: m.content }));
  } else if (t === 'image') {
    b = h('div', { class: 'bubble image' });
    if (!m.content || meta.omitted === 'image') {
      b.appendChild(h('div', { class: 'alt', text: '[图片已过期清理]' }));
    } else {
      var pic = h('img', { src: m.content, alt: '图片' });
      settleLast(pic, b);
      pic.onerror = function () { b.innerHTML = ''; b.appendChild(h('div', { class: 'alt', text: '[图片读取失败]' })); };
      pic.addEventListener('click', function () { if (Date.now() - lastLP > 700 && !selMode) openLightbox(m.content); });
      b.appendChild(pic);
    }
  } else if (t === 'transfer') {
    b = h('div', { class: 'bubble transfer' + (meta.status && meta.status !== 'pending' ? ' done' : ''), onclick: function () { onTransferTap(m); } }, h('b', { text: '¥ ' + (meta.amount != null ? Number(meta.amount).toFixed(2) : '') }), h('span', { text: meta.note || '转账' }), h('small', { text: transferLabel(m) }));
  } else {
    b = h('div', { class: 'bubble' + (t === 'voice' ? ' voice' : '') + (t === 'offline' ? ' offline' : '') });
    if (meta.quote && typeof meta.quote === 'object' && (meta.quote.content || meta.quote.text))
      b.appendChild(h('div', { class: 'quote', text: String(meta.quote.content || meta.quote.text) }));
    var dispText = m.content;
    if (!me && settings.autoStripFormat !== false && dispText) {
      var cleanedDisp = stripExtraFormat(extractThought(extractStatus(extractMoments(dispText).reply).reply).reply);
      if (cleanedDisp) dispText = cleanedDisp;
    }
    b.appendChild(document.createTextNode(dispText));
  }
  var row = h('div', { class: 'row' + (me ? ' me' : ''), 'data-id': m.id });
  bindLongPress(b, function () { if (!selMode) messageMenu(m, b); });
  if (!me) { var av0 = avatarNode(cur.avatar, cur.name); av0.style.cursor = 'pointer'; av0.title = '查看心声'; av0.addEventListener('click', function (e) { e.stopPropagation(); showThoughtCloud(av0); }); row.appendChild(av0); }
  else { var avMe = avatarNode(cur.userAvatar, cur.userNickname || '我'); if (!cur.userAvatar) avMe.classList.add('me-av'); row.appendChild(avMe); }   /* 没设置头像就显示一个字母/「我」头像 */
  var wrap = h('div', { class: 'bwrap' + (t === 'offline' ? ' wide' : '') }, b), edTxt = meta.edited ? '已编辑' : '';
  var showT = settings.showTime !== false, ftxt = (showT ? hm(m.ts) : '') + (showT && edTxt ? ' · ' : '') + edTxt;
  var foot = ftxt ? h('div', { class: 'bfoot', text: ftxt }) : null;
  if (foot) wrap.appendChild(foot);
  addTrans(m, b, null);
  row.appendChild(wrap);
  return row;
}

var lastShownTs = 0;
function hm(ts) { var d = new Date(ts); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
function renderPage(page, prepend) {
  var box = $('msgs'), frag = document.createDocumentFragment(), prevTs = prepend ? 0 : lastShownTs;
  page.forEach(function (m) {
    var n = msgNode(m);
    if (n) {
      if (m.ts - prevTs > 10 * 60 * 1000) frag.appendChild(h('div', { class: 'sysline', text: fmtTime(m.ts).replace(/:\d\d$/, '') }));
      frag.appendChild(n); prevTs = m.ts;
    }
  });
  if (page.length && (!oldest || prepend)) oldest = { ts: page[0].ts, id: page[0].id };
  var old = box.querySelector('.more'); if (old) old.remove();
  if (prepend) {
    var h0 = box.scrollHeight; box.insertBefore(frag, box.firstChild); box.scrollTop += box.scrollHeight - h0;
  } else { box.appendChild(frag); if (page.length) lastShownTs = page[page.length - 1].ts; }
  if (page.length >= PAGE) box.insertBefore(h('button', { class: 'more', text: '加载更早的消息', onclick: loadMore }), box.firstChild);
}
async function loadMore() {
  pinUntil = 0;
  var page = await pageMessages(cur.id, oldest, PAGE);
  renderPage(page, true);
}
function filterPending(cid, list) {
  var p = rounds[cid] && rounds[cid].pending;
  return p && p.size ? list.filter(function (m) { return !p.has(m.id); }) : list;
}
async function reloadChat() {
  trGen++;
  $('msgs').innerHTML = ''; oldest = null; lastShownTs = 0;
  renderPage(filterPending(cur.id, await pageMessages(cur.id, null, PAGE)), false); scrollBottom();
}

var lastLP = 0;   /* 最近一次长按的时间，用来避免长按后又触发点击 */
function bindLongPress(el, fn) {
  var tm = null, sx = 0, sy = 0;
  function clear() { if (tm) { clearTimeout(tm); tm = null; } }
  el.addEventListener('touchstart', function (e) { var t = e.touches[0]; sx = t.clientX; sy = t.clientY; clear(); tm = setTimeout(function () { tm = null; if (navigator.vibrate) try { navigator.vibrate(12); } catch (x) {} lastLP = Date.now(); try { getSelection().removeAllRanges(); } catch (x) {} fn(); }, 480); }, { passive: true });
  el.addEventListener('touchmove', function (e) { var t = e.touches[0]; if (Math.abs(t.clientX - sx) > 8 || Math.abs(t.clientY - sy) > 8) clear(); }, { passive: true });
  el.addEventListener('touchend', clear); el.addEventListener('touchcancel', clear);
  el.addEventListener('contextmenu', function (e) { e.preventDefault(); clear(); lastLP = Date.now(); try { getSelection().removeAllRanges(); } catch (x) {} fn(); });
}
/* 引用 */
var quoting = null;
function setQuote(q) {
  quoting = q; $('quote-bar').hidden = !q;
  if (q) { $('quote-text').textContent = q.content.slice(0, 80); $('input').focus(); }
}
$('quote-x').onclick = function () { setQuote(null); };
/* 多选 */
var selMode = false, selected = {};
function enterSelect(first) { selMode = true; selected = {}; $('s-chat').classList.add('selecting'); $('selbar').hidden = false; $('composer').hidden = true; if (first) toggleSel(first); else updSel(); }
function exitSelect() {
  selMode = false; selected = {}; $('s-chat').classList.remove('selecting'); $('selbar').hidden = true; $('composer').hidden = false;
  $('msgs').querySelectorAll('.row.sel').forEach(function (r) { r.classList.remove('sel'); });
}
function updSel() { $('sel-n').textContent = '已选 ' + Object.keys(selected).length + ' 条'; }
function toggleSel(id) {
  var row = $('msgs').querySelector('.row[data-id="' + id + '"]'); if (!row) return;
  if (selected[id]) { delete selected[id]; row.classList.remove('sel'); } else { selected[id] = true; row.classList.add('sel'); }
  updSel();
}
$('msgs').addEventListener('click', function (e) {
  if (!selMode) return;
  var row = e.target.closest && e.target.closest('.row[data-id]'); if (!row) return;
  e.stopPropagation(); e.preventDefault(); toggleSel(row.getAttribute('data-id'));
}, true);
$('sel-cancel').onclick = exitSelect;
async function selectedMsgs() {   /* 只按 id 取选中的几条（一个事务），不再把整段聊天记录读出来 */
  var ids = Object.keys(selected);
  var out = await new Promise(function (res, rej) {
    var tx = db.transaction('messages'), os = tx.objectStore('messages'), got = [];
    ids.forEach(function (id) { os.get(id).onsuccess = function (e) { if (e.target.result) got.push(e.target.result); }; });
    tx.oncomplete = function () { res(got); }; tx.onerror = tx.onabort = function () { rej(tx.error); };
  });
  return out.sort(function (a, b) { return a.ts - b.ts; });
}
$('sel-copy').onclick = async function () {
  var ms = await selectedMsgs(); if (!ms.length) { toast('还没选消息'); return; }
  var t = ms.map(function (m) { return (m.role === 'user' ? '我' : cur.name) + '：' + plainText(m); }).join('\n');
  (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('已复制 ' + ms.length + ' 条'); exitSelect(); }, function () { toast('复制失败'); });
};
$('sel-del').onclick = function () {
  var n = Object.keys(selected).length; if (!n) { toast('还没选消息'); return; }
  confirmSheet('删除选中的 ' + n + ' 条消息？', '删除', async function () {
    var dm = await selectedMsgs();
    exitSelect();                                        /* 先把多选栏收掉，界面立刻有反应 */
    dm.forEach(function (m) { var row = $('msgs').querySelector('.row[data-id="' + m.id + '"]'); if (row) row.remove(); });
    await deleteMessages(dm); reloadChat();
  }, true);
};

function plainText(m) { return m.type === 'image' ? msgToText(m) : (m.content || msgToText(m)); }
function editable(m) { return !m.type || m.type === 'text' || m.type === 'voice' || m.type === 'offline'; }
function editMessage(m) {
  textSheet('编辑消息（角色会按新内容理解，也会知道你改过）', m.content, [{ text: '保存', cls: 'primary', fn: async function (v) {
    if (v === m.content) return;
    m.meta = m.meta || {}; if (!m.meta.edited) m.meta.edited = { from: m.content, at: Date.now() }; else m.meta.edited.at = Date.now();   /* 只记最初的原文 */
    m.content = v; await dbPut('messages', m); reloadChat();
  } }, { text: '取消' }]);
}
/* 描述一条消息给模型看（删除/撤回时用）：去掉方括号包装，截短 */
function msgBrief(m, n) { return (msgToTextBase(m).replace(/\n/g, ' ').trim() || '（空）').slice(0, n || 40); }
/* 撤回自己的消息：气泡变成「你撤回了一条消息」，但角色下次回复时能看到撤回了什么 */
async function recallMessage(m) {
  var brief = msgToTextBase(m).replace(/\n/g, ' ').slice(0, 200), isText = !m.type || m.type === 'text' || m.type === 'offline';
  m.meta = { orig: { type: m.type || 'text', text: isText ? m.content : '', desc: brief } };
  m.type = 'recalled'; m.content = '';
  await dbPut('messages', m); reloadChat();
}
/* 删除消息：真的删掉，但留一条看不见的记录，让角色知道你删了什么 */
async function deleteMessages(list) {
  var real = list.filter(function (m) { return isRealMsg(m) && m.type !== 'recalled'; });
  var rec = null;
  if (real.length) {
    var parts = real.slice(0, 6).map(function (m) { return (m.role === 'user' ? '用户发的「' : '你发的「') + msgBrief(m, 40) + '」'; });
    rec = { id: uid(cur.id), characterId: cur.id, role: 'user', type: 'system', content: '[用户删除了 ' + real.length + ' 条消息：' + parts.join('；') + (real.length > 6 ? '…等' : '') + '。这些消息已从聊天里消失，但你知道它们的内容。]', ts: Date.now() };
  }
  dbDirty = true;
  await new Promise(function (res, rej) {   /* 全部删除 + 那条隐藏记录，一个事务搞定 */
    var tx = db.transaction('messages', 'readwrite'), os = tx.objectStore('messages');
    list.forEach(function (m) { os.delete(m.id); });
    if (rec) os.put(rec);
    tx.oncomplete = res; tx.onerror = tx.onabort = function () { rej(tx.error); };
  });
}
$('sel-edit').onclick = async function () {
  var ids = Object.keys(selected); if (ids.length !== 1) { toast('编辑只能选一条消息'); return; }
  var m = (await selectedMsgs())[0]; if (!m || !editable(m)) { toast('这种消息不能编辑'); return; }
  exitSelect(); editMessage(m);
};
function messageMenu(m, anchor) {
  var items = [['引用', function () { setQuote({ id: m.id, content: String(plainText(m)), name: m.role === 'user' ? '我' : cur.name }); }],
    ['选择', function () { enterSelect(m.id); }]];
  if (editable(m)) items.push(['编辑', function () { editMessage(m); }]);
  if (m.role === 'user' && m.type !== 'recalled') items.push(['撤回', function () { recallMessage(m); }]);
  items.push(['复制', function () { (navigator.clipboard ? navigator.clipboard.writeText(plainText(m)) : Promise.reject()).then(function () { toast('已复制'); }, function () { toast('复制失败'); }); }]);
  items.push(['删除', async function () { await deleteMessages([m]); reloadChat(); }]);
  if (anchor) showMsgPop(items, anchor); else menuSheet('', items);
}

function isTyping(cid) { var r = rounds[cid]; return !!(r && r.active); }
function refreshTitle() {
  if (!cur) return;
  var name = $('chat-name'), status = $('chat-status');
  name.textContent = cur.name + (cur.offlineMode ? ' · 线下' : '');
  var s = cur.status || { type: 'online', text: '在线' };
  status.textContent = s.text || '在线';
  status.setAttribute('data-status', s.type || 'online');
  if (isTyping(cur.id)) {
    name.className = 'typing-title';
    name.innerHTML = '对方正在输入中<i>.</i><i>.</i><i>.</i>';
  } else {
    name.className = '';
    name.textContent = cur.name + (cur.offlineMode ? ' · 线下' : '');
  }
}
function appendMsgNode(node) { $('msgs').appendChild(node); }

$('input').addEventListener('input', function () { this.style.height = 'auto'; this.style.height = Math.min(this.scrollHeight, 120) + 'px'; });
$('composer').addEventListener('submit', async function (e) {
  e.preventDefault();
  var v = $('input').value.trim(); if (!v) return;
  $('input').value = ''; $('input').style.height = 'auto';
  var m = { id: uid(cur.id), characterId: cur.id, role: 'user', type: cur.offlineMode ? 'offline' : 'text', content: v, ts: Date.now() };
  if (quoting) { m.meta = { quote: { content: quoting.content, name: quoting.name } }; setQuote(null); }
  await dbPut('messages', m);
  var n = msgNode(m); if (lastShownTs && m.ts - lastShownTs > 600000) appendMsgNode(h('div', { class: 'sysline', text: fmtTime(m.ts).replace(/:\d\d$/, '') }));
  if (n) appendMsgNode(n); lastShownTs = m.ts; scrollBottom();
  setTimeout(scrollBottom, 120); setTimeout(scrollBottom, 380);   /* 键盘/布局变化后再滚一次 */
});
$('b-wait').onclick = function () { generateReply(); };
/* 安卓 WebView：没挂在页面上的 <input type=file> 点了不一定能弹出选择器，选完事件也可能丢。统一在 click 时临时挂到页面上 */
(function () {
  var oc = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    var el = this;
    if (el.type === 'file' && !el.isConnected && document.body) {
      el.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      document.body.appendChild(el);
      var rm = function () { setTimeout(function () { if (el.parentNode) el.remove(); }, 400); };
      el.addEventListener('change', rm); el.addEventListener('cancel', rm);
      setTimeout(function () { if (el.parentNode) el.remove(); }, 600000);
    }
    return oc.apply(this, arguments);
  };
})();
/* 聊天背景锁高：键盘弹出时页面变矮，背景高度固定为「没有键盘时的整屏高度」、贴顶不动，只是下半截被键盘盖住，不会跟着压缩/上移 */
(function () {
  var maxH = 0, lastW = window.innerWidth;
  function lock() {
    var w = window.innerWidth, h = Math.max(window.innerHeight, (window.visualViewport && window.visualViewport.height) || 0);
    if (Math.abs(w - lastW) > 80) { maxH = 0; lastW = w; }   /* 宽度变了＝横竖屏切换，重新量 */
    if (h > maxH) { maxH = h; document.documentElement.style.setProperty('--bgh', maxH + 'px'); }
  }
  lock();
  window.addEventListener('resize', lock);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', lock);
  window.addEventListener('orientationchange', function () { maxH = 0; setTimeout(lock, 300); });
})();
/* 键盘弹出/收起会改变页面高度：点输入框、发送、视口变化后都再滚到最新消息 */
(function () {
  var inp = $('input');
  function keepBottom() { if (cur && s_chatActive()) { var m = $('msgs'); m.scrollTop = m.scrollHeight; pinUntil = Math.max(pinUntil, Date.now() + 1500); } }
  inp.addEventListener('focus', function () { [0, 120, 300, 600].forEach(function (t) { setTimeout(keepBottom, t); }); });
  function onVp() { if (document.activeElement === inp || Date.now() < pinUntil) keepBottom(); }
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onVp);
  window.addEventListener('resize', onVp);
})();

/* ---- 图片：压缩 / 灯箱 / 从相册发送 ---- */
/* 压缩：长边不超过 maxDim。o.alpha=true 保留透明（输出 webp/png），否则输出 jpeg。返回 { url, w, h } */
function compressImage(file, o) {
  o = o || {};
  return new Promise(function (res, rej) {
    var u = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(u);
      var k = o.maxWidth ? Math.min(1, o.maxWidth / img.width) : Math.min(1, (o.maxDim || 512) / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), hh = Math.max(1, Math.round(img.height * k));
      var cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
      var g = cv.getContext('2d');
      if (!o.alpha) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, hh); }
      g.drawImage(img, 0, 0, w, hh);
      var out;
      if (o.alpha) { out = cv.toDataURL('image/webp', o.quality || 0.8); if (out.indexOf('data:image/webp') !== 0) out = cv.toDataURL('image/png'); }
      else if (o.webp) { out = cv.toDataURL('image/webp', o.quality || 0.85); if (out.indexOf('data:image/webp') !== 0) out = cv.toDataURL('image/jpeg', o.quality || 0.85); }
      else out = cv.toDataURL('image/jpeg', o.quality || 0.8);
      res({ url: out, w: w, h: hh });
    };
    img.onerror = function () { URL.revokeObjectURL(u); rej(new Error('这张图片读不了：' + (file.name || ''))); };
    img.src = u;
  });
}
function openLightbox(src) {
  var o = h('div', { class: 'lightbox', onclick: function () { o.remove(); } }, h('img', { src: src, alt: '' }));
  document.body.appendChild(o);
}
var IMG_SEND_MAX_W = 1024;   /* 发给 AI 的图片：只限制宽度（≤1024 不缩小），高度等比，优先 webp、质量 0.85，长截图文字才看得清 */
var IMG_SEND_MAX = 512;   /* 发给 AI 的图片：长边最多多少像素（越小越省 token）；质量 0.8 */
function openImagePicker() {
  if (!cur) return;
  var f = h('input', { type: 'file', accept: 'image/*', multiple: true });
  f.addEventListener('change', async function () {
    var files = Array.prototype.slice.call(f.files || []).slice(0, 6); if (!files.length) return;
    var ok = 0, bad = 0, before = 0, after = 0;
    for (var i = 0; i < files.length; i++) {
      try {
        var r = await compressImage(files[i], { maxWidth: IMG_SEND_MAX_W, webp: true, quality: 0.85 });
        var m = { id: uid(cur.id), characterId: cur.id, role: 'user', type: 'image', content: r.url, ts: Date.now() + i, meta: { w: r.w, h: r.h } };
        await dbPut('messages', m);
        if (lastShownTs && m.ts - lastShownTs > 600000) appendMsgNode(h('div', { class: 'sysline', text: fmtTime(m.ts).replace(/:\d\d$/, '') }));
        var n = msgNode(m); if (n) appendMsgNode(n); lastShownTs = m.ts; scrollBottom();
        ok++; before += files[i].size; after += r.url.length * 0.75;
      } catch (e) { bad++; }
    }
        if (ok) toast('已发送 ' + ok + ' 张图片（' + Math.round(before / 1024) + 'KB → ' + Math.round(after / 1024) + 'KB）' + (bad ? '，' + bad + ' 张失败' : '') + '。点「等回复」让 TA 看图');
    else toast('图片读取失败');
  });
  f.click();
}
var lastShift = false;
$('input').addEventListener('keydown', function (e) {
  lastShift = e.shiftKey;
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;   /* 正在用拼音选字时的回车不算 */
  var send = settings.enterSend ? (!e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) || e.ctrlKey || e.metaKey : (e.ctrlKey || e.metaKey);
  if (send) { e.preventDefault(); $('composer').requestSubmit(); }
});
$('input').addEventListener('beforeinput', function (e) {
  if (!settings.enterSend || e.inputType !== 'insertLineBreak') return;
  if (lastShift) return;   /* Shift+Enter 是换行，不发送 */
  e.preventDefault();
  $('composer').requestSubmit();
});

/* ---------- 长按消息：在气泡旁边弹出的小菜单 ---------- */
var msgPop = null;
function closeMsgPop() { if (msgPop) { msgPop.remove(); msgPop = null; } }
/* items: [[文字, 函数], …]；anchor: 被长按的气泡元素 */
function showMsgPop(items, anchor) {
  closeMsgPop();
  var shade = h('div', { class: 'msgpop-shade' }), pop = h('div', { class: 'msgpop' }, h('i', { class: 'arrow' }));
  items.forEach(function (it) { pop.insertBefore(h('button', { type: 'button', text: it[0], onclick: function (e) { e.stopPropagation(); closeMsgPop(); it[1](); } }), pop.lastChild); });
  shade.appendChild(pop); document.body.appendChild(shade); msgPop = shade;
  /* 长按时手指还按在屏幕上，抬起后浏览器会补发一次点击落在这层遮罩上——刚弹出的 0.5 秒内不响应关闭，否则菜单一闪就没了 */
  var born = Date.now();
  ['touchstart', 'mousedown', 'click'].forEach(function (ev) { shade.addEventListener(ev, function (e) { if (e.target !== shade) return; e.preventDefault(); if (Date.now() - born > 500) closeMsgPop(); }, { passive: false }); });
  shade.addEventListener('contextmenu', function (e) { e.preventDefault(); if (Date.now() - born > 500) closeMsgPop(); });
  var r = anchor.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, pw = pop.offsetWidth, ph = pop.offsetHeight, top, below = false, arrow = true;
  if (r.top - ph - 10 >= 56) top = r.top - ph - 10;
  else if (r.bottom + ph + 10 <= vh - 8) { top = r.bottom + 10; below = true; }
  else { top = Math.max(60, Math.min(vh - ph - 12, r.top + 12)); arrow = false; }   /* 气泡太高，上下都放不下：盖在气泡上面一点 */
  var left = Math.max(8, Math.min(vw - pw - 8, r.left + r.width / 2 - pw / 2));
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
  var ar = pop.querySelector('.arrow');
  if (!arrow) ar.style.display = 'none';
  else { ar.style.left = Math.max(14, Math.min(pw - 14, r.left + r.width / 2 - left)) + 'px'; if (below) pop.classList.add('below'); }
}

/* ---------- 语音消息 ---------- */
function fmtDur(s) { return Math.max(1, Math.round(s || 0)) + '″'; }
var vAudio = null, vBtn = null;
var vCtxSrc = null;
function setVoicePlaying(btn, on) {
  if (!btn) return;
  btn.textContent = on ? '‖' : '▶';
  var bub = btn.closest && btn.closest('.bubble.vmsg');
  if (bub) bub.classList.toggle('playing', !!on);
}
function stopCtxVoice() { if (vCtxSrc) { var oldSrc = vCtxSrc; try { vCtxSrc.onended = null; vCtxSrc.stop(); } catch (e) {} vCtxSrc = null; muRelease(oldSrc); } }
/* <audio> 播不了时，退一步：自己解码再用 WebAudio 播 */
async function playViaContext(src, btn) {
  var AC = window.AudioContext || window.webkitAudioContext, ac = new AC();
  var mm = /^data:[^,]*;base64,([\s\S]*)$/.exec(src || '');
  var u8; if (mm) { var bin = atob(mm[1]); u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); } else u8 = new Uint8Array(await (await fetch(src)).arrayBuffer());
  var buf = await new Promise(function (res, rej) { var p = ac.decodeAudioData(u8.buffer, res, rej); if (p && p.catch) p.catch(rej); });
  stopCtxVoice(); var node = ac.createBufferSource(); node.buffer = buf; node.connect(ac.destination);
  node.onended = function () { setVoicePlaying(btn, false); try { ac.close(); } catch (e) {} if (vCtxSrc === node) vCtxSrc = null; muRelease(node); };
  muHold(node); vCtxSrc = node; vBtn = btn; setVoicePlaying(btn, true); node.start();
}
function toggleVoice(btn, src) {
  if (vCtxSrc && vBtn === btn) { stopCtxVoice(); setVoicePlaying(btn, false); return; }
  if (vAudio && vBtn === btn && !vAudio.paused) { vAudio.pause(); setVoicePlaying(btn, false); return; }
  if (vAudio) { vAudio.pause(); setVoicePlaying(vBtn, false); }
  if (vCtxSrc && vBtn) setVoicePlaying(vBtn, false);
  stopCtxVoice();
  vAudio = new Audio(src); vBtn = btn; setVoicePlaying(btn, true);
  vAudio.onended = function () { setVoicePlaying(btn, false); };
  vAudio.play().catch(function () {
    playViaContext(src, btn).catch(function () { setVoicePlaying(btn, false); toast('播放失败：这段音频格式手机浏览器解不开，换成 mp3/m4a/wav 试试'); });
  });
}
/* 根据音量、停顿、语速粗略估一个语气提示（不是真的听出情绪，只是给模型的参考；情绪主要还是靠文字内容） */
function toneFromFrames(frames, text) {
  var peak = 0; frames.forEach(function (v) { if (v > peak) peak = v; });
  if (peak < 0.01) return '';
  var thr = Math.max(0.012, peak * 0.15), act = frames.filter(function (v) { return v > thr; });
  if (!act.length) return '';
  var avg = act.reduce(function (a, b) { return a + b; }, 0) / act.length;
  var sd = Math.sqrt(act.reduce(function (a, b) { return a + (b - avg) * (b - avg); }, 0) / act.length), out = [];
  if (avg < 0.03) out.push('声音偏轻'); else if (avg > 0.15) out.push('声音偏大');
  if (sd / avg > 0.7) out.push('起伏明显');
  var gaps = 0, run = 0, seen = false;
  frames.forEach(function (v) { if (v > thr) { if (seen && run >= 8) gaps++; run = 0; seen = true; } else run++; });
  if (gaps >= 2) out.push('停顿较多');
  var secs = act.length / 10;
  if (text && secs >= 1.5) {
    var cjk = /[一-鿿぀-ヿ가-힯]/.test(text), n = cjk ? text.replace(/\s/g, '').length : text.trim().split(/\s+/).length, r = n / secs;
    if (r > (cjk ? 5 : 3.3)) out.push('语速偏快'); else if (r < (cjk ? 2.2 : 1.5)) out.push('语速偏慢');
  }
  return out.join('、');
}
var VOICE_MAX = 60;   /* 单条语音最长多少秒 */
/* 录不了音时：说清楚原因（含环境信息，方便排查），并给备用办法——用手机系统自带录音机录，或选一个已有的音频文件 */
function voiceUnavailable(why, err) {
  var info = '页面地址类型：' + location.protocol + '\n安全环境(https/localhost)：' + (window.isSecureContext ? '是' : '否') + '\n浏览器开放的录音接口：' + (navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? '有' : '没有') + '\nMediaRecorder：' + (window.MediaRecorder ? '有' : '没有') + (err ? '\n错误：' + (err.name || '') + ' ' + (err.message || '') : '');
  openSheet([h('h3', { text: '这里没法直接录音' }), h('div', { class: 'hint', text: why }),
    h('pre', { class: 'vdiag', text: info }),
    h('div', { class: 'hint', text: '备用办法：用手机系统自带的录音机录一段（或选一个已有的音频文件）发出去。这样不需要浏览器的麦克风权限。部署到 https 网址（比如 GitHub Pages）就能直接录。' }),
    h('div', { class: 'btn-row' },
      h('button', { type: 'button', class: 'btn primary', text: '用系统录音机录', onclick: function () { closeSheet(); voiceFromFile(true); } }),
      h('button', { type: 'button', class: 'btn', text: '选择音频文件', onclick: function () { closeSheet(); voiceFromFile(false); } }),
      h('button', { type: 'button', class: 'btn', text: '关闭', onclick: closeSheet }))]);
}
/* 把一条语音消息放进聊天（录音和选文件共用） */
async function pushVoiceMsg(m) {
  await dbPut('messages', m);
  if (lastShownTs && m.ts - lastShownTs > 600000) appendMsgNode(h('div', { class: 'sysline', text: fmtTime(m.ts).replace(/:\d\d$/, '') }));
  var n = msgNode(m); if (n) appendMsgNode(n); lastShownTs = m.ts; scrollBottom();
}
/* 「AI 会帮你转文字」的提示：一天只提一次，用聊天里的小灰字，不弹 toast */
function voiceTip() {
  try {
    var day = new Date().toDateString();
    if (localStorage.getItem('vtipDay') === day) return;
    localStorage.setItem('vtipDay', day);
  } catch (e) {}
  setTimeout(function () { appendMsgNode(h('div', { class: 'sysline tip', text: 'AI 回复你的时候，会顺带把语音转成文字（今天只提示这一次）' })); scrollBottom(); }, 60);
}
var AUDIO_MIME = { m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', amr: 'audio/amr', '3gp': 'audio/3gpp', '3gpp': 'audio/3gpp', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', webm: 'audio/webm', flac: 'audio/flac' };
/* 尽量保留原压缩音频（mp3/m4a/aac/ogg/webm），避免把几百 KB 录音膨胀成几 MB 的未压缩 WAV；
 * 只有 amr/3gp 等浏览器原生播不了的罕见格式，才兜底解码成 WAV（发给 AI 听时仍会自动按需转 WAV）。 */
async function toPlayableAudio(url) {
  var m = /^data:(audio\/[a-z0-9.+-]+)/i.exec(url || ''), mime = m ? m[1].toLowerCase() : '';
  if (/^audio\/(mpeg|mp3|mp4|m4a|aac|ogg|opus|webm|wav|x-wav)$/.test(mime)) {
    try {
      var a = new Audio();
      if (a.canPlayType && a.canPlayType(mime)) return url;
    } catch (e) {}
    return url;
  }
  try {
    var wav = await audioToWavB64(url);
    if (wav && wav.length < 5.5 * 1024 * 1024) return 'data:audio/wav;base64,' + wav;
  } catch (e) {}
  return url;
}
function voiceFromFile(capture) {
  if (!cur) return;
  var f = h('input', { type: 'file', accept: 'audio/*' }); if (capture) f.setAttribute('capture', 'microphone');
  f.addEventListener('change', async function () {
    var file = f.files && f.files[0]; if (!file) return;
    if (file.size > 4 * 1024 * 1024) { toast('音频太大了（超过 4MB），请选短一点的'); return; }
    var url = await new Promise(function (res, rej) { var rd = new FileReader(); rd.onload = function () { res(rd.result); }; rd.onerror = rej; rd.readAsDataURL(file); });
    var secs = await new Promise(function (res) {
      var a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = function () { res(isFinite(a.duration) && a.duration > 0 ? a.duration : 0); }; a.onerror = function () { res(0); }; a.src = url; setTimeout(function () { res(0); }, 3000);
    });
    if (!secs) secs = Math.max(1, Math.round(file.size / 6000));   /* 读不出时长就按大小估一个 */
    var ext = (file.name.match(/\.([a-z0-9]+)$/i) || [])[1] || '', mt = /^audio\//.test(file.type) ? file.type : (AUDIO_MIME[ext.toLowerCase()] || 'audio/mp4');
    url = url.replace(/^data:[^;,]*/, 'data:' + mt);
    toast('正在处理音频…'); url = await toPlayableAudio(url);
    var vm0 = { id: uid(cur.id), characterId: cur.id, role: 'user', type: 'voice', content: '', ts: Date.now(), meta: { duration: Math.round(Math.min(secs, 600)), audio: url, tone: '', asr: '' } };
    await pushVoiceMsg(vm0);
    if ((settings.voiceSend || 'audio') === 'text') sttRunForMsg(vm0); else voiceTip();
  });
  f.click();
}
async function openVoiceRecorder() {
  if (!cur) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { voiceUnavailable('这个页面里浏览器没有开放录音功能（通常是因为不是 https 网址，或者这个浏览器不允许本地文件使用麦克风）。', null); return; }
  var stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { voiceUnavailable(e && e.name === 'NotAllowedError' ? '没拿到麦克风权限。本地文件页面有的浏览器每次都不让用麦克风，或者需要在系统设置里给这个浏览器开麦克风权限。' : '打不开麦克风。', e); return; }
  var mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].filter(function (t) { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } })[0] || '';
  var rec;
  try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 }); }
  catch (e) { stream.getTracks().forEach(function (t) { t.stop(); }); voiceUnavailable('录音启动失败。', e); return; }
  var chunks = [], frames = [], t0 = Date.now(), done = false, ac = null, an = null, buf = null, timer = null;
  rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an); buf = new Float32Array(an.fftSize); } catch (e) { ac = null; an = null; }
  var timeEl = h('div', { class: 'vtime', text: '0:00' }), lvl = h('i');
  var live = h('div', { class: 'vlive', text: '正在录音…说完点「发送」' });
  var sendBtn = h('button', { type: 'button', class: 'btn primary', text: '发送' }), cancelBtn = h('button', { type: 'button', class: 'btn', text: '取消' });
  var pop = h('div', { class: 'voice-pop' }, h('div', { class: 'voice-card' }, h('div', { class: 'vrec' }, h('span', { class: 'dot' }), '正在录音'), timeEl, h('div', { class: 'vlevel' }, lvl), live, h('div', { class: 'btn-row' }, cancelBtn, sendBtn)));
  document.body.appendChild(pop);
  function stopRec() { return new Promise(function (res) { if (rec.state === 'inactive') return res(); rec.onstop = res; try { rec.stop(); } catch (e) { res(); } }); }
  muHold(rec);   /* 录音时先把歌暂停，免得录进去 */
  function cleanup() {
    muRelease(rec);
    clearInterval(timer);
    try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {}
    stream.getTracks().forEach(function (t) { t.stop(); }); try { if (ac) ac.close(); } catch (e) {}
    pop.remove();
  }
  timer = setInterval(function () {
    var el = (Date.now() - t0) / 1000;
    if (an) { an.getFloatTimeDomainData(buf); var sq = 0; for (var i = 0; i < buf.length; i++) sq += buf[i] * buf[i]; var rms = Math.sqrt(sq / buf.length); frames.push(rms); lvl.style.width = Math.min(100, rms * 400) + '%'; }
    timeEl.textContent = Math.floor(el / 60) + ':' + ('0' + Math.floor(el % 60)).slice(-2);
    if (el >= VOICE_MAX) { clearInterval(timer); live.textContent = '已录满 ' + VOICE_MAX + ' 秒，点「发送」'; stopRec(); }
  }, 100);
  rec.start(500);
  cancelBtn.onclick = function () { done = true; cleanup(); };
  sendBtn.onclick = async function () {
    if (done) return; done = true; sendBtn.disabled = true; sendBtn.textContent = '处理中…';
    var secs = (Date.now() - t0) / 1000;
    await stopRec();
    var blob = new Blob(chunks, { type: (mime || 'audio/webm').split(';')[0] });
    if (secs < 0.8 || !blob.size) { cleanup(); toast('说话时间太短'); return; }
    var url = await new Promise(function (res, rej) { var rd = new FileReader(); rd.onload = function () { res(rd.result); }; rd.onerror = rej; rd.readAsDataURL(blob); });
    cleanup();
    var m = { id: uid(cur.id), characterId: cur.id, role: 'user', type: 'voice', content: '', ts: Date.now(), meta: { duration: Math.round(Math.min(secs, VOICE_MAX)), audio: url, tone: toneFromFrames(frames, ''), asr: '' } };
    await pushVoiceMsg(m);
    if ((settings.voiceSend || 'audio') === 'text') sttRunForMsg(m); else voiceTip();
  };
}
/* 底栏「＋」：向上展开一列悬浮圆（语音 / 音频文件 / 图片 / 一起听 / 看手机），做法和右上角 ⋯ 一样 */
/* ---------- 拍一拍 / 转账（双向）+ 经期 ---------- */
var ACT_RULES = '需要拍一拍、转账、收款或退还转账时，单独一行写标签：[拍一拍]、[转账:金额:备注]（备注可省略，例如 [转账:52.00:请你喝奶茶]）、[收款]、[退还]。金额必须为正数；只在符合角色和情境时使用。标签不属于聊天正文。';
/* 从回复里拆出动作标记，返回 { reply, acts:[{k:'pat'|'transfer'|'accept'|'refund', amount, note}] } */
function extractActions(text) {
  var t = String(text || ''), acts = [];
  t = t.replace(/\[拍一拍\]/g, function () { acts.push({ k: 'pat' }); return ''; });
  t = t.replace(/\[转账[:：]\s*([\d.]+)\s*(?:[:：]([^\]]*))?\]/g, function (a, amt, note) { var n = Math.round(parseFloat(amt) * 100) / 100; if (n > 0) acts.push({ k: 'transfer', amount: n, note: (note || '').trim() }); return ''; });
  t = t.replace(/\[(收款|退还)\]/g, function (a, w) { acts.push({ k: w === '收款' ? 'accept' : 'refund' }); return ''; });
  return { reply: t.replace(/\n{3,}/g, '\n\n').trim(), acts: acts };
}
function addLocalMsg(m) {
  return dbPut('messages', m).then(function () {
    if (cur && cur.id === m.characterId) { var n = msgNode(m); if (n) { $('msgs').appendChild(n); lastShownTs = m.ts; scrollBottom(); } }
  });
}
function userPat() {
  if (!cur) return;
  addLocalMsg({ id: uid(cur.id), characterId: cur.id, role: 'user', type: 'pat', content: '你拍了拍 ' + cur.name, ts: Date.now() });
}
function transferSheet() {
  var amt = h('input', { type: 'number', inputmode: 'decimal', step: '0.01', min: '0', placeholder: '金额（元）', style: 'width:100%;box-sizing:border-box;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:inherit;margin-bottom:8px;font-size:18px' });
  var note = h('input', { type: 'text', placeholder: '备注（可不填）', style: 'width:100%;box-sizing:border-box;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:inherit' });
  openSheet([h('h3', { text: '转账给 ' + cur.name }), amt, note, h('div', { class: 'btn-row' },
    h('button', { class: 'btn primary', text: '转账', onclick: function () {
      var n = Math.round(parseFloat(amt.value) * 100) / 100; if (!(n > 0)) { toast('请输入大于 0 的金额'); return; }
      closeSheet();
    addLocalMsg({ id: uid(cur.id), characterId: cur.id, role: 'user', type: 'transfer', content: '', meta: { amount: n, note: note.value.trim(), receiverName: cur.name, status: 'pending' }, ts: Date.now() });
    } }),
    h('button', { class: 'btn', text: '取消', onclick: closeSheet }))]);
  setTimeout(function () { amt.focus(); }, 50);
}
function transferLabel(m) {
  var s = (m.meta && m.meta.status) || 'pending';
  if (s === 'accepted') return m.role === 'user' ? '对方已收款' : '已收款';
  if (s === 'refunded') return m.role === 'user' ? '对方已退还' : '已退还';
  return m.role === 'user' ? '等待对方收款' : '点击收款 / 退还';
}
function redrawMsg(m) {
  var old = $('msgs').querySelector('.row[data-id="' + m.id + '"]'); if (!old) return;
  var n = msgNode(m); if (n) old.replaceWith(n);
}
async function setTransferStatus(m, st, byUser) {
  m.meta = m.meta || {}; m.meta.status = st; await dbPut('messages', m); redrawMsg(m);
  if (byUser) await addLocalMsg({ id: uid(m.characterId), characterId: m.characterId, role: 'user', type: 'pat', content: '[系统提示：用户' + (st === 'accepted' ? '收下' : '退还') + '了你转的 ¥' + m.meta.amount + ']', ts: Date.now() + 1, meta: { show: (st === 'accepted' ? '你收下了' : '你退还了') + cur.name + '的转账 ¥' + m.meta.amount } });
}
function onTransferTap(m) {
  if (selMode || Date.now() - lastLP < 700) return;
  if (m.role === 'assistant' && ((m.meta && m.meta.status) || 'pending') === 'pending')
    menuSheet('¥ ' + m.meta.amount + ' · ' + cur.name + ' 的转账', [['收款', function () { setTransferStatus(m, 'accepted', true); }], ['退还', function () { setTransferStatus(m, 'refunded', true); }]]);
}
/* AI 的动作落库：拍一拍 / 转账 → 新消息；收款 / 退还 → 改最近一笔待处理的用户转账 */
async function applyActs(char, acts, base) {
  var out = [];
  for (var i = 0; i < acts.length; i++) {
    var a = acts[i];
    if (a.k === 'pat') out.push({ type: 'pat', content: char.name + ' 拍了拍你' });
    else if (a.k === 'transfer') out.push({ type: 'transfer', content: '', meta: { amount: a.amount, note: a.note, receiverName: '我', status: 'pending' } });
    else {
      var tail = await pageMessages(char.id, null, 60), t = tail.filter(function (x) { return x.role === 'user' && x.type === 'transfer' && ((x.meta && x.meta.status) || 'pending') === 'pending'; }).pop();
      if (t) { t.meta.status = a.k === 'accept' ? 'accepted' : 'refunded'; await dbPut('messages', t); redrawMsg(t); out.push({ type: 'pat', content: char.name + (a.k === 'accept' ? ' 收下了你的转账 ¥' : ' 退还了你的转账 ¥') + t.meta.amount }); }
    }
  }
  return out;
}
/* 经期：数据在 settings.period，只存本机 */
function periodData() { var p = settings.period || {}; return { cycle: p.cycle || 28, len: p.len || 5, starts: (p.starts || []).slice().sort(function (a, b) { return a - b; }) }; }
function dayNum(ts) { var d = new Date(ts); return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000 + 0.5); }
function periodState() {
  var p = periodData(); if (!p.starts.length) return null;
  var last = p.starts[p.starts.length - 1], today = dayNum(Date.now()), n = today - dayNum(last) + 1;
  var next = dayNum(last) + p.cycle, to = next - today;
  var phase = n <= p.len ? '经期第 ' + n + ' 天' : to > 0 ? (to <= 3 ? '快到经期了' : n <= p.cycle / 2 - 2 ? '经期后的卵泡期' : n <= p.cycle / 2 + 2 ? '排卵期前后' : '经前黄体期') : '已晚于预计 ' + (-to) + ' 天';
  return { n: n, to: to, phase: phase, nextDate: new Date(next * 86400000 + new Date().getTimezoneOffset() * 60000) };
}
function periodPromptText() {
  var s = periodState(); if (!s) return '';
  return '# 用户的经期（只用来更体贴地关心，不要刻意、频繁地提起）\n现在：' + s.phase + (s.to > 0 ? '，预计 ' + s.to + ' 天后来' : '') + '。';
}
async function savePeriod(p) { settings.period = p; await saveSettings(); }
onShow['s-period'] = function () {
  var body = $('period-body'); body.innerHTML = '';
  var p = periodData(), s = periodState();
  body.appendChild(h('div', { class: 'glass pd-card' },
    h('div', { class: 'pd-big', text: s ? s.phase : '还没有记录' }),
    h('div', { class: 'pd-sub', text: s ? (s.to > 0 ? '距离下次预计还有 ' + s.to + ' 天（' + (s.nextDate.getMonth() + 1) + ' 月 ' + s.nextDate.getDate() + ' 日）' : '已晚于预计日期，来了就点下面的按钮记录') : '来了就点下面的按钮，记一次开始日' })));
  body.appendChild(h('div', { class: 'btn-row' },
    h('button', { class: 'btn primary', text: '今天来了', onclick: async function () {
      var q = periodData(), t = dayNum(Date.now());
      if (q.starts.some(function (x) { return Math.abs(dayNum(x) - t) < 3; })) { toast('最近已经记过了'); return; }
      q.starts.push(Date.now()); await savePeriod(q); onShow['s-period']();
    } }),
    h('button', { class: 'btn', text: '撤销最近一次', onclick: function () {
      var q = periodData(); if (!q.starts.length) return;
      confirmSheet('撤销最近一次记录？', '撤销', async function () { q.starts.pop(); await savePeriod(q); onShow['s-period'](); }, true);
    } })));
  var cy = h('input', { type: 'number', min: '20', max: '45', value: String(p.cycle) }), ln = h('input', { type: 'number', min: '2', max: '10', value: String(p.len) });
  function sv() { var q = periodData(); q.cycle = Math.max(20, Math.min(45, parseInt(cy.value, 10) || 28)); q.len = Math.max(2, Math.min(10, parseInt(ln.value, 10) || 5)); savePeriod(q); }
  cy.onchange = ln.onchange = function () { sv(); onShow['s-period'](); };
  body.appendChild(h('div', { class: 'group-title', text: '周期设置' }));
  body.appendChild(h('div', { class: 'group' },
    h('div', { class: 'field inline' }, h('label', { text: '周期长度（天）' }), cy),
    h('div', { class: 'field inline' }, h('label', { text: '经期天数' }), ln)));
  if (p.starts.length) {
    body.appendChild(h('div', { class: 'group-title', text: '记录（点一条可删除）' }));
    var g = h('div', { class: 'group' });
    p.starts.slice().reverse().slice(0, 12).forEach(function (t) {
      var d = new Date(t);
      g.appendChild(h('div', { class: 'item', onclick: function () { confirmSheet('删除这条记录？', '删除', async function () { var q = periodData(); q.starts = q.starts.filter(function (x) { return x !== t; }); await savePeriod(q); onShow['s-period'](); }, true); } },
        h('div', { class: 't' }, h('b', { text: d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 开始' }))));
    });
    body.appendChild(g);
  }
  body.appendChild(h('div', { class: 'hint', style: 'padding:0 20px;color:var(--sub);font-size:12px;line-height:1.6', text: '数据只存在这台设备里。想让某个角色知道并体贴你：角色设置 → 经期 → 打开。只是提示词里多一句话，不会多发请求。' }));
};

/* ---------- 看手机：APK 里的无障碍服务把「使用记录小报告」攒在本机，网页通过 window.PhoneWatch 读取；
 * 只在聊天请求生成时顺手带上（隐藏提示词），不额外请求、不联网、不后台推送 ---------- */
function pwBridge() { return window.PhoneWatch && typeof window.PhoneWatch.getReport === 'function' ? window.PhoneWatch : null; }
function pwCall(fn, a) { var b = pwBridge(); if (!b || typeof b[fn] !== 'function') return null; try { return a === undefined ? b[fn]() : b[fn](a); } catch (e) { return null; } }
function pwReport(since) { var r = pwCall('getReport', String(since || 0)); if (!r) return null; try { return typeof r === 'string' ? JSON.parse(r) : r; } catch (e) { return null; } }
function pwSecs(s) { s = Math.round(s || 0); if (s >= 3600) { var m = Math.round((s % 3600) / 60); return Math.floor(s / 3600) + '小时' + (m ? m + '分' : ''); } if (s >= 60) return Math.round(s / 60) + '分钟'; return s + '秒'; }
/* 小报告 → 几行字：累计统计 + 最近的高权重内容，总共控制在几百字 */
function pwFormat(r) {
  if (!r) return '';
  var L = [], apps = (r.apps || []).filter(function (a) { return a && a.secs >= 60; }).sort(function (a, b) { return b.secs - a.secs; }).slice(0, 5);
  if (apps.length) L.push('累计使用：' + apps.map(function (a) { return a.name + ' ' + pwSecs(a.secs); }).join('、'));
  (r.items || []).slice(-8).forEach(function (it) {
    var t = String(it.title || '').replace(/\s+/g, ' ').slice(0, 30);
    L.push(hm(it.ts) + ' ' + it.app + ' 停留' + pwSecs(it.secs) + (t ? '《' + t + '》' : '') + (it.liked ? '，点了赞' : '') + (it.commented ? '，评论了' : ''));
  });
  if (r.now) L.push('此刻正在用：' + r.now);
  return L.join('\n').slice(0, 700);
}
async function pwPromptCtx(char) {
  if (!char.watchOn || !pwBridge()) return null;
  var now = Date.now(), since = Math.max(char.watchSince || 0, now - 12 * 3600 * 1000), txt = pwFormat(pwReport(since));
  return txt ? { text: txt, ts: now } : null;
}
var PW_RULES = '# 用户的手机动态（只有你能看到的隐藏信息）\n下面是用户上次和你聊天之后，TA 手机上的使用情况（本机整理的摘要）。你可以像无意间瞥到一样，自然地关心、好奇或吐槽；别逐条复述，别说「监控」「记录」「我看到你的日志」，用户没提也可以不说。\n';
var PW_DEMO = { apps: [{ name: '抖音', secs: 7260 }, { name: '小红书', secs: 1080 }], items: [{ ts: Date.now() - 3600e3, app: '小红书', secs: 180, title: '腹肌男菩萨', liked: true }, { ts: Date.now() - 1800e3, app: '抖音', secs: 95, title: '深夜食堂一人食' }], now: '微信' };
onShow['s-watch'] = function () {
  var body = $('watch-body'); body.innerHTML = '';
  var has = !!pwBridge(), enabled = has ? pwCall('isEnabled') : null, rep = has ? pwReport(Date.now() - 12 * 3600 * 1000) : PW_DEMO;
  body.appendChild(h('div', { class: 'glass pd-card' },
    h('div', { class: 'pd-big', text: !has ? '需要 APK' : enabled === false || enabled === 'false' ? '无障碍还没开' : '已就绪' }),
    h('div', { class: 'pd-sub', text: !has ? '看手机靠安卓「无障碍服务」，网页里做不了；打包成 APK 并装好服务后这里才有数据。下面是示例预览。' : (enabled === false || enabled === 'false' ? '点下面的按钮去系统设置里打开「夏青Phone 看手机」。' : '本机正在静默记录，聊天时才会顺手带给角色。') })));
  if (has) body.appendChild(h('div', { class: 'btn-row' },
    h('button', { class: 'btn primary', text: '打开无障碍设置', onclick: function () { pwCall('openSettings'); } }),
    h('button', { class: 'btn danger', text: '清空记录', onclick: function () { confirmSheet('清空本机的使用记录？', '清空', function () { pwCall('clear'); onShow['s-watch'](); }, true); } })));
  body.appendChild(h('div', { class: 'group-title', text: '角色这次能看到的内容（最近 12 小时）' }));
  body.appendChild(h('div', { class: 'glass' }, h('div', { style: 'white-space:pre-wrap;line-height:1.7;font-size:14px', text: pwFormat(rep) || '（暂时没有记录）' })));
  var bl = h('textarea', { placeholder: '一行一个应用包名，例如：\ncom.eg.android.AlipayGphone', style: 'width:100%;min-height:90px;box-sizing:border-box;border:1px solid var(--line);border-radius:10px;padding:10px;background:transparent;color:inherit' });
  var cfg = has ? pwCall('getConfig') : null; try { bl.value = ((JSON.parse(cfg || '{}').blacklist) || []).join('\n'); } catch (e) {}
  body.appendChild(h('div', { class: 'group-title', text: '不记录的应用（包名）' }));
  body.appendChild(h('div', { class: 'glass' }, bl, h('div', { class: 'btn-row', style: 'margin-top:8px' }, h('button', { class: 'btn', text: '保存', onclick: function () {
    if (!has) { toast('装了 APK 才能保存'); return; }
    pwCall('setConfig', JSON.stringify({ blacklist: bl.value.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean) })); toast('已保存');
  } })), h('div', { class: 'hint', style: 'color:var(--sub);font-size:12px;line-height:1.6', text: '密码输入框、银行/支付/验证码类应用默认就不记录。记录只存在这台手机本地。' })));
  body.appendChild(h('div', { class: 'hint', style: 'padding:0 20px 20px;color:var(--sub);font-size:12px;line-height:1.7', text: '规则：划过不到 10 秒的内容丢弃；停留超过 30 秒或点赞/评论的才记成一条；只保留最近 20 条，新的顶掉最旧的；其余合并成「累计用了多久」。要让某个角色能看，去「角色设置 → 看手机」打开。' }));
};
var PLUS_ITEMS = [
  ['重说', 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', function () { confirmSheet('让 ' + cur.name + ' 重新回复上一轮？\n（会删掉 TA 最近这一轮的回复，重新生成）', '重说', regenerate); }],
  ['语音', 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4', function () { openVoiceRecorder(); }],
  ['系统录音机 / 音频文件', 'M3 12h2l2-6 3 12 3-9 2 3h6', function () { voiceFromFile(true); }],
  ['图片', 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5h.01', function () { openImagePicker(); }],
  ['一起听（网易云）', 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z', function () { muTogetherToggle(); }],
  ['转账', 'M7 8h12l-3-3M17 16H5l3 3M12 10v4M10.5 11.5h3', function () { transferSheet(); }],
  ['拍一拍', 'M9 11V5.5a1.5 1.5 0 0 1 3 0V10M12 10V4.5a1.5 1.5 0 0 1 3 0V10M15 10V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4 13.5a1.5 1.5 0 0 1 2.5-1.6L9 14.5', function () { userPat(); }],
  ['看手机', 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2', function () {
    menuSheet('看手机', [[cur.watchOn ? '不让 ' + cur.name + ' 看我的手机' : '让 ' + cur.name + ' 看我的手机', async function () { cur.watchOn = !cur.watchOn; await saveCur(); toast(cur.watchOn ? (pwBridge() ? '已开启：下次回复会带上最近的手机动态' : '已开启（装了 APK 后才有内容）') : '已关闭'); }], ['打开看手机页', function () { go('s-watch'); }]]);
  }]
];
function closePlus() { $('plusmenu').hidden = true; $('b-plus').classList.remove('on'); }
$('b-plus').onclick = function () {
  if (!cur) return;
  var pm = $('plusmenu'), st = $('plus-stack');
  if (!pm.hidden) { closePlus(); return; }
  st.innerHTML = '';
  PLUS_ITEMS.forEach(function (it, i) {
    var b = h('button', { type: 'button', 'aria-label': it[0], onclick: function (e) { e.stopPropagation(); closePlus(); it[2](); } });
    b.style.animationDelay = (i * 35) + 'ms';
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + it[1] + '"/></svg><em>' + it[0] + '</em>';
    st.appendChild(b);
  });
  pm.hidden = false; $('b-plus').classList.add('on');
};
$('plusmenu').addEventListener('click', function (e) { if (e.target === this) closePlus(); });

/* ---------- 外部 TTS（支持 OpenAI 兼容 /v1/audio/speech 与 ElevenLabs /v1/text-to-speech/{voice_id}）：配置只读 localStorage，代码里不写任何默认密钥或音色 ---------- */
function ttsCfg() {
  var o = {}; try { o = JSON.parse(localStorage.getItem('mp_tts') || '{}') || {}; } catch (e) {}
  var fmt = o.format === 'elevenlabs' ? 'elevenlabs' : 'openai';
  var defModel = fmt === 'elevenlabs' ? 'eleven_v3' : 'tts-1';
  return { format: fmt, url: String(o.url || '').trim(), key: String(o.key || '').trim(), voice: String(o.voice || '').trim(), model: String(o.model || '').trim() || defModel };
}
function ttsSave(o) { try { localStorage.setItem('mp_tts', JSON.stringify(o)); } catch (e) { toast('保存失败：浏览器不让写本地存储'); } }
function ttsEndpoint(u, format, voice) {
  var b = String(u || '').trim().replace(/\/+$/, '');
  if (format === 'elevenlabs') {
    if (!b) b = 'https://api.elevenlabs.io';
    var vid = encodeURIComponent(String(voice || '').trim());
    if (/\/v1\/text-to-speech\/[^/?#]+/.test(b)) return b;
    if (/\/v1\/text-to-speech$/.test(b)) return b + '/' + vid;
    b = b.replace(/\/text-to-speech$/, '').replace(/\/v1$/, '');
    return b + '/v1/text-to-speech/' + vid;
  }
  if (!b) return '';
  if (/\/v1\/audio\/speech$/.test(b)) return b;
  b = b.replace(/\/audio\/speech$/, '').replace(/\/v1$/, '');
  return b + '/v1/audio/speech';
}
var ttsMem = {}, ttsAudio = null, ttsBtn = null, ttsBub = null, ttsBusy = {};
function ttsKey(text, c, instructions) {
  var fmt = c.format || 'openai';
  var ins = fmt === 'elevenlabs' ? '' : String(instructions || '').trim();
  var s = fmt + '|' + c.model + '|' + c.voice + (ins ? '|' + ins : '') + '|' + text, x = 5381;
  for (var i = 0; i < s.length; i++) x = ((x * 33) ^ s.charCodeAt(i)) >>> 0;
  return 'https://tts.cache.local/' + x.toString(36) + '-' + s.length;
}
async function ttsBlob(text, c, instructions) {
  var fmt = c.format || 'openai';
  var ins = fmt === 'elevenlabs' ? '' : String(instructions || '').trim();
  var k = ttsKey(text, c, ins);
  if (ttsMem[k]) return ttsMem[k];
  var cache = null; try { cache = window.caches ? await caches.open('mp-tts-v1') : null; } catch (e) {}
  if (cache) { try { var hit = await cache.match(k); if (hit) { var hb = await hit.blob(); ttsMem[k] = hb; return hb; } } catch (e) {} }
  var url = ttsEndpoint(c.url, fmt, c.voice), headers, payload;
  if (fmt === 'elevenlabs') {
    headers = { 'Content-Type': 'application/json', 'xi-api-key': c.key, 'Accept': 'audio/mpeg' };
    payload = { text: text, model_id: c.model };
  } else {
    headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.key };
    payload = { model: c.model, input: text, voice: c.voice };
    if (ins) payload.instructions = ins;
  }
  var res = await fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(payload) });
  if (!res.ok) { var raw = ''; try { raw = await res.text(); } catch (e) {} var er = new Error('语音合成失败 ' + res.status + (raw ? '：' + raw.slice(0, 200) : '')); throw er; }
  var blob = await res.blob();
  if (!blob.size || /json|text/.test(blob.type || '')) { throw new Error('接口没有返回音频' + (blob.size ? '：' + (await blob.text()).slice(0, 200) : '')); }
  ttsMem[k] = blob;
  if (cache) { try { await cache.put(k, new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/mpeg' } })); } catch (e) {} }
  return blob;
}
function ttsStop() {
  if (ttsAudio) { try { ttsAudio.pause(); } catch (e) {} }
  if (ttsBtn) ttsBtn.textContent = '▶';
  if (ttsBub) ttsBub.classList.remove('playing', 'loading');
}
/* 点气泡：没在放 → 合成（有缓存就不再请求）并播放；在放 → 暂停；暂停中 → 继续 */
async function speakVoice(btn, text, bub, instructions) {
  if (ttsAudio && ttsBtn === btn && ttsAudio.src) {
    if (!ttsAudio.paused) { ttsAudio.pause(); btn.textContent = '▶'; if (bub) bub.classList.remove('playing'); return; }
    if (!ttsAudio.ended) { ttsAudio.play(); btn.textContent = '‖'; if (bub) bub.classList.add('playing'); return; }
  }
  var c = ttsCfg();
  if ((c.format !== 'elevenlabs' && !c.url) || !c.key || !c.voice) {
    iosAlert('还没配置语音', c.format === 'elevenlabs'
      ? '请到「设置 → 语音合成（TTS）」填好 ElevenLabs 密钥和音色 ID。'
      : '请到「设置 → 语音合成（TTS）」填好接口地址、密钥和音色 ID 并保存。');
    return;
  }
  if (ttsBusy[btn.dataset.k || '']) return;
  ttsStop();
  var kk = ttsKey(text, c, instructions); btn.dataset.k = kk; ttsBusy[kk] = true;
  btn.textContent = '…'; if (bub) bub.classList.add('loading');
  try {
    var blob = await ttsBlob(text, c, instructions);
    var a = new Audio(URL.createObjectURL(blob));
    ttsAudio = a; ttsBtn = btn; ttsBub = bub || null;
    a.onended = a.onerror = function () { btn.textContent = '▶'; if (bub) bub.classList.remove('playing', 'loading'); };
    await a.play();
    btn.textContent = '‖'; if (bub) { bub.classList.remove('loading'); bub.classList.add('playing'); }
  } catch (e) {
    btn.textContent = '▶'; if (bub) bub.classList.remove('playing', 'loading');
    iosAlert('语音合成失败', e.message || String(e));
  } finally { delete ttsBusy[kk]; }
}
/* ---------- 外部 STT（语音转文字，兼容 OpenAI /v1/audio/transcriptions）：配置存在 localStorage，不走右上角「保存」 ---------- */
var STT_PROVIDERS = [
  { id: 'groq', name: 'Groq 免费 Whisper（需代理，每日免费 2000 次）', url: 'https://api.groq.com/openai/v1', model: 'whisper-large-v3' },
  { id: 'siliconflow', name: '硅基流动 SenseVoice（国内直连）', url: 'https://api.siliconflow.cn/v1', model: 'FunAudioLLM/SenseVoiceSmall' },
  { id: 'openai', name: 'OpenAI Whisper（官方付费）', url: 'https://api.openai.com/v1', model: 'whisper-1' }
];
function sttCfg() {
  var o = {}; try { o = JSON.parse(localStorage.getItem('mp_stt') || '{}') || {}; } catch (e) {}
  return { url: String(o.url || '').trim(), key: String(o.key || '').trim(), model: String(o.model || '').trim() || 'whisper-1' };
}
function sttSave(o) { try { localStorage.setItem('mp_stt', JSON.stringify(o)); } catch (e) { toast('保存失败：浏览器不让写本地存储'); } }
function sttReady() { var c = sttCfg(); return !!(c.url && c.key); }
function sttEndpoint(u) {
  var b = String(u || '').trim().replace(/\/+$/, '');
  if (!b) return '';
  if (/\/audio\/transcriptions$/.test(b)) return b;
  b = b.replace(/\/v1$/, '');
  return b + '/v1/audio/transcriptions';
}
async function sttTranscribe(dataUri) {
  var c = sttCfg();
  if (!c.url || !c.key) throw new Error('还没配置语音转文字（STT）接口地址或密钥');
  var blob = null, fname = 'voice.wav';
  try {
    var wavB64 = await audioToWavB64(dataUri), bin0 = atob(wavB64), u80 = new Uint8Array(bin0.length);
    for (var i0 = 0; i0 < bin0.length; i0++) u80[i0] = bin0.charCodeAt(i0);
    blob = new Blob([u80], { type: 'audio/wav' });
  } catch (e0) {
    var mm = /^data:([^;,]+);base64,([\s\S]*)$/.exec(dataUri || '');
    if (!mm) throw new Error('音频数据格式不对');
    var mime = mm[1].toLowerCase(), bin = atob(mm[2]), u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    var extMap = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/m4a': 'm4a', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'audio/flac': 'flac', 'audio/aac': 'aac' };
    fname = 'voice.' + (extMap[mime] || 'webm');
    blob = new Blob([u8], { type: mime });
  }
  var fd = new FormData();
  fd.append('file', blob, fname);
  fd.append('model', c.model || 'whisper-1');
  var res = await fetch(sttEndpoint(c.url), { method: 'POST', headers: { 'Authorization': 'Bearer ' + c.key }, body: fd });
  if (!res.ok) { var raw = ''; try { raw = await res.text(); } catch (e) {} throw new Error('语音转文字失败 ' + res.status + (raw ? '：' + raw.slice(0, 200) : '')); }
  var txt = '', ct = res.headers.get('content-type') || '';
  if (ct.indexOf('application/json') !== -1) { var j = await res.json(); txt = String((j && j.text) || '').trim(); }
  else { txt = String(await res.text()).trim(); if (txt.charAt(0) === '{') { try { var j2 = JSON.parse(txt); if (j2 && j2.text != null) txt = String(j2.text).trim(); } catch (e) {} } }
  if (!txt) throw new Error('STT 接口返回了空文字');
  return txt;
}
var sttBusy = {};
async function sttRunForMsg(m) {
  if (!m || !m.meta || !m.meta.audio || String(m.content || '').trim()) return;
  if (!sttReady()) { toast('请先在「API设置 → 语音转文字（STT）」配置接口，或切回「直接发音频」'); return; }
  if (sttBusy[m.id]) return;
  sttBusy[m.id] = true;
  try {
    var txt = await sttTranscribe(m.meta.audio);
    var fresh = (await dbGet('messages', m.id)) || m;
    if (!String(fresh.content || '').trim()) {
      fresh.content = txt; fresh.meta = Object.assign({}, fresh.meta, { asr: 'stt' });
      await dbPut('messages', fresh); m.content = txt; m.meta = fresh.meta;
      var old = document.querySelector('.row[data-id="' + fresh.id + '"]'), nn = msgNode(fresh);
      if (old && nn) old.replaceWith(nn);
    }
  } catch (e) {
    toast('转文字失败：' + (e.message || e));
    var row = document.querySelector('.row[data-id="' + m.id + '"]'), vp = row && row.querySelector('.vpend');
    if (vp) {
      vp.textContent = '（转文字失败，点这里重试）'; vp.style.cursor = 'pointer';
      vp.onclick = function (ev) { ev.stopPropagation(); vp.textContent = '（正在转文字…）'; vp.onclick = null; sttRunForMsg(m); };
    }
  } finally { delete sttBusy[m.id]; }
}
/* 去掉模型的思考过程：<think>/<thinking>/<thought> 标签，以及「🫧thought / 🫧thinking」标记及其内容 */
function stripLeakedPlan(t) {
  var raw = String(t || '');
  /* 1. 反代未包裹 <think> 标签、直接把英文 Markdown 思维链粘在正文前面时的兜底清洗 */
  if (/^\s*(?:\d+\.\s*\*\*[A-Za-z]|\*\s*\*?(?:Character|Directives|Current Time|Memory|Analyze|User|Context|Draft|Refining|Step|Plan|Thought|Tone|Rules?)\b)/i.test(raw)) {
    var lines = raw.split('\n'), i = 0;
    while (i < lines.length) {
      var ln = lines[i].trim();
      if (!ln || /^\d+\.\s*\*\*/.test(ln) || /^[-*•]\s+/.test(ln)) {
        var glue = ln.match(/^[-*•]\s+[A-Za-z0-9\s,.;:'"()\[\]`\-/!?]+[.)\]]\s*([\u4e00-\u9fff][\s\S]*)$/);
        if (glue && i > 0) { lines[i] = glue[1]; break; }
        i++;
      } else break;
    }
    if (i > 0 && i < lines.length) raw = lines.slice(i).join('\n');
  }

  /* 2. 兜底清洗：开头出现中文分条思维链（如 "1. 要……2. 怎么……"）且后文已切入正文/标签时，剥离前面的分条草稿 */
  var trimmedStart = raw.replace(/^\s+/, '');
  if (/^1[、.．]\s*[^\n]{1,120}(?:\n|[，,。\s]+2[、.．]\s*)/.test(trimmedStart)) {
    /* 优先从第一个末尾标签（<状态> / <心声> / <朋友圈> / </结束>）往前找，或者找明显开始说人话/动作的一行 */
    var lines2 = trimmedStart.split('\n');
    var cutIdx = -1;
    for (var j = 1; j < lines2.length; j++) {
      var s = lines2[j].trim();
      if (!s) continue;
      /* 如果这行已经不是 "1./2./3." 分条，且不像分析/指令说明，就认为是正文起点 */
      var isStepLine = /^(?:\d+[、.．\)]|[-*•]|分析|指令|规则|人设|记忆|语气|注意|首先|其次|最后|总结|草稿)/.test(s);
      if (!isStepLine && /[\u4e00-\u9fff]/.test(s)) {
        /* 确保前面确实有过分条思维链 */
        var prevPart = lines2.slice(0, j).join('\n');
        if (/(?:^|\n)\s*1[、.．\)]/.test(prevPart) && /(?:^|\n)\s*2[、.．\)]/.test(prevPart)) {
          cutIdx = j;
          break;
        }
      }
    }
    if (cutIdx > 0) raw = lines2.slice(cutIdx).join('\n');
  }

  /* 3. 模型把「我要怎么回」的英文草稿漏进了回复开头：只在后面确实跟着中文时才去掉 */
  var m = /^\s*((?:let'?s|let me|i('ll| will| should| need to| must| am going to)|okay[,.]?\s|ok[,.]?\s|alright|so,|now,|first,|the user|user (?:is|has|wants|said|asked)|as (?:the|an) (?:character|ai)|(?:here'?s|here is) (?:my|a|the)|(?:draft|plan|response|reply)\b)[^\u3400-\u9fff\n]*?[.:!]\s*)(?=[\s\S]*[\u4e00-\u9fff])/i.exec(raw);
  if (m && /(response|reply|message|answer|write|respond|natural|character|persona|draft|plan|user)/i.test(m[1])) raw = raw.slice(m[0].length);
  return raw.replace(/^\s+/, '');
}
/* 拦截反代/思考模型漏进正文的「裸奔思考过程」（不带 <think> 标签，以「思考过程：」「Thinking Process:」或「1. 分析用户输入：」开头的编号分析清单） */
var RE_NAKED_HEAD = /^\s*(?:\*{1,2}|#{1,4}\s*)?(?:思考过程|思维过程|推理过程|分析过程|思考|Thinking\s*Process|Thought\s*Process|Reasoning\s*Process|Thinking|Reasoning)\s*[:：]?\s*(?:\*{1,2})?\s*$/i;
var RE_NAKED_STEP1 = /^\s*(?:\*{1,2})?(?:1[\.、]|一、)\s*(?:分析用户|理解用户|角色设定|设定与|世界书|检查约束|构思回复|回复策略|Analyze|User\s*Input|Character|Context|Constraints)/i;
var RE_NAKED_STEP = /^\s*(?:\*{1,2})?(?:\d+[\.、]|[一二三四五六七八九十]+、)\s*\S/;
var RE_NAKED_BULLET = /^\s*(?:[-*•·]|\d+\))\s+\S/;
var RE_NAKED_DELIM = /^\s*(?:(?:\*{1,2}|#{1,4}\s*)?(?:正式回复|最终回复|回复内容|回复|输出|正文|Final\s*Response|Response|Reply|Output)\s*[:：]\s*(?:\*{1,2})?|[-*_]{3,})\s*$/i;
var RE_NAKED_GLUE = /^\s*[-*•·]\s*[^。\n]{2,50}(?:标签|预设|声音|表情|语音|约束|规则|标点|引号|句号|逗号|分段|格式|心声|状态|人设|设定|世界书|检查|确认|输出|回复|口语|字数)[^。\n]*。\s*(.+)$/;
function stripNakedThinking(text) {
  var t = String(text || '').replace(/\r/g, '');
  var lines = t.split('\n');
  var i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  if (i >= lines.length) return text;
  var first = lines[i].trim();
  var isHead = RE_NAKED_HEAD.test(first);
  var isStep1 = RE_NAKED_STEP1.test(first);
  if (!isHead && !isStep1) return text;
  var look = lines.slice(i + (isHead ? 1 : 0), i + 12);
  var hasList = look.some(function (ln) { return RE_NAKED_STEP.test(ln) || RE_NAKED_BULLET.test(ln); });
  if (!hasList) return text;
  if (isHead) i++;
  var glueTail = '';
  while (i < lines.length) {
    var ln = lines[i];
    if (!ln.trim()) { i++; continue; }
    if (RE_NAKED_DELIM.test(ln)) { i++; break; }
    if (RE_NAKED_STEP.test(ln)) { i++; continue; }
    if (RE_NAKED_BULLET.test(ln)) {
      var j = i + 1;
      while (j < lines.length && !lines[j].trim()) j++;
      var nextIsList = j < lines.length && (RE_NAKED_STEP.test(lines[j]) || RE_NAKED_BULLET.test(lines[j]) || RE_NAKED_DELIM.test(lines[j]));
      if (!nextIsList) {
        var gm = ln.match(RE_NAKED_GLUE);
        if (gm && gm[1] && gm[1].trim()) glueTail = gm[1].trim();
      }
      i++;
      continue;
    }
    break;
  }
  var rest = lines.slice(i).join('\n').trim();
  if (glueTail) rest = rest ? (glueTail + '\n' + rest) : glueTail;
  return rest ? rest : text;
}
function stripThinking(text) {
  var t = String(text || '');
  t = t.replace(/<(think|thinking|thought|thoughts)>[\s\S]*?<\/\1>/gi, '');
  t = t.replace(/<(think|thinking|thought|thoughts)>[\s\S]*$/i, '');
  t = t.replace(/^[\s\S]*?<\/(think|thinking|thought|thoughts)>/i, '');
  var W = '(?:thoughts?|thinking|think|reasoning)', open = new RegExp('🫧\\s*' + W + '\\b[ \\t]*[:：]?[ \\t]*', 'i'), close = new RegExp('🫧\\s*/\\s*' + W + '\\s*[:：]?|🫧(?!\\s*' + W + ')', 'i'), guard = 0;
  while (guard++ < 30) {
    var m = open.exec(t); if (!m) break;
    var rest = t.slice(m.index + m[0].length), end, nl = rest.indexOf('\n'), cl = close.exec(rest);
    if (cl && (nl === -1 || cl.index <= nl || /^\s*\n/.test(rest))) end = cl.index + cl[0].length;   /* 有闭合标记 */
    else if (nl === -1) end = rest.length;                                                               /* 最后一行 */
    else if (/^\s*$/.test(rest.slice(0, nl))) { var bl = /\n[ \t]*\n/.exec(rest.slice(nl)); end = bl ? nl + bl.index + bl[0].length : rest.length; }   /* 标记单独一行：思考在下面，删到空行 */
    else end = nl + 1;                                                                                    /* 标记后面同一行有内容：只删这一行 */
    t = t.slice(0, m.index) + rest.slice(end);
  }
  t = t.replace(/🫧\s*\/\s*(?:thoughts?|thinking|think|reasoning)\s*[:：]?/gi, '');
  t = stripNakedThinking(t);
  return stripLeakedPlan(t);
}

/* 表情包面板 */
$('b-sticker').onclick = function () { openStickerPanel('all', false); };
async function openStickerPanel(catId, manage) {
  var inChat = $('s-chat').classList.contains('active'); if (!inChat) manage = true;
  var stickers = await dbAll('stickers'), cats = await dbAll('stickerCategories');
  var tabs = h('div', { class: 'stk-tabs' }), grid = h('div', { class: 'stk-grid' });
  function tab(id, name) {
    tabs.appendChild(h('button', { type: 'button', class: String(catId) === String(id) ? 'on' : '', text: name, onclick: function () { openStickerPanel(id, manage); } }));
  }
  var curCat = cats.find(function (c) { return String(c.id) === String(catId); });
  tab('all', '全部'); cats.forEach(function (c) { tab(c.id, c.name); });
  var list = stickers.filter(function (s) { return catId === 'all' || String(s.categoryId) === String(catId); });
  if (!list.length) grid.appendChild(h('div', { class: 'empty', style: 'grid-column:1/-1;padding:30px 0', text: '这里还没有表情包' }));
  list.forEach(function (st) {
    var cell = h('div', { class: 'stk', title: st.name });
    var img = h('img', { src: st.url, loading: 'lazy', alt: st.name });
    img.onerror = function () { cell.textContent = st.name; };
    cell.appendChild(img);
    cell.onclick = function () {
      if (manage) { confirmSheet('删除表情包「' + st.name + '」？', '删除', async function () { await dbDel('stickers', st.id); openStickerPanel(catId, manage); }, true); }
      else { closeSheet(); sendSticker(st); }
    };
    grid.appendChild(cell);
  });
  openBottomSheet([h('h3', { text: manage ? '管理表情包（点一个删除）' : '发送表情包（' + list.length + '）' }), tabs, grid,
    manage ? h('div', { class: 'btn-row', style: 'margin-bottom:8px' },
      h('button', { class: 'btn', text: '＋ 新建分类', onclick: function () { addStickerCategory(function () { openStickerPanel(catId, manage); }); } }),
      curCat ? h('button', { class: 'btn', text: '重命名分类', onclick: function () { renameStickerCategory(curCat, function () { openStickerPanel(catId, manage); }); } }) : null,
      curCat ? h('button', { class: 'btn danger', text: '删除分类', onclick: function () { deleteStickerCategory(curCat, function () { openStickerPanel('all', manage); }); } }) : null) : null,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn', text: '＋ 添加', onclick: function () { addStickerForm(cats, catId); } }),
      inChat ? h('button', { class: 'btn', text: manage ? '完成管理' : '管理', onclick: function () { openStickerPanel(catId, !manage); } }) : null,
      h('button', { class: 'btn', text: '关闭', onclick: closeSheet }))]);
}
function nameFromUrl(u) { try { var f = decodeURIComponent(String(u).split('?')[0].split('/').pop() || ''); return f.replace(/\.[a-z0-9]+$/i, '') || '表情'; } catch (e) { return '表情'; } }
/* 一段文字 -> [{name,url}]。每行「名称 网址」（名称和网址之间可以是空格 / 冒号 / 逗号 / 竖线 / Tab），也认 JSON 数组 */
function parseStickerLines(text) {
  var t = String(text || '').replace(/\r/g, '').trim(), out = [];
  if (t.charAt(0) === '[' || t.charAt(0) === '{') {
    try {
      var j = JSON.parse(t);
      (Array.isArray(j) ? j : (j.stickers || [])).forEach(function (x) { var u = x && (x.url || x.src); if (u) out.push({ name: String(x.name || x.title || '').trim() || nameFromUrl(u), url: String(u).trim() }); });
      if (out.length) return out;
    } catch (e) {}
  }
  var clean = function (s) { return s.replace(/^\s*(?:\d+[.、)）]\s*|[-*•]\s+)/, '').replace(/[\s:：,，|｜=＝>\-—]+$/, '').replace(/^[\s:：,，|｜=＝]+/, '').trim(); };
  t.split('\n').forEach(function (ln) {
    ln = ln.trim(); if (!ln || ln.charAt(0) === '#') return;
    var m = ln.match(/(https?:\/\/[^\s"'<>]+|data:image\/[^\s"'<>]+)/); if (!m) return;
    var name = clean(ln.slice(0, m.index)) || clean(ln.slice(m.index + m[0].length)) || nameFromUrl(m[0]);
    out.push({ name: name, url: m[0] });
  });
  return out;
}
var STK_MAX = 320;   /* 本地上传的表情包：长边最多多少像素（越小越省内存） */
async function stickerFromFile(file) {
  if (file.type === 'image/gif' && file.size <= 400 * 1024) {   /* 小 GIF 原样保留（保住动画） */
    var url = await new Promise(function (res, rej) { var rd = new FileReader(); rd.onload = function () { res(rd.result); }; rd.onerror = rej; rd.readAsDataURL(file); });
    return { url: url, kept: true };
  }
  var r = await compressImage(file, { maxDim: STK_MAX, quality: 0.8, alpha: /png|webp|gif/.test(file.type) });
  return { url: r.url, kept: false, anim: file.type === 'image/gif' };
}
function batchStickerForm(cats, catId) {
  var st = 'width:100%;padding:9px;border:1px solid var(--line);border-radius:8px;background:var(--bg);margin-bottom:8px';
  var ta = h('textarea', { placeholder: '每行一个：名称 网址\n例如：\n委屈巴巴 https://xxx.com/a.png\n开心：https://xxx.com/b.gif\n也可以直接粘贴 JSON 数组', style: st + ';min-height:150px;font-size:13px' });
  var sel = h('select', { style: st }, h('option', { value: '', text: '不分类' }));
  cats.forEach(function (c) { sel.appendChild(h('option', { value: String(c.id), text: c.name })); });
  if (catId !== 'all') sel.value = String(catId);
  var info = h('div', { class: 'hint', style: 'font-size:12.5px;color:var(--sub);margin-bottom:8px', text: '网址图片不会被压缩（它存在别人的服务器上，不占你的内存）。' });
  openSheet([h('h3', { text: '批量导入表情包' }), ta, h('button', { type: 'button', class: 'btn', style: 'width:100%;margin-bottom:8px', text: '读取 txt / Word / json 文件', onclick: function () {
      var f = h('input', { type: 'file', accept: '.txt,.md,.json,.docx,text/plain,application/json' });
      f.addEventListener('change', async function () {
        var file = f.files[0]; if (!file) return;
        try {
          var ext = ((file.name.match(/\.([^.]+)$/) || [])[1] || '').toLowerCase();
          if (ext === 'doc') throw new Error('旧版 .doc 读不了，请另存为 .docx 或 .txt');
          var txt = ext === 'docx' ? await readDocxText(await file.arrayBuffer()) : await file.text();
          ta.value = (ta.value ? ta.value.replace(/\s+$/, '') + '\n' : '') + txt; info.textContent = '已读入「' + file.name + '」，检查一下再点导入。';
        } catch (e) { toast('读取失败：' + e.message); }
      });
      f.click();
    } }), sel, info,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '导入', onclick: async function () {
        var items = parseStickerLines(ta.value); if (!items.length) { toast('没读到任何「名称 网址」'); return; }
        var have = {}; (await dbAll('stickers')).forEach(function (s) { have[s.url] = 1; });
        var add = [], dup = 0;
        items.forEach(function (it) { if (have[it.url]) { dup++; return; } have[it.url] = 1; add.push({ id: uid('sticker'), name: it.name, url: it.url, categoryId: sel.value || null }); });
        await dbBulkPut('stickers', add);
        iosAlert('导入完成', '已导入 ' + add.length + ' 个' + (dup ? '，跳过 ' + dup + ' 个重复' : ''));
        openStickerPanel(catId, false);
      } }), h('button', { class: 'btn', text: '返回', onclick: function () { openStickerPanel(catId, false); } }))]);
}
function addStickerForm(cats, catId) {
  var name = h('input', { type: 'text', placeholder: '名称（也是让角色认识它的描述，如：委屈巴巴）', style: 'width:100%;padding:9px;border:1px solid var(--line);border-radius:8px;background:var(--bg);margin-bottom:8px' });
  var url = h('input', { type: 'text', placeholder: '图片网址 https://…', style: 'width:100%;padding:9px;border:1px solid var(--line);border-radius:8px;background:var(--bg);margin-bottom:8px' });
  var sel = h('select', { style: 'width:100%;padding:9px;border:1px solid var(--line);border-radius:8px;background:var(--bg);margin-bottom:8px' }, h('option', { value: '', text: '不分类' }));
  cats.forEach(function (c) { sel.appendChild(h('option', { value: String(c.id), text: c.name })); });
  if (catId !== 'all') sel.value = String(catId);
  var upBtn = h('button', { type: 'button', class: 'btn', style: 'width:100%;margin-bottom:8px', text: '上传本地图片（可多选，自动压缩）', onclick: function () {
    var f = h('input', { type: 'file', accept: 'image/*', multiple: true });
    f.addEventListener('change', async function () {
      var files = Array.prototype.slice.call(f.files || []); if (!files.length) return;
      toast('正在压缩 ' + files.length + ' 张…');
      var add = [], bad = 0, anim = 0, before = 0, after = 0;
      for (var i = 0; i < files.length; i++) {
        try {
          var r = await stickerFromFile(files[i]);
          add.push({ id: uid('sticker'), name: files[i].name.replace(/\.[^.]+$/, '') || '表情', url: r.url, categoryId: sel.value || null });
          before += files[i].size; after += r.url.length * 0.75; if (r.anim) anim++;
        } catch (e) { bad++; }
      }
      await dbBulkPut('stickers', add);
      toast('已添加 ' + add.length + ' 张（' + Math.round(before / 1024) + 'KB → ' + Math.round(after / 1024) + 'KB）' + (bad ? '，' + bad + ' 张失败' : '') + (anim ? '，' + anim + ' 张大动图变成了静态' : ''));
      stickersChanged(catId);
    });
    f.click();
  } });
  openSheet([h('h3', { text: '添加表情包' }), name, url, sel, h('div', { class: 'btn-row' },
    h('button', { class: 'btn primary', text: '添加', onclick: async function () {
      if (!name.value.trim() || !url.value.trim()) { toast('名称和网址都要填'); return; }
      await dbPut('stickers', { id: uid('sticker'), name: name.value.trim(), url: url.value.trim(), categoryId: sel.value || null });
      stickersChanged(catId);
    } }), h('button', { class: 'btn', text: '返回', onclick: function () { stickersChanged(catId); } })), upBtn,
    h('button', { type: 'button', class: 'btn', style: 'width:100%', text: '批量导入（粘贴 / txt / Word）', onclick: function () { batchStickerForm(cats, catId); } })]);
}
/* ---------- 表情包分类：新建 / 重命名 / 删除 ---------- */
function addStickerCategory(done) {
  nameSheet('新建表情包分类', '', async function (nm) { await dbPut('stickerCategories', { id: uid('cat'), name: nm }); toast('已新建「' + nm + '」'); if (done) done(); }, '例如：委屈 / 开心 / 日常');
}
function renameStickerCategory(cat, done) {
  nameSheet('重命名分类', cat.name, async function (nm) { cat.name = nm; await dbPut('stickerCategories', cat); if (done) done(); }, '分类名称');
}
function deleteStickerCategory(cat, done) {
  openSheet([h('h3', { text: '删除分类「' + cat.name + '」' }), h('div', { class: 'hint', text: '里面的表情包怎么处理？' }),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '只删分类（表情包移到「未分类」）', onclick: async function () { closeSheet(); await dropCategory(cat, false); if (done) done(); } }),
      h('button', { class: 'btn danger', text: '连里面的表情包一起删', onclick: async function () { closeSheet(); await dropCategory(cat, true); if (done) done(); } }),
      h('button', { class: 'btn', text: '取消', onclick: closeSheet }))]);
}
async function dropCategory(cat, withStickers) {
  var all = await dbAll('stickers'), mine = all.filter(function (s) { return String(s.categoryId) === String(cat.id); });
  for (var i = 0; i < mine.length; i++) { if (withStickers) await dbDel('stickers', mine[i].id); else { mine[i].categoryId = null; await dbPut('stickers', mine[i]); } }
  await dbDel('stickerCategories', cat.id);
  toast(withStickers ? '已删除分类和 ' + mine.length + ' 个表情包' : '已删除分类，' + mine.length + ' 个表情包移到了未分类');
}

/* ---------- 桌面「表情包」：全屏管理页（聊天里的 ☺ 面板不变） ---------- */
var stkCat = 'all';
async function renderStickerPage(catId) {
  if (catId !== undefined) stkCat = catId;
  var stickers = await dbAll('stickers'), cats = await dbAll('stickerCategories'), body = $('stk-body'); body.innerHTML = '';
  if (stkCat !== 'all' && stkCat !== 'null' && !cats.some(function (c) { return String(c.id) === String(stkCat); })) stkCat = 'all';
  var counts = {}; stickers.forEach(function (s) { var k = String(s.categoryId); counts[k] = (counts[k] || 0) + 1; });
  var tabs = h('div', { class: 'stk-tabs' });
  function tab(id, name, n) { tabs.appendChild(h('button', { type: 'button', class: String(stkCat) === String(id) ? 'on' : '', text: name + (n != null ? ' ' + n : ''), onclick: function () { renderStickerPage(id); } })); }
  tab('all', '全部', stickers.length); cats.forEach(function (c) { tab(c.id, c.name, counts[String(c.id)] || 0); });
  if (counts['null']) tab('null', '未分类', counts['null']);
  tabs.appendChild(h('button', { type: 'button', class: 'add', text: '＋ 分类', onclick: function () { addStickerCategory(function () { renderStickerPage(); }); } }));
  body.appendChild(tabs);
  var cat = cats.find(function (c) { return String(c.id) === String(stkCat); });
  if (cat) body.appendChild(h('div', { class: 'btn-row', style: 'margin:0 0 10px' },
    h('button', { type: 'button', class: 'btn', text: '重命名分类', onclick: function () { renameStickerCategory(cat, function () { renderStickerPage(); }); } }),
    h('button', { type: 'button', class: 'btn danger', text: '删除分类', onclick: function () { deleteStickerCategory(cat, function () { stkCat = 'all'; renderStickerPage(); }); } })));
  var list = stickers.filter(function (s) { return stkCat === 'all' || String(s.categoryId) === String(stkCat); });
  var grid = h('div', { class: 'stk-grid page' });
  if (!list.length) grid.appendChild(h('div', { class: 'empty', style: 'grid-column:1/-1;padding:40px 0', text: '这里还没有表情包\n点右上角「＋ 添加」' }));
  list.forEach(function (st) {
    var cell = h('div', { class: 'stk', title: st.name }, h('img', { src: st.url, loading: 'lazy', alt: st.name }));
    cell.firstChild.onerror = function () { cell.textContent = st.name; };
    cell.appendChild(h('span', { class: 'stk-name', text: st.name }));
    cell.onclick = function () {
      menuSheet(st.name, [
        ['移到其他分类', function () {
          menuSheet('移到哪个分类', [['不分类', function () { moveSticker(st, null); }]].concat(cats.map(function (c) { return [c.name, function () { moveSticker(st, c.id); }]; })));
        }],
        ['改名（也是角色认识它的描述）', function () { nameSheet('表情包名称', st.name, async function (nm) { st.name = nm; await dbPut('stickers', st); renderStickerPage(); }, '例如：委屈巴巴'); }],
        ['删除', function () { confirmSheet('删除表情包「' + st.name + '」？', '删除', async function () { await dbDel('stickers', st.id); renderStickerPage(); }, true); }]]);
    };
    grid.appendChild(cell);
  });
  body.appendChild(grid);
}
async function moveSticker(st, catId) { st.categoryId = catId; await dbPut('stickers', st); renderStickerPage(); toast('已移动'); }
onShow['s-stickers'] = function () { renderStickerPage(); };
$('b-stk-add').onclick = async function () { addStickerForm(await dbAll('stickerCategories'), stkCat === 'null' ? 'all' : stkCat); };
/* 添加/导入表情包之后：在全屏页里就刷新页面，在聊天面板里就刷新面板 */
function stickersChanged(catId) {
  if ($('s-stickers').classList.contains('active')) { closeSheet(); renderStickerPage(); } else openStickerPanel(catId, false);
}

async function sendSticker(st) {
  var m = { id: uid(cur.id), characterId: cur.id, role: 'user', type: 'sticker', content: st.url, ts: Date.now(), meta: { meaning: st.name } };
  await dbPut('messages', m);
  var n = msgNode(m); if (n) appendMsgNode(n); lastShownTs = m.ts; scrollBottom();
}

/* 把录音转成 16kHz 单声道 WAV（base64）：Gemini / OpenAI 格式都认 wav，webm 不一定认 */
async function audioToWavB64(dataUri) {
  var mm = /^data:[^,]*;base64,([\s\S]*)$/.exec(dataUri || ''); if (!mm) throw new Error('bad audio');
  var bin = atob(mm[1]), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  var AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), buf;
  try { buf = await new Promise(function (res, rej) { var p = ac.decodeAudioData(u8.buffer, res, rej); if (p && p.catch) p.catch(rej); }); } finally { try { ac.close(); } catch (e) {} }
  var rate = 16000, len = Math.max(1, Math.ceil(buf.duration * rate)), oc = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, len, rate);
  var src = oc.createBufferSource(); src.buffer = buf; src.connect(oc.destination); src.start();
  var pcm = (await oc.startRendering()).getChannelData(0), out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  function ws(o, t) { for (var k = 0; k < t.length; k++) out.setUint8(o + k, t.charCodeAt(k)); }
  ws(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); ws(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); ws(36, 'data'); out.setUint32(40, pcm.length * 2, true);
  for (var j = 0; j < pcm.length; j++) { var v = Math.max(-1, Math.min(1, pcm[j])); out.setInt16(44 + j * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
  var bytes = new Uint8Array(out.buffer), str = ''; for (var q = 0; q < bytes.length; q += 8192) str += String.fromCharCode.apply(null, bytes.subarray(q, q + 8192));
  return btoa(str);
}
/* 一条发给模型的消息大概多少 token（图片、语音按多模态估算，不把 base64 当文字数） */
function estApiMsg(m, imgDims) {
  if (typeof m.content === 'string') return estTokens(m.content) + 4;
  return 4 + m.content.reduce(function (k, part) {
    if (part.type === 'text') return k + estTokens(part.text);
    if (part.type === 'image_url') {
      var u = part.image_url && part.image_url.url;
      var d = (imgDims && u && imgDims[u]) || null;
      return k + estImgTokens(d && d.w, d && d.h);
    }
    if (part.type === 'audio_data') return k + Math.max(1, Math.round(String(part.data || '').length * 0.75 / 32000)) * 32;
    return k;
  }, 0);
}
/* 组装提示词（opt.preview=true 时只做只读估算，不触发 STT 网络请求） */
async function buildPrompt(char, opt) {
  opt = opt || {};
  var P = ctxParams(char), ptr = char.lastSummaryTs || 0;
  var recentRows = await pageMessages(char.id, null, P.W + P.S);
  /* 开了自动总结：带「总结指针」之后的全部原话（最多 窗口+步长 条）；没开：只带最近 窗口 条 */
  var history = P.auto ? recentRows.filter(function (m) { return m.ts > ptr; }) : recentRows.slice(-P.W);
  /* 只有在总结指针之后完全没有新消息时，才兜底带最近 4 条，不再把已总结过的旧原话整批塞回来 */
  if (P.auto && !history.length) history = recentRows.slice(-4);
  var lastAi = -1; history.forEach(function (m, i) { if (m.role === 'assistant' && !m.hidden && m.type !== 'pat' && m.type !== 'system') lastAi = i; });
  var wavs = {}, audioUsed = false, dictIds = [], imgDims = {};
  history.forEach(function (m) {
    if (m.type === 'image' && m.content && m.meta && m.meta.w && m.meta.h) imgDims[m.content] = { w: m.meta.w, h: m.meta.h };
  });
  if ((settings.voiceSend || 'audio') === 'audio') {
    for (var vi = lastAi + 1; vi < history.length; vi++) {
      var vm = history[vi];
      if (vm.type === 'voice' && vm.role === 'user' && vm.meta && vm.meta.audio) {
        try { wavs[vm.id] = await audioToWavB64(vm.meta.audio); audioUsed = true; if (!String(vm.content || '').trim()) dictIds.push(vm.id); } catch (e) { if (!opt.preview) toast('这条语音没法转成可发送的音频，改发文字提示'); }
      }
    }
  } else if (!opt.preview && sttReady()) {
    for (var vi2 = lastAi + 1; vi2 < history.length; vi2++) {
      var vm2 = history[vi2];
      if (vm2.type === 'voice' && vm2.role === 'user' && vm2.meta && vm2.meta.audio && !String(vm2.content || '').trim()) {
        try {
          var sttTxt = await sttTranscribe(vm2.meta.audio);
          vm2.content = sttTxt; vm2.meta = Object.assign({}, vm2.meta, { asr: 'stt' });
          await dbPut('messages', vm2);
          var oldV = document.querySelector('.row[data-id="' + vm2.id + '"]'), nnV = msgNode(vm2);
          if (oldV && nnV) oldV.replaceWith(nnV);
        } catch (e) { toast('STT 转文字失败：' + (e.message || e)); }
      }
    }
  }
  var changes = history.some(function (m) { return m.type === 'recalled' || (m.meta && m.meta.edited) || (m.type === 'system' && typeof m.content === 'string' && m.content.indexOf('[用户删除') === 0); });
  var apiMsgs = toApiMessages(history, { wav: wavs, timeAware: char.timeAware !== false });
  var lastAiMsg = lastAi >= 0 ? history[lastAi] : null, gap = lastAiMsg && lastAiMsg.ts ? Date.now() - lastAiMsg.ts : 0;
  var hasVoice = history.some(function (m) { return m.type === 'voice' && m.role === 'user' && m.meta && m.meta.audio; });
  var allBooks = await dbAll('worldBooks');
  var books = allBooks.filter(function (b) { return (char.worldBookIds || []).indexOf(b.id) !== -1; });
  var scanN = Number(settings.scanDepth) > 0 ? Number(settings.scanDepth) : 5;
  var maxWb = Number(settings.worldBookMaxChars) > 0 ? Number(settings.worldBookMaxChars) : 6000;
  var scanTexts = history.slice(-scanN).map(function (m) { return msgToText(m); });
  var entries = triggeredEntries(books, scanTexts, maxWb);
  var allMemRows = await memLoad(char.id), nowMemTs = Date.now();
  var mem = memForPrompt(allMemRows);
  var memSplit = memSplitHotCold(mem.auto, settings.memHotDays, nowMemTs);
  var recallPool = memSplit.cold.concat(memCollect(allMemRows).archived);
  var recalled = memRecallArchived(recallPool, history, settings.memRecallMax, nowMemTs);
  var thought = null;
  if (char.injectThought) {
    var th = (await dbAllWithKeys('thoughts')).map(function (r) { return r.value; }).filter(function (t) { return t.characterId === char.id; }).sort(function (a, b) { return b.ts - a.ts; })[0];
    if (th) thought = th;
  }
  var preset = null;
  if (char.offlineMode && char.offlinePresetId) { try { preset = (await dbGet('offlinePresets', char.offlinePresetId)) || null; } catch (e) {} }
  if (preset && preset.entries && preset.entries.length) {   /* 预设里的条目：没关键词=常驻，有关键词=最近聊天里出现才带入 */
    var hayP = history.slice(-12).map(function (m) { return msgToText(m); }).join('\n').toLowerCase();
    var extra = preset.entries.filter(function (e) {
      if (!e || e.enabled === false || !e.content) return false;
      var ks = (e.keys || []).filter(Boolean);
      return !ks.length || ks.some(function (k) { return hayP.indexOf(String(k).toLowerCase()) !== -1; });
    }).map(function (e) { return (e.title ? '【' + e.title + '】\n' : '') + e.content; });
    preset = { content: [preset.content || ''].concat(extra).filter(function (x) { return String(x).trim(); }).join('\n\n') };
  }
  var wantThought = !!(char.autoThought && char.autoThought.enabled);
  var moCtx = char.momentsOn ? await buildMomentsContext(char) : null;
  var pwCtx = await pwPromptCtx(char);
  var muCtx = await muPromptCtx(char);   /* 一起听：只有绑定了这个角色才有 */
  var pool = stickerPool(await dbAll('stickers'), char.stickerCategoryIds);
  var shown = sampleStickers(pool, settings.stickerPromptLimit);
  var sctx = { gap: gap, char: char, settings: settings, entries: entries, profile: mem.profile, manual: mem.manual, auto: memSplit.hot.slice(), recalled: recalled.slice(), stickers: shown, thought: thought, preset: preset, wantThought: wantThought, momentsText: moCtx ? moCtx.text : '', periodText: char.periodOn ? periodPromptText() : '', watchText: pwCtx ? pwCtx.text : '', musicText: muCtx ? muRulesText(muCtx) : '', musicState: muCtx ? muStateText(muCtx, opt.preview) : '', voice: audioUsed ? 'audio' : hasVoice, dictate: dictIds.length, changes: changes, now: Date.now(), depth: true };
  var systemSections = buildSystemSections(sctx), system = systemSections.map(function (sec) { return sec.text; }).join('\n\n'), depthText = '', trim = null;
  /* 总 token 控制（设置里的开关，默认关）：估算 系统提示 + 背景资料 + 聊天记录，超过上限就先少带最早的过往摘要，再减最早的聊天记录（至少留 10 条）；角色设定和最新的消息永远不动 */
  if (settings.tokBudgetOn) {
    var maxOut = Number(settings.maxOutTokens) > 0 ? Number(settings.maxOutTokens) : 1500;
    var budget = Math.max(2000, memNum(settings.tokBudget, 60000, 2000, 2000000) - maxOut);
    var histTok = apiMsgs.reduce(function (n, m) { return n + estApiMsg(m, imgDims); }, 0);
    var calc = function () { return estTokens(system) + histTok; };
    var tot = calc(), dMem = 0, dRows = 0;
    while (tot > budget && sctx.auto.length) { sctx.auto.shift(); dMem++; systemSections = buildSystemSections(sctx); system = systemSections.map(function (sec) { return sec.text; }).join('\n\n'); tot = calc(); }
    while (tot > budget && sctx.recalled.length) { sctx.recalled.pop(); dMem++; systemSections = buildSystemSections(sctx); system = systemSections.map(function (sec) { return sec.text; }).join('\n\n'); tot = calc(); }
    while (tot > budget && apiMsgs.length > 10) { histTok -= estApiMsg(apiMsgs.shift(), imgDims); dRows++; tot = calc(); }
    trim = { budget: budget, total: tot, mem: dMem, rows: dRows, over: tot > budget };
  }
  /* 背景资料全部在 system 中，不再向聊天记录插入额外消息 */
  var depthIdx = -1;
  return { system: system, systemSections: systemSections, imgDims: imgDims, depthText: '', depthIdx: depthIdx, watchTs: pwCtx ? pwCtx.ts : 0, messages: apiMsgs, pool: pool, wantThought: wantThought, momentIds: moCtx ? moCtx.ids : null, musicOn: !!muCtx, dictIds: dictIds, stats: { history: history.length, entries: entries.length, memories: mem.manual.length + sctx.auto.length + sctx.recalled.length, recalled: sctx.recalled.length, stickers: shown.length, profile: mem.profile.length }, trim: trim };
}

/* 点「等回复」= 发一次请求。按钮永远可点：后台慢时可以再点一次，
 * 同一轮里谁先成功就用谁，后到的结果直接丢掉；全部失败才报错。 */
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
/* 模拟真人打字：每条气泡出现前等多久（毫秒）。想再慢/再快：改这里的数字，或在「设置」里调倍数 */
function bubbleDelay(content, first) {
  var k = Number(settings.bubbleSlow); if (!(k >= 0)) k = 1;
  if (document.hidden) return 0;   /* 页面在后台：不模拟打字，尽快把所有气泡存好 */
  var len = String(content || '').length;
  var ms = first ? 800 + Math.min(len * 80, 2000)      /* 第一条：基础 0.8 秒 + 每个字 0.08 秒，最多 2.8 秒 */
                 : 1100 + Math.min(len * 140, 3400);    /* 后面几条：基础 1.1 秒 + 每个字 0.14 秒，最多 4.5 秒 */
  return Math.round(ms * k);
}
/* 把模型听写出来的文字填进对应的语音消息（存进历史，转文字框直接显示） */
async function applyDictation(ids, texts) {
  if (!ids || !ids.length) return;
  var got = 0;
  for (var i = 0; i < ids.length; i++) {
    var tx = String(texts[i] || '').trim(); if (!tx || /^\[?听不清\]?$/.test(tx)) continue;
    var vm = await dbGet('messages', ids[i]); if (!vm || String(vm.content || '').trim()) continue;
    vm.content = tx; vm.meta = Object.assign({}, vm.meta, { asr: 'model' }); await dbPut('messages', vm); got++;
    var old = document.querySelector('.row[data-id="' + vm.id + '"]'), nn = msgNode(vm); if (old && nn) old.replaceWith(nn);
  }
  if (!got) toast('这次模型没有写出语音的文字');
}
async function generateReply(fresh) {
  var char = cur, box = $('msgs'), r = rounds[char.id];
if (!fresh && r && r.active && r.won) return;   /* 正在弹气泡时防手滑点重 */
if (fresh || !r || !r.active) r = rounds[char.id] = { active: true, won: false, total: 0, fails: 0 };
  r.total++; refreshTitle();
  try {
    var prompt = await buildPrompt(char); prompt.chatId = char.id;
    var text = await callLLM({
      base: settings.baseUrl, key: settings.apiKey, model: settings.model, temperature: Number(settings.temperature), maxTokens: Number(settings.maxOutTokens) || 0,
      system: prompt.system, messages: prompt.messages, stream: settings.stream,
      onUsage: function (u) { saveLastUsage(char.id, u, settings.model); }
    });
    if (!r.active || r.won) return;
    text = cleanModelText(text);   /* 乱码 / 缺右括号 / 半截标签 / 被截断的 JSON */
    var dict = extractDictation(text);   /* 用户语音的文字也随回复一起回来，不另外请求 */
    /* 听写标签比待听写的语音条数多：多出来的是模型把自己的回复错包进了标签，当正常回复显示，不丢 */
    var nDict = (prompt.dictIds || []).length;
    if (dict.texts.length > nDict) { var extraDict = dict.texts.splice(nDict).filter(Boolean); dict.reply = extraDict.join('\n') + (dict.reply ? '\n' + dict.reply : ''); }
    var structured = parseStructuredResponse(dict.reply);
    var normalizedReply = structured ? structured.text : dict.reply;
    var mc = extractMusicCmd(normalizedReply);   /* 结构化 music 动作与旧 [CMD:…] 统一处理 */
    var ac = extractActions(mc.reply);   /* [拍一拍] [转账] [收款] 也随回复回来 */
    var mo = extractMoments(ac.reply);   /* 朋友圈互动也随回复一起回来 */
    var st = extractStatus(mo.reply);
    var ex = extractThought(st.reply), replyText = ex.reply;   /* 心声同理 */
    if (settings.autoStripFormat !== false) replyText = stripExtraFormat(replyText);
    var items = char.offlineMode ? (replyText.trim() ? [{ type: 'offline', content: replyText.trim() }] : []) : parseReplyLines(splitReply(jsonReplyToLines(replyText) || replyText, 60), prompt.pool, !char.offlineMode), base = Date.now(), saved = [];
    if (!items.length && !ac.acts.length) {
      /* 过滤完什么都没剩：不再报错（请求已经成功、额度已经花了）。把模型原话去掉标签外壳后直接发进聊天，不对就自己删 */
      if (dict.texts.length) toast('模型这次只写了语音的文字，没有写回复，可以重新生成一次');   /* 只有听写：发出来会变成 AI 复述你的话，所以不发气泡 */
      else {
        var rawTxt = String(text || ''), fb = rawTxt.replace(/<\/?(?:听写|状态|心声|朋友圈)[^>]*>/g, '').trim() || rawTxt.trim();
        if (!fb) throw new Error('模型返回了空内容');
        items = char.offlineMode ? [{ type: 'offline', content: fb }] : splitReply(fb, 60).map(function (s) { return { type: 'text', content: s }; });
      }
    }
    r.won = true;
    var actItems = ac.acts.length ? await applyActs(char, ac.acts) : [];
    actItems.forEach(function (a) { items.push(a); });
    if (st.status) {
      char.status = st.status;
      await dbPut('characters', char);
      refreshTitle();
    }
    items.forEach(function (it, i) {
      var m = { id: uid(char.id), characterId: char.id, role: 'assistant', type: it.type, content: it.content, ts: base + i };
      if (it.meta) m.meta = it.meta; saved.push(m);
    });
    r.pending = new Set(saved.map(function (sm) { return sm.id; }));
    await dbBulkPut('messages', saved);
    await applyDictation(prompt.dictIds, dict.texts);
    if (prompt.watchTs) { char.watchSince = prompt.watchTs; try { await dbPut('characters', char); } catch (e) {} }   /* 这段手机动态已经带过了，下次只带新的 */
    if (prompt.musicOn && mc.cmds.length) { try { await muApplyCmds(char, mc.cmds); } catch (e) {} }
    if (prompt.momentIds) { try { await applyMoments(char, mo.data, prompt.momentIds); } catch (e) { toast('朋友圈互动没存上：' + e.message); } }
    if (prompt.wantThought) {
      if (ex.thought) { await dbPut('thoughts', { characterId: char.id, heartfeltVoice: ex.thought.heartfeltVoice, randomJottings: ex.thought.randomJottings, ts: Date.now() }); refreshThoughtCloud(); }
      else toast('这次回复没带上心声（模型没按格式写）');
    }
    /* 先存好，再一条一条弹出来；中途退出聊天或删改消息也不会提前全弹出来 */
    var told = false, pre = {};
    saved.forEach(function (sm) { if (sm.type === 'sticker') pre[sm.id] = preloadImg(sm.content, 3000); });   /* 表情包趁「打字」的空档先加载好，弹出来时就是完整的，不再先空一下 */
    for (var k = 0; k < saved.length; k++) {
      if (!r.active) break;
      var m2 = saved[k];
      await sleep(bubbleDelay(m2.type === 'text' || m2.type === 'offline' ? m2.content : '', k === 0));
      if (!r.active) break;
      if (pre[m2.id]) await pre[m2.id];
      if (r.pending) r.pending.delete(m2.id);
      var away = !viewingChat(char.id);
      var shown = cur && cur.id === char.id && !!box.querySelector('.row[data-id="' + m2.id + '"]');
      /* 你在聊天里：每条新弹出的气泡都响一声。你不在（在列表/别的页面/后台）：只在第一条响一声并弹通知，后面几条不再响；你点进来之后这一轮剩下的也不再响 */
      if (!told && !shown) playNotify();
      if (away) { notifyNewMsg(char, m2, !told); told = true; }   /* 用户不在这个聊天里：未读+1，第一条弹通知条 */
      if (cur && cur.id === char.id && !shown) {
        var n = msgNode(m2); if (n) { n.classList.add('pop'); box.appendChild(n); } lastShownTs = m2.ts; scrollBottom();
      }
    }
    r.pending = null;
    r.active = false;
    maybeAutoSummarize(char);
  } catch (e) {
    r.fails++;
    showError(e);                                   /* 每个请求失败都弹，不等别的请求 */
    if (r.active && !r.won && r.fails >= r.total) r.active = false;   /* 全失败了，名字才恢复 */
  } finally { refreshTitle(); }
}

function preloadImg(url, ms) { return new Promise(function (res) { var done = false, fin = function () { if (!done) { done = true; res(); } }, im = new Image(); im.onload = fin; im.onerror = fin; setTimeout(fin, ms || 3000); try { im.src = url; } catch (e) { fin(); } }); }
/* 居中报错弹窗：内容就是上游原话 */
var errRetry = null;
function showError(e, opts) {
  opts = opts || {};
  var title = e.title || (e.status ? e.status + ' ' + (e.statusText || '') : '出错了');   /* 上游状态码，如 400 / 429 / 503 */
  var body = e.raw != null && e.raw !== '' ? e.raw : e.message;
  if (opts.label) body = opts.label + '\n\n' + body;
  $('errpop-title').textContent = title.trim();
  $('errpop-body').textContent = body;
  $('errpop').hidden = false;
  errRetry = opts.retry || ((cur && s_chatActive()) ? function () { generateReply(true); } : null);
  $('errpop-retry').hidden = !errRetry;
}
function s_chatActive() { return $('s-chat').classList.contains('active'); }
function closeErr() { $('errpop').hidden = true; }
$('errpop-close').onclick = closeErr;
$('errpop-retry').onclick = function () { var f = errRetry; closeErr(); if (f) f(); };
$('errpop-copy').onclick = function () {
  var t = $('errpop-title').textContent + '\n' + $('errpop-body').textContent;
  (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('已复制'); }, function () { toast('复制失败'); });
};
$('errpop').addEventListener('click', function (e) { if (e.target === this) closeErr(); });

/* 聊天菜单 */
var FAB_ITEMS = [
  ['心声', 'M12 21s-7-4.4-9.3-9A5.3 5.3 0 0 1 12 6.5 5.3 5.3 0 0 1 21.3 12C19 16.6 12 21 12 21z', function () { openThoughts(cur); }],
  ['记忆', 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM8 17h11M9 8h6', function () { go('s-memory'); }],
  ['角色设置', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1.3-2-3.4-2.3.8a7 7 0 0 0-1.7-1L14.6 4h-4l-.4 2.1a7 7 0 0 0-1.7 1l-2.3-.8-2 3.4L6 12l-2 1.3 2 3.4 2.3-.8a7 7 0 0 0 1.7 1l.4 2.1h4l.4-2.1a7 7 0 0 0 1.7-1l2.3.8 2-3.4z', function () { editChar(cur.id); }],
  ['聊天设置', 'M4 7h9M17 7h3M4 17h3M11 17h9M13 4v6M7 14v6', function () { go('s-chatset'); }],
  ['清空聊天记录', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6', function () { confirmSheet('清空和「' + cur.name + '」的全部聊天记录？', '清空', clearChat, true); }]
];
function closeFab() { $('fab').hidden = true; }
$('b-chatmenu').onclick = function () {
  var fab = $('fab'), st = $('fab-stack');
  if (!fab.hidden) { closeFab(); return; }
  st.innerHTML = '';
  FAB_ITEMS.forEach(function (it, i) {
    var b = h('button', { type: 'button', title: it[0], 'aria-label': it[0], onclick: function (e) { e.stopPropagation(); closeFab(); it[2](); } });
    b.style.animationDelay = (i * 40) + 'ms';
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + it[1] + '"/></svg>';
    st.appendChild(b);
  });
  fab.hidden = false;
};
$('fab').addEventListener('click', function (e) { if (e.target === this) closeFab(); });
async function regenerate() {
  if (rounds[cur.id]) { rounds[cur.id].active = false; rounds[cur.id].pending = null; }
  var tail = await pageMessages(cur.id, null, 70), del = [];
  for (var i = tail.length - 1; i >= 0; i--) {
    if (tail[i].role === 'assistant' && !tail[i].hidden) del.push(tail[i]); else break;
  }
  for (var j = 0; j < del.length; j++) await dbDel('messages', del[j].id);
  await reloadChat(); generateReply(true);
}
function deleteCharMessages(cid) {
  dbDirty = true;
  return new Promise(function (res, rej) {
    var range = IDBKeyRange.bound([cid, -Infinity, ''], [cid, Infinity, '\uffff']);
    var tx = db.transaction('messages', 'readwrite'), os = tx.objectStore('messages'), idx = os.index('byChar');
    tx.oncomplete = function () { res(); };
    tx.onerror = tx.onabort = function () { rej(tx.error); };
    if (typeof idx.getAllKeys === 'function') {
      var req = idx.getAllKeys(range);
      req.onsuccess = function () {
        var keys = req.result || [];
        for (var i = 0; i < keys.length; i++) os.delete(keys[i]);
      };
    } else {
      var curReq = idx.openKeyCursor(range);
      curReq.onsuccess = function () {
        var c = curReq.result;
        if (c) { os.delete(c.primaryKey); c.continue(); }
      };
    }
  });
}
async function clearChat() {
  if (rounds[cur.id]) { rounds[cur.id].active = false; rounds[cur.id].pending = null; }
  toast('正在清空…');
  try {
    await deleteCharMessages(cur.id);
    await reloadChat();
    iosAlert('已清空', '聊天记录已清空');
  } catch (e) {
    iosAlert('清空失败', (e && e.message) || '请重试');
  }
}

/* ---------- 消息提示音 / 未读红点 / 顶部通知条 / 系统通知 ---------- */
function notifySrc() { return notifyFile || settings.notifyUrl || ''; }
function playNotify() {
  if (document.hidden) return;   /* 页面在后台/锁屏时不放前端提示音，铃声交给系统通知（见 sysNotify） */
  try { var src = notifySrc(); if (!src) return; var a = new Audio(src); a.__skip = 1; a.play().catch(function () {}); } catch (e) {}
}
var unread = {};   /* { 角色id: 未读条数 }，存在 settings 仓库的 unread 项里，刷新页面也在 */
async function loadUnread() { try { var r = await dbGet('settings', 'unread'); unread = (r && r.value) || {}; } catch (e) { unread = {}; } }
function saveUnread() { dbPut('settings', { key: 'unread', value: unread }).catch(function () {}); }
function badgeNode(n) { return h('span', { class: 'ubadge', text: n > 99 ? '99+' : String(n) }); }
/* 用户现在是不是正看着这个角色的聊天 */
function viewingChat(cid) { return !!(cur && cur.id === cid && s_chatActive() && !document.hidden); }
/* 刷新桌面「聊天」图标和角色列表上的红色数字 */
function refreshBadges() {
  var total = 0; Object.keys(unread).forEach(function (k) { total += unread[k] || 0; });
  document.querySelectorAll('.app[data-id="聊天"]').forEach(function (a) {
    var b = a.querySelector(':scope > .ubadge'); if (b) b.remove();
    if (total) a.appendChild(badgeNode(total));
  });
  document.querySelectorAll('#char-list .char[data-cid]').forEach(function (row) {
    var n = unread[row.getAttribute('data-cid')] || 0, b = row.querySelector('.ubadge'); if (b) b.remove();
    if (n) row.appendChild(badgeNode(n));
  });
  try { document.title = total ? '(' + total + ') 小手机' : '小手机'; } catch (e) {}
}
function clearUnread(cid) { if (unread[cid]) { delete unread[cid]; saveUnread(); refreshBadges(); } }
/* 角色的一条新消息到了，但用户没在看这个聊天 */
function notifyNewMsg(char, m, isFirst) {
  unread[char.id] = (unread[char.id] || 0) + 1; saveUnread(); refreshBadges();
  if (!isFirst) return;
  var text = msgToText(m).replace(/\n/g, ' ').slice(0, 60);
  if (document.hidden) { sysNotify(char, text); return; }
  showBanner(char, text);
}
var bannerTimer = null;
function showBanner(char, text) {
  var old = document.getElementById('msg-banner'); if (old) old.remove(); clearTimeout(bannerTimer);
  var b = h('div', { id: 'msg-banner', class: 'banner', onclick: function () { b.remove(); if (s_chatActive() && nav[nav.length - 1] === 's-chat') nav.pop(); openChat(char.id); } },
    avatarNode(char.avatar, char.name), h('div', { class: 'bn-main' }, h('b', { text: char.name }), h('span', { text: text })));
  document.body.appendChild(b); requestAnimationFrame(function () { b.classList.add('on'); });
  bannerTimer = setTimeout(function () { b.classList.remove('on'); setTimeout(function () { b.remove(); }, 300); }, 4500);
}
/* 页面在后台（切到别的 App / 锁屏）时的系统通知：要在「API设置」里打开并允许通知；不同浏览器支持不一样 */
function sysNotify(char, text) {
  /* APK 里（WebView 没有浏览器通知）：走安卓原生通知 */
  if (settings.sysNotify && window.PhoneNative && typeof window.PhoneNative.notify === 'function') { try { window.PhoneNative.notify(String(char.name || ''), String(text || ''), String(char.id)); } catch (e) {} return; }
  if (!settings.sysNotify || !('Notification' in window) || Notification.permission !== 'granted') return;
  var opt = { body: text, tag: 'chat-' + char.id, renotify: true, silent: false, data: { cid: char.id }, icon: /^data:image|^https?:/.test(char.avatar || '') ? char.avatar : undefined };
  function direct() { try { var n = new Notification(char.name, opt); n.onclick = function () { window.focus(); openChatFromOutside(char.id); n.close(); }; } catch (e) {} }
  /* 优先走 Service Worker 通知：点击后由 sw.js 把页面切到对应聊天（安卓 Chrome 也只支持这种） */
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker.getRegistration().then(function (reg) { if (reg && reg.showNotification) reg.showNotification(char.name, opt).catch(direct); else direct(); }, direct);
      return;
    }
  } catch (e) {}
  direct();
}
document.addEventListener('visibilitychange', function () { if (!document.hidden && cur && viewingChat(cur.id)) clearUnread(cur.id); });

/* ---------- 聊天记录搜索 / 导出 ---------- */
var searchHits = [], searchTimer = null;
$('b-search').onclick = function () { go('s-search'); };
onShow['s-search'] = function () { $('search-q').value = ''; $('search-d1').value = ''; $('search-d2').value = ''; runSearch(); setTimeout(function () { $('search-q').focus(); }, 320); };
function snippetNode(text, kw) {
  var t = String(text).replace(/\s+/g, ' '), i = kw ? t.toLowerCase().indexOf(kw) : -1, st = i > 30 ? i - 30 : 0, seg = t.slice(st, st + 120), d = h('div', { class: 'c' });
  if (st > 0) d.appendChild(document.createTextNode('…'));
  if (!kw) { d.appendChild(document.createTextNode(seg)); return d; }
  var low = seg.toLowerCase(), p = 0, j;
  while ((j = low.indexOf(kw, p)) !== -1) { d.appendChild(document.createTextNode(seg.slice(p, j))); d.appendChild(h('mark', { text: seg.slice(j, j + kw.length) })); p = j + kw.length; }
  d.appendChild(document.createTextNode(seg.slice(p))); return d;
}
async function runSearch() {
  var kw = $('search-q').value.trim().toLowerCase(), d1 = $('search-d1').value, d2 = $('search-d2').value;
  var from = d1 ? new Date(d1 + 'T00:00:00').getTime() : 0, to = d2 ? new Date(d2 + 'T23:59:59.999').getTime() : Infinity;
  var list = $('search-list'), cnt = $('search-count'); list.innerHTML = '';
  if (!kw && !d1 && !d2) { searchHits = []; cnt.textContent = '输入关键词，或选一个日期范围'; return; }
  var all = await pageMessages(cur.id, null, 1e9);
  searchHits = all.filter(function (m) {
    if (m.hidden || m.type === 'system' || m.type === 'pat') return false;
    if (m.ts < from || m.ts > to) return false;
    return !kw || msgToText(m).toLowerCase().indexOf(kw) !== -1;
  });
  cnt.textContent = '共 ' + searchHits.length + ' 条' + (searchHits.length > 200 ? '（列表只显示最新 200 条，导出包含全部）' : '') + (searchHits.length ? '，点一条跳到聊天里的位置' : '');
  searchHits.slice(-200).reverse().forEach(function (m) {
    list.appendChild(h('div', { class: 'item', onclick: function () { jumpToMsg(m.id); } },
      h('div', { class: 't' }, h('b', { text: m.role === 'user' ? '我' : cur.name }), h('span', { class: 'badge', text: fmtTime(m.ts).replace(/:\d\d$/, '') })),
      snippetNode(msgToText(m), kw)));
  });
}
function scheduleSearch() { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 250); }
$('search-q').addEventListener('input', scheduleSearch);
$('search-d1').addEventListener('change', runSearch); $('search-d2').addEventListener('change', runSearch);
async function jumpToMsg(id) {
  var all = await pageMessages(cur.id, null, 1e9), i = all.findIndex(function (m) { return m.id === id; }); if (i < 0) return;
  back();
  $('msgs').innerHTML = ''; oldest = null; lastShownTs = 0; pinUntil = 0;
  renderPage(all.slice(Math.max(0, i - 15)), false);
  var row = $('msgs').querySelector('.row[data-id="' + id + '"]');
  if (row) { row.scrollIntoView({ block: 'center' }); row.classList.add('hit'); setTimeout(function () { row.classList.remove('hit'); }, 2200); }
}
function exportHits(kind) {
  if (!searchHits.length) { toast('没有可导出的消息'); return; }
  var name = cur.name + '-聊天记录-' + new Date().toISOString().slice(0, 10);
  if (kind === 'json') downloadBlob(name + '.json', new Blob([JSON.stringify({ format: 'myphone-chat-export', character: cur.name, count: searchHits.length, messages: searchHits }, null, 1)], { type: 'application/json' }));
  else downloadBlob(name + '.txt', new Blob([searchHits.map(function (m) { return '[' + fmtTime(m.ts) + '] ' + (m.role === 'user' ? (cur.userNickname || '我') : cur.name) + '：' + msgToText(m); }).join('\n')], { type: 'text/plain' }));
  toast('已导出 ' + searchHits.length + ' 条');
}
$('search-exp-txt').onclick = function () { exportHits('txt'); };
$('search-exp-json').onclick = function () { exportHits('json'); };

/* ---------- 每个角色单独的聊天记录：条数统计 / 导出 / 导入（入口在角色设置里） ---------- */
function isRealMsg(m) { return !m.hidden && m.type !== 'system' && m.type !== 'pat'; }
/* 数一数聊了多少条（逐条读取，不把全部消息一次性装进内存） */
function chatStats(cid) {
  return new Promise(function (res, rej) {
    var idx = db.transaction('messages').objectStore('messages').index('byChar'), st = { total: 0, me: 0, ai: 0, first: 0, last: 0 };
    var q = idx.openCursor(IDBKeyRange.bound([cid, -Infinity, ''], [cid, Infinity, '￿']));
    q.onsuccess = function () {
      var c = q.result; if (!c) return res(st);
      var m = c.value; if (isRealMsg(m) && m.type !== 'recalled') { st.total++; if (m.role === 'user') st.me++; else st.ai++; if (!st.first || m.ts < st.first) st.first = m.ts; if (m.ts > st.last) st.last = m.ts; }
      c.continue();
    };
    q.onerror = function () { rej(q.error); };
  });
}
async function exportChatLog(c, light) {
  toast('正在导出…');
  try {
    var blobs = [], buf = [], bufLen = 0, realCount = 0, n = 0;
    function flush() { if (buf.length) { blobs.push(new Blob(buf)); buf = []; bufLen = 0; } }
    function push(s) { buf.push(s); bufLen += s.length; if (bufLen > 4000000) flush(); }
    push('{"format":"myphone-chat-export","version":1,"exportedAt":' + Date.now() + ',"character":' + JSON.stringify({ id: c.id, name: c.name }) + ',"messages":[');
    await new Promise(function (res, rej) {
      var idx = db.transaction('messages').objectStore('messages').index('byChar');
      var q = idx.openCursor(IDBKeyRange.bound([c.id, -Infinity, ''], [c.id, Infinity, '\uffff']));
      q.onsuccess = function () {
        try {
          var cur0 = q.result;
          if (!cur0) return res();
          var m = cur0.value;
          if (!m.hidden) {
            if (isRealMsg(m)) realCount++;
            if (light) m = stripMsgMedia(m);
            push((n ? ',' : '') + JSON.stringify(m));
            n++;
          }
          cur0.continue();
        } catch (e) { rej(e); }
      };
      q.onerror = function () { rej(q.error); };
    });
    push('],"count":' + realCount + '}'); flush();
    var rawBlob = new Blob(blobs, { type: 'application/json' });
    var gz = canGzip() ? await gzipBlob(rawBlob) : { blob: rawBlob, gz: false };
    var ext = gz.gz ? '.json.gz' : '.json';
    await downloadBlob(c.name + '-聊天记录-' + new Date().toISOString().slice(0, 10) + ext, gz.blob);
    toast('已导出 ' + realCount + ' 条消息（' + fmtMB(gz.blob.size) + '）');
  } catch (e) { toast('导出失败：' + e.message); }
}
function importChatLog(c, done) {
  var f = h('input', { type: 'file', accept: '.json,.gz,application/json,application/gzip' });
  f.addEventListener('change', async function () {
    var file = f.files[0]; if (!file) return;
    toast('正在读取文件…');
    var data;
    try {
      var rawTxt = (await isGzipFile(file)) ? await gunzipToText(file) : await file.text();
      data = JSON.parse(rawTxt.replace(/^\uFEFF/, ''));
    } catch (e) { toast('文件不是有效的 JSON（或解压失败）'); return; }
    var list = Array.isArray(data) ? data : (data && data.format === 'myphone-chat-export' ? data.messages : (data && data.format === 'myphone-v1' ? (data.messages || []).filter(function (m) { return m.characterId === c.id; }) : null));
    if (!list || !list.length) { toast('没找到聊天记录（需要本软件导出的聊天记录文件）'); return; }
    list = list.filter(function (m) { return m && m.role && m.ts && (m.type || m.content != null); });
    var n = list.filter(isRealMsg).length;
    openSheet([h('h3', { text: '导入 ' + n + ' 条消息到「' + c.name + '」' }), h('div', { class: 'hint', text: '合并：保留现有记录，只补上没有的（相同的消息不会重复）。覆盖：先清空这个角色现有的全部聊天记录再导入。' }),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn primary', text: '合并', onclick: function () { closeSheet(); run(false); } }),
        h('button', { class: 'btn danger', text: '覆盖', onclick: function () { closeSheet(); run(true); } }),
        h('button', { class: 'btn', text: '取消', onclick: closeSheet }))]);
    async function run(replace) {
      toast('导入中…');
      try {
        var have = {}, oldIds = [];
        await new Promise(function (res, rej) {
          var idx = db.transaction('messages').objectStore('messages').index('byChar');
          var q = idx.openCursor(IDBKeyRange.bound([c.id, -Infinity, ''], [c.id, Infinity, '\uffff']));
          q.onsuccess = function () {
            var cur0 = q.result; if (!cur0) return res();
            var m = cur0.value;
            if (replace) oldIds.push(m.id);
            else { have[m.id] = true; have[m.role + '|' + m.ts + '|' + (m.content || '').slice(0, 40)] = true; }
            cur0.continue();
          };
          q.onerror = function () { rej(q.error); };
        });
        if (replace) {
          for (var oi = 0; oi < oldIds.length; oi += 2000) await dbDelMany('messages', oldIds.slice(oi, oi + 2000));
        }
        var add = [];
        list.forEach(function (m) {
          var k = m.role + '|' + m.ts + '|' + (m.content || '').slice(0, 40); if (!replace && ((m.id && have[m.id]) || have[k])) return;
          var x = Object.assign({}, m, { characterId: c.id }); if (!x.id || (!replace && have[x.id])) x.id = uid(c.id); add.push(x);
        });
        for (var ai = 0; ai < add.length; ai += 2000) await dbBulkPut('messages', add.slice(ai, ai + 2000));
        iosAlert('导入完成', '已导入 ' + add.length + ' 条' + (list.length - add.length > 0 ? '，跳过重复 ' + (list.length - add.length) + ' 条' : ''));
        if (cur && cur.id === c.id) reloadChat();
        if (done) done();
      } catch (e) { toast('导入失败：' + e.message); }
    }
  });
  f.click();
}

