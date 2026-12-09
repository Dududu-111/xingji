/* 工作台脚本：路由 + 视图 + 导出。所有数字来自 XJ.ENGINE，状态来自 XJ.STORE */
(function () {
  var D = XJ.DATA, E = XJ.ENGINE, S = XJ.STORE;
  var view = document.getElementById('view');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return E.money(n); }
  function params() {
    var h = (location.hash || '#/plan').replace(/^#/, '');
    var parts = h.split('/').filter(Boolean);
    return { name: parts[0] || 'plan', arg: parts[1] || '' };
  }
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  function today() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* 高德 POI 搜索：结果只存在内存，刷新就没了
     页面结构：左列（吸顶搜索 + 可滚列表），右列（地图 + 详情）
     列表滚到底继续拉下一页；再往下拖有阻尼回弹，但不影响吸顶搜索栏 */
  var API_BASE = (window.XJ_API_BASE || '').replace(/\/$/, '');
  var POI = {
    area: 'all', q: '', page: 1, list: [], loading: false, err: '',
    hasMore: false, sel: -1, map: null, layer: null, markers: [], auto: false
  };

  function poiArea(x) {
    var s = (x.area || '') + (x.address || '') + (x.name || '');
    if (/南澳/.test(s)) return 'nanao';
    if ((x.city || '').indexOf('潮州') >= 0 || /湘桥|潮安|枫溪|饶平/.test(s)) return 'chaozhou';
    return 'shantou';
  }

  function poiTabsHTML() {
    var tabs = [['all', '全部'], ['nanao', '南澳'], ['chaozhou', '潮州'], ['shantou', '汕头']];
    return tabs.map(function (x) {
      return '<button type="button" class="fchip" data-poi-area="' + x[0] + '" aria-pressed="' + (POI.area === x[0]) + '">' + x[1] + '</button>';
    }).join('');
  }

  function poiItemHTML(x, i) {
    var on = POI.sel === i;
    var photo = (x.photos && x.photos[0]) || '';
    var meta = [x.area, x.tag, x.rating ? x.rating + ' 分' : '', x.cost ? '¥' + x.cost + '/人' : ''].filter(Boolean).join(' · ');
    return '<div class="poi3__item' + (on ? ' is-on' : '') + '" data-poi-sel="' + i + '">' +
      '<div class="poi3__thumb">' + (photo
        ? '<img src="' + esc(photo) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
        : '<span class="poi3__noimg">喵？</span>') + '</div>' +
      '<div class="poi3__body"><b>' + esc(x.name) + '</b>' +
      '<span>' + esc(meta || '高德地点') + '</span>' +
      '<em>' + esc(x.address || '') + '</em></div>' +
      '<button class="btn btn--ghost btn--sm poi3__add" data-poi-add="' + i + '">加入</button></div>';
  }

  function poiListHTML() {
    if (POI.loading && !POI.list.length) return '<p class="poi3__tip">正在搜高德…</p>';
    var head = POI.err ? '<p class="poi3__tip poi3__tip--bad">' + esc(POI.err) + '</p>' : '';
    if (!POI.list.length) {
      return head + '<p class="poi3__tip">' + (POI.q ? '没搜到，换个说法试试。' : '这一带暂时没搜到景点。') + '</p>';
    }
    return head + POI.list.map(poiItemHTML).join('');
  }

  function poiEndHTML() {
    if (POI.loading) return '';
    if (POI.err) return '';
    if (!POI.list.length) return '<div class="poi3__end">没结果喵 (｡•́︿•̀｡)</div>';
    return POI.hasMore
      ? '<div class="poi3__end poi3__end--more">继续往下滑，还有喵…</div>'
      : '<div class="poi3__end">已经到底啦，没有更多了喵 (｡•́︿•̀｡)</div>';
  }

  function poiDetailHTML() {
    var x = POI.list[POI.sel];
    if (!x) {
      return '<div class="poi3__dhint"><b>点一个地点</b><p>地图会定位到它，这里显示地址、电话、评分和图片。</p></div>';
    }
    var photos = (x.photos || []).slice(0, 3);
    var rows = [
      ['地址', x.address],
      ['电话', x.tel],
      ['评分', x.rating ? x.rating + ' 分' : ''],
      ['人均', x.cost ? '¥' + x.cost : ''],
      ['类型', x.type]
    ].filter(function (r) { return r[1]; });
    return '<div class="poi3__dhead"><b>' + esc(x.name) + '</b>' +
      '<button class="poi3__close" type="button" data-poi-close aria-label="关闭">×</button></div>' +
      '<div class="poi3__photos">' + (photos.length
        ? photos.map(function (u, i) { return '<span class="poi3__ph"><img src="' + esc(u) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></span>'; }).join('')
        : '<div class="poi3__noimg poi3__noimg--big">找不到图片喵 (｡•́︿•̀｡)</div>') + '</div>' +
      (rows.length ? '<dl class="poi3__dl">' + rows.map(function (r) {
        return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>';
      }).join('') + '</dl>' : '<p class="poi3__tip">高德也没给更多信息喵。</p>') +
      '<div class="poi3__dacts"><button class="btn btn--primary btn--sm" data-poi-add="' + POI.sel + '">加入行程</button>' +
      '<a class="btn btn--ghost btn--sm" href="' + esc(x.source || '#') + '" target="_blank" rel="noopener">在高德打开</a></div>';
  }

  function poiImgFallback(root) {
    if (!root) return;
    [].forEach.call(root.querySelectorAll('img'), function (im) {
      im.onerror = function () {
        if (im.closest('.poi3__thumb')) {
          im.parentNode.innerHTML = '<span class="poi3__noimg">喵？</span>';
        } else if (im.closest('.poi3__ph')) {
          var ph = im.closest('.poi3__ph'); ph.hidden = true;
          var box = im.closest('.poi3__photos');
          if (box && !box.querySelector('.poi3__ph:not([hidden])')) {
            box.innerHTML = '<div class="poi3__noimg--big">找不到图片喵 (｡•́︿•̀｡)</div>';
          }
        } else {
          im.style.display = 'none';
        }
      };
    });
  }

  function poiPaint() {
    var list = document.getElementById('poiList');
    var end = document.getElementById('poiEnd');
    var detail = document.getElementById('poiDetail');
    if (!list) return;
    var pane = document.getElementById('poiPane');
    var top = pane ? pane.scrollTop : 0;
    list.innerHTML = poiListHTML();
    poiImgFallback(list);
    if (end) end.innerHTML = poiEndHTML();
    if (detail) { detail.innerHTML = poiDetailHTML(); poiImgFallback(detail); }
    if (pane) pane.scrollTop = top;
    poiDrawMarkers();
  }

  function poiSelected(i) {
    POI.sel = i;
    var side = document.querySelector('.poi3__side');
    if (side) side.classList.add('is-open');
    poiPaint();
    var x = POI.list[i];
    if (x && POI.map) {
      POI.map.flyTo([x.lat, x.lon], Math.max(POI.map.getZoom(), 14), { duration: 0.5 });
      var mk = POI.markers[i];
      if (mk) mk.openPopup();
    }
  }

  function poiAdd(i) {
    var x = POI.list[i];
    if (!x) return;
    var got = S.addPlace({
      name: x.name, area: poiArea(x), tag: x.tag || '高德', dur: x.dur || 60,
      cost: x.cost || 0, indoor: !!x.indoor, food: !!x.food, note: x.address || ''
    });
    toast('已加入 ' + got.name, true);
    render();
  }

  function poiFetch(area, q, page, reset) {
    if (reset) {
      POI.area = area; POI.q = q || ''; POI.page = 1;
      POI.list = []; POI.hasMore = false; POI.sel = -1; POI.err = '';
    }
    POI.loading = true;
    poiPaint();
    var url = API_BASE + '/api/poi?area=' + encodeURIComponent(POI.area) +
      '&q=' + encodeURIComponent(POI.q) + '&page=' + page;
    fetch(url).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, j: j }; });
    }).then(function (o) {
      POI.loading = false;
      if (!o.ok) { POI.err = (o.j && o.j.error) || '搜索失败，稍后再试'; poiPaint(); return; }
      var add = (o.j && o.j.list) || [];
      POI.list = page === 1 ? add : POI.list.concat(add);
      POI.hasMore = !!(o.j && o.j.hasMore) && add.length > 0;
      POI.page = page + 1;
      if (page === 1) {
        POI.sel = -1;
        if (POI.map) {
          var pts = POI.list.filter(function (x) { return x.lat && x.lon; }).map(function (x) { return [x.lat, x.lon]; });
          if (pts.length) POI.map.fitBounds(pts, { padding: [24, 24], maxZoom: 14 });
        }
      }
      poiPaint();
    }).catch(function () {
      POI.loading = false; POI.err = '连不上服务。本地请确认已运行 node server/index.mjs，并打开 http://127.0.0.1:8787/app.html；线上稍后再试'; poiPaint();
    });
  }

  /* ---------- 地图 ---------- */
  function poiInitMap() {
    var box = document.getElementById('poiMap');
    if (!box || typeof L === 'undefined') return;
    if (POI.map) { try { POI.map.remove(); } catch (e) {} POI.map = null; POI.markers = []; }
    POI.map = L.map(box, { zoomControl: true, scrollWheelZoom: false, attributionControl: false }).setView([23.45, 116.75], 10);
    var amap = L.tileLayer('https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', {
      subdomains: ['1', '2', '3', '4'], maxZoom: 18
    });
    var osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 });
    var errs = 0;
    amap.on('tileerror', function () { if (++errs === 3) { POI.map.removeLayer(amap); osm.addTo(POI.map); } });
    amap.addTo(POI.map);
    L.control.attribution({ prefix: false }).addTo(POI.map).addAttribution('地图 © 高德 / OSM');
  }

  function poiDrawMarkers() {
    if (!POI.map) return;
    if (POI.layer) { POI.map.removeLayer(POI.layer); POI.layer = null; }
    POI.markers = [];
    var group = L.layerGroup().addTo(POI.map);
    var buckets = {};
    POI.list.slice(0, 80).forEach(function (x, i) {
      if (!x.lat || !x.lon) return;
      var k = Math.round(x.lat * 100) + ',' + Math.round(x.lon * 100);
      if (!buckets[k]) buckets[k] = { pts: [], idx: [], lat: x.lat, lon: x.lon };
      buckets[k].pts.push(x); buckets[k].idx.push(i);
    });
    Object.keys(buckets).forEach(function (k) {
      var g = buckets[k];
      if (g.pts.length === 1) {
        var i = g.idx[0];
        poiPin(group, g.pts[0], i, POI.sel === i, 1);
      } else {
        var icon = L.divIcon({
          className: 'poi3__pin is-cluster',
          html: '<span>' + g.pts.length + '</span>',
          iconSize: [34, 34], iconAnchor: [17, 17]
        });
        var mk = L.marker([g.lat, g.lon], { icon: icon }).addTo(group);
        mk.on('click', function () {
          var b = L.latLngBounds(g.pts.map(function (x) { return [x.lat, x.lon]; }));
          POI.map.fitBounds(b, { padding: [30, 30], maxZoom: 16 });
        });
      }
    });
    if (POI.sel >= 0 && POI.list[POI.sel]) {
      var s0 = POI.list[POI.sel];
      if (s0.lat && s0.lon) poiPin(group, s0, POI.sel, true, 1, true);
    }
    POI.layer = group;
  }

  function poiPin(group, x, i, on, n, force) {
    var icon = L.divIcon({
      className: 'poi3__pin' + (on ? ' is-on' : ''),
      html: '<span>' + (i + 1) + '</span>',
      iconSize: on ? [34, 34] : [26, 26],
      iconAnchor: on ? [17, 17] : [13, 13]
    });
    var mk = L.marker([x.lat, x.lon], { icon: icon, title: x.name, zIndexOffset: on ? 500 : 0 }).addTo(group);
    mk.on('click', function () { poiSelected(i); });
    if (!on) mk.bindPopup(esc(x.name));
    POI.markers[i] = mk;
  }

  /* ---------- 列表滚动：触底加载 + 阻尼回弹 ---------- */
  function poiBindPane() {
    var pane = document.getElementById('poiPane');
    var inner = document.getElementById('poiInner');
    var end = document.getElementById('poiEnd');
    if (!pane || !inner) return;

    if ('IntersectionObserver' in window && end) {
      var io = new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        if (POI.loading || !POI.hasMore) return;
        poiFetch(POI.area, POI.q, POI.page, false);
      }, { root: pane, rootMargin: '0px 0px 120px 0px' });
      io.observe(end);
    }

    var pull = 0, timer = 0, touching = false, startY = 0;

    function atBottom() { return pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 2; }
    function apply(v) {
      pull = Math.max(0, Math.min(72, v));
      inner.style.transform = pull ? 'translateY(' + (-pull * 0.55) + 'px)' : '';
    }
    function release() {
      if (!pull) return;
      inner.style.transition = 'transform .5s cubic-bezier(.22,.9,.32,1)';
      inner.style.transform = '';
      pull = 0;
      setTimeout(function () { inner.style.transition = ''; }, 520);
    }
    function later() { clearTimeout(timer); timer = setTimeout(release, 160); }

    pane.addEventListener('wheel', function (e) {
      if (e.deltaY <= 0 || !atBottom()) return;
      e.preventDefault();
      apply(pull + e.deltaY * 0.6);
      later();
    }, { passive: false });

    pane.addEventListener('touchstart', function (e) {
      touching = atBottom(); startY = e.touches[0].clientY;
    }, { passive: true });
    pane.addEventListener('touchmove', function (e) {
      if (!touching || !atBottom()) return;
      var dy = e.touches[0].clientY - startY;
      if (dy > 0) { e.preventDefault(); apply(dy * 0.5); }
    }, { passive: false });
    pane.addEventListener('touchend', function () { touching = false; release(); }, { passive: true });
  }

  function poiBindPage() {
    poiInitMap();
    poiDrawMarkers();
    poiBindPane();
    if (!POI.list.length && !POI.loading && !POI.auto) {
      POI.auto = true;
      poiFetch(POI.area, POI.q, 1, true);
    }
  }

  document.addEventListener('click', function (e) {
    var tab = e.target.closest('[data-poi-area]');
    if (tab) {
      var a = tab.getAttribute('data-poi-area') || 'all';
      POI.area = a; POI.q = ''; POI.auto = true; POI.list = []; POI.page = 1;
      render(); poiFetch(a, '', 1, true); return;
    }
    if (e.target.closest('#poiGo')) {
      var q = (document.getElementById('poiQ').value || '').trim();
      POI.auto = true; render(); poiFetch(POI.area, q, 1, true); return;
    }
    var add = e.target.closest('[data-poi-add]');
    if (add) { e.preventDefault(); poiAdd(Number(add.getAttribute('data-poi-add'))); return; }
    var sel = e.target.closest('[data-poi-sel]');
    if (sel) { poiSelected(Number(sel.getAttribute('data-poi-sel'))); return; }
    if (e.target.closest('[data-poi-close]')) {
      var side = document.querySelector('.poi3__side');
      if (side) side.classList.remove('is-open');
    }
  }, true);

  /* 分享进来的行程：只读预览，不碰本地数据 */
  var lastShareHash = '';
  var SHARE = (function(){var x=S.readShare(); return x && x.broken ? null : x;})();

  /* ------------------------------------------------------------ 编辑草稿
     改时间/时长/门票/换天/移出都先记在草稿里，页面显示的是「应用后的样子」，
     点「应用」才写进本地存储；「放弃」原样退回。 */
  var DRAFT = null;   // { ov: {id:{dur,cost,start,day}}, rm: {id:true}, order: [ids] }
  function draftOn() {
    if (!DRAFT) return false;
    return !!((DRAFT.ov && Object.keys(DRAFT.ov).length) || (DRAFT.rm && Object.keys(DRAFT.rm).length) || DRAFT.order);
  }
  function draftCount() {
    if (!DRAFT) return 0;
    return Object.keys(DRAFT.ov || {}).length + Object.keys(DRAFT.rm || {}).length;
  }
  function draftTally() {
    if (!DRAFT) return { places: 0, items: 0 };
    var places = 0, items = 0;
    Object.keys(DRAFT.ov || {}).forEach(function (id) { places++; items += Object.keys(DRAFT.ov[id] || {}).length; });
    Object.keys(DRAFT.rm || {}).forEach(function (id) { places++; items++; });
    if (DRAFT.order) items += 1;
    return { places: places, items: items };
  }
  function draftDrop() { DRAFT = null; draftPersist(); }

  function draftPersist() {
    try {
      if (draftOn()) window.sessionStorage.setItem('xingji.draft', JSON.stringify(DRAFT));
      else window.sessionStorage.removeItem('xingji.draft');
    } catch (e) { /* 隐私模式忽略 */ }
  }

  function draftRestore() {
    try {
      var raw = window.sessionStorage.getItem('xingji.draft');
      if (!raw) return;
      var d = JSON.parse(raw);
      var t = S.current();
      if (d && t && d.trip === t.id) DRAFT = d;
      else window.sessionStorage.removeItem('xingji.draft');
    } catch (e) { /* 忽略 */ }
  }
  function draftMerge(base, patch) {
    var out = JSON.parse(JSON.stringify(base || {}));
    Object.keys(patch).forEach(function (k) {
      if (patch[k] === null || patch[k] === undefined || patch[k] === '') delete out[k];
      else out[k] = patch[k];
    });
    return out;
  }
  function previewPlan() {
    var t = S.current();
    if (!t) return null;
    var ov = JSON.parse(JSON.stringify(t.overrides || {}));
    Object.keys((DRAFT && DRAFT.ov) || {}).forEach(function (id) {
      ov[id] = draftMerge(ov[id], DRAFT.ov[id]);
    });
    var base = (DRAFT && DRAFT.order && DRAFT.order.length) ? DRAFT.order.slice() : t.picks.slice();
    var picks = base.filter(function (id) { return !(DRAFT && DRAFT.rm && DRAFT.rm[id]) && t.picks.indexOf(id) >= 0; });
    if (!picks.length) return null;
    return E.schedule(picks, { people: t.people, budget: t.budget, date: t.date, overrides: ov, resolve: S.place });
  }
  function planFor() {
    if (SHARE) {
      return E.schedule(SHARE.picks, {
        people: SHARE.people, budget: SHARE.budget, date: SHARE.date,
        overrides: SHARE.overrides || {},
        resolve: function (id) { return (SHARE.custom || {})[id] || D.PLACE[id]; }
      });
    }
    if (draftOn()) { var pv = previewPlan(); if (pv) return pv; }
    return S.plan();
  }
  /* 每个调整的人话描述，用在预览条与清单里 */
  function draftLabel(id) {
    var p = S.place(id);
    var name = (p && p.name) || id;
    if (DRAFT && DRAFT.rm && DRAFT.rm[id]) return { name: name, what: '移出' };
    var ov = (DRAFT && DRAFT.ov && DRAFT.ov[id]) || {};
    var bits = [];
    if (ov.start) bits.push('到 ' + ov.start);
    if (ov.dur) bits.push('待 ' + E.dur(ov.dur));
    if (ov.cost != null) bits.push(ov.cost ? money(ov.cost) : '免费');
    if (ov.day != null) bits.push('换到 D' + (ov.day + 1));
    return { name: name, what: bits.join(' · ') || '调整' };
  }
  function stageEdit(id, patch) {
    if (!DRAFT) DRAFT = { trip: (S.current() || {}).id, ov: {}, rm: {} };
    DRAFT.ov[id] = draftMerge(DRAFT.ov[id], patch);
    if (DRAFT.rm) delete DRAFT.rm[id];
    draftPersist();
    render();
  }
  function stageMove(id, dir) {
    var t = S.current();
    if (!t) return;
    if (!DRAFT) DRAFT = { trip: t.id, ov: {}, rm: {} };
    if (!DRAFT.order) DRAFT.order = t.picks.slice();
    var i = DRAFT.order.indexOf(id);
    var j = i + (dir < 0 ? -1 : 1);
    if (i < 0 || j < 0 || j >= DRAFT.order.length) return;
    var tmp = DRAFT.order[i];
    DRAFT.order[i] = DRAFT.order[j];
    DRAFT.order[j] = tmp;
    draftPersist();
    render();
  }
  function stageRemove(id) {
    if (!DRAFT) DRAFT = { trip: (S.current() || {}).id, ov: {}, rm: {} };
    DRAFT.rm[id] = true;
    delete DRAFT.ov[id];
    editingRow = '';
    draftPersist();
    render();
  }
  function draftBar() {
    if (!draftOn()) return '';
    var t = S.current();
    var saved = t ? E.schedule(t.picks, { people: t.people, budget: t.budget, date: t.date, overrides: t.overrides || {}, resolve: S.place }) : null;
    var pv = previewPlan();
    var dPer = saved && pv ? pv.per - saved.per : 0;
    var tally = draftTally();
    var bits = tally.places
      ? tally.places + ' 个地点有改动' + (tally.items > tally.places ? '（' + tally.items + ' 处）' : '')
      : '只调整了顺序';
    if (saved && pv) {
      var ends = [];
      saved.days.forEach(function (d, i) {
        var nd = pv.days[i];
        if (nd && nd.endMin !== d.endMin) ends.push('D' + (i + 1) + ' 收工 ' + E.fromMin(d.endMin) + ' → ' + E.fromMin(nd.endMin));
      });
      if (dPer !== 0) {
        bits += ' · 人均 ' + money(saved.per) + ' → ' + money(pv.per) +
          '（' + (dPer > 0 ? '+' : '−') + money(Math.abs(dPer)) + '）';
      } else if (ends.length) {
        bits += ' · ' + ends.join(' / ');
      }
      var savedBad = saved.checks.filter(function (c) { return !c.ok; }).length;
      var pvBad = pv.checks.filter(function (c) { return !c.ok; }).length;
      if (savedBad !== pvBad) bits += ' · 要注意 ' + savedBad + ' → ' + pvBad + ' 项';
    }
    var orderChip = DRAFT.order ? '<span class="dbar__i">顺序调整</span>' : '';
    var list = Object.keys(DRAFT.rm || {}).map(function (id) { return '<span class="dbar__i">' + esc(draftLabel(id).name) + ' 移出</span>'; })
      .concat(Object.keys(DRAFT.ov || {}).map(function (id) { var l = draftLabel(id); return '<span class="dbar__i">' + esc(l.name) + ' · ' + esc(l.what) + '</span>'; }))
      .join('') + orderChip;
    return '<div class="dbar" role="status"><div class="dbar__b"><b>预览中</b><span>' + esc(bits) + '</span>' +
      '<div class="dbar__chips">' + list + '</div></div>' +
      '<div class="dbar__acts"><button class="btn btn--primary btn--sm" data-act="draft-apply">应用</button>' +
      '<button class="btn btn--ghost btn--sm" data-act="draft-drop">放弃</button></div></div>';
  }
  function tripNow() { return S.current(); }
  function tripTitle(plan) {
    var t = tripNow();
    return (t && t.name) || (plan ? plan.title : '新行程');
  }

  /* ---------------- 撤销 ---------------- */
  var undoSnap = null;
  function snapshot() {
    undoSnap = JSON.stringify({ trips: S.state.trips, custom: S.state.custom, currentId: S.state.currentId });
  }
  function applySnapshot(json) {
    var s = JSON.parse(json);
    S.state.trips = s.trips;
    S.state.custom = s.custom;
    S.state.currentId = s.currentId;
    S.persist();
  }

  var toastTimer = null;
  function toast(msg, undoable) {
    var el = document.getElementById('toast');
    el.innerHTML = '<span>' + esc(msg) + '</span>' +
      (undoable ? '<button type="button" class="toast__undo" data-act="undo">撤销</button>' : '');
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, undoable ? 5200 : 2200);
  }

  /* ---------------- 侧栏与顶栏 ---------------- */
  function chrome(plan) {
    var route = params();
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      var key = a.getAttribute('data-nav');
      var on = key === route.name ||
        (route.name === 'area' && key === 'plan') ||
        (route.name === 'place' && key === 'plan') ||
        (route.name === 'day' && key === 'trip') ||
        (route.name === 'export' && key === 'trip') ||
        (route.name === 'budget' && key === 'trip');
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    var host = document.getElementById('sidePlan');
    var t = tripNow();
    if (SHARE) {
      host.innerHTML = '<span class="side__k">分享预览</span>' +
        '<div class="side__plan"><b>' + esc(plan ? plan.title : '一份行程') + '</b><span>' +
        (plan ? plan.days.length + ' 天 · ' + plan.picks.length + ' 个地点 · 只读' : '只读') + '</span></div>';
      return;
    }
    if (!plan) {
      host.innerHTML = '<span class="side__k">当前行程</span><div class="side__plan"><b>还没有地点</b><span>去「地点」挑几个试试</span></div>';
    } else {
      var days = plan.days.map(function (d, i) {
        return '<a href="#/day/' + d.id + '"><b>D' + (i + 1) + '</b>' + esc(d.name) +
          '<span>' + esc(d.date) + '</span></a>';
      }).join('');
      host.innerHTML = '<span class="side__k">当前行程</span>' +
        '<div class="side__plan"><b>' + esc(tripTitle(plan)) + '</b><span>' + esc(plan.sub) + '</span></div>' +
        '<div class="side__days">' + days +
        '<a href="#/budget"><b>¥</b>人均<span>' + money(plan.per) + '</span></a>' +
        '<a href="#/export"><b>↗</b>导出<span>' + plan.picks.length + ' 个点</span></a></div>';
    }

    var cnt = document.getElementById('sideCount');
    if (cnt) cnt.textContent = t && t.picks.length ? t.picks.length + ' 个已选' : '';

    var t0 = tripNow();
    var ppl = document.getElementById('sidePeople');
    if (ppl) ppl.textContent = t0 ? t0.people : 2;
    var bud = document.getElementById('sideBudget');
    if (bud) bud.textContent = money(t0 ? t0.budget : 400);

    var st = document.getElementById('sideStorage');
    if (st) st.hidden = S.storageOK();
  }

  /* ---------------- 计划页 ---------------- */
  function allPlaces() { return S.allPlaces(); }

  /* 计划页顶部的「继续排」条：随选点实时出现/更新，不整页重渲染 */
  function syncResume() {
    var bar = document.getElementById('resumeBar');
    if (!bar) return;
    var n = S.picks().length;
    var plan = S.plan();
    bar.hidden = !n;
    if (!n) return;
    var b = bar.querySelector('b');
    if (b) b.textContent = tripTitle(plan);
    var sp = bar.querySelector('span');
    if (sp) sp.textContent = n + ' 个地点' + (plan ? ' · 人均 ' + money(plan.per) : '');
    var act = document.querySelector('[data-act="clear"]');
    if (act) act.hidden = false;
  }

  function brokenShare() {
    return '<div class="pagehead"><h1>链接不完整</h1>' +
      '<p class="pagehead__sub">这份分享可能在复制时被截断了。让同伴重新点一次「分享」，把完整链接发给你。</p></div>' +
      '<div class="card"><div class="empty">' +
      '<p class="empty__t">打不开这一份</p>' +
      '<p class="empty__d">链接里的内容对不上，可能是聊天软件把长链接截短了。</p>' +
      '<div class="empty__acts"><a class="btn btn--primary" href="#/plan">回到我的行程</a></div>' +
      '</div></div>';
  }

  function viewPlan__old() {
    var t = tripNow();
    var plan = S.plan();
    var n0 = t ? t.picks.length : 0;
    var resume = '<div class="resume" id="resumeBar"' + (n0 ? '' : ' hidden') + '>' +
      '<div><b>' + esc(tripTitle(plan)) + '</b> ' +
      '<span>' + n0 + ' 个地点' + (plan ? ' · 人均 ' + money(plan.per) : '') + '</span></div>' +
      '<div style="margin-left:auto;display:flex;gap:8px"><a class="btn btn--primary btn--sm" href="#/trip">继续排</a>' +
      '<button class="btn btn--ghost btn--sm" data-act="clear">清空</button></div></div>';

    var tabs = [['all', '全部'], ['nanao', '南澳'], ['chaozhou', '潮州'], ['shantou', '汕头']].map(function (x) {
      return '<button type="button" class="fchip" data-poi-area="' + x[0] + '" aria-pressed="' + (POI.area === x[0]) + '">' + x[1] + '</button>';
    }).join('');

    return '<div class="view">' +
      '<div class="pagehead"><div class="pagehead__t"><h1>搜地点</h1>' +
      '<p>地点全部来自高德，范围限定在潮汕。选一个片区，或直接搜名字。</p></div>' +
      '<div class="pagehead__acts">' +
      '<button class="btn btn--ghost btn--sm" data-act="new-place">+ 自己的地点</button>' +
      '<a class="btn btn--ghost btn--sm" href="#/trips">已保存</a></div></div>' +
      resume +
      '<div class="poitop">' +
      '<div class="filters" role="group" aria-label="片区">' + tabs + '</div>' +
      '<div class="poi__row" style="margin-top:12px">' +
      '<input class="input" id="poiQ" value="' + esc(POI.q) + '" placeholder="搜地点名，比如：青澳湾、牌坊街、陈慈黉故居" autocomplete="off">' +
      '<button class="btn btn--primary btn--sm" id="poiGo">搜索</button></div>' +
      '</div>' +
      '<div class="poi__list" id="poiList" style="margin-top:14px">' + poiListHTML() + '</div>' +
      '<p class="mono-sm" style="margin-top:22px">行程里 ' + n0 + ' 个地点 · 地点数据来自高德地图</p>' +
      '</div>';
  }

  /* ---------------- 片区页 ---------------- */
  function viewArea(id) {
    var a = D.AREAS.filter(function (x) { return x.id === id; })[0];
    if (!a) return viewPlan();
    var list = allPlaces().filter(function (p) { return p.area === id; });
    var chosen = list.filter(function (p) { return S.has(p.id); }).length;

    var items = list.map(function (p) {
      var on = S.has(p.id);
      return '<div class="pitem">' +
        (p.img ? '<span class="pitem__img"><img src="' + esc(p.img) + '" alt="" loading="lazy"></span>'
          : '<span class="pitem__img pitem__img--none" aria-hidden="true">＋</span>') +
        '<span class="pitem__b"><span class="pitem__n"><b>' + esc(p.name) + '</b><span>' + esc(p.tag) + '</span></span>' +
        '<span class="pitem__d">' + esc(p.note || (p.custom ? '你自己加的地点' : '')) + '</span>' +
        (p.custom ? '<span class="pitem__own">自己加的 · <a href="#/place/' + p.id + '">编辑</a></span>' : '') + '</span>' +
        '<span class="pitem__m">' + E.dur(p.dur) + ' · ' + (p.cost ? money(p.cost) : '免费') + ' · ' + (p.indoor ? '室内' : '室外') + '</span>' +
        '<button class="pitem__add" type="button" data-add="' + p.id + '" aria-pressed="' + on + '" aria-label="' + (on ? '移出 ' : '加入 ') + esc(p.name) + '">' +
        '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M7 2v10M2 7h10"/></svg></button>' +
        '</div>';
    }).join('');

    return '<div class="view">' +
      '<div class="crumb"><a href="#/plan">挑地点</a><span>/</span>' + esc(a.name) + '</div>' +
      '<div class="hero-img"><img src="' + esc(a.img) + '" alt="' + esc(a.title) + '">' +
      '<div class="hero-img__cap"><span>' + list.length + ' 个地点</span><span>' + esc(a.best) + '</span></div></div>' +
      '<div class="stats">' +
      '<div><b>' + list.length + '</b><span>个地点在这一片</span></div>' +
      '<div><b>' + Math.round(list.reduce(function (n, p) { return n + p.dur; }, 0) / 60) + ' 小时</b><span>走完全部要的时间</span></div>' +
      '<div><b>' + chosen + '</b><span>已经选进计划</span></div>' +
      '</div>' +
      '<div class="pagehead" style="margin:18px 0 6px"><div class="pagehead__t"><h1>' + esc(a.title) + '</h1>' +
      '<p>' + esc(a.desc) + '</p></div>' +
      '<div class="pagehead__acts"><button class="btn btn--ghost btn--sm" data-act="new-place" data-v="' + id + '">在这一片加地点</button></div></div>' +
      '<div class="plist">' + items + '</div>' +
      '<div class="bar-actions"><div><b>' + chosen + '</b> <span>个已选 · ' + esc(a.name) + '</span></div>' +
      '<div class="bar-actions__acts">' +
      '<button class="btn btn--ghost btn--sm" data-act="area-all" data-v="' + id + '">全选这一片</button>' +
      '<a class="btn btn--primary btn--sm" href="#/trip">排时间 →</a></div></div>' +
      '</div>';
  }

  /* ---------------- 地点编辑 ---------------- */
  function viewPlace(arg) {
    var id = String(arg || '');
    var preArea = '';
    if (id.indexOf('?') >= 0) {
      var q = id.split('?')[1] || '';
      var m = q.match(/(?:^|&)a=([a-z]+)/);
      if (m) preArea = m[1];
      id = id.split('?')[0];
    }
    if (id === 'new') id = '';
    var p = id ? S.place(id) : null;
    var isNew = !p;
    if (id && !p) return viewPlan();
    var areaOpts = D.AREAS.map(function (a) {
      var on = (p && p.area === a.id) || (!p && preArea === a.id);
      return '<option value="' + a.id + '"' + (on ? ' selected' : '') + '>' + esc(a.name) + '</option>';
    }).join('');
    var durOpts = [30, 45, 60, 90, 120, 150, 180, 240].map(function (m) {
      return '<option value="' + m + '"' + ((p ? p.dur : 60) === m ? ' selected' : '') + '>' + E.dur(m) + '</option>';
    }).join('');

    return '<div class="view">' +
      '<div class="crumb"><a href="#/plan">挑地点</a><span>/</span>' + (isNew ? '添加地点' : '修改地点') + '</div>' +
      '<div class="pagehead"><div class="pagehead__t"><h1>' + (isNew ? '添加地点' : esc(p.name)) + '</h1>' +
      '<p>不在那 ' + allPlaces().length + ' 个里的地方也能排：填清楚在哪一片、大概玩多久、门票多少，它就会照着算。</p></div>' +
      '<div class="pagehead__acts"><a class="btn btn--ghost btn--sm" href="#/plan">取消</a></div></div>' +
      '<div class="card card--pad"><form id="placeForm" class="formgrid">' +
      '<label class="field field--wide"><span>名字</span><input class="input" name="name" required maxlength="24" value="' + esc(p ? p.name : '') + '" placeholder="比如：后宅菜市场"></label>' +
      '<label class="field"><span>在哪一片</span><select class="input" name="area">' + areaOpts + '</select></label>' +
      '<label class="field"><span>类型</span><input class="input" name="tag" maxlength="6" value="' + esc(p ? p.tag : '自定') + '" placeholder="小吃 / 海边 / 展馆"></label>' +
      '<label class="field"><span>大概玩多久</span><select class="input" name="dur">' + durOpts + '</select></label>' +
      '<label class="field"><span>门票 / 人均</span><input class="input" name="cost" type="number" min="0" max="2000" step="1" value="' + (p ? p.cost : 0) + '"></label>' +
      '<label class="field field--check"><span><input type="checkbox" name="indoor"' + (p && p.indoor ? ' checked' : '') + '> 室内（下雨也能去）</span></label>' +
      '<label class="field field--check"><span><input type="checkbox" name="food"' + (p && p.food ? ' checked' : '') + '> 这是吃饭的地方</span></label>' +
      '<label class="field field--wide"><span>说明（可不填）</span><input class="input" name="note" maxlength="80" value="' + esc(p ? p.note : '') + '" placeholder="几点关门、怎么去、要排队吗"></label>' +
      '<div class="formgrid__acts">' +
      '<button class="btn btn--primary btn--sm" type="submit">' + (isNew ? '加入行程' : '保存') + '</button>' +
      (isNew ? '' : '<button class="btn btn--ghost btn--sm" type="button" data-act="del-place" data-v="' + p.id + '">删除地点</button>') +
      '</div></form></div>' +
      '<p class="mono-sm" style="margin-top:12px">想带到别的设备上，用「设置 → 导出备份」。</p>' +
      '</div>';
  }

  /* ---------------- 行程页 ---------------- */
  function viewTrip(readOnly) {
    var plan = planFor();
    if (!plan) {
      return '<div class="view"><div class="pagehead"><div class="pagehead__t"><h1>还没有行程</h1>' +
        '<p>先去挑几个地点，凑够三个就能排出一天。</p></div></div>' +
        '<div class="empty"><b>空行程</b><p>选 3 个同片区的地点，行迹会把时间、车程和花费一起算好。</p>' +
        '<a class="btn btn--primary btn--sm" href="#/plan">去挑地点</a></div></div>';
    }

    var bind = E.binding(plan);
    var pctUsed = Math.min(100, Math.round(plan.per / plan.budget * 100));
    var over = plan.per > plan.budget;
    var t = tripNow();

    var checks = plan.checks.map(function (c) {
      return '<div class="check' + (c.ok ? '' : ' bad') + '"><i class="check__dot"></i>' +
        '<div><b>' + esc(c.label) + '</b><p>' + esc(c.detail) + '</p></div>' +
        '<em>' + (c.ok ? '通过' : '注意') + '</em></div>';
    }).join('');

    var vis = (readOnly && SHARE) ? (SHARE.share || {}) : {};
    var can = {
      money: vis.money !== false,
      people: vis.people !== false,
      checks: vis.checks !== false,
      notes: vis.notes !== false
    };
    var subText = readOnly
      ? (plan.days[0] ? plan.days[0].date + ' ' + plan.days[0].week : '') +
        (plan.days[1] ? ' 至 ' + plan.days[1].date + ' ' + plan.days[1].week : '') +
        (can.people ? ' · ' + plan.people + ' 人' : '') + ' · ' + plan.picks.length + ' 个地点'
      : plan.sub + ' · ' + plan.picks.length + ' 个地点';

    var days = plan.days.map(function (d, i) {
      var spots = d.rows.filter(function (r) { return r.type === 'spot'; }).length;
      // 只读链接没有「打开当天」的入口，所以把地点名直接列出来，否则收件人只看得到汇总
      var names = d.rows.filter(function (r) { return r.type === 'spot'; }).map(function (r) { return r.name; });
      var nameLine = readOnly && names.length
        ? '<span class="drow__names">' + esc(names.slice(0, 3).join('、')) + (names.length > 3 ? ' 等 ' + names.length + ' 个' : '') + '</span>'
        : '';
      var tag = readOnly ? 'div' : 'a';
      var hrefAttr = readOnly ? '' : ' href="#/day/' + d.id + '"';
      return '<' + tag + ' class="drow' + (readOnly ? ' drow--ro' : '') + '"' + hrefAttr + '>' +
        '<span class="drow__d">D' + (i + 1) + '</span>' +
        '<span class="drow__b"><b>' + esc(d.name) + '</b><span>' + esc(d.date) + ' ' + esc(d.week) + ' · ' +
        (d.rows.length ? esc(d.rows[0].t) : '--:--') + ' 出发 · ' + spots + ' 个地点' + (d.stay ? ' · 岛上过夜' : '') + '</span>' + nameLine + '</span>' +
        (can.money ? '<span class="drow__m">' + money(d.cost + d.stay) + '<span>当天人均</span></span>' : '') +
        (readOnly ? '' : '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>') +
        '</' + tag + '>';
    }).join('');

    var swap = (!readOnly && plan.days.length > 1) ? (function () {
      var cols = plan.days.map(function (d, i) {
        var chips = d.rows.filter(function (r) { return r.type === 'spot'; }).map(function (r) {
          return '<div class="dchip" draggable="true" data-place="' + esc(r.id) + '">' +
            '<span class="dchip__n">' + esc(r.name) + '</span>' +
            '<button class="dchip__sw" type="button" data-act="swap-day" data-v="' + esc(r.id) +
            '" aria-label="把 ' + esc(r.name) + ' 换到另一天">⇄</button></div>';
        }).join('');
        return '<div class="dayswap__col" data-day="' + i + '">' +
          '<div class="dayswap__t"><b>D' + (i + 1) + '</b><span>' + esc(d.date) + ' ' + esc(d.week) + '</span></div>' +
          '<div class="dayswap__list">' + (chips || '<span class="dayswap__empty">把地点拖进来</span>') + '</div></div>';
      }).join('');
      return '<div class="dayswap"><div class="dayswap__h"><b>分天</b>' +
        '<span>拖到另一天，或点 ⇄。</span></div>' +
        '<div class="dayswap__cols">' + cols + '</div></div>';
    })() : '';

    var banner = '';
    if (readOnly && SHARE) {
      banner = '<div class="banner"><b>这是同伴分享给你的一份行程。</b>' +
        '<span>你可以先看一遍；想自己改，点「复制到我的行程」。</span>' +
        '<div class="banner__acts">' +
        '<button class="btn btn--primary btn--sm" data-act="adopt">复制到我的行程</button>' +
        '<a class="btn btn--ghost btn--sm" href="#/trips">去我的行程</a></div></div>';
    }

    var acts = readOnly ? '' :
      '<div class="pagehead__acts">' +
      '<a class="btn btn--ghost btn--sm" href="#/trips">退出</a>' +
      '<button class="btn btn--ghost btn--sm" data-act="del-trip" data-id="' + esc(t ? t.id : '') + '">删除</button>' +
      '<button class="btn btn--ghost btn--sm" data-act="edit-name">改名</button>' +
      '<button class="btn btn--ghost btn--sm" data-act="share">分享</button>' +
      '<a class="btn btn--ghost btn--sm" href="#/export">导出</a>' +
      '<button class="btn btn--ghost btn--sm" data-act="print">打印</button>' +
      '</div>';

    var controls = readOnly ? '' :
      '<div class="card card--pad tripctl">' +
      '<label class="field"><span>出发日期</span><input class="input" type="date" id="tripDate" value="' + esc(t ? t.date : plan.startISO) + '"></label>' +
      '<div class="field"><span>同行人数</span><div class="stepper">' +
      '<button type="button" data-act="people" data-v="-1" aria-label="减一个人">−</button><span>' + plan.people + '</span>' +
      '<button type="button" data-act="people" data-v="1" aria-label="加一个人">+</button></div></div>' +
      '<label class="field"><span>人均预算</span><input class="input" type="number" id="tripBudget" min="100" max="3000" step="50" value="' + plan.budget + '"></label>' +
      '<div class="tripctl__hint">改哪一项，时间、费用和末班车都会跟着重算。</div>' +
      '</div>';

    var printRows = plan.days.map(function (d, i) {
      var rows = d.rows.map(function (r) {
        return '<div class="prow"><span>' + esc(r.t) + '</span><b>' +
          esc(r.type === 'transit' ? r.label : r.name) + '</b><span>' +
          E.dur(r.dur) + (r.cost ? ' · ' + money(r.cost) : ' · 免费') + '</span></div>';
      }).join('');
      return '<div class="pday"><h3>D' + (i + 1) + ' ' + esc(d.name) + '<em>' + esc(d.date) + ' ' + esc(d.week) + '</em></h3>' + rows + '</div>';
    }).join('');

    return '<div class="view">' +
      banner +
      '<div class="pagehead"><div class="pagehead__t"><h1 id="tripName">' + esc(tripTitle(plan)) + '</h1>' +
      '<p>' + esc(subText) + (t && t.ai ? ' · AI 规划，可继续改' : '') + '</p></div>' + acts + '</div>' +
      '<div class="namerow" id="nameRow" hidden><input class="input" id="nameInput" maxlength="40" value="' + esc(t ? t.name : '') + '" placeholder="给这份行程起个名字">' +
      '<button class="btn btn--primary btn--sm" data-act="save-name">保存</button>' +
      '<button class="btn btn--ghost btn--sm" data-act="cancel-name">取消</button></div>' +
      controls +

      (can.money ? '<div class="card triph">' +
      '<div class="triph__img">' + (function () {
        var im = (plan.days[0].rows.filter(function (r) { return r.type === 'spot'; })[0] || {}).img || plan.cover || '';
        return im ? '<img src="' + esc(im) + '" alt="">' : '<span class="triph__noimg">' + esc(plan.days[0].name) + '</span>';
      })() + '</div>' +
      '<div class="triph__b">' +
      '<div class="row-between"><span class="mono-sm">人均花费</span><span class="mono-sm">预算 ' + money(plan.budget) + '</span></div>' +
      '<div class="money"><span class="money__per">' + money(plan.per) + '</span>' +
      '<span class="money__r"><span>余 ' + money(Math.max(0, plan.remain)) + '</span><b>' + plan.people + ' 人合计 ' + money(plan.total) + '</b></span></div>' +
      '<div class="progress"><i class="' + (over ? 'over' : '') + '" style="width:' + pctUsed + '%"></i></div>' +
      '<div class="progress-meta"><span>已用 ' + pctUsed + '%</span><span>' + plan.picks.length + ' 个地点 · ' + plan.days.length + ' 天</span></div>' +
      '</div></div>' : '') +

      (can.checks ? '<div class="card card--pad" style="margin-top:14px">' +
      '<div class="row-between" style="margin-bottom:4px"><b style="font-size:13px">出发前的检查</b>' +
      '<span class="mono-sm">' + plan.checks.filter(function (c) { return c.ok; }).length + ' 项通过' +
      (plan.checks.some(function (c) { return !c.ok; }) ? ' · ' + plan.checks.filter(function (c) { return !c.ok; }).length + ' 项要注意' : '') + '</span></div>' +
      '<div class="checks">' + checks + '</div></div>' : '') +

      (swap ? '<div class="card card--pad" style="margin-top:14px">' + swap + '</div>' : '') +
      '<div class="row-between" style="margin:22px 0 6px"><h2 style="font-size:15px;font-weight:500">行程</h2>' +
      '<span class="mono-sm">' + plan.days.length + ' 天 · ' + plan.days.reduce(function (n, d) { return n + d.rows.filter(function (r) { return r.type === 'spot'; }).length; }, 0) + ' 个地点</span></div>' +
      '<div class="days">' + days + '</div>' +
      (can.checks ? '<p class="mono-sm" style="margin-top:14px">' + esc(bind.text) + '。改一个地点，受影响的那天会重新算一遍。</p>' : '') +
      '<div class="printonly">' + printRows +
      '<p class="pfoot">人均 ' + money(plan.per) + ' · ' + plan.people + ' 人合计 ' + money(plan.total) +
      ' · ' + esc(bind.text) + '</p></div>' +
      '</div>';
  }

  /* 某点位当前落在第几天 */
  function dayIndexOf(plan, placeId) {
    for (var i = 0; i < plan.days.length; i++) {
      var hit = plan.days[i].rows.some(function (r) { return r.type === 'spot' && r.id === placeId; });
      if (hit) return i;
    }
    return -1;
  }

  function moveToDay(placeId, day) {
    var plan = S.plan();
    if (!plan || day < 0 || day === dayIndexOf(plan, placeId)) return;
    stageEdit(placeId, { day: day });
  }

  /* 正在编辑的是哪一段（单日页的调整面板） */
  var editingRow = '';
  function editPanel(r) {
    var ov = S.override(r.id);
    var opts = [30, 45, 60, 90, 120, 150, 180].map(function (m) {
      return '<option value="' + m + '"' + (r.dur === m ? ' selected' : '') + '>' + E.dur(m) + '</option>';
    }).join('');
    return '<div class="editbar" data-edit-for="' + r.id + '">' +
      '<label class="field"><span>我几点到</span><input class="input" type="time" data-set="start" data-id="' + r.id + '" value="' + esc(ov.start || r.t) + '"></label>' +
      '<label class="field"><span>待多久</span><select class="input" data-set="dur" data-id="' + r.id + '">' + opts + '</select></label>' +
      '<label class="field"><span>门票 / 人均</span><input class="input" type="number" min="0" max="2000" step="5" data-set="cost" data-id="' + r.id + '" value="' + r.cost + '"></label>' +
      '<div class="editbar__acts">' +
      '<button class="btn btn--ghost btn--sm" data-act="up" data-v="' + r.id + '">上移</button>' +
      '<button class="btn btn--ghost btn--sm" data-act="down" data-v="' + r.id + '">下移</button>' +
      '<button class="btn btn--ghost btn--sm" data-act="reset-row" data-v="' + r.id + '">恢复默认</button>' +
      '<button class="btn btn--ghost btn--sm" data-act="edit-row" data-v="">收起</button>' +
      '</div></div>';
  }

  /* ---------------- 单日 ---------------- */
  function viewDay(dayId) {
    var plan = planFor();
    if (!plan) return viewTrip();
    var idx = plan.days.findIndex(function (d) { return d.id === dayId; });
    if (idx < 0) return viewTrip();
    var d = plan.days[idx];

    var rows = d.rows.map(function (r) {
      if (r.type === 'transit') {
        return '<div class="tl2__row tl2__row--move"><div class="tl2__t">' + esc(r.t) + '</div><i class="tl2__dot"></i>' +
          '<div class="tl2__b"><div class="tl2__n"><b>' + esc(r.label) + '</b><span>' + E.dur(r.dur) + ' · ' + money(r.cost) + '</span></div>' +
          '<div class="tl2__d">' + esc(r.note) + '</div></div></div>';
      }
      var place = S.place(r.id);
      var evi = (place && place.evi || []).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('');
      var open = editingRow === r.id;
      return '<div class="tl2__row tl2__row--spot' + (r.late ? ' tl2__row--late' : '') + '">' +
        '<div class="tl2__t">' + esc(r.t) + '</div><i class="tl2__dot"></i>' +
        '<div class="tl2__b"><div class="tl2__n"><b>' + esc(r.name) + '</b><span>' + E.dur(r.dur) + ' · ' + (r.cost ? money(r.cost) : '免费') +
        ' · ' + (r.indoor ? '室内' : '室外') + (r.adjusted ? ' · 已调整' : '') + '</span></div>' +
        '<div class="tl2__d">' + esc(r.note) + '</div>' +
        (r.late ? '<div class="tl2__warn">你指定的时间早于路上能到的时间，这段按实际到达算。</div>' : '') +
        (evi ? '<div class="tl2__e">' + evi + '</div>' : '') +
        '</div>' +
        '<span class="tl2__x">' +
        '<button type="button" data-act="edit-row" data-v="' + (open ? '' : r.id) + '">' + (open ? '收起' : '调整') + '</button>' +
        '<button type="button" data-remove="' + r.id + '">移出</button></span>' +
        (open ? editPanel(r) : '') +
        '</div>';
    }).join('');

    var lines = E.budgetLines(plan, d.id);
    var dayTotal = d.cost + d.stay;
    var dayLines = lines.filter(function (l) { return l.value > 0; }).map(function (l) {
      return '<div class="rline"><span>' + esc(l.name) + ' <em>' + esc(l.hint) + '</em></span><b>' + money(l.value) + '</b></div>';
    }).join('');
    var rail = '<div class="day2__rail">' +
      '<div class="rbox"><span class="rbox__k">当天人均</span>' +
      '<div class="rbox__n">' + money(dayTotal) + '<small> / 人</small></div>' +
      '<p>' + (d.rows.length ? esc(d.rows[0].t) + ' 出门，最后一站 ' + esc(d.rows[d.rows.length - 1].t) : '') + '</p></div>' +
      '<div class="rbox"><span class="rbox__k">钱花在哪</span><div style="margin-top:8px">' + dayLines + '</div></div>' +
      '</div>';

    var lateWarn = d.endMin > 21 * 60 + 30
      ? '<div class="tip" style="margin-bottom:12px"><i class="tip__i">!</i><div><b>这一天排到 ' + E.fromMin(d.endMin) + '。</b>' +
        '末班车 22:10，留出回校的时间；嫌赶就把某个地点缩短、或者移出。</div></div>'
      : '';

    return '<div class="view">' +
      '<div class="crumb"><a href="#/plan">挑地点</a><span>/</span><a href="#/trip">' + esc(tripTitle(plan)) + '</a><span>/</span>D' + (idx + 1) + '</div>' +
      '<div class="pagehead"><div class="pagehead__t"><h1>D' + (idx + 1) + ' ' + esc(d.name) + '</h1>' +
      '<p>' + esc(d.date) + ' ' + esc(d.week) + ' · ' + (d.rows.length ? esc(d.rows[0].t) : '--:--') + ' 出发 · 当天人均 ' + money(d.cost + d.stay) + '</p></div>' +
      '<div class="pagehead__acts"><a class="btn btn--ghost btn--sm" href="#/trip">← 回行程</a>' +
      '<a class="btn btn--ghost btn--sm" href="#/plan">+ 加地点</a></div></div>' +
      lateWarn +
      '<div class="day2"><div class="card card--pad"><div class="tl2">' + rows + '</div>' +
      '<p class="mono-sm" style="margin-top:10px">地点之间留 15 分钟缓冲，下车后留 10 分钟找路。' +
      (d.stay ? '这一晚住岛上，按 ' + money(d.stay) + ' 计。' : '') + '</p></div>' +
      rail + '</div>' +
      '</div>';
  }

  /* ---------------- 预算 ---------------- */
  function viewBudget() {
    var plan = planFor();
    if (!plan) return viewTrip();
    var lines = E.budgetLines(plan);
    var total = plan.per || 1;
    var bars = lines.map(function (l) {
      var share = Math.round(l.value / total * 100);
      return '<div class="bl__row"><span>' + esc(l.name) + '</span>' +
        '<span class="bl__bar"><i style="width:' + (l.value / total * 100).toFixed(1) + '%"></i></span>' +
        '<span class="bl__v">' + money(l.value) + ' <em>' + share + '%</em></span></div>';
    }).join('');

    var dayBars = plan.days.map(function (d, i) {
      var v = d.cost + d.stay;
      return '<div class="bl__row"><span>D' + (i + 1) + ' ' + esc(d.name) + '</span>' +
        '<span class="bl__bar"><i style="width:' + (v / total * 100).toFixed(1) + '%"></i></span>' +
        '<span class="bl__v">' + money(v) + ' <em>' + Math.round(v / total * 100) + '%</em></span></div>';
    }).join('');

    return '<div class="view">' +
      '<div class="crumb"><a href="#/trip">' + esc(tripTitle(plan)) + '</a><span>/</span>预算</div>' +
      '<div class="pagehead"><div class="pagehead__t"><h1>钱花在哪</h1>' +
      '<p>按一个人算。人数和预算改了，下面的数字立刻跟着变。</p></div></div>' +
      '<div class="card card--pad">' +
      '<div class="money"><span class="money__per">' + money(plan.per) + '<small>/ 人</small></span>' +
      '<span class="money__r"><span>预算 ' + money(plan.budget) + '</span><b>' + (plan.per <= plan.budget ? '还剩 ' + money(plan.budget - plan.per) : '超了 ' + money(plan.per - plan.budget)) + '</b></span></div>' +
      '<div class="bl" style="margin-top:18px">' + bars + '</div>' +
      '<p class="mono-sm" style="margin-top:12px">横条是这一项在人均花费里占的份额，不是预算占比。</p>' +      '<hr class="hr">' +
      '<div class="dl"><div><b>' + plan.people + ' 人</b>同行人数</div><div><b>' + money(plan.total) + '</b>合计要带</div>' +
      '<div><b>' + money(plan.budget * plan.people) + '</b>总预算</div></div>' +
      '</div>' +
      '<div class="card card--pad" style="margin-top:14px">' +
      '<div class="row-between" style="margin-bottom:12px"><b style="font-size:13px">每天的花费</b><span class="mono-sm">每天单独算</span></div>' +
      '<div class="bl">' + dayBars + '</div>' +
      '</div>' +
      '<div class="card card--pad" style="margin-top:14px">' +
      '<div class="row-between"><div class="field" style="flex:0 0 220px"><label for="bud">人均预算</label>' +
      '<input class="input" id="bud" type="number" min="100" max="3000" step="50" value="' + plan.budget + '"></div>' +
      '<div class="field" style="flex:0 0 auto"><label>人数</label><div class="stepper">' +
      '<button type="button" data-act="people" data-v="-1" aria-label="减一个人">−</button><span>' + plan.people + '</span>' +
      '<button type="button" data-act="people" data-v="1" aria-label="加一个人">+</button></div></div></div>' +
      '<p class="mono-sm" style="margin-top:10px">车费按单人公交算，不含打车；过夜按岛上 55 元一晚。</p>' +
      '</div></div>';
  }

  /* ---------------- 导出 ---------------- */
  function viewExport() {
    var plan = planFor();
    if (!plan) return viewTrip();
    var text = E.textPlan(plan);
    var link = S.shareUrl();

    return '<div class="view">' +
      '<div class="crumb"><a href="#/trip">' + esc(tripTitle(plan)) + '</a><span>/</span>导出</div>' +
      (draftOn() ? '<div class="banner banner--warn"><span>有 ' + draftCount() + ' 处调整还没应用。下面这版已经带上它们。</span>' +
        '<span class="banner__acts"><button class="btn btn--primary btn--sm" data-act="draft-apply">应用调整</button></span></div>' : '') +
      '<div class="pagehead"><div class="pagehead__t"><h1>发给同伴</h1>' +
      '<p>选一种形式：长图适合发群，日历能进手机提醒，链接方便对方直接看。</p></div>' +
      '<div class="pagehead__acts"><button class="btn btn--ghost btn--sm" data-act="print">打印这份</button></div></div>' +
      (SHARE ? '' : shareVisCard()) +
      '<div class="tabs" role="tablist" aria-label="导出格式">' +
      '<button role="tab" aria-selected="true" data-tab="img">长图</button>' +
      '<button role="tab" aria-selected="false" data-tab="txt">纯文本</button>' +
      '<button role="tab" aria-selected="false" data-tab="ics">日历</button>' +
      '<button role="tab" aria-selected="false" data-tab="link">链接</button></div>' +
      '<div class="export">' +
      '<div class="export__prev"><canvas id="expCanvas" width="900" height="1350" aria-label="行程长图预览"></canvas></div>' +
      '<div class="export__b" id="expPanel"></div>' +
      '</div></div>' +
      '<textarea id="expText" class="sr-only" aria-hidden="true">' + esc(text) + '</textarea>' +
      '<textarea id="shareText" class="sr-only" aria-hidden="true">' + esc(link) + '</textarea>';
  }

  /* 分享可见性：只影响只读链接 */
  function shareVisCard() {
    var t = tripNow();
    if (!t) return '';
    var vis = S.shareVis(t);
    function one(key, label) {
      return '<label class="switch"><input type="checkbox" data-vis="' + key + '"' +
        (vis[key] ? ' checked' : '') +
        '><span class="switch__track"><i></i></span><span class="switch__t">' + label + '</span></label>';
    }
    return '<div class="card card--pad viscard">' +
      '<div class="viscard__h"><b>分享链接里显示什么</b><span class="mono-sm">只影响链接；长图和日历始终是完整的。</span></div>' +
      '<div class="visrow">' + one('money', '花销') + one('people', '同行人数') +
      one('checks', '出发前检查') + one('notes', '地点说明') + '</div></div>';
  }

  /* ---------------- 我的行程 ---------------- */
  function viewTrips() {
    var list = S.trips();
    var cur = tripNow();
    var body;
    if (!list.length) {
      body = '<div class="empty"><b>还没有行程</b><p>新建行程，开始挑地点。</p></div>';
    } else {
      body = '<div class="trips">' + list.map(function (t) {
        var p = E.schedule(t.picks, { people: t.people, budget: t.budget, date: t.date, overrides: t.overrides, resolve: S.place });
        var img = p ? (p.days[0].rows.filter(function (r) { return r.type === 'spot'; })[0] || {}).img : '';
        var isCur = cur && cur.id === t.id;
        return '<div class="tcard' + (isCur ? ' tcard--cur' : '') + '">' +
          '<span class="tcard__img">' + (img ? '<img src="' + esc(img) + '" alt="">' : '') + '</span>' +
          '<span class="tcard__b"><b>' + esc(t.name || (p ? p.title : '空行程')) + '</b>' +
          '<span>' + esc(t.date) + ' · ' + t.people + ' 人 · ' + t.picks.length + ' 个地点' +
          (p ? ' · 人均 ' + money(p.per) : '') + (isCur ? ' · 正在编辑' : '') + '</span></span>' +
          '<span class="tcard__acts">' +
          '<a class="btn btn--ghost btn--sm" href="#/trip" data-act="open-trip" data-v="' + t.id + '">打开</a>' +
          '<button class="btn btn--ghost btn--sm" data-act="dup-trip" data-v="' + t.id + '">复制</button>' +
          '<button class="tcard__x" data-act="del-trip" data-v="' + t.id + '" aria-label="删除">删除</button>' +
          '</span></div>';
      }).join('') + '</div>';
    }

    return '<div class="view"><div class="pagehead"><div class="pagehead__t"><h1>我的行程</h1>' +
      '<p>每一份都是独立的：自己的日期、人数、预算和地点清单。随时可以复制一份改着试。</p></div>' +
      '<div class="pagehead__acts"><a class="btn btn--ghost btn--sm" href="#/me">备份</a></div></div>' +
      '<div class="card card--pad newtrip">' +
      '<div class="row-between" style="margin-bottom:10px"><b style="font-size:13px">新建行程</b><span class="mono-sm">建好以后也能改</span></div>' +
      '<form id="newTripForm" class="tripform">' +
      '<label class="field"><span>名称（可不填）</span><input class="input" name="name" maxlength="40" placeholder="周末两日"></label>' +
      '<label class="field"><span>出发日期</span><input class="input" type="date" name="date" value="' + today() + '"></label>' +
      '<label class="field"><span>人数</span><input class="input" type="number" name="people" min="1" max="8" value="2"></label>' +
      '<label class="field"><span>人均预算</span><input class="input" type="number" name="budget" min="100" max="3000" step="50" value="400"></label>' +
      '<button class="btn btn--primary btn--sm" type="submit">建一份空行程</button>' +
      '</form></div>' + body + '</div>';
  }

  /* ---------------- 我的 ---------------- */
  function viewMe() {
    var t = tripNow();
    var tripsN = S.trips().length;
    var customN = Object.keys(S.state.custom || {}).length;
    var ok = S.storageOK();
    return '<div class="view"><div class="pagehead"><div class="pagehead__t"><h1>设置</h1>' +
      '<p>行程默认存在这台设备上，打开就能接着排。要换设备，先导出一份备份。</p></div></div>' +
      (ok ? '' : '<div class="banner banner--warn"><b>这个浏览器存不了数据。</b><span>可能是无痕模式或存储已满。调整只在当前这一页有效，建议先导出备份。</span></div>') +
      '<div class="card card--pad"><div class="dl">' +
      '<div><b>' + tripsN + ' 份</b>行程</div>' +
      '<div><b>' + (t ? t.picks.length : 0) + ' 个</b>已选地点</div>' +
      '<div><b>' + customN + ' 个</b>你自己加的地点</div>' +
      '<div><b>' + (t ? money(t.budget) : '—') + '</b>人均预算</div>' +
      '</div><hr class="hr">' +
      '<div class="row-between"><div class="field" style="flex:0 0 200px"><label for="bud2">人均预算</label>' +
      '<input class="input" id="bud2" type="number" min="100" max="3000" step="50" value="' + (t ? t.budget : 400) + '"></div>' +
      '<div class="field"><label>同行人数</label><div class="stepper">' +
      '<button type="button" data-act="people" data-v="-1" aria-label="减一个人">−</button><span>' + (t ? t.people : 2) + '</span>' +
      '<button type="button" data-act="people" data-v="1" aria-label="加一个人">+</button></div></div></div>' +
      '</div>' +
      '<div class="card card--pad" style="margin-top:14px">' +
      '<b style="font-size:13px">备份与迁移</b>' +
      '<p style="font-size:12.5px;color:var(--ink-3);margin-top:6px">导出成一个文件，换设备时再导入。行程和你自己加的地点都在里面。</p>' +
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">' +
      '<button class="btn btn--ghost btn--sm" data-act="export-json">导出备份</button>' +
      '<label class="btn btn--ghost btn--sm" style="cursor:pointer">导入备份<input type="file" id="importFile" accept="application/json,.json" hidden></label>' +
      '<button class="btn btn--ghost btn--sm" data-act="reset">清空全部数据</button>' +
      '</div></div>' +
      '<div class="card card--pad" style="margin-top:14px">' +
      '<b style="font-size:13px">行程存在哪儿</b>' +
      '<p style="font-size:12.5px;color:var(--ink-3);margin-top:6px">行程、地点和预算都保存在这台设备的浏览器里，所以不用注册也能用。清理浏览器数据会一并删掉，重要的行程记得先导出备份。</p>' +
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">' +
      '<a class="btn btn--ghost btn--sm" href="privacy.html">隐私说明</a>' +
      '<a class="btn btn--ghost btn--sm" href="terms.html">使用说明</a>' +
      '<a class="btn btn--ghost btn--sm" href="index.html">回到首页</a>' +
      '</div></div></div>';
  }

  /* ---------------- 长图 ---------------- */
  function drawExport(plan) {
    var cv = document.getElementById('expCanvas');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    var W = cv.width, H = cv.height, P = 64, CW = W - P * 2;
    var INK = '#14181A', SOFT = '#5A6367', DIM = '#707A7E', LINE = 'rgba(20,24,26,.12)';
    function font(weight, size, family) { return weight + ' ' + size + 'px ' + family; }
    function mono(w, s) { return font(w, s, '"SF Mono", ui-monospace, Menlo, Consolas, "PingFang SC", "Microsoft YaHei", monospace'); }
    function disp(s) { return font(600, s, '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif'); }
    function body(s) { return font(400, s, '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif'); }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, W, 10);

    ctx.fillStyle = SOFT;
    ctx.font = mono(400, 20);
    ctx.fillText('行迹 · 汕大版', P, P + 18);
    var stamp = plan.days[0].date + (plan.days[1] ? ' — ' + plan.days[1].date : '') + ' · ' + plan.people + ' 人';
    ctx.fillText(stamp, W - P - ctx.measureText(stamp).width, P + 18);

    var parts = (tripNow() && tripNow().name ? tripNow().name : plan.title).split(' · ');
    var size = 66, lines = [], buf = '';
    function fit(txt, sz) {
      ctx.font = disp(sz);
      while (ctx.measureText(txt).width > CW && sz > 30) { sz -= 2; ctx.font = disp(sz); }
      return sz;
    }
    parts.forEach(function (seg) {
      var next = buf ? buf + ' · ' + seg : seg;
      ctx.font = disp(size);
      if (buf && ctx.measureText(next).width > CW) { lines.push(buf); buf = seg; }
      else buf = next;
    });
    if (buf) lines.push(buf);
    size = fit(lines[0] || '', size);
    lines.forEach(function (t) { size = Math.min(size, fit(t, size)); });

    var ty = P + 104;
    ctx.fillStyle = INK;
    lines.forEach(function (t, i) {
      ctx.font = disp(size);
      ctx.fillText(t, P, ty + i * (size * 1.06));
    });
    ty += (lines.length - 1) * size * 1.06 + 34;

    ctx.fillStyle = SOFT;
    ctx.font = mono(400, 22);
    ctx.fillText(plan.sub, P, ty + 8);
    ty += 48;

    ctx.strokeStyle = LINE;
    ctx.beginPath(); ctx.moveTo(P, ty); ctx.lineTo(W - P, ty); ctx.stroke();

    var units = 0;
    plan.days.forEach(function (d) { units += 1.7 + Math.min(d.rows.length, 8) + (d.rows.length > 8 ? 1 : 0); });
    var footTop = H - 196;
    var step = Math.max(28, Math.min(56, (footTop - ty - 26) / Math.max(units, 1)));

    var y = ty + 34;
    plan.days.forEach(function (d, di) {
      if (di > 0) y += step * 0.75;
      ctx.fillStyle = '#0B5132';
      ctx.font = mono(500, 22);
      ctx.fillText('D' + (di + 1), P, y);
      ctx.fillStyle = INK;
      ctx.font = disp(34);
      ctx.fillText(d.name, P + 56, y + 2);
      ctx.fillStyle = SOFT;
      ctx.font = mono(400, 20);
      var meta = d.date + ' ' + d.week + ' · 人均 ' + E.money(d.cost + d.stay);
      ctx.fillText(meta, W - P - ctx.measureText(meta).width, y);
      y += step * 0.9;

      d.rows.slice(0, 8).forEach(function (r) {
        var yy = y + step * 0.7;
        ctx.fillStyle = SOFT;
        ctx.font = mono(400, 20);
        ctx.fillText(r.t, P, yy);
        var name = r.type === 'transit' ? r.label : r.name;
        var nsz = 24;
        ctx.font = body(nsz);
        while (ctx.measureText(name).width > CW - 300 && nsz > 16) { nsz -= 1; ctx.font = body(nsz); }
        ctx.fillStyle = r.type === 'transit' ? DIM : INK;
        ctx.fillText(name, P + 92, yy);
        var right = E.dur(r.dur) + (r.cost ? ' · ' + E.money(r.cost) : ' · 免费');
        ctx.fillStyle = SOFT;
        ctx.font = mono(400, 18);
        ctx.fillText(right, W - P - ctx.measureText(right).width, yy);
        ctx.strokeStyle = 'rgba(20,24,26,.06)';
        ctx.beginPath(); ctx.moveTo(P, y + step); ctx.lineTo(W - P, y + step); ctx.stroke();
        y += step;
      });

      if (d.rows.length > 8) {
        ctx.fillStyle = DIM;
        ctx.font = mono(400, 18);
        ctx.fillText('还有 ' + (d.rows.length - 8) + ' 段没画进这张图', P + 92, y + step * 0.7);
        y += step;
      }
      y += step * 0.5;
    });

    var bind = E.binding(plan);
    ctx.strokeStyle = LINE;
    ctx.beginPath(); ctx.moveTo(P, footTop); ctx.lineTo(W - P, footTop); ctx.stroke();

    ctx.fillStyle = INK;
    ctx.font = mono(400, 52);
    ctx.fillText(E.money(plan.per), P, footTop + 64);
    var pw = ctx.measureText(E.money(plan.per)).width;
    ctx.fillStyle = SOFT;
    ctx.font = mono(400, 22);
    ctx.fillText('每人', P + pw + 14, footTop + 64);
    var right2 = plan.people + ' 人合计 ' + E.money(plan.total);
    ctx.fillText(right2, W - P - ctx.measureText(right2).width, footTop + 64);

    ctx.fillStyle = SOFT;
    ctx.font = mono(400, 18);
    ctx.fillText(bind.text, P, footTop + 104);

    ctx.fillStyle = DIM;
    ctx.font = mono(400, 16);
    ctx.fillText('数字按地点时长与票价累加', P, H - 40);
    var note = '行迹 · 票价与时长为估算';
    ctx.fillText(note, W - P - ctx.measureText(note).width, H - 40);
  }

  function exportPanel(tab) {
    var plan = planFor();
    var host = document.getElementById('expPanel');
    if (!host || !plan) return;
    var text = E.textPlan(plan);
    if (tab === 'img') {
      host.innerHTML = '<h3>长图</h3><p>2:3 竖版，存下来直接发群。地点多的时候，一张图最多排 8 段。</p>' +
        '<button class="btn btn--primary btn--sm" data-act="dl-png">下载图片</button>';
    } else if (tab === 'txt') {
      host.innerHTML = '<h3>纯文本</h3><p>粘到微信、备忘录都行，一行一段。</p>' +
        '<button class="btn btn--primary btn--sm" data-act="copy-text">复制全文</button>' +
        '<pre class="code">' + esc(text) + '</pre>';
    } else if (tab === 'ics') {
      host.innerHTML = '<h3>日历文件</h3><p>导进手机日历，每个地点一个提醒，时间就是排好的时间。</p>' +
        '<button class="btn btn--primary btn--sm" data-act="dl-ics">下载日历文件</button>' +
        '<pre class="code">' + esc(E.ics(plan).split('\r\n').slice(0, 14).join('\n')) + '\n…</pre>';
    } else {
      host.innerHTML = '<h3>只读链接</h3><p>整份行程（包括你自己加的地点）都写进网址里，对方打开就能看；想自己改，点一下就能复制成他的一份。</p>' +
        '<div class="linkbox"><input class="input" id="shareInput" readonly value="' + esc(S.shareUrl()) + '">' +
        '<button class="btn btn--primary btn--sm" data-act="copy-link">复制</button></div>' +
        (draftOn() ? '<p class="mono-sm" style="color:var(--alert-deep)">链接里还是应用调整之前的版本。要带上预览中的改动，先点上面「应用调整」。</p>' : '') +
        '<p class="mono-sm">链接会比较长。拿到的人都能看到这份行程，介意的话用长图或日历。</p>';
    }
  }

  /* ---------------- 渲染 ---------------- */
  function viewAiTrip(t) {
    var plan = t.ai;
    var checks = (plan.checks || []).map(function (c) {
      return '<li class="check ' + (c.ok ? '' : 'bad') + '"><span class="check__dot"></span>' +
        '<div><b>' + esc(c.label) + '</b><p>' + esc(c.detail) + '</p></div>' +
        '<em>' + (c.ok ? '通过' : '注意') + '</em></li>';
    }).join('');
    var days = (plan.days || []).map(function (d, di) {
      var rows = d.rows.map(function (r) {
        if (r.type === 'transit') {
          return '<li class="airow airow--transit"><span class="airow__t">' + esc(r.t) + '</span>' +
            '<span class="airow__n">' + esc(r.label) + ' <em>路上 ' + r.min + ' 分' + (r.line ? ' · ' + esc(r.line) : '') + '</em></span>' +
            '<span class="airow__x">¥' + r.cost + '</span></li>';
        }
        var ev = r.evidenceUrl
          ? '<a class="airow__src" href="' + esc(r.evidenceUrl) + '" target="_blank" rel="noopener">来源</a>'
          : '<span class="airow__src airow__src--none">' + (r.estimate ? '估算' : '内置') + '</span>';
        return '<li class="airow"><span class="airow__t">' + esc(r.t) + '</span>' +
          '<span class="airow__n"><b' + (r.wet ? ' class="wet"' : '') + '>' + esc(r.name) + '</b>' +
          '<em>' + r.min + ' 分 · ' + (r.cost ? '¥' + r.cost : '免费') + ' · ' + (r.indoor ? '室内' : '室外') + (r.food ? ' · 饭' : '') + '</em>' + ev +
          '</span><span class="airow__x">' + (r.cost ? '¥' + r.cost : '—') + '</span></li>';
      }).join('');
      var w = d.weather;
      return '<article class="aiday"><h3 style="--dc:var(--ink)"><span>D' + (di + 1) + '</span>' + esc(d.name) +
        '<em>' + esc(d.date) + ' ' + esc(d.week) + ' · ' + (w ? esc(w.text) + ' ' + w.low + '–' + w.high + '°' : '无天气数据') +
        ' · 收工 ' + esc(d.end) + ' · 人均 ¥' + d.cost + '</em></h3>' +
        (d.theme ? '<p class="aiday__theme">' + esc(d.theme) + '</p>' : '') +
        '<ol class="airows">' + rows + '</ol></article>';
    }).join('');
    return '<header class="pagehead"><div class="pagehead__t"><h1>' + esc(plan.title) + '</h1>' +
      '<p>' + esc(plan.summary || '') + ' · AI 规划 · ' + (plan.days || []).length + ' 天 · ' + plan.people + ' 人 · 人均 ¥' + plan.per + '</p></div>' +
      '<div class="pagehead__acts">' +
        '<button class="btn btn--ghost btn--sm" type="button" data-act="print">打印</button>' +
        '<a class="btn btn--ghost btn--sm" href="#/trips">已保存</a>' +
        '<button class="btn btn--primary btn--sm" type="button" data-act="del-trip" data-id="' + esc(t.id) + '">删除</button>' +
      '</div></header>' +
      '<section class="card ai__checks"><h3>出发前的检查</h3><ul class="checks">' + checks + '</ul></section>' +
      '<section class="ai__days">' + days + '</section>' +
      '<p class="tip">这份行程是 AI 按公开资料排的。要改时间、换地点，用「地点」重新排一份也行。</p>';
  }

  function viewPlan() {
    var trip = tripNow();
    var bar = trip && trip.picks && trip.picks.length
      ? '<a class="poi3__bar" href="#/trip">继续排 · ' + trip.picks.length + ' 个地点 · 人均 ¥' + S.plan().per + ' <span>去排时间 →</span></a>'
      : '';
    return '<div class="poi3">' +
      '<section class="poi3__col">' +
        '<header class="poi3__head">' +
          '<div class="poi3__title"><h1>搜地点</h1><p>地点来自高德，范围限定在潮汕。选片区，或直接搜名字。</p></div>' +
          bar +
          '<div class="poi3__tabs">' + poiTabsHTML() + '</div>' +
          '<div class="poi3__search"><input class="input" id="poiQ" type="search" autocomplete="off" placeholder="搜地点名字，比如：陈慈黉故居、龙湖古寨" value="' + esc(POI.q) + '">' +
          '<button class="btn btn--primary btn--sm" id="poiGo" type="button">搜索</button></div>' +
        '</header>' +
        '<div class="poi3__pane" id="poiPane"><div class="poi3__inner" id="poiInner">' +
          '<div id="poiList" class="poi3__list">' + poiListHTML() + '</div>' +
          '<div id="poiEnd" class="poi3__end-wrap">' + poiEndHTML() + '</div>' +
        '</div></div>' +
      '</section>' +
      '<aside class="poi3__side"><div id="poiMap" class="poi3__map"></div>' +
      '<div class="poi3__detail" id="poiDetail">' + poiDetailHTML() + '</div>' +
      '<button class="poi3__sheetclose" type="button" data-poi-close aria-label="收起">收起</button></aside>' +
    '</div>';
  }

var lastRoute = '';
  function render() {
    var r = params();
    // 分享链接换了（或第一次进来）：先重读，坏链接要能落到提示页
    if (r.name === 's' && location.hash !== lastShareHash) {
      lastShareHash = location.hash;
      var sx = S.readShare();
      SHARE = sx && !sx.broken ? sx : null;
    }
    var curT = S.current();
    if (DRAFT && (!curT || DRAFT.trip !== curT.id)) draftDrop();   // 换了一份行程才丢草稿
    if (r.name !== 'day') editingRow = null;                        // 离开单日页，收起没关的调整面板
    lastRoute = r.name;
    var plan = planFor();
    chrome(plan);

    if (r.name === 's') {
      view.innerHTML = SHARE ? viewTrip(true) : brokenShare();
    } else if (r.name === 'ai') {
    if (window.XJ && window.XJ.AI) { window.XJ.AI.mount(); chrome(plan); return; }
    view.innerHTML = '<div class="empty"><b>AI 规划没有加载</b><p>可能是离线或脚本被拦了。挑地点和改行程仍然可用。</p>' +
      '<p><a class="btn btn--primary btn--sm" href="#/plan">去挑地点</a></p></div>';
    return;
  } else if (r.name === 'plan') view.innerHTML = viewPlan();
    else if (r.name === 'area') view.innerHTML = viewArea(r.arg);
    else if (r.name === 'place') view.innerHTML = viewPlace(r.arg);
    else if (r.name === 'trip') {
      if (r.arg) {
        var wanted = S.findTrip(r.arg);
        if (wanted) S.open(wanted.id);
      }
      var cur = tripNow();
      view.innerHTML = viewTrip(false);
    }
    else if (r.name === 'day') view.innerHTML = viewDay(r.arg);
    else if (r.name === 'budget') view.innerHTML = viewBudget();
    else if (r.name === 'export') view.innerHTML = viewExport();
    else if (r.name === 'trips') view.innerHTML = viewTrips();
    else if (r.name === 'me') view.innerHTML = viewMe();
    else view.innerHTML = viewPlan();

    if (r.name === 'plan') poiBindPage();

    var __bar = draftBar();
    if (__bar) view.insertAdjacentHTML('beforeend', __bar);

    if (r.name === 'export' && plan) {
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { drawExport(plan); });
      } else {
        drawExport(plan);
      }
      exportPanel('img');
    }
    window.scrollTo(0, 0);
  }

  /* ---------------- 事件 ---------------- */
  /* 分享可见性开关 */
  document.addEventListener('change', function (e) {
    var cb = e.target.closest('[data-vis]');
    if (!cb) return;
    var key = cb.getAttribute('data-vis');
    var names = { money: '花销', people: '同行人数', checks: '出发前检查', notes: '地点说明' };
    S.setShareVis(key, cb.checked);
    var url = S.shareUrl();
    ['shareText', 'shareInput'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = url;           // 复制按钮读的是 shareInput，两处都要更新
    });
    toast('链接里' + (cb.checked ? '会显示' : '不显示') + '「' + (names[key] || key) + '」');
  });

  /* 分天拖拽：把点位拖到另一天 */
  var dragId = null;
  document.addEventListener('dragstart', function (e) {
    var chip = e.target.closest('.dchip');
    if (!chip) return;
    dragId = chip.getAttribute('data-place');
    chip.classList.add('is-drag');
    try {
      e.dataTransfer.setData('text/plain', dragId);
      e.dataTransfer.effectAllowed = 'move';
    } catch (err) { /* 老浏览器忽略 */ }
  });
  document.addEventListener('dragend', function () {
    dragId = null;
    Array.prototype.forEach.call(document.querySelectorAll('.dchip.is-drag'), function (c) { c.classList.remove('is-drag'); });
    Array.prototype.forEach.call(document.querySelectorAll('.dayswap__col.is-over'), function (c) { c.classList.remove('is-over'); });
  });
  document.addEventListener('dragover', function (e) {
    var col = e.target.closest('.dayswap__col');
    if (!col || !dragId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    col.classList.add('is-over');
  });
  document.addEventListener('dragleave', function (e) {
    var col = e.target.closest('.dayswap__col');
    if (col) col.classList.remove('is-over');
  });
  document.addEventListener('drop', function (e) {
    var col = e.target.closest('.dayswap__col');
    if (!col || !dragId) return;
    e.preventDefault();
    col.classList.remove('is-over');
    var day = Number(col.getAttribute('data-day'));
    var moving = dragId;
    dragId = null;
    moveToDay(moving, day);
  });

  document.addEventListener('click', function (e) {
    var add = e.target.closest('[data-add]');
    if (add) {
      var id = add.getAttribute('data-add');
      snapshot();
      var on = S.toggle(id);
      add.setAttribute('aria-pressed', on ? 'true' : 'false');
      toast(on ? '已加入行程' : '已从行程移除', true);
      var plan = S.plan();
      chrome(plan);
      var chosen = document.querySelector('.bar-actions b');
      if (chosen && params().name === 'area') {
        var areaId = params().arg;
        chosen.textContent = allPlaces().filter(function (p) { return p.area === areaId && S.has(p.id); }).length;
      }
      syncResume();
      return;
    }

    var rm = e.target.closest('[data-remove]');
    if (rm) {
      stageRemove(rm.getAttribute('data-remove'));
      return;
    }

    var fchip = e.target.closest('.fchip');
    if (fchip) {
      document.querySelectorAll('.fchip').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
      fchip.setAttribute('aria-pressed', 'true');
      filterChips(fchip.getAttribute('data-f'));
      return;
    }

    var tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      document.querySelectorAll('[data-tab]').forEach(function (b) { b.setAttribute('aria-selected', 'false'); });
      tabBtn.setAttribute('aria-selected', 'true');
      exportPanel(tabBtn.getAttribute('data-tab'));
      return;
    }

    var nav = e.target.closest('[data-go]');
    if (nav) { e.preventDefault(); go(nav.getAttribute('data-go')); return; }

    var act = e.target.closest('[data-act]');
    if (!act) return;
    var what = act.getAttribute('data-act');
    var v = act.getAttribute('data-v');

    if (what === 'share') {
      // 分享链接在导出页的「链接」页签；行程页的按钮先跳过去再切页签
      go('#/export');
      setTimeout(function () {
        var tab = document.querySelector('[data-tab="link"]');
        if (tab) tab.click();
      }, 120);
      return;
    }
    if (what === 'draft-apply') {
      if (!draftOn()) return;
      var n = draftCount();
      snapshot();
      S.commitDraft(DRAFT);
      if (DRAFT && DRAFT.order) S.setOrder(DRAFT.order);
      draftDrop();
      draftPersist();
      render();
      toast('已应用 ' + n + ' 处调整', true);
      return;
    }
    if (what === 'draft-drop') {
      if (!draftOn()) return;
      var dn = draftCount();
      draftDrop();
      render();
      toast('已放弃 ' + dn + ' 处调整');
      return;
    }
    if (what === 'undo') {
      if (undoSnap) { applySnapshot(undoSnap); undoSnap = null; toast('已撤销'); render(); }
    } else if (what === 'clear') {
      if (!S.picks().length) { toast('行程里还没有地点'); return; }
      snapshot(); S.clearPicks(); toast('已清空', true); go('#/plan'); render();
    } else if (what === 'area-all') {
      snapshot();
      S.addMany(allPlaces().filter(function (p) { return p.area === v; }).map(function (p) { return p.id; }));
      toast('这一片的地点在行程里了', true); render();
    } else if (what === 'share') {
      if (draftOn()) { toast('先把预览中的调整「应用」或「放弃」，再分享'); return; }
      var url = S.shareUrl();
      if (!url) { toast('还没有地点可以分享'); return; }
      if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(function () { toast('只读链接已复制'); }, function () { toast('复制失败，去导出页手动复制'); });
      } else {
        go('#/export'); exportPanel('link'); toast('去下面复制链接');
      }
    } else if (what === 'swap-day') {
      var pl = S.plan();
      if (!pl) return;
      var at = dayIndexOf(pl, v);
      if (at < 0) return;
      moveToDay(v, (at + 1) % pl.days.length);
    } else if (what === 'print') {
      if (draftOn()) return toast('先把预览中的改动「应用」或「放弃」，再打印');
      window.print();
    } else if (what === 'people') {
      snapshot();
      if (S.current()) S.setPeople(S.current().people + Number(v));
      render();
    } else if (what === 'edit-name') {
      var row = document.getElementById('nameRow');
      if (row) { row.hidden = false; var inp = document.getElementById('nameInput'); if (inp) { inp.focus(); inp.select(); } }
    } else if (what === 'cancel-name') {
      var row2 = document.getElementById('nameRow');
      if (row2) row2.hidden = true;
    } else if (what === 'save-name') {
      var inp2 = document.getElementById('nameInput');
      if (inp2 && S.current()) { snapshot(); S.rename(S.current().id, inp2.value); toast('名字已改', true); }
      render();
    } else if (what === 'open-trip') {
      S.open(v); go('#/trip'); render();
    } else if (what === 'dup-trip') {
      S.duplicate(v); toast('已复制一份'); go('#/trips'); render();
    } else if (what === 'poi-area') {
      POI.area = v || 'all';
      fetchPoi('');
    } else if (what === 'poi-search') {
      var q = (document.getElementById('poiQ').value || '').trim();
      if (!q && POI.area === 'all') { toast('选一个片区，或输入地点名'); return; }
      fetchPoi(q);
    } else if (what === 'poi-add') {
      var pi = Number(act.getAttribute('data-i'));
      var px = POI.list[pi];
      if (!px) return;
      var added = S.addPlace({ name: px.name, area: poiArea(px), tag: px.tag || '高德', dur: px.dur || 60, cost: px.cost || 0, indoor: !!px.indoor, food: !!px.food, note: px.address || '' });
      toast('已加入 ' + added.name, true); render();
    } else if (what === 'del-trip') {
      var tid = act.getAttribute('data-id') || v;
      if (!tid) return;
      if (!window.confirm('删除这份行程？删除后可以在提示条里撤销。')) return;
      snapshot(); S.removeTrip(tid); toast('已删除', true);
      if (/#\/(trip|day)\b/.test(location.hash)) go('#/trips');
      else render();
    } else if (what === 'adopt') {
      if (!SHARE) return;
      S.adoptShare(SHARE);
      SHARE = null;
      toast('已复制到你的行程里');
      go('#/trip'); render();
    } else if (what === 'reset') {
      if (!window.confirm('清空全部行程和地点？建议先导出备份。')) return;
      S.reset(); toast('已清空'); go('#/plan'); render();
    } else if (what === 'new-place') {
      go('#/place/new' + (v ? '?a=' + v : ''));
    } else if (what === 'del-place') {
      if (!window.confirm('删除地点？用到它的行程会一起移除。')) return;
      if (DRAFT) {
        if (DRAFT.ov) delete DRAFT.ov[v];
        if (DRAFT.rm) delete DRAFT.rm[v];
        if (DRAFT.order) DRAFT.order = DRAFT.order.filter(function (x) { return x !== v; });
        if (!draftOn()) draftDrop();
      }
      snapshot(); S.removePlace(v); toast('已删除', true); go('#/plan'); render();
    } else if (what === 'edit-row') {
      editingRow = v || '';
      render();
    } else if (what === 'up') {
      stageMove(v, -1);
    } else if (what === 'down') {
      stageMove(v, 1);
    } else if (what === 'reset-row') {
      if (DRAFT && DRAFT.ov) {
        delete DRAFT.ov[v];
        if (!draftOn()) draftDrop();
      }
      snapshot(); S.clearOverride(v); toast('已恢复', true); render();
    } else if (what === 'export-json') {
      var blob = new Blob([S.exportJSON()], { type: 'application/json;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '行迹-备份-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      toast('备份已下载');
    } else if (what === 'dl-png') {
      var cv = document.getElementById('expCanvas');
      if (!cv) return;
      cv.toBlob(function (blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = '行迹-' + (tripTitle(planFor()) || '行程') + '.png';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        toast('长图已开始下载');
      }, 'image/png');
    } else if (what === 'copy-text') {
      var t2 = document.getElementById('expText');
      copy(t2 ? t2.value : '');
    } else if (what === 'copy-link') {
      var inp3 = document.getElementById('shareInput');
      copy(inp3 ? inp3.value : '');
    } else if (what === 'dl-ics') {
      var ics = E.ics(planFor());
      var blob2 = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      var a2 = document.createElement('a');
      a2.href = URL.createObjectURL(blob2);
      a2.download = '行迹-' + (tripTitle(planFor()) || '行程') + '.ics';
      a2.click();
      setTimeout(function () { URL.revokeObjectURL(a2.href); }, 4000);
      toast('日历文件已开始下载');
    }
  });

  /* 点位筛选（计划页） */
  var filterNow = 'all';
  function filterChips(f) { filterNow = f; applyFilter(); }
  function applyFilter() {
    var wrap = document.getElementById('quickWrap');
    if (!wrap) return;
    var q = (document.getElementById('planAsk') || {}).value || '';
    q = q.trim().toLowerCase();
    var shown = 0;
    wrap.querySelectorAll('.qchip').forEach(function (el) {
      var tags = (el.getAttribute('data-f') || '').split(' ');
      var text = el.textContent.toLowerCase();
      var okTag = filterNow === 'all' || tags.indexOf(filterNow) >= 0;
      var okText = !q || text.indexOf(q) >= 0;
      var show = okTag && okText;
      el.hidden = !show;
      if (show) shown++;
    });
    var none = document.getElementById('quickNone');
    if (none) none.hidden = shown > 0;
  }

  /* 表单 */
  document.addEventListener('submit', function (e) {
    if (e.target.id === 'placeForm') {
      e.preventDefault();
      var f = e.target;
      var data = {
        name: f.name.value, area: f.area.value, tag: f.tag.value,
        dur: f.dur.value, cost: f.cost.value, indoor: f.indoor.checked,
        food: f.food.checked, note: f.note.value
      };
      var id = (params().name === 'place' && params().arg !== 'new') ? params().arg : '';
      if (id && S.place(id)) { S.updatePlace(id, data); toast('已保存'); go('#/area/' + f.area.value); }
      else { var p = S.addPlace(data); toast('已加入行程'); go('#/area/' + p.area); }
      render();
    } else if (e.target.id === 'newTripForm') {
      e.preventDefault();
      var g = e.target;
      var t = S.create({
        name: g.name.value, date: g.date.value, people: g.people.value, budget: g.budget.value
      });
      toast('新行程建好了'); go('#/plan'); render();
    }
  });

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.id === 'tripDate') { snapshot(); S.setDate(el.value); toast('日期已改', true); render(); }
    else if (el.id === 'tripBudget') { snapshot(); S.setBudget(el.value); render(); }
    else if (el.id === 'bud') { snapshot(); S.setBudget(el.value); render(); }
    else if (el.id === 'bud2') { snapshot(); S.setBudget(el.value); render(); }
    else if (el.id === 'importFile' && el.files && el.files[0]) {
      var file = el.files[0];
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var n = S.importJSON(String(reader.result));
          draftDrop();   // 导入后旧草稿指向的是旧数据，必须丢掉
          toast('导入了 ' + n + ' 份行程'); go('#/trips'); render();
        } catch (err) {
          toast('导入失败：' + (err.message || '文件格式不对'));
        }
      };
      reader.readAsText(file);
    } else if (el.getAttribute && el.getAttribute('data-set')) {
      var pid = el.getAttribute('data-id');
      var key = el.getAttribute('data-set');
      var val = el.value;
      var patch = {};
      if (key === 'dur') patch.dur = Number(val) || null;
      if (key === 'cost') patch.cost = val === '' ? null : Number(val);
      if (key === 'start') patch.start = val || null;
      stageEdit(pid, patch);
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'planAsk') applyFilter();
  });

  document.addEventListener('keydown', function (e) {
    if (e.target.matches('input, textarea, select')) {
      if (e.target.id === 'nameInput' && e.key === 'Enter') {
        e.preventDefault();
        var sb = document.querySelector('[data-act="save-name"]');
        if (sb) sb.click();
      }
      if (e.target.id === 'planAsk' && e.key === 'Enter') { tryJumpArea(e.target.value); }
      return;
    }
    if (e.key === '1') go('#/plan');
    if (e.key === '2') go('#/trip');
    if (e.key === '3') go('#/trips');
    if (e.key === '4') go('#/me');
    if (e.key === 'Escape' && editingRow) { editingRow = ''; render(); }
  });

  function tryJumpArea(v) {
    v = String(v || '').trim();
    if (!v) return;
    var hit = D.AREAS.filter(function (a) { return a.name.indexOf(v) >= 0 || v.indexOf(a.name) >= 0; })[0];
    if (hit) { go('#/area/' + hit.id); return; }
    var place = allPlaces().filter(function (p) { return p.name.indexOf(v) >= 0; })[0];
    if (place) { go('#/area/' + place.area); return; }
    toast('目前支持南澳、潮州、汕头；别的地方可以先自己加。');
  }

  function copy(text) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { toast('已复制'); }, function () { toast('复制失败，请手动选中'); });
      return;
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('已复制'); } catch (err) { toast('复制失败，请手动选中'); }
    document.body.removeChild(ta);
  }

  window.addEventListener('hashchange', function () {
    var r = params();
    if (r.name !== 's' && SHARE) SHARE = null;   // 离开分享态就回到自己的工作台
    editingRow = '';
    render();
  });

  /* 从官网「带这些地点去排时间」过来：用查询参数建一份行程 */
  function seedFromQuery() {
    var q = String(location.search || '');
    if (!q) return;
    var mp = q.match(/[?&]p=([^&]*)/);
    if (!mp) return;
    var raw = ''; try { raw = decodeURIComponent(mp[1]); } catch (e) { raw = ''; }
    var picks = raw.split(',').filter(function (id) { return /^[A-Za-z0-9_-]{1,24}$/.test(id) && !!S.place(id); });
    if (!picks.length) return;
    var mn = q.match(/[?&]n=(\d+)/);
    var mb = q.match(/[?&]b=(\d+)/);
    var want = picks.slice().sort().join(',');
    var same = S.trips().filter(function (t) {
      return t.picks.slice().sort().join(',') === want && t.picks.length === picks.length;
    })[0];
    if (same) S.open(same.id);
    else S.create({ picks: picks, people: mn ? +mn[1] : 2, budget: mb ? +mb[1] : 400 });
    var keep = location.hash && location.hash !== '#/plan' ? location.hash : '#/trip';
    try { history.replaceState(null, '', location.pathname + keep); } catch (e) { /* file:// 某些环境不允许，忽略 */ }
  }

  window.XJ = window.XJ || {};
  window.XJ.toast = toast;
  window.XJ.app = { render: render, planFor: planFor };

  /* 启动 */
  S.load();
  draftRestore();
  seedFromQuery();
  if (SHARE) {
    // 分享链接：不写本地数据，直接渲染只读
  }
  render();

  /* 首次打开给个提示 */
  if (!S.state.seenIntro) {
    S.state.seenIntro = true;
    S.persist();
  }
})();
