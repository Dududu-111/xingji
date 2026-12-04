/* 官网脚本：所有数字都来自 XJ.ENGINE 现算，没有写死在 HTML 里 */
(function () {
  var D = XJ.DATA, E = XJ.ENGINE;
  var AXIS_A = 8 * 60, AXIS_B = 22 * 60, AXIS = AXIS_B - AXIS_A;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function pct(min) { return Math.max(0, Math.min(100, (min - AXIS_A) / AXIS * 100)); }

  /* 试算的初始选点：潮州老城半日 + 汕头一处，够撑起一天 */
  var SAMPLE = ['guangji', 'paifang', 'xiaogongyuan', 'zongqiu'];
  var pickState = SAMPLE.slice();

  /* ---------- 时刻表 ---------- */
  function boardHTML(plan, opt) {
    opt = opt || {};
    if (!plan) {
      return '<div class="board__head"><div class="board__title"><b>还没排</b><span>选一个地点就开始</span></div></div>' +
        '<div class="board__cols"><span class="h-t">时间</span><span class="h-n">点位</span>' +
        '<span class="h-a"><em>08</em><em>12</em><em>16</em><em>20</em></span><span class="h-d">时长</span></div>' +
        '<div class="board__rows"><div class="board__row"><span class="c-t">--:--</span>' +
        '<span class="c-n">还没有点位</span><span class="c-a"></span><span class="c-d">—</span></div></div>';
    }

    var multi = plan.days.length > 1;
    var rows = '';
    var n = 0;
    plan.days.forEach(function (d, di) {
      if (multi) {
        rows += '<div class="board__row board__row--day"><span>D' + (di + 1) + ' · ' + esc(d.name) + '</span></div>';
      }
      d.rows.forEach(function (r) {
        n++;
        var a = pct(r.start);
        var b = Math.max(a + 1.2, pct(r.start + r.dur));
        var isMove = r.type === 'transit';
        var cls = isMove ? 'board__row row--transit row--move' : 'board__row row--spot';
        var name = isMove ? r.label : r.name;
        rows += '<div class="' + cls + '">' +
          '<span class="c-t">' + esc(r.t) + '</span>' +
          '<span class="c-n"><b>' + esc(name) + '</b>' + (isMove ? '<em>在路上</em>' : '') + '</span>' +
          '<span class="c-a"><i style="--a:' + a.toFixed(2) + '%;--b:' + b.toFixed(2) + '%;animation-delay:' + (n * 0.045).toFixed(2) + 's"></i></span>' +
          '<span class="c-d">' + E.dur(r.dur) + '</span>' +
          '</div>';
      });
      if (d.stay) {
        n++;
        var sa = pct(21 * 60);
        var sb = pct(22 * 60);
        rows += '<div class="board__row row--night">' +
          '<span class="c-t">21:30</span>' +
          '<span class="c-n"><b>岛上过夜</b><em>住宿</em></span>' +
          '<span class="c-a"><i style="--a:' + sa.toFixed(2) + '%;--b:' + (sb - 6).toFixed(2) + '%;animation-delay:' + (n * 0.045).toFixed(2) + 's"></i></span>' +
          '<span class="c-d">' + E.money(d.stay) + '</span>' +
          '</div>';
      }
    });

    var okCount = plan.checks.filter(function (c) { return c.ok; }).length;
    var lastBack = null;
    plan.days.forEach(function (d) {
      d.rows.forEach(function (r) { if (r.type === 'transit' && r.to === D.DEPART) lastBack = r; });
    });
    var arrive = lastBack ? E.fromMin(lastBack.start + lastBack.dur) : '—';
    var busOk = plan.checks.filter(function (c) { return c.id === 'bus'; })[0];

    return '<div class="board__head">' +
        '<div class="board__title"><b>' + esc(plan.title) + '</b><span>' + esc(plan.sub) + '</span></div>' +
        '<span class="plate plate--ink">' + plan.days.length + ' 天</span>' +
      '</div>' +
      '<div class="board__cols"><span class="h-t">时间</span><span class="h-n">点位</span>' +
      '<span class="h-a"><em>08</em><em>12</em><em>16</em><em>20</em></span><span class="h-d">时长</span></div>' +
      '<div class="board__rows">' + rows + '</div>' +
      '<div class="board__legend"><span><i></i>点位</span><span><i class="m"></i>在路上</span><span><i class="n"></i>过夜</span></div>' +
      '<div class="board__foot">' +
        '<span>人均 <b>' + E.money(plan.per) + '</b></span>' +
        '<span>' + plan.people + ' 人 <b>' + E.money(plan.total) + '</b></span>' +
        '<span' + (busOk && busOk.ok ? '' : ' class="warn"') + '>到校 <b>' + arrive + '</b></span>' +
        '<span>校验 <b>' + okCount + '/' + plan.checks.length + '</b></span>' +
      '</div>';
  }


  function renderPicks() {
    var host = document.getElementById('pickList');
    var html = '';
    D.AREAS.forEach(function (area) {
      var list = D.PLACES.filter(function (p) { return p.area === area.id; });
      html += '<div class="pick__group"><div class="pick__gh"><b>' + esc(area.name) + '</b>' +
        '<span>' + list.length + ' 个地点 · ' + esc(area.best) + '</span></div><div class="pick__grid">';
      list.forEach(function (p) {
        html += '<button type="button" class="pick__item" data-pick="' + p.id + '" aria-pressed="false">' +
          '<span class="pick__main"><b>' + esc(p.name) + '</b><em>' + esc(p.tag) + '</em></span>' +
          '<span class="pick__box" aria-hidden="true"><svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.7">' +
          '<path class="i-plus" d="M7 2v10M2 7h10"/><path class="i-minus" d="M2 7h10"/></svg></span>' +
          '<span class="pick__meta">' + E.dur(p.dur) + ' · ' + (p.cost ? E.money(p.cost) : '免费') + ' · ' + (p.indoor ? '室内' : '室外') + '</span>' +
          '</button>';
      });
      html += '</div></div>';
    });
    host.innerHTML = html;

    host.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pick]');
      if (!btn) return;
      var id = btn.getAttribute('data-pick');
      var i = pickState.indexOf(id);
      if (i >= 0) pickState.splice(i, 1); else pickState.push(id);
      refreshDemo();
    });
  }

  function refreshDemo() {
    var plan = E.schedule(pickState, { people: 2, budget: 400 });
    document.getElementById('demoBoard').innerHTML = boardHTML(plan, { unit: '时长' });

    document.querySelectorAll('[data-pick]').forEach(function (b) {
      var on = pickState.indexOf(b.getAttribute('data-pick')) >= 0;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    var empty = document.getElementById('demoEmpty');
    var sum = document.getElementById('demoSum');
    var go = document.getElementById('demoGo');
    if (!plan) {
      empty.hidden = false;
      sum.innerHTML = '';
      go.setAttribute('href', 'app.html#/plan');
      go.classList.add('is-idle');
      return;
    }
    empty.hidden = true;
    go.classList.remove('is-idle');
    var bind = E.binding(plan);
    sum.innerHTML =
      '<span>人均 <b>' + E.money(plan.per) + '</b></span>' +
      '<span>预算 <b>' + E.money(plan.budget) + '</b></span>' +
      '<span>' + (bind.ok ? '末班车赶得上' : '末班车赶不上') + '：<b>' + esc(bind.text) + '</b></span>';
    go.setAttribute('href', 'app.html?p=' + pickState.join(',') + '&n=2&b=400#/trip');
  }

  /* ---------- 线路 ---------- */
  function renderRoutes() {
    var order = ['校门口|南澳', '校门口|潮州', '校门口|汕头', '南澳|潮州', '南澳|汕头', '汕头|潮州', '南澳|校门口', '潮州|校门口', '汕头|校门口'];
    var html = '';
    order.forEach(function (k) {
      var leg = D.LEGS[k];
      if (!leg) return;
      var p = k.split('|');
      var mode = /高铁/.test(leg[2]) ? '高铁 + 公交' : /轮渡/.test(leg[2]) ? '轮渡' : '公交';
      html += '<div class="route">' +
        '<div class="route__pair">' + esc(p[0]) + '<em>→</em>' + esc(p[1]) + '</div>' +
        '<div class="route__note">' + esc(leg[2]) + '</div>' +
        '<div class="route__min">' + E.dur(leg[0]) + '</div>' +
        '<div class="route__cost">' + E.money(leg[1]) + '</div>' +
        '</div>';
    });
    document.getElementById('routeList').innerHTML = html;
  }

  /* ---------- 图集 ---------- */
  function areaFare(areaName) {
    var leg = D.LEGS[D.DEPART + '|' + areaName];
    return leg ? leg[1] : 0;
  }

  function renderAreas() {
    var html = '';
    D.AREAS.forEach(function (a, i) {
      var n = D.PLACES.filter(function (p) { return p.area === a.id; }).length;
      html += '<article class="area">' +
        '<div class="area__img"><img src="' + esc(a.img) + '" alt="' + esc(a.title) + '的实拍照片" loading="lazy" width="1200" height="900">' +
        '<span class="plate area__plate">0' + (i + 1) + ' / ' + esc(a.name) + '</span></div>' +
        '<div class="area__body">' +
        '<div class="area__top"><h3>' + esc(a.title) + '</h3><span>' + n + ' 个地点 · 建议 1 天</span></div>' +
        '<p class="area__desc">' + esc(a.desc) + '</p>' +
        '<div class="area__foot"><span class="area__best">' + esc(a.best) + '</span>' +
        '<span class="area__fare">单程车费 ' + E.money(areaFare(a.name)) + ' 起</span></div>' +
        '</div></article>';
    });
    document.getElementById('areaList').innerHTML = html;
  }

  /* ---------- 决策时间线 ---------- */
  function renderDecisions() {
    var html = '';
    D.EVENTS.forEach(function (ev) {
      html += '<div class="tl__item">' +
        '<div class="tl__time">' + esc(ev.time) + '</div>' +
        '<div class="tl__what">' + esc(ev.kind) + ' · ' + esc(ev.target) + '</div>' +
        '<div class="tl__why">' + esc(ev.why) + '<br><b>' + esc(ev.delta) + '</b></div>' +
        '</div>';
    });
    document.getElementById('decisionList').innerHTML = html;
  }

  /* ---------- 导航与入场 ---------- */
  function initNav() {
    var nav = document.getElementById('nav');
    var deep = [document.querySelector('.hero')].concat(
      [].slice.call(document.querySelectorAll('.sec--deep'))
    ).filter(Boolean);

    var onScroll = function () {
      var solid = window.scrollY > 24;
      nav.classList.toggle('is-solid', solid);
      /* 导航条压在深色区上时保持深色玻璃，避免浅色条切进黑色版面 */
      var line = 30;
      var overDeep = deep.some(function (el) {
        var r = el.getBoundingClientRect();
        return r.top <= line && r.bottom > line;
      });
      nav.classList.toggle('nav--deep', overDeep);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
  }

  function initReveal() {
    var items = document.querySelectorAll('.reveal, .area');
    if (!('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });

    var hero = document.querySelector('.hero__copy');
    if (hero) {
      [].forEach.call(hero.children, function (el, i) {
        el.classList.add('in', 'in--d' + Math.min(i, 3));
      });
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.getElementById('heroBoard').innerHTML = boardHTML(
      E.schedule(['qingao', 'zongbing', 'haixian'], { people: 2, budget: 400 }), { unit: '时长' }
    );
    pickState = SAMPLE.slice();
    renderPicks();
    refreshDemo();
    renderRoutes();
    renderAreas();
    renderDecisions();
    initNav();
    initReveal();

    document.getElementById('demoSample').addEventListener('click', function () {
      pickState = SAMPLE.slice();
      refreshDemo();
    });
  });
})();
