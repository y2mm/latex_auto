// CodeMirror's view is only accessible in the page world. Keep the document
// reference here so an old response cannot change a newer document or selection.
(() => {
  let snapshot;
  let nextId = 0;

  document.addEventListener('latex-auto:editor', ({ target, detail }) => {
    const reply = result => target.dispatchEvent(new CustomEvent('latex-auto:result', { detail: result }));
    const view = target.cmView?.view ?? target.cmTile?.root?.view;
    if (!view || view.contentDOM !== target || !target.isContentEditable) return;

    const { state } = view;
    if (state.readOnly || state.selection.ranges.length !== 1) return;
    const { from, to, head } = state.selection.main;
    if (detail.action === 'read') {
      const rect = view.coordsAtPos(head);
      if (!rect) return;
      snapshot = { id: ++nextId, view, doc: state.doc, from, to };
      const line = state.doc.lineAt(head);
      reply({
        id: snapshot.id,
        left: rect.left,
        top: rect.top,
        bottom: rect.bottom,
        selection: state.sliceDoc(from, to),
        before: state.sliceDoc(Math.max(0, line.from - 1500), line.from),
        prefix: state.sliceDoc(line.from, head),
        suffix: state.sliceDoc(head, line.to),
        after: state.sliceDoc(line.to, Math.min(state.doc.length, line.to + 1000))
      });
      return;
    }

    if (!snapshot || snapshot.id !== detail.id || snapshot.view !== view ||
        snapshot.doc !== state.doc || snapshot.from !== from || snapshot.to !== to) return;

    if (detail.action === 'apply' && typeof detail.text === 'string' && detail.text) {
      snapshot = null;
      view.dispatch({
        ...state.replaceSelection(detail.text),
        userEvent: 'input.complete',
        scrollIntoView: true
      });
      view.focus();
    }
    reply(true);
  });
})();
