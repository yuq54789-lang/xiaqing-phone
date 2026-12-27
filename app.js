/* ---------- 心声页 ---------- */
var thoughtChar = null;
function openThoughts(c) { thoughtChar = c; go('s-thoughts'); }
async function charThoughts(cid) {
  return (await dbAllWithKeys('thoughts')).filter(function (r) { return r.value.characterId === cid; })
    .sort(function (a, b) { return b.value.ts - a.value.ts; });
}
async function renderThoughts() {
  var c = thoughtChar; if (!c) return;
  $('th-title').textContent = c.name + ' · 心声';
  var rows = await charThoughts(c.id), body = $('th-body'); body.innerHTML = '';
  if (!rows.length) { body.appendChild(h('div', { class: 'empty', text: '还没有心声。\n在「角色设置」里打开「自动更新心声」，之后 TA 每次回复你，都会顺带写一条（不额外请求）。' })); body.firstChild.style.whiteSpace = 'pre-line'; return; }
  var t = rows[0].value;
  body.appendChild(h('div', { class: 'th-card' }, h('div', { class: 'th-cap', text: '最新 · ' + fmtTime(t.ts).replace(/:\d\d$/, '') }),
    t.heartfeltVoice ? h('div', { class: 'th-voice', text: '“' + t.heartfeltVoice + '”' }) : null, t.randomJottings ? h('div', { class: 'th-jot', text: t.randomJottings }) : null));
  if (rows.length > 1) {
    body.appendChild(h('div', { class: 'group-title', text: '历史记录（' + (rows.length - 1) + '）' }));
    var g = h('div', { class: 'group' });
    rows.slice(1).forEach(function (r) {
      g.appendChild(h('div', { class: 'item', onclick: function () {
        openBottomSheet([h('h3', { text: fmtTime(r.value.ts).replace(/:\d\d$/, '') }), h('div', { class: 'th-voice', text: '“' + (r.value.heartfeltVoice || '') + '”' }), h('div', { class: 'th-jot', text: r.value.randomJottings || '' }),
          h('div', { class: 'btn-row', style: 'margin-top:12px' },
            h('button', { class: 'btn danger', text: '删除', onclick: async function () { closeSheet(); await dbDel('thoughts', r.key); renderThoughts(); } }),
            h('button', { class: 'btn', text: '关闭', onclick: closeSheet }))]);
      } }, h('div', { class: 't' }, h('b', { text: fmtTime(r.value.ts).replace(/:\d\d$/, '') })), h('div', { class: 'c', text: r.value.heartfeltVoice || r.value.randomJottings })));
    });
    body.appendChild(g);
  }
}
onShow['s-thoughts'] = renderThoughts;

/* ---------- 点角色头像：弹出云朵气泡，显示最新的心声和散记 ----------
 * 每次回复生成新心声时，如果云朵开着，会直接换成最新的；历史记录在聊天页右上角的心声图标里。 */
var cloudEl = null, cloudAnchor = null;
function closeCloud() { if (cloudEl) { cloudEl.remove(); cloudEl = null; cloudAnchor = null; } }
async function fillCloud() {
  if (!cloudEl || !cur) return;
  var el = cloudEl, cl = el.querySelector('.cloud'), rows = await charThoughts(cur.id), box = el.querySelector('.cloud-body');
  if (el !== cloudEl) return;
  box.innerHTML = '';
  var more = el.querySelector('.cl-more');
  if (!rows.length) {
    box.appendChild(h('div', { class: 'cl-cap', text: '💭 ' + cur.name + ' 的心声' }));
    box.appendChild(h('div', { class: 'cl-voice', text: '“…”' }));
    box.appendChild(h('div', { class: 'cl-jot', text: '（暂无随笔）' }));
    if (more) more.hidden = true;
  } else {
    var t = rows[0].value; if (more) more.hidden = false;
    box.appendChild(h('div', { class: 'cl-cap', text: '💭 ' + cur.name + ' 的心声 · ' + fmtTime(t.ts).replace(/:\d\d$/, '').slice(5) }));
    box.appendChild(h('div', { class: 'cl-voice', text: t.heartfeltVoice ? '“' + t.heartfeltVoice + '”' : '“…”' }));
    box.appendChild(h('div', { class: 'cl-jot', text: t.randomJottings || '（暂无随笔）' }));
  }
  placeCloud();
  if (cl) cl.style.visibility = '';   /* 内容填好、位置算好之后才显示，避免左上角闪一下 */
}
function placeCloud() {
  if (!cloudEl || !cloudAnchor) return;
  var r = cloudAnchor.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, cw = cloudEl.offsetWidth, ch = cloudEl.offsetHeight;
  var left = Math.max(10, Math.min(vw - cw - 10, r.left - 4)), top = r.bottom + 16, up = false;
  if (top + ch > vh - 70 && r.top - ch - 16 > 60) { top = r.top - ch - 16; up = true; }
  cloudEl.classList.toggle('up', up); cloudEl.style.left = left + 'px'; cloudEl.style.top = top + 'px';
  cloudEl.style.setProperty('--tail', Math.max(14, Math.min(cw - 30, r.left + r.width / 2 - left - 6)) + 'px');
}
['pointerdown', 'touchstart', 'mousedown'].forEach(function (ev) {   /* 点云朵以外任何地方都关（包括点消息气泡） */
  document.addEventListener(ev, function (e) {
    if (!cloudEl) return; var t = e.target;
    if (t && t.closest && t.closest('.cloud')) return;
    if (cloudAnchor && cloudAnchor.contains && cloudAnchor.contains(t)) return;
    closeCloud();
  }, true);
});
function showThoughtCloud(anchor) {
  if (cloudEl) { closeCloud(); return; }
  var shade = h('div', { class: 'cloud-shade' }), c = h('div', { class: 'cloud', style: 'visibility:hidden' }, h('i', { class: 't1' }), h('i', { class: 't2' }), h('div', { class: 'cloud-body' }),
    h('button', { type: 'button', class: 'cl-more', text: '查看全部心声 ›', onclick: function (e) { e.stopPropagation(); closeCloud(); openThoughts(cur); } }));
  shade.appendChild(c); document.body.appendChild(shade); cloudEl = shade; cloudAnchor = anchor;
  shade.addEventListener('pointerdown', function (e) { if (!e.target.closest('.cloud')) { e.preventDefault(); closeCloud(); } });
  shade.addEventListener('click', function (e) { if (!e.target.closest('.cloud')) closeCloud(); });
  fillCloud();
}
/* 新心声写进数据库后调用：云朵开着就换成最新的 */
function refreshThoughtCloud() { if (cloudEl) fillCloud(); }

/* ---------- 记忆页 / 总结 / 二次压缩 ---------- */
var sumBusy = {}, sumBlocked = {}, compBusy = {}, compBlocked = {};   /* sumBusy：同一角色同时只允许 1 个总结请求；sumBlocked / compBlocked：自动请求失败的时间，过一阵（总结 10 分钟、压缩 30 分钟）下一次回复才会再试一次 */
/* 取出一个角色的全部记忆，顺便把旧版数据迁移成新结构（只有发现旧字段才写库，之后不再重复） */
async function memLoad(cid) {
  var rows = await dbByIndex('memories', 'byChar', cid), puts = [], seen = {};
  rows.forEach(function (m) {
    if (m.roll) {   /* 旧版「前情提要」→ 阶段摘要（起点不详，写「截至…」） */
      m.stage = true; m.from = 0; m.to = Number(m.ptr) || Number(m.upTo) || m.ts; delete m.roll; delete m.ptr; delete m.upTo; delete m.chunk; puts.push(m); seen[m.id] = 1;
    } else if (m.chunk) { m.seg = true; delete m.chunk; puts.push(m); seen[m.id] = 1; }
  });
  /* 旧版「精炼」：最新一条（非常驻）精炼，取代它之前的逐条总结——和旧版一样，之前那些不再带，但留在记忆页里（归档） */
  var ref = null; rows.forEach(function (m) { if (m.kind === 'refined' && !m.core && !m.archived && (!ref || m.ts > ref.ts)) ref = m; });
  if (ref) rows.forEach(function (m) {
    if (m !== ref && m.kind === 'summary' && !m.seg && !m.stage && !m.core && !m.archived && (m.ts || 0) < ref.ts) { m.archived = true; m.mergedInto = ref.id; if (!seen[m.id]) puts.push(m); }
  });
  if (puts.length) await dbBulkPut('memories', puts);
  return rows;
}
/* 把几条摘要合并成一条阶段摘要：新条目先存，原条目只是标记成归档（不删），随时能撤销 */
async function memCompressApply(char, picks, text) {
  var starts = picks.map(function (m) { return Number(m.from) || Number(m.ts) || 0; }).filter(Boolean);
  var unknown = picks.some(function (m) { return m.stage && !(Number(m.from) > 0); });
  var fromTs = unknown || !starts.length ? 0 : Math.min.apply(null, starts), toTs = Math.max.apply(null, picks.map(memKey));
  var tagSeen = {}, mergedTags = [];
  picks.forEach(function (m) {
    (Array.isArray(m.tags) ? m.tags : []).forEach(function (tg) {
      var k = String(tg || '').trim().toLowerCase();
      if (k && !tagSeen[k] && mergedTags.length < 16) { tagSeen[k] = 1; mergedTags.push(String(tg).trim()); }
    });
  });
  var stage = { id: uid('mem'), characterId: char.id, kind: 'summary', stage: true, content: text, ts: Date.now(),
    from: fromTs, to: toTs, month: memMonth(fromTs || toTs), tags: mergedTags, merged: picks.map(function (m) { return m.id; }) };
  picks.forEach(function (m) { m.archived = true; m.mergedInto = stage.id; });
  await dbBulkPut('memories', [stage].concat(picks));
  return stage;
}
async function memUndoMerge(stage) {
  var rows = await dbByIndex('memories', 'byChar', stage.characterId), back = [];
  rows.forEach(function (m) { if (m.archived && m.mergedInto === stage.id) { delete m.archived; delete m.mergedInto; back.push(m); } });
  if (back.length) await dbBulkPut('memories', back);
  await dbDel('memories', stage.id);
  return back.length;
}
/* 草稿确认：把它从「待确认」变成正式记忆；它带的固定信息只在没有更新的版本时才写入 */
async function memConfirm(m) {
  if (m.profile != null) {
    var base = await dbGet('memories', 'profile-' + m.characterId), txt = String(m.profile || '').trim();
    if (txt && (!base || (base.srcTs || 0) <= (m.ts || 0))) await dbPut('memories', { id: 'profile-' + m.characterId, characterId: m.characterId, kind: 'profile', content: txt, ts: Date.now(), srcTs: m.ts || 0 });
  }
  delete m.pending; delete m.profile; await dbPut('memories', m);
}
/* 分层合并：只合并未压过的分段摘要（seg），已经封存的阶段/月度摘要（stage）永不二次重压！最新 3 条分段不动；优先按同一自然月打包 */
async function memAutoCompress(char) {
  if (settings.memAutoCompress === false || compBusy[char.id]) return;
  if (compBlocked[char.id] && Date.now() - compBlocked[char.id] < 30 * 60 * 1000) return;
  compBusy[char.id] = true;
  try {
    for (var pass = 0; pass < 2; pass++) {
      var auto = memCollect(await memLoad(char.id)).auto, at = memNum(settings.memCompressAt, 8000, 1000, 100000);
      var segs = auto.filter(function (m) { return !m.stage; });
      var segTotal = memChars(segs), total = memChars(auto);
      var cand = segs.slice(0, Math.max(0, segs.length - MEM_KEEP_NEWEST));
      if (cand.length < 2) break;
      if (segTotal <= at && !(total > at && cand.length >= 4)) break;
      var firstMonth = memMonthOf(cand[0]), picks = [], cum = 0;
      for (var i = 0; i < cand.length; i++) {
        var sameMon = firstMonth && memMonthOf(cand[i]) === firstMonth;
        if (picks.length >= 2 && !sameMon && (cum >= segTotal * 0.45 || picks.length >= 6)) break;
        if (picks.length >= 8) break;
        picks.push(cand[i]); cum += memText(cand[i]).length;
      }
      if (picks.length < 2) break;
      var target = Math.min(memNum(settings.memStageMax, 1500, 300, 6000), Math.max(400, Math.round(cum * 0.6)));
      var text = await memMerge(char, picks, target);
      if (text.length > cum * 0.95) throw new Error('压缩结果没有变短，已放弃');
      await memCompressApply(char, picks, text);
      toast('分段记忆已封存为阶段摘要（' + picks.length + ' 条 → 1 条，原细节已进归档库可按需唤起）');
    }
  } catch (e) {
    compBlocked[char.id] = Date.now();
    toast('自动合并旧记忆失败：' + String(e.message || e).slice(0, 60) + '（原记忆都还在，30 分钟后再试）');
  } finally { compBusy[char.id] = false; }
}
function memTypeName(m) {
  if (m.stage) return '合并摘要'; if (m.seg) return m.manual ? '分段摘要·手动' : '分段摘要';
  if (m.kind === 'note') return '手写'; if (m.core) return '常驻';
  return m.kind === 'refined' ? '旧·精炼' : '旧总结';
}
function memItem(m, tags) {
  var t = h('div', { class: 't' }, h('b', { text: memLabel(m) || fmtTime(m.ts).replace(/:\d\d$/, '') }));
  tags.forEach(function (g) { t.appendChild(h('span', { class: 'badge' + (g[1] ? ' ' + g[1] : ''), text: g[0] })); });
  return h('div', { class: 'item', onclick: function () { editMemory(m); } }, t, h('div', { class: 'c', text: memText(m) }));
}
var memShowArchived = false;
async function renderMemory() {
  if (!cur) return;
  var ch = cur; $('mem-title').textContent = ch.name + ' · 记忆';
  var rows = await memLoad(ch.id); if (!cur || cur.id !== ch.id) return;
  var C = memCollect(rows), body = $('mem-body'); body.innerHTML = '';
  var at = memNum(settings.memCompressAt, 8000, 1000, 100000), sp = memSplitHotCold(C.auto, settings.memHotDays, Date.now());
  var hotSet = {}; sp.hot.forEach(function (x) { hotSet[x.id] = 1; });
  var segCnt = C.auto.filter(function (m) { return !m.stage; }).length, stgCnt = C.auto.length - segCnt;
  body.appendChild(h('div', { class: 'group-title', text: '常驻带给 TA：固定信息 + 手写记忆 + 近 1 年过往摘要（常驻 ' + sp.hot.length + ' 条 ' + memChars(sp.hot) + ' 字' + (sp.cold.length ? '，已转冷 ' + sp.cold.length + ' 条' : '') + '；阶段 ' + stgCnt + ' + 分段 ' + segCnt + '）。满 1 年的阶段摘要会自动转冷省 token，聊到「去年/具体年份月份」或关键词时自动唤起。' }));
  var pg = h('div', { class: 'group' });
  pg.appendChild(h('div', { class: 'item', onclick: function () { editProfile(ch); } },
    h('div', { class: 't' }, h('b', { text: '固定信息' }), h('span', { class: 'badge on', text: '每次都带' })),
    h('div', { class: 'c', text: C.profile && memText(C.profile) ? memText(C.profile) : '还没有。自动总结几次后会自动整理出来（称呼、生日、喜好、忌口、约定……），也可以点这里自己写。' })));
  body.appendChild(pg);
  if (C.pending.length) {
    var pend = h('div', { class: 'group' });
    pend.appendChild(h('div', { class: 'item' }, h('div', { class: 't' }, h('b', { text: '待确认 ' + C.pending.length + ' 条' }), h('span', { class: 'badge', text: '确认前不会带给 TA' })),
      h('div', { class: 'btn-row', style: 'margin-top:6px' }, h('button', { class: 'btn primary', text: '全部确认', onclick: async function () {
        for (var i = 0; i < C.pending.length; i++) await memConfirm(C.pending[i]); toast('已全部加入记忆'); renderMemory(); await memAutoCompress(ch); if ($('s-memory').classList.contains('active') && cur && cur.id === ch.id) renderMemory(); } }))));
    C.pending.slice().reverse().forEach(function (m) { pend.appendChild(memItem(m, [['待确认', 'acc'], [memTypeName(m)]])); });
    body.appendChild(pend);
  }
  if (C.manual.length) {
    var mg = h('div', { class: 'group' });
    C.manual.slice().reverse().forEach(function (m) { mg.appendChild(memItem(m, [[memTypeName(m)], ['每次都带', 'on']])); });
    body.appendChild(mg);
  }
  if (C.auto.length) {
    var ag = h('div', { class: 'group' });
    C.auto.slice().reverse().forEach(function (m) { ag.appendChild(memItem(m, [[memTypeName(m), m.stage ? 'acc' : ''], hotSet[m.id] ? ['每次都带', 'on'] : ['满1年转冷·按需唤起']])); });
    body.appendChild(ag);
  }
  if (!C.manual.length && !C.auto.length && !C.pending.length) body.appendChild(h('div', { class: 'empty', text: '还没有记忆。点「总结」手动生成，或在角色设置里开启自动总结。' }));
  if (C.archived.length) {
    body.appendChild(h('div', { class: 'group-title', style: 'cursor:pointer', text: (memShowArchived ? '▾ ' : '▸ ') + '已归档细节库 ' + C.archived.length + ' 条（平时不占字数，聊到相关词或月份时自动唤起；点一下展开/收起）', onclick: function () { memShowArchived = !memShowArchived; renderMemory(); } }));
    if (memShowArchived) { var rg = h('div', { class: 'group' }); C.archived.slice().reverse().forEach(function (m) { rg.appendChild(memItem(m, [['已归档'], [memTypeName(m)]])); }); body.appendChild(rg); }
  }
}
onShow['s-memory'] = renderMemory;
async function editProfile(ch) {
  var p = await dbGet('memories', 'profile-' + ch.id);
  textSheet('固定信息', p ? memText(p) : '', [
    { text: '保存', cls: 'primary', fn: async function (v) {
      var t = v.trim();
      if (!t) await dbDel('memories', 'profile-' + ch.id);
      else await dbPut('memories', { id: 'profile-' + ch.id, characterId: ch.id, kind: 'profile', content: t, ts: Date.now(), srcTs: Date.now() });
      if (cur && cur.id === ch.id) renderMemory(); } },
    { text: '取消' }], '每行一条：称呼、生日、喜好、忌口、重要的人、长期约定……每次聊天都会带给 TA。你改完后，下次自动总结会在你这份的基础上更新；留空保存就是清空。');
}
function editMemory(m) {
  var btns = [];
  if (m.pending) btns.push({ text: '确认加入记忆', cls: 'primary', fn: async function (v) { m.content = v; await memConfirm(m); renderMemory(); toast('已加入记忆'); var ch = (cur && cur.id === m.characterId) ? cur : await dbGet('characters', m.characterId); if (ch) { await memAutoCompress(ch); if ($('s-memory').classList.contains('active') && cur && cur.id === ch.id) renderMemory(); } } });
  btns.push({ text: '保存', cls: m.pending ? '' : 'primary', fn: async function (v) { m.content = v; await dbPut('memories', m); renderMemory(); } });
  if (m.stage && m.merged && m.merged.length) btns.push({ text: '撤销合并', fn: async function () { var n = await memUndoMerge(m); renderMemory(); toast('已恢复合并前的 ' + n + ' 条'); } });
  if (m.archived) btns.push({ text: '恢复这一条', fn: async function () { delete m.archived; delete m.mergedInto; await dbPut('memories', m); renderMemory(); toast('已恢复，会重新带给 TA'); } });
  if ((m.kind === 'note' || m.core) && !m.pending && !m.archived) btns.push({ text: '转为分段摘要', fn: async function (v) { m.content = v; m.kind = 'summary'; m.seg = true; m.manual = true; delete m.core; m.from = 0; m.to = m.ts || Date.now(); await dbPut('memories', m); renderMemory(); toast('已转成分段摘要：不再常驻，会进过往摘要，攒多了可被合并'); } });
  if (m.seg && !m.stage && !m.archived && !m.pending && m.manual) btns.push({ text: '转为常驻手写', fn: async function (v) { m.content = v; m.kind = 'note'; delete m.seg; delete m.manual; await dbPut('memories', m); renderMemory(); toast('已转成常驻手写，每次都带，不会被合并'); } });
  /* 最新一条自动摘要：删掉后把总结指针退回这段的起点，才能重新总结（否则这段会被当成已总结） */
  var canRewind = m.seg && !m.stage && !m.archived && !m.manual && Number(m.from) > 0 && cur && cur.id === m.characterId && (cur.lastSummaryTs || 0) === Number(m.to);
  if (canRewind) btns.push({ text: '删除并重新总结这段', cls: 'danger', fn: async function () {
    await dbDel('memories', m.id); cur.lastSummaryTs = Number(m.from) - 1; await dbPut('characters', cur); renderMemory();
    toast('已删除，总结指针已退回；点「总结」会重新总结这段'); } });
  btns.push({ text: canRewind ? '仅删除（指针不动）' : '删除', cls: 'danger', fn: async function () { await dbDel('memories', m.id); renderMemory(); } });
  btns.push({ text: '取消' });
  textSheet('编辑记忆', m.content, btns, m.stage ? '这是几条摘要合并出来的。「撤销合并」会删掉它，并把原来的几条恢复。' : (m.archived ? '这一条已经被合并进别的摘要，不会带给 TA；「恢复这一条」会让它重新生效（可能和合并后的内容有重复）。' : (canRewind ? '这是最新一条自动摘要。如果内容有问题：「删除并重新总结这段」会把总结指针退回这段的起点；「仅删除」则指针不动，这段原话不会再被总结。' : '')));
}
function dayVal(ts) { var d = new Date(ts), p = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
/* 手动写一条分段摘要：和自动总结出来的一样进「过往摘要」，按日期排序，攒多了会被合并。
 * 填「覆盖条数」：就是总结指针之后最早的 N 条，指针按条数前移（和点「总结」一样）；不填就按日期，默认不动指针 */
function addSegSheet() {
  var ch = cur; if (!ch) return;
  var st = 'width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--bg);color:inherit';
  var nIn = h('input', { type: 'number', min: '1', placeholder: '覆盖条数（推荐）：例 30', style: st + ';margin-bottom:8px' });
  var a = h('input', { type: 'date', value: dayVal(Date.now()), style: st }), b = h('input', { type: 'date', value: dayVal(Date.now()), style: st });
  var ta = h('textarea', { placeholder: '例：11月3日，A 和 B 约定周末去看海；B 因工作的事情绪低落，A 安慰了她。' });
  var mv = h('input', { type: 'checkbox' });
  openSheet([h('h3', { text: '新增分段摘要' }),
    h('div', { class: 'hint', style: 'color:var(--sub);font-size:12px;margin-bottom:8px', text: '和自动总结的一样放进「过往摘要」：每次都带给 TA，不常驻，攒多了会被合并。\n推荐填「覆盖条数」：就是总结指针之后最早的那几条，写完指针自动往前走，自动总结不会再重复这段。不填条数就用下面的日期，默认不动指针。' }),
    nIn, h('div', { style: 'display:flex;gap:8px;margin-bottom:8px' }, a, b), ta,
    h('label', { style: 'display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px' }, mv, h('span', { text: '按日期保存时，也把总结指针推到结束日期之后' })),
    h('div', { class: 'btn-row', style: 'margin-top:10px' },
      h('button', { class: 'btn primary', text: '保存', onclick: async function () {
        var v = ta.value.trim(); if (!v) { toast('先写点内容'); return; }
        var f, t, cnt = 0, move = mv.checked, n = Math.floor(Number(nIn.value));
        if (n > 0) {
          var cand = (await pageMessages(ch.id, null, 400)).filter(function (x) { return x.ts > (ch.lastSummaryTs || 0) && !x.hidden && x.type !== 'system' && x.type !== 'pat'; }).slice(0, n);
          if (!cand.length) { toast('总结指针之后没有可覆盖的消息'); return; }
          f = cand[0].ts; t = cand[cand.length - 1].ts; cnt = cand.length; move = true;
        } else {
          f = new Date((a.value || dayVal(Date.now())) + 'T00:00:00').getTime(); t = new Date((b.value || a.value || dayVal(Date.now())) + 'T23:59:59').getTime();
          if (!isFinite(f) || !isFinite(t)) { toast('日期不对'); return; }
          if (f > t) { var x = f; f = t; t = x; }
        }
        closeSheet();
        await dbPut('memories', { id: uid('mem'), characterId: ch.id, kind: 'summary', seg: true, manual: true, content: v, ts: Date.now(), from: f, to: t, n: cnt });
        if (move && t > (ch.lastSummaryTs || 0)) { ch.lastSummaryTs = t; await dbPut('characters', ch); }
        if (cur && cur.id === ch.id) renderMemory(); toast(cnt ? '分段摘要已添加（覆盖 ' + cnt + ' 条，总结指针已前移）' : '分段摘要已添加');
      } }), h('button', { class: 'btn', text: '取消', onclick: closeSheet }))]);
}
$('b-mem-add').onclick = function () {
  menuSheet('新增记忆', [
    ['分段摘要（进过往摘要，不常驻）', addSegSheet],
    ['手写记忆（常驻，每次都带）', function () {
      textSheet('新增手写记忆', '', [{ text: '保存', cls: 'primary', fn: async function (v) {
        if (!v.trim()) return;
        await dbPut('memories', { id: uid('mem'), characterId: cur.id, content: v.trim(), ts: Date.now(), kind: 'note' }); renderMemory();
      } }, { text: '取消' }], '手写的记忆每次都会带给 TA，不会被自动合并（适合核心设定、底线规则、你想让 TA 一直记得的事）。想让它只是一段过往经历，请选「分段摘要」。');
    }]
  ]);
};
/* 要总结的原话：总结指针之后、且已经溢出「短期窗口」的那些（最近 W 条留在窗口里，不总结） */
async function sumCandidates(char) {
  var P = ctxParams(char), ptr = char.lastSummaryTs || 0;
  /* 取的条数跟着步长走：步长调大、或总结失败积压时，也不会漏掉最旧的原话 */
  var all = (await pageMessages(char.id, null, Math.max(400, P.S + P.W + 200))).filter(function (m) { return m.ts > ptr && !m.hidden && m.type !== 'system' && m.type !== 'pat'; });
  return { P: P, all: all, older: all.slice(0, Math.max(0, all.length - P.W)) };
}
async function summarizeNow(char, silent, force) {
  if (sumBusy[char.id]) { if (!silent) toast('正在总结中，请稍等'); return false; }
  sumBusy[char.id] = true;
  try {
    var c0 = await sumCandidates(char);
    if (c0.older.length < (force ? 1 : c0.P.S)) { if (!silent) toast('最近的消息都还在短期窗口里，暂时不用总结'); return false; }
    var batch = c0.older.slice(0, c0.P.S);   /* 一次归纳的条数 = 该角色设置的步长（角色设置没填就用全局步长） */
    var rows = await memLoad(char.id), prior = memProfilePrior(rows, char.id);
    var sm = await memSummarizeSafe(char, batch, prior);   /* 只请求这 1 次 */
    var now = Date.now(), last = batch[batch.length - 1].ts, changed = sm.profile != null && sm.profile !== prior;
    var rec = { id: uid('mem'), characterId: char.id, kind: 'summary', seg: true, content: sm.seg, tags: sm.tags || [], month: memMonth(batch[0].ts), ts: now, from: batch[0].ts, to: last, n: batch.length };
    if (settings.memConfirm) { rec.pending = true; if (changed) rec.profile = sm.profile; }
    else if (changed) await dbPut('memories', { id: 'profile-' + char.id, characterId: char.id, kind: 'profile', content: sm.profile, ts: now, srcTs: now });
    await dbPut('memories', rec);
    char.lastSummaryTs = last; await dbPut('characters', char);   /* 成功了才移动指针；失败就原样保留，不丢内容 */
    sumBlocked[char.id] = false;
    return true;
  } finally { sumBusy[char.id] = false; }
}
async function runSummary(char, auto) {
  if (!auto) toast('正在总结…');
  try {
    if (await summarizeNow(char, auto, !auto)) {
      toast(settings.memConfirm ? '新摘要已生成，等你在记忆页确认' : (auto ? '已自动整理记忆' : '记忆已整理'));
      if (!settings.memConfirm) await memAutoCompress(char);
    }
    if ($('s-memory').classList.contains('active') && cur && cur.id === char.id) renderMemory();
  } catch (e) {
    if (auto) sumBlocked[char.id] = Date.now();   /* 记下失败时间：10 分钟内不再自动请求，过了再试一次 */
    showError(e, { label: (auto ? '自动总结失败' : '总结失败') + '。点「重试」会再请求 1 次。', retry: function () { sumBlocked[char.id] = false; runSummary(char, false); } });
  }
}
$('b-mem-sum').onclick = function () { runSummary(cur, false); };
async function maybeAutoSummarize(char) {
  try {
    var am = char.autoMemory || {};
    if (!am.enabled || sumBusy[char.id] || (sumBlocked[char.id] && Date.now() - sumBlocked[char.id] < 10 * 60 * 1000)) return;
    var c0 = await sumCandidates(char);
    if (c0.older.length >= c0.P.S) runSummary(char, true);   /* 溢出窗口的原话攒够一个步长，才静默总结 */
  } catch (e) { toast('自动总结检查失败：' + e.message.slice(0, 60)); }
}
/* 精炼 = 手动封存：只合并还没压过的分段摘要，已封存的阶段/月度摘要不再反复重压；原条目进入归档细节库 */
$('b-mem-refine').onclick = async function () {
  var ch = cur, allAuto = memCollect(await memLoad(ch.id)).auto;
  var picks = allAuto.filter(function (m) { return !m.stage; });
  if (picks.length < 2) { toast('没有需要合并的分段摘要（已封存的阶段摘要不会重复压缩）'); return; }
  var total = memChars(picks);
  var inp = h('input', { type: 'number', value: Math.min(memNum(settings.memStageMax, 1500, 300, 6000), Math.max(400, Math.round(total * 0.6))), style: 'width:100%;border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--bg)' });
  openSheet([h('h3', { text: '精炼分段摘要' }), h('div', { class: 'hint', style: 'color:var(--sub);font-size:13px;margin-bottom:8px', text: '只合并还没封存过的 ' + picks.length + ' 条分段摘要（共 ' + total + ' 字），之前已经封存的月度/阶段摘要不会被反复重压。原来的几条会进归档细节库，聊到时仍可自动唤起。目标字数：' }), inp,
    h('div', { class: 'btn-row', style: 'margin-top:10px' },
      h('button', { class: 'btn primary', text: '开始精炼', onclick: async function () {
        var target = memNum(inp.value, 1500, 100, 8000); closeSheet(); toast('正在精炼…');
        try {
          var out = await memMerge(ch, picks, target);
          textSheet('精炼结果（可编辑）', out, [
            { text: '确认合并', cls: 'primary', fn: async function (v) {
              if (!v.trim()) return; await memCompressApply(ch, picks, v.trim()); if (cur && cur.id === ch.id) renderMemory(); iosAlert('已合并', '已合并成 1 条，原来的 ' + picks.length + ' 条已归档'); } },
            { text: '放弃' }], '确认后，这一条会取代原来的几条带给 TA；原条目归档在记忆页最下面。');
        } catch (e) { openSheet([h('h3', { text: '精炼失败' }), h('pre', { text: e.message }), h('button', { class: 'btn', text: '关闭', onclick: closeSheet })]); }
      } }), h('button', { class: 'btn', text: '取消', onclick: closeSheet }))]);
};

/* ---------- 角色设置 ---------- */
function field(label, input, hint) { return h('div', { class: 'field' }, h('label', { text: label }), input, hint ? h('div', { class: 'hint', text: hint }) : null); }
function switchEl(checked, onchange) {
  var i = h('input', { type: 'checkbox' }); i.checked = !!checked; if (onchange) i.addEventListener('change', function () { onchange(i.checked); });
  return { el: h('label', { class: 'switch' }, i, h('i')), input: i };
}
function pickAvatar(cb) {
  var inp = h('input', { type: 'file', accept: 'image/*' });
  inp.onchange = function () {
    var f = inp.files[0]; if (!f) return;
    var img = new Image(), url = URL.createObjectURL(f);
    img.onload = function () {
      var k = Math.min(1, 256 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      cb(cv.toDataURL('image/jpeg', 0.88));
    };
    img.onerror = function () { toast('图片读取失败'); };
    img.src = url;
  };
  inp.click();
}
var editing = null, charOffWas = false;
async function editChar(cid) {
  editing = await dbGet('characters', cid);
  go('s-char');
}
onShow['s-char'] = async function () {
  if (!editing) return;
  var c = editing, body = $('char-body'); body.innerHTML = '';
  var books = await dbAll('worldBooks'), presets = await dbAll('userPersonas');
  var f = {
    name: h('input', { type: 'text', value: c.name }),
    realName: h('input', { type: 'text', value: c.realName || '' }),
    userNickname: h('input', { type: 'text', value: c.userNickname || '' }),
    userPersona: h('textarea', {}), persona: h('textarea', { style: 'min-height:220px' }),
    ctx: h('input', { type: 'number', value: c.contextLimit || '', placeholder: '默认 ' + (settings.ctxWindow || 25) }),
    interval: h('input', { type: 'number', value: (c.autoMemory && c.autoMemory.step) || '', placeholder: '默认 ' + (settings.ctxStep || 30) })
  };
  f.userPersona.value = c.userPersona || ''; f.persona.value = c.persona || '';
  var auto = switchEl(c.autoMemory && c.autoMemory.enabled);
  var thAuto = switchEl(c.autoThought && c.autoThought.enabled), thInject = switchEl(c.injectThought);
  charOffWas = !!c.offlineMode;
  var aiVoiceOn = switchEl(!!c.aiVoice, function () {});
  var offPresets = await dbAll('offlinePresets');
  var offOn = switchEl(c.offlineMode, function (v) { offBox.hidden = !v; });
  var offMin = h('input', { type: 'number', min: '1', value: (c.offlineWords && c.offlineWords.min) || 200 });
  var offMax = h('input', { type: 'number', min: '1', value: (c.offlineWords && c.offlineWords.max) || 600 });
  var offSel = h('select', {}, h('option', { value: '', text: '不使用预设（只用内置写作要求）' }));
  offPresets.forEach(function (p) { var o = h('option', { value: p.id, text: p.name || '未命名' }); if (p.id === c.offlinePresetId) o.selected = true; offSel.appendChild(o); });
  var offBox = h('div', {}, field('回复字数：最少', offMin), field('回复字数：最多', offMax, '线下模式像写小说，字数会作为要求写进提示词；字数越多越费 token'),
    field('线下预设', offSel, offPresets.length ? '预设在桌面「预设」里新建、导入和导出' : '还没有预设，可以去桌面「预设」里新建或导入'));
  offBox.hidden = !c.offlineMode;
  var av = { avatar: c.avatar || null, userAvatar: c.userAvatar || null };
  function avRow(label, key, nm) {
    var row = h('div', { class: 'av-pick' });
    function draw() {
      row.innerHTML = '';
      row.appendChild(avatarNode(av[key], nm));
      row.appendChild(h('div', { style: 'flex:1', text: label }));
      row.appendChild(h('button', { type: 'button', class: 'btn', text: '更换', onclick: function () { pickAvatar(function (d) { av[key] = d; draw(); }); } }));
      if (av[key]) row.appendChild(h('button', { type: 'button', class: 'btn', text: '移除', onclick: function () { av[key] = null; draw(); } }));
    }
    draw(); return row;
  }
  var cats = await dbAll('stickerCategories'), allSt = await dbAll('stickers');
  var sel = h('select', {}, h('option', { value: '', text: '套用我的人设预设…' }));
  presets.forEach(function (p) { sel.appendChild(h('option', { value: p.id, text: (p.persona || '').slice(0, 24) || p.id })); });
  sel.onchange = function () { var p = presets.find(function (x) { return x.id === sel.value; }); if (p) f.userPersona.value = p.persona; sel.value = ''; };
  body.appendChild(h('div', { class: 'group' }, avRow('角色头像', 'avatar', c.name), avRow('我的头像', 'userAvatar', '我')));
  body.appendChild(h('div', { class: 'group' }, field('显示名', f.name), field('角色真名（写进提示词）', f.realName), field('角色称呼你为', f.userNickname)));
  body.appendChild(h('div', { class: 'group-title', text: '角色设定' }));
  body.appendChild(h('div', { class: 'group' }, field('角色人设', f.persona, '放进系统提示词最前面，决定角色是谁、怎么说话。')));
  body.appendChild(h('div', { class: 'group-title', text: '你的人设' }));
  body.appendChild(h('div', { class: 'group' }, field('你在 TA 面前是谁', f.userPersona), presets.length ? field('', sel) : null));
  body.appendChild(h('div', { class: 'group-title', text: '上下文与记忆' }));
  body.appendChild(h('div', { class: 'group' }, field('短期窗口：每次带多少条最近的原话（留空用全局）', f.ctx),
    h('div', { class: 'field inline' }, h('div', {}, h('label', { text: '自动总结记忆' }), h('div', { class: 'hint', text: '开启后：未总结的原话攒到「窗口 + 步长」条时，后台静默把最旧的一批并进「前情提要」，并从短期窗口移出（聊天记录本身不删）。' })), auto.el), field('总结步长：溢出多少条总结一次（留空用全局）', f.interval)));
  body.appendChild(h('div', { class: 'group-title', text: '语音' }));
  body.appendChild(h('div', { class: 'group' }, h('div', { class: 'field inline' }, h('div', {}, h('label', { text: '允许角色发语音' }), h('div', { class: 'hint', text: '角色偶尔会发语音气泡：说的话直接带在回复里（不额外请求），点语音气泡用「设置 → 语音合成（TTS）」里填的接口合成并播放，合成过的会缓存，重复点不再消耗额度。没配置 TTS 就不能播放。线下模式不会发。' })), aiVoiceOn.el)));
  body.appendChild(h('div', { class: 'group-title', text: '线下模式（小说式长文回复）' }));
  body.appendChild(h('div', { class: 'group' }, h('div', { class: 'field inline' }, h('div', {}, h('label', { text: '开启线下模式' }), h('div', { class: 'hint', text: '开启后角色用小说式长文回复，不拆气泡、不发表情包' })), offOn.el), offBox));
  var pinOn = switchEl(!!c.pinned, function () {});
  body.appendChild(h('div', { class: 'group' }, h('div', { class: 'field inline' }, h('div', {}, h('label', { text: '置顶' }), h('div', { class: 'hint', text: '在聊天列表里排在最上面（列表里长按这个角色也能置顶）' })), pinOn.el)));
  body.appendChild(h('div', { class: 'group-title', text: '时间感知' }));
  var taOn = switchEl(c.timeAware !== false, function () {});
  var tzSel = h('select', {}); [['', '跟随我的设备'], ['Asia/Shanghai', '北京时间 UTC+8'], ['Asia/Tokyo', '东京 UTC+9'], ['Asia/Seoul', '首尔 UTC+9'], ['Asia/Singapore', '新加坡 UTC+8'], ['Europe/London', '伦敦'], ['Europe/Paris', '巴黎'], ['America/New_York', '纽约'], ['America/Los_Angeles', '洛杉矶'], ['Australia/Sydney', '悉尼']].forEach(function (o) { tzSel.appendChild(h('option', { value: o[0], text: o[1] })); });
  tzSel.value = c.timeZone || '';
  body.appendChild(h('div', { class: 'group' },
    h('div', { class: 'field inline' }, h('div', {}, h('label', { text: '让角色感知时间' }), h('div', { class: 'hint', text: '开启后 TA 知道现在几点、星期几，以及距离上次聊天隔了多久（隔太久会自然问候）；不会多请求，只多几行提示词' })), taOn.el),
    field('TA 所在时区', tzSel)));
  body.appendChild(h('div', { class: 'group-title', text: '心声（点聊天里角色的头像查看）' }));
  body.appendChild(h('div', { class: 'group' },
    h('div', { class: 'field inline' }, h('div', {}, h('label', { text: '每次回复都更新心声' }), h('div', { class: 'hint', text: '心声跟着 TA 的回复一起生成，不会多发一次请求；只是每次回复末尾多一小段' })), thAuto.el),
    h('div', { class: 'field inline' }, h('div', {}, h('label', { text: '让角色知道自己的心声' }), h('div', { class: 'hint', text: '把最新心声放进提示词，言行会更一致，但会多花一点 token' })), thInject.el)));
  var moOn = switchEl(c.momentsOn === true);
  body.appendChild(h('div', { class: 'group-title', text: '朋友圈' }));
  body.appendChild(h('div', { class: 'group' },
    h('div', { class: 'field inline' }, h('div', {}, h('label', { text: '让 TA 参与朋友圈' }), h('div', { class: 'hint', text: '开启后，TA 每次回复你时会顺带看一眼朋友圈，可能发动态、点赞、评论你的动态；全部并进同一次请求，不会多发请求，只是提示词多一小段（最近 6 条动态）' })), moOn.el)));
  var wOn = switchEl(c.watchOn === true);
  body.appendChild(h('div', { class: 'group-title', text: '看手机' }));
  body.appendChild(h('div', { class: 'group' },
    h('div', { class: 'field inline' }, h('div', {}, h('label', { text: '让 TA 看我的手机' }), h('div', { class: 'hint', text: '需要 APK 里的无障碍服务。打开后，每次回复你时顺手带上你这段时间的手机使用摘要（几百字），不多发请求。详情见桌面「看手机」' })), wOn.el)));
  var peOn = switchEl(c.periodOn === true);
  body.appendChild(h('div', { class: 'group-title', text: '经期' }));
  body.appendChild(h('div', { class: 'group' },
    h('div', { class: 'field inline' }, h('div', {}, h('label', { text: '让 TA 知道我的经期' }), h('div', { class: 'hint', text: '打开后提示词里多一句你现在处于哪个阶段（来自桌面「经期」的记录），TA 会更体贴；不多发请求' })), peOn.el)));
  body.appendChild(h('div', { class: 'group-title', text: '挂载世界书' }));
  var wbPick = multiPick('选择要挂载的世界书', books.map(function (b) { return { id: b.id, name: b.name, sub: (b.entries || []).length + ' 条' }; }), c.worldBookIds || [], '还没有世界书');
  body.appendChild(h('div', { class: 'group' }, wbPick.el));
  body.appendChild(h('div', { class: 'group-title', text: '角色可以发的表情包分类' }));
  var counts = {}; allSt.forEach(function (s) { var k = String(s.categoryId); counts[k] = (counts[k] || 0) + 1; });
  var stOpts = cats.concat(counts['null'] ? [{ id: 'null', name: '未分类' }] : []).map(function (ct) { return { id: String(ct.id), name: ct.name, sub: String(counts[String(ct.id)] || 0) }; });
  var stPick = multiPick('选择角色可以发的表情包分类', stOpts, c.stickerCategoryIds == null ? stOpts.map(function (o) { return o.id; }) : c.stickerCategoryIds, allSt.length ? '还没有表情包分类' : '还没有表情包（聊天页左下角 ☺ 可以添加）');
  body.appendChild(h('div', { class: 'group' }, stPick.el));
  body.appendChild(h('div', { class: 'group-title', text: '聊天记录' }));
  var statEl = h('div', { class: 'stat-line', text: '统计中…' });
  function fillStat() { chatStats(c.id).then(function (st) { statEl.textContent = st.total ? '共聊了 ' + st.total + ' 条（你 ' + st.me + ' · ' + c.name + ' ' + st.ai + '）\n从 ' + fmtTime(st.first).slice(0, 16) + ' 到 ' + fmtTime(st.last).slice(0, 16) : '还没有聊天记录'; statEl.style.whiteSpace = 'pre-line'; }); }
  fillStat();
  body.appendChild(h('div', { class: 'group' }, statEl, h('div', { class: 'btn-row' },
    h('button', { type: 'button', class: 'btn', text: '导出聊天记录', onclick: function () { menuSheet('导出「' + c.name + '」的聊天记录', [['完整导出（含图片和语音）', function () { exportChatLog(c, false); }], ['精简导出（不含图片和语音文件，更小）', function () { exportChatLog(c, true); }]]); } }),
    h('button', { type: 'button', class: 'btn', text: '导入聊天记录', onclick: function () { importChatLog(c, fillStat); } })),
    h('div', { class: 'hint', text: '只针对这个角色。导出的文件可以导入到同一个角色，或换设备后导回来。' })));
  body.appendChild(h('div', { class: 'btn-row' }, h('button', { class: 'btn danger', text: '删除这个角色', onclick: function () {
    confirmSheet('删除「' + c.name + '」及其全部聊天和记忆？', '删除', async function () {
      try {
        try { await dbDel('playlists', 'pl-' + c.id); } catch (e) {}
        if (mu.together === c.id) muUnbind();
        var all = await pageMessages(c.id, null, 1e9);
        var mems = await dbByIndex('memories', 'byChar', c.id);
        var moAll = await dbAll('moments');
        dbDirty = true;
        var tx = db.transaction(['messages', 'memories', 'characters', 'moments'], 'readwrite');
        all.forEach(function (m) { tx.objectStore('messages').delete(m.id); });
        mems.forEach(function (m) { tx.objectStore('memories').delete(m.id); });
        moAll.forEach(function (m) {   /* TA 发的动态删掉；TA 在别人动态下的赞和评论也拿掉 */
          if (m.authorId === c.id) { tx.objectStore('moments').delete(m.id); return; }
          var n1 = (m.likes || []).length, n2 = (m.comments || []).length;
          m.likes = (m.likes || []).filter(function (x) { return x !== c.id; });
          m.comments = (m.comments || []).filter(function (x) { return x.authorId !== c.id; });
          if (m.likes.length !== n1 || m.comments.length !== n2) { m.seen = {}; tx.objectStore('moments').put(m); }
        });
        tx.objectStore('characters').delete(c.id);
        await new Promise(function (res, rej) { tx.oncomplete = res; tx.onerror = tx.onabort = function () { rej(tx.error || new Error('事务中断')); }; });
        clearUnread(c.id);
        if (cur && cur.id === c.id) cur = null;
        editing = null; nav = ['s-home', 's-list']; activate('s-list'); syncHist(); iosAlert('已删除', '角色已删除');
      } catch (e) {
        toast('删除失败：' + (e && e.message ? e.message : e));
      }
    }, true);
  } })));
  editing._collect = function () {
    c.name = f.name.value.trim() || '未命名'; c.realName = f.realName.value.trim() || c.name;
    c.userNickname = f.userNickname.value.trim(); c.persona = f.persona.value; c.userPersona = f.userPersona.value;
    c.contextLimit = Number(f.ctx.value) > 0 ? Number(f.ctx.value) : null;
    c.autoMemory = { enabled: auto.input.checked, interval: (c.autoMemory && c.autoMemory.interval) || 20, step: Number(f.interval.value) > 0 ? Number(f.interval.value) : null };
    c.worldBookIds = wbPick.get();
    var on = stPick.get();
    c.stickerCategoryIds = (!stOpts.length || on.length === stOpts.length) ? null : on;
    c.avatar = av.avatar; c.userAvatar = av.userAvatar;
    c.autoThought = { enabled: thAuto.input.checked }; c.momentsOn = moOn.input.checked; c.periodOn = peOn.input.checked; c.watchOn = wOn.input.checked;
    c.pinned = pinOn.input.checked; c.timeAware = taOn.input.checked; c.timeZone = tzSel.value || '';
    c.aiVoice = aiVoiceOn.input.checked;
    c.offlineMode = offOn.input.checked;
    var mn = Math.max(1, Math.round(Number(offMin.value) || 200)), mx = Math.max(1, Math.round(Number(offMax.value) || 600));
    if (mn > mx) { var tt = mn; mn = mx; mx = tt; }
    c.offlineWords = { min: mn, max: mx }; c.offlinePresetId = offSel.value || null;
    c.injectThought = thInject.input.checked;
    return c;
  };
};
$('b-char-save').onclick = async function () {
  if (!editing || !editing._collect) return;
  var c = editing._collect(); delete c._collect;
  await dbPut('characters', c);
  if (!!c.offlineMode !== charOffWas) {   /* 线下/线上切换时，在聊天里留一条分隔提示 */
    await dbPut('messages', { id: uid(c.id), characterId: c.id, role: 'user', type: 'pat', content: c.offlineMode ? '—— 进入线下模式 ——' : '—— 回到线上聊天 ——', ts: Date.now() });
    charOffWas = !!c.offlineMode;
  }
  if (cur && cur.id === c.id) { Object.assign(cur, c); refreshTitle(); $('input').placeholder = cur.offlineMode ? '写下你的动作或对白…' : '说点什么…'; }
  chars = await dbAll('characters');
  iosAlert('已保存', '角色设置已保存'); back();
  if (nav[nav.length - 1] === 's-chat') reloadChat();
};

/* ---------- 美化 ----------
 * 想改默认方案：只改下面 THEMES 里的颜色就行。
 * vars 里的名字 = 页面 CSS 变量（bg 背景 / card 卡片 / ink 文字 / sub 次要文字 / line 分割线 / accent 主色 / me 我的气泡 / them 对方气泡）。
 * 'default' 是原样（跟随系统深浅色），不要删。 */
/* 选图 -> 压缩成 jpeg 数据（避免撑爆存储） */
/* 原图：不经过 canvas，直接读成 dataURL，画质不损失 */
function pickOriginal(cb) {
  var f = h('input', { type: 'file', accept: 'image/*' });
  f.addEventListener('change', function () {
    var file = f.files[0]; if (!file) return;
    var r = new FileReader();
    r.onload = function () { if (file.size > 8 * 1024 * 1024) toast('原图 ' + (file.size / 1048576).toFixed(1) + 'MB，较大，已照原样保存'); cb(String(r.result)); };
    r.onerror = function () { toast('读取图片失败'); };
    r.readAsDataURL(file);
  });
  f.click();
}
function pickImage(maxDim, quality, cb) {
  var f = h('input', { type: 'file', accept: 'image/*' });
  f.addEventListener('change', function () {
    var file = f.files[0]; if (!file) return;
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var k = Math.min(1, maxDim / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      var out = c.toDataURL('image/jpeg', quality);
      toast('已压缩：' + (file.size / 1024).toFixed(0) + 'KB → ' + (out.length * 0.75 / 1024).toFixed(0) + 'KB');
      cb(out);
    };
    img.onerror = function () { toast('图片读取失败'); };
    img.src = url;
  });
  f.click();
}
/* 聊天页外观（每个角色自己的背景 / 字号 / 气泡 CSS） */
function applyChatLook() {
  var c = cur || {}, st = document.getElementById('chat-look');
  if (!st) { st = document.createElement('style'); st.id = 'chat-look'; document.head.appendChild(st); }
  var fs = Number(c.chatFontSize) || 0, css = '';
  if (fs) css += '#msgs .bubble{font-size:' + fs + 'px}#msgs .bubble.offline{font-size:' + (fs - 0.5) + 'px}\n';
  st.textContent = css + (c.bubbleCss || '');
  $('chat-bg').style.backgroundImage = c.chatBg ? 'url("' + c.chatBg + '")' : '';
}
function clearChatLook() { var st = document.getElementById('chat-look'); if (st) st.textContent = ''; $('chat-bg').style.backgroundImage = ''; }
async function saveCur() { await dbPut('characters', cur); var ix = chars.findIndex(function (x) { return x.id === cur.id; }); if (ix >= 0) chars[ix] = cur; }
/* 记录与读取接口返回的真实 token 消耗（按角色保存在本地，不改动请求参数） */
function saveLastUsage(cid, u, model) {
  if (!cid || !u || !(u.input > 0)) return;
  try {
    localStorage.setItem('mp_usage_' + cid, JSON.stringify({
      input: u.input, output: u.output || 0, thoughts: u.thoughts || 0,
      total: u.total || (u.input + (u.output || 0) + (u.thoughts || 0)),
      model: String(model || ''), ts: Date.now()
    }));
  } catch (e) {}
}
function loadLastUsage(cid) {
  if (!cid) return null;
  try { var o = JSON.parse(localStorage.getItem('mp_usage_' + cid) || 'null'); return (o && o.input > 0) ? o : null; } catch (e) { return null; }
}
/* 按当前模型自动匹配估算系数（纯本地估算，不影响发给 API 的任何内容） */
function tokenModelProfile(model, base) {
  var m = String(model || (typeof settings !== 'undefined' && settings && settings.model) || '').toLowerCase();
  var b = String(base || (typeof settings !== 'undefined' && settings && settings.baseUrl) || '').toLowerCase();
  if (/deepseek|qwen|yi-|glm|moonshot|kimi|doubao|baichuan|ernie/.test(m)) {
    return { label: 'DeepSeek / 国产模型', cjk: 0.72, kana: 1.0, emoji: 1.5, other: 0.28, imgMode: 'openai' };
  }
  if (/gemini/.test(m) || isGemini(b)) {
    return { label: 'Gemini', cjk: 0.85, kana: 1.0, emoji: 1.5, other: 0.28, imgMode: 'gemini' };
  }
  if (/claude/.test(m)) {
    return { label: 'Claude', cjk: 1.1, kana: 1.2, emoji: 2.0, other: 0.28, imgMode: 'claude' };
  }
  if (/gpt-4o|gpt-4\.1|gpt-4\.5|gpt-5|o1\b|o3\b|o4\b/.test(m)) {
    return { label: 'GPT-4o / 新版 OpenAI', cjk: 0.85, kana: 1.0, emoji: 1.8, other: 0.27, imgMode: 'openai' };
  }
  return { label: '通用模型', cjk: 0.95, kana: 1.1, emoji: 1.8, other: 0.3, imgMode: 'openai' };
}
/* token 估算：按模型区分中文系数，同时补上日文假名、韩文和 Emoji */
function estTokens(s, model, base) {
  s = String(s || ''); if (!s) return 0;
  var p = tokenModelProfile(model, base);
  var cjk = (s.match(/[\u3400-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef]/g) || []).length;
  var kana = (s.match(/[\u3040-\u30ff\u31f0-\u31ff\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/g) || []).length;
  var emoji = (s.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g) || []).length;
  var other = Math.max(0, s.length - cjk - kana - emoji * 2);
  return Math.round(cjk * p.cjk + kana * p.kana + emoji * p.emoji + other * p.other);
}
/* 图片 token 估算：利用发图时记下的宽高，按当前模型规则粗算 */
function estImgTokens(w, h, model, base) {
  var p = tokenModelProfile(model, base);
  w = Number(w) || 0; h = Number(h) || 0;
  if (p.imgMode === 'gemini') {
    if (w > 0 && h > 0 && Math.max(w, h) / Math.max(1, Math.min(w, h)) > 2.2) {
      return Math.min(2064, Math.max(258, Math.ceil(Math.max(w, h) / 768) * 258));
    }
    return 258;
  }
  if (p.imgMode === 'claude') {
    if (w > 0 && h > 0) return Math.max(100, Math.min(1600, Math.round(w * h / 750)));
    return 1000;
  }
  if (w > 0 && h > 0) {
    var sw = w, sh = h;
    if (Math.max(sw, sh) > 2048) { var k1 = 2048 / Math.max(sw, sh); sw *= k1; sh *= k1; }
    if (Math.min(sw, sh) > 768) { var k2 = 768 / Math.min(sw, sh); sw *= k2; sh *= k2; }
    var tiles = Math.ceil(sw / 512) * Math.ceil(sh / 512);
    return 85 + 170 * Math.max(1, tiles);
  }
  return 425;
}
async function renderTokenCard(host) {
  host.innerHTML = ''; host.appendChild(h('h4', { text: '提示词占用（估算）' }));
  var info = h('div', { class: 'bt-hint', text: '计算中…' }); host.appendChild(info);
  try {
    var p = await buildPrompt(cur, { preview: true }), prof = tokenModelProfile(), parts = [];
    (p.systemSections || []).forEach(function (sec) {
      parts.push({ name: sec.name, n: estTokens(sec.text) });
    });
    /* 图片和语音按多模态估算，不把 base64 当文字数 */
    var media = { img: 0, imgTok: 0, aud: 0, secs: 0 };
    var hist = p.messages.reduce(function (n, m) {
      if (typeof m.content === 'string') return n + estTokens(m.content) + 4;
      return n + 4 + m.content.reduce(function (k, part) {
        if (part.type === 'text') return k + estTokens(part.text);
        if (part.type === 'image_url') {
          var u = part.image_url && part.image_url.url, d = (p.imgDims && u && p.imgDims[u]) || null;
          media.img++; media.imgTok += estImgTokens(d && d.w, d && d.h); return k;
        }
        if (part.type === 'audio_data') { var sec = Math.max(1, Math.round(String(part.data || '').length * 0.75 / 32000)); media.secs += sec; media.aud++; return k; }
        return k;
      }, 0);
    }, 0);
    if (p.trim) host.appendChild(h('div', { class: 'bt-hint', style: 'color:' + (p.trim.over ? '#c0392b' : 'var(--sub)'), text: '总 token 控制已开（上限约 ' + p.trim.budget + ' 输入 token）：' + ((p.trim.mem || p.trim.rows) ? '这次裁掉了 ' + p.trim.mem + ' 条最早的过往摘要、' + p.trim.rows + ' 轮最早的聊天记录。' : '没有超出，什么都没裁。') + (p.trim.over ? '裁到底了仍然超出，请调大上限或精简角色设定。' : '') }));
    var histLabel = '聊天记录（最近 ' + p.stats.history + ' 条消息' + (p.messages.length !== p.stats.history ? '，合并为 ' + p.messages.length + ' 轮' : '') + '）';
    parts.push({ name: histLabel, n: hist, hist: true });
    if (media.aud) parts.push({ name: '这一轮的语音（' + media.aud + ' 条，共约 ' + media.secs + ' 秒，直接发音频）', n: media.secs * 32 });
    if (media.img) parts.push({ name: '这一轮的图片（' + media.img + ' 张）', n: media.imgTok });
    var total = parts.reduce(function (n, x) { return n + x.n; }, 0) || 1;
    info.remove();
    var lu = loadLastUsage(cur.id);
    if (lu) {
      var uTxt = '上次真实消耗：输入 ' + lu.input.toLocaleString() + ' / 输出 ' + (lu.output || 0).toLocaleString() + (lu.thoughts ? ' / 思考 ' + lu.thoughts.toLocaleString() : '') + '（共 ' + lu.total.toLocaleString() + ' tokens）';
      var uSub = (lu.model ? lu.model + ' · ' : '') + (lu.ts ? fmtTime(lu.ts).replace(/:\d\d$/, '') : '');
      host.appendChild(h('div', { style: 'padding:8px 10px;border-radius:10px;background:var(--bg);border:1px solid var(--line);margin:4px 0 10px' },
        h('div', { style: 'font-size:13px;font-weight:600', text: uTxt }),
        uSub ? h('div', { style: 'font-size:11.5px;color:var(--sub);margin-top:2px', text: uSub }) : null));
    }
    host.appendChild(h('div', { style: 'font-size:22px;font-weight:700;margin:2px 0 8px', text: '下次预计约 ' + total.toLocaleString() + ' tokens' }));
    parts.sort(function (a, b) { return b.n - a.n; }).forEach(function (x) {
      var pct = Math.round(x.n / total * 100), bar = h('div', { style: 'height:6px;border-radius:3px;background:var(--accent);opacity:' + (x.hist ? '.45' : '.9') + ';width:' + Math.max(2, pct) + '%' });
      host.appendChild(h('div', { style: 'margin:7px 0' }, h('div', { style: 'display:flex;justify-content:space-between;font-size:13px' }, h('span', { text: x.name }), h('span', { style: 'color:var(--sub)', text: x.n + '（' + pct + '%）' })), bar));
    });
    host.appendChild(h('div', { class: 'bt-hint', text: '上面是发给模型的输入估算（当前按「' + prof.label + '」中文约 ' + prof.cjk + ' token/字估算），不含 AI 回复。聊过一轮后，如果接口返回了真实账单，最上方会直接显示上次真实消耗。想降低占用可缩小「短期窗口」、点记忆页「精炼」，或在设置里开「控制发给模型的总 token」。' }));
    host.appendChild(h('button', { class: 'btn', style: 'margin-top:8px', text: '重新计算', onclick: function () { renderTokenCard(host); } }));
  } catch (e) { info.textContent = '计算失败：' + e.message; }
}
onShow['s-chatset'] = function () {
  if (!cur) { back(); return; }
  var body = $('chatset-body'); body.innerHTML = '';
  var tokHost = h('div', { class: 'glass' }); body.appendChild(tokHost); renderTokenCard(tokHost);
  var prev = h('div', { class: 'bg-prev', text: cur.chatBg ? '' : '未设置背景' });
  if (cur.chatBg) prev.style.backgroundImage = 'url("' + cur.chatBg + '")';
  var bgUrl = h('input', { type: 'text', placeholder: 'https://… 图片网址', style: 'flex:1;min-width:0;border:1px solid var(--line);border-radius:8px;padding:8px;background:transparent;color:inherit' });
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '聊天背景（只对「' + cur.name + '」生效）' }), prev,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '上传原图（不压缩）', onclick: function () { pickOriginal(async function (d) { cur.chatBg = d; await saveCur(); applyChatLook(); onShow['s-chatset'](); }); } }),
      h('button', { class: 'btn', text: '上传（压缩省空间）', onclick: function () { pickImage(1920, 0.92, async function (d) { cur.chatBg = d; await saveCur(); applyChatLook(); onShow['s-chatset'](); }); } }),
      h('button', { class: 'btn', text: '清除', onclick: async function () { cur.chatBg = ''; await saveCur(); applyChatLook(); onShow['s-chatset'](); } })),
    h('div', { class: 'btn-row', style: 'margin-top:8px;align-items:center' }, bgUrl,
      h('button', { class: 'btn', text: '使用网址', onclick: async function () {
        var u = bgUrl.value.trim(); if (!/^https?:\/\//i.test(u)) { toast('请填 http(s):// 开头的图片网址'); return; }
        cur.chatBg = u; await saveCur(); applyChatLook(); onShow['s-chatset']();
      } })),
    h('div', { class: 'hint', style: 'margin-top:6px', text: '原图不压缩，画质不会变差；图很大（超过约 8MB）会占不少存储。网址方式几乎不占存储，但图床失效背景就没了。' })));
  /* 自动翻译：译文显示在消息气泡下面一行；走免费翻译，不消耗你的 AI 请求 */
  var tcfg = Object.assign({ on: false, from: 'auto', to: 'zh-CN', me: false, meTo: 'same' }, cur.translate || {});
  function langSel(extra, val, on) {
    var sel = h('select', {}); if (extra) sel.appendChild(h('option', { value: extra[0], text: extra[1] }));
    TR_LANGS.forEach(function (l) { sel.appendChild(h('option', { value: l[0], text: l[1] })); });
    sel.value = val; sel.onchange = function () { on(sel.value); }; return sel;
  }
  async function saveTr() { cur.translate = tcfg; await saveCur(); reloadChat(); }
  var trSw = switchEl(tcfg.on, function (v) { tcfg.on = v; saveTr(); });
  var meToField = field('我发的消息翻译成', langSel(['same', '跟随上面（同向翻译）'], tcfg.meTo || 'same', function (v) { tcfg.meTo = v; saveTr(); }));
  meToField.hidden = !tcfg.me;
  var meSw = switchEl(!!tcfg.me, function (v) { tcfg.me = v; meToField.hidden = !v; saveTr(); });
  var trEmailIn = h('input', { type: 'email', placeholder: '选填：填有效邮箱可将 MyMemory 提到 5 万字符/天', value: settings.trEmail || '' });
  trEmailIn.addEventListener('change', async function () {
    var v = trEmailIn.value.trim();
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { toast('邮箱格式不对，未保存'); return; }
    settings.trEmail = v; trCooldown = {}; await saveSettings(); toast(v ? '已保存 MyMemory 提额邮箱' : '已清除提额邮箱');
  });
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '自动翻译（不走你的 AI 请求）' }),
    h('div', { class: 'field inline' }, h('label', { text: '开启' }), trSw.el),
    field('对方说的语言', langSel(['auto', '自动识别'], tcfg.from || 'auto', function (v) { tcfg.from = v; saveTr(); })),
    field('对方消息翻译成', langSel(null, tcfg.to || 'zh-CN', function (v) { tcfg.to = v; saveTr(); })),
    h('div', { class: 'field inline' }, h('label', { text: '同时翻译我发的消息' }), meSw.el),
    meToField,
    field('MyMemory 提额邮箱（全局生效）', trEmailIn, '挂上你自己的有效邮箱（de 参数）后，MyMemory 免费额度会从 5000 字符/天提高到 50000 字符/天'),
    h('div', { class: 'bt-hint', text: '开启「同时翻译我发的消息」后：选「跟随上面」= 同向翻译（你发的外语或混写也翻成同一种语言）；单独选另一种语言（如对方译成中文、自己译成 English）= 双向翻译。用浏览器自带翻译 / Google / MyMemory 免费翻译；译文存在本地，不会重复请求。' })));
  var fsv = h('span', { class: 'val', text: (cur.chatFontSize || 15) + 'px' });
  var fr = h('input', { type: 'range', min: '12', max: '22', step: '1', value: String(cur.chatFontSize || 15) });
  fr.addEventListener('input', function () { fsv.textContent = fr.value + 'px'; });
  fr.addEventListener('change', async function () { cur.chatFontSize = Number(fr.value); await saveCur(); applyChatLook(); });
  var fl = field('气泡字体大小', fr); fl.firstChild.appendChild(fsv);
  body.appendChild(h('div', { class: 'glass' }, fl, h('button', { class: 'btn', text: '恢复默认', onclick: async function () { cur.chatFontSize = 0; await saveCur(); applyChatLook(); onShow['s-chatset'](); } })));
  var ta = h('textarea', { id: 'beauty-css', spellcheck: 'false', placeholder: '/* 例：.row:not(.me) .bubble { background: rgba(255,255,255,.6); border-radius: 8px; } */' });
  ta.value = cur.bubbleCss || '';
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '气泡自定义 CSS（只对这个角色的聊天页生效）' }),
    presetBar('bubble', { snap: function () { return { css: ta.value }; }, apply: async function (v) { ta.value = v.css || ''; cur.bubbleCss = ta.value; await saveCur(); applyChatLook(); } }), ta,
    h('div', { class: 'btn-row', style: 'margin-top:10px' },
      h('button', { class: 'btn primary', text: '应用并保存', onclick: async function () { cur.bubbleCss = ta.value; await saveCur(); applyChatLook(); iosAlert('已保存', '气泡样式已应用并保存'); } }),
      h('button', { class: 'btn', text: '清空', onclick: async function () { ta.value = ''; cur.bubbleCss = ''; await saveCur(); applyChatLook(); } })),
    h('div', { class: 'bt-hint', text: '常用选择器：.bubble 气泡、.row.me 我的消息、.row:not(.me) 对方消息、.bubble.offline 线下长文、.sysline 提示行、#msgs 聊天区' })));
};
var THEMES = [
  { id: 'default', name: '白天', vars: { bg: '#f6f5f2', card: '#ffffff', ink: '#23211e', sub: '#6b7280', line: '#e6e2da', accent: '#3ba99c', 'accent-ink': '#ffffff', me: '#d7f5ee', them: '#ffffff', 'me-ink': '#3b4946', 'them-ink': '#374151', 'time-ink': '#555555', 'glass-bg': 'rgba(255, 255, 255, 0.65)', 'glass-bd': 'rgba(255, 255, 255, 0.78)', 'glass-sh': '0 4px 16px rgba(0, 0, 0, 0.10)' }, sw: ['#f6f5f2', '#d7f5ee', '#ffffff'] },
  { id: 'night', name: '黑夜', vars: { bg: '#101114', card: '#1b1d22', ink: '#e8e9ec', sub: '#9ca3af', line: '#2c2f36', accent: '#5cc4b4', 'accent-ink': '#0b1412', me: '#1f3f3a', them: '#23262d', 'me-ink': '#e0f5f0', 'them-ink': '#e8e9ec', 'time-ink': '#b0b7c3', 'glass-bg': 'rgba(28, 30, 36, 0.68)', 'glass-bd': 'rgba(255, 255, 255, 0.14)', 'glass-sh': '0 4px 16px rgba(0, 0, 0, 0.32)', shadow: 'none' }, sw: ['#101114', '#1f3f3a', '#23262d'] }
];
THEMES.forEach(function (t) { if (t.vars && !t.sw) t.sw = [t.vars.bg, t.vars.accent, t.vars.me]; });
function applyTheme() {
  var st = document.getElementById('theme-style');
  if (!st) { st = document.createElement('style'); st.id = 'theme-style'; document.head.appendChild(st); }
  var t = THEMES.find(function (x) { return x.id === settings.themeId; }) || THEMES[0], css = '';
  if (t && t.vars) {
    css += ':root{' + Object.keys(t.vars).map(function (k) { return '--' + k + ':' + t.vars[k] + ';'; }).join('') + '}\n';
  }
  if (settings.iconLabelColor) css += ':root{--hm-icon-color:' + settings.iconLabelColor + ';}\n';
  var wpSrc = homeBgFile || settings.homeBg;   /* 桌面壁纸：想改填充方式，改下面的 background-size / background-position */
  if (wpSrc) css += '#s-home{background-image:url("' + String(wpSrc).replace(/"/g, '%22') + '");background-size:cover;background-position:center}\n';
  var listWpSrc = listBgFile || settings.listBg;
  if (listWpSrc) css += '#s-list{background-image:url("' + String(listWpSrc).replace(/"/g, '%22') + '");background-size:cover;background-position:center}#s-list>.bar,#s-list .ltabs{background:color-mix(in srgb,var(--card) 58%,transparent);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}\n';
  var fsrc = settings.fontData || settings.fontUrl;
  if (fsrc) {
    css += "@font-face{font-family:'UserFont';src:url('" + String(fsrc).replace(/'/g, '%27') + "');font-display:swap}\n" +
      "html,body,button,input,textarea,select,pre{font-family:'UserFont',-apple-system,BlinkMacSystemFont,'PingFang SC','Noto Sans SC',sans-serif !important}\n";
  }
  st.textContent = css + (settings.customCss || '');
}
/* ---- 美化预设：把「方案 / 壁纸 / 字体 / 自定义 CSS / 提示音 / 桌面图标」一起存起来，一键切换 ---- */
var BEAUTY_KEYS = ['clockLayout', 'clockColor', 'dateColor', 'wxColor', 'clockDy', 'dateDy', 'wxDy', 'clockDx', 'dateDx', 'wxDx', 'themeId', 'customCss', 'homeBg', 'listBg', 'iconLabelColor', 'fontUrl', 'fontData', 'fontName', 'notifyUrl', 'notifyName', 'iconUrls'];function cloneJ(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
function beautySnapshot() {
  var o = {}; BEAUTY_KEYS.forEach(function (k) { o[k] = cloneJ(settings[k] !== undefined ? settings[k] : DEFAULTS[k]); });
  o.homeBgFile = homeBgFile || ''; o.listBgFile = listBgFile || ''; o.notifyFile = notifyFile || ''; return o;
}
async function applyBeauty(p) {
  BEAUTY_KEYS.forEach(function (k) { var v = p[k] !== undefined ? p[k] : DEFAULTS[k]; settings[k] = cloneJ(v); });
  homeBgFile = p.homeBgFile || ''; listBgFile = p.listBgFile || ''; notifyFile = p.notifyFile || '';
  if (homeBgFile) await dbPut('settings', { key: 'homeBgFile', data: homeBgFile }); else await dbDel('settings', 'homeBgFile');
  if (listBgFile) await dbPut('settings', { key: 'listBgFile', data: listBgFile }); else await dbDel('settings', 'listBgFile');
  if (notifyFile) await dbPut('settings', { key: 'notifyFile', data: notifyFile }); else await dbDel('settings', 'notifyFile');
  await saveSettings(); applyTheme(); onShow['s-beauty']();
}
async function fillBeautyPresets(box) {
  var list = (await dbAll('beautyPresets')).sort(function (a, b) { return b.ts - a.ts; });
  box.innerHTML = '';
  if (!list.length) box.appendChild(h('div', { class: 'bt-hint', style: 'margin:0 0 8px', text: '还没有预设。把当前的方案、壁纸、字体、提示音、桌面图标和自定义 CSS 调好后，点下面按钮存起来，以后一键切换。' }));
  else {
    var g = h('div', { class: 'group' });
    list.forEach(function (p) {
      g.appendChild(h('div', { class: 'item', onclick: function () {
        menuSheet(p.name, [
          ['应用这个预设（当前没存成预设的美化会被替换）', async function () { await applyBeauty(p); toast('已应用「' + p.name + '」'); }],
          ['用当前美化覆盖它', async function () { var np = Object.assign({ id: p.id, name: p.name, ts: Date.now() }, beautySnapshot()); await dbPut('beautyPresets', np); fillBeautyPresets(box); toast('已更新「' + p.name + '」'); }],
          ['重命名', function () { nameSheet('重命名', p.name, async function (nm) { p.name = nm; await dbPut('beautyPresets', p); fillBeautyPresets(box); }, '预设名称'); }],
          ['删除', function () { confirmSheet('删除美化预设「' + p.name + '」？', '删除', async function () { await dbDel('beautyPresets', p.id); fillBeautyPresets(box); }, true); }]]);
      } }, h('div', { class: 't' }, h('b', { text: p.name }), h('span', { class: 'badge', text: fmtTime(p.ts).replace(/:\d\d$/, '') }))));
    });
    box.appendChild(g);
  }
  box.appendChild(h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', text: '＋ 把当前美化存为新预设', onclick: function () {
    nameSheet('预设名称', '', async function (nm) { await dbPut('beautyPresets', Object.assign({ id: uid('bp'), name: nm, ts: Date.now() }, beautySnapshot())); fillBeautyPresets(box); iosAlert('已保存', '美化预设「' + nm + '」已保存'); }, '例如：夜间粉 / 极简白');
  } })));
}
onShow['s-beauty'] = function () {
  var body = $('beauty-body'); body.innerHTML = '';
  var prev = h('div', { class: 'glass' }, h('h4', { text: '预览' }), h('div', { class: 'bt-prev' },
    h('div', { class: 'row' }, avatarNode(null, '她'), h('div', { class: 'bubble', text: '今天有点冷，你出门穿厚点。' })),
    h('div', { class: 'row me' }, h('div', { class: 'bubble', text: '好～知道啦' })),
    h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', text: '主按钮' }), h('button', { class: 'btn', text: '次按钮' }))));
  body.appendChild(prev);
  var lsel = h('select', {}); UI_LANGS.forEach(function (l) { lsel.appendChild(h('option', { value: l[0], text: l[1] })); }); lsel.value = uiLang;
  lsel.onchange = function () { switchUiLang(lsel.value); };
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '界面语言' }), field('系统语言', lsel),
    h('div', { class: 'bt-hint', text: '切换时会用免费翻译把界面文字翻成所选语言（不走你的 AI），存在本机，之后离线也能用；切回「简体中文」随时恢复。只翻界面固定文字，聊天内容、角色名、世界书都是你自己写的，不会被翻。部分带数字的提示语可能仍是中文。' })));
  var pbox = h('div', {});
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '美化预设（可存多套，一键切换）' }), pbox)); fillBeautyPresets(pbox);
  var grid = h('div', { class: 'bt-grid' });
  THEMES.forEach(function (t) {
    var activeTid = THEMES.some(function (x) { return x.id === settings.themeId; }) ? settings.themeId : 'default';
    var c = h('button', { type: 'button', class: 'bt-card' + (activeTid === t.id ? ' on' : ''), onclick: async function () {
      settings.themeId = t.id; await saveSettings(); applyTheme(); onShow['s-beauty']();
    } }, h.apply(null, ['div', { class: 'sw' }].concat(t.sw.map(function (col) { var i = h('i'); i.style.background = col; return i; }))), h('b', { text: t.name }));
    grid.appendChild(c);
  });
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '默认方案' }), grid));
  var wpSrc = homeBgFile || settings.homeBg;
  var wp = h('div', { class: 'bg-prev', text: wpSrc ? '' : '未设置桌面壁纸' });
  if (wpSrc) wp.style.backgroundImage = 'url("' + wpSrc.replace(/"/g, '%22') + '")';
  var wu = h('input', { type: 'text', placeholder: '壁纸图片网址 https://…', value: settings.homeBg || '' });
  wu.style.cssText = 'width:100%;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);margin-bottom:8px';
  async function clearWp() { settings.homeBg = ''; homeBgFile = ''; await dbDel('settings', 'homeBgFile'); await saveSettings(); applyTheme(); onShow['s-beauty'](); }
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '桌面壁纸（推荐用网址，不占本机空间；上传的是原图，不压缩）' }), wp, wu,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '应用网址', onclick: async function () {
        settings.homeBg = wu.value.trim(); homeBgFile = ''; await dbDel('settings', 'homeBgFile'); await saveSettings(); applyTheme(); onShow['s-beauty'](); toast(settings.homeBg ? '已应用' : '已清除'); } }),
      h('button', { class: 'btn', text: '上传原图', onclick: function () {
        var f = h('input', { type: 'file', accept: 'image/*' });
        f.addEventListener('change', function () {
          var file = f.files[0]; if (!file) return;
          var rd = new FileReader(); rd.onload = async function () {
            homeBgFile = rd.result; settings.homeBg = ''; await dbPut('settings', { key: 'homeBgFile', data: homeBgFile }); await saveSettings(); applyTheme(); onShow['s-beauty'](); toast('已应用（' + (file.size / 1048576).toFixed(1) + 'MB 原图）');
          }; rd.onerror = function () { toast('图片读取失败'); }; rd.readAsDataURL(file);
        }); f.click();
      } }),
      h('button', { class: 'btn', text: '清除', onclick: clearWp }))));
  var lwpSrc = listBgFile || settings.listBg;
  var lwp = h('div', { class: 'bg-prev', text: lwpSrc ? '' : '未设置聊天列表背景' });
  if (lwpSrc) lwp.style.backgroundImage = 'url("' + lwpSrc.replace(/"/g, '%22') + '")';
  var lwu = h('input', { type: 'text', placeholder: '聊天列表背景图片网址 https://…', value: settings.listBg || '' });
  lwu.style.cssText = 'width:100%;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);margin-bottom:8px';
  async function clearListWp() { settings.listBg = ''; listBgFile = ''; await dbDel('settings', 'listBgFile'); await saveSettings(); applyTheme(); onShow['s-beauty'](); }
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '聊天列表背景（推荐用网址，不占本机空间；上传的是原图，不压缩）' }), lwp, lwu,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '应用网址', onclick: async function () {
        settings.listBg = lwu.value.trim(); listBgFile = ''; await dbDel('settings', 'listBgFile'); await saveSettings(); applyTheme(); onShow['s-beauty'](); toast(settings.listBg ? '已应用' : '已清除'); } }),
      h('button', { class: 'btn', text: '上传原图', onclick: function () {
        var f = h('input', { type: 'file', accept: 'image/*' });
        f.addEventListener('change', function () {
          var file = f.files[0]; if (!file) return;
          var rd = new FileReader(); rd.onload = async function () {
            listBgFile = rd.result; settings.listBg = ''; await dbPut('settings', { key: 'listBgFile', data: listBgFile }); await saveSettings(); applyTheme(); onShow['s-beauty'](); toast('已应用（' + (file.size / 1048576).toFixed(1) + 'MB 原图）');
          }; rd.onerror = function () { toast('图片读取失败'); }; rd.readAsDataURL(file);
        }); f.click();
      } }),
      h('button', { class: 'btn', text: '清除', onclick: clearListWp }))));
  var fu = h('input', { type: 'text', placeholder: '字体文件网址（.ttf / .otf / .woff2）', value: settings.fontUrl || '' });
  fu.style.cssText = 'width:100%;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);margin-bottom:8px';
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '字体（应用到所有页面）' }),
    presetBar('font', { snap: function () { return { fontUrl: settings.fontUrl || '', fontData: settings.fontData || '', fontName: settings.fontName || '' }; }, apply: async function (v) { settings.fontUrl = v.fontUrl || ''; settings.fontData = v.fontData || ''; settings.fontName = v.fontName || ''; await saveSettings(); applyTheme(); onShow['s-beauty'](); } }),
    h('div', { class: 'bt-hint', style: 'margin:0 0 8px', text: settings.fontData ? '当前：已上传的字体 ' + (settings.fontName || '') : (settings.fontUrl ? '当前：网址字体' : '当前：系统默认字体') }), fu,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '应用网址', onclick: async function () { settings.fontUrl = fu.value.trim(); settings.fontData = ''; settings.fontName = ''; await saveSettings(); applyTheme(); onShow['s-beauty'](); toast(settings.fontUrl ? '已应用' : '已恢复默认'); } }),
      h('button', { class: 'btn', text: '上传字体文件', onclick: function () {
        var f = h('input', { type: 'file', accept: '.ttf,.otf,.woff,.woff2,font/*' });
        f.addEventListener('change', function () {
          var file = f.files[0]; if (!file) return;
          if (file.size > 12 * 1048576) { toast('字体文件超过 12MB，太大了，换个精简版或用网址'); return; }
          var rd = new FileReader(); rd.onload = async function () {
            settings.fontData = rd.result; settings.fontName = file.name; settings.fontUrl = ''; await saveSettings(); applyTheme(); onShow['s-beauty']();
            toast(file.size > 4 * 1048576 ? '已应用（字体较大，加载可能偏慢）' : '已应用');
          }; rd.readAsDataURL(file);
        }); f.click();
      } }),
      h('button', { class: 'btn', text: '恢复默认', onclick: async function () { settings.fontUrl = ''; settings.fontData = ''; settings.fontName = ''; await saveSettings(); applyTheme(); onShow['s-beauty'](); } }))));
  /* 消息提示音：角色回复到达时响一声 */
  var nu = h('input', { type: 'text', placeholder: '音频网址 https://…（mp3 / wav / ogg）', value: settings.notifyUrl || '' });
  nu.style.cssText = 'width:100%;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);margin-bottom:8px';
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '消息提示音（角色每发一条消息响一声）' }),
    presetBar('notify', { snap: function () { return { notifyUrl: settings.notifyUrl || '', notifyName: settings.notifyName || '', notifyFile: notifyFile || '' }; }, apply: async function (v) { settings.notifyUrl = v.notifyUrl || ''; settings.notifyName = v.notifyName || ''; notifyFile = v.notifyFile || ''; if (notifyFile) await dbPut('settings', { key: 'notifyFile', data: notifyFile }); else await dbDel('settings', 'notifyFile'); await saveSettings(); onShow['s-beauty'](); playNotify(); } }),
    h('div', { class: 'bt-hint', style: 'margin:0 0 8px', text: notifyFile ? '当前：已上传的音频 ' + (settings.notifyName || '') : (settings.notifyUrl ? '当前：网址音频' : '当前：没有提示音') }), nu,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '应用网址', onclick: async function () { settings.notifyUrl = nu.value.trim(); notifyFile = ''; settings.notifyName = ''; await dbDel('settings', 'notifyFile'); await saveSettings(); onShow['s-beauty'](); toast(settings.notifyUrl ? '已应用' : '已清除'); } }),
      h('button', { class: 'btn', text: '上传音频', onclick: function () {
        var f = h('input', { type: 'file', accept: 'audio/*,.mp3,.wav,.ogg,.m4a,.aac' });
        f.addEventListener('change', function () {
          var file = f.files[0]; if (!file) return;
          if (file.size > 3 * 1048576) { toast('音频超过 3MB 了，提示音剪短一点，或者用网址'); return; }
          var rd = new FileReader(); rd.onload = async function () {
            notifyFile = rd.result; settings.notifyUrl = ''; settings.notifyName = file.name;
            await dbPut('settings', { key: 'notifyFile', data: notifyFile }); await saveSettings(); onShow['s-beauty'](); toast('已应用'); playNotify();
          }; rd.onerror = function () { toast('音频读取失败'); }; rd.readAsDataURL(file);
        }); f.click();
      } }),
      h('button', { class: 'btn', text: '试听', onclick: function () { if (!notifySrc() && !nu.value.trim()) { toast('还没有设置提示音'); return; } try { new Audio(notifySrc() || nu.value.trim()).play().catch(function () { toast('播放失败：音频格式不支持或网址打不开'); }); } catch (e) { toast('播放失败'); } } }),
      h('button', { class: 'btn', text: '清除', onclick: async function () { notifyFile = ''; settings.notifyUrl = ''; settings.notifyName = ''; await dbDel('settings', 'notifyFile'); await saveSettings(); onShow['s-beauty'](); } }))));
  /* 桌面图标：每个图标可以填图片网址或上传；留空用默认 */
  var ics = h('div', {});
  APPS.forEach(function (a) {
    var cur0 = (settings.iconUrls || {})[a.name] || '', isData = cur0.indexOf('data:') === 0;
    var pv = h('div', { class: 'pv' }); pv.style.background = a.color;
    var psrc = cur0 || a.img; if (psrc) { pv.style.backgroundImage = 'url("' + String(psrc).replace(/"/g, '%22') + '")'; pv.style.backgroundSize = 'cover'; pv.style.backgroundPosition = 'center'; }
    var inp = h('input', { type: 'text', placeholder: isData ? '已上传图片（可填网址替换）' : '图片网址 https://…（留空=默认）', value: isData ? '' : cur0 });
    inp.addEventListener('change', async function () {
      if (!settings.iconUrls) settings.iconUrls = {};
      var v = inp.value.trim(); if (v) settings.iconUrls[a.name] = v; else if (!isData) delete settings.iconUrls[a.name];
      await saveSettings(); onShow['s-beauty'](); toast(v ? '已设置「' + a.name + '」的图标' : '已恢复默认');
    });
    ics.appendChild(h('div', { class: 'ic-row' }, pv, h('div', { class: 'ic-main' }, h('b', { text: a.name }), inp),
      h('button', { class: 'btn', text: '上传', onclick: function () {
        pickImage(192, 0.9, async function (dataUrl) { if (!settings.iconUrls) settings.iconUrls = {}; settings.iconUrls[a.name] = dataUrl; await saveSettings(); onShow['s-beauty'](); toast('已设置'); });
      } }),
      cur0 ? h('button', { class: 'btn', text: '清除', onclick: async function () { delete settings.iconUrls[a.name]; await saveSettings(); onShow['s-beauty'](); } }) : null));
  });
  var icColorRow = h('div', { class: 'swatches' }), icCur = settings.iconLabelColor || '';
  [['', '默认'], ['#ffffff', '白'], ['#000000', '黑']].forEach(function (o) {
    icColorRow.appendChild(h('button', { type: 'button', class: 'swb' + (icCur === o[0] ? ' on' : ''), text: o[1], onclick: async function () { settings.iconLabelColor = o[0]; await saveSettings(); applyTheme(); onShow['s-beauty'](); } }));
  });
  var icColorInp = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(icCur) ? icCur : '#ffffff' });
  icColorInp.addEventListener('change', async function () { settings.iconLabelColor = icColorInp.value; await saveSettings(); applyTheme(); onShow['s-beauty'](); });
  icColorRow.appendChild(h('label', { class: 'swb' + (icCur && ['#ffffff', '#000000'].indexOf(icCur.toLowerCase()) < 0 ? ' on' : '') }, '自定义', icColorInp));
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '桌面图标（自定义图片；回到桌面后生效）' }),
    presetBar('icons', { snap: function () { return { iconUrls: cloneJ(settings.iconUrls || {}), iconLabelColor: settings.iconLabelColor || '' }; }, apply: async function (v) { settings.iconUrls = cloneJ(v.iconUrls || {}); if (v.iconLabelColor !== undefined) settings.iconLabelColor = v.iconLabelColor || ''; await saveSettings(); applyTheme(); onShow['s-beauty'](); } }),
    field('桌面图标文字颜色', icColorRow, '壁纸偏深时可切白色，避免图标文字看不清'),
    ics));
  var ta = h('textarea', { id: 'beauty-css', placeholder: '/* 例：把对方气泡改成半透明、圆角小一点 */\n.row:not(.me) .bubble { background: rgba(255,255,255,.6); border-radius: 8px; }', spellcheck: 'false' });
  ta.value = settings.customCss || '';
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '自定义美化 CSS' }),
    presetBar('css', { snap: function () { return { css: ta.value }; }, apply: async function (v) { ta.value = v.css || ''; settings.customCss = ta.value; await saveSettings(); applyTheme(); } }), ta,
    h('div', { class: 'btn-row', style: 'margin-top:10px' },
      h('button', { class: 'btn primary', text: '应用并保存', onclick: async function () { settings.customCss = ta.value; await saveSettings(); applyTheme(); iosAlert('已保存', '自定义 CSS 已应用并保存'); } }),
      h('button', { class: 'btn', text: '清空', onclick: async function () { ta.value = ''; settings.customCss = ''; await saveSettings(); applyTheme(); iosAlert('已清空', '自定义 CSS 已清空'); } })),
    h('div', { class: 'bt-hint', text: '写在这里的 CSS 会盖在上面的方案之上。\n可用变量：--bg --card --ink --sub --line --accent --me --them\n常用选择器：.bubble 气泡、.row.me 我的消息、.bar 顶栏、.app .tile 桌面图标、.glass 磨砂卡片' })));
};

/* ---------- 设置页 ---------- */
var draft = null, settingsDirty = false;
function markDirty() { settingsDirty = true; }
async function commitSettings() {
  settings = JSON.parse(JSON.stringify(draft)); await saveSettings(); settingsDirty = false;
}
/* 主 API 预设只管主 API；副 API 有自己独立的一套预设（SEC_PRESET_KEYS）——切主预设不会再动副 API 的地址 / Key / 模型 */
var PRESET_KEYS = ['baseUrl', 'apiKey', 'model', 'temperature', 'stream'];
var SEC_PRESET_KEYS = ['secBaseUrl', 'secApiKey', 'secModel'];
var MAIN_PRESET_CFG = { listKey: 'apiPresets', activeKey: 'activePresetId', keys: PRESET_KEYS, idPre: 'api', title: '配置预设（一键切换渠道）', label: '当前预设',
  hint: '预设包含：反代地址、Key、模型、温度、流式开关。副 API 有自己独立的预设，切换这里不会动副 API。修改下面的内容后，要点「更新」才会存进预设。改完后点右上角「保存」才会生效。' };
var SEC_PRESET_CFG = { listKey: 'secApiPresets', activeKey: 'activeSecPresetId', keys: SEC_PRESET_KEYS, idPre: 'sapi', title: '副 API 预设（一键切换）', label: '当前副 API 预设',
  hint: '预设包含：副 API 的反代地址、Key、模型，和主 API 的预设互不影响。修改下面的内容后，要点「更新」才会存进预设。改完后点右上角「保存」才会生效。' };
function nameSheet(title, init, cb, ph) {
  var inp = h('input', { type: 'text', value: init || '', placeholder: ph || '例如：官方直连 / 备用反代', style: 'width:100%;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);margin-bottom:10px' });
  openSheet([h('h3', { text: title }), inp, h('div', { class: 'btn-row' },
    h('button', { class: 'btn primary', text: '保存', onclick: function () { var v = inp.value.trim(); if (!v) { toast('请输入名称'); return; } closeSheet(); cb(v); } }),
    h('button', { class: 'btn', text: '取消', onclick: closeSheet }))]);
  setTimeout(function () { inp.focus(); }, 50);
}
function presetGroup(cfg) {
  cfg = cfg || MAIN_PRESET_CFG;
  if (!draft[cfg.listKey]) draft[cfg.listKey] = [];
  var list = draft[cfg.listKey], active = list.find(function (p) { return p.id === draft[cfg.activeKey]; });
  var sel = h('select', {}, h('option', { value: '', text: '（未使用预设）' }));
  list.forEach(function (p) { sel.appendChild(h('option', { value: p.id, text: p.name })); });
  sel.value = active ? active.id : '';
  sel.onchange = async function () {
    var p = list.find(function (x) { return x.id === sel.value; });
    draft[cfg.activeKey] = p ? p.id : null;
    if (p) cfg.keys.forEach(function (k) { draft[k] = p[k] !== undefined ? p[k] : DEFAULTS[k]; });
    markDirty(); buildSettings(); toast(p ? '已切换到「' + p.name + '」' : '已取消预设');
  };
  function snapshot() { var o = {}; cfg.keys.forEach(function (k) { o[k] = draft[k]; }); return o; }
  var row = h('div', { class: 'btn-row', style: 'margin:8px 0 14px' },
    h('button', { class: 'btn', text: '另存为新预设', onclick: function () {
      nameSheet('预设名称', '', async function (name) {
        var p = Object.assign({ id: uid(cfg.idPre), name: name }, snapshot());
        list.push(p); draft[cfg.activeKey] = p.id; markDirty(); buildSettings(); toast('已加入预设，记得点右上角「保存」');
      });
    } }),
    active ? h('button', { class: 'btn', text: '更新「' + active.name + '」', onclick: async function () {
      Object.assign(active, snapshot()); markDirty(); toast('已更新「' + active.name + '」，记得点右上角「保存」');
    } }) : null,
    active ? h('button', { class: 'btn', text: '重命名', onclick: function () {
      nameSheet('重命名', active.name, async function (name) { active.name = name; markDirty(); buildSettings(); });
    } }) : null,
    active ? h('button', { class: 'btn danger', text: '删除', onclick: function () {
      confirmSheet('删除预设「' + active.name + '」？当前填写的内容不会被清空。', '删除', async function () {
        list.splice(list.indexOf(active), 1); draft[cfg.activeKey] = null; markDirty(); buildSettings();
      }, true);
    } }) : null);
  return [h('div', { class: 'group-title', text: cfg.title }), h('div', { class: 'group' }, field(cfg.label, sel, cfg.hint)), row];
}
/* ---- TTS 预设：TTS 配置本来就存在浏览器本地（改完即生效，不走右上角「保存」），预设也一样，单独存一份 ---- */
function ttsPresets() {
  var o = {}; try { o = JSON.parse(localStorage.getItem('mp_tts_presets') || '{}') || {}; } catch (e) {}
  return { list: Array.isArray(o.list) ? o.list : [], active: o.active || null };
}
function ttsPresetsSave(o) { try { localStorage.setItem('mp_tts_presets', JSON.stringify(o)); } catch (e) { toast('保存失败：浏览器不让写本地存储'); } }
function ttsPresetGroup() {
  var pr = ttsPresets(), list = pr.list, active = list.find(function (p) { return p.id === pr.active; });
  var sel = h('select', {}, h('option', { value: '', text: '（未使用预设）' }));
  list.forEach(function (p) { sel.appendChild(h('option', { value: p.id, text: p.name })); });
  sel.value = active ? active.id : '';
  sel.onchange = function () {
    var p = list.find(function (x) { return x.id === sel.value; });
    pr.active = p ? p.id : null; ttsPresetsSave(pr);
    if (p) {
      var pf = p.format === 'elevenlabs' ? 'elevenlabs' : 'openai';
      ttsSave({ format: pf, url: p.url || '', key: p.key || '', voice: p.voice || '', model: p.model || (pf === 'elevenlabs' ? 'eleven_v3' : 'tts-1') });
    }
    buildSettings(); toast(p ? '已切换到「' + p.name + '」' : '已取消预设');
  };
  function snapshot() { var c = ttsCfg(); return { format: c.format, url: c.url, key: c.key, voice: c.voice, model: c.model }; }
  var row = h('div', { class: 'btn-row', style: 'margin:8px 0 14px' },
    h('button', { class: 'btn', text: '另存为新预设', onclick: function () {
      nameSheet('预设名称', '', async function (name) {
        var p = Object.assign({ id: uid('tts'), name: name }, snapshot());
        list.push(p); pr.active = p.id; ttsPresetsSave(pr); buildSettings(); toast('已存为预设「' + name + '」');
      }, '例如：女声 / 备用接口');
    } }),
    active ? h('button', { class: 'btn', text: '更新「' + active.name + '」', onclick: function () {
      Object.assign(active, snapshot()); ttsPresetsSave(pr); toast('已更新「' + active.name + '」');
    } }) : null,
    active ? h('button', { class: 'btn', text: '重命名', onclick: function () {
      nameSheet('重命名', active.name, async function (name) { active.name = name; ttsPresetsSave(pr); buildSettings(); }, '预设名称');
    } }) : null,
    active ? h('button', { class: 'btn danger', text: '删除', onclick: function () {
      confirmSheet('删除预设「' + active.name + '」？当前填写的内容不会被清空。', '删除', async function () {
        list.splice(list.indexOf(active), 1); pr.active = null; ttsPresetsSave(pr); buildSettings();
      }, true);
    } }) : null);
  return [h('div', { class: 'group-title', text: 'TTS 预设（一键切换）' }), h('div', { class: 'group' }, field('当前 TTS 预设', sel,
    '预设包含：接口格式、接口地址、密钥、音色 ID、模型名称。TTS 的设置不走右上角「保存」：切换、另存、更新都是立刻生效。修改下面的内容后，要点「更新」才会存进预设。')), row];
}
/* ---- STT 预设：语音转文字配置与预设（改完即生效，不走右上角「保存」） ---- */
function sttPresets() {
  var o = {}; try { o = JSON.parse(localStorage.getItem('mp_stt_presets') || '{}') || {}; } catch (e) {}
  return { list: Array.isArray(o.list) ? o.list : [], active: o.active || null };
}
function sttPresetsSave(o) { try { localStorage.setItem('mp_stt_presets', JSON.stringify(o)); } catch (e) { toast('保存失败：浏览器不让写本地存储'); } }
function sttPresetGroup() {
  var pr = sttPresets(), list = pr.list, active = list.find(function (p) { return p.id === pr.active; });
  var sel = h('select', {}, h('option', { value: '', text: '（未使用预设）' }));
  list.forEach(function (p) { sel.appendChild(h('option', { value: p.id, text: p.name })); });
  sel.value = active ? active.id : '';
  sel.onchange = function () {
    var p = list.find(function (x) { return x.id === sel.value; });
    pr.active = p ? p.id : null; sttPresetsSave(pr);
    if (p) sttSave({ url: p.url || '', key: p.key || '', model: p.model || 'whisper-1' });
    buildSettings(); toast(p ? '已切换到「' + p.name + '」' : '已取消预设');
  };
  function snapshot() { var c = sttCfg(); return { url: c.url, key: c.key, model: c.model }; }
  var row = h('div', { class: 'btn-row', style: 'margin:8px 0 14px' },
    h('button', { class: 'btn', text: '另存为新预设', onclick: function () {
      nameSheet('预设名称', '', async function (name) {
        var p = Object.assign({ id: uid('stt'), name: name }, snapshot());
        list.push(p); pr.active = p.id; sttPresetsSave(pr); buildSettings(); toast('已存为预设「' + name + '」');
      }, '例如：Groq 免费 / 硅基流动');
    } }),
    active ? h('button', { class: 'btn', text: '更新「' + active.name + '」', onclick: function () {
      Object.assign(active, snapshot()); sttPresetsSave(pr); toast('已更新「' + active.name + '」');
    } }) : null,
    active ? h('button', { class: 'btn', text: '重命名', onclick: function () {
      nameSheet('重命名', active.name, async function (name) { active.name = name; sttPresetsSave(pr); buildSettings(); }, '预设名称');
    } }) : null,
    active ? h('button', { class: 'btn danger', text: '删除', onclick: function () {
      confirmSheet('删除预设「' + active.name + '」？当前填写的内容不会被清空。', '删除', async function () {
        list.splice(list.indexOf(active), 1); pr.active = null; sttPresetsSave(pr); buildSettings();
      }, true);
    } }) : null);
  return [h('div', { class: 'group-title', text: 'STT 预设（一键切换）' }), h('div', { class: 'group' }, field('当前 STT 预设', sel,
    '预设包含：接口地址、密钥、模型名称。STT 的设置不走右上角「保存」：切换、另存、更新都是立刻生效。修改下面的内容后，要点「更新」才会存进预设。')), row];
}
function pickModel(mk, bk, kk, done) {
  var q = h('input', { type: 'text', placeholder: '搜索，或直接输入模型名', style: 'width:100%;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--bg)' });
  var list = h('div', { class: 'mdl-list' }), info = h('div', { class: 'hint', style: 'font-size:12px;color:var(--sub)' });
  function choose(name) { draft[mk] = name; markDirty(); closeSheet(); done(); }
  function render() {
    var all = draft.modelList || [], kw = q.value.trim().toLowerCase(); list.innerHTML = '';
    var shown = all.filter(function (n) { return !kw || n.toLowerCase().indexOf(kw) !== -1; });
    if (q.value.trim() && all.indexOf(q.value.trim()) === -1) list.appendChild(h('button', { type: 'button', text: '使用「' + q.value.trim() + '」', onclick: function () { choose(q.value.trim()); } }));
    shown.forEach(function (n) { list.appendChild(h('button', { type: 'button', class: n === draft[mk] ? 'on' : '', text: n, onclick: function () { choose(n); } })); });
    if (!list.children.length) list.appendChild(h('div', { class: 'empty', text: all.length ? '没有匹配的模型' : '还没有模型列表，点下面「拉取模型列表」' }));
    info.textContent = all.length ? '共 ' + all.length + ' 个模型' : '';
  }
  q.addEventListener('input', render);
  var pull = h('button', { type: 'button', class: 'btn', text: '拉取模型列表', onclick: async function () {
    pull.disabled = true; pull.textContent = '拉取中…';
    try {
      draft.modelList = await fetchModelList(draft[bk] || draft.baseUrl, draft[kk] || draft.apiKey); markDirty(); render();
    } catch (e) { list.innerHTML = ''; list.appendChild(h('div', { class: 'empty', style: 'white-space:pre-wrap;word-break:break-all;text-align:left;user-select:text', text: e.message })); }
    pull.disabled = false; pull.textContent = '拉取模型列表';
  } });
  openBottomSheet([h('h3', { text: '选择模型' }), q, list, info, h('div', { class: 'btn-row', style: 'margin-top:8px' }, pull, h('button', { type: 'button', class: 'btn', text: '关闭', onclick: closeSheet }))]);
  render();
}
/* TTS、副 API 两张卡片挪到「主 API」卡片下面、「输出方式」上面 */
function buildSettings() {
  buildSettingsBase();
  var body = $('settings-body'), kids = Array.prototype.slice.call(body.children);
  function titleIdx(txt) { return kids.findIndex(function (n) { return n.classList.contains('group-title') && n.textContent.indexOf(txt) === 0; }); }
  function pair(txt) { var i = titleIdx(txt); return i < 0 ? null : [kids[i], kids[i + 1]]; }
  var main = pair('主 API');
  /* 副 API、TTS、STT 各是一整块：「预设」标题 + 卡片 + 按钮行，再接本体标题 + 卡片，一起挪。顺序：主 API → 副 API → TTS → STT */
  var si = titleIdx('副 API 预设'), subIdx = titleIdx('副 API（'), ti = titleIdx('TTS 预设'), ttsIdx = titleIdx('语音合成'), sti = titleIdx('STT 预设'), sttIdx = titleIdx('语音转文字');
  if (!main || si < 0 || subIdx < 0 || ti < 0 || ttsIdx < 0) return;
  var sub = kids.slice(si, subIdx + 2), tts = kids.slice(ti, ttsIdx + 2);
  var stt = (sti >= 0 && sttIdx >= 0) ? kids.slice(sti, sttIdx + 2) : [];
  var ref = main[1].nextSibling;
  sub.concat(tts, stt).forEach(function (n) { body.insertBefore(n, ref); });
}
function buildSettingsBase() {
  function tempField() {
    var v = h('span', { class: 'val', text: Number(draft.temperature).toFixed(1) });
    var r = h('input', { type: 'range', min: '0', max: '2', step: '0.1', value: String(draft.temperature) });
    r.addEventListener('input', function () { draft.temperature = Number(r.value); v.textContent = Number(r.value).toFixed(1); markDirty(); });
    var f = field('温度', r, '越低越稳定，越高越发散。常用 0.7–1.0。');
    f.firstChild.appendChild(v); return f;
  }
  var body = $('settings-body'); body.innerHTML = '';
  presetGroup().forEach(function (n) { body.appendChild(n); });
  function txt(key, label, type, ph, hint) {
    var i = h('input', { type: type || 'text', placeholder: ph || '', value: draft[key] == null ? '' : draft[key] });
    i.addEventListener('change', function () { draft[key] = type === 'number' ? Number(i.value) : i.value.trim(); markDirty(); });
    return field(label, i, hint);
  }
  function sw(key, label, hint) {
    var s = switchEl(draft[key], function (v) { draft[key] = v; markDirty(); if (key === 'sysNotify' && v) { if (!('Notification' in window)) toast('这个浏览器不支持系统通知'); else if (Notification.permission === 'default') Notification.requestPermission().then(function (p) { if (p !== 'granted') toast('没有通知权限，后台通知不会弹出'); }); else if (Notification.permission === 'denied') toast('通知权限被拒绝了，请在浏览器的网站设置里允许'); } });
    var row = h('div', { class: 'field inline' }, h('div', {}, h('label', { text: label }), hint ? h('div', { class: 'hint', text: hint }) : null), s.el);
    return row;
  }
  function modelField(label, mk, bk, kk, hint) {
    var b = h('button', { type: 'button', class: 'sel-btn', onclick: function () { pickModel(mk, bk, kk, function () { buildSettings(); }); } },
      h('span', { text: draft[mk] || '点击选择模型' }));
    if (!draft[mk]) b.firstChild.style.color = 'var(--sub)';
    return field(label, b, hint);
  }
  body.appendChild(h('div', { class: 'group-title', text: '主 API（对话）' }));
  body.appendChild(h('div', { class: 'group' },
    txt('baseUrl', '反代地址', 'text', 'https://api.openai.com', '填到域名即可，会自动补 /v1/chat/completions；填 Gemini 官方地址会自动用 Gemini 格式'),
    txt('apiKey', 'API Key', 'password', 'sk-...', '只保存在你这台设备的浏览器里'),
    modelField('模型', 'model', 'baseUrl', 'apiKey', '点一下选择；先在选择窗里「拉取」模型列表，也可以直接手动输入模型名。选好后记得点右上角「保存」。'), tempField()));

  body.appendChild(h('div', { class: 'group-title', text: '输出方式' }));
  body.appendChild(h('div', { class: 'group' },
    sw('stream', '流式输出', '长回复不容易被网关超时掐断。回复会收完再一起显示。'),
    sw('showTime', '显示消息时间', '每条气泡下面显示几点几分。'),
    sw('autoStripFormat', '自动去格式（免正则）', '开启后自动清除 AI 回复里的 Markdown 符号（**、### 等）和多余 HTML/XML 标签，新旧消息都生效；不影响心声、状态、朋友圈、表情包和语音。'),
    sw('enterSend', '回车发送消息', '开启后按 Enter 直接发送，Shift+Enter 换行（电脑键盘）。关闭时 Enter 是换行，Ctrl+Enter 发送。手机输入法的回车键不受影响。'),
    sw('sysNotify', '后台系统通知', '切到别的 App 或锁屏时，角色发来的第一条消息会弹系统通知。打开时会向浏览器申请通知权限；有些内置浏览器不支持。'),
    txt('bubbleSlow', '气泡出现速度（倍数）', 'number', '1', '模拟真人打字：1=默认，2=再慢一倍，0.5=快一倍，0=不等待、直接全部弹出')));

  var vsSel = h('select', {}, h('option', { value: 'audio', text: '直接发音频（Gemini 等能听的模型，顺带 AI 听写）' }), h('option', { value: 'text', text: 'STT 转文字 + 语气提示（Claude / DeepSeek 等全模型通用）' }));
  vsSel.value = draft.voiceSend || 'audio'; vsSel.onchange = function () { draft.voiceSend = vsSel.value; markDirty(); };
  body.appendChild(h('div', { class: 'group-title', text: '语音' }));
  body.appendChild(h('div', { class: 'group' },
    field('发语音给 AI 的方式', vsSel, '直接发音频：AI 自己听语气并顺带写出文字，不多发请求；换用 Claude / DeepSeek 等听不了音频的模型时，选「STT 转文字」并在上方配置好 STT 接口。')));
  var tc = ttsCfg(), isEL = tc.format === 'elevenlabs';
  function ttsF(key, label, ph, type, hint) {
    var i = h('input', { type: type || 'text', placeholder: ph, value: key === 'model' ? tc.model : tc[key], autocomplete: 'off' });
    i.addEventListener('change', function () { tc[key] = i.value.trim(); ttsSave(tc); });
    return field(label, i, hint);
  }
  var ttsFmtSel = h('select', {},
    h('option', { value: 'openai', text: 'OpenAI 兼容格式（/v1/audio/speech）' }),
    h('option', { value: 'elevenlabs', text: 'ElevenLabs（/v1/text-to-speech）' }));
  ttsFmtSel.value = tc.format;
  ttsFmtSel.addEventListener('change', function () {
    var nextFmt = ttsFmtSel.value === 'elevenlabs' ? 'elevenlabs' : 'openai';
    if (nextFmt === 'elevenlabs' && (!tc.model || tc.model === 'tts-1')) tc.model = 'eleven_v3';
    else if (nextFmt === 'openai' && (!tc.model || tc.model === 'eleven_v3')) tc.model = 'tts-1';
    tc.format = nextFmt;
    ttsSave(tc);
    buildSettings();
  });
  ttsPresetGroup().forEach(function (n) { body.appendChild(n); });
  body.appendChild(h('div', { class: 'group-title', text: '语音合成（TTS，支持 OpenAI / ElevenLabs；AI 发语音条时用）' }));
  body.appendChild(h('div', { class: 'group' },
    field('接口格式', ttsFmtSel, isEL
      ? 'ElevenLabs 模式：密钥自动放 xi-api-key，音色 ID 自动拼进网址，AI 发语音规则会自动切换为 eleven_v3 语气词。'
      : 'OpenAI 兼容模式：密钥放 Authorization，兼容各类 OpenAI 格式 TTS 接口。'),
    ttsF('url', isEL ? 'TTS 接口地址（选填）' : 'TTS 接口地址',
      isEL ? 'https://api.elevenlabs.io' : 'https://你的接口域名', 'text',
      isEL ? '留空默认官方 https://api.elevenlabs.io；国内用中转反代时填中转域名，会自动补 /v1/text-to-speech/{音色ID}' : '末尾没写 /v1/audio/speech 会自动补上。只存在这台设备的浏览器里'),
    ttsF('key', 'TTS 密钥（API Key）', isEL ? 'sk_…（ElevenLabs API Key）' : 'sk-…', 'password',
      isEL ? '自动放进 xi-api-key 请求头，只存在这台设备的浏览器里' : ''),
    ttsF('voice', '音色 ID（Voice ID）', isEL ? '填 ElevenLabs 音色 ID' : '填服务商给的音色 ID', 'text'),
    ttsF('model', '模型名称', isEL ? 'eleven_v3' : 'tts-1', 'text',
      isEL ? '留空默认 eleven_v3（带方括号语气词必须用 eleven_v3，旧模型会直接念出来）。改完点别处自动保存' : '留空则用 tts-1。输入框改完点别处就自动保存，不用点右上角「保存」')));
  var sc = sttCfg();
  function sttF(key, label, ph, type, hint) {
    var i = h('input', { type: type || 'text', placeholder: ph, value: key === 'model' ? sc.model : sc[key], autocomplete: 'off' });
    i.addEventListener('change', function () { sc[key] = i.value.trim(); sttSave(sc); });
    return field(label, i, hint);
  }
  var sttQuick = h('select', {}, h('option', { value: '', text: '选择常用服务商（自动填入地址和模型）…' }));
  STT_PROVIDERS.forEach(function (p) { sttQuick.appendChild(h('option', { value: p.id, text: p.name })); });
  sttQuick.onchange = function () {
    var p = STT_PROVIDERS.find(function (x) { return x.id === sttQuick.value; });
    sttQuick.value = '';
    if (!p) return;
    sc.url = p.url; sc.model = p.model; sttSave(sc); buildSettings();
    toast('已填入「' + p.name.split('（')[0] + '」，贴上你的 API Key 即可使用');
  };
  sttPresetGroup().forEach(function (n) { body.appendChild(n); });
  body.appendChild(h('div', { class: 'group-title', text: '语音转文字（STT，兼容 OpenAI Whisper 格式；用于听不了音频的模型）' }));
  body.appendChild(h('div', { class: 'group' },
    field('快捷填入服务商', sttQuick, '选完自动填好接口地址和模型名，只需要再粘贴你自己的 API Key；填好后可以在上方存为预设'),
    sttF('url', 'STT 接口地址', 'https://api.groq.com/openai/v1', 'text', '末尾没写 /v1/audio/transcriptions 会自动补上。只存在这台设备的浏览器里'),
    sttF('key', 'STT 密钥（API Key）', 'gsk_… / sk-…', 'password'),
    sttF('model', '模型名称', 'whisper-large-v3', 'text', '留空则用 whisper-1。输入框改完点别处就自动保存，不用点右上角「保存」')));
  presetGroup(SEC_PRESET_CFG).forEach(function (n) { body.appendChild(n); });
  body.appendChild(h('div', { class: 'group-title', text: '副 API（总结、精炼记忆；留空则用主 API）' }));
  body.appendChild(h('div', { class: 'group' },
    txt('secBaseUrl', '反代地址', 'text', '留空使用主 API'), txt('secApiKey', 'API Key', 'password', '可选'), modelField('模型', 'secModel', 'secBaseUrl', 'secApiKey', '建议用便宜的小模型')));

  body.appendChild(h('div', { class: 'group-title', text: '记忆与总结（自动总结会在后台单独发请求，用「副 API」；没填副 API 就用主 API）' }));
  body.appendChild(h('div', { class: 'group' },
    txt('segMax', '每段摘要的字数上限', 'number', '450', '每次总结写出的「本段摘要」最多多少字。按次计费可以放宽到 450–600，细节更多'),
    txt('profileMax', '固定信息与里程碑的字数上限', 'number', '1500', '称呼、生日、喜好、忌口、长期约定与重要关系里程碑，每次总结时增量更新，永远不被压缩'),
    txt('memCompressAt', '分段摘要攒到多少字就自动封存', 'number', '8000', '只把还没压过的旧分段按月份打包成阶段摘要（多发 1 次请求），已封存的阶段摘要永不二次重压；原条目进入归档细节库，聊到时自动唤起'),
    txt('memStageMax', '封存后的阶段摘要字数上限', 'number', '1500'),
    sw('memAutoCompress', '超过字数自动封存旧分段', '只封存未合并的分段摘要，不会把 10 月/11 月已封存的阶段摘要反复压扁'),
    txt('memHotDays', '阶段摘要常驻天数（超期自动转冷）', 'number', '365', '默认 365 天（1 年）。1 年内的阶段摘要每次都带；超过 1 年自动转冷不占 token，聊到「去年」「前年」「具体年份/月份」或关键词时自动唤起。填 0 = 永久常驻'),
    txt('memRecallMax', '聊天时最多自动唤起几条冷记忆/归档细节', 'number', '3', '聊到旧话题关键词、跨年词（如「去年10月」「2025年」）或月份时，自动从转冷阶段摘要与归档细节库捞回最相关的几条（纯本地匹配，不额外花请求）。填 0 关闭'),
    sw('memConfirm', '总结后先让我确认', '开启后，新生成的摘要先放进记忆页的「待确认」，你点确认才会带给角色；确认前不会影响聊天。默认关'),
    txt('memTemp', '总结的温度', 'number', '0.2', '越低越只写事实、越不爱发挥。建议 0–0.3'),
    txt('sumWords', '总结脱敏：额外敏感词', 'text', '用逗号分隔', '发给总结模型之前，这些词会被替换成「亲密互动」。程序里已内置一份常见词表，这里补你自己遇到过被拦的词'),
    txt('sumRetry', '被拒答后自动重试次数', 'number', '2', '总结被模型拒绝时，会加强脱敏后自动重发（间隔 2 秒），最多重试这么多次。0 = 不重试。每次重试多花 1 次请求')));
  body.appendChild(h('div', { class: 'group-title', text: '回复长度与总 token' }));
  body.appendChild(h('div', { class: 'group' },
    txt('maxOutTokens', '单次回复最大 token（max_tokens）', 'number', '留空或 0＝不限制', '回复总被截断（说到一半没了）就填一个大一点的数，如 2000–4000。留空则不发这个参数，由模型/中转自己的默认值决定。Gemini 这类会「思考」的模型，思考也算在里面，建议 4000 以上'),
    sw('tokBudgetOn', '控制发给模型的总 token', '默认关。开启后，发送前估算 系统提示 + 记忆 + 聊天记录，超过下面的上限就先少带最早的过往摘要，再减最早的聊天记录（至少留 10 条），角色设定和最新的消息不动。你按次计费的话不需要开'),
    txt('tokBudget', '总 token 上限（含回复空间）', 'number', '60000', '上限里会先扣掉「单次回复最大 token」，再给输入。「提示词占用」卡片会显示裁掉了什么')));
  body.appendChild(h('div', { class: 'group-title', text: '上下文' }));
  body.appendChild(h('div', { class: 'group' },
    txt('ctxWindow', '短期窗口：每次带多少行最近的原话', 'number', '25', '一条气泡算一行（AI 一次回复拆成几条就是几行）。角色设置里可以单独覆盖'),
    txt('ctxStep', '总结步长：原话溢出窗口多少行就总结一次', 'number', '30', '角色开了「自动总结记忆」才生效：窗口之外的原话攒够这么多行，就在后台单独发 1 次请求总结，总结过的原话不再带进聊天记录。建议 30–50'),
    txt('scanDepth', '世界书扫描最近几条消息', 'number', '5'),
    txt('worldBookMaxChars', '世界书最多带入多少字', 'number', '6000'),
    txt('stickerPromptLimit', '提示词里最多列出多少个表情包', 'number', '60', '表情包很多时会随机抽取这么多告诉角色，避免提示词太长')));
}
onShow['s-settings'] = function () { draft = JSON.parse(JSON.stringify(settings)); settingsDirty = false; buildSettings(); };
$('b-set-save').onclick = async function () { await commitSettings(); iosAlert('已保存', '设置已保存'); };

/* ---------- 世界书导入导出：json / txt / Word(docx) ---------- */
var CRC_T = null;
function crc32(u8) {
  if (!CRC_T) { CRC_T = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c >>> 0; } }
  var crc = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) crc = CRC_T[(crc ^ u8[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function zipStore(files) {
  var enc = new TextEncoder(), parts = [], cd = [], off = 0;
  files.forEach(function (f) {
    var name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
    var lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
    var ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    parts.push(new Uint8Array(lh.buffer), name, data); cd.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + data.length;
  });
  var cdLen = cd.reduce(function (n, p) { return n + p.length; }, 0);
  var end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdLen, true); end.setUint32(16, off, true);
  return new Blob(parts.concat(cd, [new Uint8Array(end.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
function xmlEsc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function makeDocx(text) {
  var paras = text.split('\n').map(function (l) { return '<w:p><w:r><w:t xml:space="preserve">' + xmlEsc(l) + '</w:t></w:r></w:p>'; }).join('');
  return zipStore([
    { name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
    { name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: 'word/document.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + paras + '</w:body></w:document>' }
  ]);
}
async function readDocxText(buf) {
  var u8 = new Uint8Array(buf), dv = new DataView(buf), e = -1;
  for (var i = u8.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('不是有效的 Word 文件');
  var cnt = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true), dec = new TextDecoder();
  for (var n = 0; n < cnt; n++) {
    var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    var name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    if (name === 'word/document.xml') {
      var ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = u8.subarray(ds, ds + csize), xml;
      if (method === 0) xml = dec.decode(raw);
      else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        var stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        xml = dec.decode(await new Response(stream).arrayBuffer());
      } else throw new Error('这个浏览器不支持读取 Word 压缩内容，请另存为 txt 再导入');
      return xml.split(/<w:p[ >]/).slice(1).map(function (para) {
        var t = para.replace(/<w:br\s*\/>/g, '\n').replace(/<w:tab\s*\/>/g, '\t').replace(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g, '\u0001$1\u0002').replace(/<[^>]+>/g, '');
        return t.replace(/\u0002\u0001/g, '').replace(/[\u0001\u0002]/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
      }).join('\n');
    }
    p += 46 + nl + el + cl;
  }
  throw new Error('Word 文件里找不到正文');
}
function wbToText(books) {
  return books.map(function (b) {
    return '# ' + (b.name || '未命名') + '\n\n' + (b.entries || []).map(function (e) {
      return '## ' + (e.title || '') + '\n' + ((e.keys || []).length ? '关键词：' + e.keys.join(',') + '\n' : '') + (e.content || '');
    }).join('\n\n');
  }).join('\n\n\n');
}
function parseWbText(text, defName) {
  var books = [], book = null, entry = null;
  function newBook(n) { book = { name: n, entries: [] }; books.push(book); entry = null; }
  function newEntry(t) { if (!book) newBook(defName); entry = { title: t, keys: [], content: '', enabled: true, _n: 0 }; book.entries.push(entry); }
  String(text).replace(/\r/g, '').split('\n').forEach(function (ln) {
    var m;
    if ((m = ln.match(/^#\s+(.+)$/))) newBook(m[1].trim());
    else if ((m = ln.match(/^##\s*(.*)$/))) newEntry(m[1].trim());
    else if (entry && entry._n === 0 && (m = ln.match(/^(?:关键词|keys)\s*[:：]\s*(.*)$/i))) { entry.keys = m[1].split(/[,，、]/).map(function (x) { return x.trim(); }).filter(Boolean); }
    else { if (!entry) { if (!ln.trim()) return; newEntry(''); } entry.content += (entry._n ? '\n' : '') + ln; entry._n++; }
  });
  books.forEach(function (b) { b.entries = b.entries.filter(function (e) { return e.content.trim() || e.title; }).map(function (e) { delete e._n; e.content = e.content.replace(/\s+$/, ''); return e; }); });
  return books.filter(function (b) { return b.entries.length; });
}
function normalizeWbJson(data, defName) {
  var list = Array.isArray(data) ? data : (data && data.worldBooks) ? data.worldBooks : (data && data.entries) ? [data] : null;
  if (!list) throw new Error('JSON 里找不到世界书（需要 worldBooks 数组，或带 entries 的对象）');
  return list.map(function (b) {
    return { name: b.name || defName, entries: (Array.isArray(b.entries) ? b.entries : []).map(function (e) {
      return { title: e.title || e.comment || '', keys: Array.isArray(e.keys) ? e.keys : (typeof e.keys === 'string' ? e.keys.split(/[,，、]/).map(function (x) { return x.trim(); }).filter(Boolean) : []), content: e.content || '', enabled: e.enabled !== false };
    }) };
  }).filter(function (b) { return b.entries.length; });
}
function blobToBase64(b) {
  return new Promise(function (res, rej) {
    var rd = new FileReader();
    rd.onload = function () { res(String(rd.result).split(',')[1] || ''); };
    rd.onerror = function () { rej(rd.error || new Error('读取失败')); };
    rd.readAsDataURL(b);
  });
}
async function downloadBlob(name, blob) {
  if (window.PhoneNative && typeof window.PhoneNative.beginSave === 'function') {
    var id = window.PhoneNative.beginSave(name, blob.type || 'application/octet-stream');
    if (!id) throw new Error('无法创建本地文件');
    var CHUNK = 512 * 1024;
    try {
      for (var off = 0; off < blob.size; off += CHUNK) {
        var b64 = await blobToBase64(blob.slice(off, off + CHUNK));
        if (!window.PhoneNative.writeChunk(id, b64)) throw new Error('写入文件失败');
      }
      if (!window.PhoneNative.finishSave(id)) throw new Error('完成保存失败');
      return;
    } catch (e) {
      try { window.PhoneNative.abortSave(id); } catch (e2) {}
      throw e;
    }
  }
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
}
async function importWorldBooks() {
  var f = h('input', { type: 'file', accept: '.json,.txt,.docx,.md,text/plain,application/json' });
  f.addEventListener('change', async function () {
    var file = f.files[0]; if (!file) return;
    try {
      var base = file.name.replace(/\.[^.]+$/, ''), ext = (file.name.match(/\.([^.]+)$/) || [])[1] || '', books;
      ext = ext.toLowerCase();
      if (ext === 'json') books = normalizeWbJson(JSON.parse(await file.text()), base);
      else if (ext === 'docx') books = parseWbText(await readDocxText(await file.arrayBuffer()), base);
      else if (ext === 'doc') throw new Error('旧版 .doc 读不了，请在 Word 里另存为 .docx 或 .txt');
      else books = parseWbText(await file.text(), base);
      if (!books.length) throw new Error('没有读到任何条目');
      for (var i = 0; i < books.length; i++) await dbPut('worldBooks', { id: uid('wb'), name: books[i].name, categoryId: null, entries: books[i].entries });
      iosAlert('导入完成', '已导入 ' + books.length + ' 本世界书，共 ' + books.reduce(function (n, b) { return n + b.entries.length; }, 0) + ' 条'); renderWbList();
    } catch (e) { openSheet([h('h3', { text: '导入失败' }), h('pre', { text: e.message }), h('button', { class: 'btn', text: '关闭', onclick: closeSheet })]); }
  });
  f.click();
}
async function exportWorldBooks() {
  var books = await dbAll('worldBooks'); if (!books.length) { toast('还没有世界书可导出'); return; }
  var day = new Date().toISOString().slice(0, 10);
  openSheet([h('h3', { text: '导出全部世界书（' + books.length + ' 本）' }), h('div', { class: 'hint', style: 'font-size:12.5px;color:var(--sub);margin-bottom:8px', text: 'JSON 保留全部信息（含是否启用）；txt 和 Word 是可读格式，方便自己编辑后再导入。' }),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: 'JSON', onclick: function () { closeSheet(); downloadBlob('世界书-' + day + '.json', new Blob([JSON.stringify({ format: 'myphone-v1', worldBooks: books }, null, 1)], { type: 'application/json' })); } }),
      h('button', { class: 'btn', text: 'txt', onclick: function () { closeSheet(); downloadBlob('世界书-' + day + '.txt', new Blob([wbToText(books)], { type: 'text/plain' })); } }),
      h('button', { class: 'btn', text: 'Word', onclick: function () { closeSheet(); downloadBlob('世界书-' + day + '.docx', makeDocx(wbToText(books))); } }),
      h('button', { class: 'btn', text: '取消', onclick: closeSheet }))]);
}
function exportSingleWorldBook(book) {
  if (!book) return;
  var clean = { id: book.id, name: book.name || '未命名', categoryId: book.categoryId == null ? null : book.categoryId, entries: book.entries || [] };
  var safeName = String(clean.name).replace(/[\\/:*?"<>|]/g, '_').trim() || '未命名';
  var day = new Date().toISOString().slice(0, 10);
  var fname = '世界书-' + safeName + '-' + day;
  openSheet([
    h('h3', { text: '导出世界书「' + clean.name + '」' }),
    h('div', { class: 'hint', style: 'font-size:12.5px;color:var(--sub);margin-bottom:8px', text: '共 ' + clean.entries.length + ' 条。JSON 保留全部信息（含是否启用）；txt 和 Word 是可读格式，方便自己编辑后再导入。' }),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: 'JSON', onclick: function () { closeSheet(); downloadBlob(fname + '.json', new Blob([JSON.stringify({ format: 'myphone-v1', worldBooks: [clean] }, null, 1)], { type: 'application/json' })); } }),
      h('button', { class: 'btn', text: 'txt', onclick: function () { closeSheet(); downloadBlob(fname + '.txt', new Blob([wbToText([clean])], { type: 'text/plain' })); } }),
      h('button', { class: 'btn', text: 'Word', onclick: function () { closeSheet(); downloadBlob(fname + '.docx', makeDocx(wbToText([clean]))); } }),
      h('button', { class: 'btn', text: '取消', onclick: closeSheet }))
  ]);
}

/* ---------- 世界书 ---------- */
/* 书卡：一行 4 本、悬浮的小书，封面就是名字 */
var BOOK_HUES = [18, 32, 150, 190, 215, 265, 330, 350, 85, 170];
function bookGrid(items, onOpen) {
  var g = h('div', { class: 'books' });
  items.forEach(function (it, i) {
    var hue = BOOK_HUES[Math.abs(String(it.name || '').split('').reduce(function (a, ch) { return (a * 31 + ch.charCodeAt(0)) | 0; }, i)) % BOOK_HUES.length];
    var bk = h('button', { type: 'button', class: 'book', onclick: function () { onOpen(it); } },
      h('span', { class: 'bk-spine' }), h('span', { class: 'bk-name', text: it.name || '未命名' }), it.sub ? h('span', { class: 'bk-sub', text: it.sub }) : null);
    bk.style.setProperty('--bh', hue); g.appendChild(bk);
  });
  return g;
}
async function renderMemBooks() {
  var list = await dbAll('characters'), body = $('membooks-body'); body.innerHTML = '';
  if (!list.length) { body.appendChild(h('div', { class: 'empty', text: '还没有角色，先去聊天里新建一个' })); return; }
  var counts = {};
  for (var i = 0; i < list.length; i++) { var cc = memCollect(await dbByIndex('memories', 'byChar', list[i].id)); counts[list[i].id] = cc.manual.length + cc.auto.length + cc.pending.length + (cc.profile ? 1 : 0); }
  body.appendChild(bookGrid(list.map(function (c) { return { id: c.id, name: c.name, sub: counts[c.id] + ' 条', c: c }; }), function (it) { cur = it.c; go('s-memory'); }));
}
onShow['s-membooks'] = renderMemBooks;
async function renderWbList() {
  var books = await dbAll('worldBooks'), body = $('wblist-body'); body.innerHTML = '';
  body.appendChild(h('div', { class: 'btn-row', style: 'margin-bottom:10px' }, h('button', { class: 'btn', text: '导入（json / txt / Word）', onclick: importWorldBooks }), h('button', { class: 'btn', text: '导出', onclick: exportWorldBooks })));
  if (!books.length) { body.appendChild(h('div', { class: 'empty', text: '还没有世界书。点右上角新建。\n关键词留空的条目会一直带入；填了关键词的条目，聊天里出现关键词才带入。' })); body.firstChild.style.whiteSpace = 'pre-line'; return; }
  body.appendChild(bookGrid(books.map(function (b) { return { id: b.id, name: b.name, sub: (b.entries || []).length + ' 条' }; }), function (it) { editWb(it.id); }));
}
onShow['s-wblist'] = renderWbList;
$('b-wb-add').onclick = async function () {
  var b = { id: uid('wb'), name: '新世界书', categoryId: null, entries: [{ title: '', keys: [], content: '', enabled: true }] };
  await dbPut('worldBooks', b); editWb(b.id);
};
var wbEditing = null;
async function editWb(id) { wbEditing = await dbGet('worldBooks', id); go('s-wbedit'); }
onShow['s-wbedit'] = function () {
  if (!wbEditing) return;
  var b = wbEditing, body = $('wbedit-body'); body.innerHTML = '';
  body.appendChild(h('div', { class: 'btn-row', style: 'margin-bottom:10px' },
    h('button', { class: 'btn', text: '导出这本（json / txt / Word）', onclick: function () { exportSingleWorldBook(b._collect ? b._collect() : b); } })));
  var name = h('input', { type: 'text', value: b.name });
  body.appendChild(h('div', { class: 'group' }, field('世界书名称', name)));
  var holder = h('div', {}), rows = [];
  function addEntry(e) {
    var t = h('input', { type: 'text', value: e.title || '', placeholder: '条目标题' });
    var k = h('input', { type: 'text', value: (e.keys || []).join(','), placeholder: '关键词，用逗号分隔；留空 = 一直带入' });
    var c = h('textarea', {}); c.value = e.content || '';
    var en = switchEl(e.enabled !== false);
    var box = h('div', { class: 'group' }, field('标题', t), field('关键词', k), field('内容', c),
      h('div', { class: 'field inline' }, h('label', { text: '启用' }), en.el),
      h('div', { class: 'field' }, h('button', { class: 'btn danger', text: '删除此条目', onclick: function () { box.remove(); rows = rows.filter(function (r) { return r.box !== box; }); } })));
    rows.push({ box: box, t: t, k: k, c: c, en: en.input }); holder.appendChild(box);
  }
  (b.entries || []).forEach(addEntry);
  body.appendChild(holder);
  body.appendChild(h('div', { class: 'btn-row' }, h('button', { class: 'btn', text: '＋ 添加条目', onclick: function () { addEntry({ enabled: true }); } }),
    h('button', { class: 'btn danger', text: '删除这本世界书', onclick: function () {
      confirmSheet('删除「' + b.name + '」？', '删除', async function () { await dbDel('worldBooks', b.id); wbEditing = null; back(); }, true);
    } })));
  b._collect = function () {
    b.name = name.value.trim() || '未命名';
    b.entries = rows.map(function (r) {
      return { title: r.t.value.trim(), keys: r.k.value.split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean), content: r.c.value, enabled: r.en.checked };
    });
    return b;
  };
};
$('b-wb-save').onclick = async function () {
  if (!wbEditing || !wbEditing._collect) return;
  var b = wbEditing._collect(); delete b._collect;
  await dbPut('worldBooks', b); iosAlert('已保存', '世界书已保存'); back();
};

/* ---------- 线下预设（写作风格 / 格式要求；和世界书一样可导入导出） ---------- */
function presetsToText(list) {
  return list.map(function (p) {
    var body = [p.content || ''].concat((p.entries || []).filter(function (e) { return e && e.content && e.enabled !== false; }).map(function (e) { return (e.title ? '【' + e.title + '】\n' : '') + e.content; })).filter(function (x) { return String(x).trim(); }).join('\n\n');
    return '# ' + (p.name || '未命名') + '\n\n' + body;
  }).join('\n\n\n');
}
function parsePresetText(text, defName) {
  var out = [], p = null;
  String(text).replace(/\r/g, '').split('\n').forEach(function (ln) {
    var m = ln.match(/^#\s+(.+)$/);
    if (m) { p = { name: m[1].trim(), content: '', n: 0 }; out.push(p); return; }
    if (!p) { if (!ln.trim()) return; p = { name: defName, content: '', n: 0 }; out.push(p); }
    p.content += (p.n ? '\n' : '') + ln; p.n++;
  });
  return out.map(function (x) { return { name: x.name, content: x.content.trim() }; }).filter(function (x) { return x.content; });
}
function normalizePresetJson(data, defName) {
  /* 尽量宽松地读：myphone 备份 / 世界书格式 / 酒馆(SillyTavern)预设与世界信息 / 普通 name+content 数组 */
  function entOf(x) {
    if (!x || typeof x !== 'object') return null;
    var content = x.content != null ? x.content : (x.text != null ? x.text : (x.prompt != null ? x.prompt : x.value));
    if (content == null || !String(content).trim()) return null;
    var keys = x.keys || x.key || x.keywords || x.triggers || x.primary_keys || [];
    if (typeof keys === 'string') keys = keys.split(/[,，、;；\n]/);
    keys = (Array.isArray(keys) ? keys : []).map(function (k) { return String(k).trim(); }).filter(Boolean);
    var en = x.enabled !== false && x.disable !== true && x.disabled !== true;
    return { title: String(x.title || x.comment || x.name || x.identifier || x.label || '').trim(), keys: keys, content: String(content).trim(), enabled: en };
  }
  function listOf(v) { return Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.keys(v).map(function (k) { return v[k]; }) : []); }
  function containers(d) {
    if (!d || typeof d !== 'object') return [];
    if (Array.isArray(d)) {
      if (d.length && d.every(function (x) { return x && typeof x === 'object' && (x.entries || x.prompts); })) return d;
      var hasKeys = d.some(function (x) { return x && (x.keys || x.key || x.keywords || x.triggers); });
      if (!hasKeys) return d.map(function (x) { return x && { name: x.name || x.title || x.comment, content: x.content != null ? x.content : (x.prompt != null ? x.prompt : x.text) }; }).filter(Boolean);
      return [{ entries: d }];
    }
    if (d.offlinePresets) return listOf(d.offlinePresets);
    if (d.worldBooks) return listOf(d.worldBooks);
    if (d.entries || d.prompts) return [d];
    if (d.data && (d.data.entries || d.data.prompts)) return [d.data];
    if (d.character_book && d.character_book.entries) return [d.character_book];
    if (entOf(d)) return [{ name: d.name, entries: [d] }];
    return [];
  }
  var out = [];
  containers(data).forEach(function (c, ci) {
    var nm = String(c.name || c.title || (c.entries || c.prompts ? '' : '') || '').trim() || (ci ? defName + (ci + 1) : defName);
    var ents = listOf(c.entries || c.prompts).map(entOf).filter(Boolean);
    var base = c.content != null ? String(c.content).trim() : '';
    if (!ents.length && !base) return;
    /* 只有「名称+内容」的普通预设：直接当预设；有条目的：整套保留条目和关键词 */
    var simple = !c.entries && !c.prompts;
    out.push(simple ? { name: nm, content: base } : { name: nm, content: base, entries: ents });
  });
  if (!out.length) throw new Error('JSON 里没找到可用的预设内容。\n顶层字段：' + (data && typeof data === 'object' ? Object.keys(data).slice(0, 12).join('、') || '（空）' : typeof data) + '\n需要含 entries / prompts / offlinePresets，或带 name+content 的数组。');
  return out;
}
async function importPresets() {
  var f = h('input', { type: 'file', accept: '.json,.txt,.docx,.md,text/plain,application/json' });
  f.addEventListener('change', async function () {
    var file = f.files[0]; if (!file) return;
    try {
      var base = file.name.replace(/\.[^.]+$/, ''), ext = ((file.name.match(/\.([^.]+)$/) || [])[1] || '').toLowerCase(), list;
      if (ext === 'json') list = normalizePresetJson(JSON.parse((await file.text()).replace(/^\uFEFF/, '')), base);
      else if (ext === 'docx') list = parsePresetText(await readDocxText(await file.arrayBuffer()), base);
      else if (ext === 'doc') throw new Error('旧版 .doc 读不了，请在 Word 里另存为 .docx 或 .txt');
      else list = parsePresetText(await file.text(), base);
      if (!list.length) throw new Error('没有读到任何预设内容');
      list = list.filter(function (x) { return x.content || (x.entries && x.entries.length); });
      for (var i = 0; i < list.length; i++) await dbPut('offlinePresets', { id: uid('pr'), name: list[i].name, content: list[i].content || '', entries: list[i].entries || undefined });
      iosAlert('导入完成', '已导入 ' + list.length + ' 个预设'); renderPrList();
    } catch (e) { openSheet([h('h3', { text: '导入失败' }), h('pre', { text: e.message }), h('button', { class: 'btn', text: '关闭', onclick: closeSheet })]); }
  });
  f.click();
}
async function exportPresets() {
  var list = await dbAll('offlinePresets'); if (!list.length) { toast('还没有预设可导出'); return; }
  var day = new Date().toISOString().slice(0, 10);
  openSheet([h('h3', { text: '导出全部预设（' + list.length + ' 个）' }), h('div', { class: 'hint', style: 'font-size:12.5px;color:var(--sub);margin-bottom:8px', text: 'JSON 保留全部信息；txt 和 Word 用「# 预设名」分隔，方便自己编辑后再导入。' }),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: 'JSON', onclick: function () { closeSheet(); downloadBlob('预设-' + day + '.json', new Blob([JSON.stringify({ format: 'myphone-v1', offlinePresets: list }, null, 1)], { type: 'application/json' })); } }),
      h('button', { class: 'btn', text: 'txt', onclick: function () { closeSheet(); downloadBlob('预设-' + day + '.txt', new Blob([presetsToText(list)], { type: 'text/plain' })); } }),
      h('button', { class: 'btn', text: 'Word', onclick: function () { closeSheet(); downloadBlob('预设-' + day + '.docx', makeDocx(presetsToText(list))); } }),
      h('button', { class: 'btn', text: '取消', onclick: closeSheet }))]);
}
async function renderPrList() {
  var list = await dbAll('offlinePresets'), body = $('prlist-body'); body.innerHTML = '';
  body.appendChild(h('div', { class: 'btn-row', style: 'margin-bottom:10px' }, h('button', { class: 'btn', text: '导入（json / txt / Word）', onclick: importPresets }), h('button', { class: 'btn', text: '导出', onclick: exportPresets })));
  if (!list.length) { body.appendChild(h('div', { class: 'empty', text: '还没有预设。点右上角新建。\n预设是线下模式的写作要求（文风、视角、格式等），\n在「角色设置 → 线下模式」里给角色选用。' })); body.lastChild.style.whiteSpace = 'pre-line'; return; }
  body.appendChild(bookGrid(list.map(function (p) { return { id: p.id, name: p.name, sub: p.entries && p.entries.length ? p.entries.length + ' 条目' : (p.content || '').length + ' 字' }; }), function (it) { editPreset(it.id); }));
}
onShow['s-prlist'] = renderPrList;
$('b-pr-add').onclick = async function () {
  var p = { id: uid('pr'), name: '新预设', content: '', entries: [{ title: '', keys: [], content: '', enabled: true }] };
  await dbPut('offlinePresets', p); editPreset(p.id);
};
var prEditing = null;
async function editPreset(id) { prEditing = await dbGet('offlinePresets', id); go('s-predit'); }
onShow['s-predit'] = function () {
  if (!prEditing) return;
  var p = prEditing, body = $('predit-body'); body.innerHTML = '';
  var name = h('input', { type: 'text', value: p.name });
  body.appendChild(h('div', { class: 'group' }, field('预设名称', name)));
  /* 旧版预设顶部那段「预设内容」并进第一个条目（没关键词 = 一直带入），内容不丢 */
  var entries = (p.entries || []).slice();
  if (String(p.content || '').trim()) entries.unshift({ title: '写作要求', keys: [], content: String(p.content).trim(), enabled: true });
  if (!entries.length) entries.push({ title: '', keys: [], content: '', enabled: true });
  var holder = h('div', {}), rows = [];
  function addEntry(e) {
    var t = h('input', { type: 'text', value: e.title || '', placeholder: '条目标题' });
    var k = h('input', { type: 'text', value: (e.keys || []).join(','), placeholder: '关键词，用逗号分隔；留空 = 一直带入' });
    var c = h('textarea', {}); c.value = e.content || '';
    var en = switchEl(e.enabled !== false);
    var box = h('div', { class: 'group' }, field('标题', t), field('关键词', k), field('内容', c),
      h('div', { class: 'field inline' }, h('label', { text: '启用' }), en.el),
      h('div', { class: 'field' }, h('button', { class: 'btn danger', text: '删除此条目', onclick: function () { box.remove(); rows = rows.filter(function (r) { return r.box !== box; }); } })));
    rows.push({ box: box, t: t, k: k, c: c, en: en.input }); holder.appendChild(box);
  }
  entries.forEach(addEntry);
  body.appendChild(holder);
  body.appendChild(h('div', { class: 'btn-row' }, h('button', { class: 'btn', text: '＋ 添加条目', onclick: function () { addEntry({ enabled: true }); } }),
    h('button', { class: 'btn danger', text: '删除这个预设', onclick: function () {
      confirmSheet('删除「' + p.name + '」？\n用了它的角色会回到不使用预设。', '删除', async function () { await dbDel('offlinePresets', p.id); prEditing = null; back(); }, true);
    } })));
  body.appendChild(h('div', { class: 'hint', style: 'color:var(--sub);font-size:12px;line-height:1.7;padding:0 4px', text: '条目是写给模型的写作要求（文风、人称、描写重点、格式…）。关键词留空的条目每次都带入；填了关键词的，最近聊天里出现关键词才带入。字数在角色设置里填，这里不用写。' }));
  p._collect = function () {
    p.name = name.value.trim() || '未命名'; p.content = '';
    p.entries = rows.map(function (r) {
      return { title: r.t.value.trim(), keys: r.k.value.split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean), content: r.c.value, enabled: r.en.checked };
    }).filter(function (e) { return String(e.content).trim(); });
    return p;
  };
};
$('b-pr-save').onclick = async function () {
  if (!prEditing || !prEditing._collect) return;
  var p = prEditing._collect(); delete p._collect;
  await dbPut('offlinePresets', p); iosAlert('已保存', '预设已保存'); back();
};

/* ---------- 导入 / 导出 ---------- */
/* ====================================================================
 * 数据备份：分区导入导出 / 完整备份 / EPhone(旧小手机)备份导入 / 应急备份
 * ==================================================================== */
var API_KEYS_SET = ['baseUrl', 'apiKey', 'model', 'temperature', 'stream', 'secBaseUrl', 'secApiKey', 'secModel', 'apiPresets', 'activePresetId', 'secApiPresets', 'activeSecPresetId'];
/* 分区：id、名称、涵盖的数据库表、涵盖的设置项 */
var PARTS = [
  { id: 'chars', name: '角色人设', stores: ['characters'], hint: '角色设定、头像、世界书挂载等' },
  { id: 'personas', name: '用户人设', stores: ['userPersonas'] },
  { id: 'msgs', name: '聊天记录', stores: ['messages'] },
  { id: 'mems', name: '记忆', stores: ['memories'] },
  { id: 'thoughts', name: '心声', stores: ['thoughts'] },
  { id: 'music', name: '音乐歌单', stores: ['playlists'], settings: ['musicApi', 'musicApiBackup'], hint: '我和每个角色的歌单，以及音乐接口地址' },
  { id: 'moments', name: '朋友圈', stores: ['moments'], settings: ['myProfile'], hint: '动态、点赞、评论，以及个人主页（头像、昵称、签名、背景）' },
  { id: 'wb', name: '世界书', stores: ['worldBooks', 'worldBookCategories'] },
  { id: 'stk', name: '表情包', stores: ['stickers', 'stickerCategories'] },
  { id: 'presets', name: '预设（线下写作）', stores: ['offlinePresets'] },
  { id: 'beauty', name: '美化', stores: ['beautyPresets', 'miniPresets'], settings: BEAUTY_KEYS, files: ['homeBgFile', 'listBgFile', 'notifyFile'], hint: '主题、壁纸、字体、提示音、图标、CSS 及各种美化预设' },
  { id: 'api', name: 'API 设置', stores: [], settings: API_KEYS_SET, local: ['mp_tts', 'mp_tts_presets', 'mp_stt', 'mp_stt_presets'], hint: '含 API Key 及语音(TTS/STT)接口地址/密钥，请自己保管', secret: true },
  { id: 'misc', name: '其它设置', stores: [], settingsRest: true, hint: '世界书扫描深度、记忆条数、气泡速度、通知等' }
];
function partOf(id) { return PARTS.find(function (p) { return p.id === id; }); }
function restSettingKeys(s) {
  var used = {}; PARTS.forEach(function (p) { (p.settings || []).forEach(function (k) { used[k] = true; }); });
  return Object.keys(s).filter(function (k) { return !used[k]; });
}
async function partCountsLocal() {
  var o = {};
  for (var i = 0; i < PARTS.length; i++) {
    var p = PARTS[i], n = 0;
    for (var j = 0; j < p.stores.length; j++) { n += (await reqP(db.transaction(p.stores[j]).objectStore(p.stores[j]).count())); }
    o[p.id] = n;
  }
  return o;
}
/* ---------- 备份压缩 / 媒体精简工具（原生 Gzip 流，零依赖） ---------- */
function canGzip() { return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'; }
async function isGzipFile(f) {
  try {
    var b = new Uint8Array(await f.slice(0, 2).arrayBuffer());
    return b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b;
  } catch (e) { return false; }
}
async function gzipBlob(blob) {
  if (!canGzip()) return { blob: blob, gz: false };
  var st = blob.stream().pipeThrough(new CompressionStream('gzip'));
  var out = await new Response(st).blob();
  return { blob: new Blob([out], { type: 'application/gzip' }), gz: true };
}
async function gunzipToText(file) {
  if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持解压 .gz 备份文件，请升级或换 Chrome');
  var st = file.stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(st).text();
}
function stripMsgMedia(m, opt) {
  opt = opt || { img: true, aud: true };
  if (opt.img !== false && m.type === 'image' && m.content && /^data:/.test(m.content)) {
    return Object.assign({}, m, { content: '', meta: Object.assign({}, m.meta, { omitted: 'image' }) });
  }
  if (opt.aud !== false && m.type === 'voice' && m.meta && m.meta.audio && /^data:/.test(m.meta.audio)) {
    var mm = Object.assign({}, m.meta); delete mm.audio; mm.omitted = 'audio';
    return Object.assign({}, m, { meta: mm });
  }
  return m;
}
function fmtMB(bytes) {
  if (bytes < 1024 * 100) return Math.max(0.1, bytes / 1024).toFixed(0) + ' KB';
  return (bytes / 1048576).toFixed(2) + ' MB';
}

/* 边读库边写文件：用游标一批一批取，每攒够约 4MB 就封成一段 Blob，内存里不会同时放着整个备份。
 * opts: { mediaDays: 0=全部保留 | 15/30=仅保留近N天聊天图和语音 | -1=不打包任何聊天图和语音 } */
async function exportBlob(partIds, withKey, onStep, opts) {
  opts = opts || {};
  var mediaDays = Number(opts.mediaDays) || 0;
  var cutoff = mediaDays > 0 ? (Date.now() - mediaDays * 86400000) : (mediaDays < 0 ? Infinity : 0);
  var sel = partIds.map(partOf).filter(Boolean), sObj = null, local = null, files = null;
  var blobs = [], cur = [], curLen = 0, counts = {}, settingCounts = {}, omitted = { img: 0, aud: 0 };
  function flush() { if (cur.length) { blobs.push(new Blob(cur)); cur = []; curLen = 0; } }
  function push(s) { cur.push(s); curLen += s.length; if (curLen > 4000000) flush(); }
  push('{"format":"myphone-v1","exportedAt":' + Date.now() + ',"source":"myphone","parts":' + JSON.stringify(partIds));
  for (var i = 0; i < sel.length; i++) {
    var p = sel[i];
    if (p.secret && !withKey) continue;
    for (var j = 0; j < p.stores.length; j++) {
      var s = p.stores[j];
      if (onStep) onStep(p.name);
      push(',"' + s + '":[');
      counts[s] = await new Promise(function (res, rej) {
        var n = 0, req = db.transaction(s).objectStore(s).openCursor();
        req.onsuccess = function () {
          try {
            var c = req.result;
            if (!c) { res(n); return; }
            var val = c.value;
            if (s === 'messages' && cutoff && (val.ts || 0) < cutoff) {
              if (val.type === 'image' && val.content && /^data:/.test(val.content)) {
                val = stripMsgMedia(val, { img: true, aud: false }); omitted.img++;
              } else if (val.type === 'voice' && val.meta && val.meta.audio && /^data:/.test(val.meta.audio)) {
                val = stripMsgMedia(val, { img: false, aud: true }); omitted.aud++;
              }
            }
            push((n ? ',' : '') + JSON.stringify(val)); n++; c.continue();
          } catch (e) { rej(e); }
        };
        req.onerror = function () { rej(req.error); };
      });
      push(']');
    }
    var keys = p.settings || (p.settingsRest ? restSettingKeys(settings) : null);
    var nSet = 0;
    if (keys) { sObj = sObj || {}; keys.forEach(function (k) { if (settings[k] !== undefined) { sObj[k] = settings[k]; nSet++; } }); }
    if (p.local) { p.local.forEach(function (k) { try { var v = localStorage.getItem(k); if (v) { local = local || {}; local[k] = v; nSet++; } } catch (e) {} }); }   /* localStorage 里的 TTS 地址/密钥也带上，换包不用重新填 */
    if (p.files) { files = files || {}; p.files.forEach(function (k) { var v = k === 'homeBgFile' ? homeBgFile : (k === 'listBgFile' ? listBgFile : notifyFile); if (v) { files[k] = v; nSet++; } }); }
    if (!p.stores.length) settingCounts[p.id] = nSet;
  }
  if (local) push(',"local":' + JSON.stringify(local));
  if (files) push(',"files":' + JSON.stringify(files));
  if (sObj) push(',"settings":' + JSON.stringify(sObj));
  push('}'); flush();
  return { blob: new Blob(blobs, { type: 'application/json' }), counts: counts, settingCounts: settingCounts, omitted: omitted };
}
function stamp() { var d = new Date(); function z(n) { return (n < 10 ? '0' : '') + n; } return d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()); }
/* 每个分区一行「名称：N 项」，导出/导入完成后给你核对数量用 */
function countsText(counts) {
  var lines = [];
  PARTS.forEach(function (p) {
    if (!p.stores.length) return;
    var n = 0, has = false;
    p.stores.forEach(function (s) { if (counts[s] != null) { has = true; n += counts[s]; } });
    if (has && n > 0) lines.push(p.name + '：' + n + ' 项');
  });
  return lines.join('\n');
}
function showReport(title, text) {
  openSheet([h('h3', { text: title }), h('div', { class: 'hint', style: 'white-space:pre-wrap;line-height:1.7', text: text }),
    h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', text: '好', onclick: closeSheet }))]);
}
function bkPref(k, def) { try { var v = localStorage.getItem(k); return v == null ? def : v; } catch (e) { return def; } }
function bkSetPref(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
async function doExportParts(partIds, label, withKey, opts) {
  opts = opts || {};
  var useGzip = opts.gzip !== undefined ? !!opts.gzip : (canGzip() && bkPref('mp-bk-gz', '1') !== '0');
  var mediaDays = opts.mediaDays !== undefined ? Number(opts.mediaDays) : Number(bkPref('mp-bk-mdays', '0'));
  toast('正在导出…');
  try {
    var r = await exportBlob(partIds, withKey, function (n) { toast('正在导出：' + n); }, { mediaDays: mediaDays });
    var rawSize = r.blob.size, outBlob = r.blob, gzUsed = false;
    if (useGzip && canGzip()) {
      toast('正在压缩…');
      var gr = await gzipBlob(r.blob);
      outBlob = gr.blob; gzUsed = gr.gz;
    }
    var ext = gzUsed ? '.json.gz' : '.json';
    var tag = mediaDays > 0 ? ('-' + mediaDays + 'd') : (mediaDays < 0 ? '-lite' : '');
    await downloadBlob('myphone-' + label + tag + '-' + stamp() + ext, outBlob);
    try { localStorage.setItem('mp-last-export', String(Date.now())); } catch (e) {}
    var extra = [];
    if (gzUsed) extra.push('压缩：' + fmtMB(rawSize) + ' → ' + fmtMB(outBlob.size) + '（省 ' + Math.max(0, Math.round((1 - outBlob.size / (rawSize || 1)) * 100)) + '%，无损）');
    if (r.omitted && (r.omitted.img || r.omitted.aud)) {
      extra.push('本次导出已精简旧媒体：图片 ' + r.omitted.img + ' 张、语音 ' + r.omitted.aud + ' 条（文字与本地原文件未动）');
    }
    partIds.map(partOf).filter(function (p) { return p && !p.stores.length; }).forEach(function (p) {
      if (p.secret && !withKey) extra.push(p.name + '：未导出（你选的是「不含 API Key」）');
      else extra.push(p.name + '：' + (r.settingCounts[p.id] ? r.settingCounts[p.id] + ' 项设置' : '没有可导出的设置（可能还没填写）'));
    });
    if (label === 'full-nokey') extra.unshift('API 设置：未导出（你点的是「不含 API Key」）');
    showReport('已导出 ' + fmtMB(outBlob.size), [countsText(r.counts)].concat(extra).filter(Boolean).join('\n')); refreshBackupPage();
  } catch (e) { toast('导出失败：' + e.message); }
}

/* ---------- EPhone（旧小手机）备份 → myphone-v1 ---------- */
function ephoneToMyphone(backup, opts) {
  opts = opts || {};
  var d = backup && (backup.data || backup);
  if (!d || !Array.isArray(d.chats)) throw new Error('不是有效的 EPhone 备份（找不到 chats）');
  var keepAv = opts.avatar !== false, rep = { groups: 0, unknownTypes: {}, skipped: [] };
  var av = function (v) { return keepAv && typeof v === 'string' && v ? v : null; };
  var num = function (v) { var n = Number(v); return isFinite(n) ? n : null; };
  var TYPE = { text: 'text', sticker: 'sticker', quote_reply: 'text', pat_message: 'pat', transfer: 'transfer', recalled_message: 'recalled', voice_message: 'voice', offline_text: 'offline' };
  var out = { format: 'myphone-v1', exportedAt: Date.now(), source: 'ephone-backup', characters: [], userPersonas: [], messages: [], memories: [], thoughts: [],
    worldBooks: [], worldBookCategories: [], stickers: [], stickerCategories: [], offlinePresets: [], miniPresets: [] };
  var sid = function (v) { return v == null || v === 'uncategorized' ? null : String(v); };
  var ents = function (arr) {
    if (typeof arr === 'string') return arr.trim() ? [{ title: '', keys: [], content: arr, enabled: true }] : [];
    return (Array.isArray(arr) ? arr : []).map(function (e) { return { title: e.comment || e.title || '', keys: Array.isArray(e.keys) ? e.keys : [], content: e.content || '', enabled: e.enabled !== false }; });
  };
  var seenId = {};
  d.chats.forEach(function (c) {
    if (c.isGroup) { rep.groups++; return; }
    var s = c.settings || {};
    out.characters.push({
      id: c.id, name: c.name || c.originalName || '', realName: c.originalName || c.name || '',
      persona: s.aiPersona || '', userNickname: s.myNickname || '', userPersona: s.myPersona || '',
      avatar: av(s.aiAvatar), userAvatar: av(s.myAvatar),
      worldBookIds: Array.isArray(s.linkedWorldBookIds) ? s.linkedWorldBookIds : [],
      contextLimit: num(s.maxMemory), autoMemory: { enabled: !!s.enableAutoMemory, interval: num(s.autoMemoryInterval) || 20 },
      injectThought: !!s.injectLatestThought,
      offlineMode: !!s.isOfflineMode, offlineWords: { min: num(s.offlineMinLength) || 0, max: num(s.offlineMaxLength) || 0 },
      offlinePresetId: s.offlinePresetId || null,
      stickerCategoryIds: Array.isArray(s.stickerCategoryIds) ? s.stickerCategoryIds.map(sid) : null,
      chatBg: av(s.background) || '', chatFontSize: num(s.fontSize) || null, bubbleCss: s.customCss || ''
    });
    (c.history || []).forEach(function (m, i) {
      var t = m.type || (m.role === 'system' ? 'system' : 'text');
      var type = TYPE[t] || (t === 'system' ? 'system' : 'text');
      if (!TYPE[t] && t !== 'system') rep.unknownTypes[t] = (rep.unknownTypes[t] || 0) + 1;
      var msg = { id: c.id + '#' + i, characterId: c.id, role: m.role, type: type, content: m.content == null ? '' : String(m.content), ts: num(m.timestamp) || 0 };
      if (m.isHidden) msg.hidden = true;
      var meta = {};
      if (m.meaning) meta.meaning = m.meaning;
      if (m.quote) meta.quote = { content: m.quote.content, text: m.quote.content, senderName: m.quote.senderName, ts: m.quote.timestamp };
      if (type === 'transfer') { meta.amount = num(m.amount); meta.note = m.note || ''; meta.receiverName = m.receiverName || ''; if (m.status != null) meta.status = m.status; if (m.isReceived != null) meta.isReceived = m.isReceived; if (m.isRefund != null) meta.isRefund = m.isRefund; }
      if (type === 'recalled' && m.recalledData) {
        meta.recalled = m.recalledData;
        meta.orig = { type: m.recalledData.originalType || 'text', text: m.recalledData.originalContent || '' };
      }
      if (Object.keys(meta).length) msg.meta = meta;
      out.messages.push(msg);
    });
    (c.longTermMemory || []).forEach(function (m, i) {
      var r = m.source === 'refined';
      out.memories.push({ id: c.id + '#m' + i, characterId: c.id, content: m.content || '', ts: num(m.timestamp) || 0, kind: r ? 'refined' : 'summary', core: r ? true : undefined });
    });
    var th = (c.thoughtsHistory || []).slice();
    th.forEach(function (t) { out.thoughts.push({ characterId: c.id, heartfeltVoice: t.heartfeltVoice || '', randomJottings: t.randomJottings || '', ts: num(t.timestamp) || 0 }); });
    if (c.heartfeltVoice && !th.some(function (t) { return t.heartfeltVoice === c.heartfeltVoice; }))
      out.thoughts.push({ characterId: c.id, heartfeltVoice: c.heartfeltVoice, randomJottings: c.randomJottings || '', ts: num(c.lastMemorySummaryTimestamp) || Date.now() });
  });
  var cids = {}; out.characters.forEach(function (c) { cids[c.id] = 1; });
  (d.memories || []).forEach(function (m) { if (cids[m.chatId]) out.memories.push({ id: 'note#' + m.id, characterId: m.chatId, content: m.description || '', ts: num(m.timestamp) || 0, kind: 'note' }); });
  (d.personaPresets || []).forEach(function (p) { out.userPersonas.push({ id: p.id, persona: p.persona || '', avatar: av(p.avatar) }); });
  (d.worldBooks || []).forEach(function (w) { out.worldBooks.push({ id: w.id, name: w.name || '', categoryId: w.categoryId == null ? null : w.categoryId, entries: ents(w.content) }); });
  (d.worldBookCategories || []).forEach(function (c) { out.worldBookCategories.push({ id: c.id, name: c.name || '' }); });
  (d.userStickers || []).forEach(function (s) { out.stickers.push({ id: s.id, name: s.name || '', url: s.url || '', categoryId: sid(s.categoryId) }); });
  (d.stickerCategories || []).forEach(function (c) { out.stickerCategories.push({ id: String(c.id), name: c.name || '' }); });
  /* 预设：EPhone 的预设就是「条目 + 关键词」，原样保留成带条目的预设 */
  (d.presets || []).forEach(function (p) { out.offlinePresets.push({ id: p.id, name: p.name || '', content: typeof p.content === 'string' ? p.content : '', entries: typeof p.content === 'string' ? undefined : ents(p.content) }); });
  /* 外观：字体 / 气泡 CSS / 全局 CSS 预设 → 小预设 */
  (d.appearancePresets || []).forEach(function (a, i) {
    var id = 'mpe' + i, ts = Date.now() - i;
    if (a.type === 'font' && typeof a.value === 'string') out.miniPresets.push({ id: id, kind: 'font', name: a.name || '字体', ts: ts, v: { fontUrl: a.value, fontData: '', fontName: a.name || '' } });
    else if (a.type === 'bubble_theme' && a.value) out.miniPresets.push({ id: id, kind: 'bubble', name: a.name || '气泡', ts: ts, v: { css: (a.value.custom || '') } });
    else if (a.type === 'global_css' && typeof a.value === 'string') out.miniPresets.push({ id: id, kind: 'css', name: a.name || 'CSS', ts: ts, v: { css: a.value } });
  });
  /* 设置：API、壁纸、字体、提示音、CSS、桌面图标 */
  var st = {}, ac = (d.apiConfig && d.apiConfig[0]) || {}, gs = (d.globalSettings && d.globalSettings[0]) || {};
  if (ac.proxyUrl) { st.baseUrl = ac.proxyUrl; st.apiKey = ac.apiKey || ''; st.model = ac.model || ''; st.secBaseUrl = ac.secondaryProxyUrl || ''; st.secApiKey = ac.secondaryApiKey || ''; st.secModel = ac.secondaryModel || ''; }
  if (num(gs.apiTemperature) != null) st.temperature = num(gs.apiTemperature);
  if (Array.isArray(d.apiPresets) && d.apiPresets.length) st.apiPresets = d.apiPresets.map(function (p, i) { return { id: 'apie' + i, name: p.name || ('预设' + (i + 1)), baseUrl: p.proxyUrl || '', apiKey: p.apiKey || '', model: p.model || '', temperature: st.temperature != null ? st.temperature : 0.8, stream: false, secBaseUrl: p.secondaryProxyUrl || '', secApiKey: p.secondaryApiKey || '', secModel: p.secondaryModel || '' }; });
  if (typeof gs.wallpaper === 'string' && gs.wallpaper) st.homeBg = gs.wallpaper;
  if (typeof gs.fontUrl === 'string' && gs.fontUrl) st.fontUrl = gs.fontUrl;
  if (typeof gs.notificationSoundUrl === 'string' && gs.notificationSoundUrl) st.notifyUrl = gs.notificationSoundUrl;
  if (typeof gs.globalCss === 'string' && gs.globalCss) st.customCss = gs.globalCss;
  var IC = { qq: '聊天', 'world-book': '世界书', 'api-settings': 'API设置', wallpaper: '美化', preset: '预设' }, icons = {}, ai = gs.appIcons || {};
  Object.keys(IC).forEach(function (k) { if (typeof ai[k] === 'string' && ai[k] && keepAv) icons[IC[k]] = ai[k]; });
  if (Object.keys(icons).length) st.iconUrls = icons;
  if (Object.keys(st).length) { out.settings = st; out.settingsPartial = true; }
  /* 报告 */
  var none = [['doubanPosts', '豆瓣'], ['qzonePosts', '空间动态'], ['shoppingProducts', '购物商品'], ['userWallet', '钱包/基金'], ['favorites', '收藏'], ['musicLibrary', '音乐'], ['grAuthors', '作者库']];
  none.forEach(function (n) { var v = d[n[0]]; if (Array.isArray(v) && v.length) rep.skipped.push(n[1] + ' ' + v.length); });
  var extra = 0; d.chats.forEach(function (c) { if (!c.isGroup) extra += (c.memos || []).length + (c.diary || []).length + (c.todoList || []).length; });
  if (extra) rep.skipped.push('备忘录/日记/待办 ' + extra);
  return { result: out, report: rep };
}

/* ---------- 导入：识别文件 → 勾选分区 → 覆盖/合并 ---------- */
function detectFile(data) {
  if (data && data.format === 'myphone-v1') return { kind: 'myphone', data: data };
  if (data && ((data.data && Array.isArray(data.data.chats)) || Array.isArray(data.chats))) return { kind: 'ephone', data: data };
  return null;
}
function partsInData(data) {
  var res = [];
  PARTS.forEach(function (p) {
    var n = 0, has = false;
    p.stores.forEach(function (s) { if (Array.isArray(data[s])) { has = true; n += data[s].length; } });
    var keys = p.settings || (p.settingsRest && data.settings ? restSettingKeys(data.settings) : null);
    if (keys && data.settings) { var hit = keys.filter(function (k) { return data.settings[k] !== undefined; }).length; if (hit) { has = true; if (!p.stores.length) n = hit; } }
    if (p.files && data.files && Object.keys(data.files).some(function (k) { return p.files.indexOf(k) >= 0; })) has = true;
    if (p.local && data.local && p.local.some(function (k) { return data.local[k] != null; })) has = true;
    if (has && (n > 0 || p.settings || p.files || p.local)) res.push({ part: p, n: n });
  });
  return res;
}
async function applyImport(data, partIds, replaceMode) {
  var sel = partIds.map(partOf).filter(Boolean), patch = null;
  for (var i = 0; i < sel.length; i++) {
    var p = sel[i];
    for (var j = 0; j < p.stores.length; j++) {
      var s = p.stores[j]; if (!Array.isArray(data[s])) continue;
      if (replaceMode) await dbClear(s);
      if (s === 'characters') {
        /* 文件里没有记忆/心声（分区导入或旧备份）时，用数据库里现有的来推算书签 */
        var memSrc = Array.isArray(data.memories) ? data.memories : await dbAll('memories');
        var thSrc = Array.isArray(data.thoughts) ? data.thoughts : await dbAll('thoughts');
        var lastBy = {}, rollPtr = {}; memSrc.forEach(function (m) { if (m.roll && m.ptr) rollPtr[m.characterId] = Math.max(rollPtr[m.characterId] || 0, m.ptr); else if (m.kind !== 'note' && m.kind !== 'profile' && !m.core) lastBy[m.characterId] = Math.max(lastBy[m.characterId] || 0, m.to || m.ts || 0); });
        var lastTh = {}; thSrc.forEach(function (t) { lastTh[t.characterId] = Math.max(lastTh[t.characterId] || 0, t.ts || 0); });
        data[s].forEach(function (c) { if (c.lastSummaryTs == null) c.lastSummaryTs = rollPtr[c.id] || lastBy[c.id] || 0; if (c.lastThoughtTs == null) c.lastThoughtTs = lastTh[c.id] || 0; });
      }
      var arr = data[s];
      for (var k = 0; k < arr.length; k += 4000) await dbBulkPut(s, arr.slice(k, k + 4000));   /* 分批写，几万条消息也不会卡死 */
    }
    var keys = p.settings || (p.settingsRest && data.settings ? restSettingKeys(data.settings) : null);
    if (keys && data.settings) { patch = patch || {}; keys.forEach(function (k) { if (data.settings[k] !== undefined) patch[k] = data.settings[k]; }); }
    if (p.local && data.local) { p.local.forEach(function (k) { if (data.local[k] != null) { try { localStorage.setItem(k, String(data.local[k])); } catch (e) {} } }); }
    if (p.files && data.files) {
      if (data.files.homeBgFile != null) { homeBgFile = data.files.homeBgFile; await dbPut('settings', { key: 'homeBgFile', data: homeBgFile }); }
      if (data.files.listBgFile != null) { listBgFile = data.files.listBgFile; await dbPut('settings', { key: 'listBgFile', data: listBgFile }); }
      if (data.files.notifyFile != null) { notifyFile = data.files.notifyFile; await dbPut('settings', { key: 'notifyFile', data: notifyFile }); }
    }
  }
  if (patch) { Object.assign(settings, patch); await saveSettings(); }
  chars = await dbAll('characters'); applyTheme(); try { await renderHome(); } catch (e) {} renderList();
}
/* ---------- 流式读取备份：一次只在内存里放一小块，一条记录一条记录交给回调 ----------
 * 备份文件最外层是 { "key": 值, ... }。值是数组（各数据表）就逐条交出，其它值（设置等）整个交出。
 * cb.arrayStart(key) / cb.item(key, 原始文本) / cb.value(key, 原始文本)，回调可以是 async。 */
async function streamBackup(file, cb, onProgress, chunkSize) {
  var CH = chunkSize || 4 * 1024 * 1024, dec = new TextDecoder('utf-8'), off = 0, text = '', p = 0;
  var TRUNC = '文件不完整（可能没下载完，或中途被截断）';
  var gz = await isGzipFile(file), gzReader = null, gzDone = false;
  if (gz) {
    if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持读取 .gz 压缩备份，请升级或换 Chrome');
    var totalSz = file.size || 1, readRaw = 0;
    var srcStream = new ReadableStream({
      pull: async function (ctrl) {
        if (readRaw >= file.size) { ctrl.close(); return; }
        var buf = await file.slice(readRaw, readRaw + CH).arrayBuffer();
        readRaw += buf.byteLength;
        if (onProgress) onProgress(Math.min(1, readRaw / totalSz));
        ctrl.enqueue(new Uint8Array(buf));
      }
    });
    gzReader = srcStream.pipeThrough(new DecompressionStream('gzip')).getReader();
  }
  async function fill() {
    if (gz) {
      if (gzDone) return false;
      var got = '';
      while (got.length < 262144) {
        var rd = await gzReader.read();
        if (rd.done) { gzDone = true; got += dec.decode(); break; }
        got += dec.decode(rd.value, { stream: true });
      }
      if (!got) return false;
      text += got;
      return true;
    }
    if (off >= file.size) return false;
    var buf = await file.slice(off, off + CH).arrayBuffer();
    off += buf.byteLength;
    text += dec.decode(buf, { stream: off < file.size });
    if (onProgress) onProgress(off / file.size);
    return true;
  }
  function compact() { if (p > 1048576) { text = text.slice(p); p = 0; } }
  async function skipWs() {
    for (;;) {
      while (p < text.length) { var c = text.charCodeAt(p); if (c === 32 || c === 10 || c === 13 || c === 9 || c === 0xFEFF) p++; else return true; }
      text = ''; p = 0;
      if (!(await fill())) return false;
    }
  }
  /* 从 p 开始找出一个完整 JSON 值的结尾（不含），数据不够就继续读；字符串里的括号、引号、转义都会正确跳过 */
  async function valueEnd() {
    var i = p, depth = 0, inStr = false, c = text.charCodeAt(i);
    if (c === 34) { inStr = true; i++; }
    else if (c === 91 || c === 123) { depth = 1; i++; }
    else {   /* 数字 / true / false / null：读到分隔符为止 */
      for (;;) {
        while (i < text.length) { c = text.charCodeAt(i); if (c === 44 || c === 93 || c === 125 || c === 32 || c === 10 || c === 13 || c === 9) return i; i++; }
        if (!(await fill())) return i;
      }
    }
    for (;;) {
      if (inStr) {
        var q = text.indexOf('"', i);
        if (q < 0) { i = text.length; if (!(await fill())) throw new Error(TRUNC); continue; }
        var b = q - 1, n = 0; while (b >= p && text.charCodeAt(b) === 92) { n++; b--; }   /* 引号前连续反斜杠是奇数个 → 这个引号被转义了 */
        i = q + 1;
        if (n % 2 === 0) { inStr = false; if (depth === 0) return i; }
        continue;
      }
      var hit = false;
      while (i < text.length) {
        c = text.charCodeAt(i);
        if (c === 34) { inStr = true; i++; hit = true; break; }
        if (c === 91 || c === 123) depth++;
        else if (c === 93 || c === 125) { depth--; if (depth === 0) return i + 1; }
        i++;
      }
      if (!hit && !(await fill())) throw new Error(TRUNC);
    }
  }
  if (!(await skipWs())) throw new Error('文件是空的');
  if (text.charCodeAt(p) !== 123) throw new Error('不是备份文件（最外层不是 { }）');
  p++;
  for (;;) {
    if (!(await skipWs())) throw new Error(TRUNC);
    var c = text.charCodeAt(p);
    if (c === 44) { p++; continue; }
    if (c === 125) break;
    if (c !== 34) throw new Error('文件格式不对');
    var ke = await valueEnd(), key = JSON.parse(text.slice(p, ke)); p = ke;
    if (!(await skipWs())) throw new Error(TRUNC);
    if (text.charCodeAt(p) !== 58) throw new Error('文件格式不对');
    p++;
    if (!(await skipWs())) throw new Error(TRUNC);
    if (text.charCodeAt(p) === 91) {
      p++;
      if (cb.arrayStart) await cb.arrayStart(key);
      for (;;) {
        if (!(await skipWs())) throw new Error(TRUNC);
        c = text.charCodeAt(p);
        if (c === 44) { p++; continue; }
        if (c === 93) { p++; break; }
        var ie = await valueEnd(), raw = text.slice(p, ie); p = ie;
        if (cb.item) await cb.item(key, raw);
        compact();
      }
    } else {
      var ve = await valueEnd(), vraw = text.slice(p, ve); p = ve;
      if (cb.value) await cb.value(key, vraw);
      compact();
    }
  }
}

/* 第一遍：只数数、看有哪些内容，不解析记录、不写库；顺便确认文件是完整的 */
async function scanBackup(file, onProgress, chunkSize) {
  var sum = { format: null, counts: {}, settingsKeys: [], fileKeys: [], localKeys: [] };
  await streamBackup(file, {
    value: function (key, raw) {
      if (key === 'format') { try { sum.format = JSON.parse(raw); } catch (e) {} }
      else if (key === 'settings' || key === 'files' || key === 'local') {
        var o; try { o = JSON.parse(raw); } catch (e) { throw new Error('「' + key + '」部分损坏'); }
        var ks = o && typeof o === 'object' ? Object.keys(o) : [];
        if (key === 'settings') sum.settingsKeys = ks; else if (key === 'files') sum.fileKeys = ks; else sum.localKeys = ks;
      }
    },
    arrayStart: function (key) { if (sum.counts[key] == null) sum.counts[key] = 0; },
    item: function (key) { sum.counts[key]++; }
  }, onProgress, chunkSize);
  return sum;
}
function isPartSettingKey(k) { return PARTS.some(function (p) { return (p.settings || []).indexOf(k) >= 0; }); }
function partsInSummary(sum) {
  var res = [];
  PARTS.forEach(function (p) {
    var n = 0, has = false, sk = sum.settingsKeys;
    p.stores.forEach(function (s) { if (sum.counts[s] != null) { has = true; n += sum.counts[s]; } });
    var keys = p.settings || (p.settingsRest && sk.length ? sk.filter(function (k) { return !isPartSettingKey(k); }) : null);
    if (keys && sk.length) { var hit = keys.filter(function (k) { return sk.indexOf(k) >= 0; }).length; if (hit) { has = true; if (!p.stores.length) n = hit; } }
    if (p.files && sum.fileKeys.some(function (k) { return p.files.indexOf(k) >= 0; })) has = true;
    if (p.local && p.local.some(function (k) { return sum.localKeys.indexOf(k) >= 0; })) has = true;
    if (has && (n > 0 || p.settings || p.files || p.local)) res.push({ part: p, n: n });
  });
  return res;
}

function dbDelMany(store, keys) {
  dbDirty = true;
  return new Promise(function (res, rej) {
    if (!keys || !keys.length) return res();
    var tx = db.transaction(store, 'readwrite'), os = tx.objectStore(store);
    for (var i = 0; i < keys.length; i++) os.delete(keys[i]);
    tx.oncomplete = res; tx.onerror = function () { rej(tx.error); }; tx.onabort = function () { rej(tx.error); };
  });
}
/* 总结 / 心声进度缺失（旧备份）时，用库里现有的记忆和心声推算 */
async function inferPointers(need) {
  var mem = await dbAll('memories'), th = await dbAll('thoughts'), lastBy = {}, rollPtr = {}, lastTh = {};
  mem.forEach(function (m) { if (m.roll && m.ptr) rollPtr[m.characterId] = Math.max(rollPtr[m.characterId] || 0, m.ptr); else if (m.kind !== 'note' && m.kind !== 'profile' && !m.core) lastBy[m.characterId] = Math.max(lastBy[m.characterId] || 0, m.to || m.ts || 0); });
  th.forEach(function (t) { lastTh[t.characterId] = Math.max(lastTh[t.characterId] || 0, t.ts || 0); });
  for (var i = 0; i < need.length; i++) {
    var n = need[i], c = await dbGet('characters', n.id); if (!c) continue;
    var ch = false;
    if (n.sum && c.lastSummaryTs == null) { c.lastSummaryTs = rollPtr[c.id] || lastBy[c.id] || 0; ch = true; }
    if (n.th && c.lastThoughtTs == null) { c.lastThoughtTs = lastTh[c.id] || 0; ch = true; }
    if (ch) await dbPut('characters', c);
  }
}
/* 心声表没有主键：按「角色+时间+内容」去重，重复导入不会越导越多 */
async function mergeThoughts(list, replaceMode) {
  var sig = function (t) { return t.characterId + '|' + t.ts + '|' + (t.heartfeltVoice || ''); };
  var ex = await dbAllWithKeys('thoughts'), have = {}, incoming = {};
  list.forEach(function (t) { incoming[sig(t)] = 1; });
  ex.forEach(function (e) { have[sig(e.value)] = 1; });
  var add = list.filter(function (t) { var k = sig(t); if (k in have) return false; have[k] = 1; return true; });
  await dbBulkPut('thoughts', add);
  if (replaceMode) { var del = ex.filter(function (e) { return !incoming[sig(e.value)]; }).map(function (e) { return e.key; }); await dbDelMany('thoughts', del); }
}

/* 第二遍：边读边写。
 * 覆盖模式「先写入、全部成功后才删」——中途不管哪一步出错，旧数据都还在。
 * 记录按数据量分批写入（约 6MB 一批），不会因为一批带图的记录太大而卡住。 */
async function applyImportStream(file, partIds, replaceMode, onProgress, chunkSize) {
  var sel = partIds.map(partOf).filter(Boolean), wantStore = {}, present = {}, seen = {}, wrote = {}, pend = {}, pendBytes = {};
  var needPtr = [], thoughtsIn = [], patch = null, warns = [];
  sel.forEach(function (p) { p.stores.forEach(function (s) { wantStore[s] = true; }); });
  var explicit = {}, restSel = sel.some(function (p) { return p.settingsRest; }), wantFiles = sel.some(function (p) { return p.files; });
  sel.forEach(function (p) { (p.settings || []).forEach(function (k) { explicit[k] = true; }); });
  function allowed(k) { return explicit[k] || (restSel && !isPartSettingKey(k)); }
  async function flush(s) { var a = pend[s]; if (a && a.length) { pend[s] = []; pendBytes[s] = 0; await dbBulkPut(s, a); } }

  await streamBackup(file, {
    arrayStart: function (key) { if (wantStore[key]) present[key] = true; },
    item: async function (key, raw) {
      if (!wantStore[key]) return;
      var o = JSON.parse(raw);
      wrote[key] = (wrote[key] || 0) + 1;
      if (key === 'thoughts') { thoughtsIn.push(o); return; }
      if (key === 'characters' && (o.lastSummaryTs == null || o.lastThoughtTs == null)) needPtr.push({ id: o.id, sum: o.lastSummaryTs == null, th: o.lastThoughtTs == null });
      (seen[key] = seen[key] || new Set()).add(String(o[STORES[key].keyPath]));
      (pend[key] = pend[key] || []).push(o); pendBytes[key] = (pendBytes[key] || 0) + raw.length;
      if (pendBytes[key] > 6000000 || pend[key].length >= 2000) await flush(key);
    },
    value: async function (key, raw) {
      if (key === 'settings') {
        var so = JSON.parse(raw); patch = patch || {};
        Object.keys(so).forEach(function (k) { if (allowed(k) && so[k] !== undefined) patch[k] = so[k]; });
      } else if (key === 'local') {
        var lo = JSON.parse(raw);
        sel.forEach(function (p) { if (p.local) p.local.forEach(function (k) { if (lo[k] != null) { try { localStorage.setItem(k, String(lo[k])); } catch (e) {} } }); });
      } else if (key === 'files' && wantFiles) {
        var fo = JSON.parse(raw);
        if (fo.homeBgFile != null) { homeBgFile = fo.homeBgFile; await dbPut('settings', { key: 'homeBgFile', data: homeBgFile }); }
        if (fo.listBgFile != null) { listBgFile = fo.listBgFile; await dbPut('settings', { key: 'listBgFile', data: listBgFile }); }
        if (fo.notifyFile != null) { notifyFile = fo.notifyFile; await dbPut('settings', { key: 'notifyFile', data: notifyFile }); }
      }
    }
  }, onProgress, chunkSize);

  var stores = Object.keys(pend);
  for (var a = 0; a < stores.length; a++) await flush(stores[a]);
  if (present.thoughts) await mergeThoughts(thoughtsIn, replaceMode);
  if (needPtr.length) await inferPointers(needPtr);
  /* 到这里所有写入都成功了，才开始删备份里没有的旧记录（覆盖模式） */
  if (replaceMode) {
    var ps = Object.keys(present);
    for (var b = 0; b < ps.length; b++) {
      var s = ps[b]; if (s === 'thoughts') continue;
      var keys = await reqP(db.transaction(s).objectStore(s).getAllKeys()), sn = seen[s] || new Set();
      var del = keys.filter(function (k) { return !sn.has(String(k)); });
      for (var d = 0; d < del.length; d += 2000) await dbDelMany(s, del.slice(d, d + 2000));
      var left = await reqP(db.transaction(s).objectStore(s).count());
      if (left !== sn.size) warns.push(s + '：文件里 ' + (wrote[s] || 0) + ' 条，库里现在 ' + left + ' 条（有重复编号被合并）');
    }
  }
  if (patch && Object.keys(patch).length) { Object.assign(settings, patch); await saveSettings(); }
  return { wrote: wrote, warns: warns };
}
async function afterImportRefresh() { chars = await dbAll('characters'); applyTheme(); try { await renderHome(); } catch (e) {} renderList(); }

/* 导入弹层：勾选分区 + 覆盖/合并；runner(ids, replaceMode) 负责真正导入 */
function showImportSheet(avail, note, runner) {
  var checks = {}, list = h('div', { class: 'imp-list' });
  avail.forEach(function (a) {
    var cb = h('input', { type: 'checkbox' }); cb.checked = true;
    checks[a.part.id] = cb;
    list.appendChild(h('label', { class: 'imp-row' }, cb, h('span', { class: 'imp-n', text: a.part.name }), h('span', { class: 'imp-c', text: a.part.stores.length ? a.n + ' 项' : '设置' })));
  });
  var modeSel = h('select', {}, h('option', { value: 'replace', text: '覆盖：以备份为准（推荐，恢复备份用）' }), h('option', { value: 'merge', text: '合并：保留现有，同 ID 的被覆盖' }));
  openSheet([h('h3', { text: '选择要导入的分区' }), h('div', { class: 'hint', text: note }), list, field('导入方式', modeSel),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '开始导入', onclick: async function () {
        var ids = avail.filter(function (a) { return checks[a.part.id].checked; }).map(function (a) { return a.part.id; });
        if (!ids.length) { toast('至少勾一项'); return; }
        var replaceMode = modeSel.value === 'replace'; closeSheet();
        await runner(ids, replaceMode);
      } }),
      h('button', { class: 'btn', text: '取消', onclick: closeSheet }))]);
}
function importReportText(ids, r) {
  var t = countsText(r.wrote), only = ids.map(partOf).filter(function (p) { return p && !p.stores.length; }).map(function (p) { return p.name; });
  if (only.length) t += (t ? '\n' : '') + only.join('、') + '：已导入设置';
  if (r.warns.length) t += '\n\n请注意：\n' + r.warns.join('\n');
  return t || '完成';
}

async function peekHeadText(f) {
  if (await isGzipFile(f)) {
    if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持读取 .gz 压缩备份');
    var reader = f.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    var dec = new TextDecoder('utf-8'), out = '';
    try {
      while (out.length < 4096) {
        var r = await reader.read();
        if (r.done) break;
        out += dec.decode(r.value, { stream: true });
      }
    } finally { try { await reader.cancel(); } catch (e) {} }
    return out;
  }
  return new TextDecoder().decode(await f.slice(0, 4096).arrayBuffer());
}
async function loadImportFile(f, onlyParts) {
  var head = '';
  try { head = await peekHeadText(f); } catch (e) { showReport('读取失败', e.message); return; }
  if (/"format"\s*:\s*"myphone-v1"/.test(head)) return loadImportStream(f, onlyParts);
  return loadImportLegacy(f, onlyParts);
}
/* 本小手机导出的 myphone-v1：流式读取，大文件也不会把内存撑爆 */
async function loadImportStream(f, onlyParts) {
  var sum;
  try { toast('正在检查文件…'); sum = await scanBackup(f, function (x) { toast('正在检查文件… ' + Math.round(x * 100) + '%'); }); }
  catch (e) { showReport('这个文件有问题', e.message + '\n\n你现有的数据没有被改动。'); return; }
  var avail = partsInSummary(sum); if (onlyParts) avail = avail.filter(function (a) { return onlyParts.indexOf(a.part.id) >= 0; });
  if (!avail.length) { toast('文件里没有可导入的内容'); return; }
  showImportSheet(avail, '识别为 myphone-v1 备份，文件完整。大文件会一条一条读取，不会占满内存。覆盖模式：导入全部成功后，才会删掉备份里没有的旧记录，中途出错旧数据不会丢。', async function (ids, replaceMode) {
    toast('导入中，请稍候…');
    try {
      var r = await applyImportStream(f, ids, replaceMode, function (x) { toast('导入中… ' + Math.round(x * 100) + '%'); });
      await afterImportRefresh(); markDirty2(); refreshBackupPage();
      showReport('导入完成', importReportText(ids, r));
    } catch (e) { showReport('导入没有完成', e.message + '\n\n已经写入的部分会保留，你原来的记录没有被删除。重新导入一次就行。'); }
  });
}
/* EPhone 旧备份等其它格式：需要整份读进内存转换（这类文件通常不大） */
async function loadImportLegacy(f, onlyParts) {
  var data;
  try { toast('正在读取文件…'); var rawL = (await isGzipFile(f)) ? await gunzipToText(f) : await f.text(); data = JSON.parse(rawL.replace(/^\uFEFF/, '')); }
  catch (e) { toast('文件不是有效的 JSON（或太大，手机内存不够）'); return; }
  var det = detectFile(data); if (!det) { toast('不认识这个文件：不是 myphone-v1，也不是 EPhone 备份'); return; }
  var rep = null;
  if (det.kind === 'ephone') {
    try { var cv = ephoneToMyphone(data, { avatar: true }); data = cv.result; rep = cv.report; } catch (e) { toast('转换失败：' + e.message); return; }
  }
  var avail = partsInData(data); if (onlyParts) avail = avail.filter(function (a) { return onlyParts.indexOf(a.part.id) >= 0; });
  if (!avail.length) { toast('文件里没有可导入的内容'); return; }
  var note = det.kind === 'ephone' ? '识别为 EPhone 旧小手机备份，已自动转换。' + (rep && rep.groups ? ' 已跳过群聊 ' + rep.groups + ' 个。' : '') + (rep && rep.skipped.length ? ' 这个小手机里没有对应位置的内容未导入：' + rep.skipped.join('、') + '。' : '') : '识别为 myphone-v1 备份。';
  showImportSheet(avail, note, async function (ids, replaceMode) {
    toast('导入中，请稍候…');
    try { await applyImport(data, ids, replaceMode); iosAlert('导入完成', ids.map(function (i) { return partOf(i).name; }).join('、')); markDirty2(); refreshBackupPage(); }
    catch (e) { toast('导入失败：' + e.message); }
  });
}

var importOnly = null;
function startImport(onlyParts) { importOnly = onlyParts || null; var fi = $('file-import'); fi.setAttribute('accept', '.json,.gz,application/json,application/gzip'); fi.click(); }
$('file-import').addEventListener('change', function () { var f = this.files[0]; this.value = ''; if (f) loadImportFile(f, importOnly); });

/* ---------- 应急备份：页面隐藏/关闭时自动把全部数据存一份到浏览器的缓存仓库；数据库被清空/损坏时可一键恢复 ---------- */
var EMG_CACHE = 'myphone-emergency', EMG_ON_KEY = 'mp-emg-on', EMG_META = 'mp-emg-meta';
var dbDirty = false, emgBusy = false;
function markDirty2() { dbDirty = true; }
function emgEnabled() { try { return localStorage.getItem(EMG_ON_KEY) !== '0'; } catch (e) { return true; } }
function emgMeta() { try { return JSON.parse(localStorage.getItem(EMG_META) || 'null'); } catch (e) { return null; } }
async function emergencyBackup(force) {
  if (emgBusy || !('caches' in window)) return false;
  if (!force && (!emgEnabled() || !dbDirty)) return false;
  emgBusy = true;
  try {
    var all = PARTS.map(function (p) { return p.id; }), r = await exportBlob(all, true), blob = r.blob, gz = false;
    var n = { chars: r.counts.characters || 0, msgs: r.counts.messages || 0 };
    if (!force && !n.chars && !n.msgs) return false;                  /* 空库不覆盖已有的应急备份 */
    if (canGzip()) { try { var gr = await gzipBlob(blob); blob = gr.blob; gz = gr.gz; } catch (e) {} }
    var meta = emgMeta() || {}, slot = meta.slot === 'a' ? 'b' : 'a', cache = await caches.open(EMG_CACHE);
    await cache.put('/__emg/' + slot + '.json', new Response(blob));  /* 交替写两份：写到一半断了，上一份仍完好 */
    localStorage.setItem(EMG_META, JSON.stringify({ slot: slot, ts: Date.now(), size: blob.size, gz: gz, chars: n.chars, msgs: n.msgs }));
    dbDirty = false; return true;
  } catch (e) { return false; } finally { emgBusy = false; }
}
async function emergencyBlob() {
  var m = emgMeta(); if (!m || !('caches' in window)) return null;
  var cache = await caches.open(EMG_CACHE), r = await cache.match('/__emg/' + m.slot + '.json'); if (!r) return null;
  return await r.blob();
}
document.addEventListener('visibilitychange', function () { if (document.hidden) emergencyBackup(false); });
window.addEventListener('pagehide', function () { emergencyBackup(false); });
setInterval(function () { var m = emgMeta(); if (!document.hidden && dbDirty && (!m || Date.now() - m.ts > 10 * 60 * 1000)) emergencyBackup(false); }, 60 * 1000);
async function checkEmergencyRestore() {
  try {
    var m = emgMeta(); if (!m || !m.chars) return;
    var nc = await reqP(db.transaction('characters').objectStore('characters').count());
    if (nc > 0) return;                                              /* 数据库里有东西，不打扰 */
    openSheet([h('h3', { text: '发现应急备份' }),
      h('div', { class: 'hint', text: '现在数据库是空的，但浏览器里存着一份应急备份：' + new Date(m.ts).toLocaleString() + '，' + m.chars + ' 个角色、' + m.msgs + ' 条消息。要恢复吗？' }),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn primary', text: '恢复', onclick: async function () { closeSheet(); await restoreEmergency(); } }),
        h('button', { class: 'btn', text: '先不用', onclick: closeSheet }))]);
  } catch (e) {}
}
async function restoreEmergency() {
  var blob = await emergencyBlob(); if (!blob) { toast('没找到应急备份'); return; }
  toast('正在恢复…');
  try {
    var r = await applyImportStream(blob, PARTS.map(function (p) { return p.id; }), true, function (x) { toast('正在恢复… ' + Math.round(x * 100) + '%'); });
    await afterImportRefresh(); markDirty2();
    showReport('已恢复', (r.wrote.characters || 0) + ' 个角色 · ' + (r.wrote.messages || 0) + ' 条消息' + (r.warns.length ? '\n\n' + r.warns.join('\n') : '')); refreshBackupPage();
  } catch (e) { toast('恢复失败：' + e.message); }
}

/* ---------- 空间占用体检 & 本地旧媒体清理 ---------- */
async function calcStorageReport(onStep) {
  var st = {
    msgImg: { name: '聊天图片', bytes: 0, n: 0 },
    msgAud: { name: '我的语音录音', bytes: 0, n: 0 },
    msgTxt: { name: '聊天文字（含 AI 语音文字）', bytes: 0, n: 0 },
    moments: { name: '朋友圈（含配图）', bytes: 0, n: 0 },
    charBg: { name: '角色头像与聊天背景', bytes: 0, n: 0 },
    beauty: { name: '美化（壁纸 / 字体 / 提示音 / 预设）', bytes: 0, n: 0 },
    stk: { name: '表情包', bytes: 0, n: 0 },
    other: { name: '世界书 / 记忆 / 心声 / 歌单 / 其它', bytes: 0, n: 0 }
  };
  function scanStore(name, fn) {
    return new Promise(function (res, rej) {
      var req = db.transaction(name).objectStore(name).openCursor();
      req.onsuccess = function () {
        var c = req.result; if (!c) return res();
        try { fn(c.value); } catch (e) {}
        c.continue();
      };
      req.onerror = function () { rej(req.error); };
    });
  }
  if (onStep) onStep('聊天记录');
  await scanStore('messages', function (m) {
    var len = JSON.stringify(m).length;
    if (m.type === 'image' && m.content && /^data:/.test(m.content)) {
      var il = m.content.length; st.msgImg.bytes += il; st.msgImg.n++; st.msgTxt.bytes += Math.max(0, len - il);
    } else if (m.type === 'voice' && m.meta && m.meta.audio && /^data:/.test(m.meta.audio)) {
      var al = m.meta.audio.length; st.msgAud.bytes += al; st.msgAud.n++; st.msgTxt.bytes += Math.max(0, len - al);
    } else {
      st.msgTxt.bytes += len; st.msgTxt.n++;
    }
  });
  if (onStep) onStep('朋友圈 / 角色 / 表情包');
  await scanStore('moments', function (m) { st.moments.bytes += JSON.stringify(m).length; st.moments.n++; });
  await scanStore('characters', function (c) {
    var total = JSON.stringify(c).length;
    var med = (c.chatBg && /^data:/.test(c.chatBg) ? c.chatBg.length : 0) + (c.avatar && /^data:/.test(c.avatar) ? c.avatar.length : 0) + (c.userAvatar && /^data:/.test(c.userAvatar) ? c.userAvatar.length : 0);
    st.charBg.bytes += med; if (med) st.charBg.n++;
    st.other.bytes += Math.max(0, total - med);
  });
  await scanStore('stickers', function (s) { st.stk.bytes += JSON.stringify(s).length; st.stk.n++; });
  if (onStep) onStep('美化与预设');
  await scanStore('beautyPresets', function (p) { st.beauty.bytes += JSON.stringify(p).length; st.beauty.n++; });
  await scanStore('miniPresets', function (p) { st.beauty.bytes += JSON.stringify(p).length; st.beauty.n++; });
  if (homeBgFile) { st.beauty.bytes += homeBgFile.length; st.beauty.n++; }
  if (listBgFile) { st.beauty.bytes += listBgFile.length; st.beauty.n++; }
  if (notifyFile) { st.beauty.bytes += notifyFile.length; st.beauty.n++; }
  if (settings.fontData) { st.beauty.bytes += settings.fontData.length; st.beauty.n++; }
  if (settings.iconUrls) st.beauty.bytes += JSON.stringify(settings.iconUrls).length;
  var restStores = ['worldBooks', 'worldBookCategories', 'memories', 'thoughts', 'offlinePresets', 'playlists', 'userPersonas', 'stickerCategories'];
  for (var i = 0; i < restStores.length; i++) {
    await scanStore(restStores[i], function (v) { st.other.bytes += JSON.stringify(v).length; st.other.n++; });
  }
  var list = Object.keys(st).map(function (k) { return st[k]; }).sort(function (a, b) { return b.bytes - a.bytes; });
  var total = list.reduce(function (n, x) { return n + x.bytes; }, 0);
  return { total: total, list: list };
}
async function previewPruneMedia(days, opt) {
  var cutoff = Date.now() - days * 86400000, imgN = 0, audN = 0, bytes = 0;
  await new Promise(function (res, rej) {
    var req = db.transaction('messages').objectStore('messages').openCursor();
    req.onsuccess = function () {
      var c = req.result; if (!c) return res();
      var m = c.value;
      if ((m.ts || 0) < cutoff) {
        if (opt.img && m.type === 'image' && m.content && /^data:/.test(m.content)) { imgN++; bytes += m.content.length; }
        if (opt.aud && m.type === 'voice' && m.meta && m.meta.audio && /^data:/.test(m.meta.audio)) { audN++; bytes += m.meta.audio.length; }
      }
      c.continue();
    };
    req.onerror = function () { rej(req.error); };
  });
  return { imgN: imgN, audN: audN, bytes: bytes };
}
async function runPruneMedia(days, opt) {
  var cutoff = Date.now() - days * 86400000, imgN = 0, audN = 0, batch = [];
  await new Promise(function (res, rej) {
    var req = db.transaction('messages').objectStore('messages').openCursor();
    req.onsuccess = function () {
      var c = req.result; if (!c) return res();
      var m = c.value;
      if ((m.ts || 0) < cutoff) {
        if (opt.img && m.type === 'image' && m.content && /^data:/.test(m.content)) {
          batch.push(stripMsgMedia(m, { img: true, aud: false })); imgN++;
        } else if (opt.aud && m.type === 'voice' && m.meta && m.meta.audio && /^data:/.test(m.meta.audio)) {
          batch.push(stripMsgMedia(m, { img: false, aud: true })); audN++;
        }
      }
      c.continue();
    };
    req.onerror = function () { rej(req.error); };
  });
  for (var i = 0; i < batch.length; i += 500) await dbBulkPut('messages', batch.slice(i, i + 500));
  markDirty2();
  return { imgN: imgN, audN: audN };
}
function openPruneSheet() {
  var dSel = h('select', {},
    h('option', { value: '15', text: '清理 15 天前的旧媒体' }),
    h('option', { value: '30', text: '清理 30 天前的旧媒体' }),
    h('option', { value: '7', text: '清理 7 天前的旧媒体' }),
    h('option', { value: '60', text: '清理 60 天前的旧媒体' }));
  dSel.value = '30';
  var cbImg = h('input', { type: 'checkbox' }); cbImg.checked = true;
  var cbAud = h('input', { type: 'checkbox' }); cbAud.checked = true;
  var prevEl = h('div', { class: 'hint', style: 'margin:8px 0;color:var(--sub)', text: '正在统计…' });
  var okBtn = h('button', { class: 'btn danger', text: '确认清理', disabled: true });
  async function upd() {
    okBtn.disabled = true; prevEl.textContent = '正在统计…';
    if (!cbImg.checked && !cbAud.checked) { prevEl.textContent = '请至少勾选一项'; return; }
    var r = await previewPruneMedia(Number(dSel.value), { img: cbImg.checked, aud: cbAud.checked });
    if (!r.imgN && !r.audN) { prevEl.textContent = '没有符合条件的旧媒体可清理。'; return; }
    prevEl.textContent = '预计清理：图片 ' + r.imgN + ' 张、语音录音 ' + r.audN + ' 条，可释放约 ' + fmtMB(r.bytes) + '。\n文字记录、语音转写文字和 AI 记忆会完整保留。';
    prevEl.style.whiteSpace = 'pre-line';
    okBtn.disabled = false;
  }
  dSel.onchange = cbImg.onchange = cbAud.onchange = upd;
  okBtn.onclick = function () {
    var days = Number(dSel.value), opt = { img: cbImg.checked, aud: cbAud.checked };
    confirmSheet('确认清理 ' + days + ' 天前的本地媒体？\n此操作不可撤销（建议先导出一份完整备份）。文字与记忆不受影响。', '确认清理', async function () {
      toast('正在清理…');
      try {
        var r = await runPruneMedia(days, opt);
        if (cur && s_chatActive()) reloadChat();
        showReport('清理完成', '已清理本地旧图片 ' + r.imgN + ' 张、旧语音音频 ' + r.audN + ' 条。\n文字和记忆均完好保留。');
        refreshBackupPage();
      } catch (e) { toast('清理失败：' + e.message); }
    }, true);
  };
  openSheet([
    h('h3', { text: '清理本地过期语音 / 图片' }),
    h('div', { class: 'hint', text: '只删除聊天里超过指定天数的图片与你发的语音音频流，保留文字记录与转写内容。AI 语音本身只存文字，不占备份体积。' }),
    field('清理范围', dSel),
    h('label', { class: 'imp-row' }, cbAud, h('span', { class: 'imp-n', text: '我发的语音录音（保留转写文字）' })),
    h('label', { class: 'imp-row' }, cbImg, h('span', { class: 'imp-n', text: '聊天图片（保留已过期占位）' })),
    prevEl,
    h('div', { class: 'btn-row' }, okBtn, h('button', { class: 'btn', text: '取消', onclick: closeSheet }))
  ]);
  upd();
}

/* ---------- 数据备份全屏页 ---------- */
function refreshBackupPage() { if ($('s-backup') && $('s-backup').classList.contains('active')) renderBackupPage(); }
async function renderBackupPage() {
  var body = $('bk-body'); body.innerHTML = '';
  var counts = await partCountsLocal(), m = emgMeta(), lastExp = 0; try { lastExp = Number(localStorage.getItem('mp-last-export')) || 0; } catch (e) {}
  var days = lastExp ? Math.floor((Date.now() - lastExp) / 86400000) : null;
  var checked = {}, grid = h('div', { class: 'imp-list' });
  PARTS.forEach(function (p) {
    var cb = h('input', { type: 'checkbox' }); cb.checked = !p.secret; checked[p.id] = cb;
    grid.appendChild(h('label', { class: 'imp-row' }, cb, h('span', { class: 'imp-n', text: p.name }), h('span', { class: 'imp-c', text: p.stores.length ? counts[p.id] + ' 项' : '设置' })));
  });
  function picked() { return PARTS.filter(function (p) { return checked[p.id].checked; }).map(function (p) { return p.id; }); }

  /* 0 导出优化选项（压缩 + 导出时仅保留近 N 天媒体） */
  var gzOn = canGzip() && bkPref('mp-bk-gz', '1') !== '0';
  var gzSw = switchEl(gzOn, function (v) { bkSetPref('mp-bk-gz', v ? '1' : '0'); });
  var mdSel = h('select', {},
    h('option', { value: '0', text: '全部保留（完整备份）' }),
    h('option', { value: '30', text: '仅打包最近 30 天的聊天图片和语音' }),
    h('option', { value: '15', text: '仅打包最近 15 天的聊天图片和语音' }),
    h('option', { value: '-1', text: '极速轻量：不打包聊天图片和语音（只留文字）' }));
  mdSel.value = bkPref('mp-bk-mdays', '0');
  mdSel.onchange = function () { bkSetPref('mp-bk-mdays', mdSel.value); };

  /* 1 完整备份 */
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '完整备份' }),
    h('div', { class: 'bt-hint', text: days == null ? '还没有导出过备份文件。' : (days === 0 ? '今天已导出过备份文件。' : '上次导出备份文件是 ' + days + ' 天前。') + (days >= 7 ? ' 建议再导出一份。' : '') }),
    canGzip() ? h('div', { class: 'field inline' }, h('div', {}, h('label', { text: '无损压缩导出（.json.gz）' }), h('div', { class: 'hint', text: '流式压缩，不损任何数据，体积更小且不容易崩；导入时自动识别新旧格式' })), gzSw.el) : null,
    field('导出时的旧媒体策略（不改动手机本地数据）', mdSel, '选「仅打包最近 15/30 天」时，日常备份很小很快，手机里原图和录音依然完好'),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '导出全部（含 API Key）', onclick: function () { doExportParts(PARTS.map(function (p) { return p.id; }), 'full', true); } }),
      h('button', { class: 'btn', text: '导出全部（不含 API Key）', onclick: function () { doExportParts(PARTS.filter(function (p) { return !p.secret; }).map(function (p) { return p.id; }), 'full-nokey', false); } })),
    h('div', { class: 'btn-row' }, h('button', { class: 'btn', text: '导入备份文件（自动识别 .json / .json.gz）', onclick: function () { startImport(null); } })),
    h('div', { class: 'bt-hint', text: '支持本小手机导出的 myphone-v1（含压缩版 .json.gz），也支持 EPhone 旧小手机的备份。导入时可勾选分区。' })));

  /* 2 体积体检与旧媒体清理 */
  var diagBox = h('div', { class: 'bt-hint', text: '点下方「空间占用体检」查看图片、语音、美化预设、字体等各占多少 MB。' });
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '体积体检与瘦身' }), diagBox,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '空间占用体检', onclick: async function () {
        diagBox.textContent = '正在扫描数据库…';
        try {
          var rep = await calcStorageReport(function (s) { diagBox.textContent = '正在扫描：' + s + '…'; });
          diagBox.innerHTML = '';
          diagBox.appendChild(h('div', { style: 'font-weight:600;margin-bottom:6px;color:var(--ink)', text: '当前数据总计约 ' + fmtMB(rep.total) + '（未压缩 JSON 估算）' }));
          rep.list.forEach(function (it) {
            if (!it.bytes) return;
            var pct = rep.total ? Math.round(it.bytes / rep.total * 100) : 0;
            diagBox.appendChild(h('div', { style: 'margin:5px 0' },
              h('div', { style: 'display:flex;justify-content:space-between;font-size:12.5px' },
                h('span', { text: it.name + (it.n ? '（' + it.n + ' 项）' : '') }),
                h('span', { style: 'color:var(--sub)', text: fmtMB(it.bytes) + ' · ' + pct + '%' })),
              h('div', { style: 'height:5px;border-radius:3px;background:var(--accent);opacity:.75;width:' + Math.max(2, pct) + '%' })));
          });
        } catch (e) { diagBox.textContent = '体检失败：' + e.message; }
      } }),
      h('button', { class: 'btn danger', text: '清理本地旧语音 / 图片…', onclick: openPruneSheet })),
    h('div', { class: 'bt-hint', text: '提示：如果「美化」占比很高，通常是因为上传了大字体/原图壁纸，或多个美化预设里重复存了它们。' })));

  /* 3 分区 */
  body.appendChild(h('div', { class: 'glass' }, h('h4', { text: '按分区导出 / 导入' }), grid,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '导出所选分区', onclick: function () { var ids = picked(); if (!ids.length) { toast('至少勾一项'); return; } doExportParts(ids, 'part', ids.indexOf('api') >= 0); } }),
      h('button', { class: 'btn', text: '导入所选分区…', onclick: function () { var ids = picked(); if (!ids.length) { toast('至少勾一项'); return; } startImport(ids); } })),
    h('div', { class: 'bt-hint', text: 'API 设置里有 Key，导出时默认不勾，需要的话自己勾上并保管好文件。' })));

  /* 4 应急 */
  var emgBox = h('div', { class: 'glass' }, h('h4', { text: '应急备份（防网页崩溃 / 数据被清）' }));
  var sw = switchEl(emgEnabled(), function (v) { try { localStorage.setItem(EMG_ON_KEY, v ? '1' : '0'); } catch (e) {} });
  emgBox.appendChild(h('div', { class: 'field inline' }, h('label', { text: '自动应急备份' }), sw.el));
  emgBox.appendChild(h('div', { class: 'bt-hint', text: m ? '最近一份：' + new Date(m.ts).toLocaleString() + '，' + m.chars + ' 个角色 / ' + m.msgs + ' 条消息 / ' + fmtMB(m.size) + (m.gz ? '（已压缩）' : '') : '还没有应急备份。' }));
  emgBox.appendChild(h('div', { class: 'btn-row' },
    h('button', { class: 'btn', text: '立即备份一次', onclick: async function () { toast('备份中…'); var ok = await emergencyBackup(true); toast(ok ? '已备份' : '备份失败（浏览器不支持或空间不足）'); renderBackupPage(); } }),
    h('button', { class: 'btn', text: '从应急备份恢复', onclick: function () { if (!m) { toast('还没有应急备份'); return; } confirmSheet('用应急备份覆盖现在的全部数据？', '恢复', restoreEmergency, true); } }),
    h('button', { class: 'btn', text: '下载应急备份文件', onclick: async function () { var b = await emergencyBlob(); if (!b) { toast('没有应急备份'); return; } var gz = await isGzipFile(b); try { await downloadBlob('myphone-emergency-' + stamp() + (gz ? '.json.gz' : '.json'), b); } catch (e) { toast('下载失败：' + e.message); } } })));
  emgBox.appendChild(h('div', { class: 'bt-hint', text: '原理：每次你切走/关闭网页（以及每隔约 10 分钟）且数据有变化时，自动把全部数据压缩存一份到浏览器的缓存仓库，交替写两份，写坏一份还有上一份。下次打开如果发现数据库是空的，会提示一键恢复。\n限制：这份备份和网页数据在同一个浏览器里，如果你手动「清除网站数据」或卸载浏览器，它也会一起没。所以请隔一阵导出一份备份文件，存到手机文件/网盘里。' }));
  body.appendChild(emgBox);
}
onShow['s-backup'] = renderBackupPage;


/* ---------- 美化页保存总开关 ---------- */
var beautySnap = null;
function snapBeauty() { return JSON.stringify({ s: settings, bg: homeBgFile || '', lbg: listBgFile || '', nf: notifyFile || '' }); }
function beautyDirty() { return beautySnap !== null && snapBeauty() !== beautySnap; }
async function restoreBeauty() {
  if (beautySnap === null) return;
  var o = JSON.parse(beautySnap); settings = o.s; homeBgFile = o.bg; listBgFile = o.lbg || ''; notifyFile = o.nf;
  if (homeBgFile) await dbPut('settings', { key: 'homeBgFile', data: homeBgFile }); else await dbDel('settings', 'homeBgFile');
  if (listBgFile) await dbPut('settings', { key: 'listBgFile', data: listBgFile }); else await dbDel('settings', 'listBgFile');
  if (notifyFile) await dbPut('settings', { key: 'notifyFile', data: notifyFile }); else await dbDel('settings', 'notifyFile');
  await saveSettings(); applyTheme(); await renderHome();
}
$('b-beauty-save').onclick = function () { beautySnap = snapBeauty(); iosAlert('已保存', '美化设置已保存'); };

/* ====================================================================
 * 网易云音乐 / 一起听
 * 三块：① 数据源（NeteaseCloudMusicApi 接口 + 本地歌单）② 本地播放状态机（单人听歌 / 双人一起听）③ 搭车聊天请求
 *  · 网页不能直连网易云（跨域），要在「网易云音乐」页右上角设置里填一个 NeteaseCloudMusicApi 接口地址（https）。
 *  · 歌单存在 IndexedDB 的 playlists 表：每个人（我 / 每个角色）一份 { id:'pl-<owner>', owner, songs:[{id,name,artist,cover,dt}] }，不走网络。
 *  · 全局只有一个 Audio。桌面「网易云音乐」= 单人后台听歌，不弹悬浮窗、不碰提示词；
 *    聊天里点「＋ → 一起听」才绑定当前角色：弹双人头像悬浮窗，并在每次聊天请求里顺带带上「正在听什么、唱到哪句」，
 *    角色想切歌就在回复末尾写 [CMD:NEXT_SONG] / [CMD:PLAY_SONG:歌名]，前端抓到后删掉标记并直接本地切歌。全程零额外请求。
 * ==================================================================== */
var mu = { audio: new Audio(), queue: [], idx: -1, song: null, owner: 'me', lrc: [], lrcI: -1, tk: 0, fail: 0, loading: false, together: null };
mu.audio.preload = 'auto';
var muOwner = 'me';

function muBase() { return String(settings.musicApi || '').trim().replace(/\/+$/, ''); }
function muBackup() { return String(settings.musicApiBackup || '').trim().replace(/\/+$/, ''); }
function muFetch(base, path, params) {
  var q = Object.keys(params || {}).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
  var url = base + path + '?' + (q ? q + '&' : '') + 'timestamp=' + Date.now();
  var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 15000);
  return fetch(url, { signal: ctl.signal }).then(function (r) {
    clearTimeout(tm); if (!r.ok) throw new Error('接口返回 ' + r.status + '（' + path + '）'); return r.json();
  }, function (e) {
    clearTimeout(tm); throw new Error(e && e.name === 'AbortError' ? '接口超时，换个接口地址试试' : '连不上接口：地址写错、不是 https、或接口没开跨域');
  });
}
function muNorm(s) {
  var ar = s.ar || s.artists || [], al = s.al || s.album || {};
  return { id: s.id, name: s.name || '', artist: ar.map(function (a) { return a.name; }).filter(Boolean).join('/'), cover: al.picUrl || al.blurPicUrl || '', dt: s.dt || s.duration || 0 };
}
async function muSearch(base, kw) {
  var r = await muFetch(base, '/cloudsearch', { keywords: kw, limit: 20 }), l = (r.result && r.result.songs) || [];
  if (!l.length) { try { r = await muFetch(base, '/search', { keywords: kw, limit: 20 }); l = (r.result && r.result.songs) || []; } catch (e) {} }
  return l.map(muNorm);
}
/* 歌单链接 / ID → 全部歌曲（分页拉，最多 1000 首） */
async function muImportPlaylist(txt) {
  var m = String(txt).match(/(?:playlist\?id=|playlist\/|[?&]id=)(\d{3,})/) || String(txt).match(/^\s*(\d{3,})\s*$/);
  if (!m) throw new Error('没认出歌单：请粘贴歌单链接，或只填歌单 ID（数字）');
  var base = muBase(), all = [], off = 0;
  for (;;) {
    var r = await muFetch(base, '/playlist/track/all', { id: m[1], limit: 200, offset: off }), s = (r.songs || []).map(muNorm);
    all = all.concat(s); if (s.length < 200 || all.length >= 1000) break; off += 200;
  }
  if (!all.length) { var d = await muFetch(base, '/playlist/detail', { id: m[1] }); all = ((d.playlist && d.playlist.tracks) || []).map(muNorm); }
  if (!all.length) throw new Error('这个歌单里没拿到歌（可能是私密歌单，或接口不支持）');
  return all;
}
/* 歌单（每人一份）读写 */
async function muGetList(owner) { return (await dbGet('playlists', 'pl-' + owner)) || { id: 'pl-' + owner, owner: owner, songs: [] }; }
async function muAdd(owner, songs) {
  var pl = await muGetList(owner), have = {}; pl.songs.forEach(function (s) { have[s.id] = true; });
  var add = songs.filter(function (s) { if (have[s.id]) return false; have[s.id] = true; return true; });
  pl.songs = pl.songs.concat(add); await dbPut('playlists', pl); return add.length;
}

/* 拿播放直链：主接口 → （空 / 只有试听）备用音源按原 ID、再按「歌名+歌手」搜索替换 → 最后试官方外链 */
async function muResolve(song) {
  async function fromApi(base, id) {
    try { var r = await muFetch(base, '/song/url/v1', { id: id, level: 'standard' }), d = r.data && r.data[0]; if (d && d.url && !d.freeTrialInfo) return d.url; } catch (e) {}
    try { var r2 = await muFetch(base, '/song/url', { id: id }), d2 = r2.data && r2.data[0]; if (d2 && d2.url && !d2.freeTrialInfo) return d2.url; } catch (e) {}
    return '';
  }
  var main = muBase(), bk = muBackup(), url = '';
  if (main) url = await fromApi(main, song.id);
  if (!url && bk) {
    url = await fromApi(bk, song.id);
    if (!url) { try { var rs = await muSearch(bk, (song.name + ' ' + song.artist).trim()); for (var i = 0; i < rs.length && i < 3 && !url; i++) url = await fromApi(bk, rs[i].id); } catch (e) {} }
  }
  if (!url) url = 'https://music.163.com/song/media/outer/url?id=' + song.id + '.mp3';
  return url.replace(/^http:/, 'https:');
}

/* 歌词：[mm:ss.xx]文字 → [{t, text}] */
function muParseLrc(txt) {
  var out = [];
  String(txt || '').split(/\r?\n/).forEach(function (ln) {
    var re = /\[(\d+):(\d+)(?:[.:](\d+))?\]/g, m, ts = [], last = 0;
    while ((m = re.exec(ln))) { ts.push(Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number('0.' + m[3]) : 0)); last = re.lastIndex; }
    var text = ln.slice(last).trim();
    if (ts.length && text) ts.forEach(function (t) { out.push({ t: t, text: text }); });
  });
  return out.sort(function (a, b) { return a.t - b.t; });
}
function muLineAt(t) { var k = -1; for (var i = 0; i < mu.lrc.length; i++) { if (mu.lrc[i].t <= t) k = i; else break; } return k; }
async function muLoadLyric(song, tk) {
  if (!muBase()) return;
  try {
    var r = await muFetch(muBase(), '/lyric', { id: song.id });
    if (tk !== mu.tk) return;
    mu.lrc = muParseLrc(r && r.lrc && r.lrc.lyric); mu.lrcI = -1; muBuildLrcPanel(); muTick();
  } catch (e) {}
}

/* ---- 播放状态机 ---- */
async function muPlayQueue(queue, idx, owner) { mu.queue = queue.slice(); mu.owner = owner || 'me'; return muPlayAt(idx); }
async function muPlayAt(i) {
  var s = mu.queue[i]; if (!s) return;
  mu.idx = i; mu.song = s; mu.loading = true; mu.lrc = []; mu.lrcI = -1; var tk = ++mu.tk;
  muBuildLrcPanel(); muUI();
  try {
    var url = await muResolve(s); if (tk !== mu.tk) return;
    mu.audio.src = url; await mu.audio.play();
  } catch (e) { if (tk === mu.tk && !(e && e.name === 'AbortError')) toast('这首放不了：' + s.name); }
  if (tk !== mu.tk) return;
  mu.loading = false; muLoadLyric(s, tk); muUI();
}
function muNext(dir) {
  if (!mu.queue.length) return;
  var n = mu.queue.length, i = (mu.idx + (dir || 1) + n) % n;
  if (muMode() === 'shuffle' && n > 1) { do { i = Math.floor(Math.random() * n); } while (i === mu.idx); }
  muPlayAt(i);
}
function muToggle() {
  if (!mu.song) return;
  muDucked = false; clearTimeout(muResumeT);
  if (mu.audio.paused) mu.audio.play().catch(function () {}); else mu.audio.pause();
}
function muStop() { muDucked = false; mu.tk++; mu.audio.pause(); mu.audio.removeAttribute('src'); mu.song = null; mu.queue = []; mu.idx = -1; mu.lrc = []; mu.together = null; muUI(); }
mu.audio.addEventListener('ended', function () {
  if (muMode() === 'one' && mu.song) { mu.audio.currentTime = 0; mu.audio.play().catch(function () { muPlayAt(mu.idx); }); return; }
  muNext(1);
});
mu.audio.addEventListener('play', muUI); mu.audio.addEventListener('pause', muUI);
mu.audio.addEventListener('playing', function () { mu.fail = 0; muUI(); });
mu.audio.addEventListener('error', function () {
  if (!mu.song || !mu.audio.getAttribute('src')) return;
  toast('「' + mu.song.name + '」放不了（可能是 VIP / 没有版权；可在音乐库填备用音源）');
  mu.fail++; if (mu.fail < 3 && mu.queue.length > 1) muNext(1);
});
mu.audio.addEventListener('timeupdate', muTick);
/* 角色语音 / 自己的语音 / 录音 在播的时候先把歌暂停，播完自动接着放（提示音不算） */
var muHolds = new Set(), muDucked = false, muResumeT = 0;
function muHold(tok) { muHolds.add(tok); clearTimeout(muResumeT); if (!muDucked && mu.song && !mu.audio.paused) { muDucked = true; try { mu.audio.pause(); } catch (e) {} } }
function muRelease(tok) {
  muHolds.delete(tok); if (muHolds.size || !muDucked) return;
  clearTimeout(muResumeT);
  muResumeT = setTimeout(function () { if (muHolds.size || !muDucked) return; muDucked = false; if (mu.song && mu.audio.paused) mu.audio.play().catch(function () {}); }, 300);
}
(function () {
  var mp = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    var el = this;
    if (el !== mu.audio && !el.__skip) {
      if (!el.__dk) { el.__dk = 1; ['ended', 'pause', 'error', 'emptied', 'abort'].forEach(function (ev) { el.addEventListener(ev, function () { muRelease(el); }); }); }
      muHold(el);
    }
    var p = mp.apply(this, arguments);
    if (p && p.catch) p.catch(function () { if (el !== mu.audio) muRelease(el); });
    return p;
  };
})();
function muTick() {
  var t = mu.audio.currentTime || 0, k = muLineAt(t), d = mu.audio.duration;
  var bar = document.querySelector('#music-mini .mm-bar i'); if (bar && d > 0) bar.style.width = Math.min(100, t / d * 100) + '%';
  if (k !== mu.lrcI) { mu.lrcI = k; muLrcUI(); }
}
function muFmt(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
function muCleanLine(t) { t = String(t || '').trim(); return /纯音乐|请欣赏|暂无歌词|没有歌词|无歌词|歌词.*(暂无|获取失败)/.test(t) ? '' : t; }
function muCurLine() { return mu.lrcI >= 0 && mu.lrc[mu.lrcI] ? mu.lrc[mu.lrcI].text : ''; }
/* 系统通知栏 / 锁屏上的播放控制 */
function muMedia() {
  try {
    if (!('mediaSession' in navigator)) return;
    if (!mu.song) { navigator.mediaSession.metadata = null; return; }
    navigator.mediaSession.metadata = new MediaMetadata({ title: mu.song.name, artist: mu.song.artist, artwork: mu.song.cover ? [{ src: mu.song.cover, sizes: '512x512' }] : [] });
    navigator.mediaSession.setActionHandler('play', muToggle); navigator.mediaSession.setActionHandler('pause', muToggle);
    navigator.mediaSession.setActionHandler('nexttrack', function () { muNext(1); }); navigator.mediaSession.setActionHandler('previoustrack', function () { muNext(-1); });
  } catch (e) {}
}

/* ---- 界面同步：音乐页迷你播放条 + 聊天里的双人悬浮窗 ---- */
function muCover(s, cls) {
  var c = h('div', { class: cls || 'mu-cov' });
  if (s && s.cover) c.appendChild(h('img', { src: s.cover + (s.cover.indexOf('?') < 0 ? '?param=96y96' : ''), alt: '' })); else c.textContent = '♪';
  return c;
}
var muPlaySvg = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>', muPauseSvg = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
var muNextSvg = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6 5l9 7-9 7zM17 5h2v14h-2z"/></svg>', muPrevSvg = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M18 5l-9 7 9 7zM5 5h2v14H5z"/></svg>';
function muBtn(svg, fn, cls) { var b = h('button', { type: 'button', class: 'mu-ic ' + (cls || ''), onclick: function (e) { e.stopPropagation(); fn(); } }); b.innerHTML = svg; return b; }
function muUI() {
  muMedia();
  /* 音乐页底部迷你条 */
  var mini = $('music-mini');
  if (mini) {
    mini.innerHTML = '';
    if (mu.song) {
      mini.hidden = false;
      var playing = !mu.audio.paused;
      mini.appendChild(h('div', { class: 'mm-bar' }, h('i')));
      mini.appendChild(h('div', { class: 'mm-main' }, muCover(mu.song), h('div', { class: 'mu-info' }, h('div', { class: 'mu-name', text: mu.song.name }), h('div', { class: 'mu-sub', text: (mu.loading ? '加载中… ' : '') + mu.song.artist })),
        muBtn(muPrevSvg, function () { muNext(-1); }), muBtn(playing ? muPauseSvg : muPlaySvg, muToggle, 'big'), muBtn(muNextSvg, function () { muNext(1); }),
        h('button', { type: 'button', class: 'mu-ic', text: '✕', onclick: function () { muStop(); renderMusicKeep(); } })));
      muTick();
    } else mini.hidden = true;
  }
  refreshListenPop();
  if ($('s-music') && $('s-music').classList.contains('active')) muMarkRows();
}
function muMarkRows() { document.querySelectorAll('#music-body .mu-row[data-sid]').forEach(function (r) { r.classList.toggle('on', !!mu.song && String(mu.song.id) === r.getAttribute('data-sid')); }); }

/* 聊天里的「一起听」悬浮窗：双人头像呼吸灯 + 当前歌词，点开展开滚动歌词 */
/* ---- 一起听悬浮窗：长条 / 迷你球两种形态，可拖动并记位置；迷你球时顶栏正中显示歌名+歌词（长按可调位） ---- */
function lpLoad(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function lpSave(k, v) { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch (e) {} }
var lpMode = (function () { try { return localStorage.getItem('mp_lp_mode') === 'ball' ? 'ball' : 'bar'; } catch (e) { return 'bar'; } })();
var lpDragged = false;
function lpDims(mode) {
  var host = $('s-chat'), pop = $('listen-pop');
  if (mode === 'ball') return { w: 70, h: 46 };
  return { w: Math.min(host.clientWidth * 0.92, 360), h: pop.classList.contains('open') ? pop.offsetHeight : 50 };
}
function lpClamp(l, t, d) { var host = $('s-chat'); return { l: Math.max(0, Math.min(host.clientWidth - d.w, l)), t: Math.max(0, Math.min(host.clientHeight - d.h, t)) }; }
function lpApplyPos() {
  var pop = $('listen-pop'), pos = lpLoad('mp_lp_pos'); if (!pop) return;
  if (!pos || typeof pos.l !== 'number') { pop.style.left = ''; pop.style.top = ''; pop.style.transform = ''; return; }
  var c = lpClamp(pos.l, pos.t, lpDims(lpMode));
  pop.style.left = c.l + 'px'; pop.style.top = c.t + 'px'; pop.style.transform = 'none';
}
/* 切换形态：以当前中心点为准变形（不跳位置），带过渡动画 */
function lpSetMode(m) {
  var pop = $('listen-pop'), host = $('s-chat'), hr = host.getBoundingClientRect(), r = pop.getBoundingClientRect();
  var cx = r.left - hr.left + r.width / 2, cy = r.top - hr.top + r.height / 2;
  pop.style.transition = 'none'; pop.style.left = (r.left - hr.left) + 'px'; pop.style.top = (r.top - hr.top) + 'px'; pop.style.transform = 'none'; void pop.offsetWidth; pop.style.transition = '';
  pop.classList.remove('open');
  lpMode = m; lpSave('mp_lp_mode', m);
  var d = lpDims(m), c = lpClamp(cx - d.w / 2, cy - d.h / 2, d);
  lpSave('mp_lp_pos', { l: c.l, t: c.t });
  refreshListenPop();
}
function lpTopApply() { var t = $('lp-top'), o = lpLoad('mp_lp_top') || {}; if (t) { t.style.setProperty('--dx', (o.dx || 0) + 'px'); t.style.setProperty('--dy', (o.dy || 0) + 'px'); } }
function ensureListenPop() {
  var pop = $('listen-pop'); if (!pop || pop.firstChild) return pop;
  var pill = h('div', { class: 'lp-pill' },
    h('div', { class: 'lp-avs', id: 'lp-avs' }), h('div', { class: 'lp-txt' }, h('div', { class: 'mu-name', id: 'lp-name' }), h('div', { class: 'mu-lrc', id: 'lp-line' })),
    (function () { var b = muBtn(muPlaySvg, muToggle, 'lp-play'); b.id = 'lp-play'; return b; })());
  pop.appendChild(pill);
  pop.appendChild(h('div', { class: 'lp-more' }, h('div', { class: 'lp-lrc', id: 'lp-lrc' }),
    h('div', { class: 'lp-ctl' }, (function () { var mb = muBtn('', function () { muCycleMode(); }, 'lp-mode'); mb.id = 'lp-mode'; return mb; })(), muBtn(muPrevSvg, function () { muNext(-1); }), muBtn(muNextSvg, function () { muNext(1); }),
      h('button', { type: 'button', class: 'lp-end', text: '结束一起听', onclick: function (e) { e.stopPropagation(); muUnbind(true); } }))));
  /* 点击：点歌名区 = 展开/收起歌词；点头像、空白处 = 长条 ⇄ 迷你球。按钮自己 stopPropagation，不会触发 */
  pill.addEventListener('click', function (e) {
    if (lpDragged || e.target.closest('.mu-ic')) return;
    if (lpMode === 'bar' && e.target.closest('.lp-txt')) { pop.classList.toggle('open'); muLrcUI(); return; }
    lpSetMode(lpMode === 'bar' ? 'ball' : 'bar');
  });
  /* 拖动：位移超过 5px 才算拖，松手不触发点击；限制在聊天页可视区内 */
  var st = null;
  pill.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.mu-ic')) return;
    var hr = $('s-chat').getBoundingClientRect(), r = pop.getBoundingClientRect();
    st = { id: e.pointerId, x: e.clientX, y: e.clientY, l: r.left - hr.left, t: r.top - hr.top, moved: false };
    document.addEventListener('pointermove', mvf); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  });
  function mvf(e) {
    if (!st || e.pointerId !== st.id) return;
    var dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.moved && Math.hypot(dx, dy) <= 5) return;
    if (!st.moved) { st.moved = true; pop.classList.add('dragging'); pop.style.transform = 'none'; try { pill.setPointerCapture(e.pointerId); } catch (er) {} }
    var host = $('s-chat'), l = Math.max(0, Math.min(host.clientWidth - pop.offsetWidth, st.l + dx)), t = Math.max(0, Math.min(host.clientHeight - pop.offsetHeight, st.t + dy));
    pop.style.left = l + 'px'; pop.style.top = t + 'px'; st.cl = l; st.ct = t; lpSave('mp_lp_pos', { l: l, t: t }); e.preventDefault();
  }
  function end(e) {
    document.removeEventListener('pointermove', mvf); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end);
    if (!st || e.pointerId !== st.id) return;
    if (st.moved) { lpSave('mp_lp_pos', { l: st.cl, t: st.ct }); lpDragged = true; setTimeout(function () { lpDragged = false; }, 80); }
    pop.classList.remove('dragging'); st = null;
  }
  /* 迷你球时，顶栏正中的歌名+歌词；长按约 400ms 后可拖到别处，位置记在 localStorage */
  var top = h('div', { id: 'lp-top' }, h('div', { class: 'mu-name', id: 'lp-top-name' }), h('div', { class: 'mu-lrc', id: 'lp-top-line' }));
  $('s-chat').appendChild(top); lpTopApply();
  var ts = null;
  top.addEventListener('pointerdown', function (e) {
    var o = lpLoad('mp_lp_top') || {};
    ts = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: o.dx || 0, dy: o.dy || 0, on: false, nx: o.dx || 0, ny: o.dy || 0 };
    try { top.setPointerCapture(e.pointerId); } catch (er) {}
    ts.timer = setTimeout(function () { if (!ts) return; ts.on = true; top.classList.add('drag'); if (navigator.vibrate) { try { navigator.vibrate(12); } catch (er) {} } }, 400);
  });
  top.addEventListener('pointermove', function (e) {
    if (!ts || e.pointerId !== ts.id) return;
    var mx = e.clientX - ts.x, my = e.clientY - ts.y;
    if (!ts.on) { if (Math.hypot(mx, my) > 8) { clearTimeout(ts.timer); ts = null; } return; }
    var host = $('s-chat'), hw = host.clientWidth / 2;
    ts.nx = Math.max(-hw, Math.min(hw, ts.dx + mx)); ts.ny = Math.max(-8, Math.min(host.clientHeight - 60, ts.dy + my));
    top.style.setProperty('--dx', ts.nx + 'px'); top.style.setProperty('--dy', ts.ny + 'px'); e.preventDefault();
  });
  function tend(e) { if (!ts || e.pointerId !== ts.id) return; clearTimeout(ts.timer); if (ts.on) lpSave('mp_lp_top', { dx: ts.nx, dy: ts.ny }); top.classList.remove('drag'); ts = null; }
  top.addEventListener('pointerup', tend); top.addEventListener('pointercancel', tend);
  top.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  return pop;
}
function refreshListenPop() {
  var pop = ensureListenPop(); if (!pop) return;
  var on = !!(mu.together && cur && mu.together === cur.id && mu.song);
  pop.classList.toggle('on', on); pop.classList.toggle('ball', lpMode === 'ball');
  $('lp-top').classList.toggle('on', on && lpMode === 'ball');
  if (!on) { pop.classList.remove('open'); return; }
  var playing = !mu.audio.paused; pop.classList.toggle('paused', !playing);
  var avs = $('lp-avs'); avs.innerHTML = '';
  avs.appendChild(avatarNode(cur.userAvatar || myProfile().avatar, myProfile().name)); avs.appendChild(avatarNode(cur.avatar, cur.name));
  var nm = mu.song.name + ' · ' + mu.song.artist; $('lp-name').textContent = nm; $('lp-top-name').textContent = nm;
  $('lp-play').innerHTML = playing ? muPauseSvg : muPlaySvg;
  lpApplyPos(); lpTopApply(); muModeUI();
  muLrcUI();
}
function muBuildLrcPanel() {
  var box = $('lp-lrc'); if (!box) return; box.innerHTML = '';
  if (!mu.lrc.length) { box.appendChild(h('div', { class: 'lp-l none', text: muBase() ? '暂无歌词' : '（没配接口，拿不到歌词）' })); return; }
  mu.lrc.forEach(function (l, i) { box.appendChild(h('div', { class: 'lp-l', 'data-i': String(i), text: l.text })); });
}
function muLrcUI() {
  var ln = $('lp-line'), cl = muCurLine() || (mu.loading ? '加载中…' : '♪'); if (ln) ln.textContent = cl; var tl = $('lp-top-line'); if (tl) tl.textContent = cl;
  var box = $('lp-lrc'); if (!box) return;
  var old = box.querySelector('.lp-l.on'); if (old) old.classList.remove('on');
  var el = mu.lrcI >= 0 ? box.querySelector('.lp-l[data-i="' + mu.lrcI + '"]') : null;
  if (el) { el.classList.add('on'); if ($('listen-pop').classList.contains('open')) box.scrollTop = el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2; }
}
function muUnbind(msg) { mu.together = null; refreshListenPop(); if (msg) toast('已结束一起听（音乐还在后台放，可去「网易云音乐」关掉）'); }

/* 聊天「＋ → 一起听」：没绑定就绑定当前角色；已绑定就结束 */
async function muTogetherToggle() {
  if (!cur) return;
  if (mu.together === cur.id) { muUnbind(true); return; }
  if (mu.song) { mu.together = cur.id; refreshListenPop(); toast('开始和 ' + cur.name + ' 一起听《' + mu.song.name + '》'); return; }
  if (!muBase()) { iosAlert('还没配接口', '先去桌面「网易云音乐」右上角设置里填接口地址、导入歌单'); return; }
  var mine = await muGetList('me'), his = await muGetList(cur.id), ch = cur;
  function start(list, owner) {
    if (!list.songs.length) { toast('这个歌单还是空的，先去「网易云音乐」添加歌'); return; }
    mu.together = ch.id; muPlayQueue(list.songs, 0, owner); toast('开始和 ' + ch.name + ' 一起听');
  }
  openBottomSheet([h('h3', { text: '和 ' + ch.name + ' 一起听，从哪个歌单开始？' }),
    h('button', { class: 'menu-btn', text: '我的歌单（' + mine.songs.length + ' 首）', onclick: function () { closeSheet(); start(mine, 'me'); } }),
    h('button', { class: 'menu-btn', text: ch.name + ' 的歌单（' + his.songs.length + ' 首）', onclick: function () { closeSheet(); start(his, ch.id); } }),
    h('button', { class: 'menu-btn', text: '去音乐库选歌', onclick: function () { closeSheet(); go('s-music'); } })]);
}

/* ---- 搭车聊天请求：提示词里带上「正在听什么」，回复里抓 [CMD:…] ---- */
async function muPromptCtx(char) {
  if (!mu.together || mu.together !== char.id || !mu.song) return null;
  var pl = await muGetList(char.id);
  return { song: mu.song.name, artist: mu.song.artist, line: muCleanLine(muCurLine()), playing: !mu.audio.paused, mine: pl.songs.slice(0, 15).map(function (s) { return s.name; }) };
}
function muPromptText(m) {
  var t = '# 一起听歌\n你和用户正在一起听歌（两边同步播放）：当前《' + m.song + '》' + (m.artist ? ' - ' + m.artist : '') + '，' + (m.playing ? '正在播放' : '已暂停') + (m.line ? '，刚唱到「' + m.line + '」' : '') + '。\n像真人一起听歌那样自然地偶尔聊到这首歌或歌词，不用每条都提，也不要复述这段提示。\n想切到下一首时，在回复最末尾单独写一行 [CMD:NEXT_SONG]；';
  if (m.mine.length) t += '想换成你自己喜欢的某首歌，写 [CMD:PLAY_SONG:歌名]（歌名只能从你的歌单里选：' + m.mine.join('、') + '）；';
  return t + '这些指令只给手机程序看，用户看不到，正文里不要提到，也不要频繁切歌。';
}
/* 深度注入用：规则放 system 顶部（不常变），当前状态放紧贴最新消息的背景里 */
function muRulesText(m) {
  var t = '# 一起听歌\n你和用户正在一起听歌（两边同步播放）。像真人一起听歌那样自然地偶尔聊到这首歌或歌词，不用每条都提，也不要复述背景资料里的提示。\n想切到下一首时，在回复最末尾单独写一行 [CMD:NEXT_SONG]；';
  if (m.mine.length) t += '想换成你自己喜欢的某首歌，写 [CMD:PLAY_SONG:歌名]（歌名只能从你的歌单里选：' + m.mine.join('、') + '）；';
  return t + '这些指令只给手机程序看，用户看不到，正文里不要提到，也不要频繁切歌。';
}
var muTold = { key: '', n: 0 };
function muStateText(m, preview) {
  var key = m.song + '|' + m.playing, full = muTold.key !== key || muTold.n % 6 === 0;   /* 换歌/暂停变化时，或每 6 次请求，才带上歌词；其余只提一句在听什么 */
  if (!preview) { muTold.key = key; muTold.n = full ? 1 : muTold.n + 1; }
  return '一起听歌：你和用户正在一起听《' + m.song + '》' + (m.artist ? ' - ' + m.artist : '') + '（' + (m.playing ? '播放中' : '已暂停') + '）' + (full && m.line ? '，刚唱到「' + m.line + '」' : '') + '。';
}
function extractMusicCmd(text) {
  var t = String(text || ''), cmds = [];
  t = t.replace(/\[CMD:\s*NEXT_SONG\s*\]/gi, function () { cmds.push({ t: 'next' }); return ''; });
  t = t.replace(/\[CMD:\s*PLAY_SONG\s*:\s*([^\]]+?)\s*\]/gi, function (_, n) { cmds.push({ t: 'play', name: n }); return ''; });
  return { reply: t.trim(), cmds: cmds };
}
async function muApplyCmds(char, cmds) {
  for (var i = 0; i < cmds.length; i++) {
    var c = cmds[i];
    if (c.t === 'next') { muNext(1); toast(char.name + ' 切到了下一首'); }
    else if (c.t === 'play') {
      var lists = [{ o: char.id, l: await muGetList(char.id) }, { o: 'me', l: await muGetList('me') }], hit = null;
      for (var j = 0; j < lists.length && !hit; j++) {
        var ss = lists[j].l.songs, k = ss.findIndex(function (s) { return s.name === c.name; });
        if (k < 0) k = ss.findIndex(function (s) { return s.name.indexOf(c.name) !== -1 || c.name.indexOf(s.name) !== -1; });
        if (k >= 0) hit = { q: ss, k: k, o: lists[j].o };
      }
      if (hit) { muPlayQueue(hit.q, hit.k, hit.o); toast(char.name + ' 换了一首：' + hit.q[hit.k].name); }
    }
  }
}

/* ---- 桌面「网易云音乐」：私人播放器 / 音乐库配置中心 ---- */
var muResults = null, muImpTxt = '', muKw = '';
function renderMusicKeep() { if ($('s-music').classList.contains('active')) renderMusic(); }
async function muOwners() {
  var cs = await dbAll('characters'), p = myProfile();
  return [{ id: 'me', name: p.name || '我', avatar: p.avatar }].concat(cs.map(function (c) { return { id: c.id, name: c.name, avatar: c.avatar }; }));
}
function muRow(s, play, right) {
  var row = h('div', { class: 'mu-row' + (mu.song && mu.song.id === s.id ? ' on' : ''), 'data-sid': String(s.id) }, muCover(s), h('div', { class: 'mu-info' }, h('div', { class: 'mu-name', text: s.name }), h('div', { class: 'mu-sub', text: s.artist })), right);
  row.addEventListener('click', function (e) { if (e.target.closest('.mu-act')) return; play(); });
  return row;
}
async function renderMusic() {
  var body = $('music-body'), top = $('s-music').querySelector('.scroll').scrollTop;
  var owners = await muOwners(); if (!owners.some(function (o) { return o.id === muOwner; })) muOwner = 'me';
  var cur0 = owners.find(function (o) { return o.id === muOwner; }), pl = await muGetList(muOwner);
  body.innerHTML = ''; var topBox = $('music-top'); topBox.innerHTML = '';
  if (!muBase()) {
    var tip = h('div', { class: 'mu-tip', text: '还没配接口。网页不能直接访问网易云（跨域），需要一个 NeteaseCloudMusicApi 接口地址（https 开头）——可以自己部署（Vercel 等免费平台），或用别人提供的。填在右上角齿轮「音乐接口设置」里。' }); body.appendChild(tip);
  }
  var chips = h('div', { class: 'mu-owners' });
  owners.forEach(function (o) {
    var b = h('button', { type: 'button', class: 'mu-chip' + (o.id === muOwner ? ' on' : ''), onclick: function () { muOwner = o.id; muResults = null; renderMusic(); } }, avatarNode(o.avatar, o.name), h('span', { text: o.name }));
    chips.appendChild(b);
  });
  topBox.appendChild(h('div', { class: 'group-title', text: '歌单主页（点头像切换：我 / 每个角色各一份）' })); topBox.appendChild(chips);
  /* 导入 + 搜索 */
  var imp = h('input', { type: 'text', placeholder: '粘贴歌单链接或歌单 ID', value: muImpTxt }), kw = h('input', { type: 'text', placeholder: '搜歌名 / 歌手', value: muKw });
  imp.addEventListener('input', function () { muImpTxt = imp.value; }); kw.addEventListener('input', function () { muKw = kw.value; });
  var resBox = h('div', {});
  async function doImport() {
    if (!muBase()) { toast('先点右上角设置填接口地址'); return; }
    if (!imp.value.trim()) { toast('先粘贴歌单链接或 ID'); return; }
    toast('正在导入…');
    try { var songs = await muImportPlaylist(imp.value), n = await muAdd(muOwner, songs); muImpTxt = ''; iosAlert('导入完成', '「' + cur0.name + '」的歌单新增 ' + n + ' 首（歌单共 ' + songs.length + ' 首）'); renderMusic(); }
    catch (e) { showError(e, { label: '导入失败' }); }
  }
  async function doSearch() {
    if (!muBase()) { toast('先点右上角设置填接口地址'); return; }
    var k = kw.value.trim(); if (!k) return;
    toast('搜索中…');
    try { muResults = await muSearch(muBase(), k); drawResults(); } catch (e) { showError(e, { label: '搜索失败' }); }
  }
  function drawResults() {
    resBox.innerHTML = ''; if (!muResults) return;
    resBox.appendChild(h('div', { class: 'group-title', text: '搜索结果（点歌试听，点＋加进「' + cur0.name + '」的歌单）' }));
    if (!muResults.length) { resBox.appendChild(h('div', { class: 'mu-tip', text: '没搜到' })); return; }
    var card = h('div', { class: 'mu-list' });
    muResults.forEach(function (s, i) {
      card.appendChild(muRow(s, function () { muPlayQueue(muResults, i, 'search'); }, h('button', { type: 'button', class: 'mu-act mu-ic', text: '＋', onclick: async function () { var n = await muAdd(muOwner, [s]); toast(n ? '已加入「' + cur0.name + '」的歌单' : '歌单里已经有了'); renderMusic(); } })));
    });
    resBox.appendChild(card);
  }
  topBox.appendChild(h('div', { class: 'group' },
    h('div', { class: 'field mu-line' }, imp, h('button', { type: 'button', class: 'btn', text: '导入', onclick: doImport })),
    h('div', { class: 'field mu-line' }, kw, h('button', { type: 'button', class: 'btn', text: '搜索', onclick: doSearch }))));
  kw.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });
  body.appendChild(resBox); drawResults();
  /* 当前歌单 */
  body.appendChild(h('div', { class: 'group-title', text: cur0.name + ' 的歌单 · ' + pl.songs.length + ' 首' }));
  if (!pl.songs.length) body.appendChild(h('div', { class: 'mu-tip', text: '还是空的：上面导入网易云歌单，或搜歌添加。' + (muOwner === 'me' ? '' : '角色的歌单就是 TA 喜欢的歌——一起听时 TA 可以从里面挑歌来切。') }));
  else {
    var list = h('div', { class: 'mu-list' });
    pl.songs.forEach(function (s, i) {
      list.appendChild(muRow(s, function () { muPlayQueue(pl.songs, i, muOwner); }, h('button', { type: 'button', class: 'mu-act mu-ic', text: '⋯', onclick: function () {
        menuSheet(s.name, [
          ['播放', function () { muPlayQueue(pl.songs, i, muOwner); }],
          ['加到别人的歌单…', function () {
            menuSheet('加到谁的歌单', owners.filter(function (o) { return o.id !== muOwner; }).map(function (o) { return [o.name, async function () { var n = await muAdd(o.id, [s]); toast(n ? '已加到「' + o.name + '」的歌单' : '「' + o.name + '」的歌单里已经有了'); }]; }));
          }],
          ['从这个歌单删除', async function () { pl.songs.splice(i, 1); await dbPut('playlists', pl); renderMusic(); }]
        ]);
      } })));
    });
    body.appendChild(list);
    body.appendChild(h('div', { class: 'btn-row', style: 'margin-top:10px' }, h('button', { class: 'btn', text: '顺序播放全部', onclick: function () { muPlayQueue(pl.songs, 0, muOwner); } }),
      h('button', { class: 'btn danger', text: '清空这个歌单', onclick: function () { confirmSheet('清空「' + cur0.name + '」的歌单？', '清空', async function () { pl.songs = []; await dbPut('playlists', pl); renderMusic(); }, true); } })));
  }
  $('s-music').querySelector('.scroll').scrollTop = top;
}
onShow['s-music'] = function () { renderMusic(); muModeUI(); };
/* 音乐接口设置（右上角齿轮打开） */
function openMusicSettings() {
  var api = h('input', { type: 'text', placeholder: 'https://你的接口地址（不要带结尾的 /）', value: settings.musicApi || '' }), bk = h('input', { type: 'text', placeholder: '备用音源接口地址（可留空）', value: settings.musicApiBackup || '' });
  function saveApi() {
    settings.musicApi = api.value.trim().replace(/\/+$/, ''); settings.musicApiBackup = bk.value.trim().replace(/\/+$/, ''); saveSettings();
    if (location.protocol === 'https:' && /^http:/i.test(settings.musicApi + ' ' + settings.musicApiBackup)) toast('网页是 https，接口地址也要 https，否则会被浏览器拦');
  }
  openSheet([h('h3', { text: '音乐接口设置' }),
    h('div', { style: 'text-align:left' }, field('主接口（NeteaseCloudMusicApi）', api, '用来搜歌、导入歌单、取歌词和播放直链'),
      field('备用音源', bk, '主接口拿不到完整音频（VIP / 只有试听）时，自动到这里用「歌名+歌手」搜索，换一个能放的版本；接口格式同 NeteaseCloudMusicApi')),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', text: '保存', onclick: function () { saveApi(); closeSheet(); renderMusic(); toast('已保存'); } }),
      h('button', { class: 'btn', text: '测试主接口', onclick: async function () {
        saveApi(); if (!muBase()) { toast('先填接口地址'); return; }
        try { var r = await muSearch(muBase(), '周杰伦'); iosAlert(r.length ? '连接正常' : '连上了', r.length ? '搜到 ' + r.length + ' 首歌' : '接口有响应，但没搜到结果'); } catch (e) { showError(e, { label: '连接失败' }); }
      } }),
      h('button', { class: 'btn', text: '取消', onclick: closeSheet })),
    h('div', { class: 'hint', style: 'color:var(--sub);font-size:12px;line-height:1.7;text-align:left;margin-top:8px', text: '这里是你自己的私人播放器：点歌就在后台播放，不会弹出双人悬浮窗，也不会把歌名告诉角色。想和 TA 一起听，去和 TA 的聊天里点「＋ → 一起听」。' })]);
}
/* 播放模式：列表循环 / 单曲循环 / 随机（存 localStorage mp_mu_mode） */
var MU_MODES = [['list', '列表循环', 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3'], ['one', '单曲循环', 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3M11 10l1.5-1v6'], ['shuffle', '随机播放', 'M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5']];
function muMode() { try { var v = localStorage.getItem('mp_mu_mode'); if (v === 'one' || v === 'shuffle') return v; } catch (e) {} return 'list'; }
function muModeUI() {
  var m = MU_MODES.find(function (x) { return x[0] === muMode(); }), svg = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' + m[2] + '"/></svg>';
  ['b-mu-mode', 'lp-mode'].forEach(function (id) { var b = $(id); if (b) { b.innerHTML = svg; b.title = m[1]; b.setAttribute('aria-label', m[1]); } });
}
function muCycleMode() {
  var i = MU_MODES.findIndex(function (x) { return x[0] === muMode(); }), n = MU_MODES[(i + 1) % MU_MODES.length];
  try { localStorage.setItem('mp_mu_mode', n[0]); } catch (e) {}
  muModeUI(); toast(n[1]);
}
$('b-mu-mode').onclick = muCycleMode;
$('b-mu-set').onclick = openMusicSettings;
muUI();

/* 打开聊天后刷新一起听悬浮窗（只有绑定的就是这个角色才显示） */
var _openChatBase = openChat;
openChat = async function () { var r = await _openChatBase.apply(this, arguments); refreshListenPop(); return r; };

/* ---------- iOS 风格居中弹窗 ---------- */
function iosAlert(title, msg) {
  var old = document.getElementById('ios-alert'); if (old) old.remove();
  var el = h('div', { id: 'ios-alert', class: 'ios-alert' }, h('div', { class: 'ia-card' },
    (function () { var d = h('div', { class: 'ia-ck' }); d.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'; return d; })(),
    h('div', { class: 'ia-t', text: title }), msg ? h('div', { class: 'ia-m', text: msg }) : null,
    h('button', { class: 'ia-ok', text: '好', onclick: function () { el.remove(); } })));
  document.body.appendChild(el);
  setTimeout(function () { if (el.parentNode) { el.classList.add('out'); setTimeout(function () { el.remove(); }, 200); } }, 1600);
}

/* ---------- 手机返回键 / 返回手势 ----------
 * 做法：浏览器历史条目 = 页面栈深度（桌面是 1，下面垫一个「桌面前」的底座 0）。
 *  · go() 在点击里 pushState（有用户操作，Chrome 不会把它当「可跳过条目」）
 *  · 返回手势：先关弹层，否则退一页；关弹层/被「未保存」拦住时，用 history.forward() 回到原位，绝不在 popstate 里 pushState
 *  · 桌面上再返回 = 退出网页（和系统一致） */
var histPos = -1, hIgnore = 0, baseReady = false, popping = false;
function hasOverlay() {
  return !$('errpop').hidden || !$('sheet').hidden || !$('plusmenu').hidden || !!msgPop || !!cloudEl || !$('fab').hidden || selMode;
}
function closeTopOverlay() {
  if (!$('errpop').hidden) { closeErr(); return true; }
  if (!$('sheet').hidden) { closeSheet(); return true; }
  if (!$('plusmenu').hidden) { closePlus(); return true; }
  if (msgPop) { closeMsgPop(); return true; }
  if (cloudEl) { closeCloud(); return true; }
  if (!$('fab').hidden) { closeFab(); return true; }
  if (selMode) { exitSelect(); return true; }
  return false;
}
function ensureBase() {
  if (baseReady) return; baseReady = true;
  try {
    var st = history.state;
    if (st && typeof st.mp === 'number') histPos = st.mp;
    else { history.replaceState({ mp: 0 }, ''); histPos = 0; }
    if (histPos < 1) { history.pushState({ mp: 1 }, ''); histPos = 1; }
  } catch (e) { baseReady = false; }
}
function syncHist() {
  if (!baseReady) return;
  try {
    if (histPos < nav.length) {
      if (popping) { var d1 = nav.length - histPos; histPos = nav.length; hIgnore++; history.go(d1); }
      else while (histPos < nav.length) { histPos++; history.pushState({ mp: histPos }, ''); }
    } else if (histPos > nav.length) {
      var d2 = nav.length - histPos; histPos = nav.length; hIgnore++; history.go(d2);
    }
    if (hIgnore > 0) setTimeout(function () { hIgnore = 0; }, 700);
  } catch (e) {}
}
document.addEventListener('pointerdown', ensureBase, { once: true, capture: true });
window.addEventListener('popstate', function (e) {
  if (!baseReady) return;
  if (hIgnore > 0) { hIgnore--; return; }
  var d = (e.state && typeof e.state.mp === 'number') ? e.state.mp : 0, prev = histPos;
  histPos = d; popping = true;
  try {
    if (d > prev) { syncHist(); return; }
    if (closeTopOverlay()) { syncHist(); return; }
    if (nav.length > 1) { back(); syncHist(); return; }
    if (d === 0) { baseReady = false; history.back(); return; }
    syncHist();
  } finally { popping = false; }
});

/* ---------- 点系统通知 → 直接进对应角色的聊天（页面还活着就切过去；已被系统清掉就带 ?chat= 重新打开） ---------- */
async function openChatFromOutside(cid) {
  if (!cid) return;
  try { closeTopOverlay(); closeBannerNow(); } catch (e) {}
  chars = await dbAll('characters');
  if (!chars.some(function (c) { return c.id === cid; })) return;
  nav = ['s-home', 's-list']; activate('s-list'); ensureBase(); syncHist();
  await openChat(cid);
}
function closeBannerNow() { var b = document.getElementById('msg-banner'); if (b) b.remove(); }
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'open-chat') openChatFromOutside(e.data.cid);
});

/* ---------- 启动 ---------- */
(async function () {
  try {
    await openDB(); await loadSettings();
    try { var hb = await dbGet('settings', 'homeBgFile'); homeBgFile = (hb && hb.data) || ''; } catch (e) {}
    try { var lb = await dbGet('settings', 'listBgFile'); listBgFile = (lb && lb.data) || ''; } catch (e) {}
    try { var nf = await dbGet('settings', 'notifyFile'); notifyFile = (nf && nf.data) || ''; } catch (e) {}
    applyStaticI18n();
    await loadUnread(); applyTheme(); await renderHome(); setTimeout(checkEmergencyRestore, 600);
    try { var q0 = new URLSearchParams(location.search).get('chat'); if (q0) { history.replaceState({}, '', location.pathname); await openChatFromOutside(q0); } } catch (e) {}
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch (e) { document.body.innerHTML = '<pre style="padding:20px;white-space:pre-wrap">启动失败：' + e.message + '</pre>'; }
})();
