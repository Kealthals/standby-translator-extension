/** Pure helpers for progressive article translation, quota-aware chunk packing, and copy merging. */
const ArticleTranslationUtils = {
  MAX_CHUNK_CHARACTERS: 1800,
  MIN_STRUCTURED_SLICE_RATIO: 0.6,

  LANGUAGES: {
    en: 'English',
    zh: 'Chinese',
    es: 'Spanish',
    fr: 'French',
    de: 'German',
    ja: 'Japanese',
    ko: 'Korean',
    ru: 'Russian',
    ar: 'Arabic',
    pt: 'Portuguese',
    it: 'Italian'
  },

  languageName(code) {
    return this.LANGUAGES[String(code || '').trim()] || '';
  },

  normalizeModelNames(models = []) {
    return Array.from(new Set(models
      .map(model => String(model?.name || model || '').trim())
      .filter(Boolean)));
  },

  chooseModel(models = [], savedModel = '', fallbackModel = '') {
    const names = this.normalizeModelNames(models);
    const saved = String(savedModel || '').trim();
    if (saved && names.includes(saved)) return saved;

    const translateGemma = names.find(name => name.toLowerCase().includes('translategemma'));
    if (translateGemma) return translateGemma;
    if (saved) return saved;

    const fallback = String(fallbackModel || '').trim();
    return fallback || names[0] || 'translategemma:latest';
  },

  sortModels(models = []) {
    return this.normalizeModelNames(models).sort(
      (a, b) => Number(!a.toLowerCase().includes('translategemma')) - Number(!b.toLowerCase().includes('translategemma')) || a.localeCompare(b)
    );
  },

  blocksApi() {
    return globalThis.ArticleMarkdownBlocks;
  },

  splitterApi() {
    return globalThis.ArticleChunkSplitter;
  },

  splitArticleChunks(text, maxCharacters = this.MAX_CHUNK_CHARACTERS) {
    const limit = Math.max(200, Math.trunc(Number(maxCharacters)) || this.MAX_CHUNK_CHARACTERS);
    const normalized = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!normalized) return [];

    const minStructuredSlice = Math.floor(limit * this.MIN_STRUCTURED_SLICE_RATIO);
    const blocks = this.blocksApi().parseBlocks(normalized);
    const splitter = this.splitterApi();
    const chunks = [];
    let current = '';
    let currentContinuation = false;
    let pendingHeading = '';

    const flushCurrent = () => {
      if (current) chunks.push({ text: current, tableContinuation: currentContinuation });
      current = '';
      currentContinuation = false;
    };

    for (const block of blocks) {
      if (block.type === 'heading' && (!pendingHeading || `${pendingHeading}\n\n${block.text}`.length <= Math.floor(limit * 0.35))) {
        pendingHeading = pendingHeading ? `${pendingHeading}\n\n${block.text}` : block.text;
        continue;
      }

      if (block.type === 'code' && block.text.length > limit) {
        if (pendingHeading) {
          const headingCandidate = current ? `${current}\n\n${pendingHeading}` : pendingHeading;
          if (current && headingCandidate.length > limit) flushCurrent();
          current = current ? `${current}\n\n${pendingHeading}` : pendingHeading;
          pendingHeading = '';
        }
        flushCurrent();
        chunks.push({ text: block.text, tableContinuation: false });
        continue;
      }

      const withHeading = pendingHeading ? `${pendingHeading}\n\n${block.text}` : block.text;
      if (block.type === 'code' || withHeading.length <= limit) {
        pendingHeading = '';
        const candidate = current ? `${current}\n\n${withHeading}` : withHeading;
        if (current && candidate.length > limit) flushCurrent();
        current = current ? `${current}\n\n${withHeading}` : withHeading;
        continue;
      }

      const prefixWithCurrent = [current, pendingHeading].filter(Boolean).join('\n\n');
      const remainingWithCurrent = prefixWithCurrent ? limit - prefixWithCurrent.length - 2 : limit;
      if (current && remainingWithCurrent < minStructuredSlice) {
        flushCurrent();
      }

      const activePrefix = [current, pendingHeading].filter(Boolean).join('\n\n');
      const firstBudget = activePrefix ? Math.max(200, limit - activePrefix.length - 2) : limit;
      let slices = splitter.splitBlockByType(block, firstBudget, limit);

      if (activePrefix && `${activePrefix}\n\n${slices[0].text}`.length > limit) {
        if (current) {
          flushCurrent();
          const headingBudget = pendingHeading ? Math.max(200, limit - pendingHeading.length - 2) : limit;
          slices = splitter.splitBlockByType(block, headingBudget, limit);
        }
        if (pendingHeading && `${pendingHeading}\n\n${slices[0].text}`.length > limit) {
          chunks.push({ text: pendingHeading, tableContinuation: false });
          pendingHeading = '';
          slices = splitter.splitBlockByType(block, limit, limit);
        }
      }

      const finalPrefix = [current, pendingHeading].filter(Boolean).join('\n\n');
      pendingHeading = '';
      slices[0] = {
        text: finalPrefix ? `${finalPrefix}\n\n${slices[0].text}` : slices[0].text,
        tableContinuation: current ? currentContinuation : slices[0].tableContinuation
      };

      for (let i = 0; i < slices.length - 1; i += 1) chunks.push(slices[i]);
      const lastSlice = slices.at(-1);
      current = lastSlice.text;
      currentContinuation = lastSlice.tableContinuation;
    }

    if (pendingHeading) {
      const candidate = current ? `${current}\n\n${pendingHeading}` : pendingHeading;
      if (current && candidate.length > limit) flushCurrent();
      current = current ? `${current}\n\n${pendingHeading}` : pendingHeading;
    }
    flushCurrent();
    return chunks;
  },

  splitArticle(text, maxCharacters = this.MAX_CHUNK_CHARACTERS) {
    return this.splitArticleChunks(text, maxCharacters).map(chunk => chunk.text);
  },

  markdownBlocks(text) {
    return this.blocksApi().parseBlocks(text).map(block => block.text);
  },

  isFencedBlock(block) {
    return this.blocksApi().isFencedBlock(block);
  },

  isFenceClose(line, marker) {
    return this.blocksApi().isFenceClose(line, marker);
  },

  splitOversizedBlock(block, limit) {
    return this.splitterApi().splitOversizedBlock(block, limit);
  },

  findBreakPosition(text, limit) {
    return this.splitterApi().findBreakPosition(text, limit);
  },

  endsWithTableRow(text = '') {
    const b = this.blocksApi();
    const lastLine = String(text || '').trimEnd().split('\n').at(-1) || '';
    return b.hasUnescapedPipe(lastLine) && !b.isTableDelimiterLine(lastLine);
  },

  stripLeadingTableHeader(text = '') {
    const b = this.blocksApi();
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    if (lines.length < 3 || !b.isTableStart(lines, 0) || !b.hasUnescapedPipe(lines[2])) {
      return null;
    }
    return lines.slice(2).join('\n');
  },

  completedText(translations = [], chunks = []) {
    const merged = [];
    let lastIncludedIndex = -2;

    translations.forEach((value, index) => {
      const trimmed = String(value || '').trim();
      if (!trimmed) return;

      if (chunks[index]?.tableContinuation &&
          lastIncludedIndex === index - 1 &&
          merged.length > 0 &&
          this.endsWithTableRow(merged.at(-1))) {
        const bodyRows = this.stripLeadingTableHeader(trimmed);
        if (bodyRows) {
          merged[merged.length - 1] = `${merged.at(-1)}\n${bodyRows}`;
          lastIncludedIndex = index;
          return;
        }
      }

      merged.push(trimmed);
      lastIncludedIndex = index;
    });

    return merged.join('\n\n');
  }
};

globalThis.ArticleTranslationUtils = ArticleTranslationUtils;
