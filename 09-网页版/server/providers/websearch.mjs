/**
 * 联网检索：抓 Bing 中文结果（免密钥），解析出标题 / 链接 / 摘要。
 * 只做一件事：把「现在网上怎么说的」带回来，每条都保留来源 URL。
 */
import { getText } from '../lib/http.mjs';

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#0183;': '·', '&nbsp;': ' ' };

function clean(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&[a-z]+;|&#\d+;/gi, (m) => ENTITIES[m] || ' ')
    .replace(/\s+/g, ' ')
    .replace(/[.…]*阅读更多$/, '')
    .trim();
}

function pick(pattern, block) {
  const m = block.match(pattern);
  return m ? m[1] : '';
}

export async function search(q, limit = 6) {
  const url =
    'https://cn.bing.com/search?q=' + encodeURIComponent(q) +
    '&setlang=zh-CN&ensearch=0&count=' + Math.max(limit, 8);
  const html = await getText(url, { timeoutMs: 12000, ttl: 1000 * 60 * 10 });
  const blocks = html.match(/<li class="b_algo"[\s\S]*?<\/li>/g) || [];
  const out = [];
  for (const b of blocks) {
    const href = pick(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"/, b);
    const title = clean(pick(/<h2[^>]*>([\s\S]*?)<\/h2>/, b));
    const snippet = clean(pick(/<p[^>]*>([\s\S]*?)<\/p>/, b) || pick(/class="b_caption"[^>]*>([\s\S]*?)<\/div>/, b));
    if (!href || !title) continue;
    if (out.some((x) => x.url === href)) continue;
    out.push({ url: href, title, snippet: snippet.slice(0, 240) });
    if (out.length >= limit) break;
  }
  return { query: q, takenAt: new Date().toISOString(), results: out };
}

/** 从检索结果里粗略抽地名：标题里出现的「XX岛 / XX寺 / XX街 …」 */
export function guessPlaces(results) {
  const tails = ['岛', '寺', '庙', '街', '路', '桥', '塔', '公园', '古城', '古镇', '海滩', '湾', '山', '湖', '馆', '故居', '广场', '码头', '村', '祠', '宫', '园'];
  const stop = new Set(['攻略', '景点', '旅游', '一日游', '两日游', '旅游攻略', '自由行', '天气', '地图', '门票', '酒店', '美食', '推荐', '怎么样', '好玩吗', '值得去']);
  const found = new Map();
  for (const r of results) {
    const text = r.title + ' ' + r.snippet;
    for (const raw of text.split(/[\s，。、；：！？""''（）()【】《》·—|/]+/)) {
      const t = raw.replace(/^\d+[.、月]/, '').trim();
      if (t.length < 2 || t.length > 12) continue;
      if (stop.has(t)) continue;
      if (!tails.some((x) => t.endsWith(x))) continue;
      if (found.has(t)) continue;
      found.set(t, { name: t, from: r.url });
    }
  }
  return [...found.values()].slice(0, 20);
}
