import { generateText } from './providers.js';
import { completionKind, completionText, getCompletionPrompt, getEditPrompt, stripFences } from './prompts.js';

async function handleRequest(message) {
  const editing = message.type === 'EDIT_TEXT';
  const { settings } = await chrome.storage.session.get('settings');
  if (!settings?.apiKey) {
    return editing ? { error: 'Save an API key in the LaTeX Auto popup first.' } : { text: '' };
  }

  const { modelType, apiKey } = settings;
  if (editing) {
    if (!message.selection?.trim() || !message.text?.trim()) {
      return { error: 'Select LaTeX and enter an editing instruction.' };
    }
    const prompt = getEditPrompt(message.selection, message.text);
    const text = stripFences(await generateText(modelType, apiKey, prompt));
    if (!text.trim()) return { error: 'The provider returned an empty edit.' };
    return { text };
  }

  const kind = completionKind(message.prefix, message.suffix);
  if (!kind) return { text: '' };
  const prompt = getCompletionPrompt(message, kind);
  const response = await generateText(modelType, apiKey, prompt);
  return { text: completionText(response, message, kind) };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== 'EDIT_TEXT' && message.type !== 'AUTOCOMPLETE') return false;

  // The caller owns the selection. A worker can restart or serve several tabs
  // between selecting text and submitting an instruction.
  handleRequest(message)
    .then(sendResponse)
    .catch(error => sendResponse({ error: error.message || 'LaTeX Auto request failed.' }));
  return true;
});
