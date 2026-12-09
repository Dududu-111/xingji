/**
 * 行迹 · 规划服务（零依赖，Node 18+）
 *  静态托管 web + 提供 /api/* 供前端调用。
 *  高德 Key / 大模型 Key 只放在这里，前端拿不到。
 *
 * 本地：node server/index.mjs            → http://127.0.0.1:8787/
 * 线上：XJ_HOST=0.0.0.0 XJ_PORT=8080 node server/index.mjs
 *
 * 上线相关环境变量：
 *   XJ_HOST            监听地址，Docker 里必须 0.0.0.0
 *   XJ_PORT            端口，默认 8787
 *   XJ_RATE_PLAN       每个 IP 每分钟可发起的规划数，默认 6
 *   XJ_MAX_CONCURRENT  同时进行的规划任务上限，默认 4
 *   XJ_TRUST_PROXY     置 1 时从 X-Forwarded-For 取真实 IP（放在 Caddy/Nginx 后面时开）
 */
import http from 'node:http';
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG, providerStatus } from './config.mjs';
import { search } from './providers/websearch.mjs';
import { forecastFor } from './providers/weather.mjs';
import { plan } from './planner.mjs';
import { poiSearch, poiPage } from './providers/amap.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const HOST = CONFIG.host;
const TRUST_PROXY = CONFIG.trustProxy;
const RATE_PLAN = CONFIG.ratePlan;
const RATE_POI = 30;
const RATE_IO = 10;   // 搜索、天气等辅助接口，每分钟每 IP 10 次
/* 前后端分开部署时，把前端域名写进来，逗号分隔；* 表示都放行（不推荐） */
const CORS = CONFIG.cors.filter((o) => {
  if (o === '*') { console.warn('[xingji] XJ_CORS=* 已忽略：请写具体来源，例如 https://name.github.io'); return false; }
  return /^https?:\/\//.test(o);
});
const MAX_CONCURRENT = CONFIG.maxConcurrent;
/* 单次规划的硬上限：必须小于 Cloudflare 的 100 秒，否则用户只会看到 524 */
const PLAN_DEADLINE = Number(process.env.XJ_PLAN_DEADLINE_MS || 75000);
const STARTED = Date.now();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};
const COMPRESSIBLE = /^(text\/|application\/(json|manifest\+json|javascript)|image\/svg)/;

/* 公共安全头。CSP 放开 http(s) 与 data:，因为地图瓦片、字体 data URI 都要用 */
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'geolocation=(), microphone=(), camera=()',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'content-security-policy':
    "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; " +
    "script-src 'self'; connect-src 'self'; font-src 'self' data:; object-src 'none'; " +
    "frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
};

function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(code, {
    'content-type': type,
    'content-length': buf.length,
    'cache-control': 'no-store',
    ...SECURITY_HEADERS,
    ...extra,
  });
  res.end(buf);
}

async function readBody(req, limit = 200 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('请求太大')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(new Error('请求不是合法 JSON')); }
    });
    req.on('error', reject);
  });
}

/* ---------------- 限流：进程内令牌桶 ---------------- */
const buckets = new Map();
function clientIp(req) {
  // Cloudflare 会覆盖客户端伪造的 cf-connecting-ip，是最可信的一层
  const cf = String(req.headers['cf-connecting-ip'] || '').trim();
  if (/^[0-9a-fA-F:.]{3,45}$/.test(cf)) return cf;
  if (TRUST_PROXY) {
    // 一跳代理（Render / 自己的 nginx）：最左一段才是客户端；多跳由 XJ_TRUST_HOPS 指定
    const list = String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean);
    const idx = Math.max(0, Math.min(list.length - 1, (CONFIG.trustHops || 1) - 1));
    const ip = list[idx];
    if (ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip)) return ip;
  }
  return req.socket.remoteAddress || 'unknown';
}

/* 日志里不出现完整 URL（高德 key 在 query 上）与完整堆栈 */
function errText(e) {
  let m = String((e && e.message) || e || '');
  m = m.replace(/key=[^&\s"']+/gi, 'key=***').replace(/https?:\/\/[^\s"']+/g, (u) => {
    try { const x = new URL(u); return x.origin + x.pathname; } catch { return '[url]'; }
  });
  return m.slice(0, 300);
}
function takeToken(ip, perMinute) {
  const now = Date.now();
  const b = buckets.get(ip) || { n: perMinute, t: now };
  const refill = Math.floor((now - b.t) / 60000) * perMinute;
  if (refill > 0) { b.n = Math.min(perMinute, b.n + refill); b.t = now; }
  if (b.n <= 0) { buckets.set(ip, b); return false; }
  b.n -= 1;
  buckets.set(ip, b);
  return true;
}
setInterval(() => {
  const cut = Date.now() - 10 * 60 * 1000;
  for (const [ip, b] of buckets) if (b.t < cut) buckets.delete(ip);
}, 5 * 60 * 1000).unref();

function applyCors(req, res) {
  const origin = String(req.headers.origin || '');
  if (!origin || !CORS.length) return;
  const allow = CORS.includes(origin);
  if (!allow) return;
  res.setHeader('access-control-allow-origin', origin);
  res.setHeader('vary', 'Origin');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type, accept');
  res.setHeader('access-control-max-age', '600');
}

let running = 0;

/* ---------------- 静态文件 ---------------- */
const STATIC_EXT = new Set(Object.keys(MIME).filter((e) => e !== '.mjs'));
const DENY_SEG = new Set(['server', 'deploy', 'tools', '发布包', '.git', '.github', 'node_modules', '.finesse']);

function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { return send(res, 400, { error: 'bad path' }); }
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));
  const inside = path.relative(ROOT, file);
  if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) return send(res, 403, { error: 'forbidden' });
  const segs = inside.split(path.sep);
  if (segs.some((x) => !x || x.startsWith('.') || DENY_SEG.has(x))) return send(res, 404, { error: 'not found' });
  if (!STATIC_EXT.has(path.extname(file).toLowerCase())) return send(res, 404, { error: 'not found' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      const notFound = path.join(ROOT, '404.html');
      return fs.readFile(notFound, (e2, buf) => {
        if (e2) return send(res, 404, 'Not Found', 'text/plain; charset=utf-8');
        send(res, 404, buf, MIME['.html']);
      });
    }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const isHtml = file.endsWith('.html');
    const headers = {
      'content-type': type,
      // HTML 每次回源校验；带 hash 的资源本来就没有，其余资源给一分钟
      'cache-control': isHtml ? 'no-cache' : 'public, max-age=60',
      ...SECURITY_HEADERS,
    };
    const gz = COMPRESSIBLE.test(type) && /\bgzip\b/.test(String(req.headers['accept-encoding'] || '')) && st.size > 1024;
    if (!gz) {
      headers['content-length'] = st.size;
      res.writeHead(200, headers);
      return fs.createReadStream(file).pipe(res);
    }
    headers['content-encoding'] = 'gzip';
    headers.vary = 'Accept-Encoding';
    res.writeHead(200, headers);
    fs.createReadStream(file).pipe(zlib.createGzip({ level: 6 })).pipe(res);
  });
}

/* 每天的总排程次数：防止一个脚本把模型额度刷光。进程重启会归零，够挡住误用 */
let dayKey = new Date().toISOString().slice(0, 10);
let dayCount = 0;
function takeDailyQuota() {
  const k = new Date().toISOString().slice(0, 10);
  if (k !== dayKey) { dayKey = k; dayCount = 0; }
  if (dayCount >= CONFIG.dailyPlans) return false;
  dayCount += 1;
  return true;
}

/* 把内部异常翻译成用户能看懂、状态码也正确的响应 */
function planError(e) {
  const code = (e && e.code) || '';
  if (code === 'NO_DESTINATION') return { status: 400, error: '没看出要去哪，补一句「南澳两天」这样的' };
  if (code === 'NO_CANDIDATES') return { status: 400, error: '这一带没找到能排进日程的地点，换个说法试试' };
  if (code === 'NO_SCHEDULE') return { status: 400, error: '这几个地点排不进一天，去掉一个再试' };
  if (code === 'RATE') return { status: 429, error: '用得太频繁了，等一分钟再试' };
  if (code === 'UNKNOWN_DESTINATION') return { status: 400, error: '这个城市还没接上数据源，换南澳、潮州、汕头试试，或者自己加地点' };
  if (code === 'CANCELLED') return { status: 499, error: '请求已取消' };
  if (code === 'TIMEOUT') return { status: 504, error: '这次排得太久了，再试一次（多半是刚唤醒服务）' };
  return { status: 500, error: '服务出了点问题，稍后再试' };
}

/* ---------------- 路由 ---------------- */
const server = http.createServer(async (req, res) => {
  const t0 = Date.now();
  // 畸形 URL（如 GET //[）会让 new URL 抛错；放在 try 外会变成未捕获异常，把进程打挂
  let url, p;
  try {
    url = new URL(req.url, 'http://127.0.0.1');
    p = url.pathname;
  } catch (e) {
    try { send(res, 400, { error: '请求格式不对' }); } catch (_) { /* 连接已断 */ }
    return;
  }
  const ip = clientIp(req);

  res.on('finish', () => {
    const ms = Date.now() - t0;
    if (p.startsWith('/api/') || res.statusCode >= 400) {
      console.log(`${res.statusCode} ${req.method} ${p} ${ms}ms ${ip}`);
    }
  });

  if (p.startsWith('/api/')) {
    applyCors(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'cache-control': 'no-store', ...SECURITY_HEADERS });
      return res.end();
    }
  }

  try {
    if (p === '/api/health' || p === '/healthz') {
      // 不暴露“配了哪些外部服务”，也不假装上游健康：只回答“进程活着”
      return send(res, 200, { ok: true }, 'application/json; charset=utf-8', { 'cache-control': 'no-store' });
    }

    if (p === '/api/search') {
      if (!takeToken('poi:' + ip, RATE_POI)) return send(res, 429, { error: '搜得太快了，等一分钟' }, 'application/json; charset=utf-8', { 'retry-after': '60' });
      const q = String(url.searchParams.get('q') || '').slice(0, 80);
      if (!q.trim()) return send(res, 400, { error: '缺少 q' });
      return send(res, 200, await search(q, Math.min(10, Number(url.searchParams.get('n')) || 6)));
    }

    if (p === '/api/poi') {
      if (!takeToken('io:' + ip, RATE_IO)) return send(res, 429, { error: '搜得太快了，等一分钟' }, 'application/json; charset=utf-8', { 'retry-after': '60' });
      const q = String(url.searchParams.get('q') || '').trim().slice(0, 30);
      const area = String(url.searchParams.get('area') || 'all').trim();
      const page = Math.max(1, Math.min(20, Number(url.searchParams.get('page')) || 1));
      if (!providerStatus().amap) return send(res, 503, { error: '这个部署没有配高德 Key，搜不了地点' });
      const plan = area === 'chaozhou'
        ? { cities: ['潮州'], kw: q || '景点', test: (s2) => /湘桥|潮安|枫溪|饶平|潮州/.test(s2) }
        : area === 'nanao'
          ? { cities: ['南澳县'], kw: q || '景点', test: (s2) => /南澳/.test(s2) }
          : area === 'shantou'
            ? { cities: ['汕头'], kw: q || '景点', test: (s2) => !/南澳/.test(s2) }
            : { cities: ['汕头', '潮州'], kw: q || '景点', test: () => true };
      const seen = new Set();
      const list = [];
      let total = 0;
      let rawN = 0;
      for (const city of plan.cities) {
        try {
          const part = await poiPage(plan.kw, city, page, 25);
          total = Math.max(total, part.count);
          rawN += part.list.length;
          for (const x of part.list) {
            const hay = (x.area || '') + (x.address || '') + (x.name || '') + (x.city || '');
            if (!(x.lat > 23.05 && x.lat < 24.0 && x.lon > 116.1 && x.lon < 117.3)) continue;
            if (!plan.test(hay)) continue;
            if (seen.has(x.name)) continue;
            seen.add(x.name); list.push(x);
          }
        } catch (e) { /* 一个城市失败不影响另一个 */ }
      }
      const bad = /停车场|停车|加油|充电|公厕|厕所|出入口|售票|ATM|银行|营业厅/;
      const score = (x) => (q && x.name === q ? 3 : q && x.name.indexOf(q) === 0 ? 2 : q && x.name.indexOf(q) >= 0 ? 1 : 0);
      const clean = list
        .filter((x) => x.name && !bad.test(x.name) && !bad.test(x.tag || ''))
        .sort((a, b) => score(b) - score(a))
        .slice(0, 25);
      const hasMore = rawN >= 25 && page < 20 && page * 25 < total;
      return send(res, 200, { list: clean, page, hasMore });
    }

    if (p === '/api/weather') {
      if (!takeToken('poi:' + ip, RATE_POI)) return send(res, 429, { error: '搜得太快了，等一分钟' }, 'application/json; charset=utf-8', { 'retry-after': '60' });
      const place = String(url.searchParams.get('place') || '').slice(0, 24);
      if (!place.trim()) return send(res, 400, { error: '缺少 place' });
      return send(res, 200, await forecastFor(place));
    }

    if (p === '/api/plan' && req.method === 'POST') {
      const reqId = Math.random().toString(36).slice(2, 8);
      if (!takeToken(ip, RATE_PLAN)) {
        return send(res, 429, { code: 'RATE_LIMITED', error: '排得太快了，等一分钟再试' }, 'application/json; charset=utf-8', {
          'retry-after': '60',
        });
      }
      if (running >= MAX_CONCURRENT) {
        return send(res, 503, { code: 'BUSY', error: '正在排的行程有点多，过一会儿再试' }, 'application/json; charset=utf-8', {
          'retry-after': '20',
        });
      }

      running += 1;
      const ac = new AbortController();
      // 浏览器关掉页面 / 断网：立刻取消上游请求，别让模型继续算
      const onClose = () => { if (!res.writableEnded) ac.abort(); };
      res.on('close', onClose);
      let body;
      try { body = await readBody(req); } catch (e) {
        running -= 1; res.off('close', onClose);
        return send(res, 400, { code: 'BAD_BODY', error: '请求体不是合法 JSON' });
      }
      const brief = String(body.brief || '').slice(0, 400);
      // 先校验再扣额度：空请求和坏请求不该占掉全站当天的次数
      if (brief.trim().length < 2) {
        running -= 1; res.off('close', onClose);
        return send(res, 400, { code: 'BAD_BRIEF', error: '写一句要去哪、几天、几个人' });
      }
      if (!takeDailyQuota()) {
        running -= 1; res.off('close', onClose);
        return send(res, 429, { code: 'QUOTA_EXCEEDED', error: '今天的排程额度用完了，明天再来' }, 'application/json; charset=utf-8', {
          'retry-after': '3600',
        });
      }
      const chips = body.chips || {};
      const stream = (req.headers.accept || '').includes('text/event-stream');

      try {
        const sig = AbortSignal.any([ac.signal, AbortSignal.timeout(PLAN_DEADLINE)]);
        if (!stream) {
          try {
            const result = await plan(brief, chips, () => {}, { signal: sig });
            return send(res, 200, result);
          } catch (e) {
            if (ac.signal.aborted) return;
            if (e && (e.name === 'AbortError' || e.code === 'ABORT_ERR')) e.code = 'TIMEOUT';
            const pe = planError(e);
            console.error(JSON.stringify({ ev: 'plan.fail', reqId, code: (e && e.code) || '-', ms: Date.now() - t0, err: errText(e) }));
            return send(res, pe.status, { code: (e && e.code) || 'ERROR', error: pe.error, reqId });
          }
        }

        res.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
          ...SECURITY_HEADERS,
        });
        const pt0 = Date.now();
        let timedOut = false;
        // 心跳：冷启动阶段浏览器与服务商都可能掐断空闲连接
        const hb = setInterval(() => {
          if (!res.writableEnded && !res.destroyed) { try { res.write(': ping\n\n'); } catch (e) { /* 连接已断 */ } }
        }, 10000);
        const kill = setTimeout(() => {
          if (res.writableEnded || res.destroyed) return;
          timedOut = true;
          try {
            res.write('data: ' + JSON.stringify({ type: 'error', code: 'TIMEOUT', reqId, message: '这次排得太久了，再试一次（多半是刚唤醒服务）' }) + '\n\n');
          } catch (e) { /* 忽略 */ }
          try { res.end(); } catch (e) { /* 忽略 */ }
          ac.abort();
        }, PLAN_DEADLINE);
        const clearTimers = () => { clearInterval(hb); clearTimeout(kill); };
        const log = (text) => {
          if (!res.destroyed) res.write('data: ' + JSON.stringify({ type: 'log', text, t: Date.now() - pt0 }) + '\n\n');
        };
        try {
          const result = await plan(brief, chips, log, { signal: sig });
          log('排好了，用时 ' + ((Date.now() - pt0) / 1000).toFixed(1) + ' 秒');
          res.write('data: ' + JSON.stringify({ type: 'done', result }) + '\n\n');
        } catch (e) {
          if (timedOut) return;                       // 已经写过 TIMEOUT，别再发一条
          if (e && e.code === 'CANCELLED') {
            console.log(JSON.stringify({ ev: 'plan.cancel', reqId }));
            return;
          }
          if (e && (e.name === 'AbortError' || e.code === 'ABORT_ERR')) e.code = 'TIMEOUT';
          const pe = planError(e);
          console.error(JSON.stringify({ ev: 'plan.fail', reqId, code: (e && e.code) || '-', ms: Date.now() - pt0, err: errText(e) }));
          if (!res.destroyed) {
            res.write('data: ' + JSON.stringify({ type: 'error', message: pe.error, code: (e && e.code) || null, reqId }) + '\n\n');
          }
        } finally {
          clearTimers();
        }
        return res.end();
      } finally {
        res.off('close', onClose);
        running -= 1;
      }
    }

    if (p.startsWith('/api/')) return send(res, 404, { error: '没有这个接口' });
    return serveStatic(req, res, p);
  } catch (e) {
    const pe = planError(e);
    console.error('handler', (e && e.code) || '-', e && e.message);
    return send(res, pe.status, { error: pe.error });
  }
});

/* 规划最长要跑 40 秒以上，默认的 300 秒够了；别让慢请求把连接一直挂着 */
server.requestTimeout = 120 * 1000;
server.headersTimeout = 20 * 1000;

server.listen(CONFIG.port, HOST, () => {
  const st = providerStatus();
  console.log('行迹 · 规划服务 http://' + HOST + ':' + CONFIG.port + '/');
  console.log('  检索 ' + st.search + '   算路 ' + st.route + '   天气 ' + st.weather);
  console.log('  高德 Key ' + (st.amap ? '已配置' : '未配置（用内置地点库 + OSRM）') +
    '   大模型 ' + (st.llm ? CONFIG.llm.model : '未配置（用规则 + 检索原文写理由）'));
  console.log('  限流 ' + RATE_PLAN + ' 次/分钟/IP，并发上限 ' + MAX_CONCURRENT);
});

function shutdown(sig) {
  console.log('收到 ' + sig + '，停止接收新请求');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 8000).unref();
}
process.on('unhandledRejection', (e) => {
  // 走到这里说明某个 handler 漏了 try；记下来，进程继续服务
  console.error('unhandledRejection', (e && e.stack) || e);
});
process.on('uncaughtException', (e) => {
  console.error('uncaughtException', (e && e.stack) || e);
});

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
