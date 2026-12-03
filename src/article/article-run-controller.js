/** Orchestrates progressive Article Translation runs, settings sync, model loading, and Markdown export. */
const ArticleRunController = {
  create(elements, state, deps) {
    const { storageManager, settingsUtils, createInferenceService, createChunkService, clipboard,
      view, markdownRenderer, utils, runState, documentRef, createBlob, createObjectUrl,
      createLink, revokeObjectUrl, now, escapeHtml } = deps;

    const showStatus = (message, type) => view.setStatus(elements.status, message, type);
    const clearStatus = () => view.setStatus(elements.status);
    const tr = (key, params, fallback) => (globalThis.UiI18n ? globalThis.UiI18n.t(key, params) : fallback);

    const currentInputs = () => ({
      sourceText: elements.source.value, model: elements.model.value,
      sourceLang: elements.sourceLanguage.value, targetLang: elements.targetLanguage.value
    });

    const currentStrategy = () => createChunkService.strategy(elements.model.value, state.settings?.endpointType || 'ollama');

    const syncActionButtons = () => {
      const actions = runState.actionState(state, currentInputs(), currentStrategy().compatible);
      view.applyControlsState(elements, actions, state.running, Boolean(elements.source.value.trim()));
    };

    const updateStrategySummary = () => {
      if (!state.settings) return;
      view.updateStrategy(elements.promptStrategy, elements.translate, currentStrategy(), state.running, Boolean(elements.source.value.trim()));
      syncActionButtons();
    };

    const updateExportState = () => {
      const hasOutput = Boolean(utils.completedText(state.translations, state.chunkMeta));
      const matches = !state.signature || runState.matchesSignature(state.signature, currentInputs());
      view.setExportDisabled(elements, !hasOutput || !matches);
    };

    const markResultsStale = () => {
      syncActionButtons();
      if (!state.running && state.translations.some(Boolean) && !runState.matchesSignature(state.signature, currentInputs())) {
        showStatus(tr('article.staleBanner', {}, 'Translation settings or source text changed. Start again to update the result.'), 'notice');
        view.setExportDisabled(elements, true);
      }
    };

    const updateSourceSummary = () => {
      const chunks = utils.splitArticle(elements.source.value);
      const chars = elements.source.value.length;
      elements.sourceSummary.textContent = chunks.length === 1
        ? tr('article.sourceSummaryOne', { chars, chunks: 1 }, `${chars} characters · 1 chunk`)
        : tr('article.sourceSummaryMany', { chars, chunks: chunks.length }, `${chars} characters · ${chunks.length} chunks`);
    };

    const saveArticleModel = async () => {
      if (!elements.model.value || state.settings.articleModel === elements.model.value) return;
      state.settings.articleModel = elements.model.value;
      await storageManager.saveSetting('articleModel', elements.model.value);
    };

    const saveArticleLanguages = async () => {
      const articleSourceLang = elements.sourceLanguage.value;
      const articleTargetLang = elements.targetLanguage.value;
      if (!articleSourceLang || !articleTargetLang) return;
      Object.assign(state.settings, { articleSourceLang, articleTargetLang });
      await storageManager.saveSettings({ articleSourceLang, articleTargetLang });
    };

    const applySettings = (settings, { applyLanguages = false } = {}) => {
      view.applyAppearance(documentRef.documentElement, elements.app, settings);
      if (applyLanguages) {
        const pair = runState.resolveInitialLanguages(settings, utils.LANGUAGES);
        elements.sourceLanguage.value = pair.sourceLang;
        elements.targetLanguage.value = pair.targetLang;
      }
      const endpoint = settingsUtils.getInferenceEndpoint(settings);
      elements.endpointSummary.textContent = settings.endpointType === 'llamacpp'
        ? tr('article.endpointLlamaCpp', { endpoint }, `llama.cpp endpoint: ${endpoint}`)
        : tr('article.endpointOllama', { endpoint }, `Ollama endpoint: ${endpoint}`);
      updateStrategySummary();
    };

    const refreshModels = async ({ quiet = false } = {}) => {
      const endpoint = settingsUtils.getInferenceEndpoint(state.settings);
      const endpointType = state.settings.endpointType || 'ollama';
      const currentModel = elements.model.value || state.settings.articleModel || 'translategemma:latest';
      view.setModelOptions(elements.model, [], currentModel, escapeHtml);
      elements.refreshModels.disabled = true;
      try {
        const names = utils.sortModels(await createInferenceService(endpoint, currentModel, endpointType).listModels());
        const selected = utils.chooseModel(names, state.settings.articleModel, settingsUtils.getInferenceModel(state.settings));
        view.setModelOptions(elements.model, names, selected, escapeHtml);
        await saveArticleModel();
        if (!quiet) showStatus(tr('article.foundModels', { count: names.length }, `Found ${names.length} local model${names.length === 1 ? '' : 's'}.`), 'success');
      } catch {
        view.setModelOptions(elements.model, [], currentModel, escapeHtml);
        const server = endpointType === 'llamacpp' ? 'llama-server' : 'Ollama';
        showStatus(tr('article.loadModelsError', { server }, `Could not load ${server} models. Start the local server, then refresh.`), 'error');
      } finally {
        elements.refreshModels.disabled = false;
        updateStrategySummary();
      }
    };

    const handleExternalSettingsChange = async (nextSettings) => {
      const endpointChanged = runState.didEndpointChange(state.settings || {}, nextSettings);
      state.settings = nextSettings;
      applySettings(nextSettings);
      if (endpointChanged && !state.running) await refreshModels({ quiet: true });
    };

    const setRunning = (running) => { state.running = running; syncActionButtons(); };

    const renderCompletedChunk = (index) => {
      view.renderCompleted(
        elements.output, index, state.translations[index], state.viewMode, documentRef, markdownRenderer,
        { onRetranslate: retranslateChunk, running: state.running, totalChunks: state.chunks.length }
      );
    };

    const validateBeforeRun = () => {
      if (!elements.source.value.trim()) return false;
      if (elements.sourceLanguage.value === elements.targetLanguage.value) {
        showStatus(tr('article.sameLangError', {}, 'Choose different source and target languages.'), 'error');
        return false;
      }
      if (!currentStrategy().compatible) {
        showStatus('Article Translation requires a supported Ollama or llama.cpp endpoint.', 'error');
        return false;
      }
      return true;
    };

    const translateFrom = async (startIndex, runId, { singleOnly = false } = {}) => {
      const service = createChunkService.instance(
        settingsUtils.getInferenceEndpoint(state.settings), elements.model.value, state.settings.endpointType || 'ollama'
      );
      const queue = runState.pendingIndices(state.translations, state.chunks.length, startIndex, singleOnly);
      const total = state.chunks.length;

      for (const index of queue) {
        if (runId !== state.runId) return;
        state.activeIndex = index;
        view.markChunk(elements.output, index, 'active', tr('article.translatingChunk', { current: index + 1, total }, `Translating chunk ${index + 1} of ${total}…`));
        elements.progress.textContent = tr('article.progressActive', { current: index + 1, total }, `Translating ${index + 1} of ${total}`);
        state.controller = new AbortController();
        try {
          const translation = await service.translate(state.chunks[index], {
            sourceLang: elements.sourceLanguage.value, targetLang: elements.targetLanguage.value,
            sourceLanguageName: utils.languageName(elements.sourceLanguage.value),
            targetLanguageName: utils.languageName(elements.targetLanguage.value),
            noThinking: state.settings.noThinking, maxOutputTokens: state.settings.maxOutputTokens,
            temperature: state.settings.temperature, topP: state.settings.topP, topK: state.settings.topK,
            timeout: Math.max(120000, Number(state.settings.requestTimeout) || 0), signal: state.controller.signal,
            onProgress: partial => view.renderStreaming(
              elements.output,
              index,
              tr('article.streamingChunk', { current: index + 1, total }, `Streaming chunk ${index + 1} of ${total}…`),
              partial,
              documentRef,
              { mode: state.viewMode, markdownRenderer }
            )
          });
          if (runId !== state.runId) return;
          state.translations[index] = translation;
          state.hasCopied = false;
          state.activeIndex = -1;
          renderCompletedChunk(index);
          updateExportState();
        } catch (error) {
          if (runId !== state.runId) return;
          state.activeIndex = -1;
          view.markFailed(elements.output, index, escapeHtml(error.message || String(error)), retryChunk);
          setRunning(false);
          elements.progress.textContent = tr('article.progressPaused', { current: index + 1, total }, `Paused at chunk ${index + 1} of ${total}`);
          showStatus(tr('article.pausedBanner', {}, 'Translation paused. Retry the failed chunk or click Resume to continue.'), 'error');
          return;
        }
      }

      if (runId !== state.runId) return;
      state.activeIndex = -1;
      setRunning(false);
      const completed = runState.completedCount(state.translations);
      elements.progress.textContent = tr('article.progressComplete', { completed, total }, `${completed} of ${total} chunks completed`);
      elements.copy.textContent = completed === total
        ? tr('article.copyTranslation', {}, 'Copy translation')
        : tr('article.copyCompleted', {}, 'Copy completed');
      showStatus(
        completed === total
          ? tr('article.completedBanner', {}, 'Article translation completed.')
          : tr('article.retranslatedBanner', { completed, total }, `Chunk retranslated (${completed} of ${total} completed).`),
        'success'
      );
    };

    const startTranslation = async () => {
      if (!validateBeforeRun()) return;
      state.runId += 1;
      state.hasCopied = false;
      state.signature = runState.createSignature(currentInputs());
      state.sourceSnapshot = state.signature.sourceText;
      state.chunkMeta = utils.splitArticleChunks(state.sourceSnapshot);
      state.chunks = state.chunkMeta.map(chunk => chunk.text);
      state.translations = Array(state.chunks.length).fill('');
      view.renderPlaceholders(elements.output, state.chunks);
      elements.progress.textContent = tr('article.progressComplete', { completed: 0, total: state.chunks.length }, `0 of ${state.chunks.length} chunks completed`);
      view.setExportDisabled(elements, true);
      setRunning(true);
      clearStatus();
      await saveArticleModel();
      await saveArticleLanguages();
      await translateFrom(0, state.runId);
    };

    const resumeTranslation = async () => {
      if (!runState.canResume(state, currentInputs()) || !validateBeforeRun()) return;
      const nextIdx = runState.firstIncompleteIndex(state.translations, state.chunks.length);
      if (nextIdx < 0) return;
      state.runId += 1;
      clearStatus();
      setRunning(true);
      await translateFrom(nextIdx, state.runId);
    };

    async function retranslateChunk(index) {
      if (state.running) return;
      if (!runState.matchesSignature(state.signature, currentInputs())) { markResultsStale(); return; }
      state.runId += 1;
      state.hasCopied = false;
      state.translations[index] = '';
      updateExportState();
      clearStatus();
      setRunning(true);
      await translateFrom(index, state.runId, { singleOnly: true });
    }

    async function retryChunk(index) { state.runId += 1; clearStatus(); setRunning(true); await translateFrom(index, state.runId); }

    const stopTranslation = () => {
      state.runId += 1;
      state.controller?.abort();
      state.controller = null;
      const total = state.chunks.length;
      if (state.activeIndex >= 0 && !state.translations[state.activeIndex]) {
        const cur = state.activeIndex + 1;
        view.markChunk(elements.output, state.activeIndex, 'waiting', tr('article.chunkStopped', { current: cur }, `Stopped · chunk ${cur} not completed`));
      }
      state.activeIndex = -1;
      setRunning(false);
      const completed = runState.completedCount(state.translations);
      elements.progress.textContent = tr('article.progressStopped', { completed, total }, `Stopped · ${completed} of ${total} chunks completed`);
      showStatus(tr('article.stoppedBanner', {}, 'Translation stopped. Click Resume to continue or Restart article to start over.'), 'notice');
    };

    const setViewMode = (mode) => {
      state.viewMode = mode === 'markdown' ? 'markdown' : 'rendered';
      view.updateModeButtons(elements.renderedView, elements.markdownView, state.viewMode);
      state.translations.forEach((translation, index) => { if (translation) renderCompletedChunk(index); });
    };

    const setLayoutMode = (mode) => {
      state.layoutMode = mode === 'full' ? 'full' : 'split';
      view.updateLayoutMode?.(elements.workspace, elements.layoutToggle, state.layoutMode);
    };
    const toggleLayoutMode = () => setLayoutMode(state.layoutMode === 'full' ? 'split' : 'full');

    const copyCompleted = async () => {
      const text = utils.completedText(state.translations, state.chunkMeta);
      if (!text) return;
      await clipboard.copyTranslationText(text, elements.copy);
      state.hasCopied = true;
    };

    const downloadCompleted = () => {
      const text = utils.completedText(state.translations, state.chunkMeta);
      if (!text) return false;
      const filename = runState.markdownFilename({ sourceLang: elements.sourceLanguage.value, targetLang: elements.targetLanguage.value, now: now() });
      runState.triggerDownload({ text, filename, createBlob, createObjectUrl, createLink, revokeObjectUrl });
      state.hasCopied = true;
      showStatus(tr('article.downloadedBanner', { filename }, `Downloaded ${filename}.`), 'success');
      return true;
    };

    const clearWorkspace = () => {
      state.runId += 1;
      Object.assign(state, { chunks: [], chunkMeta: [], translations: [], signature: null, hasCopied: false, sourceSnapshot: '' });
      setLayoutMode('split');
      view.resetWorkspace(elements);
      clearStatus(); handleSourceInput(); elements.source.focus();
    };

    const handleSourceInput = () => {
      updateSourceSummary();
      if (state.translations.some(Boolean) && !runState.matchesSignature(state.signature, currentInputs())) markResultsStale();
      else { updateExportState(); syncActionButtons(); }
    };

    const handleLanguageChange = async () => { await saveArticleLanguages(); markResultsStale(); };
    const handleModelChange = async () => { await saveArticleModel(); updateStrategySummary(); markResultsStale(); };

    const swapLanguages = async () => {
      [elements.sourceLanguage.value, elements.targetLanguage.value] = [elements.targetLanguage.value, elements.sourceLanguage.value];
      await saveArticleLanguages();
      markResultsStale();
    };

    const handleBeforeUnload = (event) => {
      if (runState.shouldWarnBeforeUnload(state)) { event.preventDefault(); event.returnValue = ''; }
    };

    const refreshUiLocale = () => {
      if (globalThis.UiI18n) globalThis.UiI18n.translateDocument(documentRef);
      if (state.settings) applySettings(state.settings);
      view.updateLayoutMode?.(elements.workspace, elements.layoutToggle, state.layoutMode);
      updateSourceSummary();
      state.translations.forEach((translation, idx) => { if (translation) renderCompletedChunk(idx); });
    };

    const initialize = async () => {
      view.populateLanguages(elements.sourceLanguage, elements.targetLanguage, utils.LANGUAGES);
      view.updateLayoutMode?.(elements.workspace, elements.layoutToggle, state.layoutMode);
      state.settings = await storageManager.getSettings();
      applySettings(state.settings, { applyLanguages: true });
      storageManager.onSettingsChanged(handleExternalSettingsChange);
      await refreshModels({ quiet: true });
      updateSourceSummary();
      syncActionButtons();
      elements.source.focus();
    };

    return {
      initialize, refreshUiLocale, refreshModels, startTranslation, resumeTranslation, retranslateChunk, retryChunk,
      stopTranslation, setViewMode, setLayoutMode, toggleLayoutMode, copyCompleted, downloadCompleted, clearWorkspace,
      handleSourceInput, handleLanguageChange, handleModelChange, swapLanguages, handleBeforeUnload
    };
  }
};

globalThis.ArticleRunController = ArticleRunController;
