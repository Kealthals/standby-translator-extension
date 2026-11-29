# Standby Translator

A privacy-first Chrome Manifest V3 extension for instant word, sentence, and full-article translation powered 100% by your own local **Ollama** or **`llama.cpp` (`llama-server`)** models — zero cloud APIs, zero telemetry, and zero API keys required.

👉 **[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/nooffddalligebmejbhoallgcemjfopi)** · **[Documentation Wiki](https://github.com/Kealthals/standby-translator-extension/wiki)** · **[Latest Release](https://github.com/Kealthals/standby-translator-extension/releases)**

## Highlights

- **In-Page Selection & Double-Click Lookup**: Select text and right-click **Translate with Standby**, press `Cmd+Shift+X` (`Ctrl+Shift+X` on Windows/Linux), or enable single-word double-click lookup.
- **Rich Single-Word Dictionary Cards**: Shows translation, base/lemma form, part of speech, source-language synonyms, pronunciation, definition, example sentence, and optional Chrome/system TTS playback.
- **Toolbar Quick Popup**: Paste snippets directly into the toolbar popup, swap languages, or launch full-tab **Article Translation**.
- **Progressive Streaming Article Translation**:
  - Live token streaming over Ollama (`/api/chat`) and `llama.cpp` (`/v1/chat/completions`) across `TranslateGemma` and general local models (`Gemma 4`, `Qwen`, `Mistral`, etc.).
  - Markdown structure-aware chunking preserves GFM tables, nested lists, headings, blockquotes, and inline code/links, while passing pure code blocks through untouched.
  - Supports **Stop → Resume**, per-chunk **Retranslate**, Rendered vs. raw Markdown toggle, and **Download `.md`** export.
- **LLM-Powered UI Localization (i18n)**: Generate and cache translated extension UI packs locally in 11+ preset languages (or any custom language) using your local model, with instant offline English fallback and incremental delta updates.
- **Interactive Local Server Setup & 3-Step Troubleshooter**: Built-in **Connection Settings** check verifies **1. Server reachable**, **2. Browser extension CORS (`POST`) permission**, and **3. Installed models**, with OS-specific one-click copyable setup commands.
- **Vocabulary Review & Export**: Browse recent cached single words by source language and export flashcards as Markdown or CSV.

## Requirements

- **Google Chrome** (or Chromium-based browser supporting Manifest V3)
- **Ollama** ([ollama.com](https://ollama.com)) or **`llama.cpp` (`llama-server`)** running on `http://localhost` or `http://127.0.0.1`
- At least one local translation-capable model installed (e.g., `gemma4:e4b` or `translategemma:4b`)

## Installation

### Option 1: Chrome Web Store (Recommended)

Install directly from the official listing:
- **[Standby Translator on Chrome Web Store](https://chromewebstore.google.com/detail/nooffddalligebmejbhoallgcemjfopi)**

### Option 2: Unpacked Source (Development)

1. Clone or download this repository:
   ```bash
   git clone https://github.com/Kealthals/standby-translator-extension.git
   ```
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the **`src/`** folder inside this repository.

## Local Server & CORS Quick Start

Browser extensions send requests from a `chrome-extension://<id>` origin. Tip: open **Standby Translator → Options → Connection Settings** to copy commands pre-filled with your exact `chrome-extension://<id>` origin and run the 3-step live check.

### Ollama

1. **Allow Chrome extension CORS origin**:
   - **macOS (`Ollama.app` menu-bar app)**:
     ```bash
     launchctl setenv OLLAMA_ORIGINS "chrome-extension://*"
     ```
     *(Then Quit Ollama from the top menu bar and reopen `Ollama.app`.)*
   - **Windows (PowerShell, permanent user variable)**:
     ```powershell
     [Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "chrome-extension://*", "User")
     ```
     *(Then Quit Ollama from the system tray and reopen Ollama.)*
   - **Linux (`systemd` service)**:
     ```bash
     sudo systemctl set-environment OLLAMA_ORIGINS="chrome-extension://*" && sudo systemctl restart ollama
     ```
   - **Or run Ollama CLI directly** *(quit the desktop app first so port `11434` is free)*:
     ```bash
     OLLAMA_ORIGINS="chrome-extension://*" ollama serve
     ```

2. **Pull a local model**:
   ```bash
   ollama pull gemma4:e4b
   # Or dedicated translation model:
   ollama pull translategemma:4b
   ```

3. **Verify in Options**:
   - Open extension **Options**, click **Test Connection** (all 3 steps turn green and populate **Translation Model**), then click **Save Settings**.

### `llama.cpp` (`llama-server`)

Start `llama-server` on `localhost` or `127.0.0.1`:

```bash
llama-server -m ./your-model.gguf --host 127.0.0.1 --port 8080
```

Then in extension **Options**, set **Endpoint Type** to `llama.cpp llama-server`, set **Local API Endpoint** to `http://127.0.0.1:8080`, click **Test Connection**, and save.

## Repository Layout

```text
├── src/
│   ├── manifest.json          # Chrome Manifest V3 configuration (no build step required)
│   ├── background/            # Service worker orchestration, context menu, and TTS
│   ├── content/               # In-page selection handling and translation card
│   ├── action-popup/          # Toolbar quick-translate popup
│   ├── article/               # Progressive streaming Markdown article translator
│   ├── options/               # Settings, 3-step server troubleshooter, cache & word export
│   ├── services/              # Local Ollama/llama.cpp inference, storage, cache, and UI i18n
│   ├── shared/                # UI string catalog, i18n runtime, and shared helpers
│   ├── icons/                 # Extension icons
│   └── lib/                   # Bundled offline Marked, DOMPurify, SLDS CSS & license notices
├── LICENSE                    # MIT License
└── README.md
```

## Privacy & Security

- **Localhost-only network policy**: `host_permissions` only allow `http://localhost/*` and `http://127.0.0.1/*`. Selected text, articles, settings, and cached translations never leave your machine.
- **Zero external code or CDNs**: All rendering and sanitization assets (`marked`, `DOMPurify`, SLDS CSS) are bundled locally under `src/lib/` (see [`src/lib/THIRD_PARTY_NOTICES.md`](src/lib/THIRD_PARTY_NOTICES.md)).
- **Session-only articles**: Long-form Article Translation runs stay in memory on the open tab and are never written to storage.

## Support & Contact

Questions, bug reports, or suggestions?
- Open an issue in this repository, or email: `brain_qiu@hotmail.com`

## License

Released under the [MIT License](LICENSE).
