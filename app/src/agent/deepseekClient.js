'use strict';

function normalizeChatCompletionsUrl(baseUrl) {
  const clean = String(baseUrl || 'https://api.deepseek.com').trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  return clean + '/chat/completions';
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) {
      return reject(new Error('Aborted'));
    }
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Aborted'));
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

function sanitizeErrorMessage(raw, apiKey) {
  let text = String(raw || '');
  if (apiKey && apiKey.length >= 6) {
    text = text.split(apiKey).join('[REDACTED]');
  }
  return text.slice(0, 600);
}

function isNetworkError(err) {
  const code = err && (err.code || (err.cause && err.cause.code)) || '';
  const msg = String((err && err.message) || '');
  return (
    /^(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|ETIMEDOUT|ECONNRESET)$/.test(code) ||
    /fetch failed|network error|socket hang up|getaddrinfo|failed to fetch/i.test(msg)
  );
}

async function createChatCompletion({
  baseUrl = 'https://api.deepseek.com',
  apiKey,
  model = 'deepseek-v4-pro',
  messages,
  tools,
  maxTokens = 8192,
  thinkingEffort = 'low',
  signal,
  retryBaseMs = 700,
  onRetry
}) {
  if (!apiKey || !String(apiKey).trim()) {
    throw new Error('Missing DeepSeek API key. Please paste it into the API Key field.');
  }

  const url = normalizeChatCompletionsUrl(baseUrl);
  const body = {
    model,
    messages,
    max_tokens: maxTokens
  };

  if (Array.isArray(tools) && tools.length > 0) {
    body.tools = tools;
  }

  if (thinkingEffort === 'off') {
    body.thinking = { type: 'disabled' };
  } else {
    body.thinking = { type: 'enabled' };
    body.reasoning_effort = thinkingEffort || 'low';
  }

  const maxAttempts = 3;
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${String(apiKey).trim()}`
        },
        body: JSON.stringify(body),
        signal
      });

      if (res.ok) {
        return await res.json();
      }

      const rawErr = await res.text().catch(() => '');
      const safeErr = sanitizeErrorMessage(rawErr, apiKey);

      if (res.status === 401) {
        throw new Error('Wrong DeepSeek API key (HTTP 401). Please double-check the key you pasted and try again.');
      }
      if (res.status === 402) {
        throw new Error('No balance left on your DeepSeek account (HTTP 402). Please top up at https://platform.deepseek.com/top_up and try again.');
      }
      if (res.status === 400 || res.status === 422) {
        throw new Error(`HTTP ${res.status}: Bad request from DeepSeek API: ${safeErr}`);
      }

      const retryable = res.status === 429 || (res.status >= 500 && res.status <= 599);
      lastError = res.status === 429
        ? new Error('DeepSeek API rate limit reached (HTTP 429). Please wait a minute and try again.')
        : new Error(`HTTP ${res.status}: ${safeErr || res.statusText}`);

      if (!retryable || attempt === maxAttempts) {
        throw lastError;
      }

      const delay = retryBaseMs * attempt * attempt;
      if (onRetry) onRetry({ attempt, status: res.status, delayMs: delay });
      await sleep(delay, signal);
    } catch (err) {
      if (err.name === 'AbortError' || err.message === 'Aborted') {
        throw new Error('Aborted');
      }
      if (/^(Wrong DeepSeek API key|No balance left|HTTP (400|422):)/.test(err.message)) {
        throw err;
      }
      if (isNetworkError(err)) {
        lastError = new Error('No internet connection (could not reach DeepSeek API). Please check your connection and try again.');
      } else {
        lastError = new Error(sanitizeErrorMessage(err.message, apiKey));
      }
      if (attempt === maxAttempts) {
        throw lastError;
      }
      const delay = retryBaseMs * attempt * attempt;
      if (onRetry) onRetry({ attempt, error: lastError.message, delayMs: delay });
      await sleep(delay, signal);
    }
  }

  throw lastError || new Error('API request failed.');
}

module.exports = { normalizeChatCompletionsUrl, createChatCompletion, isNetworkError };
