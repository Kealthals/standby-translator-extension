/** Shared word-cache classification and pagination logic. */
const WordCacheUtils = {
  isSingleWordText(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed || /[.!?。！？；;，,、\n\r]/.test(trimmed)) return false;
    if (/\s/.test(trimmed)) return trimmed.split(/\s+/).filter(Boolean).length === 1;
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(trimmed)) {
      return this.isSingleCjkWord(trimmed);
    }
    return /^[\p{L}\p{N}'-]+$/u.test(trimmed);
  },

  isSingleCjkWord(text) {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      try {
        return Array.from(new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text))
          .filter(segment => segment.isWordLike).length === 1;
      } catch (error) {
        console.warn('Intl.Segmenter word detection failed:', error);
      }
    }
    return Array.from(text).length <= 4;
  },

  matchesSourceLang(entry, sourceLang = 'auto') {
    const filter = String(sourceLang || 'auto');
    if (filter === 'auto') return true;
    return entry.sourceLang === filter;
  },

  listWordEntries(cache = {}, metadata = {}, page = 1, pageSize = 50, sourceLang = 'auto') {
    const safePageSize = Math.min(Math.max(parseInt(pageSize, 10) || 50, 1), 50);
    const safePage = Math.max(parseInt(page, 10) || 1, 1);
    const wordEntries = Object.entries(cache)
      .map(([key, entry]) => {
        const meta = metadata[key] || {};
        return {
          key, originalText: entry.originalText || meta.textPreview || '', translation: entry.translation || '',
          pronunciation: entry.pronunciation || '', partOfSpeech: entry.partOfSpeech || '',
          definition: entry.definition || '', example: entry.example || '', error: entry.error || '',
          modelName: entry.modelName || meta.modelName || '', isWord: entry.isWord ?? meta.isWord,
          sourceLang: entry.sourceLang || meta.sourceLang || '',
          targetLang: entry.targetLang || meta.targetLang || '',
          timestamp: meta.timestamp || 0, lastAccessed: meta.lastAccessed || meta.timestamp || 0,
          accessCount: meta.accessCount || 0
        };
      })
      .filter(entry => entry.isWord === true || (entry.isWord === undefined && this.isSingleWordText(entry.originalText)))
      .filter(entry => this.matchesSourceLang(entry, sourceLang))
      .sort((a, b) => b.lastAccessed - a.lastAccessed);
    const total = wordEntries.length;
    const totalPages = Math.max(Math.ceil(total / safePageSize), 1);
    const currentPage = Math.min(safePage, totalPages);
    const startIndex = (currentPage - 1) * safePageSize;
    return { entries: wordEntries.slice(startIndex, startIndex + safePageSize), page: currentPage, pageSize: safePageSize, total, totalPages };
  }
};

globalThis.WordCacheUtils = WordCacheUtils;
