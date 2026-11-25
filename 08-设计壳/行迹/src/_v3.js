/* ============================================================
   v3 · 挑选流：地点优先，用户自己收，行迹只负责排时间
   ============================================================ */

/* 可挑地点：图、片区、标签、时长、花费、室内外、一句理由、地图坐标 */
const PLACES = [
  { id:'qingao',   name:'青澳湾',       area:'南澳', tag:'海滩', dur:120, cost:0,  indoor:false, img:IMG.qingAoBay,    map:[.27,.42],
    why:'粤东少见的细沙滩，上午背光不刺眼', evi:['ok','沙滩免费，停车 10 元','往东走 400 米有观景台'] },
  { id:'bridge',   name:'南澳大桥',     area:'南澳', tag:'路上', dur:40,  cost:0,  indoor:false, img:IMG.nanAoBridge,  map:[.13,.60],
    why:'跨海 11 公里，靠左窗看整片海', evi:['ok','不设观景台，车上拍','过桥费含在 161 路票价里'] },
  { id:'zongbing', name:'总兵府',       area:'南澳', tag:'老宅', dur:60,  cost:12, indoor:true,  img:IMG.zongbingFu,   map:[.31,.29],
    why:'潮汕海防的老衙门，正午躲太阳', evi:['ok','门票 ¥12，学生证半价','周一闭馆，周末照常'] },
  { id:'beigui',   name:'北回归线广场', area:'南澳', tag:'地标', dur:40,  cost:0,  indoor:false, img:IMG.nanAoCoast,   map:[.35,.51],
    why:'标志塔加树荫，人比沙滩少一半', evi:['ok','免费','和青澳湾是同一片沙滩的东头'] },
  { id:'haixian',  name:'后宅 · 海鲜粥', area:'南澳', tag:'小吃', dur:60, cost:45, indoor:true, img:IMG.shantouStreet, map:[.22,.47], food:true,
    why:'一人一锅，本地人排到门口', evi:['ok','人均 ¥45','13:30 后厨房收档'] },
  { id:'guangji',  name:'广济桥',       area:'潮州', tag:'古桥', dur:90,  cost:20, indoor:false, img:IMG.guangjiBridge, map:[.53,.35],
    why:'十八梭船十点合桥，早去不用挤', evi:['ok','门票 ¥20，桥上不能折返','十点整梭船合拢'] },
  { id:'paifang',  name:'牌坊街',       area:'潮州', tag:'老街', dur:90,  cost:0,  indoor:false, img:IMG.paifangStreet, map:[.59,.29],
    why:'一路 22 座牌坊，逛到中段就够', evi:['ok','主街免费','中午日头直，带帽子'] },
  { id:'xihu',     name:'西湖公园',     area:'潮州', tag:'园林', dur:60,  cost:0,  indoor:false, img:IMG.chaozhouWest, map:[.50,.22],
    why:'湖心亭看涵碧楼，树荫最多', evi:['ok','免费，园内可借伞','下午西晒，走北岸'] },
  { id:'hanwengong',name:'韩文公祠',    area:'潮州', tag:'祠堂', dur:60,  cost:0,  indoor:true,  img:IMG.hanWengong,   map:[.61,.43],
    why:'爬 51 级台阶，回看韩江和对岸', evi:['ok','免费，凭身份证进','周一闭馆'] },
  { id:'niurou',   name:'老柯牛肉火锅', area:'潮州', tag:'小吃', dur:70,  cost:42, indoor:true,  img:IMG.shantouStreet, map:[.55,.33], food:true,
    why:'吊龙三秒捞起，午市不排号', evi:['ok','人均 ¥42','12:40 前到不用等'] },
  { id:'xiaogongyuan',name:'小公园骑楼',area:'汕头', tag:'骑楼', dur:90,  cost:0,  indoor:false, img:IMG.xiaogongyuan, map:[.79,.58],
    why:'放射状的老街，下午光最好看', evi:['ok','免费','中山纪念亭在正中'] },
  { id:'kaibu',    name:'开埠文化馆',   area:'汕头', tag:'展馆', dur:60,  cost:0,  indoor:true,  img:IMG.kaibuMuseum,  map:[.86,.50],
    why:'一栋楼讲完汕头开埠，免费', evi:['ok','免费，周一闭馆','二楼有一整面老照片'] },
  { id:'ferry',    name:'广场轮渡',     area:'汕头', tag:'轮渡', dur:40,  cost:2,  indoor:false, img:IMG.ferry,        map:[.74,.67],
    why:'一块钱过海，甲板上看礐石', evi:['ok','单程 ¥1，刷码进','末班 21:30'] },
  { id:'queshi',   name:'礐石风景区',   area:'汕头', tag:'山',   dur:90,  cost:0,  indoor:false, img:IMG.queshi,       map:[.90,.71],
    why:'坐索道上山看海湾，走下来 40 分钟', evi:['ok','进山免费，索道 ¥35','山上风大，带件外套'] },
  { id:'zongqiu',  name:'老妈宫粽球',   area:'汕头', tag:'小吃', dur:40,  cost:25, indoor:true,  img:IMG.zongqiu,      map:[.83,.64], food:true,
    why:'咸甜双拼一只，本地人当正餐', evi:['ok','人均 ¥25','下午三点后要排队'] }
];
const PLACE = {}; PLACES.forEach(p => PLACE[p.id] = p);

/* 两个片区之间怎么走 */
const LEG = {
  '校门口|南澳': [95, 21, '161 路 · 8:40 前不堵'],
  '校门口|汕头': [45, 6,  '17 路 · 从校门走 5 分钟'],
  '校门口|潮州': [100, 34, '高铁 + 公交，共 100 分钟'],
  '南澳|汕头':  [95, 21, '161 路回市区'],
  '南澳|潮州':  [150, 49, '南澳 → 汕头 → 高铁'],
  '汕头|潮州':  [55, 28, '高铁 6 趟/小时，随到随走'],
  '潮州|汕头':  [55, 28, '高铁 6 趟/小时，随到随走'],
  '汕头|校门口': [45, 6,  '17 路 · 末班 22:10'],
  '潮州|校门口': [100, 34, '高铁 + 17 路'],
  '南澳|校门口': [95, 21, '末班 20:40，21:40 到校']
};
const AREA_TITLE = { '南澳':'南澳环岛', '潮州':'潮州古城', '汕头':'汕头老城' };

/* 把选中的地点排成行程：按片区归天，跨区插交通，最后留返程 */
function scheduleTrip() {
  const picks = S.picks.map(id => PLACE[id]).filter(Boolean);
  if (!picks.length) { S.plan = null; return; }
  const buckets = [[], []];
  picks.forEach(p => buckets[p.area === '南澳' ? 0 : 1].push(p));
  const twoDay = buckets[0].length > 0 && buckets[1].length > 0;
  const META = [{ date:'11/22', week:'周六' }, { date:'11/23', week:'周日' }];
  const days = [];

  let carry = '校门口';
  buckets.forEach((arr, di) => {
    if (!arr.length) return;
    let now = 510, from = carry, walk = 0, costSum = 0;
    const rows = [], areas = [];
    arr.forEach(p => {
      if (from !== p.area) {
        const leg = LEG[from + '|' + p.area];
        if (leg) {
          rows.push({ t: fromMin(now), type:'transit', label:(from === '校门口' ? '校门口 → ' : from + ' → ') + p.area,
                      dur:leg[0], cost:leg[1], note:leg[2], to:p.area });
          now += leg[0] + 10; costSum += leg[1]; from = p.area;
        }
      }
      rows.push({ t: fromMin(now), type:'spot', id:p.id, name:p.name, dur:p.dur, cost:p.cost, indoor:p.indoor,
                  img:p.img, why:p.why, evi:p.evi, tag:p.tag, map:p.map,
                  cat: p.food ? 'food' : 'ticket' });
      now += p.dur + 15; costSum += p.cost; walk += Math.max(0, Math.round(p.dur * 0.05));
      if (areas.indexOf(p.area) < 0) areas.push(p.area);
      from = p.area;
    });
    const last = rows[rows.length - 1];
    const endMin = toMin(last.t) + last.dur;
    const stayHome = !(twoDay && di === 0);
    if (stayHome) {
      const back = LEG[from + '|校门口'] || LEG['汕头|校门口'];
      rows.push({ t: fromMin(now), type:'transit', label:from + ' → 校门口', dur:back[0], cost:back[1],
                  note:back[2], to:'校门口', backwards:true });
    }
    if (!stayHome) carry = from;
    days.push({
      id: 'd' + (di + 1),
      name: areas.map(a => AREA_TITLE[a]).join(' · '),
      date: META[di].date, week: META[di].week,
      stay: twoDay && di === 0 ? 55 : 0,
      rows, walk, endMin, areas
    });
  });

  const titleArea = [];
  days.forEach(d => d.areas.forEach(a => { if (titleArea.indexOf(a) < 0) titleArea.push(a); }));
  const span = days.length + ' 天';
  S.plan = {
    id: 'custom',
    title: (days.length === 1 ? '一日' : days.length === 2 ? '两日' : '三日') + ' · ' +
           titleArea.map(a => ({ '南澳':'南澳', '潮州':'潮州', '汕头':'汕头' })[a]).join(' · '),
    sub: days[0].date + ' ' + days[0].week + (days[1] ? ' – ' + days[1].date + ' ' + days[1].week : '') + ' · 2 人',
    hero: picks[0].img, budget: S.budget || 450, people: 2,
    picks: picks.map(p => p.id), days
  };
  DATA.custom = S.plan;
  S.tripId = 'custom';
}

/* 手绘地图：抖动滤镜 + 图钉 + 虚线路径 */
function handMap(list) {
  const pins = list.map((p, i) => ({ p, i }));
  let d = '';
  pins.forEach((it, k) => {
    const x = 6 + it.p.map[0] * 300, y = 10 + it.p.map[1] * 178;
    if (!k) { d = 'M' + x.toFixed(1) + ' ' + y.toFixed(1); return; }
    const prev = pins[k - 1];
    const px = 6 + prev.p.map[0] * 300, py = 10 + prev.p.map[1] * 178;
    const cx = (px + x) / 2, cy = (py + y) / 2 - 9;
    d += ' Q' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1);
  });
  const dots = pins.map((it, k) => {
    const x = 6 + it.p.map[0] * 300, y = 10 + it.p.map[1] * 178;
    return '<g><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="8.2" fill="#fff" stroke="#B4402F" stroke-width="1.6"/>' +
      '<text x="' + x.toFixed(1) + '" y="' + (y + 3.1).toFixed(1) + '" font-size="8.5" font-weight="700" fill="#B4402F" text-anchor="middle">' + (k + 1) + '</text></g>';
  }).join('');
  return '<svg viewBox="0 0 320 200" xmlns="http://www.w3.org/2000/svg">' +
    '<defs><filter id="rk" x="-10%" y="-10%" width="120%" height="120%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.028" numOctaves="3" seed="9" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="2.6"/></filter></defs>' +
    '<rect width="320" height="200" style="fill:var(--map-land)"/>' +
    '<g filter="url(#rk)">' +
      '<path d="M-4 156 C 44 146, 78 168, 120 160 S 192 176, 228 166 S 296 184, 324 172 L324 204 L-4 204 Z" style="fill:var(--sea)"/>' +
      '<path d="M-4 154 C 44 144, 78 166, 120 158 S 192 174, 228 164 S 296 182, 324 170" fill="none" stroke="#8FA79A" stroke-width="1" stroke-dasharray="3 4"/>' +
      '<path d="M14 92 C 58 74, 90 100, 132 88 S 206 66, 268 80" fill="none" style="stroke:var(--map-road)" stroke-width="2.4"/>' +
      '<path d="M40 128 C 96 118, 140 128, 176 118 S 240 100, 296 112" fill="none" style="stroke:var(--map-road)" stroke-width="1.6"/>' +
      '<ellipse cx="70" cy="52" rx="46" ry="26" style="fill:var(--map-blob)" opacity=".85"/>' +
      '<ellipse cx="196" cy="42" rx="58" ry="24" style="fill:var(--map-blob)" opacity=".7"/>' +
      '<path d="M52 74c6-9 12-9 18 0M66 82c6-9 12-9 18 0M84 70c5-8 10-8 15 0" fill="none" style="stroke:var(--map-hill)" stroke-width="1.1"/>' +
      '<path d="M196 60c7-10 14-10 21 0M214 68c7-10 14-10 21 0" fill="none" style="stroke:var(--map-hill)" stroke-width="1.1"/>' +
      '<path d="M244 96c6-9 12-9 18 0M262 104c6-9 12-9 18 0" fill="none" style="stroke:var(--map-hill)" stroke-width="1.1"/>' +
    '</g>' +
    '<text x="24" y="46" font-size="9" style="fill:var(--map-ink)" font-style="italic" font-family="Songti SC,serif">南澳岛</text>' +
    '<text x="150" y="24" font-size="9" style="fill:var(--map-ink)" font-style="italic" font-family="Songti SC,serif">潮州古城</text>' +
    '<text x="250" y="120" font-size="9" style="fill:var(--map-ink)" font-style="italic" font-family="Songti SC,serif">汕头市区</text>' +
    (d ? '<path d="' + d + '" fill="none" stroke="#2F6B4F" stroke-width="1.5" stroke-dasharray="4 4" stroke-linecap="round" opacity=".8"/>' : '') +
    '<circle cx="26" cy="143" r="3.4" fill="#1F2421"/>' +
    '<text x="34" y="146.5" font-size="8" fill="#1F2421" font-weight="600">汕大</text>' +
    dots + '</svg>';
}

/* ---------------- 屏 A：挑地点 ---------------- */


function placeSheetHTML() {
  if (!S.pickSheet) return '';
  return '<div class="asksheet"><div class="as-bd" data-act="close-picker"></div>' +
    '<div class="as-card" style="height:86%">' +
      '<div class="as-h"><b>加地点</b><button class="as-x" data-act="close-picker" aria-label="关闭">' +
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button></div>' +
      '<div class="as-scroll">' + pickListHTML() + '</div>' +
      '<div class="as-ft2">' +
        '<div class="as-sum"><b data-pickcount>' + S.picks.length + '</b><span>个地点已选</span></div>' +
        '<button class="as-go" data-act="confirm-picks">确认 · 去排程 →</button>' +
      '</div>' +
    '</div></div>';
}

function pickListHTML() {
  const sel = S.pv || 'all';
  const list = PLACES.filter(p => sel === 'all' || p.area === sel);
  return '<div class="rails" style="padding-top:0">' +
      ['all', '南澳', '潮州', '汕头'].map(k =>
        '<button class="chip' + (sel === k ? ' on' : '') + '" data-act="filter" data-v="' + k + '" style="flex:0 0 auto">' +
        (k === 'all' ? '全部' : k) + '</button>').join('') + '</div>' +
    '<div class="pickgrid">' + list.map(p => {
      const on = S.picks.indexOf(p.id) >= 0;
      return '<div class="pcx noise' + (on ? ' on' : '') + '" data-act="place" data-v="' + p.id + '">' +
        '<div class="im"><img src="' + p.img + '" alt="">' +
          '<button class="add" data-act="pick" data-v="' + p.id + '" aria-label="加入">' + (on ? I.check : I.plus) + '</button></div>' +
        '<div class="bd"><b>' + p.name + '</b>' +
          '<span class="mt num">' + p.dur + ' 分钟 · ' + (p.cost ? '¥' + p.cost : '免费') + ' · ' + (p.indoor ? '室内' : '室外') + '</span></div>' +
      '</div>';
    }).join('') + '</div><div style="height:28px"></div>';
}

function viewMe() {
  const rows = [
    ['重新开始一个行程', 'reset'],
    ['演示：网络失败', 'demo-fail'],
    ['关于行迹', 'about']
  ];
  return '<div class="view" id="scroller">' +
    '<div class="xhd"><div class="lg"><i></i><b>行迹</b></div>' +
      '<div class="rt"><button class="iconbtn" data-act="menu" aria-label="更多">' + I.dots + '</button></div></div>' +
    (S.menu ? menuHTML() : '') +
    '<h1 class="h1">我的</h1>' +
    '<p class="lede">汕大出发的周末行程，一句话排完。</p>' +
    '<div class="as-rows" style="margin-top:18px">' + rows.map(r =>
      '<button class="as-row" data-act="' + r[1] + '"><span class="nm">' + r[0] + '</span>' + I.chev + '</button>').join('') +
    '</div>' +
    '<div class="as-tip" style="margin-top:14px">行迹 · 汕大版 · 演示壳</div></div>';
}

function askSheetHTML() {
  if (!S.ask) return '';
  const AREAS = ['南澳', '潮州', '汕头'];
  return '<div class="asksheet">' +
    '<div class="as-bd" data-act="askclose"></div>' +
    '<div class="as-card">' +
      '<div class="as-h"><b>你想去哪？</b><button class="as-x" data-act="askclose" aria-label="关闭">' + I.close + '</button></div>' +
      '<div class="as-in">' + '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>' + '<input id="asq" placeholder="打个地名，或直接从下面挑" autocomplete="off"></div>' +
      '<div class="as-rows">' + AREAS.map(a => {
        const n = PLACES.filter(p => p.area === a).length;
        return '<button class="as-row" data-act="askpick" data-v="' + a + '" data-k="' + a + '">' +
          '<span class="nm">' + a + '</span><span class="mt">' + n + ' 个地点</span>' + I.chev + '</button>';
      }).join('') + '</div>' +
      '<div class="as-tip">演示版覆盖汕大周边三个片区</div>' +
    '</div></div>';
}

function initRails() {
  if (!window.Draggable) return;
  document.querySelectorAll('.rails.drag:not([data-dr])').forEach(el => {
    if (el.scrollWidth <= el.clientWidth + 4) return;
    el.setAttribute('data-dr', '1');
    Draggable.create(el, {
      type: 'scrollLeft', inertia: true, edgeResistance: .92,
      dragClickables: true, allowNativeTouchScrolling: true,
      cursor: 'grab', activeCursor: 'grabbing'
    });
  });
}

function viewExplore() { return viewPlanTab(); }

function viewPlanTab() {
  const DEST = [
    { k: '南澳', nm: '南澳环岛', img: IMG.qingAoBay },
    { k: '潮州', nm: '潮州古城', img: IMG.guangjiBridge },
    { k: '汕头', nm: '汕头老城', img: IMG.xiaogongyuan }
  ];
  const inArea = k => PLACES.filter(p => p.area === k);
  const draft = S.picks.length;
  return '<div class="view" id="scroller">' +
    '<div class="xhd"><div class="lg"><i></i><b>行迹</b></div>' +
      '<div class="rt"><button class="pill-new" data-act="ai">' + I.plus + '新建行程</button></div></div>' +
    '<h1 class="h1">从这些开始逛逛</h1>' +

    '<div class="rails drag hot">' + DEST.map((d, i2) => {
      const arr = inArea(d.k);
      const money = arr.reduce((n, x) => n + (x.cost || 0), 0);
      const rot = [-2.2, 1.5, -1.1][i2];
      return '<button class="dest noise" data-act="dest" data-v="' + d.k + '" style="--rot:' + rot + 'deg;animation-delay:' + (0.4 * i2) + 's">' +
        '<div class="im"><img src="' + d.img + '" alt=""></div>' +
        '<div class="bd"><b>' + d.nm + '</b>' +
          '<span class="mt num">' + arr.length + ' 个地点 · 1 天 · 人均 ¥' + money + ' 起</span></div></button>';
    }).join('') + '</div>' +

    (draft ? '<button class="draft" data-act="open-trip"><i class="dot"></i>' +
        '<span><b>继续上次的计划</b><em>' + draft + ' 个地点 · 还没存成行程</em></span>' + I.chev + '</button>' : '') +

    '<div class="as-in big" data-act="ask">' +
      '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>' +
      '<span class="ph">输入目的地，创建行程</span></div>' +
    '<div style="height:104px"></div></div>';
}

function viewTrips() {
  const list = S.trips || [];
  return '<div class="view" id="scroller">' +
    '<div class="xhd"><div class="lg"><i></i><b>行迹</b></div>' +
      '<div class="rt"><button class="iconbtn" data-act="menu" aria-label="更多">' + I.dots + '</button></div></div>' +
    (S.menu ? menuHTML() : '') +
    '<h1 class="h1">我的行程</h1>' +
    '<p class="lede">' + (list.length ? list.length + ' 份已确定' : '还没有确定的行程') + '</p>' +
    (list.length ? list.map((t, i) =>
      '<button class="tripcard" data-act="open-saved" data-v="' + i + '">' +
        '<div class="im"><img src="' + t.img + '" alt=""></div>' +
        '<div class="bd"><b>' + t.title + '</b>' +
          '<span class="mt num">' + t.sub + '</span>' +
          '<span class="mny num">人均 ¥' + t.money + '</span></div>' + I.chev + '</button>').join('')
      : '<div class="empty2"><div class="ring"><i></i></div><b>还没有行程</b>' +
        '<p>在「计划」里挑几个地点，排好之后点保存。</p>' +
        '<button class="btn-dark" style="margin-top:16px;padding:0 22px" data-act="goto-plan">去计划</button></div>') +
    '<div style="height:104px"></div></div>';
}

function placeSheetHTML() {
  if (!S.pickSheet) return '';
  return '<div class="asksheet"><div class="as-bd" data-act="close-picker"></div>' +
    '<div class="as-card" style="height:86%">' +
      '<div class="as-h"><b>加地点</b><button class="as-x" data-act="close-picker" aria-label="关闭">' +
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button></div>' +
      '<div class="as-scroll">' + pickListHTML() + '</div>' +
    '</div></div>';
}

function pickListHTML() {
  const sel = S.pv || 'all';
  const list = PLACES.filter(p => sel === 'all' || p.area === sel);
  return '<div class="rails" style="padding-top:0">' +
      ['all', '南澳', '潮州', '汕头'].map(k =>
        '<button class="chip' + (sel === k ? ' on' : '') + '" data-act="filter" data-v="' + k + '" style="flex:0 0 auto">' +
        (k === 'all' ? '全部' : k) + '</button>').join('') + '</div>' +
    '<div class="pickgrid">' + list.map(p => {
      const on = S.picks.indexOf(p.id) >= 0;
      return '<div class="pcx noise' + (on ? ' on' : '') + '" data-act="place" data-v="' + p.id + '">' +
        '<div class="im"><img src="' + p.img + '" alt="">' +
          '<button class="add" data-act="pick" data-v="' + p.id + '" aria-label="加入">' + (on ? I.check : I.plus) + '</button></div>' +
        '<div class="bd"><b>' + p.name + '</b>' +
          '<span class="mt num">' + p.dur + ' 分钟 · ' + (p.cost ? '¥' + p.cost : '免费') + ' · ' + (p.indoor ? '室内' : '室外') + '</span></div>' +
      '</div>';
    }).join('') + '</div><div style="height:28px"></div>';
}

function viewMe() {
  const rows = [
    ['重新开始一个行程', 'reset'],
    ['演示：网络失败', 'demo-fail'],
    ['关于行迹', 'about']
  ];
  return '<div class="view" id="scroller">' +
    '<div class="xhd"><div class="lg"><i></i><b>行迹</b></div>' +
      '<div class="rt"><button class="iconbtn" data-act="menu" aria-label="更多">' + I.dots + '</button></div></div>' +
    (S.menu ? menuHTML() : '') +
    '<h1 class="h1">我的</h1>' +
    '<p class="lede">汕大出发的周末行程，一句话排完。</p>' +
    '<div class="as-rows" style="margin-top:18px">' + rows.map(r =>
      '<button class="as-row" data-act="' + r[1] + '"><span class="nm">' + r[0] + '</span>' + I.chev + '</button>').join('') +
    '</div>' +
    '<div class="as-tip" style="margin-top:14px">行迹 · 汕大版 · 演示壳</div></div>';
}

function askSheetHTML() {
  if (!S.ask) return '';
  const AREAS = ['南澳', '潮州', '汕头'];
  return '<div class="asksheet">' +
    '<div class="as-bd" data-act="askclose"></div>' +
    '<div class="as-card">' +
      '<div class="as-h"><b>你想去哪？</b><button class="as-x" data-act="askclose" aria-label="关闭">' + I.close + '</button></div>' +
      '<div class="as-in">' + '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>' + '<input id="asq" placeholder="打个地名，或直接从下面挑" autocomplete="off"></div>' +
      '<div class="as-rows">' + AREAS.map(a => {
        const n = PLACES.filter(p => p.area === a).length;
        return '<button class="as-row" data-act="askpick" data-v="' + a + '" data-k="' + a + '">' +
          '<span class="nm">' + a + '</span><span class="mt">' + n + ' 个地点</span>' + I.chev + '</button>';
      }).join('') + '</div>' +
      '<div class="as-tip">演示版覆盖汕大周边三个片区</div>' +
    '</div></div>';
}

function viewExplore() {
  if (S.picks.length) return viewPlan();
  return viewStart();
}

function viewStart() {
  const sel = S.pv || 'all';
  const list = PLACES.filter(p => sel === 'all' || p.area === sel);
  const DEST = [
    { k: '南澳', nm: '南澳环岛', img: IMG.qingAoBay, sub: '跨海大桥 · 沙滩 · 老宅' },
    { k: '潮州', nm: '潮州古城', img: IMG.guangjiBridge, sub: '广济桥 · 牌坊街 · 西湖' },
    { k: '汕头', nm: '汕头老城', img: IMG.xiaogongyuan, sub: '骑楼 · 轮渡 · 礐石' }
  ];
  const inArea = k => PLACES.filter(p => p.area === k);
  return '<div class="view" id="scroller">' +
    '<div class="xhd"><div class="lg"><i></i><b>行迹</b></div>' +
      '<div class="rt"><button class="pill-new" data-act="ai">' + I.plus + '新建</button>' +
      '<button class="iconbtn" data-act="menu" aria-label="更多">' + I.dots + '</button></div></div>' +
    (S.menu ? menuHTML() : '') +
    '<h1 class="h1">还没排行程</h1>' +
    '<p class="lede">选一个地方开始，或直接加地点。</p>' +

    /* 目的地：直接铺成可点的入口 */
    '<div class="rails" style="margin-top:16px;padding-top:0">' + DEST.map(d => {
      const arr = inArea(d.k), spots = arr.length;
      const money = arr.reduce((n, x) => n + (x.cost || 0), 0);
      return '<button class="dest noise' + (sel === d.k ? ' on' : '') + '" data-act="dest" data-v="' + d.k + '">' +
        '<div class="im"><img src="' + d.img + '" alt="">' +
          '<span class="stamp red">' + spots + ' 个点</span>' +
          (sel === d.k ? '<i class="tick">' + I.check + '</i>' : '') + '</div>' +
        '<div class="bd"><b>' + d.nm + '</b>' +
          '<span class="mt num">1 天 · 人均 ¥' + money + ' 起</span>' +
          '<span class="sb">' + d.sub + '</span></div>' +
      '</button>';
    }).join('') + '</div>' +

    /* 两个动作：输入目的地 / 从地点里挑 */
    '<div class="cta2">' +
      '<button class="btn-dark" data-act="ask">' + '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>' + '输入目的地，开始排</button>' +
      '<button class="btn-lite" data-act="open-picker">从 ' + PLACES.length + ' 个地点里挑</button>' +
    '</div>' +

    '<div style="height:104px"></div></div>';
}

/* ---------------- 屏 B：我的行程 ---------------- */
function viewPlan() {
  const saveBtn = '<button class="pill-new" data-act="save-trip">保存</button>';
  const p = S.plan;
  if (!p) {
    return '<div class="view" id="scroller">' +
      header({ acts:'', title:'我的行程' }) +
      '<div class="pick-empty paper" style="margin-top:16px">' +
        '<b>还是空的</b><p>去「挑地点」收几个地方，再回来排时间。<br>行迹只排顺序，不去替你决定去哪。</p>' +
        '<button class="btn btn-p" data-act="tab" data-tab="explore" style="margin-top:14px;width:100%">去挑地点</button>' +
      '</div><div style="height:110px"></div></div>';
  }
  const total = tripTotal(p), budget = p.budget, left = budget - total;
  const pickList = p.picks.map(id => PLACE[id]).filter(Boolean);
  const checks = [];
  // 末班车
  const southDay = p.days.find(d => d.areas.indexOf('南澳') >= 0);
  if (southDay) {
    const lastBack = southDay.rows[southDay.rows.length - 1];
    checks.push(southDay.stay
      ? ['ok', '末班车', '南澳住一晚，第二天再走，不用赶 20:40']
      : (lastBack && /校门口/.test(lastBack.label)
        ? ['ok', '末班车', '南澳 → 校门口 ' + (lastBack.note || '20:40 收班')]
        : ['warn', '末班车', '南澳这天没排返程，21:00 前要坐上 161 路']));
  } else {
    checks.push(['ok', '末班车', '不涉及南澳末班，市区末班 22:10']);
  }
  // 换乘
  let maxLeg = 0;
  p.days.forEach(d => d.rows.forEach(r => { if (r.type === 'transit') maxLeg = Math.max(maxLeg, r.dur); }));
  checks.push(maxLeg <= 150 ? ['ok', '换乘', '最长一段 ' + maxLeg + ' 分钟（南澳 → 潮州）'] : ['warn', '换乘', '最长一段 ' + maxLeg + ' 分钟']);
  // 预算
  checks.push(left >= 0 ? ['ok', '预算', '人均 ¥' + total + ' / 预算 ¥' + budget + '，还能花 ¥' + left]
                        : ['stop', '预算', '人均 ¥' + total + '，超了 ¥' + (-left)]);
  // 天气
  const rainDay = p.days.find(d => d.rows.some(r => r.type === 'spot' && !r.indoor && d.date === '11/23'));
  checks.push(rainDay ? ['warn', '天气', '11/23 下午中雨，这天有 ' + rainDay.rows.filter(r => r.type === 'spot' && !r.indoor).length + ' 个室外点位']
                      : ['ok', '天气', '这两天都是多云，不用带伞']);
  const warn = checks.filter(c => c[0] !== 'ok').length;

  const dayHTML = d => '<div class="dseg paper noise"><div class="dh">' +
      '<span class="d num">' + d.id.toUpperCase() + '</span><span class="nm">' + d.name + '</span>' +
      '<span class="ml num">' + d.date + ' ' + d.week + ' · ' + rowsOf(p.days.indexOf(d), p).filter(r => r.type === 'spot').length + ' 个点位</span></div>' +
      '<div class="body">' + rowsOf(p.days.indexOf(d), p).map(r => {
        if (r.type === 'transit') {
          return '<div class="selrow tr"><span class="tm num">' + r.t + '</span>' +
            '<span class="th">' + I.bus + '</span><span class="tx"><b>' + r.label + '</b><span class="num">' + r.dur + ' 分钟 · ¥' + r.cost + ' · ' + r.note + '</span></span></div>';
        }
        return '<div class="selrow" data-act="point" data-v="' + r.id + '"><span class="tm num">' + r.t + '</span>' +
          '<span class="th"><img src="' + r.img + '" alt=""></span>' +
          '<span class="tx"><b>' + r.name + '</b><span>' + r.dur + ' 分钟 · ' + (r.cost ? '¥' + r.cost : '免费') + ' · ' + r.why + '</span></span>' +
          '<button class="del" data-act="unpick" data-v="' + r.id + '" aria-label="移出"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg></button></div>';
      }).join('') + (d.stay ? '<div class="selrow tr"><span class="tm num">晚</span>' +
        '<span class="th">' + I.pin + '</span><span class="tx"><b>住 · 后宅镇民宿</b>' +
        '<span class="num">¥' + d.stay + ' / 人 · 第二天 8:30 出发</span></span></div>' : '') + '</div></div>';

  return '<div class="view" id="scroller">' +
    header({ acts:'<button class="pill-new" data-act="save-trip">保存</button><button class="iconbtn" data-act="export" aria-label="导出">' + I.share + '</button>', title:'我的行程', sub:p.sub }) +

    '<div class="hm" style="margin-top:6px">' + handMap(pickList) +
      '<div class="cap"><span class="stamp red">手绘 · 示意图</span></div>' +
      '<div class="lg" style="left:auto;right:12px;bottom:44px"><i></i>按选的先后</div>' +
      '<button class="zoom" data-act="mapzoom">放大</button></div>' +

    '<div class="money" style="margin:14px 16px 0">' +
      '<div class="top"><div><div class="lb">人均花费</div>' +
        '<div class="big"><em>¥</em><b>' + total + '</b></div></div>' +
        '<div class="rt"><div class="r1">预算 ¥' + budget + '</div><div class="r2">余 ¥' + left + '</div></div></div>' +
      '<div class="track"><i style="width:' + Math.min(100, Math.round(total / budget * 100)) + '%"></i></div>' +
      '<div class="foot"><span>已用 ' + Math.round(total / budget * 100) + '%</span><span class="num">2 人合计 ¥' + total * 2 + '</span></div>' +
      '<button data-act="checks" style="width:100%;display:flex;align-items:center;gap:9px;padding:11px 0 9px;margin-top:8px;border-top:1px dashed #E7DFD0;text-align:left">' +
        '<span class="evi-bar ' + (warn ? 'warn' : 'ok') + '" style="width:3px;height:22px;border-radius:2px;background:' + (warn ? 'var(--amber)' : 'var(--green)') + ';flex:0 0 3px"></span>' +
        '<span style="flex:1;font-size:12.5px;font-weight:600">' + checks.length + ' 项校验 · ' + (warn ? warn + ' 项需注意' : '全部通过') + '</span>' +
        '<span style="font-size:10.5px;color:var(--muted)">' + (S.checksOpen ? '收起' : '展开') + '</span></button>' +
      (S.checksOpen ? '<div style="padding:2px 0 10px">' + checks.map(c =>
        '<div class="evi ' + c[0] + '" style="margin:6px 0"><i class="bar"></i><div class="tx"><b>' + c[1] + '</b><span>' + c[2] + '</span></div></div>').join('') + '</div>' : '') +
      '</div>' +

    '<div class="sec"><b>行程</b><i>' + p.days.length + ' 天 · ' + pickList.length + ' 个点位</i></div>' +
    p.days.map(dayHTML).join('') +

    '<div style="padding:0 16px 12px;display:flex;gap:9px">' +
      '<button class="btn btn-s" data-act="tab" data-tab="explore" style="flex:1">继续挑地点</button>' +
      '<button class="btn btn-p" data-act="export" style="flex:1">导出分享</button></div>' +
    '<div style="height:112px"></div></div>';
}

/* ---------------- v3 交互 ---------------- */
const ACT3 = {
  'open-trip'(){ S.stack = ['plan']; render(); },
  'goto-plan'(){ S.tab = 'plan'; render(); },
  'save-trip'(){
    const d = trip(); if (!d) { toast('先排一份行程'); return; }
    S.trips = S.trips || [];
    const areas = [...new Set(S.picks.map(id => PLACE[id] && PLACE[id].area).filter(Boolean))];
    const title = (d.days.length === 1 ? '一日' : d.days.length === 2 ? '两日' : '三日') + ' · ' + areas.join('、');
    S.trips.unshift({ title: title,
      sub: d.days.length + ' 天 · ' + spotCount(d) + ' 个地点 · 2 人',
      money: tripTotal(d), img: IMG.chaozhouNight });
    S.tab = 'trips'; S.stack = []; render(); toast('已存进「行程」');
  },
  'open-saved'(){ S.stack = ['plan']; S.tab = 'trips'; render(); },
  'open-picker'(){ S.pickSheet = true; render(); },
  'close-picker'(){ S.pickSheet = false; render(); },
  'confirm-picks'(){ if (!S.picks.length) { toast('先挑至少一个地点'); return; } S.pickSheet = false; scheduleTrip(); S.stack = ['plan']; render(); },
  'confirm-picks'(){ if (!S.picks.length) { toast('先挑至少一个地点'); return; } S.pickSheet = false; scheduleTrip(); S.stack = ['plan']; render(); },
  about(){ toast('课程作业演示：数据为虚构，照片见 README'); },
  dest(el){ S.pv = el.dataset.v; S.pickSheet = true; render(); },
  ask(){ S.ask = true; render(); setTimeout(()=>{ const i=document.getElementById('asq'); if(i) i.focus(); },140); },
  askclose(){ S.ask = false; render(); },
  askpick(el){ S.ask = false; S.pv = el.dataset.v; render(false,'tab');
    setTimeout(()=>{ const e=document.getElementById('plist'); if(e) e.scrollIntoView({behavior:'smooth',block:'start'}); },80); },
  'to-places'(){ const e=document.getElementById('plist'); if(e) e.scrollIntoView({behavior:'smooth',block:'start'}); },
  topic(el){ S.pv = el.dataset.v; render(); const sc = $('.view'); if (sc) sc.scrollTop = 300; },
  filter(el){ S.pv = el.dataset.v; render(); },
  place(el){ ACT3.pick(el); },
  pick(el){
    const id = el.dataset.v, i = S.picks.indexOf(id);
    if (i >= 0) { S.picks.splice(i, 1); toast('已移出 ' + PLACE[id].name); }
    else { S.picks.push(id); toast('已收进 ' + PLACE[id].name, null, 900); }
    scheduleTrip();
    /* 抽屉里加点：就地改这张卡，绝不重建抽屉 DOM（重建会重播入场动画=闪一下） */
    if (S.pickSheet) {
      const on = S.picks.indexOf(id) >= 0;
      const card = el.closest ? el.closest('.pcx') : null;
      if (card) {
        card.classList.toggle('on', on);
        const btn = card.querySelector('.add');
        if (btn) btn.innerHTML = on ? I.check : I.plus;
      }
      const cnt = document.querySelector('[data-pickcount]');
      if (cnt) cnt.textContent = S.picks.length;
    } else render();
  },
  unpick(el){
    const id = el.dataset.v;
    S.picks = S.picks.filter(x => x !== id);
    scheduleTrip(); render(); toast('已移出 ' + (PLACE[id] ? PLACE[id].name : ''));
  },
  'go-plan'(){
    if (!S.picks.length) { toast('先挑几个地点'); return; }
    scheduleTrip(); S.tab = 'plan'; S.stack = []; closeAll(); render(undefined, 'tab');
  },
  checks(){ S.checksOpen = !S.checksOpen; render(); },
  mapzoom(){ toast('演示版没接高德，这是一张手绘图'); },
  ai(){ S.tab = 'chat'; S.stack = []; closeAll(); render(undefined, 'tab'); },
  point(el){
    const id = el.dataset.v, p = S.plan || trip();
    if (!p) return;
    for (let i = 0; i < p.days.length; i++) {
      if (p.days[i].rows.some(r => r.type === 'spot' && r.id === id)) { S.dayIndex = i; S.stack = ['day']; render(); return; }
    }
  },
  reset(){ S.picks = []; S.plan = null; S.tripId = null; S.tab = 'explore'; S.stack = []; S.menu = false; render(); },
  export(){ if (!S.plan && !trip()) { toast('先排一份行程再导出'); return; } S.stack = ['export']; render(); }
};
function pickbarHTML() { return ''; }


/* 轮播：手写 pointer 拖动（不依赖初始化时机，鼠标/手指都能拖） */
(function(){
  var rail=null, sx=0, sl=0, moved=0;
  function down(e){
    var r=e.target.closest && e.target.closest('.rails.drag');
    if(!r) return;
    rail=r; sx=e.clientX; sl=r.scrollLeft; moved=0;
    r.classList.add('grabbing');
  }
  function move(e){
    if(!rail) return;
    var dx=e.clientX-sx; moved=Math.max(moved,Math.abs(dx));
    if(moved>4){ rail.scrollLeft=sl-dx; if(e.cancelable) e.preventDefault(); }
  }
  function up(){
    if(!rail) return;
    var r=rail; rail=null; r.classList.remove('grabbing');
    if(moved>6){ r.dataset.block='1'; setTimeout(function(){ delete r.dataset.block; },60); }
  }
  document.addEventListener('pointerdown',function(e){ down(e); },{passive:true});
  document.addEventListener('mousedown',function(e){ if(e.pointerType===undefined) down(e); },{passive:true});
  document.addEventListener('mousemove',function(e){ if(!e.buttons && !rail) return; move(e); },{passive:false});
  document.addEventListener('mouseup',function(){ up(); },{passive:true});
  document.addEventListener('pointermove',move,{passive:false});
  document.addEventListener('pointerup',up,{passive:true});
  document.addEventListener('pointercancel',up,{passive:true});
  document.addEventListener('click',function(e){
    var r=e.target.closest && e.target.closest('.rails.drag');
    if(r && r.dataset.block){ e.preventDefault(); e.stopPropagation(); }
  },true);
})();

/* 禁止浏览器原生「拖动图片」：这是拖 slide 时图片被拽出去的原因 */
document.addEventListener('dragstart', function(e){
  var t = e.target;
  if (t && (t.tagName === 'IMG' || (t.closest && t.closest('img')))) { e.preventDefault(); return false; }
}, true);
document.addEventListener('selectstart', function(e){
  if (e.target.closest && e.target.closest('.rails')) e.preventDefault();
});

/* FINAL placeSheet：文件里有重复定义，函数声明提升后以最后一个为准，这里补一个带确认条的终版 */
/* FINAL placeSheet */
function placeSheetHTML() {
  if (!S.pickSheet) return '';
  return '<div class="asksheet"><div class="as-bd" data-act="close-picker"></div>' +
    '<div class="as-card" style="height:86%">' +
      '<div class="as-h"><b>加地点</b><button class="as-x" data-act="close-picker" aria-label="关闭">' +
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button></div>' +
      '<div class="as-scroll">' + pickListHTML() + '</div>' +
      '<div class="as-ft2">' +
        '<div class="as-sum"><b data-pickcount>' + S.picks.length + '</b><span>个地点已选</span></div>' +
        '<button class="as-go" data-act="confirm-picks">确认 · 去排程 →</button>' +
      '</div>' +
    '</div></div>';
}

/* 手绘路线：卡片之间用虚线连起来，线条随轮播一起滚动 */
/* HANDROUTE */
function paintRoute() {
  var rail = document.querySelector('.rails.drag');
  if (!rail) return;
  var cards = [].slice.call(rail.querySelectorAll('.dest'));
  if (cards.length < 2) return;
  var old = rail.querySelector('.hr');
  if (old) old.remove();

  var w = rail.scrollWidth, h = rail.clientHeight;
  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'hr');
  svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  svg.setAttribute('width', w);
  svg.setAttribute('height', h);
  svg.setAttribute('aria-hidden', 'true');

  var base = rail.getBoundingClientRect().left;
  var top = rail.getBoundingClientRect().top;
  var pts = cards.map(function (c) {
    var r = c.getBoundingClientRect();
    return { x: r.left - base + r.width / 2, y: r.top - top + r.height - 10 };
  });

  var d = '';
  for (var i = 0; i < pts.length - 1; i++) {
    var a = pts[i], b = pts[i + 1];
    var midY = Math.max(a.y, b.y) + 26;
    d += 'M' + a.x + ' ' + a.y + ' Q' + ((a.x + b.x) / 2) + ' ' + midY + ' ' + b.x + ' ' + (b.y - 26) + ' ';
  }

  var ns = 'http://www.w3.org/2000/svg';
  var path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'rgba(22,83,200,.34)');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-dasharray', '5 5');
  path.setAttribute('stroke-linecap', 'round');
  svg.appendChild(path);

  rail.appendChild(svg);
}
