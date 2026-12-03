const OptionsSettingsViewModel = {
  fromSettings(settings = {}) {
    return {
      theme: settings.theme || 'light', endpointType: settings.endpointType || 'ollama',
      inferenceEndpoint: settings.inferenceEndpoint || '', inferenceModel: settings.inferenceModel || '',
      sourceLang: settings.sourceLang || 'auto', targetLang: settings.targetLang || 'en',
      enableTTS: Boolean(settings.enableTTS), ttsSpeed: settings.ttsSpeed ?? 0.9,
      ttsVoiceName: settings.ttsVoiceName || '', autoReadOnTranslate: Boolean(settings.autoReadOnTranslate)
    };
  },

  applyToElements(elements, settings = {}, view = this.fromSettings(settings)) {
    elements.endpointType.value = view.endpointType;
    elements.inferenceEndpoint.value = view.inferenceEndpoint;
    elements.sourceLang.value = view.sourceLang;
    elements.targetLang.value = view.targetLang;
    elements.includePronunciation.checked = Boolean(settings.includePronunciation);
    elements.includeExamples.checked = Boolean(settings.includeExamples);
    elements.noThinking.checked = Boolean(settings.noThinking);
    elements.autoTranslateOnDoubleClick.checked = Boolean(settings.autoTranslateOnDoubleClick);
    elements.enableTTS.checked = view.enableTTS;
    elements.ttsSpeed.value = view.ttsSpeed;
    elements.autoReadOnTranslate.checked = view.autoReadOnTranslate;
    elements.wordSystemPrompt.value = settings.wordSystemPrompt ?? '';
    elements.wordUserPrompt.value = settings.wordPromptTemplate ?? '';
    elements.sentenceSystemPrompt.value = settings.sentenceSystemPrompt ?? '';
    elements.sentenceUserPrompt.value = settings.sentencePromptTemplate ?? '';
    elements.theme.value = settings.theme ?? view.theme;
    elements.fontSize.value = settings.fontSize ?? 'medium';
    elements.popupPosition.value = settings.popupPosition ?? 'cursor';
    elements.requestTimeout.value = settings.requestTimeout ?? 60000;
    elements.maxOutputTokens.value = settings.maxOutputTokens ?? 2048;
    elements.retryAttempts.value = settings.retryAttempts ?? 1;
    elements.temperature.value = settings.temperature ?? 0.2;
    elements.topP.value = settings.topP ?? 0.95;
    elements.topK.value = settings.topK ?? 64;
    return view;
  }
};
globalThis.OptionsSettingsViewModel = OptionsSettingsViewModel;
