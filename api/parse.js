// Серверный прокси к Alem AI «Super Employee» Published API.
// Двухшаговая схема: создать беседу -> отправить сообщение (SSE-стрим) -> склеить текст.
// Ключи читаются ТОЛЬКО на сервере из переменных окружения и не уходят в браузер.
// Vercel serverless function (Node runtime).

const SYSTEM_PREFIX = `Ты — парсер транспортной документации. Извлеки из текста дефектных актов и АВР данные по транспортным средствам.
Верни СТРОГО валидный JSON без markdown, без пояснений, в формате:
{"targets":[{"plate":"гос_номер","sumNoVat":число,"sumVat":число,"works":"перечень работ и материалов"}]}
Правила:
- plate — гос. номер ТС как в тексте;
- sumNoVat — сумма без НДС (число, точка как десятичный разделитель), sumVat — сумма с НДС;
- если в тексте только одна сумма — помести её в sumVat, а sumNoVat рассчитай как sumVat/1.12, если иное не указано;
- works — краткий перечень видов работ/материалов;
- если данных нет — верни {"targets":[]}.
Ничего, кроме JSON, не выводи.

Текст для разбора:
`;

function env() {
  return {
    baseUrl: process.env.AI_API_BASE_URL,     // напр. https://api.example.com/api/v1/published
    apiKey: process.env.AI_API_KEY,            // ключ доступа к Alem AI
    userId: process.env.AI_USER_ID || 'transport_costs_app',
    modelApiKey: process.env.AI_MODEL_API_KEY || '', // model_api_key (SOTA), если требуется
    language: process.env.AI_LANGUAGE || 'ru',
  };
}

function authHeaders(apiKey) {
  return {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
}

// Шаг 1: создать беседу, вернуть session_id.
async function createConversation({ baseUrl, apiKey, userId }) {
  const resp = await fetch(`${baseUrl.replace(/\/$/, '')}/conversation`, {
    method: 'POST',
    headers: authHeaders(apiKey),
    body: JSON.stringify({ title: 'Распознавание актов', user_id: userId }),
  });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Создание беседы: ошибка ${resp.status}: ${t.slice(0, 300)}`);
  }
  const data = await resp.json();
  const sid = data?.data?.session_id || data?.session_id;
  if (!sid) throw new Error('В ответе нет session_id.');
  return sid;
}

// Шаг 2: отправить сообщение, прочитать SSE-поток, собрать текст из событий type=text.
async function sendMessage({ baseUrl, apiKey, userId, modelApiKey, language }, sessionId, content) {
  const body = { content, user_id: userId, language };
  if (modelApiKey) body.model_api_key = modelApiKey;

  const resp = await fetch(`${baseUrl.replace(/\/$/, '')}/${sessionId}/send`, {
    method: 'POST',
    headers: authHeaders(apiKey),
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Отправка сообщения: ошибка ${resp.status}: ${t.slice(0, 300)}`);
  }

  // Читаем поток целиком и парсим строки "data: {...}".
  const raw = await resp.text();
  return collectSseText(raw);
}

// Склейка текста из SSE: строки вида `data: {"type":"text","content":"..."}`.
function collectSseText(raw) {
  let out = '';
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) continue;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    try {
      const evt = JSON.parse(payload);
      if (evt && evt.type === 'text' && typeof evt.content === 'string') {
        out += evt.content;
      } else if (evt && typeof evt.content === 'string') {
        out += evt.content;
      }
    } catch {
      // строка не JSON — пропускаем
    }
  }
  return out;
}

function safeParseJson(text) {
  if (!text) return null;
  let s = text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```$/, '').trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start !== -1 && end !== -1) s = s.slice(start, end + 1);
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Только POST.' });
    return;
  }

  const cfg = env();
  if (!cfg.baseUrl || !cfg.apiKey) {
    res.status(500).json({
      error: 'ИИ-провайдер не настроен. Заполните AI_API_BASE_URL и AI_API_KEY в переменных окружения.',
    });
    return;
  }

  try {
    let body = req.body;
    if (typeof body === 'string') body = JSON.parse(body || '{}');
    const { text, mode } = body || {};

    // Проверка соединения: создать беседу и убедиться, что получили session_id.
    if (mode === 'ping') {
      const sid = await createConversation(cfg);
      res.status(200).json({ ok: true, sessionCreated: !!sid });
      return;
    }

    if (!text || !text.toString().trim()) {
      res.status(400).json({ error: 'Пустой текст дефектных актов/АВР.' });
      return;
    }

    const sid = await createConversation(cfg);
    const answer = await sendMessage(cfg, sid, SYSTEM_PREFIX + text.toString());
    const parsed = safeParseJson(answer);

    if (!parsed || !Array.isArray(parsed.targets)) {
      res.status(502).json({
        error: 'ИИ вернул ответ, который не удалось разобрать в JSON. Проверьте текст актов.',
        rawSample: (answer || '').slice(0, 200),
      });
      return;
    }
    res.status(200).json({ targets: parsed.targets });
  } catch (e) {
    res.status(500).json({ error: e.message || 'Ошибка обращения к ИИ-провайдеру.' });
  }
}
