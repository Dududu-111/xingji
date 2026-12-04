/**
 * 行迹 · 规划服务（零依赖，Node 18+）
 *  静态托管 09-网页版 + 提供 /api/* 供前端调用。
 *  高德 Key / 大模型 Key 只放在这里，前端拿不到。
 *
 * 启动：node server/index.mjs   →  http://127.0.0.1:8787/
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG, providerStatus } from './config.mjs';
import { search } from './providers/websearch.mjs';
import { forecastFor } from './providers/weather.mjs';
import { plan } from './planner.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');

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

function send(res, code, body, type = 'application/json; charset=utf-8') {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(code, { 'content-type': type, 'content-length': buf.length, 'cache-control': 'no-store' });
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
    res.writeHead(200, { 'content-type': type, 'content-length': st.size, 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const p = url.pathname;

  try {
    if (p === '/api/health') {
      return send(res, 200, {
        ok: true,
        providers: providerStatus(),
        model: providerStatus().llm ? CONFIG.llm.model : null,
        node: process.version,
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
      const body = await readBody(req);
      const brief = String(body.brief || '');
      const chips = body.chips || {};
      const stream = (req.headers.accept || '').includes('text/event-stream');

      if (!stream) {
        const result = await plan(brief, chips);
        return send(res, 200, result);
      }

      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      });
      const t0 = Date.now();
      const log = (text) => {
        if (!res.destroyed) res.write('data: ' + JSON.stringify({ type: 'log', text, t: Date.now() - t0 }) + '\n\n');
      };
      try {
        const result = await plan(brief, chips, log);
        log('生成完毕，用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒');
        res.write('data: ' + JSON.stringify({ type: 'done', result }) + '\n\n');
      } catch (e) {
        res.write('data: ' + JSON.stringify({ type: 'error', message: e.message, code: e.code || null }) + '\n\n');
      }
      return res.end();
    }

    if (p.startsWith('/api/')) return send(res, 404, { error: '没有这个接口' });
    return serveStatic(req, res, p);
  } catch (e) {
    return send(res, 500, { error: e.message });
  }
});

server.listen(CONFIG.port, '127.0.0.1', () => {
  const st = providerStatus();
  console.log('行迹 · 规划服务 http://127.0.0.1:' + CONFIG.port + '/');
  console.log('  检索 ' + st.search + '   算路 ' + st.route + '   天气 ' + st.weather);
  console.log('  高德 Key ' + (st.amap ? '已配置' : '未配置（用内置地点库 + OSRM）') +
    '   大模型 ' + (st.llm ? CONFIG.llm.model : '未配置（用规则 + 检索原文写理由）'));
});
