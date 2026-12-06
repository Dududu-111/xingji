/**
 * 运行配置：读环境变量，其次读同目录 .env.local，最后用默认值。
 * 密钥只留在服务端，前端永远拿不到。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

function readEnvFile() {
  const file = path.join(here, '.env.local');
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const i = s.indexOf('=');
    if (i < 0) continue;
    out[s.slice(0, i).trim()] = s.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

const file = readEnvFile();
const pick = (k, d = '') => process.env[k] || file[k] || d;

export const CONFIG = {
  host: pick('XJ_HOST', '127.0.0.1'),
  port: Number(pick('XJ_PORT', process.env.PORT || '8787')),   // 云平台（Render/Koyeb）会给 PORT
  trustProxy: pick('XJ_TRUST_PROXY', '0') === '1',
  ratePlan: Math.max(1, Number(pick('XJ_RATE_PLAN', '6'))),
  dailyPlans: Number(process.env.XJ_DAILY_PLANS || 120),
  maxConcurrent: Math.max(1, Number(pick('XJ_MAX_CONCURRENT', '4'))),
  cors: String(pick('XJ_CORS', '')).split(',').map(function (x) { return x.trim(); }).filter(Boolean),
  amapKey: pick('XJ_AMAP_KEY'),
  llm: {
    key: pick('XJ_LLM_KEY'),
    base: pick('XJ_LLM_BASE', 'https://api.deepseek.com/v1').replace(/\/$/, ''),
    model: pick('XJ_LLM_MODEL', 'deepseek-chat'),
    timeoutMs: Number(pick('XJ_LLM_TIMEOUT', '45000')),
  },
  ua: pick('XJ_UA', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'),
  cacheTtlMs: 1000 * 60 * 20,
};

export function providerStatus() {
  return {
    search: 'bing',                 // 免密钥，实时抓取
    route: 'osrm',                  // 免密钥，实时算路
    weather: 'itboy/中央气象台',     // 免密钥，7 天预报
    amap: !!CONFIG.amapKey,         // 有 key 时启用，POI/公交/官方天气更准
    llm: !!CONFIG.llm.key,          // 有 key 时启用，用于理解偏好与写理由
  };
}
