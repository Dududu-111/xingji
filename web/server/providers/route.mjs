/** 真实路程：OSRM 公共实例（OSM 路网），返回公里与分钟；失败时退回直线估算 */
import { getJson } from '../lib/http.mjs';

const OSRM = 'https://router.project-osrm.org';

export function haversine(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** 一条腿：driving 真实路网；失败用 50km/h 近似 */
export async function leg(from, to) {
  const url =
    `${OSRM}/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}` +
    '?overview=full&geometries=geojson&steps=false';
  try {
    const d = await getJson(url, { timeoutMs: 9000, ttl: 1000 * 60 * 60 * 6 });
    const r = d.routes && d.routes[0];
    if (!r) throw new Error('没有路线');
    return {
      km: +(r.distance / 1000).toFixed(1),
      min: Math.round(r.duration / 60),
      line: (r.geometry.coordinates || []).map(([lon, lat]) => [lon, lat]),
      source: 'OSRM',
    };
  } catch (e) {
    const km = haversine(from, to) * 1.35;
    return { km: +km.toFixed(1), min: Math.round((km / 50) * 60 + 6), line: [[from.lon, from.lat], [to.lon, to.lat]], source: '直线估算' };
  }
}

/** 多点一次性矩阵（行程排序用），失败时逐条回退 */
export async function matrix(points) {
  if (points.length < 2) return [];
  const coords = points.map((p) => `${p.lon},${p.lat}`).join(';');
  try {
    const d = await getJson(`${OSRM}/table/v1/driving/${coords}?annotations=duration,distance`, {
      timeoutMs: 12000, ttl: 1000 * 60 * 60 * 6,
    });
    if (!d.durations) throw new Error('没有矩阵');
    return { durations: d.durations, distances: d.distances, source: 'OSRM' };
  } catch (e) {
    const n = points.length;
    const dur = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? 0 : Math.round((haversine(points[i], points[j]) * 1.35 / 50) * 3600) + 360)));
    return { durations: dur, distances: null, source: '直线估算' };
  }
}
