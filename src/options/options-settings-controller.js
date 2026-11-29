const OptionsSettingsController = {
  createActions(elements, deps) {
    return {
      async testConnection() {
        await OptionsSettingsController.testConnection({
          endpoint: elements.inferenceEndpoint.value,
          model: elements.modelSelect.value,
          endpointType: elements.endpointType.value,
          createService: deps.createService,
          showStatus: deps.showStatus,
          connectionStatus: elements.connectionStatus
        });
      },

      async saveSettings() {
        try {
          await OptionsSettingsController.save(
            deps.getFormSettings,
            deps.saveSettings,
            deps.applyTheme,
            deps.setDirty
          );
          deps.showStatus('✅ Settings saved successfully!', 'success');
        } catch (error) {
          const message = error?.message || String(error);
          deps.showStatus(`❌ Error saving settings: ${message}`, 'error');
        }
      },

      async resetPrompts() {
        OptionsSettingsController.resetPrompts(
          elements,
          deps.getDefaults(),
          deps.confirm,
          deps.showStatus
        );
      },

      async resetAll() {
        await OptionsSettingsController.resetAll({
          confirm: deps.confirm,
          resetToDefaults: deps.resetToDefaults,
          removeLocal: deps.removeLocal,
          clearModelLists: deps.clearModelLists,
          reloadSettings: deps.reloadSettings,
          showStatus: deps.showStatus
        });
      }
    };
  },

  async load({
    getSettings,
    elements,
    applyTheme,
    loadAvailableModelLists,
    getCachedModelNames,
    setModelOptions,
    updateTtsSpeedValue,
    loadTtsVoiceOptions,
    updateTtsControlsState,
    setDirty,
    setLoading,
    showStatus
  }) {
    try {
      setLoading(true);
      const settings = await getSettings();
      const view = OptionsSettingsViewModel.fromSettings(settings);

      applyTheme(view.theme);
      OptionsSettingsViewModel.applyToElements(elements, settings, view);
      const availableModelLists = await loadAvailableModelLists();
      setModelOptions(getCachedModelNames(availableModelLists), view.inferenceModel);
      updateTtsSpeedValue();
      await loadTtsVoiceOptions(view.ttsVoiceName, view.sourceLang);
      await updateTtsControlsState();
      setDirty(false);

      return { settings, view, availableModelLists };
    } catch (error) {
      showStatus(`Error loading settings: ${error?.message || String(error)}`, 'error');
      return null;
    } finally {
      setLoading(false);
    }
  },

  async testConnection({ endpoint, model, endpointType, createService, showStatus, connectionStatus }) {
    const service = createService(endpoint, model, endpointType);

    try {
      showStatus('Testing connection...', 'info');
      const result = await service.testConnection();

      if (!result.success) {
        throw new Error(result.error);
      }

      showStatus(`✅ Connected successfully! ${result.label}: ${result.version}`, 'success');
      connectionStatus.textContent = '✅ Connected';
      connectionStatus.className = 'status-success';
      return true;
    } catch (error) {
      showStatus(`❌ Connection failed: ${error.message}`, 'error');
      connectionStatus.textContent = '❌ Not connected';
      connectionStatus.className = 'status-error';
      return false;
    }
  },

  async save(buildSettings, saveSettings, applyTheme, setDirty) {
    const settings = buildSettings();
    await saveSettings(settings);
    applyTheme(settings.theme || 'light');
    setDirty(false);
    return settings;
  },

  resetPrompts(elements, defaults, confirm, showStatus) {
    if (!confirm('Reset prompts to default values?')) {
      return false;
    }

    elements.wordSystemPrompt.value = defaults.wordSystemPrompt;
    elements.wordUserPrompt.value = defaults.wordPromptTemplate;
    elements.sentenceSystemPrompt.value = defaults.sentenceSystemPrompt;
    elements.sentenceUserPrompt.value = defaults.sentencePromptTemplate;

    showStatus('All prompts reset to defaults', 'info');
    return true;
  },

  async resetAll({ confirm, resetToDefaults, removeLocal, clearModelLists, reloadSettings, showStatus }) {
    if (!confirm('Reset ALL settings to defaults? This cannot be undone.')) {
      return false;
    }

    try {
      await resetToDefaults();
      await removeLocal('availableModelLists');
      clearModelLists();
      await reloadSettings();
      showStatus('✅ All settings reset to defaults', 'success');
      return true;
    } catch (error) {
      showStatus(`❌ Error resetting settings: ${error.message}`, 'error');
      return false;
    }
  }
};
globalThis.OptionsSettingsController = OptionsSettingsController;
