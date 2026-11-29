/** Routes article chunks through plain-Markdown chat prompts and short-circuits pure code chunks. */
class ArticleChunkTranslationService {
  constructor(endpoint, model, endpointType = 'ollama', dependencies = {}) {
    this.endpoint = endpoint;
    this.model = model;
    this.endpointType = endpointType || 'ollama';
    this.ArticleInference = dependencies.ArticleInferenceService || globalThis.ArticleInferenceService;
    this.MarkdownBlocks = dependencies.ArticleMarkdownBlocks || globalThis.ArticleMarkdownBlocks;
  }

  static isTranslateGemmaModel(model) {
    const leaf = String(model || '').trim().toLowerCase().split('/').pop() || '';
    return /^translategemma(?:$|[-_:])/.test(leaf);
  }

  static isSupportedEndpointType(endpointType) {
    return ['ollama', 'llamacpp'].includes(String(endpointType || 'ollama'));
  }

  static strategy(model, endpointType = 'ollama') {
    const tr = (key, fallback) => (globalThis.UiI18n ? globalThis.UiI18n.t(key) : fallback);
    const compatible = this.isSupportedEndpointType(endpointType);
    if (this.isTranslateGemmaModel(model)) {
      return {
        type: 'translategemma',
        compatible,
        label: compatible
          ? tr('article.strategyTranslateGemma', 'TranslateGemma prompt · plain Markdown')
          : 'TranslateGemma prompt · unsupported endpoint'
      };
    }

    return {
      type: 'markdown',
      compatible,
      label: compatible
        ? tr('article.strategyMarkdown', 'Article prompt · plain Markdown')
        : 'Article prompt · unsupported endpoint'
    };
  }

  static fallbackIsCodeOnly(text = '') {
    const cleaned = String(text || '').replace(/\r\n?/g, '\n').replace(/^\n+|\s+$/g, '');
    if (!cleaned.trim()) return false;
    const lines = cleaned.split('\n');
    const open = lines[0].match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
    if (open && !(open[1][0] === '`' && open[2].includes('`'))) {
      const close = lines.at(-1).match(/^\s{0,3}(`{3,}|~{3,})\s*$/);
      if (lines.length >= 2 && close && close[1][0] === open[1][0] && close[1].length >= open[1].length) {
        const innerClosesEarly = lines.slice(1, -1).some(line => {
          const m = line.match(/^\s{0,3}(`{3,}|~{3,})\s*$/);
          return Boolean(m && m[1][0] === open[1][0] && m[1].length >= open[1].length);
        });
        if (!innerClosesEarly) return true;
      }
    }
    return lines.every(line => !line.trim() || /^(?: {4}|\t)/.test(line));
  }

  isCodeOnlyChunk(text = '') {
    if (this.MarkdownBlocks?.isCodeOnlyChunk) {
      return this.MarkdownBlocks.isCodeOnlyChunk(text);
    }
    return ArticleChunkTranslationService.fallbackIsCodeOnly(text);
  }

  async translate(text, options = {}) {
    const strategy = ArticleChunkTranslationService.strategy(this.model, this.endpointType);
    if (!strategy.compatible) {
      throw new Error('Article Translation requires a supported Ollama or llama.cpp endpoint.');
    }
    if (options.signal?.aborted) {
      throw new Error('Article translation cancelled.');
    }
    if (this.isCodeOnlyChunk(text)) {
      return String(text || '').replace(/\r\n?/g, '\n').replace(/^\n+|\s+$/g, '');
    }

    const service = new this.ArticleInference(this.endpoint, this.model, this.endpointType);
    return service.translate(text, {
      ...options,
      promptMode: strategy.type === 'translategemma' ? 'translategemma' : 'general'
    });
  }
}

globalThis.ArticleChunkTranslationService = ArticleChunkTranslationService;
