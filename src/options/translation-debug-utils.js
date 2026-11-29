/** Pure request and result shaping for the options-page translation debug tool. */
const TranslationDebugUtils = {
  buildRequest(text, settings, forceRefresh = false) {
    return {
      type: 'TEST_TRANSLATION',
      text: String(text || '').trim(),
      settings,
      forceRefresh: Boolean(forceRefresh),
      bypassCache: Boolean(forceRefresh)
    };
  },

  normalizeResult(response = {}) {
    const data = response.data || {};
    const debug = response.debug || {};
    return {
      model: debug.model || '-',
      endpointType: debug.endpointType || 'ollama',
      endpoint: debug.endpoint || '-',
      type: debug.isWord ? 'Word' : 'Sentence',
      source: debug.fromCache ? 'Cache' : 'Live',
      bypassCache: debug.forceRefresh ? 'Yes' : 'No',
      durationMs: debug.durationMs || 0,
      translation: data.translation || '(empty)',
      baseForm: data.baseForm || '-',
      pronunciation: data.pronunciation || '-',
      partOfSpeech: data.partOfSpeech || '-',
      definition: data.definition || '-',
      example: data.example || '-',
      parseWarning: data.error || ''
    };
  }
};

globalThis.TranslationDebugUtils = TranslationDebugUtils;
