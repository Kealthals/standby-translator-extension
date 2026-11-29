/** Pure state helpers for progressive Article Translation runs, resume eligibility, and single-chunk retranslation. */
const ArticleRunState = {
  createSignature({ sourceText = '', model = '', sourceLang = '', targetLang = '' } = {}) {
    return {
      sourceText: String(sourceText || '').trim(),
      model: String(model || '').trim(),
      sourceLang: String(sourceLang || '').trim(),
      targetLang: String(targetLang || '').trim()
    };
  },

  matchesSignature(signature, currentInputs = {}) {
    if (!signature || !signature.sourceText) return false;
    const current = this.createSignature(currentInputs);
    return (
      signature.sourceText === current.sourceText &&
      signature.model === current.model &&
      signature.sourceLang === current.sourceLang &&
      signature.targetLang === current.targetLang
    );
  },

  completedCount(translations = []) {
    return translations.filter(value => Boolean(String(value || '').trim())).length;
  },

  firstIncompleteIndex(translations = [], totalChunks = translations.length) {
    for (let index = 0; index < totalChunks; index += 1) {
      if (!String(translations[index] || '').trim()) return index;
    }
    return -1;
  },

  pendingIndices(translations = [], totalChunks = translations.length, startIndex = 0, singleOnly = false) {
    if (singleOnly) {
      return startIndex >= 0 && startIndex < totalChunks ? [startIndex] : [];
    }
    const indices = [];
    for (let index = Math.max(0, startIndex); index < totalChunks; index += 1) {
      if (!String(translations[index] || '').trim()) indices.push(index);
    }
    return indices;
  },

  canResume({ running = false, chunks = [], translations = [], signature = null } = {}, currentInputs = {}) {
    if (running || !chunks.length) return false;
    if (!this.matchesSignature(signature, currentInputs)) return false;
    const completed = this.completedCount(translations);
    return completed > 0 && completed < chunks.length;
  },

  actionState(state = {}, currentInputs = {}, compatible = true) {
    const tr = (key, params, fallback) => (globalThis.UiI18n ? globalThis.UiI18n.t(key, params) : fallback);
    const hasText = Boolean(String(currentInputs.sourceText || '').trim());
    const resumable = compatible && this.canResume(state, currentInputs);
    const nextIdx = resumable ? this.firstIncompleteIndex(state.translations, state.chunks.length) : -1;

    return {
      resumable,
      nextIndex: nextIdx,
      resumeLabel: nextIdx >= 0
        ? tr('article.resumeChunk', { chunk: nextIdx + 1 }, `Resume (chunk ${nextIdx + 1})`)
        : tr('article.resume', {}, 'Resume'),
      translateLabel: state.running
        ? tr('article.translatingBtn', {}, 'Translating…')
        : (resumable ? tr('article.restartArticle', {}, 'Restart article') : tr('article.translateArticle', {}, 'Translate article')),
      translateDisabled: Boolean(state.running) || !hasText || !compatible,
      resumeHidden: Boolean(state.running) || !resumable
    };
  },

  resolveInitialLanguages(settings = {}, supportedLanguages = {}) {
    const isSupported = code => Boolean(code && Object.prototype.hasOwnProperty.call(supportedLanguages, code));
    const sourceLang = isSupported(settings.articleSourceLang)
      ? settings.articleSourceLang
      : (isSupported(settings.sourceLang) ? settings.sourceLang : 'en');
    let targetLang = isSupported(settings.articleTargetLang)
      ? settings.articleTargetLang
      : (isSupported(settings.targetLang) ? settings.targetLang : 'en');
    if (sourceLang === targetLang) {
      targetLang = sourceLang === 'en' ? 'zh' : 'en';
    }
    return { sourceLang, targetLang };
  },

  didEndpointChange(previousSettings = {}, nextSettings = {}) {
    const prevEndpoint = previousSettings.inferenceEndpoint || previousSettings.ollamaEndpoint || '';
    const nextEndpoint = nextSettings.inferenceEndpoint || nextSettings.ollamaEndpoint || '';
    return (
      (previousSettings.endpointType || 'ollama') !== (nextSettings.endpointType || 'ollama') ||
      prevEndpoint !== nextEndpoint
    );
  },

  shouldWarnBeforeUnload(state = {}) {
    if (state.running) return true;
    return this.completedCount(state.translations || []) > 0 && !state.hasCopied;
  },

  markdownFilename({ sourceLang = 'en', targetLang = 'zh', now = new Date() } = {}) {
    const src = String(sourceLang || 'en').trim() || 'en';
    const tgt = String(targetLang || 'zh').trim() || 'zh';
    const date = now.toISOString().slice(0, 10);
    return `standby-article-${src}-${tgt}-${date}.md`;
  },

  triggerDownload({ text, filename, createBlob, createObjectUrl, createLink, revokeObjectUrl }) {
    const url = createObjectUrl(createBlob(text, 'text/markdown;charset=utf-8'));
    const link = createLink();
    link.href = url;
    link.download = filename;
    link.click();
    revokeObjectUrl(url);
  }
};

globalThis.ArticleRunState = ArticleRunState;
