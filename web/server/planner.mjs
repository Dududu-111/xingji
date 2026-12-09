/**
 * 规划器：把「一句话 + 几个选项」变成一份带来源的行程。
 *
 * 每个环节都可以单独降级：
 *  读懂需求：有大模型用大模型，没有就规则
 *  找候选：  高德 POI（有 key）/ 内置真实地点库
 *  补证据：  每个候选查一次网，取回「门票/开放时间/怎么去」的原话和链接
 *  看天气：  7 天预报；雨天把室外点往后排
 *  排路线：  先把景点串成一条可走的路径，再按天切段（同一天不来回跑）
 *  算时间：  真实车程（OSRM / 高德），到点、开放时间、午饭窗口都在这里处理
 *  写理由：  大模型写主题，或直接用检索到的原话
 */
import { SEEDS, CITIES, DEPART } from './data/seeds.mjs';
import { search } from './providers/websearch.mjs';
import { forecastFor } from './providers/weather.mjs';
import { leg as routeLeg, haversine } from './providers/route.mjs';
import * as amap from './providers/amap.mjs';
import { chatJSON, chat, llmReady } from './providers/llm.mjs';
import { CONFIG } from './config.mjs';

const debug = (m) => { if (process.env.XJ_DEBUG) console.error('[planner]', String(m)); };

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const PREF_WORDS = {
  海边: ['海', '湾', '沙滩', '岛', '灯塔'],
  海滩: ['沙滩', '海滩', '海滨', '湾', '浴场'],
  商场: ['商场', '广场', '购物', '百货', '万象', '万达', '苏宁', '合胜', '超市', '商城'],
  购物: ['商场', '广场', '购物', '百货', '万象', '万达', '苏宁', '合胜', '超市', '商城'],
  古迹: ['古', '祠', '寺', '庙', '桥', '府', '老宅', '遗址', '骑楼'],
  美食: ['吃', '餐', '小吃', '牛肉', '海鲜', '粥', '粿'],
  拍照: ['景', '塔', '桥', '日落', '日出', '海滩', '广场'],
  自然: ['山', '森林', '公园', '湖', '湾', '岛'],
  室内: ['馆', '祠', '庙', '室内', '展'],
  亲子: ['公园', '广场', '馆', '沙滩'],
  人文: ['祠', '馆', '庙', '古', '府', '骑楼', '街'],
};
const PACE = { 轻松: 2, 标准: 3, 紧凑: 4 };
const MEAL = 35; // 没排到明确餐馆时的午饭估算人均

const pad = (n) => String(n).padStart(2, '0');
const hhmm = (m) => pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60);
const toMin = (v) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '').trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const money = (n) => '¥' + Math.round(n);
const isoOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return isoOf(d);
}
function dayMeta(iso) {
  const d = new Date(iso + 'T00:00:00');
  return { iso, ymd: d.getMonth() + 1 + '/' + d.getDate(), week: WEEK[d.getDay()] };
}

/* ---------------------------------------------------------------- 1. 读需求 */

export async function parseBrief(brief, chips = {}, opts = {}) {
  const text = String(brief || '').trim();
  const out = {
    destination: chips.destination || '',
    days: Number(chips.days) || 0,
    people: Number(chips.people) || 2,
    budget: Number(chips.budget) || 0,
    pace: chips.pace || '',
    interests: Array.isArray(chips.interests) ? chips.interests.slice() : [],
    transport: chips.transport || '公交+步行',
    date: chips.date || '',
    origin: chips.origin || '',
    brief: text,
    mustSee: [],
    avoid: [],
  };

  if (!out.destination) {
    const hit = Object.keys(CITIES).find((c) => text.includes(c));
    if (hit) out.destination = hit;
  }
  if (!out.days) {
    const m = text.match(/([一二两三四五六七1234567])\s*[天日](?![历程期])/);
    if (m) out.days = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7 }[m[1]] || Number(m[1]);
  }
  if (!out.budget) {
    const bm = text.match(/(?:预算|人均|一共|总共|最多)\s*(?:一人|一个人)?\s*[¥￥]?\s*(\d{2,5})/) ||
               text.match(/[¥￥]\s*(\d{2,5})/);
    if (bm) { out.budget = Number(bm[1]); out.ruleBudget = out.budget; }
  }
  if (!out.days && /半天|半日|一下午|一上午/.test(text)) out.days = 1;
  if (!out.pace) out.pace = /轻松|慢慢|不累|放松|不想走|少走|带爸妈|带父母|老人|小孩|孩子/.test(text) ? '轻松' : /紧凑|赶|多点|特种兵/.test(text) ? '紧凑' : '标准';
  for (const k of Object.keys(PREF_WORDS)) if (text.includes(k) && !out.interests.includes(k)) out.interests.push(k);
  for (const [a, b] of [['逛街', '商场'], ['购物', '商场'], ['商城', '商场'], ['海滨', '海边'], ['沙滩', '海边'], ['看海', '海边'], ['博物馆', '室内']]) {
    if (text.includes(a) && !out.interests.includes(b)) out.interests.push(b);
  }
  if (/自驾|开车/.test(text)) out.transport = '自驾';
  else if (/打车|滴滴|出租/.test(text)) out.transport = '打车';
  else if (/公交|大巴|地铁|班车/.test(text)) out.transport = '公交+步行';

  if (llmReady()) {
    try {
      const r = await chatJSON([
        {
          role: 'system',
          content:
            '你是行程需求解析器。只输出 JSON：{"destination":string,"days":number,"people":number,"budget":number,' +
            '"pace":"轻松|标准|紧凑","interests":string[],"transport":"公交+步行|打车|自驾","mustSee":string[],"avoid":string[],"arrive":"HH:MM|null","leave":"HH:MM|null"}。' +
            'destination 只写地名（如「南澳」「潮州」）；budget 必须是【人均】预算（元），用户说「一共/总共」才给总额；' +
            '只提取用户明确说出的硬约束：没说的一律给 null（arrive/leave/walkLimit）或空数组，不要推测。',
        },
        { role: 'user', content: text || '（用户没写字，只选了选项）' },
      ], { temperature: 0.1, signal: opts.signal || AbortSignal.timeout(20000) });
      if (r && r.data) {
        const d = r.data;
        if (d.destination) out.destination = String(d.destination).replace(/市$/, '').trim();
        if (d.days) out.days = Number(d.days);
        if (d.people) out.people = Number(d.people);
        if (d.budget) {
          const v = Number(d.budget);
          // 模型常把「两人人均 800」算成总额 1600；文本里明确是人均时以规则解析为准
          const per = /人均|一人|每人|一个人/.test(text);
          const ruleVal = out.ruleBudget || 0;
          out.budget = per && ruleVal && v > ruleVal * 1.5 ? ruleVal : v;
        }
        if (d.pace) out.pace = d.pace;
        if (Array.isArray(d.interests) && d.interests.length) out.interests = [...new Set([...out.interests, ...d.interests])];
        if (d.transport) out.transport = d.transport;
        out.arrive = /^\d{1,2}:\d{2}$/.test(d.arrive || '') ? d.arrive : null;
        out.leave = /^\d{1,2}:\d{2}$/.test(d.leave || '') ? d.leave : null;
        out.mustSee = Array.isArray(d.mustSee) ? d.mustSee.filter(Boolean).slice(0, 4) : [];
        out.avoid = Array.isArray(d.avoid) ? d.avoid.filter(Boolean).slice(0, 4) : [];
        out.parsedBy = r.model;
      }
    } catch (e) { /* 解析失败就让规则继续 */ }
  }

  const ALIAS = { 看海: '海边', 逛街: '商场', 购物: '商场', 商城: '商场', 海滨: '海边', 沙滩: '海边', 摄影: '拍照', 吃饭: '美食', 逛吃: '美食', 博物馆: '室内' };
  out.interests = [...new Set(out.interests.map((it) => ALIAS[it] || it))];
  out.days = Math.min(7, Math.max(1, out.days || 2));
  out.people = Math.min(10, Math.max(1, out.people || 2));
  out.date = out.date || isoOf(new Date());
  return out;
}

/* ---------------------------------------------------------------- 2. 找候选 */

async function recall(brief, log) {
  const city = brief.destination;
  const center = CITIES[city] || null;
  const pool = new Map();
  const push = (p) => {
    if (!p || !p.name || !Number.isFinite(p.lon) || !Number.isFinite(p.lat)) return;
    const key = p.name.replace(/\s+/g, '');
    if (!pool.has(key)) pool.set(key, p);
  };

  // (a) 内置真实地点库（坐标来自 OpenStreetMap）
  for (const p of SEEDS) if (p.city === city || p.area === city) push({ ...p });

  // (b) 高德 POI（有 key 时把周边再扩一圈，任意城市都能规划）
  if (CONFIG.amapKey && city) {
    const KW = {
      海边: ['海滩', '海滨', '沙滩'], 海滩: ['海滩', '海滨'],
      商场: ['商场', '购物中心', '百货'], 购物: ['商场', '购物中心'],
      美食: ['美食', '海鲜'], 古迹: ['古迹', '古建筑', '寺庙'],
      自然: ['公园', '湿地', '山'], 室内: ['博物馆', '展览馆'],
      拍照: ['观景台', '海滨'], 亲子: ['公园', '科技馆'],
    };
    const kws = ['景点'];
    for (const it of brief.interests) for (const k of (KW[it] || [])) if (!kws.includes(k)) kws.push(k);
    for (const [re, k] of [[/商场|购物|逛街/, '商场'], [/海|沙滩/, '海滩'], [/古城|古镇/, '古城'], [/山/, '山']]) {
      if (re.test(brief.brief || '') && !kws.includes(k)) kws.push(k);
    }
    for (const kw of kws.slice(0, 10)) {
      try {
        const list = await amap.poiSearch(kw, city, 10);
        for (const p of list) {
          if (center && haversine(center, p) > (city === '南澳' ? 45 : 20)) continue;
          push({ ...p, dur: 60, cost: 0, indoor: /馆|博物|祠|寺/.test(p.name + p.tag) });
        }
        debug(`高德 POI「${kw}」+${list.length}`);
      } catch (e) { debug('高德 POI 失败：' + e.message); }
    }
    // 吃饭的地方单独找，标成 food，否则一天里没有正餐
    for (const kw of ['美食', '海鲜']) {
      try {
        const list = await amap.poiSearch(kw, city, 8);
        for (const p of list) {
          if (center && haversine(center, p) > (city === '南澳' ? 45 : 25)) continue;
          if (pool.has(p.name.replace(/\s+/g, ''))) continue;
          // 连锁快餐先不收，除非本地馆子实在不够（后面 nearestMeal 有兜底）
          if (/肯德基|麦当劳|汉堡王|必胜客|星巴克|瑞幸|华莱士|便利店|小吃店\(/.test(p.name)) continue;
          push({ ...p, dur: 60, cost: 60, food: true, indoor: true, tag: p.tag || '餐厅', why: '高德地图上的「' + kw + '」商户' });
        }
        debug(`高德餐饮「${kw}」+${list.length}`);
      } catch (e) { debug('高德餐饮失败：' + e.message); }
    }
  }

  let list = [...pool.values()];
  if (center) list = list.filter((p) => haversine(center, p) <= 60);
  // 目标是城市时，优先只留本市区的点（南澳在行政上属汕头，但半天跑不过去）
  const own = list.filter((p) => p.city === city || p.area === city);
  if (own.length >= 4) list = own;
  if (list.length < 3 && !CONFIG.amapKey) {
    const err = new Error(
      `内置地点库里没有「${city}」。配一个高德 Key（server/.env.local 里的 XJ_AMAP_KEY）就能规划任意城市；` +
      '现在能规划的是：南澳、潮州、汕头。'
    );
    err.code = 'UNKNOWN_DESTINATION';
    throw err;
  }
  const hit = (p) => {
    const hay = p.name + ' ' + (p.tag || '');
    return brief.interests.reduce((n, it) => n + ((PREF_WORDS[it] || []).some((w) => hay.includes(w)) ? 1 : 0), 0);
  };
  list.sort((a, b) => hit(b) - hit(a));
  return list.slice(0, 60);
}

/* 让模型从候选里选点（候选接地，只能选名单内的） */
async function selectByLLM(brief, cands, log, attempt = 0, extra = '') {
  if (!llmReady() || !cands.length) return cands;
  const byId = new Map(cands.map((p) => [p.id, p]));
  const short = cands.slice(0, 30).map((p) => ({
    id: p.id, name: p.name, area: p.area || p.city || '', tag: p.tag || '',
    dur: p.dur || 60, cost: p.cost || 0, food: !!p.food, rating: p.rating || null,
  }));
  const sys = '你是行程选点器。只能从 candidates 里选，不得新增或编造地名。' +
    '规则：1) 用户每个偏好至少选 1 个；2) 同一片区的点位尽量排在一起；' +
    '3) 每天选点数按节奏：轻松 2 个、标准 3 个、紧凑 4 个；4) mustSee 必须保留，avoid 必须排除；' +
    (extra ? extra + ' ' : '') +
    '5) 只输出 JSON：{"picks":[{"id":"...","why":"20字内理由","role":"must|optional"}],' +
    '"dropped":[{"id":"...","why":"..."}],"conflicts":["..."]}';
  const user = JSON.stringify({
    destination: brief.destination, days: brief.days, people: brief.people,
    budget: brief.budget, pace: brief.pace, transport: brief.transport,
    preferences: brief.interests, mustSee: brief.mustSee, avoid: brief.avoid,
    candidates: short,
  });
  try {
    const r = await chatJSON([
      { role: 'system', content: sys },
      { role: 'user', content: user },
    ], { temperature: 0.2, signal: AbortSignal.timeout(12000) });
    const picks = (r && r.data && Array.isArray(r.data.picks)) ? r.data.picks : [];
    const ok = picks.filter((x) => x && byId.has(x.id));
    if (!ok.length) { log('选点模型没给出有效结果，按打分选'); return cands; }
    ok.forEach((x, i) => {
      const p = byId.get(x.id);
      p._llmRank = i;
      if (x.why && !p.why) p.why = String(x.why).slice(0, 40);
      p.role = x.role === 'must' ? 'must' : 'optional';
    });
    const missing = (brief.interests || []).filter((it) => !ok.some((x) => {
      const p = byId.get(x.id);
      const hay = p.name + ' ' + (p.tag || '');
      return (PREF_WORDS[it] || []).some((w) => hay.includes(w));
    }));
    if (missing.length && attempt < 1) {
      log('漏了 ' + missing.join('、') + '，再选一次');
      return selectByLLM(brief, cands, log, attempt + 1,
        '上次漏了：' + missing.join('、') + '，这次每个都必须至少选一个。');
    }
    if (missing.length) log('仍然没选到：' + missing.join('、'));
    const rest = cands.filter((p) => p._llmRank === undefined);
    const out = [...ok.map((x) => byId.get(x.id)), ...rest];
    const names = ok.slice(0, 4).map((x) => byId.get(x.id).name).join('、');
    log('模型从 ' + short.length + ' 个候选里选了 ' + ok.length + ' 个：' + names + (ok.length > 4 ? ' 等' : ''));
    const conflicts = ((r.data && r.data.conflicts) || []).filter(Boolean).slice(0, 3);
    if (conflicts.length) log('取舍：' + conflicts.join('；'));
    return out;
  } catch (e) {
    log('选点模型没返回（' + (e.message || '超时') + '），按打分选');
    return cands;
  }
}

/* ---------------------------------------------------------------- 3. 补证据 */

async function enrich(candidates, log) {
  const picked = candidates.slice(0, 8);
  let ok = 0;
  await Promise.all(picked.map(async (p) => {
    if (p.evidence) return;
    try {
      const area = p.area || p.city || '';
      const res = await search(p.name + ' ' + area + ' 门票 开放时间 怎么去', 4);
      const BAD = /zdic|hanyu|dict|baike|wikipedia|zhihu\.com\/question\/\d+$|百度百科/;
      const key = p.name.replace(/[（(].*?[)）]/g, '').slice(0, 2);
      const first = res.results.find((r) => {
        if (BAD.test(r.url)) return false;
        const hay = (r.title || '') + (r.snippet || '');
        const area = p.area || p.city || '';
        return hay.includes(key) && (hay.includes(area) || /门票|开放时间|公交|怎么去|游玩|小时|攻略/.test(hay)) &&
          !/的定义|读音|拼音|汉典|词典|筆畫|笔画|区别|官职/.test(hay);
      });
      if (first) {
        p.evidence = first.snippet;
        p.evidenceUrl = first.url;
        p.evidenceTitle = first.title;
        ok++;
      }
    } catch (e) { /* 单点失败不影响整体 */ }
  }));
  log('核对了 ' + picked.length + ' 个地点的门票与开放时间');
  return candidates;
}

/* ---------------------------------------------------------------- 4. 打分 */

function scoreOf(p, brief, dayKinds) {
  let s = 50;
  const hay = p.name + ' ' + (p.tag || '') + ' ' + (p.why || '');
  for (const it of brief.interests) if ((PREF_WORDS[it] || []).some((w) => hay.includes(w))) s += 10;
  if (p.food) s += 4;
  if (dayKinds.includes('rain') && p.indoor) s += 8;
  if (dayKinds.includes('rain') && !p.indoor) s -= 5;
  if (dayKinds.includes('sun') && /沙滩|海滩|湾/.test(hay)) s += 6;
  if (p.evidence) s += 2;
  if (p.amap) s += 2;
  if (brief.mustSee && brief.mustSee.some((m) => p.name.includes(m))) s += 25;
  if (brief.avoid && brief.avoid.some((m) => p.name.includes(m))) s -= 30;
  s -= Math.min(10, (p.dur || 60) / 40);
  return s;
}

/* ---------------------------------------------------------------- 5. 路线 */

/** 从出发点串一条最省时间的路径（最近邻），返回带 fromKm 的序列 */
function chain(origin, stops) {
  const rest = stops.slice();
  const seq = [];
  let cur = origin;
  while (rest.length) {
    let best = 0, bestKm = Infinity;
    rest.forEach((p, i) => {
      const km = haversine(cur, p);
      if (km < bestKm) { bestKm = km; best = i; }
    });
    const p = rest.splice(best, 1)[0];
    seq.push({ ...p, fromKm: bestKm });
    cur = p;
  }
  return seq;
}

/**
 * 2-opt：在最近邻的基础上，反复尝试「反转一段」，总路程变短就接受。
 * 锁定点（用户钉住的、或文本里明确要求必去的）不参与跨越，保持相对位置。
 */
function twoOpt(origin, seq, isPinned) {
  const pts = [origin, ...seq];
  const n = pts.length;
  if (n < 4) return seq;
  const d = (a, b) => haversine(pts[a], pts[b]);
  const locked = pts.map((p, i) => i > 0 && isPinned(p));
  const total = () => { let t = 0; for (let i = 1; i < n; i++) t += d(i - 1, i); return t; };
  let best = total();
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 80) {
    improved = false;
    for (let i = 1; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        let cross = false;
        for (let k = i; k <= j; k++) if (locked[k]) { cross = true; break; }
        if (cross) continue;
        const tail = j + 1 < n ? d(i, j + 1) : 0;
        const delta = d(i - 1, j) + tail - d(i - 1, i) - (j + 1 < n ? d(j, j + 1) : 0);
        if (delta < -1e-6) {
          const mid = pts.slice(i, j + 1).reverse();
          pts.splice(i, mid.length, ...mid);
          best += delta;
          improved = true;
        }
      }
    }
  }
  return pts.slice(1);
}

/** 离某点最近的饭点（避免两天吃同一家） */
function nearestMeal(from, meals, used) {
  let best = null, bestKm = Infinity;
  for (const m of meals) {
    if (used.has(m.id)) continue;
    const km = haversine(from, m);
    if (km < bestKm && km <= 12) { bestKm = km; best = m; }
  }
  if (best) used.add(best.id);
  return best;
}

async function travel(from, to, brief) {
  let leg;
  try { leg = CONFIG.amapKey ? await amap.driving(from, to) : await routeLeg(from, to); }
  catch (e) { leg = await routeLeg(from, to); }
  const factor = brief.transport === '自驾' ? 1 : 0.75;
  const extra = brief.transport === '公交+步行' ? 8 : 0;
  return { ...leg, min: Math.max(5, Math.round(leg.min * factor) + extra) };
}

/* ---------------------------------------------------------------- 6. 排一天 */

async function scheduleDay({ meta, sights, meal, brief, origin }) {
  const rainy = meta.weather && meta.weather.kind === 'rain';
  let now = meta.weather && meta.weather.kind === 'sun' ? 8 * 60 + 30 : 9 * 60;
  const rows = [];
  let prev = origin;
  let mealDone = false;
  const pushTransit = async (to, back = false) => {
    const leg = await travel(prev, back ? origin : to, brief);
    rows.push({
      t: hhmm(now), type: 'transit',
      label: back ? prev.name + ' → ' + origin.name : prev.name + ' → ' + to.name,
      min: leg.min, km: leg.km, line: (leg.line && String(leg.line).length <= 16) ? leg.line : '', mode: brief.transport,
      cost: Math.round(leg.km * (brief.transport === '自驾' ? 0.8 : 0.3)),
      back: !!back,
    });
    now += leg.min + 5;
    if (!back) prev = to;
  };

  for (const p of sights) {
    if (now >= 18 * 60) break;
    p.dur = Math.max(30, p.dur || 60);
    // 午饭窗口：11:00–13:30 之间，先把饭排了
    if (!mealDone && meal && now >= 11 * 60 && now <= 13 * 60 + 30) {
      await pushTransit(meal);
      rows.push(spotRow(meal, now, rainy));
      now += (meal.dur || 60) + 10;
      mealDone = true;
      prev = meal;
    }
    await pushTransit(p);
    const open = p.hours ? p.hours[0] : 0;
    const close = p.hours ? p.hours[1] : 22 * 60;
    if (now < open) now = open;
    const dur = Math.min(p.dur || 60, Math.max(30, close - now));
    if (dur < 20) continue;
    rows.push(spotRow(p, now, rainy));
    now += dur + 10;
    prev = p;
  }

  // 还没吃：收尾前补一顿
  if (!mealDone && meal && now <= 15 * 60) {
    if (now < 11 * 60) now = 11 * 60;
    await pushTransit(meal);
    rows.push(spotRow(meal, now, rainy));
    now += (meal.dur || 60) + 10;
    mealDone = true;
    prev = meal;
  }

  if (!rows.some((r) => r.type === 'spot')) return null;

  // 回程
  const back = await travel(prev, origin, brief);
  rows.push({
    t: hhmm(now), type: 'transit', label: prev.name + ' → ' + origin.name,
    min: back.min, km: back.km, line: (back.line && String(back.line).length <= 16) ? back.line : '', mode: brief.transport,
    cost: Math.round(back.km * (brief.transport === '自驾' ? 0.8 : 0.3)), back: true,
  });
  now += back.min;

  const spots = rows.filter((r) => r.type === 'spot');
  const ticket = spots.reduce((s, r) => s + (r.cost || 0), 0);
  const transit = rows.filter((r) => r.type === 'transit').reduce((s, r) => s + (r.cost || 0), 0);
  return {
    meta, rows, endMin: now, cost: ticket + transit, ticket, transit,
    name: spots.filter((s) => !s.food).map((s) => s.name).slice(0, 2).join(' · ') || spots[0].name,
    rainHits: rainy ? spots.filter((s) => !s.indoor).length : 0,
  };
}

function spotRow(p, now, rainy) {
  return {
    t: hhmm(now), type: 'spot', id: p.id || '', name: p.name, min: p.dur || 60, cost: p.cost || 0,
    lon: p.lon, lat: p.lat, why: p.why || '', tag: p.tag || '',
    evidence: p.evidence || '',
    // 高德 POI 自带权威页面；检索到更好的一手资料时优先用检索结果
    evidenceUrl: p.evidenceUrl || (p.amap ? p.source || '' : ''),
    evidenceTitle: p.evidenceTitle || (p.amap ? '高德地图 · ' + (p.tag || '地点') : ''),
    amap: !!p.amap, source: p.source || '',
    source: p.source || '', indoor: !!p.indoor, food: !!p.food, estimate: !!p.estimate,
    wet: rainy && !p.indoor,
  };
}

/* ---------------------------------------------------------------- 7. 理由 */

function dayTheme(brief, d) {
  const names = d.rows.filter((r) => r.type === 'spot' && !r.food).map((r) => r.name);
  const rain = d.meta.weather && d.meta.weather.kind === 'rain' ? '（当天有雨，室内点优先）' : '';
  return `${names.join(' → ')}${rain}`;
}

async function explain(brief, days, log, opts = {}) {
  if (!llmReady()) {
    days.forEach((d) => { d.theme = dayTheme(brief, d); });
    const names = days.flatMap((d) => d.rows.filter((r) => r.type === 'spot' && !r.food).map((r) => r.name));
    const top = [...new Set(names)].slice(0, 3).join('、');
    const wx = days[0].meta.weather ? days[0].meta.weather.text : '没有天气数据';
    return `${brief.destination} ${brief.days} 天 · 主打 ${top} · 排期内${wx}。点位按路程串，饭点单独留了时间。`;
  }
  try {
    const r = await chat([
      { role: 'system', content: '你是行程编辑，写中文，不客套，不堆形容词。只输出 JSON。' },
      {
        role: 'user',
        content:
          '为这份行程写 1) 一句话总结（≤26 字，说清这一趟的主题）；2) 每天一句主题（≤30 字，说清节奏和为什么这样排）。\n' +
          '只输出 {"summary":"...","days":["..."]}。\n' +
          JSON.stringify(days.map((d) => ({
            日期: d.meta.ymd + ' ' + d.meta.week,
            天气: d.meta.weather ? d.meta.weather.text : '无数据',
            点位: d.rows.filter((x) => x.type === 'spot').map((x) => x.name),
          }))),
      },
    ], { temperature: 0.6, maxTokens: 500, signal: opts.signal || AbortSignal.timeout(20000) });
    const txt = (r && r.text) || '';
    const i = txt.indexOf('{'), j = txt.lastIndexOf('}');
    if (i >= 0 && j > i) {
      const data = JSON.parse(txt.slice(i, j + 1));
      days.forEach((d, k) => { d.theme = (data.days && data.days[k]) || dayTheme(brief, d); });
      return data.summary || '';
    }
  } catch (e) { debug('模型写理由失败：' + e.message); }
  days.forEach((d) => { d.theme = dayTheme(brief, d); });
  return null;
}

/* ---------------------------------------------------------------- 主流程 */

export async function plan(briefText, chips, onLog = () => {}, opts = {}) {
  const signal = opts.signal;
  // 每个阶段之间查一次：用户关掉页面之后不再继续花钱
  const checkpoint = () => {
    if (signal && signal.aborted) {
      const e = new Error('客户端已断开');
      e.code = 'CANCELLED';
      throw e;
    }
  };
  const log = (m) => onLog(String(m));
  const t0 = Date.now();
  const note = String(chips.note || '').trim();
  const keepIds = new Set((chips.keep || []).filter(Boolean));
  const dropIds = new Set((chips.drop || []).filter(Boolean));
  const wantsMore = /加|多|换|改|新增|再要|换成|换成/.test(note);
  // 用户说「不要这几个，再改成…」时，把这句话当成补充要求交给解析器
  const brief = await parseBrief(note ? briefText + '。修改要求：' + note : briefText, chips, opts);
  checkpoint();
  log(`看懂需求：${brief.destination || '（没说去哪）'} · ${brief.days} 天 · ${brief.people} 人 · ${brief.pace}` +
    (brief.interests.length ? ' · 偏好 ' + brief.interests.join('/') : '') +
    (brief.mustSee && brief.mustSee.length ? ' · 必去 ' + brief.mustSee.join('、') : ''));

  if (!brief.destination) {
    const e = new Error('没说去哪。写个城市或片区，比如「南澳两天」「潮州古城一日」。');
    e.code = 'NO_DESTINATION';
    throw e;
  }

  checkpoint();
  const weather = await forecastFor(brief.destination).catch(() => ({ days: [], source: null }));
  checkpoint();
  log(weather.days.length
    ? `查了天气预报，未来 ${weather.days.length} 天`
    : '没查到这个地方的天气，先按晴天排');

  const metas = Array.from({ length: brief.days }, (_, i) => {
    const iso = addDays(brief.date, i);
    const m = dayMeta(iso);
    m.weather = weather.days.find((d) => d.date === iso) || null;
    return m;
  });
  const rainDays = metas.filter((m) => m.weather && m.weather.kind === 'rain').length;
  if (rainDays) log(`${rainDays} 天有雨，室外的地点往后放`);

  let cands = await recall(brief, log);
  if (dropIds.size) cands = cands.filter((p) => !dropIds.has(p.id));
  if (keepIds.size && !wantsMore) {
    // 只否决、没要求新增：严格保留剩下的地点，不再自作主张换人
    const kept = cands.filter((p) => keepIds.has(p.id));
    if (kept.length >= 1) {
      cands = kept;
      log(`按你的要求去掉 ${dropIds.size} 个，保留 ${kept.length} 个地点`);
    }
  }
  log('候选 ' + cands.length + ' 个');
  checkpoint();
  if (!(keepIds.size && !wantsMore)) cands = await selectByLLM(brief, cands, log);
  checkpoint();
  cands = await enrich(cands, log);
  checkpoint();

  const perDay = PACE[brief.pace] || 3;
  const kinds = metas.map((m) => (m.weather ? m.weather.kind : 'sun'));
  const scored = cands.map((p) => ({ ...p, _score: scoreOf(p, brief, kinds) }))
    .sort((a, b) => (keepIds.has(b.id) ? 1 : 0) - (keepIds.has(a.id) ? 1 : 0) || (a._llmRank === undefined ? 99 : a._llmRank) - (b._llmRank === undefined ? 99 : b._llmRank) || b._score - a._score);

  const home = ['汕头', '南澳', '潮州'].includes(brief.destination);
  const origin = home
    ? { name: brief.origin || DEPART.name, lon: DEPART.lon, lat: DEPART.lat }
    : { name: brief.destination + '市区', lon: (CITIES[brief.destination] || DEPART).lon, lat: (CITIES[brief.destination] || DEPART).lat };

  // 景点：按分数取够天数用的量，再串成一条路径 → 按天切段（同一天不走回头路）
  const want = perDay * brief.days + (brief.days > 1 ? 1 : 0);
  const sights = scored.filter((p) => !p.food).slice(0, want);
  const meals = scored.filter((p) => p.food);
  const pickedMeals = scored.filter((p) => p.food && p._llmRank !== undefined);
  if (!sights.length) {
    const e = new Error('这个目的地没有可排的景点数据。配高德 Key 可以扩大候选范围。');
    e.code = 'NO_CANDIDATES';
    throw e;
  }
  const greedy = chain(origin, sights);
  const pinnedNames = [...(brief.mustSee || []), ...(brief.locked || [])];
  const isPinned = (p) => pinnedNames.some((m) => m && p.name && p.name.includes(m));
  const route = twoOpt(origin, greedy, isPinned).map((p, i, arr) => ({
    ...p,
    fromKm: haversine(i === 0 ? origin : arr[i - 1], p),
  }));
  const kmOf = (list) => list.reduce((t, p) => t + (p.fromKm || 0), 0);
  const saved = Math.round((kmOf(greedy) - kmOf(route)) * 10) / 10;
  log('选出 ' + sights.length + ' 个地点，按路程排成一条线' +
    (saved > 0.2 ? '（少绕 ' + saved + ' 公里）' : '') +
    (pinnedNames.length ? '；' + pinnedNames.join('、') + ' 按你指定的时间排' : '') +
    '，分到 ' + brief.days + ' 天');

  const usedMeals = new Set();
  const dayPlans = [];
  const base = Math.floor(route.length / Math.max(1, brief.days));
  const rem = route.length % Math.max(1, brief.days);
  let cursor = 0;
  for (let d = 0; d < brief.days; d++) {
    const n = base + (d < rem ? 1 : 0);
    const chunk = route.slice(cursor, cursor + n);
    cursor += n;
    if (!chunk.length) break;
    const mid = chunk[Math.floor(chunk.length / 2)];
    const chosen = pickedMeals.find((p) => !usedMeals.has(p.id) && haversine(mid, p) <= 8) ||
      nearestMeal(mid, meals, usedMeals);
    const meal = chosen || {
      id: 'meal-' + d, name: '就近吃一顿', dur: 50, cost: MEAL, food: true, estimate: true,
      lon: mid.lon, lat: mid.lat, why: '这一天附近没有明确餐馆，按人均 ' + money(MEAL) + ' 估算',
      tag: '估算·午饭', source: '', indoor: true,
    };
    const dp = await scheduleDay({ meta: metas[d], sights: chunk, meal, brief, origin });
    if (dp) {
      dayPlans.push(dp);
      log(`第 ${dayPlans.length} 天：${dp.rows.filter((r) => r.type === 'spot').length} 个地点，${hhmm(dp.endMin)} 收工`);
    }
  }

  if (!dayPlans.length) {
    const e = new Error('候选地点都排不进一天，把节奏放宽一点试试。');
    e.code = 'NO_SCHEDULE';
    throw e;
  }

  // 预算收口：先降级估算饭，再砍掉最后一天最末的景点
  let per = costPer(dayPlans);
  const budget = brief.budget || 0;
  const trimmed = [];
  if (budget > 0 && per > budget) {
    for (const dp of dayPlans) {
      dp.rows.forEach((r) => {
        if (r.type === 'spot' && r.estimate && r.cost > MEAL) { r.cost = MEAL; }
      });
    }
    per = costPer(dayPlans);
    while (per > budget && dayPlans.length) {
      const last = dayPlans[dayPlans.length - 1];
      const idx = last.rows.map((r) => r.type === 'spot' && !r.food).lastIndexOf(true);
      if (idx < 0) break;
      trimmed.push(last.rows[idx].name);
      last.rows.splice(idx, 1);
      // 去掉它前面那段交通
      const t = last.rows.map((r, i) => (r.type === 'transit' && i < idx ? i : -1)).filter((i) => i >= 0).pop();
      if (t != null) last.rows.splice(t, 1);
      per = costPer(dayPlans);
    }
    if (trimmed.length) log('超预算，去掉了：' + trimmed.join('、'));
  }

  // 砍完点后，每天的 ticket/transit 要按当前 rows 重算，别用砍之前的旧值
  for (const dp of dayPlans) {
    dp.ticket = dp.rows.reduce((x, r) => x + (r.type === 'spot' && !r.food ? r.cost : 0), 0);
    dp.transit = dp.rows.reduce((x, r) => x + (r.type === 'transit' ? r.cost : 0), 0);
  }

  const summary = await explain(brief, dayPlans, log, opts);

  const ticket = dayPlans.reduce((s, d) => s + d.ticket, 0);
  const transit = dayPlans.reduce((s, d) => s + d.transit, 0);
  const mealsCost = dayPlans.reduce((s, d) => s + d.rows.filter((r) => r.type === 'spot' && r.food).reduce((x, r) => x + r.cost, 0), 0);
  per = Math.round(ticket + transit + mealsCost);

  const checks = [
    {
      id: 'weather', label: '天气', ok: !dayPlans.some((d) => d.rainHits),
      detail: dayPlans.some((d) => d.rainHits)
        ? dayPlans.filter((d) => d.rainHits).map((d) => '第 ' + (dayPlans.indexOf(d) + 1) + ' 天有雨，' + d.rainHits + ' 个室外地点').join('；') + '，可以换成室内的'
        : (weather.days.length ? '这几天没有雨' : '暂时没有天气预报'),
    },
    budget
      ? {
          id: 'budget', label: '预算', ok: per <= budget,
          detail: `人均 ${money(per)}，预算 ${money(budget)}，` + (per <= budget ? '还剩 ' + money(budget - per) : '超了 ' + money(per - budget)),
        }
      : {
          id: 'budget', label: '预算', ok: true,
          detail: `没设预算。这份人均 ${money(per)}：车费 ${money(transit)}、门票 ${money(ticket)}、吃饭 ${money(mealsCost)}。`,
        },
    {
      id: 'meal', label: '正餐', ok: dayPlans.every((d) => d.rows.some((r) => r.type === 'spot' && r.food && !r.estimate)),
      detail: dayPlans.every((d) => d.rows.some((r) => r.type === 'spot' && r.food && !r.estimate))
        ? '每天都有具体的吃饭地点' : '有几天只是估的饭钱，出发前最好订一下',
    },
    {
      id: 'clock', label: '收工时间', ok: dayPlans.every((d) => d.endMin <= 21 * 60 + 30),
      detail: dayPlans.every((d) => d.endMin <= 21 * 60 + 30)
        ? '最晚 ' + hhmm(Math.max(...dayPlans.map((d) => d.endMin))) + ' 结束'
        : dayPlans.map((d) => '第 ' + (dayPlans.indexOf(d) + 1) + ' 天到 ' + hhmm(d.endMin)).join('；'),
    },
    {
      id: 'route', label: '路上时间', ok: dayPlans.every((d) => d.rows.filter((r) => r.type === 'transit').reduce((s, r) => s + r.min, 0) < 240),
      detail: dayPlans.map((d) => '第 ' + (dayPlans.indexOf(d) + 1) + ' 天在车上 ' + d.rows.filter((r) => r.type === 'transit').reduce((s, r) => s + r.min, 0) + ' 分钟').join(' · '),
    },
  ];

  if (brief.leave) {
    const lm = toMin(brief.leave);
    const endMax = Math.max(...dayPlans.map((d) => d.endMin));
    checks.push({
      id: 'leave', label: '返程时间', ok: !lm || endMax <= lm,
      detail: !lm ? '没看懂你说的返程时间' :
        endMax <= lm ? '最晚 ' + hhmm(endMax) + ' 结束，来得及 ' + brief.leave + ' 前离开'
        : '最晚 ' + hhmm(endMax) + ' 结束，晚于你要的 ' + brief.leave,
    });
    if (lm && endMax > lm) log('超过返程时间 ' + brief.leave + '，最晚收工 ' + hhmm(endMax));
  }
  const sources = [...new Set(dayPlans.flatMap((d) => d.rows.filter((r) => r.type === 'spot' && r.evidenceUrl).map((r) => r.evidenceUrl)))].slice(0, 12);

  const result = {
    ok: true,
    brief,
    summary: summary || `${brief.destination} ${brief.days} 天，按 ${brief.pace} 节奏排的。`,
    title: `${brief.days === 1 ? '一日' : brief.days + ' 日'} · ${brief.destination}`,
    people: brief.people,
    budget, per, total: per * brief.people,
    days: dayPlans.map((d, i) => ({
      id: 'd' + (i + 1),
      name: d.name,
      date: d.meta.ymd,
      week: d.meta.week,
      iso: d.meta.iso,
      weather: d.meta.weather,
      theme: d.theme,
      end: hhmm(d.endMin),
      cost: d.cost,
      rows: d.rows,
    })),
    checks,
    sources,
    weather: { source: weather.source || null, days: metas.map((m) => m.weather).filter(Boolean) },
    trimmed,
    meta: {
      ms: Date.now() - t0,
      llm: llmReady() ? CONFIG.llm.model : null,
      amap: !!CONFIG.amapKey,
      candidates: cands.length,
      pool: scored.slice(0, 12).map((p) => ({ name: p.name, area: p.area, score: Math.round(p._score), food: !!p.food })),
      takenAt: new Date().toISOString(),
    },
  };

  if (note && chips.prev && typeof chips.prev === 'object') {
    result.revise = await explainRevise(note, chips.prev, result, opts);
    if (result.revise && result.revise.text) log('改动：' + result.revise.text);
  }
  return result;
}

async function explainRevise(note, prev, result, opts) {
  const names = result.days.flatMap((d) => d.rows.filter((r) => r.type === 'spot').map((r) => r.name));
  const prevNames = Array.isArray(prev.names) ? prev.names : [];
  const kept = names.filter((n) => prevNames.includes(n));
  const added = names.filter((n) => !prevNames.includes(n));
  const removed = prevNames.filter((n) => !names.includes(n));
  const delta = Math.round((result.per || 0) - (prev.per || 0));
  const fallback = '保留 ' + (kept.length ? kept.join('、') : '0 个') +
    (added.length ? '，新增 ' + added.join('、') : '') +
    (removed.length ? '，去掉 ' + removed.join('、') : '') +
    '；人均 ' + (delta === 0 ? '不变' : (delta > 0 ? '+' : '') + '¥' + delta);
  if (!llmReady()) return { text: fallback, kept, added, removed, deltaPer: delta };
  try {
    const r = await chatJSON([
      { role: 'system', content: '你是行程修改说明器。用中文 60 字内说清：保留了什么、加了什么、去掉了什么、人均变化。只输出 JSON：{"text":string,"conflicts":string[]}。不要编造未发生的变化。' },
      { role: 'user', content: JSON.stringify({ note, prev: { names: prevNames, per: prev.per, days: prev.days }, now: { names, per: result.per, days: result.days.length } }) },
    ], { temperature: 0.2, signal: AbortSignal.timeout(10000) });
    const d = (r && r.data) || {};
    return { text: String(d.text || fallback).slice(0, 80), kept, added, removed, deltaPer: delta, conflicts: (d.conflicts || []).filter(Boolean).slice(0, 3) };
  } catch (e) {
    return { text: fallback, kept, added, removed, deltaPer: delta };
  }
}

function costPer(dayPlans) {
  const ticket = dayPlans.reduce((s, d) => {
    const spots = d.rows.filter((r) => r.type === 'spot');
    return s + spots.reduce((x, r) => x + (r.cost || 0), 0);
  }, 0);
  const transit = dayPlans.reduce((s, d) => s + d.rows.filter((r) => r.type === 'transit').reduce((x, r) => x + (r.cost || 0), 0), 0);
  return Math.round(ticket + transit);
}
