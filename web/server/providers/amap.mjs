/**
 * 高德 Web 服务（可选）：有 XJ_AMAP_KEY 时启用。
 * 用到：POI 关键字检索、地理编码、驾车路径、天气。
 * 没有 key 时所有函数抛错，调用方自行回落。
 *
 * 免费配额有 QPS 限制（常见 3 次/秒），所以这里串行排队 + 间隔 320ms，
 * 遇到 CUQPS_* 自动退避重试一次。POI 结果按「关键字+城市」缓存 30 分钟。
 */
import { getJson } from '../lib/http.mjs';
import { CONFIG } from '../config.mjs';

function need() {
  if (!CONFIG.amapKey) throw new Error('没有配置高德 Key');
  return CONFIG.amapKey;
}

/* ---- 串行队列：保证两次请求至少隔 320ms ---- */
let chain = Promise.resolve();
let lastAt = 0;
const MIN_GAP = 320;

function queue(fn) {
  const run = chain.then(async () => {
    const wait = Math.max(0, MIN_GAP - (Date.now() - lastAt));
    if (wait) await new Promise((r) => setTimeout(r, wait));
    lastAt = Date.now();
    return fn();
  });
  chain = run.catch(() => {});
  return run;
}

const cache = new Map();
const CACHE_MS = 30 * 60 * 1000;

function cacheGet(k) {
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  return null;
}
function cacheSet(k, value) {
  cache.set(k, { at: Date.now(), value });
}

async function getJsonRetry(url, { timeoutMs = 9000, retryQps = true } = {}) {
  try {
    return await queue(() => getJson(url, { timeoutMs }));
  } catch (e) {
    const msg = String(e && e.message);
    if (retryQps && /CUQPS|QPS_HAS|TOO_FREQUENT|ACCESS_TOO_FREQUENT/i.test(msg)) {
      await new Promise((r) => setTimeout(r, 900));
      return queue(() => getJson(url, { timeoutMs }));
    }
    throw e;
  }
}

function mapPoi(p) {
  const [lon, lat] = String(p.location || '').split(',').map(Number);
  const photos = Array.isArray(p.photos)
    ? p.photos.map((x) => String((x && x.url) || '').replace(/^http:\/\//, 'https://')).filter(Boolean)
    : [];
  const biz = p.biz_ext || {};
  return {
    id: 'amap-' + p.id,
    name: p.name,
    area: (p.adname || '').replace(/[区县市]$/, ''),
    city: (p.cityname || p.pname || '').replace(/市$/, ''),
    tag: p.type ? p.type.split(';').pop() : '',
    type: p.type || '',
    lon, lat,
    address: p.address || '',
    tel: Array.isArray(p.tel) ? (p.tel[0] || '') : (p.tel || ''),
    photos,
    rating: biz.rating || '',
    cost: Number(biz.cost) || 0,
    openTime: biz.open_time || '',
    dur: 60, indoor: false, food: /餐饮|美食|小吃/.test(p.type || ''),
    source: 'https://www.amap.com/place/' + p.id,
    amap: true,
  };
}

export async function poiSearch(keywords, city, limit = 20) {
  const key = need();
  const ck = 'poi:' + keywords + ':' + (city || '') + ':' + limit;
  const hit = cacheGet(ck);
  if (hit) return hit;
  const url = 'https://restapi.amap.com/v3/place/text?keywords=' + encodeURIComponent(keywords) +
    '&city=' + encodeURIComponent(city || '') + '&citylimit=' + (city ? 'true' : 'false') +
    '&offset=' + Math.min(25, limit) + '&page=1&extensions=all&key=' + key;
  const d = await getJsonRetry(url);
  if (d.status !== '1') throw new Error('高德 POI：' + (d.info || '失败'));
  const list = (d.pois || []).map(mapPoi);
  cacheSet(ck, list);
  return list;
}

/* 分页搜索：返回 { list, count }，count 是高德给的命中总数 */
export async function poiPage(keywords, city, page = 1, limit = 25) {
  const key = need();
  const ck = 'poip:' + keywords + ':' + (city || '') + ':' + page + ':' + limit;
  const hit = cacheGet(ck);
  if (hit) return hit;
  const url = 'https://restapi.amap.com/v3/place/text?keywords=' + encodeURIComponent(keywords) +
    '&city=' + encodeURIComponent(city || '') + '&citylimit=' + (city ? 'true' : 'false') +
    '&offset=' + Math.min(25, limit) + '&page=' + page + '&extensions=all&key=' + key;
  const d = await getJsonRetry(url);
  if (d.status !== '1') throw new Error('高德 POI：' + (d.info || '失败'));
  const out = { list: (d.pois || []).map(mapPoi), count: Number(d.count) || 0 };
  cacheSet(ck, out);
  return out;
}

export async function geocode(address, city) {
  const key = need();
  const url = 'https://restapi.amap.com/v3/geocode/geo?address=' + encodeURIComponent(address) +
    '&city=' + encodeURIComponent(city || '') + '&key=' + key;
  const d = await getJsonRetry(url);
  if (d.status !== '1' || !d.geocodes || !d.geocodes.length) throw new Error('高德地理编码为空');
  const g = d.geocodes[0];
  const [lon, lat] = String(g.location).split(',').map(Number);
  return { lon, lat, level: g.level, address: g.formatted_address };
}

export async function driving(from, to) {
  const key = need();
  const url = 'https://restapi.amap.com/v3/direction/driving?origin=' + from.lon + ',' + from.lat +
    '&destination=' + to.lon + ',' + to.lat + '&extensions=base&key=' + key;
  const d = await getJsonRetry(url);
  if (d.status !== '1') throw new Error('高德路径：' + (d.info || '失败'));
  const p = d.route.paths[0];
  return { km: +(p.distance / 1000).toFixed(1), min: Math.round(p.duration / 60), line: '', source: '高德' };
}
