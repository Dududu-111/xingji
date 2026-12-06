/**
 * 天气：中央气象台数据（经 itboy 聚合接口），免密钥，7 天预报。
 * 有高德 key 时优先用高德的实时/预报（更细），失败再回落到这里。
 */
import { getJson } from '../lib/http.mjs';
import { CONFIG } from '../config.mjs';

/** 常用城市的天气编码（中央气象台 101xxxxxx） */
const CITY = {
  汕头: '101280501', 南澳: '101280502', 潮州: '101280401', 潮阳: '101280503',
  揭阳: '101281701', 广州: '101280101', 深圳: '101280601', 东莞: '101281601',
  珠海: '101280701', 佛山: '101280800', 惠州: '101280301', 汕尾: '101282101',
  梅州: '101280401', 厦门: '101230201', 泉州: '101230501', 福州: '101230101',
  漳州: '101230601', 上海: '101020100', 杭州: '101210101', 南京: '101190101',
  北京: '101010100', 成都: '101270101', 重庆: '101040100', 西安: '101110101',
  长沙: '101250101', 武汉: '101200101', 青岛: '101120201', 大连: '101070201',
  昆明: '101290101', 三亚: '101310201', 海口: '101310101', 桂林: '101300501',
};

export function cityCode(name) {
  if (!name) return null;
  const hit = Object.keys(CITY).find((k) => name.includes(k));
  return hit ? CITY[hit] : null;
}

function simplify(f = '') {
  if (/雷|雨/.test(f)) return 'rain';
  if (/雪/.test(f)) return 'snow';
  if (/阴/.test(f)) return 'cloud';
  if (/云/.test(f)) return 'cloud';
  if (/晴/.test(f)) return 'sun';
  return 'cloud';
}

async function viaItboy(code) {
  const d = await getJson('http://t.weather.itboy.net/api/weather/city/' + code, { timeoutMs: 9000 });
  if (d.status !== 200 || !d.data || !d.data.forecast) throw new Error('天气数据不可用');
  return d.data.forecast.map((f) => ({
    date: f.ymd,
    week: f.week,
    text: f.type,
    kind: simplify(f.type),
    high: Number(String(f.high).replace(/[^\d-]/g, '')) || null,
    low: Number(String(f.low).replace(/[^\d-]/g, '')) || null,
    notice: f.notice || '',
  }));
}

async function viaAmap(city) {
  const url = 'https://restapi.amap.com/v3/weather/weatherInfo?city=' + encodeURIComponent(city) +
    '&extensions=all&key=' + encodeURIComponent(CONFIG.amapKey);
  const d = await getJson(url, { timeoutMs: 9000 });
  const casts = d.forecasts && d.forecasts[0] && d.forecasts[0].casts;
  if (!casts || !casts.length) throw new Error('高德天气为空');
  return casts.map((c) => ({
    date: c.date,
    week: c.week,
    text: c.dayweather,
    kind: simplify(c.dayweather),
    high: Number(c.daytemp),
    low: Number(c.nighttemp),
    notice: c.daywind + '风 ' + c.daypower + '级',
  }));
}

export async function forecastFor(placeName) {
  const code = cityCode(placeName);
  const errors = [];
  if (CONFIG.amapKey && code) {
    try {
      return { source: '高德天气', city: placeName, days: await viaAmap(placeName) };
    } catch (e) { errors.push('高德：' + e.message); }
  }
  if (code) {
    try {
      return { source: '中央气象台（itboy 聚合）', city: placeName, days: await viaItboy(code) };
    } catch (e) { errors.push('气象台：' + e.message); }
  }
  return { source: null, city: placeName, days: [], errors };
}

export { CITY as WEATHER_CITIES };
