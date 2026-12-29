export function getEditPrompt(selection, instruction) {
  return `Edit the selected LaTeX according to the instruction. Return only the replacement
for the selection, preserving its indentation. Omit Markdown fences and explanations.
Selection:
${selection}
Instruction:
${instruction}`;
}

export function completionKind(prefix, suffix) {
  // A single % followed by an instruction requests new LaTeX on the next line.
  if (/^\s*%(?!%)\s*\S.{3,}/.test(prefix) && !suffix.trim()) return 'instruction';
  const code = prefix.replace(/\\[\\%$\{\}]/g, '');
  if (code.includes('%')) return null;
  if (/\\[a-zA-Z]+$/.test(code)) return 'syntax';
  if (/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?(?:\{[^{}]*\})*\{[^{}]*$/.test(code)) return 'syntax';
  if (code.split('$').length % 2 === 0 || /\\\([^)]*$|\\\[[^\]]*$/.test(code)) return 'syntax';
  return null;
}

export function getCompletionPrompt({ before, prefix, suffix, after }, kind) {
  const task = kind === 'instruction'
    ? 'Follow the last LaTeX comment and generate the LaTeX for the next line. Omit the comment.'
    : 'Complete the unfinished LaTeX at the cursor. Return only the missing characters.';
  return `${task}
The cursor is marked <CURSOR>. Do not repeat the surrounding text.
Return only insertable LaTeX without Markdown fences, commentary or the cursor marker.
If no completion is appropriate, return <NONE>.
${before}${prefix}<CURSOR>${suffix}${after}`;
}

export function stripFences(text) {
  const fenced = text.match(/^\s*```(?:latex|tex)?[ \t]*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  return (fenced ? fenced[1] : text).replace(/\r\n/g, '\n');
}

export function completionText(raw, { prefix, suffix }, kind) {
  let text = stripFences(raw).trimEnd();
  if (!text || ['<NONE>', '""'].includes(text.trim()) || text.includes('<CURSOR>')) return '';
  // Some providers echo the full line even when asked for an insertion.
  if (text.startsWith(prefix)) {
    text = text.slice(prefix.length);
    if (suffix && text.endsWith(suffix)) text = text.slice(0, -suffix.length);
  }
  if (!text.trim()) return '';
  return kind === 'instruction' ? '\n' + text.trimStart() : text;
}
