/* 行迹 · 本地数据层
 * 一份「行程」= 日期 + 人选 + 预算 + 挑中的地点 + 每个地点的微调（时长/票价/到点时间）。
 * 全部存在 localStorage；可以在「我的」里导出 JSON 备份、导入回来，换设备也不丢。
 * 没有任何网络请求。
 */
window.XJ = window.XJ || {};

XJ.STORE = (function () {
  var KEY = 'xingji.v2';
  var OLD_KEY = 'xingji.v1';
  var D = XJ.DATA;

  var state = {
    v: 2,
    trips: [],
    currentId: null,
    custom: {},
    seenIntro: false
  };

  /* ---------------- 小工具 ---------------- */
  function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }
  function uid(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayISO() { return isoOf(new Date()); }
  function parseISO(s) {
    var p = String(s || '').split('-');
    if (p.length !== 3) return new Date();
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d.getTime()) ? new Date() : d;
  }
  function addDays(iso, n) {
    var d = parseISO(iso);
    d.setDate(d.getDate() + n);
    return isoOf(d);
  }

  function newTrip(opt) {
    opt = opt || {};
    return {
      id: uid('t'),
      name: opt.name || '',
      date: opt.date || todayISO(),
      people: clamp(parseInt(opt.people, 10) || 2, 1, 8),
      budget: clamp(parseInt(opt.budget, 10) || 400, 100, 3000),
      picks: (opt.picks || []).slice(),
      overrides: {},
      updatedAt: Date.now()
    };
  }

  /* ---------------- 读写 ---------------- */
  function load() {
    var raw = null;
    try { raw = window.localStorage.getItem(KEY); } catch (e) { raw = null; }

    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.v === 2 && parsed.trips && parsed.trips.length) {
          state.trips = parsed.trips;
          state.custom = parsed.custom || {};
          state.currentId = parsed.currentId || parsed.trips[0].id;
          state.seenIntro = !!parsed.seenIntro;
          if (!findTrip(state.currentId)) state.currentId = state.trips[0].id;
          return state;
        }
      } catch (e) { /* 坏数据按空处理，下面会补一份 */ }
    }

    migrateOld();

    if (!state.trips.length) {
      var t = newTrip({ name: '', date: '', picks: [] });
      state.trips = [t];
      state.currentId = t.id;
    }
    persist();
    return state;
  }

  /* 老版本只有一份「当前选择 + 已存行程」，搬成第一份行程 */
  function migrateOld() {
    var raw = null;
    try {
      if (window.localStorage.getItem(KEY)) return;   // 已有 v2 数据，不再用旧键覆盖
      raw = window.localStorage.getItem(OLD_KEY);
    } catch (e) { return; }
    if (!raw) return;
    try {
      var old = JSON.parse(raw);
      var first = newTrip({
        picks: (old.picks || []).filter(function (id) { return !!D.PLACE[id]; }),
        people: old.people, budget: old.budget
      });
      state.trips = [first];
      state.currentId = first.id;
      (old.saved || []).forEach(function (s) {
        if (!s || !s.picks) return;
        var t = newTrip({ name: s.title || '', picks: s.picks.filter(function (id) { return !!D.PLACE[id]; }), people: s.people, budget: s.budget });
        t.createdAt = s.savedAt || t.updatedAt;
        state.trips.push(t);
      });
      state.seenIntro = !!old.seenIntro;
      try { window.localStorage.removeItem(OLD_KEY); } catch (e2) { /* 忽略 */ }
    } catch (e) { /* 忽略 */ }
  }

  function persist() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;   // 隐私模式 / 配额满，界面照常用，只是存不住
    }
  }

  /* ---------------- 行程 ---------------- */
  function trips() {
    return state.trips.slice().sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
  }
  function findTrip(id) {
    for (var i = 0; i < state.trips.length; i++) if (state.trips[i].id === id) return state.trips[i];
    return null;
  }
  function current() { return findTrip(state.currentId) || state.trips[0] || null; }
  function touch() { var t = current(); if (t) t.updatedAt = Date.now(); persist(); }

  function open(id) {
    if (!findTrip(id)) return current();
    state.currentId = id;
    persist();
    return current();
  }

  function create(opt) {
    var t = newTrip(opt || {});
    state.trips.unshift(t);
    state.currentId = t.id;
    persist();
    return t;
  }

  function duplicate(id) {
    var src = findTrip(id);
    if (!src) return null;
    var t = newTrip({
      name: src.name ? src.name + '（副本）' : '',
      date: src.date, people: src.people, budget: src.budget, picks: src.picks
    });
    t.overrides = JSON.parse(JSON.stringify(src.overrides || {}));
    state.trips.unshift(t);
    state.currentId = t.id;
    persist();
    return t;
  }

  function removeTrip(id) {
    state.trips = state.trips.filter(function (t) { return t.id !== id; });
    if (state.currentId === id) state.currentId = state.trips.length ? state.trips[0].id : null;
    if (!state.trips.length) {
      var t = newTrip({ date: '' });
      state.trips = [t];
      state.currentId = t.id;
    }
    persist();
  }

  function rename(id, name) {
    var t = findTrip(id);
    if (!t) return;
    t.name = String(name || '').slice(0, 40);
    t.updatedAt = Date.now();
    persist();
  }

  function setDate(iso) {
    var t = current(); if (!t) return;
    var v = String(iso || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) v = todayISO();
    else {
      var dt = new Date(v + 'T00:00:00');
      if (isNaN(dt.getTime()) || dt.getFullYear() !== +v.slice(0, 4) || dt.getMonth() + 1 !== +v.slice(5, 7) || dt.getDate() !== +v.slice(8, 10)) v = todayISO();
    }
    t.date = v; t.updatedAt = Date.now(); persist();
  }
  function setPeople(n) {
    var t = current(); if (!t) return;
    t.people = clamp(parseInt(n, 10) || 2, 1, 8); t.updatedAt = Date.now(); persist();
  }
  function setBudget(n) {
    var t = current(); if (!t) return;
    t.budget = clamp(parseInt(n, 10) || 400, 100, 3000); t.updatedAt = Date.now(); persist();
  }

  /* ---------------- 挑地点 ---------------- */
  function picks() { var t = current(); return t ? t.picks : []; }
  function has(id) { return picks().indexOf(id) >= 0; }

  function toggle(id) {
    var t = current(); if (!t || !place(id)) return false;
    var i = t.picks.indexOf(id);
    if (i >= 0) t.picks.splice(i, 1);
    else t.picks.push(id);
    t.updatedAt = Date.now();
    persist();
    return has(id);
  }

  function add(id) {
    var t = current(); if (!t || !place(id)) return false;
    if (t.picks.indexOf(id) < 0) t.picks.push(id);
    t.updatedAt = Date.now(); persist(); return true;
  }

  function addMany(ids) {
    var t = current(); if (!t) return;
    ids.forEach(function (id) { if (place(id) && t.picks.indexOf(id) < 0) t.picks.push(id); });
    t.updatedAt = Date.now(); persist();
  }

  function remove(id) {
    var t = current(); if (!t) return;
    var i = t.picks.indexOf(id);
    if (i >= 0) t.picks.splice(i, 1);
    t.updatedAt = Date.now(); persist();
  }

  function reorder(from, to) {
    var t = current(); if (!t) return;
    if (from < 0 || to < 0 || from >= t.picks.length || to >= t.picks.length) return;
    var moved = t.picks.splice(from, 1)[0];
    t.picks.splice(to, 0, moved);
    t.updatedAt = Date.now(); persist();
  }

  /* 把一个点位挪到前/后一位；跨天由引擎按片区归天，所以只影响同片区内顺序 */
  function move(id, dir) {
    var t = current(); if (!t) return false;
    var i = t.picks.indexOf(id);
    if (i < 0) return false;
    var j = i + dir;
    if (j < 0 || j >= t.picks.length) return false;
    var tmp = t.picks[i]; t.picks[i] = t.picks[j]; t.picks[j] = tmp;
    t.updatedAt = Date.now(); persist(); return true;
  }

  function clearPicks() {
    var t = current(); if (!t) return;
    t.picks = []; t.overrides = {}; t.updatedAt = Date.now(); persist();
  }

  /* ---------------- 地点：预置 + 自己加的 ---------------- */
  function place(id) { return state.custom[id] || D.PLACE[id] || null; }

  function allPlaces() {
    var out = [];
    Object.keys(D.PLACE).forEach(function (k) { out.push(D.PLACE[k]); });
    Object.keys(state.custom).forEach(function (k) { out.push(state.custom[k]); });
    return out;
  }

  /* 片区：认识的 id 原样用；中文名或陌生地名保留字符串，排程按第 1 天兜底 */
  function areaOf(v) {
    var s = String(v || '').trim();
    if (!s) return 'shantou';
    if (D.AREA[s]) return s;
    return s.slice(0, 12);
  }
  function areaIdOf(v) {
    var s = String(v || '').trim();
    if (!s) return '';
    if (D.AREA[s]) return s;
    for (var k in D.AREA) {
      if (D.AREA[k] && D.AREA[k].name && (D.AREA[k].name === s || s.indexOf(D.AREA[k].name) >= 0)) return k;
    }
    return '';
  }

  function addPlace(data) {
    var p = {
      id: uid('c'),
      name: String(data.name || '').trim().slice(0, 24) || '新地点',
      area: areaOf(data.area),
      tag: String(data.tag || '').trim().slice(0, 6) || '自定',
      dur: clamp(parseInt(data.dur, 10) || 60, 15, 480),
      cost: clamp(parseInt(data.cost, 10) || 0, 0, 2000),
      indoor: !!data.indoor,
      food: !!data.food,
      note: String(data.note || '').trim().slice(0, 80),
      evi: ['你自己加的地点', '时长与票价按你填的算'],
      map: [0.15 + Math.random() * 0.7, 0.15 + Math.random() * 0.6],
      custom: true
    };
    state.custom[p.id] = p;
    add(p.id);
    return p;
  }

  function updatePlace(id, data) {
    var p = state.custom[id];
    if (!p) return null;
    if (data.name != null) p.name = String(data.name).trim().slice(0, 24) || p.name;
    if (data.area != null) p.area = areaOf(data.area);
    if (data.tag != null) p.tag = String(data.tag).trim().slice(0, 6) || p.tag;
    if (data.dur != null) p.dur = clamp(parseInt(data.dur, 10) || 60, 15, 480);
    if (data.cost != null) p.cost = clamp(parseInt(data.cost, 10) || 0, 0, 2000);
    if (data.indoor != null) p.indoor = !!data.indoor;
    if (data.food != null) p.food = !!data.food;
    if (data.note != null) p.note = String(data.note).trim().slice(0, 80);
    persist();
    return p;
  }

  function removePlace(id) {
    if (!state.custom[id]) return;
    delete state.custom[id];
    state.trips.forEach(function (t) {
      var i = t.picks.indexOf(id);
      if (i >= 0) t.picks.splice(i, 1);
      if (t.overrides) delete t.overrides[id];
    });
    persist();
  }

  /* ---------------- 单个点位的微调 ---------------- */
  /* 一次提交整份草稿：改动 + 移出 */
  /* 整份顺序写回（草稿应用时用） */
  function setOrder(list) {
    var t = current();
    if (!t || !Array.isArray(list)) return;
    var keep = list.filter(function (id) { return t.picks.indexOf(id) >= 0; });
    t.picks = keep.concat(t.picks.filter(function (id) { return keep.indexOf(id) < 0; }));
    t.updatedAt = Date.now();
    persist();
  }

  function commitDraft(draft) {
    var t = current();
    if (!t || !draft) return 0;
    t.overrides = t.overrides || {};
    var n = 0;
    Object.keys(draft.ov || {}).forEach(function (id) {
      var cur = t.overrides[id] || {};
      Object.keys(draft.ov[id]).forEach(function (k) {
        var v = draft.ov[id][k];
        if (v === null || v === undefined || v === '') delete cur[k];
        else cur[k] = v;
      });
      if (Object.keys(cur).length) { t.overrides[id] = cur; n++; } else { delete t.overrides[id]; }
    });
    var rm = Object.keys(draft.rm || {});
    if (rm.length) {
      var before = t.picks.length;
      t.picks = t.picks.filter(function (id) { return rm.indexOf(id) < 0; });
      n += before - t.picks.length;
      rm.forEach(function (id) { delete t.overrides[id]; });
    }
    t.updatedAt = Date.now();
    persist();
    return n;
  }

  function override(id) {
    var t = current();
    return (t && t.overrides && t.overrides[id]) || {};
  }
  function setOverride(id, patch) {
    var t = current(); if (!t) return;
    t.overrides = t.overrides || {};
    var o = t.overrides[id] || {};
    Object.keys(patch).forEach(function (k) {
      var v = patch[k];
      if (v === null || v === '' || v === undefined) delete o[k];
      else o[k] = v;
    });
    if (Object.keys(o).length) t.overrides[id] = o;
    else delete t.overrides[id];
    t.updatedAt = Date.now(); persist();
  }
  function clearOverride(id) {
    var t = current(); if (!t || !t.overrides) return;
    delete t.overrides[id];
    t.updatedAt = Date.now(); persist();
  }

  /* ---------------- 排程 ---------------- */
  function plan() {
    var t = current();
    if (!t) return null;
    return XJ.ENGINE.schedule(t.picks, {
      people: t.people,
      budget: t.budget,
      date: t.date,
      overrides: t.overrides || {},
      resolve: place
    });
  }

  /* ---------------- 分享与备份 ---------------- */
  function b64(str) {
    return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return decodeURIComponent(escape(atob(s)));
  }

  var SHARE_KEYS = ['money', 'people', 'checks', 'notes'];
  function shareVis(t) {
    var out = { money: true, people: true, checks: true, notes: true };
    if (t && t.share) SHARE_KEYS.forEach(function (k) { if (t.share[k] === false) out[k] = false; });
    return out;
  }
  function setShareVis(key, on) {
    var t = current(); if (!t || SHARE_KEYS.indexOf(key) < 0) return;
    t.share = shareVis(t);
    t.share[key] = !!on;
    t.updatedAt = Date.now(); persist();
  }

  function shareData() {
    var t = current(); if (!t) return null;
    var custom = {};
    t.picks.forEach(function (id) { if (state.custom[id]) custom[id] = state.custom[id]; });
    var vis = shareVis(t);
    var data = { v: 2, name: t.name, date: t.date, people: t.people, budget: t.budget, picks: t.picks, custom: custom, overrides: t.overrides || {}, share: vis };
    // 关掉的字段要从载荷里删掉，而不是只在只读页隐藏：链接本身谁都能解开
    if (vis.money === false) data.budget = null;
    if (vis.people === false) data.people = null;
    if (vis.notes === false) { Object.keys(data.custom).forEach(function (k) { delete data.custom[k].note; }); }
    return data;
  }

  function sum(str) {
    var h = 5381, i;
    for (i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  function shareUrl() {
    var data = shareData();
    if (!data || !data.picks.length) return '';
    var json = JSON.stringify(data);
    var base = window.location.href.split('?')[0].split('#')[0];
    return base + '#/s/' + b64(json) + '.' + sum(json);   // 尾巴是校验，被截断就能识别
  }

  function readShare() {
    var m = String(window.location.hash || '').match(/^#?\/s\/([A-Za-z0-9_-]+)(?:\.([a-z0-9]+))?/);
    if (!m) return null;
    try {
      var raw = unb64(m[1]);
      if (m[2] && sum(raw) !== m[2]) return { broken: true };   // 链接被截断或改过
      var data = JSON.parse(raw);
      // 分享数据是别人给的：字段类型、长度、id 形状都要过一遍再相信
      var clean = function (v, n) { return String(v == null ? '' : v).replace(/[<>\u0000-\u001f]/g, '').slice(0, n); };
      var num = function (v, lo, hi, d) { var x = Number(v); return isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
      // 先收下对方带来的自定义地点，再过滤 picks：否则自定义 id 在这一步就被扔掉
      var custom = {};
      Object.keys(data.custom || {}).forEach(function (k) {
        if (!/^[A-Za-z0-9_-]{1,24}$/.test(k)) return;
        var c = data.custom[k] || {};
        if (!c.name) return;
        custom[k] = {
          id: k, custom: true,
          name: clean(c.name, 24), tag: clean(c.tag, 6), note: clean(c.note, 80),
          area: clean(c.area, 12) || 'shantou',
          dur: num(c.dur, 5, 480, 60), cost: num(c.cost, 0, 2000, 0),
          indoor: !!c.indoor, food: !!c.food,
        };
      });
      var picks = Array.isArray(data.picks) ? data.picks.filter(function (id) {
        var key = String(id);
        return /^[A-Za-z0-9_-]{1,24}$/.test(key) && (!!custom[key] || !!place(key));
      }).slice(0, 40) : [];
      if (!picks.length) return { broken: true };
      var ov = {};
      Object.keys(data.overrides || {}).forEach(function (k) {
        if (picks.indexOf(k) < 0) return;
        var v = data.overrides[k] || {}, o = {};
        if (v.dur != null) o.dur = num(v.dur, 5, 480, 60);
        if (v.cost != null) o.cost = num(v.cost, 0, 2000, 0);
        if (/^\d{1,2}:\d{2}$/.test(String(v.start || ''))) o.start = String(v.start);
        if (v.day != null) o.day = num(v.day, 0, 14, 0);
        if (Object.keys(o).length) ov[k] = o;
      });
      var share = {};
      ['money', 'people', 'checks', 'notes'].forEach(function (k) {
        if (data.share && data.share[k] === false) share[k] = false;
      });
      return {
        name: clean(data.name, 40), date: /^\d{4}-\d{2}-\d{2}$/.test(String(data.date || '')) ? data.date : '',
        people: num(data.people, 1, 8, 2), budget: num(data.budget, 0, 10000, 0),
        picks: picks, custom: custom, overrides: ov, share: share, ai: null,
      };
    } catch (e) { return { broken: true }; }
  }

  /* 把分享来的行程复制成自己的一份 */
  function adoptShare(data) {
    var map = {};
    Object.keys(data.custom || {}).forEach(function (k) {
      var src = data.custom[k];
      if (!src || !src.name) return;
      var nid = uid('s');
      map[k] = nid;
      var cp = JSON.parse(JSON.stringify(src));
      cp.id = nid; cp.custom = true;
      state.custom[nid] = cp;
    });
    var picks = (data.picks || []).map(function (id) { return map[id] || id; })
      .filter(function (id) { return !!place(id); });
    var t = newTrip({
      name: data.name || '', date: data.date || todayISO(),
      people: data.people, budget: data.budget, picks: picks
    });
    var ov = {};
    Object.keys(data.overrides || {}).forEach(function (k) { ov[map[k] || k] = data.overrides[k]; });
    t.overrides = ov;
    if (data.ai) t.ai = data.ai;
    t.share = data.share || {};
    state.trips.unshift(t);
    state.currentId = t.id;
    persist();
    return t;
  }

  function exportJSON() {
    return JSON.stringify({ app: 'xingji', v: 2, exportedAt: new Date().toISOString(), trips: state.trips, custom: state.custom }, null, 2);
  }

  function importJSON(text) {
    var data = JSON.parse(text);
    if (!data || !data.trips || !data.trips.length) throw new Error('这不是行迹的备份文件');
    var ids = {};
    var custom = data.custom || {};
    Object.keys(custom).forEach(function (k) {
      var c = custom[k];
      if (!c || !c.name || !/^[A-Za-z0-9_-]{1,24}$/.test(k)) return;
      // 备份文件同样是外部输入：字段逐个收窄，别把整对象塞进渲染
      state.custom[k] = {
        id: k, custom: true,
        name: String(c.name).slice(0, 24), tag: String(c.tag || '').slice(0, 6),
        note: String(c.note || '').slice(0, 80),
        area: ['nanao', 'chaozhou', 'shantou'].indexOf(String(c.area)) >= 0 ? String(c.area) : 'shantou',
        dur: Number(c.dur) || 60, cost: Number(c.cost) || 0, indoor: !!c.indoor, food: !!c.food,
      };
      ids[k] = true;
    });
    var added = 0;
    function sig(x) {
      return [x.name || '', x.date || '', (x.picks || []).slice().sort().join(',')].join('|');
    }
    var seen = {};
    state.trips.forEach(function (x) { seen[sig(x)] = true; });
    data.trips.forEach(function (t) {
      if (!t || !t.picks) return;
      if (seen[sig(t)]) return;                    // 同一份导两次，不重复建
      var nt = newTrip({ name: String(t.name || '').slice(0, 40), date: t.date, people: t.people, budget: t.budget, picks: t.picks.filter(function (id) { return /^[A-Za-z0-9_-]{1,24}$/.test(id) && !!place(id); }) });
      nt.overrides = t.overrides || {};
      state.trips.push(nt);
      seen[sig(t)] = true;
      added++;
    });
    persist();
    return added;
  }

  /** 把 AI 规划结果整份存进行程列表（带 ai 快照，渲染时据此展示） */
  /* AI 的结果不是只读快照：把每天的点位落成本地地点（含自定义），
     再写进 picks 与 overrides.day，之后就能像手动排的行程一样改。 */
  function saveAiPlan(plan) {
    var t = create({
      name: plan.title,
      date: (plan.days && plan.days[0] && plan.days[0].iso) || '',
      people: plan.people,
      budget: plan.budget || plan.per,
      picks: [],
    });
    t.overrides = t.overrides || {};
    var picks = [];
    (plan.days || []).forEach(function (d, di) {
      (d.rows || []).filter(function (r) { return r.type === 'spot'; }).forEach(function (r) {
        var id = r.id || uid('ai');
        if (!D.PLACE[id] && !state.custom[id]) {
          var dest = (plan.brief && plan.brief.destination) || '汕头';
          state.custom[id] = {
            id: id,
            name: r.name,
            area: areaIdOf(r.area) || areaOf(r.area || dest),
            city: r.city || dest,
            tag: r.tag || 'AI 找的',
            dur: r.dur || 60,
            cost: r.cost || 0,
            indoor: !!r.indoor,
            food: !!r.food,
            hours: r.hours || null,
            img: r.img || '',
            map: [Math.random(), Math.random()],
            why: r.why || '',
            evi: [r.evidenceTitle || '高德地图', 'AI 规划加入'],
            note: r.note || ''
          };
        }
        if (picks.indexOf(id) < 0) picks.push(id);
        if (di > 0) t.overrides[id] = Object.assign({}, t.overrides[id] || {}, { day: di });
      });
    });
    t.picks = picks;
    t.ai = { title: plan.title, per: plan.per, summary: plan.summary, meta: plan.meta, checks: plan.checks };
    t.updatedAt = Date.now();
    persist();
    return t;
  }

  function reset() {
    state.trips = [];
    state.custom = {};
    state.seenIntro = false;
    try { window.localStorage.removeItem(KEY); } catch (e) {}
    var t = newTrip({ date: '' });
    state.trips = [t];
    state.currentId = t.id;
    persist();
  }

  function storageOK() {
    try {
      window.localStorage.setItem(KEY + '.probe', '1');
      window.localStorage.removeItem(KEY + '.probe');
      return true;
    } catch (e) { return false; }
  }

  return {
    saveAiPlan: saveAiPlan,
    shareVis: shareVis, setShareVis: setShareVis,
    commitDraft: commitDraft, setOrder: setOrder,
    state: state,
    load: load, persist: persist, storageOK: storageOK,
    trips: trips, findTrip: findTrip, current: current, open: open, create: create,
    duplicate: duplicate, removeTrip: removeTrip, rename: rename, touch: touch,
    setDate: setDate, setPeople: setPeople, setBudget: setBudget,
    picks: picks, has: has, toggle: toggle, add: add, addMany: addMany, remove: remove,
    reorder: reorder, move: move, clearPicks: clearPicks,
    place: place, allPlaces: allPlaces, addPlace: addPlace, updatePlace: updatePlace, removePlace: removePlace,
    override: override, setOverride: setOverride, clearOverride: clearOverride,
    plan: plan,
    shareData: shareData, shareUrl: shareUrl, readShare: readShare, adoptShare: adoptShare,
    exportJSON: exportJSON, importJSON: importJSON, reset: reset
  };
})();
