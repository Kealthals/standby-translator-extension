const OptionsModelController = {
  createActions(elements, state, deps) {
    return {
      async loadAvailableModelLists() {
        return OptionsModelController.loadAvailableModelLists(deps.readLocal);
      },

      getCachedModelNames(endpointType = elements.endpointType.value, endpoint = elements.inferenceEndpoint.value) {
        return OptionsModelController.getCachedModelNames(state.getCache(), endpointType, endpoint);
      },

      async saveAvailableModelList(endpointType, endpoint, modelNames) {
        return OptionsModelController.saveAvailableModelList(
          state.getCache(),
          endpointType,
          endpoint,
          modelNames,
          deps.writeLocal
        );
      },

      setModelOptions(modelNames, selectedModel) {
        OptionsModelController.applyModelOptions(elements.modelSelect, modelNames, selectedModel, deps.escapeHtml);
      },

      refreshModelOptionsFromCache() {
        this.setModelOptions(this.getCachedModelNames(), elements.modelSelect.value);
      },

      async loadModels() {
        const cache = await OptionsModelController.refreshAndApply({
          endpointType: elements.endpointType.value,
          endpoint: elements.inferenceEndpoint.value,
          currentModel: elements.modelSelect.value,
          cache: state.getCache(),
          createService: deps.createService,
          saveList: this.saveAvailableModelList.bind(this),
          setModelOptions: this.setModelOptions.bind(this),
          showStatus: deps.showStatus,
          logError: deps.logError
        });
        state.setCache(cache);
      }
    };
  },

  async loadAvailableModelLists(readLocal) {
    const result = await readLocal('availableModelLists');
    const cache = result.availableModelLists;
    return cache && typeof cache === 'object' && !Array.isArray(cache) ? cache : {};
  },

  getCachedModelNames(cache, endpointType, endpoint) {
    return OptionsModelsTts.getCachedModelNames(cache, endpointType, endpoint);
  },

  async saveAvailableModelList(cache, endpointType, endpoint, modelNames, writeLocal, now = () => new Date()) {
    const uniqueModels = OptionsModelsTts.normalizeModelNames(modelNames);
    const key = OptionsModelsTts.getModelListCacheKey(endpointType, endpoint);
    const nextCache = {
      ...cache,
      [key]: {
        endpointType,
        endpoint: String(endpoint || '').trim(),
        models: uniqueModels,
        updatedAt: now().toISOString()
      }
    };

    await writeLocal({ availableModelLists: nextCache });
    return nextCache;
  },

  async refreshAndApply({
    endpointType,
    endpoint,
    currentModel,
    cache,
    createService,
    saveList,
    setModelOptions,
    showStatus,
    logError
  }) {
    try {
      showStatus('Refreshing available models...', 'info');
      const result = await OptionsModelController.refresh({
        endpointType,
        endpoint,
        currentModel,
        cache,
        createService,
        saveList
      });

      setModelOptions(result.models, result.selectedModel);
      showStatus(result.status.message, result.status.type);
      return result.cache;
    } catch (error) {
      logError('Error loading models:', error);
      setModelOptions(OptionsModelController.getCachedModelNames(cache, endpointType, endpoint), currentModel);
      showStatus(`Could not load models. Is ${OptionsModelController.endpointLabel(endpointType)} running?`, 'error');
      return cache;
    }
  },

  applyModelOptions(select, modelNames, selectedModel, escapeHtml) {
    const { models, selected } = OptionsModelsTts.modelOptions(modelNames, selectedModel);

    if (models.length === 0) {
      const emptyLabel = globalThis.UiI18n ? globalThis.UiI18n.t('common.noModelSelected') : 'No model selected';
      select.innerHTML = `<option value="">${escapeHtml(emptyLabel)}</option>`;
      select.value = '';
      return { models, selected: '' };
    }

    select.innerHTML = models
      .map(model => `<option value="${escapeHtml(model)}">${escapeHtml(model)}</option>`)
      .join('');
    select.value = selected || models[0];
    return { models, selected: select.value };
  },

  endpointLabel(endpointType) {
    return endpointType === 'llamacpp' ? 'llama-server' : 'Ollama';
  },

  noModelsMessage(endpointType) {
    return endpointType === 'llamacpp'
      ? 'No models returned. Make sure llama-server is running and exposes /v1/models.'
      : 'No models found. Install a model first: ollama pull Gemma4:E4B';
  },

  async refresh({ endpointType, endpoint, currentModel, cache, createService, saveList }) {
    const service = createService(endpoint, currentModel, endpointType);
    const models = await service.listModels();

    if (models.length === 0) {
      return {
        cache,
        models: OptionsModelController.getCachedModelNames(cache, endpointType, endpoint),
        selectedModel: currentModel,
        status: { message: OptionsModelController.noModelsMessage(endpointType), type: 'warning' }
      };
    }

    const modelNames = models.map(model => model.name || model);
    const nextCache = await saveList(endpointType, endpoint, modelNames);

    return {
      cache: nextCache,
      models: modelNames,
      selectedModel: currentModel || modelNames[0],
      status: { message: `Refreshed ${models.length} available model(s)`, type: 'success' }
    };
  }
};

globalThis.OptionsModelController = OptionsModelController;
