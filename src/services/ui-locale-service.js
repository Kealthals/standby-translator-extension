/** Manages cached UI language packs in chrome.storage.local and generates missing/changed keys via the local LLM. */
const UiLocaleService = {
  STORAGE_KEY: 'ui_locale_state',
  BATCH_SIZE: 20,

  catalog() {
    return globalThis.UiCatalog;
  },

  batchUtils() {
    return globalThis.UiLocaleBatchUtils;
  },

  defaultState() {
    return { activeLocale: 'en', localeSelection: 'en', customLanguage: '', packs: {} };
  },

  async getState() {
    try {
      const result = await chrome.storage.local.get(this.STORAGE_KEY);
      const raw = result?.[this.STORAGE_KEY];
      if (!raw || typeof raw !== 'object') return this.defaultState();
      return {
        activeLocale: String(raw.activeLocale || 'en'),
        localeSelection: String(raw.localeSelection || 'en'),
        customLanguage: String(raw.customLanguage || ''),
        packs: raw.packs && typeof raw.packs === 'object' ? raw.packs : {}
      };
    } catch {
      return this.defaultState();
    }
  },

  async saveState(state) {
    await chrome.storage.local.set({ [this.STORAGE_KEY]: state });
  },

  applyStateToI18n(state, i18n = globalThis.UiI18n) {
    if (!i18n) return state;
    const catalog = this.catalog();
    const info = catalog.resolveTargetInfo(state.localeSelection, state.customLanguage);
    if (info.isEnglish || state.activeLocale === 'en') {
      i18n.setPack('en', {}, 'en');
      return state;
    }
    const pack = state.packs?.[state.activeLocale];
    i18n.setPack(state.activeLocale, pack?.entries || {}, info.bcp47);
    return state;
  },

  async init(i18n = globalThis.UiI18n, rootDocument = globalThis.document) {
    const state = await this.getState();
    this.applyStateToI18n(state, i18n);
    if (rootDocument) i18n?.translateDocument(rootDocument);
    return state;
  },

  onChanged(callback) {
    if (typeof callback !== 'function' || !chrome?.storage?.onChanged?.addListener) {
      return () => {};
    }
    const listener = async (changes, areaName) => {
      if (areaName !== 'local' || !changes?.[this.STORAGE_KEY]) return;
      const state = await this.getState();
      callback(state);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener?.(listener);
  },

  computePendingKeys(existingEntries = {}, forceRegenerate = false) {
    const catalog = this.catalog();
    const reusable = {};
    const missing = [];

    for (const key of catalog.keys()) {
      const sourceText = catalog.defaultText(key);
      const sourceHash = catalog.hash(sourceText);
      const cached = existingEntries?.[key];
      const validCached = !forceRegenerate &&
        cached?.sourceHash === sourceHash &&
        catalog.validateTranslation(key, cached.value);

      if (validCached) {
        reusable[key] = { value: validCached, sourceHash };
      } else {
        missing.push(key);
      }
    }
    return { reusable, missing };
  },

  chunkKeys(keys = [], batchSize = this.BATCH_SIZE) {
    const batches = [];
    for (let i = 0; i < keys.length; i += batchSize) {
      batches.push(keys.slice(i, i + batchSize));
    }
    return batches;
  },

  readErrorDetail(response) {
    return globalThis.LocalHttpUtils.readErrorDetail(response);
  },

  async requestBatchTranslation(batchKeys, { targetLanguage, endpoint, model, endpointType = 'ollama', timeout = 60000, retryAttempts = 1, signal: externalSignal }) {
    const cleanEndpoint = globalThis.LocalHttpUtils.normalizeEndpoint(endpoint);
    const isLlama = endpointType === 'llamacpp';
    const isTranslateGemma = /translategemma/i.test(String(model || ''));
    const maxRetries = Math.min(Math.max(Math.trunc(Number(retryAttempts) || 0), 0), 2);
    const utils = this.batchUtils();

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const messages = utils.buildBatchMessages(batchKeys, targetLanguage, {
        catalog: this.catalog(),
        model,
        isRetry: attempt > 0
      });
      const scope = globalThis.LocalHttpUtils.createAbortScope({
        timeout,
        minTimeout: 5000,
        signal: externalSignal
      });

      try {
        const url = isLlama ? `${cleanEndpoint}/v1/chat/completions` : `${cleanEndpoint}/api/chat`;
        const body = isLlama
          ? {
            model,
            messages,
            response_format: { type: 'json_object' },
            temperature: 0.1,
            top_p: 0.9,
            max_tokens: 2048,
            stream: false,
            reasoning_effort: 'none',
            chat_template_kwargs: { enable_thinking: false }
          }
          : {
            model,
            messages,
            format: 'json',
            stream: false,
            ...(isTranslateGemma ? {} : { think: false }),
            options: { temperature: 0.1, top_p: 0.9, num_predict: 2048 }
          };

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: scope.signal
        });
        if (!response.ok) {
          const detail = await this.readErrorDetail(response);
          throw new Error(`UI localization API error: ${response.status} ${response.statusText}${detail ? ` — ${detail}` : ''}`);
        }
        const data = await response.json();
        const rawContent = isLlama
          ? (data?.choices?.[0]?.message?.content ?? '')
          : (data?.message?.content ?? '');
        try {
          return utils.parseBatchJson(rawContent);
        } catch (parseErr) {
          if (attempt < maxRetries) {
            console.warn('Retrying UI localization batch after invalid JSON:', parseErr?.message || String(parseErr));
            continue;
          }
          const invalidErr = new Error('Model returned invalid JSON for UI localization.');
          invalidErr.code = 'INVALID_UI_JSON';
          throw invalidErr;
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          throw new Error(scope.isCancelled() ? 'UI localization cancelled.' : 'UI localization request timed out.');
        }
        throw error;
      } finally {
        scope.dispose();
      }
    }
  },

  async translateBatchWithRecovery(batchKeys, options, allowSplit = true) {
    try {
      return await this.requestBatchTranslation(batchKeys, options);
    } catch (error) {
      if (error.code === 'INVALID_UI_JSON' && allowSplit && batchKeys.length >= 6) {
        const mid = Math.ceil(batchKeys.length / 2);
        const left = await this.translateBatchWithRecovery(batchKeys.slice(0, mid), options, false);
        const right = await this.translateBatchWithRecovery(batchKeys.slice(mid), options, false);
        return { ...left, ...right };
      }
      throw error;
    }
  },

  async applyOrGenerate({
    localeSelection = 'en',
    customLanguage = '',
    endpoint = 'http://localhost:11434',
    model = '',
    endpointType = 'ollama',
    forceRegenerate = false,
    signal,
    onProgress
  } = {}) {
    const catalog = this.catalog();
    const state = await this.getState();
    const info = catalog.resolveTargetInfo(localeSelection, customLanguage);
    const trimmedCustom = String(customLanguage || '').trim();

    if (info.isEnglish) {
      const nextState = { ...state, activeLocale: 'en', localeSelection: 'en', customLanguage: trimmedCustom };
      await this.saveState(nextState);
      this.applyStateToI18n(nextState);
      return { localeKey: 'en', targetName: 'English', totalStrings: catalog.keys().length, generatedCount: 0, fromCache: true };
    }

    const existingPack = state.packs?.[info.localeKey];
    const { reusable, missing } = this.computePendingKeys(existingPack?.entries || {}, forceRegenerate);

    if (missing.length === 0) {
      const nextState = { ...state, activeLocale: info.localeKey, localeSelection, customLanguage: trimmedCustom };
      await this.saveState(nextState);
      this.applyStateToI18n(nextState);
      return {
        localeKey: info.localeKey,
        targetName: info.targetName,
        modelName: existingPack?.modelName || model,
        totalStrings: Object.keys(reusable).length,
        generatedCount: 0,
        fromCache: true
      };
    }

    if (!String(model || '').trim()) {
      throw new Error('Select a local translation model before generating a UI language pack.');
    }

    const entries = { ...reusable };
    const batches = this.chunkKeys(missing, this.BATCH_SIZE);
    const utils = this.batchUtils();
    let generatedCount = 0;

    for (let idx = 0; idx < batches.length; idx += 1) {
      if (signal?.aborted) throw new Error('UI localization cancelled.');
      onProgress?.({ completedBatches: idx, totalBatches: batches.length, targetName: info.targetName, model });
      const batch = batches[idx];
      const translatedMap = await this.translateBatchWithRecovery(batch, {
        targetLanguage: info.targetName, endpoint, model, endpointType, signal
      });
      let batchAdded = 0;
      for (const key of batch) {
        const candidate = utils.extractCandidateText(translatedMap[key]);
        const valid = catalog.validateTranslation(key, candidate);
        if (valid) {
          entries[key] = { value: valid, sourceHash: catalog.hash(catalog.defaultText(key)) };
          generatedCount += 1;
          batchAdded += 1;
        }
      }
      if (batchAdded > 0 && idx < batches.length - 1) {
        await this.saveState({
          ...state,
          packs: {
            ...state.packs,
            [info.localeKey]: { targetName: info.targetName, modelName: model, updatedAt: Date.now(), entries: { ...entries } }
          }
        });
      }
    }

    const nextState = {
      activeLocale: info.localeKey,
      localeSelection,
      customLanguage: trimmedCustom,
      packs: {
        ...state.packs,
        [info.localeKey]: { targetName: info.targetName, modelName: model, updatedAt: Date.now(), entries }
      }
    };
    await this.saveState(nextState);
    this.applyStateToI18n(nextState);

    return {
      localeKey: info.localeKey,
      targetName: info.targetName,
      modelName: model,
      totalStrings: Object.keys(entries).length,
      generatedCount,
      fromCache: false
    };
  }
};

globalThis.UiLocaleService = UiLocaleService;
