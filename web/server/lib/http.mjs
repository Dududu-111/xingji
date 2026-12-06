/** 带超时、重试与内存缓存的抓取工具 */
import { CONFIG } from '../config.mjs';

const cache = new Map();
const CACHE_MAX = 200;   // 键来自用户输入，必须封顶

export function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.exp) { cache.delete(key); return null; }
  return hit.value;
}

export function cacheSet(key, value, ttl = CONFIG.cacheTtlMs) {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { value, exp: Date.now() + ttl });
  return value;
}

async function once(url, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 12000);
  // 浏览器关掉页面时，服务端会 abort；请求要跟着断，否则模型还在烧 token
  const signal = opts.signal ? AbortSignal.any([ctrl.signal, opts.signal]) : ctrl.signal;
  try {
    const res = await fetch(url, {
      signal,
      redirect: 'follow',
      headers: {
        'user-agent': CONFIG.ua,
        'accept-language': 'zh-CN,zh;q=0.9',
        ...(opts.headers || {}),
      },
      method: opts.method || 'GET',
      body: opts.body,
    });
    const text = await res.text();
    return { status: res.status, text, ok: res.ok };
  } finally {
    clearTimeout(timer);
  }
}

/** 抓文本，失败重试一次，走缓存 */
export async function getText(url, opts = {}) {
  const key = 'T:' + url;
  const hit = cacheGet(key);
  if (hit) return hit;
  let last;
  for (let i = 0; i < 2; i++) {
    try {
      const r = await once(url, opts);
      if (r.ok) return cacheSet(key, r.text, opts.ttl);
      last = new Error('HTTP ' + r.status);
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export async function getJson(url, opts = {}) {
  const key = 'J:' + url;
  const hit = cacheGet(key);
  if (hit) return hit;
  const text = await getText(url, { ...opts, ttl: undefined });
  const value = JSON.parse(text);
  return cacheSet(key, value, opts.ttl);
}

export async function postJson(url, body, opts = {}) {
  const r = await once(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
    body: JSON.stringify(body),
    timeoutMs: opts.timeoutMs,
  });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + r.text.slice(0, 160));
  return JSON.parse(r.text);
}
