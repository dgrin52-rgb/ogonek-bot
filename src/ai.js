import { ProxyAgent } from 'undici';
import { config } from './config.js';

export const aiEnabled = () => !!config.ai.apiKey;

const proxyDispatcher = config.ai.proxy ? new ProxyAgent(config.ai.proxy) : undefined;

async function request(body) {
  const payload = config.ai.disableThinking ? { ...body, thinking: { type: 'disabled' } } : body;
  const url = `${config.ai.baseUrl.replace(/\/$/, '')}/chat/completions`;

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.ai.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45000),
      dispatcher: proxyDispatcher,
    });
    if (res.ok) {
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content;
      if (typeof content !== 'string') throw new Error('AI: пустой ответ');
      return content.trim();
    }
    const detail = await res.text().catch(() => '');
    // 429/5xx у бесплатных моделей — частая временная перегрузка; повторяем пару раз
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
      continue;
    }
    throw new Error(`AI ${res.status}: ${detail.slice(0, 300)}`);
  }
}

export function chatCompletion(messages, { maxTokens = 700 } = {}) {
  return request({
    model: config.ai.model,
    messages,
    max_tokens: maxTokens,
    temperature: 0.4,
  });
}

export function visionCompletion(text, imageDataUrls, { maxTokens = 350 } = {}) {
  return request({
    model: config.ai.visionModel || config.ai.model,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text },
          ...imageDataUrls.map((url) => ({ type: 'image_url', image_url: { url } })),
        ],
      },
    ],
    max_tokens: maxTokens,
    temperature: 0.5,
  });
}

export async function fileAsDataUrl(api, fileId) {
  const file = await api.getFile(fileId);
  const res = await fetch(`https://api.telegram.org/file/bot${config.botToken}/${file.file_path}`, {
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error('Не удалось скачать фото');
  const buf = Buffer.from(await res.arrayBuffer());
  return `data:image/jpeg;base64,${buf.toString('base64')}`;
}
