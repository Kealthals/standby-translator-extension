/** Canonical English UI string catalog, preset locales, hashing, and placeholder validation. */
const UiCatalog = {
  LOCALES: [
    { code: 'en', label: 'English (Built-in)', bcp47: 'en', targetName: 'English' },
    { code: 'zh-CN', label: '简体中文 (Simplified Chinese)', bcp47: 'zh-CN', targetName: 'Simplified Chinese (简体中文)' },
    { code: 'zh-TW', label: '繁體中文 (Traditional Chinese)', bcp47: 'zh-TW', targetName: 'Traditional Chinese (繁體中文)' },
    { code: 'ja', label: '日本語 (Japanese)', bcp47: 'ja', targetName: 'Japanese (日本語)' },
    { code: 'ko', label: '한국어 (Korean)', bcp47: 'ko', targetName: 'Korean (한국어)' },
    { code: 'es', label: 'Español (Spanish)', bcp47: 'es', targetName: 'Spanish (Español)' },
    { code: 'fr', label: 'Français (French)', bcp47: 'fr', targetName: 'French (Français)' },
    { code: 'de', label: 'Deutsch (German)', bcp47: 'de', targetName: 'German (Deutsch)' },
    { code: 'ru', label: 'Русский (Russian)', bcp47: 'ru', targetName: 'Russian (Русский)' },
    { code: 'pt', label: 'Português (Portuguese)', bcp47: 'pt', targetName: 'Portuguese (Português)' },
    { code: 'ar', label: 'العربية (Arabic)', bcp47: 'ar', targetName: 'Arabic (العربية)' },
    { code: 'it', label: 'Italiano (Italian)', bcp47: 'it', targetName: 'Italian (Italiano)' },
    { code: 'custom', label: 'Custom language…', bcp47: '', targetName: '' }
  ],

  CORE_STRINGS: {
    'menu.translateSelection': ['Translate with Standby', 'Browser context-menu action'],
    'lang.auto': ['Auto-detect', 'Language selector option'],
    'lang.autoShort': ['Auto', 'Short badge for auto-detect language'],

    'common.copy': ['Copy', 'Button verb: copy text to clipboard'],
    'common.copied': ['Copied', 'Short button feedback after copying'],
    'common.copyFailed': ['Copy failed', 'Short button error feedback'],
    'common.retry': ['Retry', 'Button verb: try failed request again'],
    'common.retranslate': ['Retranslate', 'Button verb: translate again bypassing cache'],
    'common.clear': ['Clear', 'Button verb: clear text input'],
    'common.close': ['Close', 'Button verb: close dialog'],
    'common.refresh': ['Refresh', 'Button verb: reload list'],
    'common.help': ['Help', 'Button noun: open help and about guide'],
    'common.options': ['Options', 'Button noun: open extension settings'],
    'common.cached': ['Cached', 'Short badge indicating result came from cache'],
    'common.cachedModel': ['Cached model: {model}', 'Tooltip showing cached model name'],
    'common.currentModel': ['Current model: {model}', 'Status label showing active model'],
    'common.modelUnavailable': ['Current model: Unavailable', 'Status when settings fail to load'],
    'common.noModelSelected': ['No model selected', 'Status when model is empty'],
    'common.readOriginal': ['Read original text', 'Accessibility label for speaker button'],
    'common.originalText': ['Original text', 'Collapsible summary label'],
    'common.noTranslation': ['No translation returned.', 'Empty result message'],
    'common.baseForm': ['Base form:', 'Dictionary base/lemma label'],
    'common.synonyms': ['Synonyms:', 'Dictionary synonyms label'],
    'common.word': ['Word', 'Result type badge for single word'],
    'common.sentence': ['Sentence', 'Result type badge for sentence/passage'],
    'common.translating': ['Translating...', 'Loading indicator'],
    'common.retranslating': ['Retranslating...', 'Loading indicator when bypassing cache'],

    'popup.autoTranslate': ['Auto-translate', 'Checkbox label in toolbar header'],
    'popup.autoTranslateTitle': ['Auto-translate single words on double-click', 'Tooltip for auto-translate toggle'],
    'popup.swap': ['Swap', 'Button verb: swap source and target languages'],
    'popup.swapTitle': ['Switch source and target language', 'Tooltip for swap button'],
    'popup.openHelp': ['Help & About', 'Tooltip for help icon button'],
    'popup.openOptions': ['Open options', 'Tooltip for options icon button'],
    'popup.inputLabel': ['Text to translate', 'Form label above textarea'],
    'popup.inputPlaceholder': ['Paste text here...', 'Textarea placeholder'],
    'popup.charCountOne': ['{count} character', 'Character counter singular'],
    'popup.charCountMany': ['{count} characters', 'Character counter plural'],
    'popup.articleMode': ['Article Translation', 'Button opening full-tab article translator'],
    'popup.translateBtn': ['Translate', 'Primary submit button'],
    'popup.emptyHint': ['Your translation will appear here.', 'Placeholder in output panel'],
    'popup.enterTextNotice': ['Paste or type text to translate.', 'Validation notice'],
    'popup.languagesLoading': ['Language settings are still loading.', 'Notice when clicked before init'],
    'popup.chooseSourceBeforeSwap': ['Choose a specific source language before switching.', 'Notice when source is auto'],
    'popup.languagesSwitched': ['Languages switched.', 'Confirmation notice'],
    'popup.autoEnabled': ['Auto-translation enabled.', 'Confirmation notice'],
    'popup.autoDisabled': ['Auto-translation disabled.', 'Confirmation notice'],
    'popup.ttsFailed': ['Could not play pronunciation.', 'Notice when TTS fails'],

    'content.shortcutHint': ['Press {shortcut} to translate selected text', 'Footer keyboard shortcut hint'],
    'content.selectFirstError': ['Please select text first, then use the shortcut to translate.', 'Error when no text is selected'],

    'article.title': ['Article Translation', 'Page main heading'],
    'article.subtitle': ['Translate progressively with the selected local model.', 'Page subtitle'],
    'article.modelLabel': ['Article model', 'Model dropdown label'],
    'article.sourceLangLabel': ['Source language', 'Source language dropdown label'],
    'article.targetLangLabel': ['Target language', 'Target language dropdown label'],
    'article.swapAria': ['Swap source and target languages', 'Accessibility label for swap button'],
    'article.sourceHeading': ['Source article', 'Left panel heading'],
    'article.sourcePlaceholder': ['Paste an article here…', 'Article textarea placeholder'],
    'article.sourceSummaryOne': ['{chars} characters · {chunks} chunk', 'Source character and chunk count singular'],
    'article.sourceSummaryMany': ['{chars} characters · {chunks} chunks', 'Source character and chunk count plural'],
    'article.resultHeading': ['Translation', 'Right panel heading'],
    'article.waitingSource': ['Waiting for source text', 'Initial progress subtitle'],
    'article.renderedView': ['Rendered', 'View toggle button for rendered Markdown'],
    'article.markdownView': ['Markdown', 'View toggle button for raw Markdown source'],
    'article.fullView': ['Full view', 'Button to expand translated article to full width'],
    'article.splitView': ['Split view', 'Button to return from full view to split source and translation panels'],
    'article.copyCompleted': ['Copy completed', 'Button to copy completed chunks so far'],
    'article.copyTranslation': ['Copy translation', 'Button to copy finished full translation'],
    'article.downloadMd': ['Download .md', 'Button to download Markdown file'],
    'article.emptyOutput': ['Translated chunks will appear here as they finish.', 'Empty output placeholder'],
    'article.footerNote': ['Article results stay on this page and are not added to the translation cache.', 'Footer privacy note'],
    'article.stop': ['Stop', 'Button verb: stop active translation run'],
    'article.resume': ['Resume', 'Button verb: resume stopped run'],
    'article.resumeChunk': ['Resume (chunk {chunk})', 'Button verb: resume from specific chunk'],
    'article.translateArticle': ['Translate article', 'Primary button to start article translation'],
    'article.restartArticle': ['Restart article', 'Primary button to restart from chunk 1'],
    'article.translatingBtn': ['Translating…', 'Disabled button label during active run'],
    'article.waitingChunk': ['Waiting · chunk {current} of {total}', 'Queued chunk placeholder'],
    'article.translatingChunk': ['Translating chunk {current} of {total}…', 'Active chunk status before stream'],
    'article.streamingChunk': ['Streaming chunk {current} of {total}…', 'Active chunk status while streaming'],
    'article.progressActive': ['Translating {current} of {total}', 'Header progress while running'],
    'article.chunkIndex': ['Chunk {current} of {total}', 'Completed chunk header label'],
    'article.retryChunk': ['Retry chunk', 'Button to retry failed chunk'],
    'article.progressComplete': ['{completed} of {total} chunks completed', 'Header progress when finished'],
    'article.progressPaused': ['Paused at chunk {current} of {total}', 'Header progress on error'],
    'article.progressStopped': ['Stopped · {completed} of {total} chunks completed', 'Header progress when stopped'],
    'article.chunkStopped': ['Stopped · chunk {current} not completed', 'Chunk text when stopped mid-request'],
    'article.completedBanner': ['Article translation completed.', 'Success banner'],
    'article.retranslatedBanner': ['Chunk retranslated ({completed} of {total} completed).', 'Success banner after single chunk'],
    'article.stoppedBanner': ['Translation stopped. Click Resume to continue or Restart article to start over.', 'Notice banner after Stop'],
    'article.pausedBanner': ['Translation paused. Retry the failed chunk or click Resume to continue.', 'Error banner on chunk failure'],
    'article.staleBanner': ['Translation settings or source text changed. Start again to update the result.', 'Notice when inputs change'],
    'article.sameLangError': ['Choose different source and target languages.', 'Validation error'],
    'article.downloadedBanner': ['Downloaded {filename}.', 'Success banner after downloading .md'],
    'article.foundModels': ['Found {count} local model(s).', 'Success banner after model refresh'],
    'article.loadModelsError': ['Could not load {server} models. Start the local server, then refresh.', 'Error banner when server is offline'],
    'article.endpointOllama': ['Ollama endpoint: {endpoint}', 'Endpoint summary label'],
    'article.endpointLlamaCpp': ['llama.cpp endpoint: {endpoint}', 'Endpoint summary label'],
    'article.strategyTranslateGemma': ['TranslateGemma prompt · plain Markdown', 'Strategy badge'],
    'article.strategyMarkdown': ['Article prompt · plain Markdown', 'Strategy badge'],

    'options.uiStatusEnglish': ['Built-in English UI active (offline, instant).', 'UI language status'],
    'options.uiStatusCached': ['Active UI pack: {language} ({count} strings, model: {model}).', 'UI language status'],
    'options.uiStatusGenerating': ['Generating {language} UI pack with {model} ({done}/{total} batches)…', 'Progress status'],
    'options.uiStatusReady': ['Applied {language} UI pack ({count} strings).', 'Completion status']
  },

  entries() {
    return globalThis.UiCatalogOptions
      ? { ...this.CORE_STRINGS, ...globalThis.UiCatalogOptions }
      : this.CORE_STRINGS;
  },

  defaultText(key) {
    return this.entries()[key]?.[0] ?? key;
  },

  hint(key) {
    return this.entries()[key]?.[1] ?? 'UI text';
  },

  keys() {
    return Object.keys(this.entries());
  },

  hash(text = '') {
    let h = 0;
    const str = String(text);
    for (let i = 0; i < str.length; i += 1) {
      h = (((h << 5) - h) + str.charCodeAt(i)) | 0;
    }
    return Math.abs(h).toString(36);
  },

  placeholders(text = '') {
    return [...new Set(String(text).match(/\{[a-zA-Z0-9_]+\}/g) || [])].sort();
  },

  validateTranslation(key, candidate) {
    const entry = this.entries()[key];
    if (!entry || typeof candidate !== 'string') return null;
    const sourceText = entry[0];
    const cleaned = candidate.trim();
    if (!cleaned) return null;
    if (!sourceText.includes('\n') && /[\r\n]/.test(cleaned)) return null;
    if (cleaned.length > Math.max(sourceText.length * 4, 96)) return null;

    const expectedVars = this.placeholders(sourceText);
    for (const token of expectedVars) {
      if (!cleaned.includes(token)) return null;
    }
    return cleaned;
  },

  findPreset(code = 'en') {
    return this.LOCALES.find(item => item.code === code) || null;
  },

  resolveTargetInfo(localeCode = 'en', customLanguage = '') {
    if (!localeCode || localeCode === 'en') {
      return { localeKey: 'en', targetName: 'English', bcp47: 'en', isEnglish: true };
    }
    if (localeCode === 'custom') {
      const custom = String(customLanguage || '').trim();
      if (!custom) return { localeKey: 'en', targetName: 'English', bcp47: 'en', isEnglish: true };
      return { localeKey: `custom:${custom.toLowerCase()}`, targetName: custom, bcp47: '', isEnglish: false };
    }
    const preset = this.findPreset(localeCode);
    if (!preset) {
      return { localeKey: localeCode, targetName: localeCode, bcp47: localeCode, isEnglish: false };
    }
    return { localeKey: preset.code, targetName: preset.targetName, bcp47: preset.bcp47, isEnglish: false };
  }
};

globalThis.UiCatalog = UiCatalog;
