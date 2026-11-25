/* ============================================================
   行迹 · 汕大版  v2.0
   结构：DATA（数据）/ IMG（图片）/ COPY（文案）→ 视图函数 → 事件委托
   动效：触感层 CSS transition（按下/抬起）
        结构层 CSS transition（推入/返回/tab crossfade）
        叙事层 GSAP Timeline（生成三行、diff 逐条）
        交互层 GSAP Draggable+Inertia（候选卡片堆）/ Flip（换位）
   ============================================================ */
(() => {
'use strict';

/* ---------------- IMG：一处换图 ---------------- */
const IMG = {
  nanAoCoast:   'imgs/nan-ao-coast.jpg',
  zongbingFu:   'imgs/zongbing-fu.jpg',
  guangjiBridge:'imgs/guangji-bridge.jpg',
  paifangStreet:'imgs/paifang-street.jpg',
  chaozhouWest: 'imgs/chaozhou-west.jpg',
  chaozhouNight:'imgs/chaozhou-night.jpg',
  xiaogongyuan: 'imgs/xiaogongyuan.jpg',
  queshi:       'imgs/queshi.jpg',
  ferry:        'imgs/shantou-ferry.jpg',
  kaibuMuseum:  'imgs/kaibu-museum.jpg',
  shantouStreet:'imgs/shantou-street.jpg',
  qingAoBay:    'imgs/qing-ao-bay.jpg',
  nanAoBridge:  'imgs/nan-ao-bridge.jpg',
  hanWengong:   'imgs/han-wengong.jpg',
  zongqiu:      'imgs/zongqiu.jpg'
};

/* ---------------- COPY：文案一处改 ---------------- */
const COPY = {
  open: '下午有空，还是整个周末？',
  openSub: '你回一句就行，不用说全。',
  chips: ['明天下午 4 小时', '周末去南澳', '家长来，陪一天'],
  placeholder: '说一句就行，比如「周六两个人，不想太赶」',
  askBudget: {
    halfday: '收到。半天走市区，预算按人均 100 算，还是想压到 50？',
    weekend: '周末去南澳，得住一晚。预算按人均 450 够吗？',
    family:  '陪家长一天，从早到晚。预算按人均 250 算？'
  },
  budgetChips: {
    halfday: ['100 左右', '50 以内', '你定'],
    weekend: ['450 够', '紧一点，380', '你定'],
    family:  ['250 就行', '300 松一点', '你定']
  },
  budgetVal: { halfday: [100, 50, 80], weekend: [450, 380, 420], family: [250, 300, 268] },
  changeChips: ['第二天别太赶', '把海鲜换成别的', '想早点回学校']
};

/* ---------------- DATA：假数据一处改 ---------------- */
/* row: {t,type:'spot'|'transit', ...}  spot: name/dur/cost/indoor/img/why/cat/map */
const DATA = {
  weekend: {
    id: 'weekend',
    title: '周末两日 · 南澳与潮州',
    sub: '11/22 周六 – 11/23 周日 · 2 人',
    hero: IMG.chaozhouNight,
    heroK: '2 天 · 8 个地点',
    budget: 450,
    people: 2,
    days: [
      {
        id: 'd1', name: '南澳环岛', date: '11/22', week: '周六',
        stay: 55,
        rows: [
          { t: '08:10', type: 'transit', label: '校门口 → 南澳', dur: 95, cost: 21,
            note: '161 路 · 8:40 前不堵', to: '南澳' },
          { t: '10:00', type: 'spot', id: 'qingao', name: '青澳湾', dur: 120, cost: 0, indoor: false,
            img: IMG.qingAoBay, why: '上午的光从东边来，沙滩人少一半', map: [.32, .42],
            evi: ['ok', '沙滩免费，厕所在停车场', '走 400 米到观景台'] },
          { t: '12:30', type: 'spot', id: 'haixian', name: '后宅镇 · 海鲜粥', dur: 60, cost: 45, indoor: true,
            img: IMG.shantouStreet, why: '本地人排队的店，午市 13:30 收档', cat: 'food', map: [.5, .55],
            evi: ['ok', '一人一锅，人多要等 15 分钟', '13:30 后厨房收档'] },
          { t: '14:00', type: 'spot', id: 'zongbing', name: '总兵府', dur: 60, cost: 12, indoor: true,
            img: IMG.zongbingFu, why: '潮汕海防的老衙门，室内避午后晒', map: [.6, .4],
            evi: ['ok', '门票 ¥12，学生证半价', '周一闭馆，周日照常'] },
          { t: '17:30', type: 'transit', label: '南澳 → 校门口', dur: 95, cost: 21, backwards: true,
            note: '末班 20:40，21:40 到校', to: '汕大' }
        ]
      },
      {
        id: 'd2', name: '潮州古城', date: '11/23', week: '周日',
        stay: 0,
        rows: [
          { t: '08:30', type: 'transit', label: '汕头站 → 潮州', dur: 55, cost: 28,
            note: '高铁 6 趟/小时，随到随走', to: '潮州' },
          { t: '09:20', type: 'spot', id: 'guangji', name: '广济桥', dur: 90, cost: 20, indoor: false,
            img: IMG.guangjiBridge, why: '八点前上桥人少，十八梭船十点合桥', map: [.28, .5],
            evi: ['ok', '门票 ¥20，桥上不能折返', '十点整梭船合拢，值得等'] },
          { t: '11:20', type: 'spot', id: 'paifang', name: '牌坊街', dur: 90, cost: 0, indoor: false,
            img: IMG.paifangStreet, why: '一路 22 座牌坊，逛到中段就够', map: [.42, .46],
            evi: ['ok', '主街免费，两侧巷子更安静', '中午日头直，带帽子'] },
          { t: '12:40', type: 'spot', id: 'laoke', name: '午饭 · 老柯牛肉', dur: 60, cost: 42, indoor: true,
            img: IMG.shantouStreet, why: '吊龙 3 秒捞起，午市不排号', cat: 'food', map: [.5, .5],
            evi: ['ok', '人均 ¥42，两盘肉一锅汤', '12:40 前到不用等位'] },
          { t: '14:20', type: 'spot', id: 'xihu', name: '西湖公园', dur: 60, cost: 0, indoor: false,
            img: IMG.chaozhouWest, why: '湖心亭看涵碧楼，树荫多', map: [.36, .62],
            evi: ['ok', '免费，园内可借伞', '下午西晒，走北岸'] },
          { t: '16:00', type: 'spot', id: 'fenghuang', name: '凤凰洲', dur: 60, cost: 0, indoor: false,
            img: IMG.chaozhouNight, why: '江边看广济桥亮灯，日落前到', map: [.3, .72],
            evi: ['ok', '免费，江风大', '亮灯 18:10 起，不赶可留'] },
          { t: '17:40', type: 'spot', id: 'shaguo', name: '晚饭 · 潮州海鲜砂锅', dur: 70, cost: 70, indoor: true,
            img: IMG.shantouStreet, why: '砂锅粥一人一锅，海鲜按斤称', cat: 'food', map: [.47, .66],
            evi: ['warn', '人均 ¥70，四人以上才划算', '称重前先问单价'] },
          { t: '19:10', type: 'transit', label: '潮州 → 汕头', dur: 55, cost: 28, backwards: true,
            note: '末班 21:30，赶得上', to: '汕头' }
        ]
      }
    ]
  },

  halfday: {
    id: 'halfday',
    title: '半日 · 汕头老城',
    sub: '11/22 周六 13:00–18:00 · 2 人',
    hero: IMG.xiaogongyuan,
    heroK: '半天 · 5 个地点',
    budget: 100,
    people: 2,
    days: [
      {
        id: 'd1', name: '汕头老城', date: '11/22', week: '周六', stay: 0,
        rows: [
          { t: '13:00', type: 'transit', label: '校门口 → 小公园', dur: 35, cost: 6,
            note: '公交 22 路，车上 25 分钟', to: '小公园' },
          { t: '13:40', type: 'spot', id: 'xiaogongyuan', name: '小公园骑楼', dur: 70, cost: 0, indoor: false,
            img: IMG.xiaogongyuan, why: '骑楼阴凉，午后不用打伞', map: [.4, .46],
            evi: ['ok', '免费，中山纪念亭在中心', '周边巷子比主街好拍'] },
          { t: '15:00', type: 'spot', id: 'zongqiu', name: '老妈宫粽球', dur: 30, cost: 24, indoor: true,
            img: IMG.zongqiu, why: '一只粽球两个人分，配功夫茶', cat: 'food', map: [.45, .5],
            evi: ['ok', '人均 ¥12，甜咸各一', '下午三点后不排队'] },
          { t: '15:50', type: 'spot', id: 'kaibu', name: '开埠文化馆', dur: 60, cost: 0, indoor: true,
            img: IMG.kaibuMuseum, why: '免费，空调足，看汕头开埠史', map: [.5, .56],
            evi: ['ok', '免费，周一闭馆', '四点半停止入场'] },
          { t: '17:00', type: 'spot', id: 'ferry', name: '广场轮渡', dur: 30, cost: 2, indoor: false,
            img: IMG.ferry, why: '一块钱过海，日落最好的位置在船尾', map: [.55, .62],
            evi: ['ok', '单程 ¥1，刷码上船', '17:20 那班能赶上海上落日'] },
          { t: '17:45', type: 'spot', id: 'guozi', name: '晚饭 · 老姿娘粿汁', dur: 45, cost: 40, indoor: true,
            img: IMG.shantouStreet, why: '粿汁配卤味，学生在校门口吃的那口', cat: 'food', map: [.52, .66],
            evi: ['ok', '人均 ¥20，加卤蛋 ¥3', '17:30 后座位紧张'] },
          { t: '18:50', type: 'transit', label: '小公园 → 校门口', dur: 35, cost: 6, backwards: true,
            note: '末班 22:10，19:25 到校', to: '汕大' }
        ]
      }
    ]
  },

  family: {
    id: 'family',
    title: '陪家长 · 潮州一日',
    sub: '11/23 周日 08:30–20:30 · 3 人',
    hero: IMG.guangjiBridge,
    heroK: '1 天 · 6 个地点',
    budget: 250,
    people: 3,
    days: [
      {
        id: 'd1', name: '潮州古城', date: '11/23', week: '周日', stay: 0,
        rows: [
          { t: '08:30', type: 'transit', label: '汕头站 → 潮州', dur: 55, cost: 28,
            note: '高铁 6 趟/小时，长辈走无障碍通道', to: '潮州' },
          { t: '09:20', type: 'spot', id: 'guangji2', name: '广济桥', dur: 100, cost: 20, indoor: false,
            img: IMG.guangjiBridge, why: '桥面有台阶，长辈走中间那道', map: [.3, .5],
            evi: ['warn', '台阶 12 级，没有坡道', '十点梭船合拢，值得等'] },
          { t: '11:20', type: 'spot', id: 'paifang2', name: '牌坊街', dur: 90, cost: 0, indoor: false,
            img: IMG.paifangStreet, why: '平路，两侧有骑楼可歇脚', map: [.42, .46],
            evi: ['ok', '全程平路，遮阴一半', '中段有洗手间'] },
          { t: '12:50', type: 'spot', id: 'laoke2', name: '午饭 · 老柯牛肉', dur: 70, cost: 42, indoor: true,
            img: IMG.shantouStreet, why: '有包间，能坐下来慢慢吃', cat: 'food', map: [.5, .5],
            evi: ['ok', '有包间，提前 20 分钟订', '人均 ¥42'] },
          { t: '14:20', type: 'spot', id: 'xihu2', name: '西湖公园', dur: 70, cost: 0, indoor: false,
            img: IMG.chaozhouWest, why: '公园有长椅，走累了随时坐', map: [.36, .62],
            evi: ['ok', '有长椅与洗手间', '沿湖一圈 1.8 公里'] },
          { t: '16:00', type: 'spot', id: 'fenghuang2', name: '凤凰洲', dur: 60, cost: 0, indoor: false,
            img: IMG.chaozhouNight, why: '江边开阔，拍照不挤', map: [.3, .72],
            evi: ['ok', '免费，江风大', '傍晚返程前留 20 分钟'] },
          { t: '17:40', type: 'spot', id: 'shaguo2', name: '晚饭 · 潮州砂锅粥', dur: 75, cost: 88, indoor: true,
            img: IMG.shantouStreet, why: '三个人一锅够吃，能加青菜', cat: 'food', map: [.47, .66],
            evi: ['ok', '一锅 ¥88，够三人', '口味可做清淡'] },
          { t: '19:20', type: 'transit', label: '潮州 → 汕头', dur: 55, cost: 28, backwards: true,
            note: '末班 21:30，20:15 到家', to: '汕头' }
        ]
      }
    ]
  }
};

/* 改线剧本：周末第二天的两处调整 */
const CHANGE = {
  trip: 'weekend',
  dayIndex: 1,
  after: '14:20',
  shift: 30,
  from: 'shaguo',
  to: { id: 'zongqiu2', name: '老妈宫粽球', dur: 45, cost: 25, indoor: true,
        img: IMG.zongqiu, why: '甜咸各一，人均 25，比砂锅轻', cat: 'food', map: [.52, .6],
        evi: ['ok', '人均 ¥25，甜咸各一', '走 8 分钟到，不用打车'] }
};

/* ---------------- 小工具 ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fromMin = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const money = n => '¥' + n;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- 图标 ---------------- */
const I = {
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M20 12a7 7 0 0 1-7 7H9l-4 3v-4.2A7 7 0 0 1 13 5a7 7 0 0 1 7 7Z"/></svg>',
  route: '<svg viewBox="0 0 24 24"><path d="M9.5 6h9M9.5 12h9M9.5 18h9"/><circle cx="5" cy="6" r="1.3"/><circle cx="5" cy="12" r="1.3"/><circle cx="5" cy="18" r="1.3"/></svg>',
  wallet: '<svg viewBox="0 0 24 24"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H18v3"/><rect x="4" y="8.5" width="16" height="10.5" rx="2.5"/><path d="M16 13.7h1.6"/></svg>',
  dots: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M9 5.5 15.5 12 9 18.5"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M5.5 9 12 15.5 18.5 9"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V4"/><path d="m8 7.5 4-3.5 4 3.5"/><path d="M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M5 12h13"/><path d="m12.5 6 6 6-6 6"/></svg>',
  bus: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="14" rx="3"/><path d="M5 12h14"/><circle cx="8.5" cy="18.5" r="1.4"/><circle cx="15.5" cy="18.5" r="1.4"/></svg>',
  rain: '<svg viewBox="0 0 24 24"><path d="M7 15a4 4 0 0 1 .6-8 5.5 5.5 0 0 1 10.3 1.6A3.5 3.5 0 0 1 17.5 15H7Z"/><path d="M9 18.5 8 21M13 18.5 12 21M17 18.5 16 21"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4.4l2.8 1.8"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M4 9h13l-3-3"/><path d="M20 15H7l3 3"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 4.5 21 19H3z"/><path d="M12 10v4M12 17h.01"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>'
};

/* ---------------- 状态 ---------------- */
Object.keys(I).forEach(k => { if (typeof I[k] === 'string') I[k] = I[k].replace('<svg', '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"'); });

const S = {
  tab: 'plan',
  stack: [],              // 'day' | 'export' | 'route'
  dayIndex: 0,
  tripId: null,           // 当前 trip key
  repl: {},               // pointId -> candidate
  shift: {},              // rowKey -> minutes
  budget: null,           // 用户选的预算
  changed: false,
  seg: 'plan',
  pv: 'all',
  plan: null,
  picks: [], ask: false,
  // 行程页分段：plan | timeline
  checksOpen: false,
  weatherGone: false,
  catOpen: {},
  menu: false,
  mePage: null,
  pal: null,
  confirm: null,
  msgs: [],
  phase: 'open',          // open | ask | gen | done
  chips: COPY.chips.slice(),
  typing: false,
  lastKey: '',
  scroll: {},
  stackOpen: false,
  stackPoint: null,
  miniOpen: false,
  log: [],
  toastTimer: null,
  genTimer: null,
  busy: false
};

/* ---------------- 计算层 ---------------- */
function trip() { return S.tripId ? DATA[S.tripId] : null; }
function rowsOf(di, d = trip()) {
  if (!d) return [];
  const day = d.days[di];
  if (!day) return [];
  return day.rows.map((r, i) => {
    const rk = day.id + ':' + (r.id || 'x' + i);
    const sh = S.shift[rk] || 0;
    let base = r;
    if (r.type === 'spot' && S.repl[r.id]) {
      const c = S.repl[r.id];
      base = Object.assign({}, r, { name: c.name, cost: c.cost, dur: c.dur, why: c.why, img: c.img, indoor: c.indoor, evi: c.evi, replaced: c });
    }
    const start = toMin(base.t) + sh;
    return Object.assign({}, base, { rk, start, end: start + base.dur, t: fromMin(start) });
  });
}
function dayTotal(di, d = trip()) {
  if (!d) return 0;
  const day = d.days[di];
  const spent = rowsOf(di, d).reduce((a, r) => a + (r.cost || 0), 0);
  return spent + (day.stay || 0);
}
function tripTotal(d = trip()) {
  if (!d) return 0;
  return d.days.reduce((a, _, i) => a + dayTotal(i, d), 0) + (S.extra || 0);
}
function catSum(d = trip()) {
  const out = { food: 0, transit: 0, stay: 0, ticket: 0 };
  if (!d) return out;
  d.days.forEach((day, di) => {
    rowsOf(di, d).forEach(r => {
      if (r.type === 'transit') out.transit += r.cost;
      else if (r.cat === 'food') out.food += r.cost;
      else if (r.cost > 0) out.ticket += r.cost;
    });
    out.stay += day.stay || 0;
  });
  out.food += (S.extra || 0);
  return out;
}
function spotCount(d = trip()) {
  if (!d) return 0;
  return d.days.reduce((a, _, i) => a + rowsOf(i, d).filter(r => r.type === 'spot').length, 0);
}
function daySpan(di, d = trip()) {
  const rs = rowsOf(di, d);
  if (!rs.length) return ['--:--', '--:--'];
  return [rs[0].t, fromMin(rs[rs.length - 1].end)];
}
function budgetNow() { return S.budget || (trip() ? trip().budget : 0); }

/* ---------------- 视觉件 ---------------- */
function icon(name, cls) {
  return '<span class="' + (cls || '') + '">' + (I[name] || '') + '</span>';
}
function eviHTML(e, cls) {
  if (!e) return '';
  return '<div class="evi ' + (e[0] === 'ok' ? '' : e[0]) + (cls ? ' ' + cls : '') + '">' +
    '<i class="bar"></i><div class="tx"><b>' + esc(e[1]) + '</b><span>' + esc(e[2]) + '</span></div></div>';
}
function trackHTML(pct, cls) {
  return '<div class="track ' + (cls || '') + '"><i style="width:' + Math.max(0, Math.min(100, pct)) + '%"></i></div>';
}
function moneyCard(d) {
  const total = tripTotal(d), bud = budgetNow() || 450, left = bud - total;
  const pct = Math.round(total / bud * 100);
  const over = left < 0;
  return '<div class="money">' +
    '<div class="top"><div><div class="lb">人均花费</div>' +
      '<div class="big"><em>¥</em><b class="num">' + total + '</b></div></div>' +
      '<div class="rt"><div class="r1">预算 ' + money(bud) + '</div>' +
      '<div class="r2 num" style="color:' + (over ? 'var(--red)' : 'var(--ink)') + '">' +
        (over ? '超 ' + money(-left) : '余 ' + money(left)) + '</div></div></div>' +
    trackHTML(pct, over ? 'over' : '') +
    '<div class="foot"><span>已用 ' + pct + '%</span><span>' + d.people + ' 人合计 ' +
      money(total * d.people) + '</span></div></div>';
}

/* ---------------- 头部 ---------------- */
function header(opt) {
  opt = opt || {};
  const acts = opt.acts || '';
  const dot = opt.dot ? '<i class="hd-dot" style="--ac:' + opt.dot + '"></i>' : '';
  return '<header class="hd"><div class="hd-row">' +
    (opt.back
      ? '<button class="iconbtn" data-act="back" aria-label="返回">' + I.back + '</button>'
      : '<div class="brand"><i></i><b>行迹</b></div>') +
    (opt.mid ? '<div class="brand"><b style="letter-spacing:.04em;font-size:13px;color:var(--muted)">' + esc(opt.mid) + '</b></div>' : '') +
    '<div class="hd-acts">' + acts +
      '<button class="iconbtn" data-act="menu" aria-label="更多">' + I.dots + '</button></div>' +
    '</div>' + (opt.title ? '<div class="hd-title"><h1>' + dot + esc(opt.title) + '</h1>' +
      (opt.sub ? '<p class="num">' + esc(opt.sub) + '</p>' : '') + '</div>' : '') +
    (S.menu ? menuHTML() : '') + '</header>';
}
function menuHTML() {
  const savedHere = S.stack[0] === 'trip' && (S.trips || []).some(t => t.id === (S.tripId || 'weekend'));
  const items = [
    ...(savedHere ? [['取消保存这份行程', 'trip-unsave', false]] : []),
    ['直接看成品行程', 'demo-trip', false],
    ['演示网络失败', 'demo-fail', false],
    ['关于行迹', 'about', false]
  ];
  return '<div class="menu' + (S.menu ? ' on' : '') + '" id="menu">' +
    items.map(it => '<button class="it" data-act="' + it[1] + '">' + it[0] + '</button>').join('') +
    '<div class="hr"></div>' +
    '<button class="it" data-act="close-all">收起</button></div>';
}
function syncTabbar(){
  const tb = $('#tabbar'); if (!tb) return;
  const tabs = [].slice.call(tb.querySelectorAll('.tb'));
  const activeTab = S.tab === 'chat'
    ? (S.stack.length ? 'trips' : '')
    : S.tab;
  tabs.forEach(x => x.classList.toggle('on', x.dataset.tab === activeTab));
  const on = tabs.filter(x => x.classList.contains('on'))[0];
  const pill = tb.querySelector('.pill');
  if (!pill) return;
  if (!on) { pill.style.opacity = 0; return; }
  pill.style.opacity = 1;
  pill.style.width = on.offsetWidth + 'px';
  pill.style.transform = 'translateX(' + on.offsetLeft + 'px)';
}

function tabbarHTML() {
  const userIco = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20c1.3-3.6 4-5.4 7.2-5.4S17.9 16.4 19.2 20"/></svg>';
  const tabs = [['plan', '计划', I.pin], ['trips', '行程', I.route], ['me', '我的', userIco]];
  return '<div class="dock" id="tabbar"><div class="caps"><i class="pill" id="pill"></i>' + tabs.map(t =>
    '<button class="tb' + (S.tab === t[0] && !S.stack.length ? ' on' : '') + '" data-act="tab" data-tab="' + t[0] + '">' +
    t[2] + '<span>' + t[1] + '</span></button>').join('') + '</div>' +
    '<button class="ai" data-act="ai" aria-label="问 AI">' + I.chat + '</button></div>';
}

/* ---------------- 屏 1：对话 ---------------- */
function msgHTML(m, i) {
  const id = ' data-flip-id="m' + i + '"';
  if (m.role === 'me') {
    return '<div class="msg me"' + id + '><div class="bd"><div class="bub">' + esc(m.text) + '</div></div></div>';
  }
  if (m.kind === 'gen') return genHTML(m).replace('<div class="msg"', '<div class="msg"' + id);
  if (m.kind === 'result') return resultHTML(m).replace('<div class="msg"', '<div class="msg"' + id);
  if (m.kind === 'diff') return diffHTML(m).replace('<div class="msg"', '<div class="msg"' + id);
  if (m.kind === 'error') return errHTML(m).replace('<div class="msg"', '<div class="msg"' + id);
  return '<div class="msg"' + id + '><div class="av"><i></i></div><div class="bd">' +
    (m.who ? '<div class="who">' + m.who + '</div>' : '') +
    '<div class="bub">' + esc(m.text || '') + '</div></div></div>';
}
function genHTML(m) {
  const rows = m.steps.map((s, k) =>
    '<div class="gen-row" data-step="' + k + '"><i class="mk"></i><div class="tx">' + s + '</div></div>').join('');
  return '<div class="msg"><div class="av"><i></i></div><div class="bd">' +
    '<div class="gen" id="genCard"><div class="gen-h"><b>正在排</b><em id="genPct">0%</em></div>' +
    '<div class="gen-b">' + rows +
      '<div class="gen-bar">' + trackHTML(0) + '<div class="gen-meta"><span id="genPct2">0%</span>' +
      '<span id="genEta">还需 8 秒</span></div></div></div></div>' +
    '<div class="gen-acts"><button class="btn btn-g btn-s" data-act="peek">先看已生成的</button>' +
    '<button class="gen-stop" data-act="gen-stop">停止</button></div>' +
    '</div></div>';
}
function resultHTML(m) {
  const d = trip();
  return '<div class="msg"><div class="av"><i></i></div><div class="bd">' +
    '<div class="bub">' + esc(m.text) + '</div>' +
    '<div class="rc"><div class="rc-img"><img src="' + d.hero + '" alt="' + esc(d.title) + '"></div>' +
    '<div class="rc-b"><div class="k">' + esc(d.heroK) + '</div><h3>' + esc(d.title) + '</h3>' +
    '<div class="m">' + esc(d.sub) + ' · 人均 <b>' + money(tripTotal(d)) + '</b></div>' +
    '<button class="rc-go" data-act="open-trip">看看行程' + I.chev + '</button></div></div>' +
    (m.hint ? '<div class="hint">' + esc(m.hint) + '</div>' : '') + '</div></div>';
}
function diffHTML(m) {
  const d = trip();
  return '<div class="msg"><div class="av"><i></i></div><div class="bd">' +
    '<div class="bub">' + esc(m.text) + '</div>' +
    '<div class="diff" id="diffCard">' +
      '<div class="diff-h"><b>保留 ' + m.keep + '</b><span>· 时间后移 1 段</span><span>· 替换 1 处</span>' +
        '<span class="money">人均 ' + money(m.before) + ' → ' + money(m.after) + '</span></div>' +
      '<div class="diff-rows">' +
        m.rows.map((r, k) => '<div class="drow" data-drow="' + k + '">' + r + '</div>').join('') +
      '</div>' +
      '<div class="diff-f">' +
        '<button class="btn btn-g" data-act="undo-change">撤销</button>' +
        '<button class="btn btn-p" data-act="apply-change">就按这个</button>' +
      '</div></div>' + '</div></div>';
}
function errHTML() {
  return '<div class="msg"><div class="av"><i></i></div><div class="bd">' +
    '<div class="err"><h4>' + I.warn + '连不上服务器</h4>' +
    '<p>行程已经存在本地，改动也还在。网络恢复后会自动同步，不会覆盖你在别处改的内容。</p>' +
    '<button class="btn btn-p" data-act="retry">重试一次</button></div>' +
    '<div class="hint">上次同步 · 今天 09:07' + (trip() ? ' · 本地副本 ' + spotCount(trip()) + ' 个地点' : '') + '</div></div></div>';
}
function composerHTML(off) {
  return '<div class="composer' + (off ? ' off' : '') + '"><div class="box">' +
    '<input id="inp" type="text" placeholder="' + COPY.placeholder + '" autocomplete="off" enterkeyhint="send">' +
    '</div><button class="send off" data-act="send" id="sendBtn" aria-label="发送">' + I.send + '</button></div>';
}
function viewChat() {
  const list = S.msgs.map(msgHTML).join('');
  const intro = (S.msgs.length <= 1) ? '<div class="intro"><h1>问一句，<br>我来排。</h1></div>' : '';
  return '<div class="view view-chat" data-view="chat">' +
    header({ acts: '', back: true }) +
    intro + '<div class="chat-scroll" id="scroller">' + list + '</div>' +
    '<div class="chat-foot" id="chatFoot"></div>' + composerHTML(S.phase === 'gen') +
    '</div>';
}

/* 片区色：首屏卡、行程日卡、单日页、片区页共用同一份 */
const AREA_C = { '南澳': '#C2543C', '潮州': '#1E5C4B', '汕头': '#8A6A2F' };
function areaOf(s) {
  const t = s || '';
  for (const k in AREA_C) if (t.indexOf(k) >= 0) return k;
  return '';
}
function areaAc(s) { return AREA_C[areaOf(s)] || 'var(--green)'; }

/* ---------------- 屏 2：行程总览 ---------------- */
function viewTrip() {
  const d = trip();
  if (!d) return emptyTrip();
  const total = tripTotal(d), bud = budgetNow(), left = bud - total;
  const checks = [
    ['ok', '末班车对得上', '南澳 → 校门口 20:40 发车，21:40 到'],
    ['ok', '换乘都在 40 分钟内', '最长 38 分钟（潮州 → 汕头）'],
    [left < 0 ? 'warn' : 'ok', left < 0 ? '超出预算 ' + money(-left) : '人均在预算内',
      '人均 ' + money(total) + ' / 预算 ' + money(bud)]
  ];
  const warnCount = checks.filter(c => c[0] !== 'ok').length + ((S.weatherGone || d.days.length < 2) ? 0 : 1);
  const head = header({
    back: true,
    acts: '<button class="iconbtn" data-act="export" aria-label="导出">' + I.share + '</button>'
  }) +
    '<div class="hero"><img src="' + d.hero + '" alt="">' +
    '<div class="ov"></div><div class="badge">' + d.days.length + ' 天 · ' + spotCount(d) + ' 个地点</div>' +
    '<div class="tx"><h2>' + esc(d.title) + '</h2>' +
    '<p>' + esc(d.sub) + '</p></div></div>';

  const seg = '<div class="seg"><button class="' + (S.seg === 'plan' ? 'on' : '') + '" data-act="seg" data-seg="plan">行程</button>' +
    '<button class="' + (S.seg === 'timeline' ? 'on' : '') + '" data-act="seg" data-seg="timeline">决策时间线</button></div>';

  if (S.seg === 'timeline') {
    const tight = header({
      back: true,
      acts: '<button class="iconbtn" data-act="export" aria-label="导出">' + I.share + '</button>'
    }) +
      '<div class="phead"><h2>' + esc(d.title) + '</h2>' +
      '<p>' + esc(d.sub) + ' · 人均 ' + money(total) + '</p></div>';
    return '<div class="view" data-view="trip">' + tight + seg + timelineHTML() + '</div>';
  }

  const strip = '<div class="strip">' +
    '<button class="strip-btn ' + (warnCount ? 'warn' : '') + (S.checksOpen ? ' open' : '') + '" data-act="checks">' +
      '<i class="dot"></i><div class="tx"><b>' + (checks.length + ((S.weatherGone || d.days.length < 2) ? 0 : 1)) + ' 项校验 · ' +
      (warnCount ? warnCount + ' 项需注意' : '全部通过') + '</b>' +
      '<span>' + ['末班车', '换乘', '预算'].concat((S.weatherGone || d.days.length < 2) ? [] : ['天气']).join(' · ') + '</span></div>' +
      '<span class="ch">' + I.down + '</span></button>' +
    (S.checksOpen ? '<div class="checks">' + checks.map(c =>
      '<div class="check ' + (c[0] === 'ok' ? '' : c[0]) + '"><span class="mk">' + (c[0] === 'ok' ? '✓' : '△') + '</span>' +
      '<div><b>' + esc(c[1]) + '</b><span>' + esc(c[2]) + '</span></div></div>').join('') + '</div>' : '') +
    '</div>';

  const weather = (S.weatherGone || d.days.length < 2) ? '' :
    '<button class="weather" data-act="weather"><svg viewBox="0 0 24 24">' +
    '<path d="M7 15a4 4 0 0 1 .6-8 5.5 5.5 0 0 1 10.3 1.6A3.5 3.5 0 0 1 17.5 15H7Z"/>' +
    '<path d="M9 18.5 8 21M13 18.5 12 21M17 18.5 16 21"/></svg>' +
    '<div class="tx">D2 14:00–18:00 中雨 · 2 个室外地点</div>' +
    '<div class="go">改线</div></button>';

  const days = '<div class="daylist">' + d.days.map((day, i) => {
    const [a, b] = daySpan(i, d);
    return '<button class="daycard" data-act="day" data-i="' + i + '" style="--ac:' + areaAc(day.name) + '">' +
      '<div class="d">D' + (i + 1) + '</div>' +
      '<div class="tx"><b>' + esc(day.name) + '</b>' +
      '<span>' + esc(day.date + ' ' + day.week) + ' · ' + a + '–' + b + ' · ' +
      rowsOf(i, d).filter(r => r.type === 'spot').length + ' 个地点</span></div>' +
      '<div class="amt">' + money(dayTotal(i, d)) + '</div>' +
      '<span class="ch">' + I.chev + '</span></button>';
  }).join('') + '</div>';

  const saved = (S.trips || []).some(t => t.id === (S.tripId || 'weekend'));
  const bar = '<div class="tripbar"><div class="tb-l"><b>人均 ' + money(total) + '</b>' +
    '<span>' + d.people + ' 人 · ' + spotCount(d) + ' 个地点 · ' +
    (left >= 0 ? '预算余 ' + money(left) : '超预算 ' + money(-left)) + '</span></div>' +
    (saved
      ? '<button class="btn-ghost btn-saved" data-act="goto-trips">已保存 · 去看</button>'
      : '<button class="btn-dark" data-act="save-trip">确认这份行程</button>') + '</div>';

  return '<div class="view" data-view="trip">' + head + seg +
    moneyCard(d) + strip + weather +
    '<div class="sect"><h2>行程</h2><span class="num">' + d.days.length + ' 天 · ' + spotCount(d) + ' 个地点</span></div>' +
    days +
    '<div class="hint" style="padding:14px 16px 10px">数字由地点花费自动累加，改线或替换后即时重算。</div>' +
    bar +
    '</div>';
}
function emptyTrip() {
  return '<div class="view" data-view="trip">' + header({}) +
    '<div class="empty" style="height:calc(100% - 46px)">' +
    '<svg class="rg" viewBox="0 0 96 96" fill="none"><circle cx="48" cy="48" r="46" stroke="var(--line)"/>' +
    '<circle cx="48" cy="48" r="30" stroke="var(--line-2)" stroke-dasharray="3 5"/>' +
    '<circle cx="48" cy="48" r="14" stroke="var(--line)"/>' +
    '<path d="M48 41a5 5 0 0 1 5 5c0 4-5 8-5 8s-5-4-5-8a5 5 0 0 1 5-5Z" stroke="var(--green)" stroke-width="1.4"/></svg>' +
    '<h3>还没有行程</h3><p>去对话里说一句就行，比如「周末去南澳」。<br>AI 会先问你一件事，然后排。</p>' +
    '<button class="btn btn-p" data-act="tab" data-tab="chat">去说一句</button></div></div>';
}

/* ---------------- 屏 3：单日详情 ---------------- */
function mapSVG(di) {
  const rs = rowsOf(di).filter(r => r.map);
  const pts = rs.map((r, i) => {
    const x = 30 + r.map[0] * 310, y = 26 + r.map[1] * 140;
    return { x, y, n: i + 1, name: r.name, id: r.id };
  });
  const path = pts.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
  const roads = S.tripId === 'weekend' && di === 0
    ? '<path d="M0 150 Q90 120 190 138 T370 120" stroke="var(--map-road)" stroke-width="1" fill="none"/>' +
      '<path d="M60 200 Q80 120 150 60" stroke="var(--map-road)" stroke-width="1" fill="none"/>'
    : '<path d="M0 70 Q120 60 200 92 T370 74" stroke="var(--map-road)" stroke-width="1" fill="none"/>' +
      '<path d="M120 0 Q150 90 130 200" stroke="var(--map-road)" stroke-width="1" fill="none"/>';
  const water = S.tripId === 'weekend' && di === 0
    ? '<path d="M0 0H370V34C300 62 240 40 186 62 130 84 74 62 0 78Z" fill="var(--sea)"/>'
    : '<path d="M0 200V168c70-16 130 6 196-8s114-30 174-14v54Z" fill="var(--sea)"/>';
  const label = pts.map(p => '<text x="' + p.x + '" y="' + (p.y + 20) + '" font-size="8.5" fill="var(--map-ink)" text-anchor="middle">' + esc(p.name.slice(0, 6)) + '</text>').join('');
  const nodes = pts.map(p => '<g><circle cx="' + p.x + '" cy="' + p.y + '" r="8" fill="#fff" stroke="var(--green)" stroke-width="1.3"/>' +
    '<text x="' + p.x + '" y="' + (p.y + 3) + '" font-size="8" fill="var(--green)" text-anchor="middle" font-weight="600">' + p.n + '</text></g>').join('');
  const origin = '<g><circle cx="22" cy="176" r="5" fill="var(--ink)"/><text x="32" y="179" font-size="8.5" fill="var(--ink)">汕大</text></g>';
  return '<svg viewBox="0 0 370 200" preserveAspectRatio="xMidYMid slice">' +
    '<rect width="370" height="200" fill="var(--map-land)"/>' + water + roads +
    '<path d="M22 176 ' + (pts.length ? 'L' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1) : '') + '" fill="none" stroke="var(--green)" stroke-width="1" stroke-dasharray="2 4" opacity=".38"/>' +
    '<path d="' + path + '" fill="none" stroke="var(--green)" stroke-width="1.2" stroke-dasharray="4 4" opacity=".55"/>' +
    nodes + label + origin + '</svg>';
}
function viewDay() {
  const d = trip(); if (!d) return emptyTrip();
  const di = S.dayIndex, day = d.days[di];
  const rs = rowsOf(di);
  const [a, b] = daySpan(di);
  const spots = rs.filter(r => r.type === 'spot');
  const outdoor = spots.filter(r => !r.indoor).length;
  const head = '<div class="view" data-view="day" data-key="day' + di + '">' +
    header({ back: true, dot: areaAc(day.name), title: day.name, sub: 'D' + (di + 1) + ' · ' + day.date + ' ' + day.week + ' · ' + a + '–' + b });

  const dayPicks = spots.map(r => PLACE[r.id] || r).filter(x => x && x.map);
  const map = '<div class="hm" style="margin:0 16px" id="mapwrap">' + handMap(dayPicks) +
    '<div class="cap"><span class="stamp red">手绘 · 示意图</span></div>' +
    '<button class="zoom" data-act="mapzoom">展开地图</button></div>';

  const sum = '<div class="dsum"><div><div class="k">当天人均</div><div class="v num">¥' + dayTotal(di) + '</div></div>' +
    '<div><div class="k">地点数</div><div class="v num">' + spots.length + '<small>个</small></div></div>' +
    '<div><div class="k">室外</div><div class="v num">' + outdoor + '<small>处</small></div></div></div>';

  /* 时刻表：卡片挂在刻度上，空隙里补 30 分钟短刻度 */
  let tl = '<div class="tt" id="tt">';
  rs.forEach((r, i) => {
    tl += '<div class="trow ' + (r.type === 'transit' ? 'transit' : '') + '" data-row="' + r.rk + '">' +
      '<div class="tt-time">' + r.t + '</div>' +
      '<div class="tt-body">' +
      (r.type === 'transit' ? transitHTML(r) : pcHTML(r, i)) +
      '</div></div>';
  });
  tl += '</div>';
  return head + map + sum + tl + '<div class="pb"></div></div>';
}
function transitHTML(r) {
  return '<div class="tr"><span class="ic">' + I.bus + '</span>' +
    '<div class="tx"><b>' + esc(r.label) + '</b><span>' + r.dur + ' 分钟 · ' + esc(r.note) + '</span></div>' +
    '<div class="amt num">' + money(r.cost) + '</div></div>';
}
function pcHTML(r, i) {
  return '<article class="pc" data-act="point" data-id="' + (r.id || '') + '">' +
    '<div class="cov"><img src="' + r.img + '" alt="' + esc(r.name) + '" loading="lazy">' +
    '<span class="idx">' + (i + 1) + '</span>' +
    '<span class="io">' + (r.indoor ? '室内' : '室外') + '</span></div>' +
    '<div class="bd"><h3>' + esc(r.name) + '<span class="p num">' + (r.cost ? money(r.cost) : '免费') + '</span></h3>' +
    '<div class="met">' + r.dur + ' 分钟 · ' + (r.cost ? '人均 ' + money(r.cost) : '不需要门票') + ' · ' +
    (r.cat === 'food' ? '吃饭' : '游玩') + (r.replaced ? ' · 已替换' : '') + '</div>' +
    '<div class="why">' + esc(r.why || '') + '</div>' +
    (r.evi ? eviHTML(r.evi) : '') +
    '<div class="acts">' +
      '<button class="ad" data-act="accept" data-id="' + r.id + '">' + I.check + ' 采纳</button>' +
      '<button data-act="swap" data-id="' + r.id + '">' + I.swap + ' 替换</button>' +
      '<button class="rt" data-act="mini" data-id="' + r.id + '">' + I.clock + ' 改时间</button>' +
    '</div></div></article>';
}

/* ---------------- 屏 4：改线确认 ---------------- */
function viewRoute() {
  const d = trip();
  if (!d) return emptyTrip();
  const di = CHANGE.dayIndex;
  const day = d.days[di];
  const rs = rowsOf(di);
  const before = tripTotal(d);
  const oldRow = rs.find(r => r.id === CHANGE.from) || rs.find(r => r.id === 'shaguo');
  const newCost = CHANGE.to.cost;
  const after = before - ((oldRow ? oldRow.cost : 0) - newCost);
  const rows = rs.filter(r => r.type === 'spot').length;
  return '<div class="view" data-view="route">' +
    header({ back: true, mid: '改线确认' }) +
    '<div class="hd-title" style="padding:0 16px 12px"><h1>改之前先看一眼</h1>' +
    '<p>' + esc(day.date + ' ' + day.week + ' · ' + day.name) + '</p></div>' +
    '<div style="margin:0 16px;display:flex;gap:8px">' +
      '<div class="card" style="flex:1;padding:12px 13px"><div class="lb" style="font-size:10px;color:var(--muted)">现在</div>' +
      '<div class="num" style="font-size:26px;font-weight:700;letter-spacing:-.02em;margin-top:3px">' + money(dayTotal(di)) + '</div>' +
      '<div style="font-size:11px;color:var(--muted);margin-top:2px">人均 · 当天</div></div>' +
      '<div class="card" style="flex:1;padding:12px 13px;border-color:#E4CDA4"><div class="lb" style="font-size:10px;color:var(--amber-ink)">改完</div>' +
      '<div class="num" style="font-size:26px;font-weight:700;letter-spacing:-.02em;margin-top:3px">' + money(dayTotalAfter()) + '</div>' +
      '<div style="font-size:11px;color:var(--muted);margin-top:2px">人均 · 当天</div></div>' +
    '</div>' +
    '<div class="sect"><h2>逐条</h2><span>保留 ' + (rows - 3) + ' · 调整 2 · 替换 1</span></div>' +
    '<div style="margin:0 16px" class="diff-rows">' +
      '<div class="drow show" style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:11px 13px 11px 15px;margin-bottom:8px">' +
        '<div><span class="from">' + (oldRow ? oldRow.t : '17:40') + ' ' + (oldRow ? oldRow.name : '潮州海鲜砂锅') + '</span>' +
        '<div class="to" style="margin-top:3px">' + esc(CHANGE.to.name) + '</div>' +
        '<div style="font-size:11px;color:var(--muted);margin-top:4px">人均 ' + money(newCost) + ' · ' + CHANGE.to.why + '</div></div>' +
        '<span class="tag">替换</span></div>' +
      '<div class="drow show" style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:11px 13px 11px 15px;margin-bottom:8px">' +
        '<div><span class="to">' + CHANGE.after + ' 之后整体后移 30 分钟</span>' +
        '<div style="font-size:11px;color:var(--muted);margin-top:4px">末班 21:30，后移后仍有 40 分钟余量</div></div>' +
        '<span class="tag">调整</span></div>' +
      '<div class="drow show" style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:11px 13px 11px 15px">' +
        '<div><span class="to">其余 ' + (rows - 3) + ' 个地点不动</span>' +
        '<div style="font-size:11px;color:var(--muted);margin-top:4px">广济桥 · 牌坊街 · 老柯牛肉</div></div>' +
        '<span class="tag">保留</span></div>' +
    '</div>' +
    '<div class="sect"><h2>证据</h2></div>' +
    '<div style="margin:0 16px;display:flex;flex-direction:column;gap:8px">' +
      eviHTML(['ok', '末班车 21:30 · 潮州 → 汕头 55 分钟', '后移 30 分钟后，19:40 出发仍有 50 分钟余量']) +
      eviHTML(['warn', '人均从 ' + money(dayTotal(di)) + ' 降到 ' + money(dayTotalAfter()), '省下的钱够在南澳加一顿夜宵']) +
    '</div>' +
    '<div style="margin:16px;display:flex;gap:8px">' +
      '<button class="btn btn-g" style="flex:1" data-act="back">先不改</button>' +
      '<button class="btn btn-p" style="flex:1.4" data-act="apply-change">就按这个改</button>' +
    '</div><div class="pb"></div></div>';
}
function dayTotalAfter() {
  const d = trip(); const di = CHANGE.dayIndex;
  const rs = rowsOf(di);
  let total = dayTotal(di);
  const old = rs.find(r => r.id === CHANGE.from);
  if (old) total = total - old.cost + CHANGE.to.cost;
  return total;
}

/* ---------------- 屏 5：预算 ---------------- */
function viewBudget() {
  const d = trip();
  if (!d) return '<div class="view" data-view="budget">' + header({}) + emptyBudget() + '</div>';
  const total = tripTotal(d), bud = budgetNow(), left = bud - total, pct = Math.round(total / bud * 100);
  const cs = catSum(d);
  const cats = [
    ['餐饮', cs.food, 'food', 'food'],
    ['交通', cs.transit, 'transit', 'transit'],
    ['住宿', cs.stay, 'stay', 'stay'],
    ['门票', cs.ticket, 'ticket', 'ticket']
  ];
  const max = Math.max.apply(null, cats.map(c => c[1])) || 1;
  const catHTML = '<div class="catlist">' + cats.map(c => {
    const open = !!S.catOpen[c[2]];
    const p = Math.round(c[1] / total * 100);
    const lines = catLines(c[2], d);
    return '<div class="cat"><button class="cat-h" data-act="cat" data-cat="' + c[2] + '">' +
      '<span class="nm">' + c[0] + '</span>' +
      '<span class="bar"><i style="width:' + (c[1] / max * 100) + '%"></i></span>' +
      '<span class="am num">' + money(c[1]) + '</span>' +
      '<span class="pc2 num">' + p + '%</span></button>' +
      (open ? '<div class="cat-b">' + (lines.length ? lines.map(l =>
        '<div class="row">' + esc(l[0]) + '<span class="num">' + money(l[1]) + '</span></div>').join('')
        : '<div class="row" style="color:var(--muted)">这一项暂无明细</div>') + '</div>' : '') + '</div>';
  }).join('') + '</div>';

  const suggest = left > 0 ?
    '<div class="tip"><div class="k">还能怎么花</div>' +
    '<p>还剩 <b>' + money(left) + '</b>。南澳晚饭加一顿海鲜烧烤，' + d.people + ' 人多花 <b>¥38</b>，人均到 <b>' + money(total + 38) + '</b>。</p>' +
    '<button class="btn btn-p" data-act="apply-tip">加这一顿</button></div>' :
    '<div class="tip"><div class="k">超了</div><p>比预算多 <b>' + money(-left) + '</b>。把 D2 的海鲜砂锅换成粽球，人均能省 <b>¥45</b>。</p>' +
    '<button class="btn btn-p" data-act="open-route">看看怎么改</button></div>';

  return '<div class="view" data-view="budget">' + header({}) +
    '<div class="hd-title" style="padding:2px 16px 12px"><h1>预算</h1>' +
    '<p class="num">' + esc(d.sub) + ' · 人均预算 ' + money(bud) + '</p></div>' +
    '<div class="bud-hero"><div class="lb">人均已用</div>' +
    '<div class="big"><em>¥</em><b class="num">' + total + '</b></div>' +
    trackHTML(pct, left < 0 ? 'over' : '') +
    '<div class="sub"><span>已用 ' + pct + '%</span><span>余 ' + money(left) + ' · ' + d.people + ' 人合计 ' + money(total * d.people) + '</span></div></div>' +
    '<div class="sect"><h2>分类</h2><span>' + (Object.keys(S.catOpen).some(k => S.catOpen[k]) ? '点收起' : '点开看明细') + '</span></div>' + catHTML + suggest + '<div class="pb"></div></div>';
}
function emptyBudget() {
  return '<div class="empty" style="height:calc(100% - 46px)">' +
    '<svg class="rg" viewBox="0 0 96 96" fill="none"><rect x="18" y="30" width="60" height="38" rx="8" stroke="#E2DFD8"/>' +
    '<path d="M18 42h60" stroke="#E2DFD8"/><circle cx="66" cy="52" r="3" stroke="var(--green)"/></svg>' +
    '<h3>还没有可算的账</h3><p>等行程排出来，这里会按餐饮 / 交通 / 住宿 / 门票自动分类。</p>' +
    '<button class="btn btn-p" data-act="tab" data-tab="chat">去排一份</button></div>';
}
function catLines(cat, d) {
  const out = [];
  d.days.forEach((day, di) => {
    if (cat === 'stay') { if (day.stay) out.push([day.date + ' 住宿 · ' + day.name, day.stay]); return; }
    rowsOf(di, d).forEach(r => {
      if (r.type === 'transit' && cat === 'transit') out.push([day.date + ' ' + r.label, r.cost]);
      else if (r.type === 'spot' && cat === 'food' && r.cat === 'food') out.push([day.date + ' ' + r.name, r.cost]);
      else if (r.type === 'spot' && cat === 'ticket' && r.cat !== 'food' && r.cost > 0) out.push([day.date + ' ' + r.name, r.cost]);
    });
  });
  return out;
}

/* ---------------- 屏 6：导出 ---------------- */
function qrHTML() {
  const n = 11, out = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const inF = (x < 4 && y < 4) || (x > n - 5 && y < 4) || (x < 4 && y > n - 5);
    let on;
    if (inF) {
      const fx = x < 4 ? x : x - (n - 4), fy = y < 4 ? y : y - (n - 4);
      on = (fx === 0 || fx === 3 || fy === 0 || fy === 3) ? 1 : ((fx === 1 && fy === 1) ? 1 : 0);
    } else on = ((x * 3 + y * 5 + x * y * 2) % 7) < 3 ? 1 : 0;
    out.push('<i class="' + (on ? 'on' : '') + '"></i>');
  }
  return '<div class="qrg" aria-hidden="true">' + out.join('') + '</div>';
}
function viewExport() {
  const d = trip();
  if (!d) return emptyTrip();
  const total = tripTotal(d);
  return '<div class="view" data-view="export">' + header({ back: true, mid: '导出' }) +
    '<div class="xcard"><div class="k">行迹 · 汕大版</div><h3>' + esc(d.title) + '</h3>' +
    '<div class="m">' + esc(d.sub) + '</div>' +
    '<div class="amt"><em>¥</em><b class="num">' + total + '</b><i>/人</i></div>' +
    '<div class="xdays">' + d.days.map((day, i) => {
      const rs = rowsOf(i, d).filter(r => r.type === 'spot');
      return '<div class="xd"><div class="r1"><span class="d">D' + (i + 1) + '</span><span class="n">' + esc(day.name) + '</span></div>' +
        '<div class="r2">' + esc(day.date) + ' · ' + rs.length + ' 地点 · ' + money(dayTotal(i, d)) + '</div>' +
        '<div class="r3">' + esc(rs.slice(0, 3).map(r => r.name).join(' · ')) + '</div></div>';
    }).join('') + '</div>' +
    '<div class="xqr">' + qrHTML() + '<div class="t"><b>扫码看只读行程</b><span>xingji.app/s/na-2d-8f3a</span></div></div>' +
    '<div class="xfoot"><span>行迹 · XINGJI</span><span>' + d.people + ' 人 · ' + d.days.length + ' 天</span></div></div>' +
    '<div class="acts-col"><button class="btn btn-p" data-act="save">保存长图</button>' +
    '<div class="two"><button class="btn btn-g" data-act="copy-text">复制行程文本</button>' +
    '<button class="btn btn-g" data-act="copy-link">复制只读链接</button></div></div>' +
    '<div style="margin:0 16px"><div class="lnk"><code>xingji.app/s/na-2d-8f3a</code>' +
    '<span class="ro">只读</span></div></div>' +
    '<div class="hint" style="padding:12px 16px 24px">链接只读，对方能看行程与预算，改不了。图上不含头像与手机号。</div>' +
    '<div class="pb"></div></div>';
}

/* ---------------- 决策时间线 ---------------- */
function timelineHTML() {
  const evs = [
    ['11/21', '20:14', 'AI', 'ai', '提议', '第 1 版：3 天 12 个地点，人均 ¥520',
      '周中也能挤出一天，先按最大值排'],
    ['11/21', '20:19', '我', 'human', '修改', '砍成 2 天，去掉汕头市区那天',
      '预算 450 收不住，先保南澳和潮州'],
    ['11/21', '20:26', '小林', 'human', '修改', '南澳只留青澳湾，别跑两个海滩',
      '来回 40 分钟，海滩看起来都一样'],
    ['11/21', '20:31', '系统', 'sys', '检测', '南澳末班 20:40，返程至少要留 95 分钟',
      '按第 2 版排下来 17:30 出发，21:05 到校'],
    ['11/21', '20:47', 'AI', 'ai', '提议', '第 2 版：2 天 9 个地点，人均 ¥342',
      '把住宿挪到南澳，第二天直接从汕头站走'],
    ['11/21', '20:52', '阿May', 'human', '通过', '定了，按第 2 版走',
      '住宿那晚确认了，两间房']
  ];
  let html = '';
  if (S.log && S.log.length) {
    html += '<div class="chglog"><b>本次改动</b>' +
      S.log.map(x => '<div class="cl"><span class="tt">' + (x.t || '') + '</span>' +
        '<span>' + esc(x.txt) + '</span></div>').join('') + '</div>';
  }
  html += '<div class="tl">';
  let lastDay = '';
  evs.forEach(e => {
    if (e[0] !== lastDay) { html += '<div class="tl-day">' + e[0] + '</div>'; lastDay = e[0]; }
    html += '<div class="ev ' + e[3] + '"><div class="tm">' + e[1] + '</div>' +
      '<div class="rp"><i></i></div><div class="bd">' +
      '<div class="hd2"><b>' + e[2] + '</b><span class="tag">' + e[4] + '</span></div>' +
      '<div class="what">' + esc(e[5]) + '</div><div class="why">' + esc(e[6]) + '</div></div></div>';
  });
  html += '</div>';
  return '<div class="sect" style="padding-top:6px"><h2>谁改的</h2><span>3 版 · 采用第 2 版</span></div>' + html;
}

/* ============================================================
   /* ============================================================
   /* ============================================================
   /* ============================================================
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
    return '<g><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="8.2" fill="#fff" stroke="var(--stamp)" stroke-width="1.6"/>' +
      '<text x="' + x.toFixed(1) + '" y="' + (y + 3.1).toFixed(1) + '" font-size="8.5" font-weight="700" fill="var(--stamp)" text-anchor="middle">' + (k + 1) + '</text></g>';
  }).join('');
  return '<svg viewBox="0 0 320 200" xmlns="http://www.w3.org/2000/svg">' +
    '<defs><filter id="rk" x="-10%" y="-10%" width="120%" height="120%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.028" numOctaves="3" seed="9" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="2.6"/></filter></defs>' +
    '<rect width="320" height="200" style="fill:var(--map-land)"/>' +
    '<g filter="url(#rk)">' +
      '<path d="M-4 156 C 44 146, 78 168, 120 160 S 192 176, 228 166 S 296 184, 324 172 L324 204 L-4 204 Z" style="fill:var(--sea)"/>' +
      '<path d="M-4 154 C 44 144, 78 166, 120 158 S 192 174, 228 164 S 296 182, 324 170" fill="none" stroke="var(--map-hill)" stroke-width="1" stroke-dasharray="3 4"/>' +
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
    (d ? '<path d="' + d + '" fill="none" stroke="var(--green)" stroke-width="1.5" stroke-dasharray="4 4" stroke-linecap="round" opacity=".8"/>' : '') +
    '<circle cx="26" cy="143" r="3.4" fill="var(--ink)"/>' +
    '<text x="34" y="146.5" font-size="8" fill="var(--ink)" font-weight="600">汕大</text>' +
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
        '<button class="as-go" data-act="confirm-picks">确认 · 生成行程 →</button>' +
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
  document.querySelectorAll('.rails.drag:not([data-dr])').forEach(el => {
    el.setAttribute('data-dr', '1');
    const wrap = el.querySelector(':scope > .railx');
    const more = el.querySelector('.dest.more');
    const maxS = () => Math.max(0, el.scrollWidth - el.clientWidth);
    let id = null, sx = 0, sy = 0, sl0 = 0, over = 0, moved = 0, axis = 0, cool = 0;
    let lx = 0, lt = 0, vx = 0, atEnd0 = false;
    let mbQ = 0;
    const setOver = v => {
      over = v;
      if (wrap) wrap.style.transform = v ? 'translateX(' + (-v).toFixed(1) + 'px)' : '';
      if (more) more.classList.toggle('pull', v > 18);
      if (window.__mbPlace && !mbQ) {
        mbQ = requestAnimationFrame(() => {
          mbQ = 0;
          try { window.__mbPlace(); } catch (e) {}
        });
      }
    };
    const relax = () => {
      if (!wrap) return;
      wrap.style.transition = 'transform 560ms cubic-bezier(.25,.8,.3,1)';
      wrap.style.transform = '';
      if (window.__mbPlace && window.__mbPlace.follow) window.__mbPlace.follow(600);
      if (more) more.classList.remove('pull');
      setTimeout(() => {
        if (!wrap) return;
        wrap.style.transition = '';
        wrap.style.willChange = '';
        if (window.__mbPlace) { try { window.__mbPlace(); } catch (e) {} }
      }, 580);
      over = 0;
    };
    el.addEventListener('pointerdown', e => {
      if (e.button || e.pointerType === 'touch' && el.scrollWidth <= el.clientWidth + 4) return;
      id = e.pointerId; sx = e.clientX; sy = e.clientY; sl0 = el.scrollLeft; moved = 0; axis = 0;
      lx = e.clientX; lt = performance.now(); vx = 0;
      atEnd0 = el.scrollLeft >= maxS() - 6;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
    });
    el.addEventListener('pointermove', e => {
      if (id !== e.pointerId) return;
      const rb0 = el.getBoundingClientRect();
      if (e.clientX < rb0.left - 80 || e.clientX > rb0.right + 80) { finish(e, false); return; }
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!axis) {
        if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
        axis = Math.abs(dx) > Math.abs(dy) ? 1 : 2;
        if (axis === 2) { id = null; return; }         /* 竖向：交回页面滚动 */
        if (wrap) wrap.style.transition = '';
      }
      if (axis !== 1) return;
      if (wrap) wrap.style.willChange = 'transform';
      moved = Math.max(moved, Math.abs(dx));
      const m = maxS();
      const dxc = Math.max(-140, Math.min(140, dx));   /* 单次位移夹住，鼠标甩出窗口时不会一跳到底 */
      const want = sl0 - dxc;
      const now = performance.now();
      if (now - lt > 8) { vx = (e.clientX - lx) / (now - lt); lx = e.clientX; lt = now; }
      if (want > m - 2) {                               /* 到头（2px 容差）：逐步变硬的橡皮筋 */
        const d = Math.max(0, want - m + 2);
        const cap = 128;
        const t = Math.min(1, d / (cap * 1.25));
        setOver(Math.min(cap, cap * (1 - Math.pow(1 - t, 1.9))));
        if (el.scrollLeft !== m) el.scrollLeft = m;
      } else {
        if (over) setOver(0);
        el.scrollLeft = Math.max(0, want);
      }
    });
    const settle = () => {
      if (over) setOver(0);
      if (window.__mbPlace) { try { window.__mbPlace(); } catch (e) {} }
      requestAnimationFrame(() => {
        if (window.__mbPlace) { try { window.__mbPlace(); } catch (e) {} }
      });
    };
    const finish = (e, allowOpen) => {
      if (id !== e.pointerId) return;
      const wasAxis = axis;
      id = null;
      if (wasAxis === 1 && moved > 8) el.setAttribute('data-block', '1');
      const flick = vx < -0.35;                       /* 快速左推（继续往右滚）也算 */
      if (allowOpen && wasAxis === 1 &&
          (over > 34 || (atEnd0 && over > 18 && flick)) && cool < performance.now()) {
        cool = performance.now() + 700;
        if (more) more.classList.remove('pull');
        if (wrap) { wrap.style.transition = 'transform 220ms ease-out'; wrap.style.transform = ''; }
        setTimeout(() => {
          if (wrap) { wrap.style.transition = ''; wrap.style.willChange = ''; }
          setOver(0);
        }, 60);
        ACT3.more();
        return;
      }
      if (wrap) wrap.style.willChange = '';
      if (over) relax();
      settle();
    };
    el.addEventListener('pointerup', e => finish(e, true));
    window.addEventListener('pointerup', e => finish(e, true));
    window.addEventListener('pointercancel', e => finish(e, false));
    window.addEventListener('blur', () => { id = null; settle(); });
    el.addEventListener('pointercancel', e => finish(e, false));
    el.addEventListener('pointerleave', e => finish(e, false));
    el.addEventListener('click', e => {
      if (el.hasAttribute('data-block')) { e.stopPropagation(); e.preventDefault(); el.removeAttribute('data-block'); }
    }, true);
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

    '<div class="rails drag hot"><div class="railx">' + DEST.map((d, i2) => {
      const arr = inArea(d.k);
      const money = arr.reduce((n, x) => n + (x.cost || 0), 0);
      const rot = [-2.2, 1.5, -1.1][i2];
      const spine = areaAc(d.nm);
      return '<button class="dest noise" data-act="dest" data-v="' + d.k + '" style="--rot:' + rot + 'deg;--spine:' + spine + ';animation-delay:' + (0.4 * i2) + 's">' +
        '<div class="im"><img src="' + d.img + '" alt="">' +
          '<span class="go" data-act="area" data-v="' + d.k + '">看详情' + I.chev + '</span></div>' +
        '<div class="bd"><b>' + d.nm + '</b>' +
          '<span class="mt num">' + arr.length + ' 个地点 · 1 天 · 人均 ¥' + money + ' 起</span></div></button>';
    }).join('') +
      '<button class="dest more" data-act="more" aria-label="查看更多地点">' +
        '<span class="pl">' + I.plus + '</span>' +
        '<b>查看更多</b>' +
        '<span class="mt num">' + PLACES.length + ' 个地点</span></button>' +
    '</div></div>' +
    '<div class="mapband" aria-hidden="true">' +
      '<svg xmlns="http://www.w3.org/2000/svg"></svg></div>' +

    (draft ? '<button class="draft" data-act="open-trip"><i class="dot"></i>' +
        '<span><b>继续上次的计划</b><em>' + draft + ' 个地点 · 还没存成行程</em></span>' + I.chev + '</button>' : '') +

    '<div class="as-in big" data-act="ask">' +
      '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>' +
      '<span class="ph">输入目的地，创建行程</span></div>' +
    '<div style="height:104px"></div></div>';
}

function viewTrips() {
  const list = S.trips || [];
  const edit = !!S.tripsEdit;
  const card = (t, i) => {
    if (edit && S.delAsk === i) {
      return '<div class="triprow"><div class="delask">' +
        '<b>删除「' + t.title + '」？</b>' +
        '<span>删掉后只能回对话里重新生成。</span>' +
        '<div class="acts"><button class="btn-ghost" data-act="trip-del-no">取消</button>' +
        '<button class="btn-danger" data-act="trip-del-yes" data-v="' + i + '">删除</button></div></div></div>';
    }
    const inner = '<button class="tripcard" data-act="open-saved" data-v="' + i + '">' +
      '<div class="im"><img src="' + t.img + '" alt=""></div>' +
      '<div class="bd"><b>' + t.title + '</b>' +
        '<span class="mt num">' + t.sub + '</span>' +
        '<span class="mny num">人均 ¥' + t.money + '</span></div>' + I.chev + '</button>';
    return edit
      ? '<div class="triprow">' + inner + '<button class="tdel" data-act="trip-del" data-v="' + i + '">删除</button></div>'
      : inner;
  };
  return '<div class="view" id="scroller">' +
    '<div class="xhd"><div class="lg"><i></i><b>行迹</b></div>' +
      '<div class="rt">' +
        (list.length ? '<button class="pill-new" data-act="trips-edit">' + (edit ? '完成' : '编辑') + '</button>' : '') +
        '<button class="iconbtn" data-act="menu" aria-label="更多">' + I.dots + '</button></div></div>' +
    (S.menu ? menuHTML() : '') +
    '<h1 class="h1">我的行程</h1>' +
    '<p class="lede">' + (list.length ? list.length + ' 份已确定' + (edit ? ' · 点删除可移除' : '') : '还没有确定的行程') + '</p>' +
    (list.length ? list.map(card).join('')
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

/* ---------------- 我的：设置页 ---------------- */
var BODY_PAL = null;
function applyPal() {
  var b = document.body;
  if (!b) return;
  if (BODY_PAL === null) BODY_PAL = b.getAttribute('data-palette') || '';
  if (S.pal) b.setAttribute('data-palette', S.pal);
  else if (BODY_PAL) b.setAttribute('data-palette', BODY_PAL);
  else b.removeAttribute('data-palette');
}
function mePalName() {
  var p = S.pal || (document.body ? (document.body.getAttribute('data-palette') || '') : '');
  return p === 'night' ? '夜间' : '白色';
}
function meStat() {
  var n = (S.trips || []).length;
  var picks = (S.picks || []).length;
  var d = S.plan || trip();
  return { n: n, picks: picks, spots: d ? spotCount(d) : 0, money: d ? tripTotal(d) : 0 };
}
function srow(o) {
  return '<button class="srow' + (o.danger ? ' danger' : '') + (o.plain ? ' plain' : '') + '"' +
    (o.act ? ' data-act="' + o.act + '"' : '') +
    (o.v != null && o.v !== '' ? ' data-v="' + o.v + '"' : '') +
    (o.tab ? ' data-tab="' + o.tab + '"' : '') + '>' +
    '<span class="nm' + (o.danger ? '' : '') + '">' + o.nm + '</span>' +
    (o.val ? '<span class="val num">' + o.val + '</span>' : '') +
    (o.chev === false ? '' : I.chev) + '</button>';
}
function viewMe() {
  var st = meStat();
  return '<div class="view" id="scroller">' +
    '<div class="xhd"><div class="lg"><i></i><b>行迹</b></div>' +
      '<div class="rt"><button class="pill-new" data-act="ai">' + I.plus + '新建行程</button></div></div>' +
    '<h1 class="h1">我的</h1>' +
    '<div class="me-card">' +
      '<div class="me-ava">汕</div>' +
      '<div class="me-id"><b>汕大 · 周末规划中</b><span class="num">' +
        (st.n ? '已存 ' + st.n + ' 个行程' : '还没有存过行程') +
        (st.picks ? ' · ' + st.picks + ' 个待排地点' : '') + '</span></div>' +
    '</div>' +

    '<div class="set-lbl">行程</div>' +
    '<div class="set">' +
      srow({ nm: '我的行程', val: st.n ? st.n + ' 个' : '空', act: 'tab', tab: 'trips' }) +
      srow({ nm: '计划中的草稿', val: st.picks ? st.picks + ' 个地点' : '空', act: 'tab', tab: 'plan' }) +
    '</div>' +

    '<div class="set-lbl">偏好</div>' +
    '<div class="set">' +
      srow({ nm: '外观', val: mePalName(), act: 'me-page', v: 'appear' }) +
    '</div>' +

    '<div class="set-lbl">数据</div>' +
    '<div class="set">' +
      srow({ nm: '数据与存储', act: 'me-page', v: 'data' }) +
    '</div>' +

    '<div class="set-lbl">关于</div>' +
    '<div class="set">' +
      srow({ nm: '关于行迹', val: 'v2', act: 'me-page', v: 'about' }) +
    '</div>' +

    '<div class="as-tip" style="margin-top:20px">行迹 · 汕大版 · 演示壳</div>' +
    '<div style="height:24px"></div></div>';
}
function viewMeSub() {
  var p = S.mePage || 'about';
  var t = p === 'appear' ? '外观' : p === 'data' ? '数据与存储' : '关于行迹';
  var body = p === 'appear' ? meAppear() : p === 'data' ? meData() : meAbout();
  return '<div class="view" id="scroller">' +
    header({ back: true, mid: '我的' }) +
    '<h1 class="h1">' + t + '</h1>' +
    '<div class="me-sub-body">' + body + '</div>' +
    '<div style="height:28px"></div></div>';
}
function meAppear() {
  var cur = S.pal || (document.body ? (document.body.getAttribute('data-palette') || '') : '');
  var opts = [['cold', '白色', '#CFDDEA', '#FFFFFF'], ['night', '夜间', '#0D1012', '#161A1D']];
  return '<div class="set pal-set">' + opts.map(function (o) {
    return '<button class="srow" data-act="pal" data-v="' + o[0] + '">' +
      '<span class="sw" style="--a:' + o[2] + ';--b:' + o[3] + '"></span>' +
      '<span class="nm">' + o[1] + '</span>' +
      (cur === o[0] ? '<span class="tick">' + I.check + '</span>' : '') + '</button>';
  }).join('') + '</div>' +
    '<div class="as-tip" style="margin-top:14px">只影响这次演示，不改构建产物</div>';
}
function meData() {
  var st = meStat();
  var ask = S.confirm === 'reset';
  return '<div class="set">' +
    '<div class="srow plain"><span class="nm">已存行程</span><span class="val num">' + st.n + ' 个</span></div>' +
    '<div class="srow plain"><span class="nm">待排地点</span><span class="val num">' + st.picks + ' 个</span></div>' +
    '<div class="srow plain"><span class="nm">存储方式</span><span class="val num">演示版 · 不落盘</span></div>' +
    '</div>' +
    '<div class="set" style="margin-top:16px">' +
      '<button class="srow" data-act="demo-fail"><span class="nm">演示网络失败</span>' + I.chev + '</button>' +
    '</div>' +
    '<div class="set danger-set" style="margin-top:16px">' +
      (ask
        ? '<div class="cfm"><p>' +
          ((st.n || st.picks)
            ? '会清掉 ' + st.n + ' 个已存行程' + (st.picks ? '、' + st.picks + ' 个待排地点' : '') + '，清完不能撤销。'
            : '现在还没有存过东西，清空只会把首屏重置回初始状态。') +
          '</p><div class="cfm-b">' +
          '<button class="btn-ghost" data-act="reset-cancel">取消</button>' +
          '<button class="btn-danger" data-act="reset">确定清空</button></div></div>'
        : '<button class="srow danger" data-act="reset-ask"><span class="nm">重新开始（清空数据）</span>' + I.chev + '</button>') +
    '</div>' +
    '<div class="as-tip">清空后首屏回到「从这些开始逛逛」</div>';
}
function meAbout() {
  return '<div class="set">' +
    '<div class="srow plain"><span class="nm">版本</span><span class="val num">v2 · 演示</span></div>' +
    '<div class="srow plain"><span class="nm">覆盖片区</span><span class="val">南澳 · 潮州 · 汕头</span></div>' +
    '<div class="srow plain"><span class="nm">数据来源</span><span class="val">虚构</span></div>' +
    '</div>' +
    '<p class="lede" style="margin-top:16px">课程作业演示。照片只用于版式示意；价格、时刻、天气均为虚构，出行前请自行核对。</p>';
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
          '<span class="stamp red">' + spots + ' 个地点</span>' +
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
        '<button class="btn btn-p" data-act="tab" data-tab="plan" style="margin-top:14px;width:100%">去挑地点</button>' +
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
  checks.push(rainDay ? ['warn', '天气', '11/23 下午中雨，这天有 ' + rainDay.rows.filter(r => r.type === 'spot' && !r.indoor).length + ' 个室外地点']
                      : ['ok', '天气', '这两天都是多云，不用带伞']);
  const warn = checks.filter(c => c[0] !== 'ok').length;

  const dayHTML = d => '<div class="dseg paper noise"><div class="dh">' +
      '<span class="d num">' + d.id.toUpperCase() + '</span><span class="nm">' + d.name + '</span>' +
      '<span class="ml num">' + d.date + ' ' + d.week + ' · ' + rowsOf(p.days.indexOf(d), p).filter(r => r.type === 'spot').length + ' 个地点</span></div>' +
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

    '<div class="sec"><b>行程</b><i>' + p.days.length + ' 天 · ' + pickList.length + ' 个地点</i></div>' +
    p.days.map(dayHTML).join('') +

    '<div style="padding:0 16px 12px;display:flex;gap:9px">' +
      '<button class="btn btn-s" data-act="tab" data-tab="plan" style="flex:1">继续挑地点</button>' +
      '<button class="btn btn-p" data-act="export" style="flex:1">导出分享</button></div>' +
    '<div style="height:112px"></div></div>';
}

/* ---------------- v3 交互 ---------------- */
const ACT3 = {
  'open-trip'(){ S.stack.push('trip'); render(undefined, 'push'); },
  'goto-trips'(){ S.tab = 'trips'; S.stack = []; closeAll(); render(undefined, 'tab'); },
  'trips-edit'(){ S.tripsEdit = !S.tripsEdit; S.delAsk = -1; render(); },
  'trip-del'(el){ S.delAsk = +el.dataset.v; render(); },
  'trip-del-no'(){ S.delAsk = -1; render(); },
  'trip-del-yes'(el){
    (S.trips || []).splice(+el.dataset.v, 1); S.delAsk = -1;
    if (!S.trips.length) S.tripsEdit = false;
    render(); toast('已删除');
  },
  'trip-unsave'(){
    const id = S.tripId || 'weekend';
    const i = (S.trips || []).findIndex(t => t.id === id);
    S.tab = 'trips'; S.stack = []; S.tripsEdit = true; S.delAsk = i;
    render(undefined, 'tab');
  },
  'goto-plan'(){ S.tab = 'plan'; render(); },
  'save-trip'(){
    const d = trip(); if (!d) { toast('先排一份行程'); return; }
    S.trips = S.trips || [];
    const areas = [...new Set(S.picks.map(id => PLACE[id] && PLACE[id].area).filter(Boolean))];
    const title = areas.length
      ? (d.days.length === 1 ? '一日' : d.days.length === 2 ? '两日' : '三日') + ' · ' + areas.join('、')
      : d.title;
    S.trips.unshift({ id: S.tripId || 'weekend', title: title,
      sub: d.days.length + ' 天 · ' + spotCount(d) + ' 个地点 · 2 人',
      money: tripTotal(d), img: IMG.chaozhouNight });
    S.tab = 'trips'; S.stack = []; render(); toast('已存进「行程」');
  },
  'open-saved'(el){ const t = (S.trips || [])[+el.dataset.v]; if (t && t.id) S.tripId = t.id;
    S.stack.push('trip'); render(undefined, 'push'); },
  'open-picker'(){ S.pickSheet = true; render(); },
  'close-picker'(){ S.pickSheet = false; render(); },
  'confirm-picks'(){ if (!S.picks.length) { toast('先挑至少一个地点'); return; } S.pickSheet = false; scheduleTrip(); S.stack = ['plan']; render(); },
  'confirm-picks'(){ if (!S.picks.length) { toast('先挑至少一个地点'); return; } S.pickSheet = false; scheduleTrip(); S.stack = ['plan']; render(); },
  about(){ toast('课程作业演示：数据为虚构，照片见 README'); },
  dest(el){ S.pv = el.dataset.v; S.pickSheet = true; render(); },
  more(){ S.pv = null; S.pickSheet = true; render(); },
  ask(el){ dropOpen(el, 'chat'); },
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
  ai(el){ dropOpen(el, 'chat'); },
  point(el){
    const id = el.dataset.v, p = S.plan || trip();
    if (!p) return;
    for (let i = 0; i < p.days.length; i++) {
      if (p.days[i].rows.some(r => r.type === 'spot' && r.id === id)) { S.dayIndex = i; S.stack = ['day']; render(); return; }
    }
  },
  area(el){ S.area = el.dataset.v; S.stack.push('area'); render(undefined, 'push'); },
  'area-add'(el){
    const k = el.dataset.v || S.area;
    PLACES.filter(p => p.area === k).forEach(p => { if (S.picks.indexOf(p.id) < 0) S.picks.push(p.id); });
    scheduleTrip(); S.pv = k; S.stack = []; S.tab = 'plan'; render(undefined, 'tab');
    toast('已加入 ' + k + ' 这一片');
  },
  'area-pick'(el){ S.pv = el.dataset.v || S.area; S.pickSheet = true; S.stack = []; S.tab = 'plan'; render(undefined, 'tab'); },
  'me-page'(el){ S.mePage = el.dataset.v; S.confirm = null; S.stack.push('me-sub'); render(undefined, 'push'); },
  pal(el){ S.pal = el.dataset.v || null; applyPal(); render(); },
  'reset-ask'(){ S.confirm = 'reset'; render(); },
  'reset-cancel'(){ S.confirm = null; render(); },
  reset(){ S.picks = []; S.plan = null; S.tripId = null; S.trips = []; S.confirm = null; S.mePage = null;
    S.stack = []; S.tab = 'plan'; S.menu = false; render(undefined, 'tab'); toast('已清空，重新开始'); },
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
        '<button class="as-go" data-act="confirm-picks">确认 · 生成行程 →</button>' +
      '</div>' +
    '</div></div>';
}

/* 手绘路线：卡片之间用虚线连起来，线条随轮播一起滚动 */
/* MAPBAND:START */
/* ================= 首屏手绘地图：三张卡的引道汇入一条贯通主干道 ================= */
var MAPSEED = 20261107;

function mapRnd(seed) {
  var s = (seed | 0) || 1;
  return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function f1(n) { return (Math.round(n * 10) / 10).toFixed(1); }

/* 过点平滑（水平抖动 → 手绘线感） */
function mapSmooth(pts) {
  var d = 'M' + f1(pts[0][0]) + ' ' + f1(pts[0][1]);
  for (var i = 1; i < pts.length; i++) {
    var p = pts[i - 1], q = pts[i], mx = (p[0] + q[0]) / 2;
    d += 'C' + f1(mx) + ' ' + f1(p[1]) + ' ' + f1(mx) + ' ' + f1(q[1]) + ' ' + f1(q[0]) + ' ' + f1(q[1]);
  }
  return d;
}

/* Catmull-Rom 转三次贝塞尔：过点且切向自然，用于引道 */
function mapSpline(pts) {
  var d = 'M' + f1(pts[0][0]) + ' ' + f1(pts[0][1]);
  for (var i = 0; i < pts.length - 1; i++) {
    var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    var c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    var c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += 'C' + f1(c1x) + ' ' + f1(c1y) + ' ' + f1(c2x) + ' ' + f1(c2y) + ' ' + f1(p2[0]) + ' ' + f1(p2[1]);
  }
  return d;
}

/* ---------------- 画地图 ---------------- */
/* HANDROUTE */
function paintRoute() {
  var rail = document.querySelector('.rails.drag');
  var band = document.querySelector('.mapband');
  if (!rail || !band) return;
  var svg = band.querySelector('svg');
  if (!svg) return;
  var cards = [].slice.call(rail.querySelectorAll('.dest:not(.more)'));

  var W = band.offsetWidth || 402;
  var H = band.offsetHeight || 72;
  var yT = Math.round(H / 2);
  /* 主干道按整条轨道的长度铺满：卡片滑动时路面 1:1 跟着走，支路在路面上滑行 */
  var PW = Math.max(rail.scrollWidth || W, W);
  var rnd = mapRnd(MAPSEED);

  var pts = [], x = -48, ph = rnd() * 6;
  while (x < PW + 220) {
    pts.push([x, yT + Math.sin((x + ph) / 52) * 2.2 + (rnd() - 0.5) * 1.0]);
    x += 28 + rnd() * 16;
  }
  var TRUNK = mapSmooth(pts);

  /* 每张卡一条引道：从卡底下来，向右斜插并入主干道 */
  var spurG = '';
  cards.forEach(function () {
    spurG += '<path class="c-shadow sp-sh" d="" stroke-width="11.4"/>' +
      '<path class="c-ink sp-ink" d="" stroke-width="9.6"/>' +
      '<path class="c-road sp-rd" d="" stroke-width="6.8"/>' +
      '<path class="c-lane2 sp-ln" d=""/>';
  });

  svg.innerHTML =
    '<defs><clipPath id="mbClip" clipPathUnits="userSpaceOnUse">' +
      '<rect x="-1" y="-80" width="' + f1(W + 2) + '" height="' + f1(H + 160) + '"/></clipPath></defs>' +
    '<g clip-path="url(#mbClip)">' +
      '<g class="g-way grow">' + spurG + '</g>' +
      '<g class="g-trunk grow"><g id="mbShift">' +
        '<path class="c-shadow" d="' + TRUNK + '" stroke-width="15.4" transform="translate(0 1.1)"/>' +
        '<path class="c-ink" d="' + TRUNK + '" stroke-width="14.5"/>' +
        '<path class="c-road" d="' + TRUNK + '" stroke-width="11.6"/>' +
        '<path class="c-lane" d="' + TRUNK + '" stroke-width="1.2"/>' +
      '</g></g>' +
    '</g>';

  var bb = band.getBoundingClientRect();
  var k = (bb.width / W) || 1;
  var shift = svg.querySelector('#mbShift');
  var sp = {
    sh: [].slice.call(svg.querySelectorAll('.sp-sh')),
    ink: [].slice.call(svg.querySelectorAll('.sp-ink')),
    rd: [].slice.call(svg.querySelectorAll('.sp-rd')),
    ln: [].slice.call(svg.querySelectorAll('.sp-ln'))
  };

  /* 每张卡在「内容坐标」里的横向中心与底边高度：一旦排好版就不变，
     与滚动/越界位移无关，取一次即可。 */
  var base = cards.map(function (c) {
    var r = c.getBoundingClientRect();
    return {
      /* 内容坐标 = 屏幕坐标 + 当前滚动量（此时 .railx 尚未被位移） */
      cx: (r.left - bb.left) / k + (r.width / k) / 2 + (rail.scrollLeft || 0),
      sy: (r.bottom - bb.top) / k - 6
    };
  });

  /* 唯一坐标源：scrollLeft + .railx 当前的 translateX（越界位移，含回弹动画的中间值） */
  function readShift() {
    var sx = 0;
    var wrapEl = rail.querySelector(':scope > .railx');
    if (wrapEl) {
      var m = getComputedStyle(wrapEl).transform;
      if (m && m !== 'none') {
        var mt = m.match(/matrix\(([^)]+)\)/);
        if (mt) sx = -parseFloat(mt[1].split(',')[4]) || 0;
      }
    }
    return { sl: (rail.scrollLeft || 0) + sx, over: sx };
  }

  function place() {
    var st = readShift();
    if (shift) shift.setAttribute('transform', 'translate(' + -st.sl + ' 0)');
    for (var i = 0; i < cards.length && i < sp.ink.length; i++) {
      var cx = base[i].cx - st.sl;
      var sy = base[i].sy;
      var d = mapSpline([
        [cx, sy],
        [cx + 1.2, sy + 16],
        [cx + 7, yT - 19],
        [cx + 34, yT - 3],
        [cx + 70, yT]
      ]);
      sp.sh[i].setAttribute('d', d);
      sp.ink[i].setAttribute('d', d);
      sp.rd[i].setAttribute('d', d);
      if (sp.ln[i]) sp.ln[i].setAttribute('d', d);
    }
  }

  /* 回弹/收尾期间（有 transition 时）逐帧跟随，动画一帧都不脱节 */
  var followLoop = 0, followEnd = 0;
  place.follow = function (ms) {
    if (followLoop) cancelAnimationFrame(followLoop);
    var until = performance.now() + (ms || 0);
    var step = function () {
      followLoop = 0;
      try { place(); } catch (e) {}
      if (performance.now() < until) followLoop = requestAnimationFrame(step);
    };
    step();
  };
  place();
  /* 手写拖动会在最右额外拉出一段（.railx 的 translateX），此时 scrollLeft 不变、
     不会触发 scroll 事件；把它暴露给 initRails，让支路跟着卡片一起走。 */
  window.__mbPlace = place;

  if (rail._mScroll) rail.removeEventListener('scroll', rail._mScroll);
  var queued = 0;
  rail._mScroll = function () {
    if (queued) return;
    queued = requestAnimationFrame(function () { queued = 0; place(); });
  };
  rail.addEventListener('scroll', rail._mScroll, { passive: true });

  if (!paintRoute._rz) {
    paintRoute._rz = true;
    var q2 = 0;
    window.addEventListener('resize', function () {
      if (q2) return;
      q2 = requestAnimationFrame(function () {
        q2 = 0;
        try { paintRoute(); } catch (e) {}
      });
    }, { passive: true });
  }
}
/* MAPBAND:END */


/* ---------------- 片区详情 ---------------- */
const AREA_INFO = {
  '\u5357\u6fb3': {
    nm: '\u5357\u6fb3\u73af\u5c9b', img: IMG.qingAoBay,
    desc: '\u8de8\u6d77\u5927\u6865\u8fdb\u6765\uff0c\u4e1c\u8fb9\u662f\u7ec6\u6c99\u6ee9\uff0c\u897f\u8fb9\u662f\u8001\u5b85\u548c\u6e14\u6751\u3002\u4e00\u5929\u80fd\u8d70\u5b8c\uff0c\u4f4f\u4e00\u665a\u770b\u65e5\u51fa\u66f4\u597d\u3002',
    best: '\u4e0a\u5348\u53bb\u6c99\u6ee9\uff0c\u6b63\u5348\u8eb2\u8fdb\u603b\u5175\u5e9c\uff0c\u4e0b\u5348\u8d70\u5317\u56de\u5f52\u7ebf'
  },
  '\u6f6e\u5dde': {
    nm: '\u6f6e\u5dde\u53e4\u57ce', img: IMG.guangjiBridge,
    desc: '\u5e7f\u6d4e\u6865\u3001\u724c\u574a\u8857\u3001\u897f\u6e56\uff0c\u8001\u57ce\u80fd\u6162\u6162\u9017\u4e00\u6574\u5929\u3002\u665a\u4e0a\u6c5f\u8fb9\u4eae\u706f\u6700\u597d\u770b\u3002',
    best: '\u5341\u70b9\u524d\u5230\u5e7f\u6d4e\u6865\u770b\u5408\u6865\uff0c\u4e2d\u5348\u8fdb\u724c\u574a\u8857\u5403\u996d'
  },
  '\u6c55\u5934': {
    nm: '\u6c55\u5934\u8001\u57ce', img: IMG.xiaogongyuan,
    desc: '\u9a91\u697c\u3001\u8f6e\u6e21\u3001\u7830\u77f3\uff0c\u5e02\u533a\u91cc\u901a\u52e4\u77ed\uff0c\u534a\u5929\u5230\u4e00\u5929\u90fd\u80fd\u5b89\u6392\u3002',
    best: '\u65c1\u665a\u5750\u4e00\u8d9f\u8f6e\u6e21\uff0c\u5929\u9ed1\u524d\u56de\u5230\u8001\u57ce\u5403\u591c\u5bb5'
  }
};
function areaData(k) {
  const info = AREA_INFO[k] || { nm: k, img: IMG.qingAoBay, desc: '', best: '' };
  const list = PLACES.filter(p => p.area === k);
  const money = list.reduce((n, x) => n + (x.cost || 0), 0);
  const mins = list.reduce((n, x) => n + (x.dur || 0), 0);
  return { info: info, list: list, money: money, mins: mins };
}
function viewArea() {
  const k = S.area || '\u5357\u6fb3';
  const d = areaData(k);
  const days = d.mins > 800 ? '2 \u5929' : d.mins > 300 ? '1 \u5929' : '\u534a\u5929';
  const picked = d.list.filter(p => S.picks.indexOf(p.id) >= 0).length;
  const allIn = picked === d.list.length && d.list.length > 0;
  return '<div class="view" id="scroller" style="--ac:' + areaAc(k) + '">' +
    header({ back: true, mid: '\u7247\u533a' }) +
    '<h1 class="h1">' + d.info.nm + '</h1>' +
    '<p class="lede">' + d.info.desc + '</p>' +
    '<div class="ar-hero"><img src="' + d.info.img + '" alt=""></div>' +
    '<div class="ar-stats">' +
      '<span class="ar-stat"><i></i>' + d.list.length + ' \u4e2a\u5730\u70b9</span>' +
      '<span class="ar-stat"><i></i>\u5efa\u8bae ' + days + '</span>' +
      '<span class="ar-stat"><i></i>\u4eba\u5747 \u00a5' + d.money + ' \u8d77</span>' +
    '</div>' +
    (d.info.best ? '<p class="ar-best">' + I.pin + '<span>' + d.info.best + '</span></p>' : '') +
    '<div class="set-lbl">\u8fd9\u4e00\u7247\u53ef\u4ee5\u9017</div>' +
    '<div class="ar-list">' + d.list.map(p => {
      const on = S.picks.indexOf(p.id) >= 0;
      return '<button class="ar-row' + (on ? ' on' : '') + '" data-act="place" data-v="' + p.id + '">' +
        '<span class="th"><img src="' + p.img + '" alt=""></span>' +
        '<span class="tx"><span class="tt"><b>' + p.name + '</b><i class="tg">' + p.tag + '</i>' +
          (on ? '<i class="in">' + I.check + '</i>' : '') + '</span>' +
          '<span class="wy">' + p.why + '</span>' +
          '<span class="mt2 num">' + p.dur + ' \u5206\u949f \u00b7 ' + (p.cost ? '\u00a5' + p.cost : '\u514d\u8d39') +
            ' \u00b7 ' + (p.indoor ? '\u5ba4\u5185' : '\u5ba4\u5916') + '</span></span>' +
      '</button>';
    }).join('') + '</div>' +
    '<div style="height:126px"></div>' +
    '<div class="ar-cta">' +
      '<button class="btn-dark wide" data-act="area-add" data-v="' + k + '"' + (allIn ? ' disabled' : '') + '>' +
        (allIn ? '\u8fd9\u4e00\u7247\u5df2\u5168\u90e8\u52a0\u5165'
          : picked ? '\u628a\u5269\u4e0b ' + (d.list.length - picked) + ' \u4e2a\u4e5f\u52a0\u4e0a'
          : '\u628a\u8fd9\u4e00\u7247\u52a0\u8fdb\u8ba1\u5212\uff08' + d.list.length + ' \u4e2a\u5730\u70b9\uff09') +
      '</button>' +
      '<button class="btn-lite wide" data-act="area-pick" data-v="' + k + '">\u6311\u5176\u4e2d\u51e0\u4e2a</button>' +
    '</div></div>';
}

/* ---------------- 渲染 ---------------- */
function currentView() {
  if (S.stack.length) {
    const top = S.stack[S.stack.length - 1];
    if (top === 'day') return viewDay();
    if (top === 'export') return viewExport();
    if (top === 'route') return viewRoute();
    if (top === 'plan') return viewPlan();
    if (top === 'budget') return viewBudget();
    if (top === 'trip') return viewTrip();
    if (top === 'me-sub') return viewMeSub();
    if (top === 'area') return viewArea();
    if (top === 'area') return viewArea();
  }
  if (S.tab === 'chat') return viewChat();
  if (S.tab === 'trip') return viewTrip();
  if (S.tab === 'me') return viewMe();
  if (S.tab === 'trips') return viewTrips();
  return viewPlanTab();
}
function render(keepScroll, anim) {
  const app = $('#app');
  const scroller = $('.view', app);
  const key = S.stack.join('/') + '|' + S.tab + '|' + S.seg + '|' + S.dayIndex;
  if (scroller && (keepScroll !== false)) S.scroll[S.lastKey] = scroller.scrollTop;
  const __rail = $('.rails.drag', app); const __rl = __rail ? __rail.scrollLeft : 0;
  app.innerHTML = currentView();
  if (!$('#tabbar') || !$('#tabbar').querySelector('.pill')) $('#tabbar').outerHTML = tabbarHTML();
  { const r2 = document.querySelector('.rails.drag'); if (r2 && __rl) r2.scrollLeft = __rl; } /* keepRail */
  try { if (typeof paintRoute === 'function') paintRoute(); } catch (e) {}
  try { if (typeof initRails === 'function') initRails(); } catch (e) {}
  syncTabbar();
  const dockOff = S.tab === 'chat' && !S.stack.length;
  $('#tabbar').classList.toggle('hid', dockOff);
  $('#app').classList.toggle('dock-on', !dockOff);
  $('#pickbar').innerHTML = pickbarHTML();
  $('#layers').innerHTML = layersHTML();
  // 聊天滚动到底
  if (!S.stack.length && S.tab === 'chat') {
    const sc = $('#scroller');
    if (sc) sc.scrollTop = sc.scrollHeight;
  } else {
    const v = $('.view', app);
    if (v) {
      const want = S.scroll[key] != null ? S.scroll[key] : 0;
      v.scrollTop = want;
    }
  }
  S.lastKey = key;
  syncInput();
  if (anim && !rm()) {
    const v = $('.view', app);
    if (v) { v.classList.add('anim-' + anim); }
  }
}
function syncInput() {
  const inp = $('#inp'), btn = $('#sendBtn');
  if (!inp) return;
  inp.value = '';
  const on = () => btn && btn.classList.toggle('off', !inp.value.trim());
  inp.addEventListener('input', on);
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter' && inp.value.trim()) { e.preventDefault(); doSend(inp.value.trim()); }
  });
  on();
}
function toast(msg, undo) {
  const t = $('#toast'), tx = $('#toastTx'), u = $('#toastUndo');
  tx.textContent = msg;
  u.hidden = !undo;
  S.undoFn = undo || null;
  t.classList.add('on');
  clearTimeout(S.toastTimer);
  S.toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}

/* ---------------- 对话流程 ---------------- */
function push(m) { S.msgs.push(m); }
function aiText(text, opt) {
  const m = { role: 'ai', text: text, kind: 'text', who: (opt && opt.who) || '' };
  push(m);
  if (S.phase !== 'gen') render();
  return m;
}
function startFlow(pick) {
  if (S.busy) return;
  S.busy = true;
  const id = pick;                     // 'halfday' | 'weekend' | 'family'
  S.tripId = id;
  S.budget = null;
  S.repl = {}; S.shift = {}; S.changed = false;
  push({ role: 'me', text: COPY.chips[['halfday', 'weekend', 'family'].indexOf(id)] || pick });
  S.phase = 'ask';
  S.chips = COPY.budgetChips[id];
  setTimeout(() => {
    push({ role: 'ai', text: COPY.askBudget[id], kind: 'text' });
    render(); S.busy = false;
  }, rm() ? 0 : 420);
}
function chooseBudget(label) {
  if (S.busy) return;
  S.busy = true;
  const id = S.tripId;
  const idx = COPY.budgetChips[id].indexOf(label);
  const val = COPY.budgetVal[id][idx === -1 ? 2 : idx];
  S.budget = val;
  push({ role: 'me', text: label });
  S.phase = 'gen';
  render();
  setTimeout(() => {
    push({ role: 'ai', text: '好，我按人均 ' + val + ' 排。先看三件事：能不能回、几点回、钱够不够。', kind: 'text' });
    render();
    setTimeout(runGen, rm() ? 60 : 380);
  }, rm() ? 0 : 380);
}
function runGen() {
  const d = trip();
  const spots = d.days.reduce((a, x) => a + x.rows.filter(r => r.type === 'spot').length, 0);
  const steps = [
    '已理解：<b>' + d.days.length + ' 天</b> · <b>' + d.people + ' 人</b> · 人均 <b>' + S.budget + '</b>',
    '已筛：<b>43</b> 个地点 → <b>' + spots + '</b> 个',
    '正在算第 2 段路程…'
  ];
  push({ role: 'ai', kind: 'gen', steps: steps });
  S.phase = 'gen';
  S.chips = [];
  render();
  animateGen(steps.length, () => {
    const total = tripTotal(d);
    const left = S.budget - total;
    const txt = d.days.length > 1
      ? '排好了。两天走 ' + spots + ' 个地点，公交加高铁，人均 ' + total + '。'
      : '排好了。半天走 ' + spots + ' 个地点，公交来回，人均 ' + total + '。';
    push({ role: 'ai', kind: 'result', text: txt,
      hint: left < 0 ? '超了 ' + money(-left) + '。想压下来就说「换掉最贵那顿」。' :
        '一句话就能改：把哪段换掉、想早点回、想多吃一顿。' });
    S.phase = 'done';
    S.chips = COPY.changeChips.slice();
    rsaveTrip(d);
    render();
    setTimeout(() => addConfirm(), 500);
  });
}
function addConfirm() {
  if (S.phase !== 'done') return;
  push({ role: 'ai', kind: 'text', text: '要我把它固定下来，还是先改一版？', who: '' });
  render();
  S.chips = COPY.changeChips.slice();
}
function animateGen(n, done) {
  const rows = document.querySelectorAll('.gen-row');
  const bar = document.querySelector('#genCard .track i');
  const pctEl = document.getElementById('genPct');
  const pct2 = document.getElementById('genPct2');
  const eta = document.getElementById('genEta');
  S.genTl = null; S.genTo = null;
  if (rm() || typeof gsap === 'undefined') {
    rows.forEach((r, i) => { r.classList.add('on', i === n - 1 ? 'cur' : 'done'); });
    if (bar) bar.style.width = '100%';
    S.genTo = setTimeout(done, 600);
    return;
  }
  const tl = gsap.timeline({ onComplete: done });
  S.genTl = tl;
  rows.forEach((r, i) => {
    tl.call(() => {
      r.classList.add('on');
      if (i > 0) rows[i - 1].classList.remove('cur'), rows[i - 1].classList.add('done');
      r.classList.add('cur');
    }, null, i * 0.75);
  });
  const state = { p: 0 };
  tl.to(state, {
    p: 100, duration: 2.1, ease: 'none',
    onUpdate() {
      const v = Math.round(state.p);
      if (bar) bar.style.width = v + '%';
      if (pctEl) pctEl.textContent = v + '%';
      if (pct2) pct2.textContent = v + '%';
      if (eta) eta.textContent = v < 100 ? '还需 ' + Math.max(1, Math.round((100 - v) / 34)) + ' 秒' : '完成';
    }
  }, 0.55);
  tl.call(() => {
    rows.forEach(r => { r.classList.remove('cur'); r.classList.add('done'); });
  });
}

/* 说人话改线 */
function doChange(text) {
  if (!S.tripId) { startFlow('weekend'); return; }
  const d = trip();
  if (S.changed) { aiText('已经按上一版改好了，想再动哪一段？', {}); return; }
  if (d.days.length < 2) {
    push({ role: 'me', text: text });
    push({ role: 'ai', kind: 'text', text: '这份只有一天，没有「第二天」可调。要不要改成两天？' });
    S.chips = ['改成两天', '就这一天'];
    render(); return;
  }
  push({ role: 'me', text: text });
  const before = tripTotal(d);
  const di = CHANGE.dayIndex;
  const old = rowsOf(di).find(r => r.id === CHANGE.from);
  const after = before - ((old ? old.cost : 0) - CHANGE.to.cost);
  const rows = [
    '<div><span class="from">' + (old ? old.t + ' ' + old.name : '17:40 潮州海鲜砂锅') + '</span>' +
      '<div class="to" style="margin-top:2px">' + CHANGE.to.name + '（人均 ' + money(CHANGE.to.cost) + '）</div></div>' +
      '<span class="tag">替换</span>',
    '<div><span class="to">' + CHANGE.after + ' 之后整体后移 30 分钟</span>' +
      '<div style="font-size:11px;color:var(--muted)">末班 21:30，后移后仍有 40 分钟余量</div></div>' +
      '<span class="tag">调整</span>',
    '<div><span class="to">其余 5 个地点不动</span>' +
      '<div style="font-size:11px;color:var(--muted)">广济桥 · 牌坊街 · 老柯牛肉 · 西湖公园 · 凤凰洲</div></div>' +
      '<span class="tag">保留</span>'
  ];
  push({ role: 'ai', kind: 'text', text: '改了 3 处，其他没动。' });
  push({ role: 'ai', kind: 'diff', text: '', keep: 5, before: before, after: after, rows: rows });
  S.chips = ['就按这个', '撤销'];
  render();
  setTimeout(() => animateDiff(), 60);
}
function animateDiff() {
  const rows = document.querySelectorAll('#diffCard .drow');
  if (rm() || typeof gsap === 'undefined') { rows.forEach(r => r.classList.add('show')); return; }
  gsap.from(rows, { opacity: 0, y: 8, duration: .32, stagger: .06, ease: 'power2.out', clearProps: 'opacity,transform' });
  rows.forEach((r, i) => setTimeout(() => r.classList.add('show'), 120 + i * 90));
}
function applyChange() {
  const d = trip(); if (!d || S.changed) return;
  // 记录 Flip 首态
  const before = {};
  if (typeof Flip !== 'undefined') {
    document.querySelectorAll('.trow, .daycard').forEach((el, i) => { before[el.getAttribute('data-row') || 'd' + i] = Flip.getState(el); });
  }
  if (S.stack[S.stack.length - 1] === 'route') S.stack.pop();
  S.changed = true;
  S.repl[CHANGE.from] = CHANGE.to;
  const di = CHANGE.dayIndex;
  const day = d.days[di];
  day.rows.forEach((r, i) => {
    if (r.type === 'spot' && toMin(r.t) > toMin(CHANGE.after)) {
      const rk = day.id + ':' + (r.id || 'x' + i);
      S.shift[rk] = (S.shift[rk] || 0) + CHANGE.shift;
    }
  });
  if (S.tab === 'chat' || !S.stack.length) { /* 留在对话，给一条确认 */ }
  push({ role: 'ai', kind: 'text', text: '已按这个改。人均 ' + tripTotal(d) + '，' + (budgetNow() - tripTotal(d) >= 0 ? '剩 ' + money(budgetNow() - tripTotal(d)) : '超 ' + money(tripTotal(d) - budgetNow())) + '。' });
  S.chips = ['看看行程', '导出这张'];
  render();
  toast('已改线 · 人均 ' + money(tripTotal(d)), undoChange);
  setTimeout(() => {
    if (typeof Flip === 'undefined') return;
    document.querySelectorAll('.trow').forEach((el, i) => {
      const st = before[el.getAttribute('data-row')];
      if (st) Flip.from(st, { duration: .34, ease: 'power2.out', absolute: false, nested: false });
    });
  }, 20);
}
function undoChange() {
  const d = trip(); if (!d) return;
  if (S.stack[S.stack.length - 1] === 'route') S.stack.pop();
  S.changed = false;
  delete S.repl[CHANGE.from];
  const di = CHANGE.dayIndex, day = d.days[di];
  day.rows.forEach((r, i) => {
    if (r.type === 'spot' && toMin(r.t) > toMin(CHANGE.after)) {
      const rk = day.id + ':' + (r.id || 'x' + i);
      S.shift[rk] = 0;
    }
  });
  S.msgs = S.msgs.filter(m => m.kind !== 'diff' && !(m.kind === 'text' && /已按这个改/.test(m.text || '')));
  S.chips = COPY.changeChips.slice();
  render();
  toast('已撤销');
}

/* ---------------- 卡片堆 ---------------- */
const CANDS = {
  xihu: [
    { name: '潮州木雕馆', sim: 92, dist: '800 米 · 步行 10 分钟', price: 20, img: IMG.paifangStreet,
      df: '把一小时的室外换成一层楼的木雕，下雨天里最有分量', indoor: true, dur: 60, why: '木雕在一层，半小时看完', cat: null,
      evi: ['ok', '门票 ¥20，学生半价', '室内，雨天不用改时间'] },
    { name: '己略黄公祠', sim: 78, dist: '打车 12 分钟', price: 10, img: IMG.chaozhouWest,
      df: '同一条街的老祠堂，木雕更密，但院子只够站 20 人', indoor: true, dur: 45, why: '院子小，人多了站不开', cat: null,
      evi: ['ok', '门票 ¥10，现金更快', '院子 40 平米，超过 6 人拥挤'] },
    { name: '韩文公祠', sim: 68, dist: '打车 8 分钟', price: 20, img: IMG.hanWengong,
      df: '更像坐下来躲雨，不算逛，三个人要 ¥105', indoor: true, dur: 60, why: '一壶茶坐一下午，适合等雨停', cat: 'food',
      evi: ['warn', '人均 ¥35，一壶茶配两碟点心', '三个人 ¥105，比门票贵'] }
  ],
  shaguo: [
    { name: '老妈宫粽球', sim: 88, dist: '步行 8 分钟', price: 25, img: IMG.zongqiu,
      df: '甜咸各一，一只两个人分，比砂锅轻一半', indoor: true, dur: 45, why: '甜咸各一，人均 25', cat: 'food',
      evi: ['ok', '人均 ¥25，甜咸各一', '走 8 分钟，不用打车'] },
    { name: '老姿娘粿汁', sim: 81, dist: '步行 12 分钟', price: 20, img: IMG.shantouStreet,
      df: '粿汁配卤味，本地学生的晚饭，站着吃也快', indoor: true, dur: 40, why: '粿汁配卤味，15 分钟能吃完', cat: 'food',
      evi: ['ok', '人均 ¥20，加卤蛋 ¥3', '18:00 后要拼桌'] },
    { name: '广场轮渡夜市', sim: 62, dist: '打车 15 分钟', price: 30, img: IMG.ferry,
      df: '江边一排摊，能边走边吃，但没有座位', indoor: false, dur: 50, why: '边走边吃，江风大', cat: 'food',
      evi: ['warn', '没有座位，站着吃', '下雨天不营业'] }
  ],
  qingao: [
    { name: '北回归线广场', sim: 90, dist: '步行 6 分钟', price: 0, img: IMG.nanAoCoast,
      df: '同一个沙滩的另一头，有标志塔和树荫，人少', indoor: false, dur: 40, why: '同一片沙滩，走 6 分钟就到', cat: null,
      evi: ['ok', '免费，有遮阳棚', '中午没有树荫'] },
    { name: '宋井', sim: 74, dist: '打车 10 分钟', price: 12, img: IMG.zongbingFu,
      df: '海边一口宋代老井，院子小，二十分钟看完', indoor: false, dur: 40, why: '一口宋代老井，院子小', cat: null,
      evi: ['ok', '门票 ¥12', '院子 200 平米，看完 20 分钟'] },
    { name: '后宅镇老街', sim: 58, dist: '公交 20 分钟', price: 0, img: IMG.shantouStreet,
      df: '买菜的老街，能吃到刚上岸的小海鲜，下午收摊', indoor: false, dur: 60, why: '买菜的老街，下午三点收摊', cat: 'food',
      evi: ['warn', '15:00 后陆续收摊', '没有正经座位'] }
  ]
};
function candsFor(id) { return CANDS[id] || CANDS.xihu; }

/* ---------------- 层：菜单 / 抽屉 / 微调 / toast ---------------- */
function layersHTML() {
  let h = (typeof placeSheetHTML === 'function' ? placeSheetHTML() : '');
  if (S.stackOpen) {
    const list = candsFor(S.stackPoint);
    const cards = list.map((c, i) => {
      const z = 3 - i;
      return '<div class="sc" data-cand="' + i + '" style="z-index:' + z + '">' +
        '<div class="cov"><img src="' + c.img + '" alt="">' +
        '<div class="sim">' + c.sim + '% 相似</div></div>' +
        '<div class="bd"><h4>' + esc(c.name) + '</h4>' +
        '<div class="met">' + esc(c.dist) + ' · 人均 ' + money(c.price) + '</div>' +
        '<div class="df">' + esc(c.df) + '</div></div></div>';
    }).join('');
    h += '<div class="sheet on" id="sheet">' +
      '<div class="gr"></div>' +
      '<div class="sheet-h"><h3>换一个</h3><button data-act="close-all">收起</button></div>' +
      '<div class="sheet-sub">3 个相近的选择 · 右滑用它，左滑跳过</div>' +
      '<div class="stack" id="stack">' + cards +
        '<div class="stack-empty" id="stackEmpty" style="display:none">' +
        '<b>就这 3 个，都很像</b><p>再换就要出古城了。<br>要不要先留着原来的？</p></div>' +
      '</div>' +
      '<div class="swipe-hint"><span>← 跳过</span><span>用它 →</span></div>' +
      '</div>';
  }
  if (S.miniOpen) {
    const d = trip();
    const rows = d ? rowsOf(S.dayIndex).filter(r => r.type === 'spot') : [];
    h += '<div class="mini on" id="mini">' +
      '<div class="gr"></div>' +
      '<div class="sheet-h"><h3>逐条微调</h3><button data-act="close-all">完成</button></div>' +
      '<div class="sheet-sub">' + (d ? d.days[S.dayIndex].name : '') + ' · 点 −/+ 每次挪 30 分钟</div>' +
      rows.map(r => '<div class="row"><span class="tm">' + r.t + '</span><span class="nm">' + esc(r.name) + '</span>' +
        '<span class="btns"><button data-act="shift" data-id="' + r.id + '" data-v="-30" aria-label="提前">−</button>' +
        '<button data-act="shift" data-id="' + r.id + '" data-v="30" aria-label="推后">+</button></span></div>').join('') +
      '<div style="margin-top:14px"><button class="btn btn-g" style="width:100%;height:42px;border-radius:12px;font-size:13px" data-act="close-all">就好了</button></div>' +
      '</div>';
  }
  return h;
}

/* ---------------- 水滴展开：一颗卡片长成全屏对话 ---------------- */
/* 稳版：整页直切（淡入 + 朝着被点的那块轻推一下），不做窗口生长，不做小卡片 */
function dropBusy() { return !!document.querySelector('.dropwrap'); }

function dropBox(host, el) {
  var p = host.getBoundingClientRect();
  var r = el.getBoundingClientRect();
  var k = p.width / (host.offsetWidth || p.width) || 1;
  return { x: (r.left - p.left) / k, y: (r.top - p.top) / k, w: r.width / k, h: r.height / k };
}

function dropAppBox(phone) {
  var p = phone.getBoundingClientRect();
  var a = $('#app').getBoundingClientRect();
  var k = p.width / (phone.offsetWidth || p.width) || 1;
  return { x: (a.left - p.left) / k, y: (a.top - p.top) / k, w: a.width / k, h: a.height / k };
}

function dropSel(el) {
  if (!el || !el.tagName) return '';
  if (el.id) return '#' + el.id;
  var cls = (el.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean).join('.');
  var act = el.getAttribute('data-act');
  var sel = el.tagName.toLowerCase() + (cls ? '.' + cls : '');
  if (act) sel += '[data-act="' + act + '"]';
  return sel;
}

/* 一整页，直接铺满；只在纵向上朝着被点的那块偏一点点 */
function dropCard(html) {
  var phone = $('#phone');
  var to = dropAppBox(phone);
  var wrap = document.createElement('div');
  wrap.className = 'dropwrap';
  var card = document.createElement('div');
  card.className = 'dropcard';
  card.style.left = to.x + 'px';
  card.style.top = to.y + 'px';
  card.style.width = to.w + 'px';
  card.style.height = to.h + 'px';
  var inner = document.createElement('div');
  inner.className = 'dropin';
  inner.style.width = to.w + 'px';
  inner.style.height = to.h + 'px';
  inner.innerHTML = html;
  card.appendChild(inner);
  wrap.appendChild(card);
  phone.appendChild(wrap);
  return { wrap: wrap, card: card, inner: inner, to: to };
}

function dropOpen(el, tab) {
  if (dropBusy()) return;
  var phone = $('#phone');
  if (!phone) return;
  var to = dropAppBox(phone);
  var from = el && el.getBoundingClientRect().width ? dropBox(phone, el) : null;
  if (S.tab && S.tab !== 'chat') S.dropBackTab = S.tab;
  S.tab = tab || 'chat';
  S.stack = [];
  S.dropSel = el ? dropSel(el) : '';
  S.dropFrom = from;

  var o = dropCard(currentView());
  var app = $('#app');
  var tb = $('#tabbar');
  if (tb) tb.classList.add('hid');

  /* 起点朝着被点的那块稍微偏一点，读起来像"从那里长出来" */
  var lift = 0;
  if (from) {
    var cy = from.y + from.h / 2;
    lift = cy > (to.y + to.h / 2) ? 10 : -10;
  }
  var ms = rm() ? 1 : 240;
  var a = o.card.animate([
    { opacity: 0, transform: 'translateY(' + lift + 'px) scale(.986)' },
    { opacity: 1, transform: 'translateY(0) scale(1)' }
  ], { duration: ms, easing: 'cubic-bezier(.22,.7,.24,1)', fill: 'both' });
  var fade = app.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: ms, easing: 'cubic-bezier(.3,0,.4,1)', fill: 'both'
  });

  var done = function () {
    fade.cancel();
    var w = o.wrap;
    if (w && w.parentNode) w.parentNode.removeChild(w);
    render(false);
  };
  a.finished.then(done, done);
}

function dropClose() {
  if (dropBusy()) return;
  var phone = $('#phone');
  if (!phone) return;
  var app = $('#app');
  var html = app.innerHTML;
  var back = (S.dropBackTab && S.dropBackTab !== 'chat') ? S.dropBackTab : 'plan';

  S.tab = back;
  render(false);
  var tb2 = $('#tabbar');
  if (tb2) tb2.classList.add('hid');

  var el2 = null;
  if (S.dropSel) { try { el2 = document.querySelector(S.dropSel); } catch (e) { el2 = null; } }
  var to = (el2 && el2.getBoundingClientRect().width) ? dropBox(phone, el2) : S.dropFrom;

  var o = dropCard(html);
  var box = o.to;
  var lift = 0;
  if (to) lift = (to.y + to.h / 2) > (box.y + box.h / 2) ? 10 : -10;
  var ms = rm() ? 1 : 200;
  var a = o.card.animate([
    { opacity: 1, transform: 'translateY(0) scale(1)' },
    { opacity: 0, transform: 'translateY(' + lift + 'px) scale(.986)' }
  ], { duration: ms, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'both' });

  var done = function () {
    var w = o.wrap;
    if (w && w.parentNode) w.parentNode.removeChild(w);
    var tb3 = $('#tabbar');
    if (tb3 && !S.stack.length) tb3.classList.remove('hid');
  };
  a.finished.then(done, done);
}
/* ---------------- 事件 ---------------- */
const ACT = {
  tab(el) { const t = el.dataset.tab; if (t === S.tab && !S.stack.length) return; S.tab = t; S.stack = []; closeAll(); render(undefined, 'tab'); },
  seg(el) { S.seg = el.dataset.seg; render(); },
  menu() { S.menu = !S.menu; render(); },
  'close-all'() { closeAll(); render(); },
  reset() {
    S.menu = false; S.tab = 'chat'; S.stack = []; S.msgs = []; S.phase = 'open';
    S.chips = COPY.chips.slice(); S.tripId = null; S.budget = null; S.repl = {}; S.shift = {}; S.changed = false;
    S.checksOpen = false; S.weatherGone = false; S.catOpen = {}; boot(); render();
  },
  'demo-trip'() {
    S.menu = false; S.tripId = 'weekend'; S.budget = 450;
    S.phase = 'done';
    S.msgs = [
      { role: 'ai', kind: 'text', text: COPY.open },
      { role: 'me', text: '周末去南澳' },
      { role: 'ai', kind: 'text', text: COPY.askBudget.weekend },
      { role: 'me', text: '450 够' },
      { role: 'ai', kind: 'text', text: '好，我按人均 450 排。先看三件事：能不能回、几点回、钱够不够。' },
      { role: 'ai', kind: 'result', text: '排好了。两天走 ' + spotCount(DATA.weekend) + ' 个地点，公交加高铁，人均 ' + tripTotal(DATA.weekend) + '。',
        hint: '一句话就能改：把哪段换掉、想早点回、想多吃一顿。' }
    ];
    S.stack = ['trip']; S.tab = 'chat'; S.chips = COPY.changeChips.slice();
    render();
  },
  'demo-fail'() {
    S.menu = false; S.tab = 'chat'; S.stack = []; S.chips = [];
    if (!S.tripId) { S.tripId = 'weekend'; S.budget = 450; }
    S.phase = 'done';
    push({ role: 'me', text: '帮我改一下第二天的晚饭' });
    push({ role: 'ai', kind: 'error' });
    render();
  },
  back() {
    if (S.tab === 'chat' && !S.stack.length) { dropClose(); return; }
    if (S.tab === 'trip' && !S.stack.length) { S.tab = 'trips'; render(undefined, 'tab'); return; }
    S.stack.pop(); render(undefined, S.stack.length ? 'pop' : 'tab');
  },
  day(el) { S.dayIndex = +el.dataset.i; S.stack.push('day'); render(undefined, 'push'); },
  export() { S.stack.push('export'); render(undefined, 'push'); },
  'open-trip'() { S.tab = 'trip'; S.stack = []; closeAll(); render(undefined, 'tab'); },
  'open-route'() { S.stack.push('route'); render(undefined, 'push'); },
  checks() { S.checksOpen = !S.checksOpen; render(); },
  weather() { S.stack.push('route'); render(undefined, 'push'); },
  cat(el) { const k = el.dataset.cat; S.catOpen[k] = !S.catOpen[k]; render(); },
  send() { const inp = $('#inp'); if (inp && inp.value.trim()) doSend(inp.value.trim()); },
  chip(el) {
    const v = el.dataset.v || el.textContent.trim();
    handleChip(v);
  },
  accept(el) { toast('已采纳 · ' + (findRow(el.dataset.id) || {}).name); },
  swap(el) { S.stackPoint = el.dataset.id; S.stackOpen = true; render(); mountStack(); },
  mini() { S.miniOpen = true; render(); },
  point(el) { S.miniOpen = true; S.miniRow = el.dataset.id; render(); },
  shift(el) {
    const d = trip(); if (!d) return;
    const di = S.dayIndex, day = d.days[di], v = +el.dataset.v;
    const rows = rowsOf(di);
    const at = rows.findIndex(r => r.id === el.dataset.id);
    if (at < 0) return;
    const keys = [];
    rows.slice(at).forEach((r, k) => {
      const key = day.id + ':' + (r.id || 'x' + (at + k));
      S.shift[key] = (S.shift[key] || 0) + v;
      keys.push(key);
    });
    S.log.unshift({ t: rows[at].t, txt: '「' + rows[at].name + '」及之后整体' + (v > 0 ? '后移 ' : '提前 ') + Math.abs(v) + ' 分钟' });
    syncSavedTrip();
    render();
    toast((v > 0 ? '后移 ' : '提前 ') + Math.abs(v) + ' 分钟', () => {
      keys.forEach(k => { S.shift[k] = (S.shift[k] || 0) - v; });
      S.log.shift(); syncSavedTrip(); render(); toast('已还原');
    });
  },
  'gen-stop'(){
    if (S.phase !== 'gen') return;
    if (S.genTl) { try { S.genTl.kill(); } catch (e) {} S.genTl = null; }
    if (S.genTo) { clearTimeout(S.genTo); S.genTo = null; }
    S.msgs = S.msgs.filter(m => m.kind !== 'gen');
    S.phase = 'open';
    S.chips = [];
    push({ role: 'ai', kind: 'text', text: '停了，什么都没改。再说一句就行——比如「周末去南澳，两个人」。', who: '' });
    render();
    toast('已停止生成');
  },
  'peek'() { S.tab = 'trip'; render(); },
  retry() { toast('正在重试…'); setTimeout(() => toast('还是连不上，先看本地副本'), 900); },
  save() { toast('长图已存到相册'); },
  'copy-text'() { toast('行程文本已复制'); },
  'copy-link'() { toast('只读链接已复制'); },
  'apply-tip'() { if (S.extra) { S.extra = 0; toast('已撤销这一笔'); render(); return; } S.extra = 38; toast('已加一顿蚝烙 · 人均 ' + money(tripTotal()), null); render(); },
  'apply-change'() { applyChange(); },
  'undo-change'() { undoChange(); },
  'toast-undo'() { if (S.undoFn) S.undoFn(); $('#toast').classList.remove('on'); },
  'map-expand'() { toast('演示版未接高德 · 示意图已够看路线'); }
};
function findRow(id) {
  if (!trip()) return null;
  for (let i = 0; i < trip().days.length; i++) {
    const r = rowsOf(i).find(x => x.id === id);
    if (r) return r;
  }
  return null;
}
function handleChip(v) {
  if (S.phase === 'open') {
    const map = { '明天下午 4 小时': 'halfday', '周末去南澳': 'weekend', '家长来，陪一天': 'family' };
    if (map[v]) { startFlow(map[v]); return; }
    // 自由输入：按关键词猜
    if (/南澳|周末/.test(v)) return startFlow('weekend');
    if (/家长|陪/.test(v)) return startFlow('family');
    return startFlow('halfday');
  }
  if (S.phase === 'ask') { chooseBudget(v); return; }
  if (S.phase === 'done') {
    if (v === '就按这个') { applyChange(); return; }
    if (v === '撤销') { undoChange(); return; }
    if (v === '看看行程' || v === '就这一天') { S.tab = 'trip'; S.stack = []; render(); return; }
    if (v === '导出这张') { S.stack = ['export']; render(); return; }
    if (v === '改成两天') { startFlow('weekend'); return; }
    doChange(v);
  }
}
function doSend(text) {
  const inp = $('#inp'); if (inp) inp.value = '';
  if (S.phase === 'open') {
    if (/南澳|周末/.test(text)) return startFlow('weekend');
    if (/家长|陪/.test(text)) return startFlow('family');
    if (/明天|下午|小时/.test(text)) return startFlow('halfday');
    return startFlow('weekend');
  }
  if (S.phase === 'ask') { chooseBudget(text); return; }
  doChange(text);
}
function closeAll() {
  S.menu = false; S.stackOpen = false; S.miniOpen = false;
  $('#mask') && $('#mask').classList.remove('on');
}

/* ---------------- 卡片堆：GSAP Draggable ---------------- */
function mountStack() {
  const mask = $('#mask'); if (mask) mask.classList.add('on');
  const stack = $('#stack'); if (!stack) return;
  const cards = Array.from(stack.querySelectorAll('.sc'));
  let top = 0;

  const layout = (anim) => {
    cards.forEach((c, i) => {
      const d = i - top;
      if (d < 0) { c.style.display = 'none'; return; }
      c.style.display = 'flex';
      const cfg = { x: 0, y: d * 8, scale: 1 - d * .035, rotate: 0, opacity: 1 };
      if (anim) gsap.to(c, Object.assign({ duration: .3, ease: 'power2.out' }, cfg));
      else gsap.set(c, cfg);
      c.style.pointerEvents = d === 0 ? 'auto' : 'none';
    });
  };
  const snap = (el) => gsap.to(el, { x: 0, rotate: 0, duration: .32, ease: 'back.out(1.7)' });
  const fly = (el, dir) => {
    gsap.killTweensOf(el);
    gsap.to(el, {
      x: dir * 460, rotate: dir * 12, opacity: 0, duration: .22, ease: 'power2.out',
      onComplete() {
        if (dir > 0) { applyRepl(S.stackPoint, candsFor(S.stackPoint)[+el.dataset.cand]); return; }
        el.style.display = 'none';
        top++;
        const next = cards[top];
        if (!next) { const em = $('#stackEmpty'); if (em) em.style.display = 'flex'; return; }
        layout(true);
        bind();
      }
    });
  };
  const bind = () => {
    const el = cards[top];
    if (!el) return;
    Draggable.create(el, {
      type: 'x', inertia: true, bounds: { minX: -155, maxX: 155 }, edgeResistance: .82,
      onDrag() { gsap.set(el, { rotate: this.x / 22 }); },
      onThrowUpdate() { gsap.set(el, { rotate: this.x / 22 }); },
      onClick() { fly(el, 1); },
      onDragEnd() { if (Math.abs(this.x) > 96) fly(el, Math.sign(this.x)); },
      onThrowComplete() { if (Math.abs(this.x) <= 96) snap(el); }
    });
  };
  layout(false);
  bind();
}
function bindStackTop() { /* 兼容占位 */ }
function syncSavedTrip() {
  const d = trip(); if (!d) return;
  const t = (S.trips || []).find(x => x.id === (S.tripId || 'weekend'));
  if (!t) return;
  t.sub = d.days.length + ' 天 · ' + spotCount(d) + ' 个地点 · 2 人';
  t.money = tripTotal(d);
}
function applyRepl(id, c) {
  const before = S.repl[id] ? Object.assign({}, S.repl[id]) : null;
  const oldName = (findRow(id) || {}).name || '原地点';
  S.repl[id] = { name: c.name, cost: c.price, dur: c.dur || 60, why: c.why || c.df,
    img: c.img, indoor: !!c.indoor, evi: c.evi, cat: c.cat || null };
  S.log.unshift({ t: '', txt: '把「' + oldName + '」换成「' + c.name + '」' });
  closeAll();
  syncSavedTrip();
  toast('已换成 ' + c.name, () => {
    if (before) S.repl[id] = before; else delete S.repl[id];
    S.log.shift(); closeAll(); syncSavedTrip(); render(); toast('已还原');
  });
  render();
}

/* ---------------- 启动 ---------------- */
function boot() {
  S.msgs = [];
  push({ role: 'ai', kind: 'text', text: COPY.open });
  S.chips = COPY.chips.slice();
  S.phase = 'open';
}
/* 外框等比缩放：任何窗口都要看得到整台 iPhone，而不是被裁掉或干脆隐藏 */
function fitStage() {
  const W = window.innerWidth, H = window.innerHeight;
  if (W <= 400) { document.documentElement.style.setProperty('--fit', '1'); return; }
  const s = Math.min(1, (W - 56) / 436, (H - 48) / 906);
  document.documentElement.style.setProperty('--fit', Math.max(.42, +s.toFixed(3)));
}
window.addEventListener('resize', fitStage);
window.addEventListener('orientationchange', fitStage);
fitStage();

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'chip') { e.preventDefault(); handleChip(el.dataset.v || el.textContent.trim()); return; }
  const fn = ACT3[act] || ACT[act];
  if (fn) { e.preventDefault(); fn(el); }
});
document.addEventListener('keydown', e => {
  if (e.target && e.target.matches && e.target.matches('input,textarea')) { if (e.key === 'Escape') e.target.blur(); return; }
  if (/^[1-3]$/.test(e.key)) { S.tab = ['explore', 'plan', 'budget'][+e.key - 1]; S.stack = []; closeAll(); render(); }
  if (e.key === 'Escape') {
    if (S.stackOpen || S.miniOpen || S.menu) { closeAll(); render(); }
    else if (S.stack.length) { S.stack.pop(); render(); }
  }
});
/* 渲染 chips / menu 的公共片段在视图里注入 */
const _render = render;
render = function (k, anim) { _render(k, anim); paintChips(); };
function paintChips() {
  // 把 chip 行插到对话末尾
  if (S.tab !== 'chat' || S.stack.length) return;
  const sc = $('#scroller');
  if (!sc) return;
  const old = $('#chipRow'); if (old) old.remove();
  if (!S.chips || !S.chips.length) return;
  const row = document.createElement('div');
  row.className = 'chips';
  row.id = 'chipRow';
  row.innerHTML = S.chips.map(c => '<button class="chip" data-act="chip" data-v="' + esc(c) + '">' + esc(c) + '</button>').join('');
  const foot = $('#chatFoot');
  if (foot && S.phase === 'open' && S.msgs.length <= 1) {
    foot.innerHTML = '';
    foot.appendChild(row);
    return;
  }
  row.style.margin = '14px 0 4px 36px';
  sc.appendChild(row);
  sc.scrollTop = sc.scrollHeight;
}
boot();
render();

if (typeof gsap !== 'undefined') {
  gsap.defaults({ ease: 'power2.out' });
  if (rm()) gsap.globalTimeline.timeScale(0);
}
})();
