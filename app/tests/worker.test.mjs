import assert from 'node:assert/strict';
import { test } from 'node:test';

let listener;
let settings;
globalThis.chrome = {
  runtime: { onMessage: { addListener(handler) { listener = handler; } } },
  storage: { session: { async get() { return { settings }; } } },
};

// Import the actual MV3 entry point to catch syntax errors and missing exports.
await import('../extension/background.js');

function send(message) {
  let resolve;
  const reply = new Promise(done => { resolve = done; });
  assert.equal(listener(message, {}, resolve), true);
  return reply;
}

function setProvider(t, answer) {
  settings = { modelType: 'openai', apiKey: 'test-key' };
  return t.mock.method(globalThis, 'fetch', async (url, options) => {
    const prompt = JSON.parse(options.body).messages[0].content;
    const content = answer(prompt);
    return Response.json({ choices: [{ message: { content } }] });
  });
}

const edit = { type: 'EDIT_TEXT', text: 'Emphasize this.', selection: 'first word' };
const completion = { type: 'AUTOCOMPLETE', before: '', after: '', prefix: '\\sec', suffix: '' };

test('missing settings explain how to enable edits and silence automatic requests', async t => {
  settings = undefined;
  const fetch = t.mock.method(globalThis, 'fetch', assert.fail);
  assert.match((await send(edit)).error, /Save an API key/);
  assert.deepEqual(await send(completion), { text: '' });
  assert.equal(fetch.mock.callCount(), 0);
});

test('edits carry their own selection and preserve LaTeX inside fences', async t => {
  const fetch = setProvider(t, prompt => prompt.includes('first word')
    ? '```latex\n\\emph{first word}\n```'
    : '\\emph{second word}');
  const results = await Promise.all([send(edit), send({ ...edit, selection: 'second word' })]);
  assert.deepEqual(results, [{ text: '\\emph{first word}' }, { text: '\\emph{second word}' }]);
  assert.equal(fetch.mock.callCount(), 2);
});

test('provider errors are reported without returning text to insert', async t => {
  settings = { modelType: 'openai', apiKey: 'test-key' };
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 429 }));
  const reply = await send(edit);
  assert.match(reply.error, /rate limit/i);
  assert.equal(reply.text, undefined);
});

test('completed commands, prose, separators and partial comments skip generation', async t => {
  const fetch = setProvider(t, () => 'unexpected');
  for (const prefix of ['Plain text', '%%% Section', '\\section{Intro}', '$x$ is a value', '\\$5.00']) {
    assert.deepEqual(await send({ ...completion, prefix }), { text: '' });
  }
  assert.deepEqual(await send({ ...completion, prefix: '% Explain this', suffix: ' expression' }), { text: '' });
  assert.equal(fetch.mock.callCount(), 0);
});

test('syntax completions omit echoed context and preserve nested braces', async t => {
  setProvider(t, prompt => prompt.includes('\\sec<CURSOR>') ? '\\section{Intro}' : '\\sqrt{x}');
  assert.deepEqual(await send(completion), { text: 'tion{Intro}' });
  const nested = { ...completion, prefix: '\\frac{', suffix: '}' };
  assert.deepEqual(await send(nested), { text: '\\sqrt{x}' });
});

test('a comment instruction puts the suggested LaTeX on a new line', async t => {
  setProvider(t, () => '\\[x^2\\]');
  const reply = await send({ ...completion, prefix: '% Square x' });
  assert.deepEqual(reply, { text: '\n\\[x^2\\]' });
});

test('a provider can decline to suggest text', async t => {
  setProvider(t, () => '<NONE>');
  assert.deepEqual(await send(completion), { text: '' });
});
