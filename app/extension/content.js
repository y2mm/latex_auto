(() => {
  const editorSelector = '.cm-content[contenteditable="true"][data-language="latex"]';
  const panel = document.createElement('div');
  panel.id = 'latex-auto-panel';
  panel.hidden = true;
  panel.innerHTML = `
    <button type="button" class="latex-auto-edit">Edit <span></span></button>
    <form class="chat-container">
      <input id="latex-input" class="latex-input" placeholder="Editing instructions..."
             aria-label="Editing instructions" autocomplete="off" spellcheck="false" required>
      <div class="footer">
        <span class="close-text" role="status"></span>
        <button type="button" id="latex-close" class="latex-close" aria-label="Close">&times;</button>
      </div>
    </form>
    <div class="latex-suggestion" role="status"></div>`;
  const editButton = panel.querySelector('.latex-auto-edit');
  const form = panel.querySelector('form');
  const input = panel.querySelector('input');
  const status = panel.querySelector('.close-text');
  const preview = panel.querySelector('.latex-suggestion');
  editButton.querySelector('span').textContent = /Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
  document.body.appendChild(panel);

  let active;
  let timer;

  // Only editor reads and CodeMirror transactions cross into the page world.
  function editorAction(editor, action, id, text) {
    const detail = { action, id, text };
    let result;
    const receive = event => { result = event.detail; };
    editor.addEventListener('latex-auto:result', receive);
    editor.dispatchEvent(new CustomEvent('latex-auto:editor', { bubbles: true, detail }));
    editor.removeEventListener('latex-auto:result', receive);
    return result;
  }

  function dismiss() {
    clearTimeout(timer);
    active = null;
    panel.hidden = true;
    input.value = '';
    input.readOnly = false;
    preview.textContent = '';
  }

  function show(control, position) {
    for (const child of panel.children) child.hidden = child !== control;
    panel.hidden = false;
    const left = Math.min(position.left, window.innerWidth - panel.offsetWidth - 8);
    const below = position.bottom + 6;
    const top = below + panel.offsetHeight < window.innerHeight
      ? below : position.top - panel.offsetHeight - 6;
    panel.style.left = Math.max(8, left) + 'px';
    panel.style.top = Math.max(8, top) + 'px';
  }

  function showSelection(editor, open) {
    dismiss();
    const position = editorAction(editor, 'read');
    if (!position?.selection.trim()) return;
    active = { editor, position };
    if (open) openForm();
    else show(editButton, position);
  }

  function openForm() {
    if (!active) return;
    status.textContent = 'Enter to edit · Esc to close';
    show(form, active.position);
    input.focus({ preventScroll: true });
  }

  async function request(message) {
    try {
      const result = await chrome.runtime.sendMessage(message);
      if (result) return result;
    } catch {
      // A reloaded extension invalidates the content script in open tabs.
    }
    return { error: 'LaTeX Auto is unavailable. Reload this page and try again.' };
  }

  function applyText(target, text) {
    const { editor, position } = target;
    const applied = editorAction(editor, 'apply', position.id, text);
    dismiss();
    return applied;
  }

  editButton.addEventListener('mousedown', event => event.preventDefault());
  editButton.addEventListener('click', openForm);
  panel.querySelector('#latex-close').addEventListener('click', dismiss);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!event.isTrusted || !active || input.readOnly || !input.value.trim()) return;
    const target = active;
    input.readOnly = true;
    status.textContent = 'Editing… · Esc to cancel';
    const response = await request({
      type: 'EDIT_TEXT',
      selection: target.position.selection,
      text: input.value.trim()
    });
    if (active !== target) return;
    input.readOnly = false;
    if (response.error) {
      status.textContent = response.error;
      return;
    }
    if (!applyText(target, response.text)) {
      preview.textContent = 'Selection changed. Select the text again to retry.';
      show(preview, target.position);
    }
  });

  async function suggest(editor) {
    if (document.activeElement !== editor) return;
    const position = editorAction(editor, 'read');
    if (!position || position.selection || !position.prefix.trim()) return;
    const target = { editor, position };
    active = target;
    const { before, prefix, suffix, after } = position;
    const response = await request({ type: 'AUTOCOMPLETE', before, prefix, suffix, after });
    if (active !== target) return;
    if (!editorAction(editor, 'valid', position.id) || (!response.error && !response.text)) {
      dismiss();
      return;
    }
    if (response.error) {
      preview.textContent = response.error;
    } else {
      target.suggestion = response.text;
      preview.textContent = response.text.trimStart() + '  → to accept';
    }
    show(preview, position);
  }

  function scheduleSuggestion(editor) {
    dismiss();
    timer = setTimeout(() => suggest(editor), 900);
  }

  document.addEventListener('input', event => {
    if (!event.isTrusted || !event.target.matches(editorSelector)) return;
    if (event.isComposing) dismiss();
    else scheduleSuggestion(event.target);
  }, true);

  document.addEventListener('mouseup', event => {
    const editor = event.target.closest(editorSelector);
    if (editor && !window.getSelection().isCollapsed) showSelection(editor, false);
  });

  document.addEventListener('keydown', event => {
    if (!event.isTrusted || event.isComposing) return;
    const editor = event.target.closest(editorSelector);
    if (event.key === 'Escape' && !panel.hidden) {
      const previousEditor = active?.editor;
      dismiss();
      previousEditor?.focus({ preventScroll: true });
    } else if (!editor) {
      return;
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' &&
               !window.getSelection().isCollapsed) {
      showSelection(editor, true);
    } else if (event.key === 'ArrowRight' && active?.suggestion && active.editor === editor &&
               !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
      if (!applyText(active, active.suggestion)) return;
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      // CodeMirror can handle deletions without a native input event.
      scheduleSuggestion(editor);
      return;
    } else {
      dismiss();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }, true);

  document.addEventListener('mousedown', event => {
    if (!panel.contains(event.target)) dismiss();
  }, true);
  document.addEventListener('scroll', event => {
    if (event.target === document || event.target.closest?.('.cm-scroller')) dismiss();
  }, true);
  window.addEventListener('resize', dismiss);
  window.addEventListener('blur', dismiss);
})();
