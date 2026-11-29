/** Pure model-list and TTS-voice helpers for the options page. */
const OptionsModelsTts = {
  getModelListCacheKey(endpointType = 'ollama', endpoint = '') {
    return `${endpointType || 'ollama'}|${String(endpoint || '').trim().replace(/\/+$/, '')}`;
  },

  getCachedModelNames(modelLists = {}, endpointType = 'ollama', endpoint = '') {
    const cached = modelLists[this.getModelListCacheKey(endpointType, endpoint)];
    const models = Array.isArray(cached) ? cached : cached?.models;
    return Array.isArray(models) ? models : [];
  },

  normalizeModelNames(modelNames = []) {
    return Array.from(new Set((modelNames || []).map(model => String(model || '').trim()).filter(Boolean)));
  },

  modelOptions(modelNames, selectedModel = '') {
    const models = this.normalizeModelNames(modelNames);
    const selected = String(selectedModel || '').trim();
    if (selected && !models.includes(selected)) models.unshift(selected);
    return { models, selected: selected || models[0] || '' };
  },

  sortTtsVoices(voices = [], sourceLang = '') {
    const language = String(sourceLang || '').toLowerCase();
    return [...voices].sort((a, b) => {
      const aMatches = this.voiceMatchesLanguage(a, language);
      const bMatches = this.voiceMatchesLanguage(b, language);
      if (aMatches !== bMatches) return aMatches ? -1 : 1;
      return String(a.voiceName || '').localeCompare(String(b.voiceName || ''));
    });
  },

  voiceMatchesLanguage(voice = {}, language = '') {
    const normalizedLanguage = String(language || '').toLowerCase();
    return Boolean(normalizedLanguage && normalizedLanguage !== 'auto' && String(voice.lang || '').toLowerCase().startsWith(normalizedLanguage));
  }
};

globalThis.OptionsModelsTts = OptionsModelsTts;
