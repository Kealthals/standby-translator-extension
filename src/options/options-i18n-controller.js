/** Options-page controller for LLM-generated cached Extension UI Language packs. */
const OptionsI18nController = {
  createActions(elements, deps) {
    const { catalog, i18n, localeService, documentRef, getConnectionConfig, onAfterTranslate } = deps;
    let busy = false;
    let activeAbortController = null;

    const setStatus = (message, type = '') => {
      if (!elements.uiLanguageStatus) return;
      elements.uiLanguageStatus.textContent = message;
      elements.uiLanguageStatus.className = type ? `status-${type}` : '';
    };

    const populateOptions = () => {
      if (!elements.uiLanguageSelect) return;
      elements.uiLanguageSelect.innerHTML = catalog.LOCALES
        .map(item => `<option value="${item.code}">${item.label}</option>`)
        .join('');
    };

    const syncControls = () => {
      if (!elements.uiLanguageSelect) return;
      const selection = elements.uiLanguageSelect.value || 'en';
      if (elements.uiLanguageCustomGroup) {
        elements.uiLanguageCustomGroup.hidden = selection !== 'custom';
      }
      if (elements.applyUiLanguage) elements.applyUiLanguage.disabled = busy;
      if (elements.regenerateUiLanguage) {
        elements.regenerateUiLanguage.disabled = busy || selection === 'en';
      }
      if (elements.cancelUiLanguage) {
        elements.cancelUiLanguage.hidden = !busy;
        elements.cancelUiLanguage.disabled = !busy;
      }
    };

    const renderSavedStateStatus = (localeState) => {
      if (!localeState || localeState.activeLocale === 'en') {
        setStatus(i18n.t('options.uiStatusEnglish'), '');
        return;
      }
      const pack = localeState.packs?.[localeState.activeLocale];
      const count = Object.keys(pack?.entries || {}).length;
      setStatus(i18n.t('options.uiStatusCached', {
        language: pack?.targetName || localeState.activeLocale,
        count,
        model: pack?.modelName || '-'
      }), 'success');
    };

    const refreshDocument = () => {
      i18n.translateDocument(documentRef);
      onAfterTranslate?.();
    };

    const load = async () => {
      populateOptions();
      const state = await localeService.init(i18n, documentRef);
      if (elements.uiLanguageSelect) {
        const known = catalog.findPreset(state.localeSelection);
        elements.uiLanguageSelect.value = known ? state.localeSelection : 'en';
      }
      if (elements.uiLanguageCustom) {
        elements.uiLanguageCustom.value = state.customLanguage || '';
      }
      syncControls();
      refreshDocument();
      renderSavedStateStatus(state);
      localeService.onChanged((nextState) => {
        if (busy) return;
        localeService.applyStateToI18n(nextState, i18n);
        refreshDocument();
        renderSavedStateStatus(nextState);
      });
    };

    const applyLanguage = async (forceRegenerate = false) => {
      if (busy || !elements.uiLanguageSelect) return false;
      const localeSelection = elements.uiLanguageSelect.value || 'en';
      const customLanguage = elements.uiLanguageCustom?.value?.trim() || '';
      if (localeSelection === 'custom' && !customLanguage) {
        setStatus('Enter a target language name first.', 'error');
        elements.uiLanguageCustom?.focus?.();
        return false;
      }

      const conn = getConnectionConfig();
      activeAbortController = new AbortController();
      busy = true;
      syncControls();
      try {
        const summary = await localeService.applyOrGenerate({
          localeSelection,
          customLanguage,
          endpoint: conn.endpoint,
          model: conn.model,
          endpointType: conn.endpointType,
          noThinking: conn.noThinking,
          forceRegenerate,
          signal: activeAbortController.signal,
          onProgress: ({ completedBatches, totalBatches, targetName, model }) => {
            setStatus(i18n.t('options.uiStatusGenerating', {
              language: targetName,
              model,
              done: completedBatches + 1,
              total: totalBatches
            }), 'info');
          }
        });
        refreshDocument();
        if (summary.localeKey === 'en') {
          setStatus(i18n.t('options.uiStatusEnglish'), 'success');
        } else {
          setStatus(i18n.t('options.uiStatusReady', {
            language: summary.targetName,
            count: summary.totalStrings
          }), 'success');
        }
        return true;
      } catch (error) {
        setStatus(error?.message || String(error), 'error');
        return false;
      } finally {
        activeAbortController = null;
        busy = false;
        syncControls();
      }
    };

    const cancelGeneration = () => {
      activeAbortController?.abort();
    };

    return {
      load,
      syncControls,
      applyLanguage,
      cancelGeneration
    };
  }
};

globalThis.OptionsI18nController = OptionsI18nController;
