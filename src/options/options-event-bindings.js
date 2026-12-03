const OptionsEventBindings = {
  bind(elements, deps) {
    elements.testConnection.addEventListener('click', deps.testConnection);
    elements.refreshModels.addEventListener('click', deps.loadModels);
    elements.saveSettings.addEventListener('click', deps.saveSettings);
    elements.swapLanguages.addEventListener('click', deps.swapLanguages);
    elements.resetPrompts.addEventListener('click', deps.resetPrompts);
    elements.resetAll.addEventListener('click', deps.resetAll);

    elements.refreshCacheStats.addEventListener('click', deps.loadCacheStats);
    elements.clearCache.addEventListener('click', deps.clearCache);
    elements.cleanupCache.addEventListener('click', deps.cleanupCache);
    elements.showWordCache.addEventListener('click', () => deps.loadWordCachePage(1));
    elements.wordCachePrev.addEventListener('click', () => deps.loadWordCachePage(deps.getWordCachePage() - 1));
    elements.wordCacheNext.addEventListener('click', () => deps.loadWordCachePage(deps.getWordCachePage() + 1));
    elements.exportWordCache.addEventListener('click', deps.exportWordCacheMarkdown);
    elements.exportWordCacheCsv.addEventListener('click', deps.exportWordCacheCsv);

    elements.testTranslation.addEventListener('click', () => deps.runTranslationTest(false));
    elements.retestTranslation.addEventListener('click', () => deps.runTranslationTest(true));
    elements.readTestText.addEventListener('click', deps.readTestTextAloud);
    elements.clearTestResult.addEventListener('click', deps.clearTranslationTestResult);

    elements.endpointType.addEventListener('change', () => {
      deps.refreshModelOptionsFromCache();
      deps.handleEndpointConfigChange?.();
    });
    elements.inferenceEndpoint.addEventListener('change', () => {
      deps.refreshModelOptionsFromCache();
      deps.handleEndpointConfigChange?.();
    });
    elements.inferenceEndpoint.addEventListener('input', () => {
      deps.handleEndpointConfigChange?.();
    });
    elements.serverGuideToggle?.addEventListener('click', () => deps.toggleServerGuide?.());
    elements.enableTTS.addEventListener('change', deps.updateTtsControlsState);
    elements.ttsSpeed.addEventListener('input', deps.updateTtsSpeedValue);
    elements.ttsVoiceName.addEventListener('change', deps.updateTtsControlsState);
    elements.sourceLang.addEventListener('change', async () => {
      await deps.loadTtsVoiceOptions(elements.ttsVoiceName.value, elements.sourceLang.value);
      await deps.updateTtsControlsState();
      await deps.refreshWordCacheForSourceLang();
    });

    elements.uiLanguageSelect?.addEventListener('change', deps.handleUiLanguageSelectionChange);
    elements.applyUiLanguage?.addEventListener('click', () => deps.applyUiLanguage?.(false));
    elements.regenerateUiLanguage?.addEventListener('click', () => deps.applyUiLanguage?.(true));
    elements.cancelUiLanguage?.addEventListener('click', () => deps.cancelUiLanguage?.());
    elements.copyContactEmail?.addEventListener('click', () => deps.copyContactEmail?.());
    deps.window.addEventListener('hashchange', () => deps.handleHashNavigation?.());

    deps.document.querySelectorAll('input:not([data-ignore-dirty]), select:not([data-ignore-dirty]), textarea:not([data-ignore-dirty])').forEach(field => {
      field.addEventListener('input', deps.markDirty);
      field.addEventListener('change', deps.markDirty);
    });

    deps.window.addEventListener('beforeunload', (event) => {
      if (!deps.isDirty()) {
        return;
      }

      event.preventDefault();
      event.returnValue = '';
    });

    deps.bindNumericFields(elements);
  }
};

globalThis.OptionsEventBindings = OptionsEventBindings;
