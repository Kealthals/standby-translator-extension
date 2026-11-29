/** Pure helpers for translation cache keys, metadata, and derived views. */
const CacheEntryUtils = {
  simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (((hash << 5) - hash) + char) | 0;
    }
    return Math.abs(hash).toString(36);
  },

  generateCacheKey(text, options = {}) {
    const normalizedText = String(text ?? '').trim();
    const {
      sourceLang = 'auto',
      targetLang = 'en',
      isWord = false
    } = options;

    return CacheEntryUtils.simpleHash(JSON.stringify({
      text: normalizedText,
      sourceLang,
      targetLang,
      isWord
    }));
  },

  buildGenerationMetadata(options = {}) {
    return {
      endpointType: options.endpointType || 'ollama',
      modelName: options.modelName || '',
      noThinking: Boolean(options.noThinking),
      maxOutputTokens: options.isWord ? 200 : (options.maxOutputTokens || 2048),
      temperature: options.temperature,
      topP: options.topP,
      topK: options.topK,
      systemPromptHash: CacheEntryUtils.simpleHash(options.systemPrompt || ''),
      userPromptHash: CacheEntryUtils.simpleHash(options.userPromptTemplate || '')
    };
  },

  isQuotaError(error) {
    const message = String(error?.message || '').toLowerCase();
    const name = String(error?.name || '');
    return Boolean(error) && (
      name === 'QuotaExceededError' ||
      message.includes('quota_exceeded') ||
      message.includes('quota')
    );
  },

  buildStoredEntry(text, translationData, options = {}) {
    const normalizedText = String(text ?? '');

    return {
      ...translationData,
      originalText: normalizedText,
      isWord: Boolean(options.isWord),
      sourceLang: options.sourceLang || '',
      targetLang: options.targetLang || '',
      modelName: options.modelName || '',
      generationSettings: CacheEntryUtils.buildGenerationMetadata(options)
    };
  },

  buildMetadata(text, options = {}, now = Date.now()) {
    const value = String(text ?? '');
    return {
      timestamp: now,
      lastAccessed: now,
      accessCount: 1,
      textPreview: value.substring(0, 100),
      isWord: Boolean(options.isWord),
      sourceLang: options.sourceLang || '',
      targetLang: options.targetLang || '',
      modelName: options.modelName || '',
      generationSettings: CacheEntryUtils.buildGenerationMetadata(options)
    };
  },

  touchMetadata(metadataEntry = {}, now = Date.now()) {
    return {
      ...metadataEntry,
      lastAccessed: now,
      accessCount: (metadataEntry.accessCount || 0) + 1
    };
  },

  stats(cache = {}, metadata = {}, maxCacheSize = 1000, quotaInfo = null) {
    const entries = Object.keys(cache).length;
    const values = Object.values(metadata);
    const totalAccesses = values.reduce((sum, m) => sum + (m.accessCount || 0), 0);
    const oldestEntry = values.reduce((oldest, m) => (!oldest || m.timestamp < oldest) ? m.timestamp : oldest, null);
    const newestEntry = values.reduce((newest, m) => (!newest || m.timestamp > newest) ? m.timestamp : newest, null);
    const estimatedSize = JSON.stringify(cache).length + JSON.stringify(metadata).length;

    return {
      entries,
      totalAccesses,
      averageAccesses: entries > 0 ? (totalAccesses / entries).toFixed(2) : '0.00',
      oldestEntry: oldestEntry ? new Date(oldestEntry).toISOString() : null,
      newestEntry: newestEntry ? new Date(newestEntry).toISOString() : null,
      estimatedSizeKB: (estimatedSize / 1024).toFixed(2),
      maxCacheSize,
      utilizationPercent: ((entries / maxCacheSize) * 100).toFixed(1),
      quotaInfo
    };
  },

  async estimateQuota(storageApi) {
    try {
      const storageEstimate = await storageApi?.estimate();
      if (!storageEstimate) return null;
      return {
        usedBytes: storageEstimate.usage || 0,
        quotaBytes: storageEstimate.quota || 0,
        percentUsed: storageEstimate.quota
          ? ((storageEstimate.usage / storageEstimate.quota) * 100).toFixed(2)
          : 0
      };
    } catch (error) {
      return null;
    }
  },

  listEntries(metadata = {}, limit = 50) {
    const formatIso = (value) => {
      const date = new Date(value);
      return Number.isFinite(date.valueOf()) ? date.toISOString() : null;
    };

    return Object.entries(metadata)
      .map(([key, meta]) => ({
        key,
        textPreview: meta.textPreview || 'N/A',
        timestamp: formatIso(meta.timestamp),
        lastAccessed: formatIso(meta.lastAccessed),
        accessCount: meta.accessCount || 0
      }))
      .sort((a, b) => b.accessCount - a.accessCount)
      .slice(0, limit);
  },

  expiredKeys(metadata = {}, expiryMs, currentTime = Date.now()) {
    return Object.entries(metadata)
      .filter(([, meta]) => currentTime - meta.timestamp > expiryMs)
      .map(([key]) => key);
  },

  removeKeys(cache, metadata, keys) {
    keys.forEach(key => {
      delete cache[key];
      delete metadata[key];
    });
  },

  oldestKeys(metadata = {}, evictionRate = 0.1) {
    const entries = Object.entries(metadata).sort((a, b) => (a[1].lastAccessed || 0) - (b[1].lastAccessed || 0));
    const numToRemove = Math.max(1, Math.floor(entries.length * evictionRate));
    return entries.slice(0, numToRemove).map(e => e[0]);
  }
};

globalThis.CacheEntryUtils = CacheEntryUtils;
