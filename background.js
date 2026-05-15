const MODEL = 'claude-haiku-4-5-20251001';

const RATE_LIMIT_WINDOW_MS = 30000;
let lastRequestAt = 0;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'ANSR_CALL_CLAUDE') {
    handleClaudeCall(message.payload)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message?.type === 'ANSR_GET_KEY') {
    chrome.storage.local.get(['ansrApiKey'], (result) => {
      sendResponse({ key: result.ansrApiKey || '' });
    });
    return true;
  }

  if (message?.type === 'ANSR_SET_KEY') {
    chrome.storage.local.set({ ansrApiKey: message.key || '' }, () => sendResponse({ ok: true }));
    return true;
  }
});

async function handleClaudeCall(payload) {
  const now = Date.now();
  if (now - lastRequestAt < 1000) {
    throw new Error('Too many requests — wait 30 seconds');
  }
  lastRequestAt = now;

  const { ansrApiKey } = await chrome.storage.local.get(['ansrApiKey']);
  if (!ansrApiKey) {
    throw new Error('No API key found. Add your key in the extension popup.');
  }

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': ansrApiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: payload.maxTokens || 1200,
      temperature: payload.temperature ?? 0.2,
      system: payload.system,
      messages: [{ role: 'user', content: payload.user }]
    })
  });

  if (response.status === 429) {
    const waitUntil = Date.now() + RATE_LIMIT_WINDOW_MS;
    throw new Error(`RATE_LIMIT:${waitUntil}`);
  }

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Claude API error (${response.status}): ${text.slice(0, 500)}`);
  }

  const data = await response.json();
  const text = data?.content?.find((c) => c.type === 'text')?.text || '';
  return { raw: text, usage: data?.usage || {} };
}
