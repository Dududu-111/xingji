/**
 * 行迹 · 规划服务（零依赖，Node 18+）
 *  静态托管 09-网页版 + 提供 /api/* 供前端调用。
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

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const HOST = process.env.XJ_HOST || '127.0.0.1';
const TRUST_PROXY = process.env.XJ_TRUST_PROXY === '1';
const RATE_PLAN = Math.max(1, Number(process.env.XJ_RATE_PLAN || 6));
/* 前后端分开部署时，把前端域名写进来，逗号分隔；* 表示都放行（不推荐） */
const CORS = String(process.env.XJ_CORS || '').split(',').map((x) => x.trim()).filter(Boolean);
const MAX_CONCURRENT = Math.max(1, Number(process.env.XJ_MAX_CONCURRENT || 4));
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
  'content-security-policy':
    "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; " +
    "script-src 'self'; connect-src 'self'; font-src 'self' data:; " +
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
  if (TRUST_PROXY) {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (fwd) return fwd;
  }
  return req.socket.remoteAddress || 'unknown';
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
  const allow = CORS.includes('*') || CORS.includes(origin);
  if (!allow) return;
  res.setHeader('access-control-allow-origin', CORS.includes('*') ? '*' : origin);
  res.setHeader('vary', 'Origin');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type, accept');
  res.setHeader('access-control-max-age', '600');
}

let running = 0;

/* ---------------- 静态文件 ---------------- */
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT)) return send(res, 403, { error: 'forbidden' });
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

/* ---------------- 路由 ---------------- */
const server = http.createServer(async (req, res) => {
  const t0 = Date.now();
  const url = new URL(req.url, 'http://127.0.0.1');
  const p = url.pathname;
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
      return send(res, 200, {
        ok: true,
        uptime: Math.round((Date.now() - STARTED) / 1000),
        providers: providerStatus(),
        running,
      });
    }

    if (p === '/api/search') {
      const q = url.searchParams.get('q') || '';
      if (!q.trim()) return send(res, 400, { error: '缺少 q' });
      return send(res, 200, await search(q, Number(url.searchParams.get('n')) || 6));
    }

    if (p === '/api/weather') {
      const place = url.searchParams.get('place') || '';
      if (!place.trim()) return send(res, 400, { error: '缺少 place' });
      return send(res, 200, await forecastFor(place));
    }

    if (p === '/api/plan' && req.method === 'POST') {
      if (!takeToken(ip, RATE_PLAN)) {
        return send(res, 429, { error: '排得太快了，等一分钟再试' }, 'application/json; charset=utf-8', {
          'retry-after': '60',
        });
      }
      if (running >= MAX_CONCURRENT) {
        return send(res, 503, { error: '正在排的行程有点多，过一会儿再试' }, 'application/json; charset=utf-8', {
          'retry-after': '20',
        });
      }

      const body = await readBody(req);
      const brief = String(body.brief || '');
      const chips = body.chips || {};
      const stream = (req.headers.accept || '').includes('text/event-stream');

      running += 1;
      try {
        if (!stream) {
          const result = await plan(brief, chips);
          return send(res, 200, result);
        }

        res.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
          ...SECURITY_HEADERS,
        });
        const pt0 = Date.now();
        const log = (text) => {
          if (!res.destroyed) res.write('data: ' + JSON.stringify({ type: 'log', text, t: Date.now() - pt0 }) + '\n\n');
        };
        try {
          const result = await plan(brief, chips, log);
          log('排好了，用时 ' + ((Date.now() - pt0) / 1000).toFixed(1) + ' 秒');
          res.write('data: ' + JSON.stringify({ type: 'done', result }) + '\n\n');
        } catch (e) {
          res.write('data: ' + JSON.stringify({ type: 'error', message: e.message, code: e.code || null }) + '\n\n');
        }
        return res.end();
      } finally {
        running -= 1;
      }
    }

    if (p.startsWith('/api/')) return send(res, 404, { error: '没有这个接口' });
    return serveStatic(req, res, p);
  } catch (e) {
    console.error('500', p, e && e.message);
    return send(res, 500, { error: e.message || '服务出错' });
  }
});

/* 规划最长要跑 40 秒以上，默认的 300 秒够了；别让慢请求把连接一直挂着 */
server.requestTimeout = 180 * 1000;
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
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
