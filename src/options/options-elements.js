const OptionsElements = {
  get(document) {
    return {
      // Connection
      endpointType: document.getElementById('endpoint-type'),
      inferenceEndpoint: document.getElementById('ollama-endpoint'),
      modelSelect: document.getElementById('model-select'),
      testConnection: document.getElementById('test-connection'),
      refreshModels: document.getElementById('refresh-models'),
      connectionStatus: document.getElementById('connection-status'),
      serverGuideCard: document.getElementById('server-guide-card'),
      serverGuideToggle: document.getElementById('server-guide-toggle'),
      serverGuideBadge: document.getElementById('server-guide-badge'),
      serverGuideBody: document.getElementById('server-guide-body'),
      serverDiagnosticSteps: document.getElementById('server-diagnostic-steps'),
      serverOriginCode: document.getElementById('server-origin-code'),
      serverOsTabs: document.getElementById('server-os-tabs'),
      serverCommandList: document.getElementById('server-command-list'),

      // Translation
      sourceLang: document.getElementById('source-lang'),
      targetLang: document.getElementById('target-lang'),
      swapLanguages: document.getElementById('swap-languages'),
      includePronunciation: document.getElementById('include-pronunciation'),
      includeExamples: document.getElementById('include-examples'),
      noThinking: document.getElementById('no-thinking'),
      autoTranslateOnDoubleClick: document.getElementById('auto-translate-on-double-click'),
      enableTTS: document.getElementById('enable-tts'),
      ttsSpeed: document.getElementById('tts-speed'),
      ttsSpeedValue: document.getElementById('tts-speed-value'),
      ttsVoiceName: document.getElementById('tts-voice-name'),
      autoReadOnTranslate: document.getElementById('auto-read-on-translate'),
      ttsAvailabilityStatus: document.getElementById('tts-availability-status'),

      // Translation test
      testTranslationText: document.getElementById('test-translation-text'),
      testTranslation: document.getElementById('test-translation'),
      retestTranslation: document.getElementById('retest-translation'),
      readTestText: document.getElementById('read-test-text'),
      clearTestResult: document.getElementById('clear-test-result'),
      testTranslationStatus: document.getElementById('test-translation-status'),
      testTranslationResult: document.getElementById('test-translation-result'),

      // Prompts
      wordSystemPrompt: document.getElementById('word-system-prompt'),
      wordUserPrompt: document.getElementById('word-user-prompt'),
      sentenceSystemPrompt: document.getElementById('sentence-system-prompt'),
      sentenceUserPrompt: document.getElementById('sentence-user-prompt'),
      resetPrompts: document.getElementById('reset-prompts'),

      // UI
      uiLanguageSelect: document.getElementById('ui-language-select'),
      uiLanguageCustomGroup: document.getElementById('ui-language-custom-group'),
      uiLanguageCustom: document.getElementById('ui-language-custom'),
      applyUiLanguage: document.getElementById('apply-ui-language'),
      regenerateUiLanguage: document.getElementById('regenerate-ui-language'),
      cancelUiLanguage: document.getElementById('cancel-ui-language'),
      uiLanguageStatus: document.getElementById('ui-language-status'),
      theme: document.getElementById('theme'),
      fontSize: document.getElementById('font-size'),
      popupPosition: document.getElementById('popup-position'),

      // Advanced
      requestTimeout: document.getElementById('request-timeout'),
      maxOutputTokens: document.getElementById('max-output-tokens'),
      retryAttempts: document.getElementById('retry-attempts'),
      temperature: document.getElementById('temperature'),
      topP: document.getElementById('top-p'),
      topK: document.getElementById('top-k'),

      // Cache
      cacheEntries: document.getElementById('cache-entries'),
      cacheAccesses: document.getElementById('cache-accesses'),
      cacheAvgAccesses: document.getElementById('cache-avg-accesses'),
      cacheSize: document.getElementById('cache-size'),
      cacheUtilization: document.getElementById('cache-utilization'),
      storageQuota: document.getElementById('storage-quota'),
      storageQuotaRow: document.getElementById('storage-quota-row'),
      refreshCacheStats: document.getElementById('refresh-cache-stats'),
      cleanupCache: document.getElementById('cleanup-cache'),
      clearCache: document.getElementById('clear-cache'),
      cacheStatus: document.getElementById('cache-status'),
      showWordCache: document.getElementById('show-word-cache'),
      exportWordCache: document.getElementById('export-word-cache'),
      exportWordCacheCsv: document.getElementById('export-word-cache-csv'),
      wordCachePanel: document.getElementById('word-cache-panel'),
      wordCacheSummary: document.getElementById('word-cache-summary'),
      wordCacheList: document.getElementById('word-cache-list'),
      wordCachePrev: document.getElementById('word-cache-prev'),
      wordCacheNext: document.getElementById('word-cache-next'),
      wordCachePage: document.getElementById('word-cache-page'),

      // Actions
      copyContactEmail: document.getElementById('copy-contact-email'),
      saveSettings: document.getElementById('save-settings'),
      resetAll: document.getElementById('reset-all'),
      saveStateTitle: document.getElementById('save-state-title'),
      saveStateDetail: document.getElementById('save-state-detail'),
      statusMessage: document.getElementById('status-message')
    };
  }
};

globalThis.OptionsElements = OptionsElements;
