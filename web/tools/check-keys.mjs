#!/usr/bin/env node
/**
 * 检查 server/.env.local 里的两个 Key 是否真的能用。
 * 只打印「是否通过 + 脱敏后的前缀」，不打印完整密钥。
 *
 *   node tools/check-keys.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const envPath = path.join(root, 'server/.env.local');

function readEnv() {
  const out = {};
  if (!fs.existsSync(envPath)) return out;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
  }
  return out;
}

const mask = (v) => (!v ? '（空）' : v.slice(0, 4) + '…' + v.slice(-2) + ` (${v.length} 位)`);
const env = readEnv();
const amapKey = env.XJ_AMAP_KEY || '';
const llmKey = env.XJ_LLM_KEY || '';
const llmBase = env.XJ_LLM_BASE || 'https://api.deepseek.com/v1';
const llmModel = env.XJ_LLM_MODEL || 'deepseek-chat';

console.log('\n读取：' + envPath);
console.log('  XJ_AMAP_KEY   ' + mask(amapKey));
console.log('  XJ_LLM_KEY    ' + mask(llmKey));
console.log('  XJ_LLM_BASE   ' + llmBase);
console.log('  XJ_LLM_MODEL  ' + llmModel + '\n');

async function withTimeout(p, ms) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await p(ac.signal); } finally { clearTimeout(t); }
}

// 1) 高德：查一个知名 POI（潮州广济桥）
if (amapKey) {
  try {
    const url = `https://restapi.amap.com/v3/place/text?key=${encodeURIComponent(amapKey)}&keywords=${encodeURIComponent('广济桥')}&city=${encodeURIComponent('潮州')}&offset=1&page=1&extensions=base`;
    const json = await withTimeout(async (signal) => (await fetch(url, { signal })).json(), 12000);
    if (json.status === '1' && Array.isArray(json.pois) && json.pois.length) {
      const p = json.pois[0];
      console.log(`✓ 高德可用：${p.name}（${p.address || '无地址'}）`);
    } else {
      console.log(`✗ 高德返回异常：${json.info || json.status} / ${json.infocode || ''}`);
      console.log('  · INVALID_USER_KEY → Key 填错或不是「Web服务」类型');
      console.log('  · USERKEY_PLAT_NOMATCH → 平台选错，要选「Web服务」');
    }
  } catch (e) {
    console.log('✗ 高德请求失败：' + e.message);
  }
} else {
  console.log('· 高德未配置（AI 规划将只支持内置的南澳 / 潮州 / 汕头）');
}

// 2) DeepSeek：一问一答，30 字以内
if (llmKey) {
  try {
    const json = await withTimeout(async (signal) => {
      const res = await fetch(llmBase.replace(/\/$/, '') + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + llmKey },
        body: JSON.stringify({
          model: llmModel,
          messages: [{ role: 'user', content: '用 12 个字以内回答：潮州最有名的古桥叫什么？' }],
          max_tokens: 40,
          temperature: 0,
        }),
        signal,
      });
      return { status: res.status, body: await res.json().catch(() => ({})) };
    }, 30000);
    if (json.status === 200 && json.body.choices?.[0]?.message?.content) {
      console.log('✓ 模型可用：' + json.body.choices[0].message.content.trim());
      if (json.body.usage) console.log('  本次用量 ' + JSON.stringify(json.body.usage));
    } else {
      console.log(`✗ 模型返回 ${json.status}：${json.body.error?.message || JSON.stringify(json.body).slice(0, 160)}`);
      console.log('  · 401 → Key 无效或已失效');
      console.log('  · 400 model not found → 改 XJ_LLM_MODEL（DeepSeek 可用 deepseek-chat / deepseek-reasoner）');
    }
  } catch (e) {
    console.log('✗ 模型请求失败：' + e.message);
  }
} else {
  console.log('· 模型未配置（需求解析走规则，主题也用规则写）');
}

console.log('\n改完 key 记得重启服务：node server/index.mjs\n');
