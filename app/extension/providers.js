const endpoints = {
  openai: 'https://api.openai.com/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent',
  claude: 'https://api.anthropic.com/v1/messages',
};

const maxTokens = 2048;

function buildRequest(modelType, apiKey, prompt) {
  const messages = [{ role: 'user', content: prompt }];
  if (modelType === 'gemini') {
    return {
      headers: { 'x-goog-api-key': apiKey },
      body: {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: maxTokens },
      },
    };
  }
  if (modelType === 'claude') {
    return {
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: {
        model: 'claude-haiku-5-5',
        thinking: { type: 'disabled' },
        max_tokens: maxTokens,
        messages,
      },
    };
  }

  const groq = modelType === 'groq';
  return {
    headers: { Authorization: `Bearer ${apiKey}` },
    body: {
      model: groq ? 'openai/gpt-oss-20b' : 'gpt-6-luna',
      reasoning_effort: groq ? 'low' : 'none',
      max_completion_tokens: maxTokens,
      messages,
    },
  };
}

// Reject truncated or blocked generations before they can replace a selection.
function readText(modelType, data) {
  if (modelType === 'gemini') {
    const candidate = data?.candidates?.[0];
    const parts = candidate?.content?.parts;
    if (candidate?.finishReason && candidate.finishReason !== 'STOP') return;
    if (!Array.isArray(parts)) return;
    return parts.filter(part => !part?.thought && typeof part?.text === 'string')
      .map(part => part.text).join('');
  }
  if (modelType === 'claude') {
    if (data?.stop_reason && data.stop_reason !== 'end_turn') return;
    if (!Array.isArray(data?.content)) return;
    return data.content.filter(block => block?.type === 'text' && typeof block.text === 'string')
      .map(block => block.text).join('');
  }
  const choice = data?.choices?.[0];
  if (choice?.finish_reason && choice.finish_reason !== 'stop') return;
  return choice?.message?.content;
}

export async function generateText(modelType, apiKey, prompt) {
  if (typeof modelType !== 'string' || !Object.hasOwn(endpoints, modelType)) {
    throw new Error('Choose a supported AI provider.');
  }
  if (typeof apiKey !== 'string' || !apiKey.trim()) throw new Error('Enter your API key in LaTeX Auto.');

  const { headers, body } = buildRequest(modelType, apiKey.trim(), prompt);
  // Keep the deadline below Chrome's 30-second extension worker fetch limit.
  const signal = AbortSignal.timeout(25000);
  let response;
  let data;
  try {
    response = await fetch(endpoints[modelType], {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal,
    });
    if (response.ok) data = await response.json();
  } catch (error) {
    if (signal.aborted || error?.name === 'TimeoutError') throw new Error('The AI request timed out.');
    if (error instanceof SyntaxError) throw new Error('The AI provider returned an invalid response.');
    throw new Error('Could not reach the AI provider. Check your connection and try again.');
  }

  // Provider error bodies can echo key fragments or document text.
  if (response.status === 401 || response.status === 403) {
    throw new Error('Check your API key and model access in LaTeX Auto.');
  }
  if (response.status === 429) throw new Error('AI rate limit reached. Check your quota or try later.');
  if (!response.ok) throw new Error(`AI request failed (HTTP ${response.status}).`);

  const text = readText(modelType, data);
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('The AI provider returned no complete text. Try a shorter request.');
  }
  return text;
}
