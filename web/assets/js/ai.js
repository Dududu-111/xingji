/**
 * AI 规划页：一句话 → 服务端真检索/真车程/真天气 → 一份行程。
 * 只在这个页面用到 Leaflet 与 /api/*；离线或 file:// 打开时给明确提示，不假装能算。
 */
(function () {
  'use strict';
  var E = window.XJ.ENGINE;
  var S = window.XJ.STORE;
  var $ = function (sel) { return document.querySelector(sel); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var DAY_COLORS = ['#14181A', '#137A4C', '#3E5C8A', '#A65B2A', '#6B4E9A'];
  function toast(msg) {
    if (window.XJ && window.XJ.toast) return window.XJ.toast(msg);
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    setTimeout(function () { el.classList.remove('on'); }, 2400);
  }
  /* 离线队列：网络断了先记下这句需求，回到线上自动开跑 */
  var QKEY = 'xingji.ai.queue';
  function qread() {
    try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch (e) { return []; }
  }
  function qwrite(list) {
    try { localStorage.setItem(QKEY, JSON.stringify(list.slice(0, 5))); } catch (e) { /* 存不下就算了 */ }
  }
  var PENDING = null;   // 正在重试的那条队列任务，成功了才出队
  function qdrop(item) {
    var list = qread().filter(function (x) { return !(x.at === item.at && x.brief === item.brief); });
    qwrite(list);
  }
  function enqueue(brief, chips) {
    var list = qread();
    list.unshift({ brief: brief, chips: chips, at: Date.now() });
    qwrite(list);
    toast('现在没有网络，这句话先记下了；联网后自动开始');
  }
  function onOnline() {
    var list = qread();
    if (!list.length) return;
    var first = list[0];
    PENDING = first;
    if ($('#aiBrief')) {
      $('#aiBrief').value = first.brief;
      if (first.chips) {
        if ($('#aiDays') && first.chips.days) $('#aiDays').value = first.chips.days;
        if ($('#aiPeople') && first.chips.people) $('#aiPeople').value = first.chips.people;
        if ($('#aiBudget') && first.chips.budget) $('#aiBudget').value = first.chips.budget;
        if ($('#aiDate') && first.chips.date) $('#aiDate').value = first.chips.date;
      }
      toast('网络回来了，接着排上次那句');
      run();
    }
  }

  var API = { up: false, why: '' };
  /* 服务地址：默认同源。把前端单独放 GitHub Pages 时，
     在 assets/js/config.js 里把 window.XJ_API_BASE 指到后端域名即可。 */
  var BASE = (window.XJ_API_BASE || '').replace(/\/$/, '');
var NO_SERVER = !!window.XJ_NO_SERVER;   // 纯静态包：明确告诉用户 AI 需要另配服务
  var apiUrl = function (p) { return BASE + '/' + String(p).replace(/^\//, ''); };
  var RUN = { busy: false, plan: null, log: [], t0: 0 };
  var LAST = null;   // 上一版结果，用于「不要 + 再说一句」的修订
  var REJ = {};      // 被否决的地点 id
  var map = null;

  /* ------------------------------------------------------------ 可用性 */
  async function probe() {
    if (NO_SERVER) {
      API.up = false;
      API.why = '这个版本没有接入规划服务，AI 规划暂时用不了；自己挑地点排行程不受影响。';
      return API;
    }
    if (location.protocol === 'file:') {
      API.up = false;
      API.why = 'AI 规划需要联网。自己挑地点排行程可以离线用。';
      return API;
    }
    try {
      var r = await fetch(apiUrl('api/health'), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var d = await r.json();
      API.up = true;
      API.providers = d.providers || {};
      API.model = d.model || null;
    } catch (e) {
      API.up = false;
      API.why = '暂时连不上规划服务。本地请确认已运行 node server/index.mjs；线上稍后再试。自己挑地点排行程不受影响。';
    }
    return API;
  }

  /* ------------------------------------------------------------ 渲染壳 */
  function chipsHTML(v) {
    return '' +
      '<div class="aichips">' +
        '<label class="aichip"><span>几天</span>' +
          '<input type="number" min="1" max="7" step="1" id="aiDays" value="' + v.days + '" placeholder="自动"></label>' +
        '<label class="aichip"><span>几人</span>' +
          '<input type="number" min="1" max="10" step="1" id="aiPeople" value="' + v.people + '" placeholder="2"></label>' +
        '<label class="aichip"><span>人均预算</span>' +
          '<input type="number" min="0" max="99999" step="50" id="aiBudget" value="' + v.budget + '" placeholder="不限"></label>' +
        '<label class="aichip"><span>节奏</span>' +
          '<select id="aiPace"><option value="">按文字</option><option>轻松</option><option>标准</option><option>紧凑</option></select></label>' +
        '<label class="aichip aichip--date"><span>出发</span>' +
          '<input type="date" id="aiDate" value="' + v.date + '"></label>' +
      '</div>';
  }

  function shellHTML() {
    var d = new Date();
    var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return '' +
    '<header class="pagehead">' +
      '<div class="pagehead__t">' +
        '<h1>AI 规划</h1>' +
        '<p>用一句话说清这次想怎么玩，行迹去查真实地点、车程和天气，排出一份每天几点去哪的时间表。</p>' +
      '</div>' +
    '</header>' +
    '<div class="ai" id="ai">' +
      '<section class="card ai__ask">' +
        '<label class="ai__label" for="aiBrief">这次想怎么玩</label>' +
        '<div class="ai__field" id="aiPhWrap"><span class="ai__ph" id="aiPh" aria-hidden="true">比如：潮州，想看古迹，慢慢逛，中午坐下吃一顿</span>' +
          '<textarea class="input ai__brief" id="aiBrief" rows="3" placeholder="" aria-label="这次想怎么玩"></textarea></div>' +
        chipsHTML({ days: '', people: '', budget: '', date: iso }) +
        '<div class="ai__act">' +
          '<button class="btn btn--primary" id="aiGo" type="button">开始规划</button>' +
          '<button class="btn btn--ghost" id="aiSample" type="button">填个示例</button>' +
          '<span class="mono-sm ai__hint" id="aiHint"></span>' +
        '</div>' +
      '</section>' +
      '<div class="ai__cols"><div class="ai__main">' +
      '<section class="card ai__logbox" id="aiLogBox" hidden>' +
        '<div class="ai__loghead"><b>正在排</b><span class="mono-sm" id="aiMs"></span></div>' +
        '<ol class="ai__log" id="aiLog"></ol>' +
      '</section>' +
      '<section id="aiResult" hidden></section>' +
      '<p class="tip ai__foot">车程按高德和 OSRM 估算，天气来自中央气象台。出发前请再看一眼实时路况。</p>' +
      '</div>' +
      '<aside class="ai__side" id="aiSide" hidden>' +
        '<header><b>和 AI 说</b><span>点行尾「不要」去掉地点，再说一句想怎么改</span></header>' +
        '<div class="ai__msgs" id="aiMsgs"></div>' +
        '<div class="ai__compose">' +
          '<div class="ai__field ai__field--sm" id="aiNoteWrap"><span class="ai__ph" id="aiNotePh" aria-hidden="true">比如：别排爬山，想多看海；晚上早点回</span>' +
            '<textarea class="input" id="aiNote" rows="2" placeholder="" aria-label="想怎么改"></textarea></div>' +
          '<div class="ai__compose-row">' +
            '<button class="btn btn--primary btn--sm" id="aiSideSend" type="button">发送修改</button>' +
            '<button class="btn btn--ghost btn--sm" id="aiSideAgain" type="button">全部重排</button>' +
          '</div>' +
        '</div>' +
      '</aside>' +
    '</div>';
  }

  document.addEventListener('click', function (ev) {
    var jp = ev.target.closest && ev.target.closest('#aiToSide');
  if (jp) {
    var side = document.getElementById('aiSide');
    var note = document.getElementById('aiNote');
    if (side) side.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (note) setTimeout(function () { note.focus(); }, 260);
    return;
  }
  var nb = ev.target.closest && ev.target.closest('[data-no]');
    if (nb) {
      var rid = nb.getAttribute('data-no');
      if (rid) {
        if (REJ[rid]) delete REJ[rid]; else REJ[rid] = true;
        nb.setAttribute('aria-pressed', REJ[rid] ? 'true' : 'false');
        nb.textContent = REJ[rid] ? '不要了' : '不要';
        var row = nb.closest('.airow');
        if (row) row.classList.toggle('airow--off', !!REJ[rid]);
      }
      return;
    }
    var b = ev.target.closest && ev.target.closest('[data-sample]');
    if (!b) return;
    var ta = document.getElementById('aiBrief');
    if (!ta) return;
    ta.value = b.getAttribute('data-sample');
    ta.focus();
  });

  /* ------------------------------------------------------------ 日志 */
  function logLine(text, kind, serverT) {
    var ol = $('#aiLog');
    if (!ol) return;
    var li = document.createElement('li');
    li.className = 'ai__line' + (kind ? ' ai__line--' + kind : '');
    var t = ((typeof serverT === 'number' ? serverT : Date.now() - RUN.t0) / 1000).toFixed(1);
    li.innerHTML = '<span class="ai__t">' + t + 's</span><span>' + esc(text) + '</span>';
    ol.appendChild(li);
    ol.scrollTop = ol.scrollHeight;
  }

  /* ------------------------------------------------------------ 运行 */
  function planNames(plan) {
    var out = [];
    (plan && plan.days || []).forEach(function (d) {
      (d.rows || []).forEach(function (r) { if (r.type === 'spot') out.push(r.name); });
    });
    return out;
  }

  async function run(opts) {
    var rev = !!(opts && opts.revise);
    if (RUN.busy) return;
    if (NO_SERVER) { toast('这个版本没有接入规划服务，先自己挑地点排一份'); return; }
    var brief, chips, baseChips;
    if (rev && LAST) {
      brief = LAST.brief;
      baseChips = LAST.chips;
      chips = Object.assign({}, baseChips, {
        keep: opts.keep || [], drop: opts.drop || [], note: opts.note || '',
        prev: LAST.plan ? { names: planNames(LAST.plan), per: LAST.plan.per || 0, days: (LAST.plan.days || []).length } : null,
      });
    } else {
      brief = ($('#aiBrief') && $('#aiBrief').value || '').trim();
      if (!brief) { toast('先说说这次想怎么玩'); $('#aiBrief').focus(); return; }
      baseChips = {
        days: +($('#aiDays').value || 0) || 0,
        people: +($('#aiPeople').value || 0) || 2,
        budget: +($('#aiBudget').value || 0) || 0,
        pace: $('#aiPace').value,
        date: $('#aiDate').value,
      };
      chips = baseChips;
    }
    if (!navigator.onLine) {
      if (rev) pushMsg('ai', '现在没有网络，连上之后再改');
      else { enqueue(brief, chips); logLine('现在没有网络，这句话先记下了，联网后自动开始', 'bad'); }
      return;
    }
    RUN.busy = true; RUN.t0 = Date.now(); RUN.plan = null;
    $('#aiGo').disabled = true; $('#aiGo').textContent = '正在排…';
    if (!rev) {
      $('#aiLogBox').hidden = false;
      $('#aiLog').innerHTML = '';
      $('#aiResult').hidden = true;
    } else {
      var sb = $('#aiSideSend');
      if (sb) { sb.disabled = true; sb.textContent = '正在改…'; }
      if ($('#aiSide')) $('#aiSide').hidden = false;
    }
    logLine((rev ? '按新要求重排：' : '开始：') + brief);

    var wakeTimer = null;
    var firstEvent = false;
    function noteAlive() {
      if (firstEvent) return;
      firstEvent = true;
      if (wakeTimer) { clearTimeout(wakeTimer); wakeTimer = null; }
    }
    wakeTimer = setTimeout(function () {
      var h = document.getElementById('aiHint');
      if (h && !firstEvent) h.textContent = '服务可能刚被唤醒，最多等一分钟…';
    }, 8000);
    try {
      if (location.protocol === 'file:') {
        var h = await probe();
        logLine(h.why, 'bad');
        throw new Error('连不上服务');
      }
      var res = await fetch(apiUrl('api/plan'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ brief: brief, chips: chips }),
      });
      if (!res.ok || !res.body) {
        var j = await res.json().catch(function () { return {}; });
        var ra = Number(res.headers.get('retry-after')) || 60;
        var wait = ra >= 3600 ? Math.round(ra / 3600) + ' 小时' : Math.max(1, Math.round(ra / 60)) + ' 分钟';
        var msg = j.code === 'QUOTA_EXCEEDED' ? '今天的排程额度用完了，' + wait + '后再来'
          : res.status === 429 ? '用得太频繁了，' + wait + '后再试'
          : res.status === 400 ? (j.error || '这句话里没看出要去哪，补一句「南澳两天」这样的')
          : res.status >= 500 ? '服务出了点问题，稍后再试'
          : res.status === 401 || res.status === 403 ? '规划服务暂时不可用，稍后再试'
          : (j.error || '没能连上，稍后再试');
        throw new Error(msg);
      }
      var reader = res.body.getReader();
      var dec = new TextDecoder();
      var buf = '';
      var result = null;
      while (true) {
        var step = await reader.read();
        if (step.done) break;
        buf += dec.decode(step.value, { stream: true });
        var parts = buf.split('\n\n');
        buf = parts.pop();
        for (var i = 0; i < parts.length; i++) {
          var line = parts[i].split('\n').filter(function (l) { return l.indexOf('data:') === 0; })[0];
          if (!line) continue;
          noteAlive();
          var ev;
          try { ev = JSON.parse(line.slice(5).trim()); } catch (e) { continue; }
          if (ev.type === 'log') logLine(ev.text, null, ev.t);
          else if (ev.type === 'done') result = ev.result || ev.data;
          else if (ev.type === 'error') throw new Error((ev.message || ev.error || '没能排出来') + (ev.reqId ? '（编号 ' + ev.reqId + '）' : ''));
        }
      }
      if (!result) throw new Error('没有拿到结果');
      RUN.plan = result;
      var __n = (result.days || []).reduce(function (a, d) {
        return a + (d.rows || []).filter(function (r) { return r.type === 'spot'; }).length;
      }, 0);
      logLine('好了：' + (result.days || []).length + ' 天，' + __n + ' 个地点，人均 ¥' + result.per);
      REJ = {};
      renderResult(result);
      LAST = { brief: brief, chips: baseChips, plan: result };
      if ($('#aiSide')) $('#aiSide').hidden = false;
      pushMsg('ai', rev
        ? (result.revise && result.revise.text
            ? result.revise.text + '（人均 ¥' + result.per + '，不满意继续改）'
            : '改好了：' + result.title + '，人均 ¥' + result.per + '。还不满意就继续点「不要」或再说一句。')
        : '排好了。哪几个不想要，点行尾的「不要」；也可以直接说想怎么改，比如「别安排爬山，想多看海」。');
      if (PENDING) { qdrop(PENDING); PENDING = null; }
    } catch (e) {
      if (wakeTimer) { clearTimeout(wakeTimer); wakeTimer = null; }
      logLine('失败：' + e.message, 'bad');
      if (rev) {
        pushMsg('ai', '这次没改成：' + e.message);
      } else if (/Failed to fetch|NetworkError|network|连不上服务/.test(String(e.message))) {
        if (PENDING) { toast('还没连上，这句话先留着，联网后再试'); PENDING = null; }
        else enqueue(brief, chips);
      } else {
        toast(e.message);
      }
    } finally {
      RUN.busy = false;
      $('#aiGo').disabled = false;
      $('#aiGo').textContent = '换一版';
      var sb2 = $('#aiSideSend');
      if (sb2) { sb2.disabled = false; sb2.textContent = '发送修改'; }
      $('#aiMs').textContent = ((Date.now() - RUN.t0) / 1000).toFixed(1) + 's';
    }
  }

  /* ------------------------------------------------------------ 结果 */
  function renderResult(plan) {
    var host = $('#aiResult');
    host.hidden = false;
    var checks = (plan.checks || []).map(function (c) {
      return '<li class="check ' + (c.ok ? '' : 'bad') + '">' +
        '<span class="check__dot"></span>' +
        '<div><b>' + esc(c.label) + '</b><p>' + esc(c.detail) + '</p></div>' +
        '<em>' + (c.ok ? '通过' : '注意') + '</em></li>';
    }).join('');

    var days = (plan.days || []).map(function (d, di) {
      var color = DAY_COLORS[di % DAY_COLORS.length];
      var rows = d.rows.map(function (r) {
        if (r.type === 'transit') {
          return '<li class="airow airow--transit">' +
            '<span class="airow__t">' + esc(r.t) + '</span>' +
            '<span class="airow__n">' + esc(r.label) + ' <em>路上 ' + r.min + ' 分' + (r.line && String(r.line).length ? ' · ' + esc(r.line) : '') + '</em></span>' +
            '<span class="airow__x">¥' + r.cost + '</span></li>';
        }
        var ev = r.evidenceUrl
          ? '<a class="airow__src" href="' + esc(r.evidenceUrl) + '" target="_blank" rel="noopener">来源 · ' + esc(r.evidenceTitle || '检索') + '</a>'
          : '<span class="airow__src airow__src--none">' + (r.estimate ? '按均价估算' : '') + '</span>';
        return '<li class="airow" data-id="' + esc(r.id || '') + '">' +
          '<span class="airow__t">' + esc(r.t) + '</span>' +
          '<span class="airow__n"><b' + (r.wet ? ' class="wet"' : '') + '>' + esc(r.name) + '</b>' +
            '<em>' + r.min + ' 分 · ' + (r.cost ? '¥' + r.cost : '免费') + ' · ' + (r.indoor ? '室内' : '室外') +
            (r.food ? ' · 饭' : '') + '</em>' + ev + '</span>' +
          '<span class="airow__x"><em>' + (r.cost ? '¥' + r.cost : '—') + '</em>' +
          (r.id ? '<button type="button" class="airow__no" data-no="' + esc(r.id) + '" aria-pressed="' + (REJ[r.id] ? 'true' : 'false') + '">' + (REJ[r.id] ? '不要了' : '不要') + '</button>' : '') +
          '</span></li>';
      }).join('');
      var w = d.weather;
      return '<article class="aiday">' +
        '<h3 style="--dc:' + color + '"><span>D' + (di + 1) + '</span>' + esc(d.name) +
          '<em>' + esc(d.date) + ' ' + esc(d.week) + ' · ' + (w ? esc(w.text) + ' ' + w.low + '–' + w.high + '°' : '无天气数据') +
          ' · 收工 ' + esc(d.end) + ' · 人均 ¥' + d.cost + '</em></h3>' +
        (d.theme ? '<p class="aiday__theme">' + esc(d.theme) + '</p>' : '') +
        '<ol class="airows">' + rows + '</ol>' +
      '</article>';
    }).join('');

    var sources = (plan.sources || []).map(function (u) {
      var host2 = u.replace(/^https?:\/\//, '').split('/')[0];
      return '<li><a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(host2) + ' · ' + esc(u.slice(-38)) + '</a></li>';
    }).join('');

    var meta = plan.meta || {};
    host.innerHTML = '' +
      '<section class="card aires">' +
        '<div class="aires__head">' +
          '<div>' +
            '<p class="mono-sm mono-sm--cap">' + esc((plan.brief && plan.brief.brief) || '') + '</p>' +
            '<h2>' + esc(plan.title) + '</h2>' +
            '<p class="aires__sum">' + esc(plan.summary || '') + '</p>' +
          '</div>' +
          '<div class="aires__money"><b>¥' + plan.per + '</b><span>每人 · ' + plan.people + ' 人合计 ¥' + plan.total +
            (plan.budget ? ' · 预算 ¥' + plan.budget : '') + '</span></div>' +
        '</div>' +
        '<div class="aires__actions">' +
          '<button class="btn btn--primary" type="button" id="aiSave">保存这份行程</button>' +
          '<a class="btn btn--ghost" href="#/trips">已保存</a>' +
          '<button class="btn btn--ghost" type="button" id="aiAgain">换一版</button>' +
          '<button class="btn btn--ghost ai__jump" type="button" id="aiToSide">和 AI 说…</button>' +
        '</div>' +
      '</section>' +
      '<div class="ai__split">' +
        '<section class="card ai__map"><div id="aiMap" class="ai__mapbox"></div>' +
          '<p class="mono-sm ai__mapnote">地图 © 高德地图 · 点开标记可以看时间</p></section>' +
        '<section class="card ai__checks"><h3>出发前的检查</h3><ul class="checks">' + checks + '</ul>' +
          '<p class="mono-sm ai__meta">' + [
            meta.ms ? (meta.ms / 1000).toFixed(1) + 's' : '',
            meta.candidates ? meta.candidates + ' 个地点' : '',
            meta.amap ? '高德地图' : 'OSM',
          ].filter(Boolean).join(' · ') + '</p></section>' +
      '</div>' +
      '<section class="ai__days">' + days + '</section>' +
      (sources ? '<section class="card ai__sources"><h3>这次用到的资料来源</h3><ul>' + sources + '</ul></section>' : '');

    drawMap(plan);
    var mnote = document.querySelector('.ai__mapnote');
    if (mnote) {
      var onOsm = document.querySelector('#aiMap .leaflet-container');
      mnote.textContent = onOsm
        ? '地图 © OpenStreetMap 贡献者 · 点开标记可以看时间'
        : '地图 © 高德地图 · 点开标记可以看时间';
    }
    $('#aiSave').addEventListener('click', function () {
      var host2 = document.querySelector('.aires__actions');
      if (!host2 || document.querySelector('.aiconfirm')) return;   // 一次只挂一个确认框
      var spotsOf = function (d) { return d.rows.filter(function (r) { return r.type === 'spot'; }).length; };
      var dayLine = plan.days.map(function (d, i) { return 'D' + (i + 1) + ' ' + spotsOf(d) + ' 个地点'; }).join(' · ');
      var spotCount = plan.days.reduce(function (n, d) { return n + spotsOf(d); }, 0);
      var box = document.createElement('div');
      box.className = 'aiconfirm';
      box.innerHTML =
        '<b>保存后会新建一份行程</b>' +
        '<span>' + esc(plan.title) + ' · ' + plan.days.length + ' 天 · 人均 ¥' + plan.per +
        (plan.budget ? ' · 预算 ¥' + plan.budget : '') + '</span>' +
        '<span class="aiconfirm__d">' + esc(dayLine) + '，共 ' + spotCount + ' 个地点</span>' +
        '<span class="aiconfirm__acts">' +
        '<button class="btn btn--primary btn--sm" type="button" id="aiDoSave">保存这份行程</button>' +
        '<button class="btn btn--ghost btn--sm" type="button" id="aiCancelSave">再看看</button>' +
        '</span>';
      host2.parentNode.insertBefore(box, host2.nextSibling);
      document.getElementById('aiDoSave').addEventListener('click', function () {
        var btn = this;
        if (btn.disabled) return;                 // 双击只存一次
        btn.disabled = true;
        btn.textContent = '保存中…';
        var t = S.saveAiPlan(plan);
        toast('已存进「我的行程」');
        setTimeout(function () { location.hash = '#/trip/' + t.id; }, 300);
      });
      document.getElementById('aiCancelSave').addEventListener('click', function () { box.remove(); });
    });
    $('#aiAgain').addEventListener('click', function () {
      $('#aiResult').hidden = true;
      $('#aiBrief').focus();
      $('#aiBrief').select();
    });
  }

  /* ------------------------------------------------------------ 地图 */
  function drawMap(plan) {
    var box = document.getElementById('aiMap');
    if (!box || !window.L) return;
    var spots = [];
    (plan.days || []).forEach(function (d, di) {
      d.rows.forEach(function (r) {
        if (r.type === 'spot') spots.push({ r: r, di: di });
      });
    });
    if (!spots.length) return;
    if (map) { map.remove(); map = null; }
    map = L.map(box, { scrollWheelZoom: false, attributionControl: false }).setView([spots[0].r.lat, spots[0].r.lon], 11);
    // 高德栅格瓦片：中文路名、国内覆盖好；连续 3 张加载失败就退回 OSM-FR
    var osmTiles = L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
      subdomains: 'abc', maxZoom: 18,
    });
    var amapTiles = L.tileLayer('https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', {
      subdomains: ['1', '2', '3', '4'], maxZoom: 18,
    });
    var tileErrors = 0;
    amapTiles.on('tileerror', function () {
      if (++tileErrors === 3 && map.hasLayer(amapTiles)) { map.removeLayer(amapTiles); osmTiles.addTo(map); }
    });
    amapTiles.addTo(map);
    var all = [];
    var byDay = {};
    spots.forEach(function (s) {
      all.push([s.r.lat, s.r.lon]);
      (byDay[s.di] = byDay[s.di] || []).push([s.r.lat, s.r.lon]);
      var color = DAY_COLORS[s.di % DAY_COLORS.length];
      L.marker([s.r.lat, s.r.lon], {
        icon: L.divIcon({
          className: 'aipin',
          html: '<span style="--c:' + color + '">' + (s.r.food ? '饭' : s.di + 1) + '</span>',
          iconSize: [26, 26], iconAnchor: [13, 13],
        }),
        title: s.r.name,
      }).addTo(map).bindPopup('<b>' + esc(s.r.name) + '</b><br>' + esc(s.r.t) + ' · ' + s.r.min + ' 分钟');
    });
    Object.keys(byDay).forEach(function (k) {
      var pts = byDay[k];
      if (pts.length > 1) L.polyline(pts, { color: DAY_COLORS[+k % DAY_COLORS.length], weight: 3, opacity: .75, dashArray: '1 0' }).addTo(map);
    });
    map.fitBounds(all, { padding: [34, 34] });
    setTimeout(function () { map && map.invalidateSize(); }, 160);
  }

  /* ------------------------------------------------------------ 挂载 */
  var ONLINE_BOUND = false;
  function pushMsg(kind, text) {
    var box = $('#aiMsgs');
    if (!box) return;
    var d = document.createElement('div');
    d.className = 'msg msg--' + kind;
    d.textContent = text;
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
  }

  /* 修订：把「不要」的地点与一句话交给服务端重排 */
  function revise(all) {
        if (!LAST || RUN.busy) return;
    var note = (($('#aiNote') && $('#aiNote').value) || '').trim();
    var ids = [];
    (LAST.plan.days || []).forEach(function (d) {
      (d.rows || []).forEach(function (r) { if (r.type === 'spot' && r.id) ids.push(r.id); });
    });
    var keep = all ? [] : ids.filter(function (id) { return !REJ[id]; });
    var drop = all ? [] : ids.filter(function (id) { return !!REJ[id]; });
    if (!all && !drop.length && !note) { toast('先点几个「不要」，或者说一句想怎么改'); return; }
    var names = [];
    (LAST.plan.days || []).forEach(function (d) {
      (d.rows || []).forEach(function (r) { if (r.type === 'spot' && REJ[r.id]) names.push(r.name); });
    });
    var head = all ? '全部重排' : (drop.length ? '不要：' + names.join('、') + '。' : '');
    pushMsg('me', (head + (note || '')).trim());
    if ($('#aiNote')) $('#aiNote').value = '';
    if ($('#aiSide')) $('#aiSide').hidden = false;
    run({ revise: true, note: note, keep: keep, drop: drop });
  }

  var NOTE_SAMPLES = [
    '少走路，下午留时间喝茶',
    '别排爬山，想多看海',
    '想拍老建筑，光线柔和的时候去',
    '早上想睡到自然醒，九点半再出门',
    '中午要能坐下来吃一顿，不赶时间',
    '怕晒，多安排室内和树荫',
    '想逛菜市场和巷子，不想只去景区',
    '节奏松一点，每个地方多待一会儿',
    '想找能看到日落的地方',
    '不想走回头路',
    '晚上想早点回，别超过九点',
    '想试试本地小吃，别只去连锁店',
    '有老人同行，台阶少一点',
    '每天留一两个小时自由逛',
    '雨天备一个室内的地方',
  ];

  function swapPh(el, text) {
    if (!el || el.textContent === text) return;
    el.classList.add('is-fade');
    setTimeout(function () {
      el.textContent = text;
      el.classList.remove('is-fade');
    }, 260);
  }

  function bindPh(wrapId, taSel, phSel) {
    var wrap = document.getElementById(wrapId);
    var ta = document.querySelector(taSel);
    var ph = document.querySelector(phSel);
    if (!wrap || !ta) return;
    var upd = function () { wrap.classList.toggle('is-off', !!ta.value.trim() || document.activeElement === ta); };
    ta.addEventListener('input', upd);
    ta.addEventListener('focus', upd);
    ta.addEventListener('blur', upd);
    upd();
    return { wrap: wrap, ta: ta, ph: ph };
  }

  function mount() {
    if (!ONLINE_BOUND) { window.addEventListener('online', onOnline); ONLINE_BOUND = true; }
    var host = document.getElementById('view');
    if (!host) return;
    host.innerHTML = shellHTML();
    probe().then(function (s) {
      var hint = document.getElementById('aiHint');
      if (!hint) return;
      if (s.up) {
        hint.textContent = '通常 5–20 秒出结果';
      } else {
        hint.textContent = s.why;
        hint.classList.add('ai__hint--bad');
        var go = document.getElementById('aiGo');
        if (go) { go.disabled = false; go.textContent = '开始规划'; }
      }
    });
    $('#aiGo').addEventListener('click', run);
    $('#aiSideSend').addEventListener('click', function () { revise(false); });
    $('#aiSideAgain').addEventListener('click', function () { revise(true); });
    var bid = bindPh('aiPhWrap', '#aiBrief', '#aiPh');
    var nid = bindPh('aiNoteWrap', '#aiNote', '#aiNotePh');
    var noteEl = $('#aiNote');
    var ni = Math.floor(Math.random() * NOTE_SAMPLES.length);
    if (noteEl) {
      var rotateNote = setInterval(function () {
        if (!document.body.contains(noteEl)) { clearInterval(rotateNote); return; }
        if (document.hidden || noteEl.value.trim() || document.activeElement === noteEl) return;
        ni = (ni + 1) % NOTE_SAMPLES.length;
        swapPh(document.getElementById('aiNotePh'), '比如：' + NOTE_SAMPLES[ni]);
      }, 5000);
    }
    $('#aiNote').addEventListener('keydown', function (ev) {
      if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') { ev.preventDefault(); revise(false); }
    });
    var START_SAMPLES = [
      '南澳，喜欢海边和拍照，节奏慢一点',
      '南澳，想看日落，不想走太多路',
      '潮州，想看古迹，慢慢逛，中午坐下吃一顿',
      '潮州，想吃牛肉火锅和粿条，别排太满',
      '汕头，想逛老城和小巷子，吃点本地小吃',
      '汕头，带爸妈，台阶少一点，吃饭能坐下来',
      '南澳，怕晒，多安排树荫和室内',
      '潮州，想拍老建筑，光线柔和的时候去',
      '汕头，想坐轮渡看海，晚上早点回',
      '南澳，早上想睡到自然醒，九点半以后出门',
      '潮州，想逛菜市场，看看本地人吃什么',
      '汕头，留一两个小时自由逛，不赶',
    ];
    var bi = 0;
    var briefEl = $('#aiBrief');
    if (briefEl) {
      var rotateBrief = setInterval(function () {
        if (!document.body.contains(briefEl)) { clearInterval(rotateBrief); return; }
        if (document.hidden || briefEl.value.trim() || document.activeElement === briefEl) return;
        bi = (bi + 1) % START_SAMPLES.length;
        swapPh(document.getElementById('aiPh'), '比如：' + START_SAMPLES[bi]);
      }, 6000);
    }
    var si = 0;
    $('#aiSample').addEventListener('click', function () {
      si = (si + 1) % START_SAMPLES.length;
      var b = $('#aiBrief');
      b.value = START_SAMPLES[si];
      b.focus();
    });
    $('#aiBrief').addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') run();
    });
    if (location.hash.indexOf('?q=') > 0) {
      var q = decodeURIComponent(location.hash.split('?q=')[1]);
      $('#aiBrief').value = q;
    }
  }

  window.XJ = window.XJ || {};
  window.XJ.AI = { mount: mount, run: run };
})();
