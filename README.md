# LaTeX Autocomplete with Cursor UI

## Overview
This application provides intelligent autocompletion for LaTeX documents with an intuitive cursor-based user interface. It helps users write LaTeX documents more efficiently by suggesting completions for commands, environments, citations, and mathematical expressions.

# Video

[![Watch the demo](https://i.ytimg.com/an_webp/haGt49DaFJ4/mqdefault_6s.webp?du=3000&sqp=CLrJtcEG&rs=AOn4CLC39NKO0O18oeWkfdbXIZarXxog-g)](https://www.youtube.com/watch?v=haGt49DaFJ4)

## Features
- **Smart LaTeX Autocompletion**: Suggests completions for LaTeX commands, environments, and symbols
- **Cursor-Based UI**: Intuitive interface that follows your cursor position
- **Context-Aware Suggestions**: Provides relevant suggestions based on the current document context


## Try it in Chrome

1. Enable Developer mode at `chrome://extensions`, choose **Load unpacked**, and select `app/extension`. Reload any open Overleaf project tabs.
2. In the LaTeX Auto popup, select OpenAI, Gemini, Claude, or Groq and save a key for that provider. Chrome keeps one key in session storage. Re-enter it after restarting Chrome or reloading the extension.
3. In Overleaf's editable LaTeX code editor, select text and click **Edit** or press Ctrl+K (Cmd+K on macOS). Enter an instruction and press Enter. The extension sends the selection and instruction to your chosen provider.
4. Pause after typing an unfinished command such as `\sec` or a comment such as `% Write the quadratic formula`. Autocomplete sends the current line and nearby text to the provider. Press Right Arrow to insert the preview or Escape to dismiss it. Comment completions start on the next line.

## Development

From `app`, run `npm test` with Node.js 22.12 or later for the worker and provider tests. They use simulated API responses. Run `npm run build` to copy the unpacked extension to `app/build`.
