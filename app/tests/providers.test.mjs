import assert from 'node:assert/strict';
import test from 'node:test';
import { generateText } from '../extension/providers.js';

const prompt = 'Complete this equation.';
const answer = '  x^2 + y^2  ';
const chatResponse = { choices: [{ finish_reason: 'stop', message: { content: answer } }] };
const cases = [
  ['openai', 'api.openai.com', 'Authorization', chatResponse],
  ['groq', 'api.groq.com', 'Authorization', chatResponse],
  ['gemini', 'generativelanguage.googleapis.com', 'x-goog-api-key', {
    candidates: [{
      finishReason: 'STOP',
      content: { parts: [{ thought: true, text: 'skip' }, { text: answer }] },
    }],
  }],
  ['claude', 'api.anthropic.com', 'x-api-key', {
    stop_reason: 'end_turn',
    content: [{ type: 'thinking', thinking: 'skip' }, { type: 'text', text: answer }],
  }],
];

for (const [provider, host, header, payload] of cases) {
  test(`${provider} sends the key only in headers and returns the answer verbatim`, async t => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(payload));
    assert.equal(await generateText(provider, 'test-key', prompt), answer);
    const [url, options] = fetch.mock.calls[0].arguments;
    assert.equal(new URL(url).origin, `https://${host}`);
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.headers[header], header === 'Authorization' ? 'Bearer test-key' : 'test-key');
    assert.doesNotMatch(url + options.body, /test-key/);
    const body = JSON.parse(options.body);
    assert.equal(body.messages?.[0].content ?? body.contents[0].parts[0].text, prompt);
  });
}

test('invalid provider or empty key cannot start a request', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', assert.fail);
  await assert.rejects(generateText('constructor', 'test-key', prompt), /provider/);
  await assert.rejects(generateText('openai', '  ', prompt), /key/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('failures and timeouts never expose key or prompt fragments', async t => {
  const secret = 'test-key';
  const providerError = `rejected ${secret} for ${prompt}`;
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(providerError, { status: 401 }));
  const run = () => generateText('openai', secret, prompt);
  await assert.rejects(run(), { message: 'Check your API key and model access in LaTeX Auto.' });
  fetch.mock.mockImplementation(async () => { throw new TypeError(providerError); });
  await assert.rejects(run(), { message: 'Could not reach the AI provider. Check your connection and try again.' });
  fetch.mock.mockImplementation(async () => { throw new DOMException(providerError, 'TimeoutError'); });
  await assert.rejects(run(), { message: 'The AI request timed out.' });
});

test('partial, empty, or malformed responses cannot become edits', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('invalid'));
  await assert.rejects(generateText('openai', 'test-key', prompt), /invalid response/);
  for (const [provider, payload] of [
    ['openai', { choices: [{ finish_reason: 'length', message: { content: 'partial' } }] }],
    ['groq', { choices: [{ message: { content: '  ' } }] }],
    ['gemini', { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'partial' }] } }] }],
    ['claude', { stop_reason: 'max_tokens', content: [{ type: 'text', text: 'partial' }] }],
  ]) {
    fetch.mock.mockImplementation(async () => Response.json(payload));
    await assert.rejects(generateText(provider, 'test-key', prompt), /no complete text/);
  }
});
