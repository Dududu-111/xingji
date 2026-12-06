/**
 * 可选的大模型：OpenAI 兼容接口（默认 DeepSeek）。
 * 没配置 key 时 chat() 返回 null，调用方走「规则 + 检索原文」的降级路径。
 */
import { postJson } from '../lib/http.mjs';
import { CONFIG } from '../config.mjs';

export function llmReady() {
  return !!CONFIG.llm.key;
}

export async function chat(messages, { json = false, temperature = 0.4, maxTokens = 1200, signal } = {}) {
  if (!llmReady()) return null;
  const body = {
    model: CONFIG.llm.model,
    messages,
    temperature,
    max_tokens: maxTokens,
  };
  if (json) body.response_format = { type: 'json_object' };
  const d = await postJson(CONFIG.llm.base + '/chat/completions', body, {
    timeoutMs: CONFIG.llm.timeoutMs,
    signal,
    headers: { authorization: 'Bearer ' + CONFIG.llm.key },
  });
  const text = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
  if (!text) throw new Error('模型没有返回内容');
  return { text, model: body.model };
}

/** 要求模型输出 JSON，并容错地取出对象 */
export async function chatJSON(messages, opts = {}) {
  const r = await chat(messages, { ...opts, json: true });
  if (!r) return null;
  let text = r.text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const i = text.indexOf('{');
  const j = text.lastIndexOf('}');
  if (i >= 0 && j > i) text = text.slice(i, j + 1);
  try {
    return { data: JSON.parse(text), model: r.model };
  } catch (e) {
    return null;
  }
}
