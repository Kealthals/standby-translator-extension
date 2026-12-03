/** Normalizes raw options-form values into a safe settings payload. */
const OptionsFormUtils = {
  number(value, fallback, min, max, integerOnly = false) {
    const rawValue = String(value || '').trim();
    const parsedValue = integerOnly ? parseInt(rawValue, 10) : parseFloat(rawValue);
    if (Number.isNaN(parsedValue)) return fallback;
    return Math.min(Math.max(parsedValue, min), max);
  },

  build(raw = {}) {
    const enableTTS = Boolean(raw.enableTTS);
    return {
      endpointType: raw.endpointType,
      inferenceEndpoint: raw.inferenceEndpoint,
      inferenceModel: raw.inferenceModel,
      sourceLang: raw.sourceLang,
      targetLang: raw.targetLang,
      includePronunciation: Boolean(raw.includePronunciation),
      includeExamples: Boolean(raw.includeExamples),
      noThinking: Boolean(raw.noThinking),
      autoTranslateOnDoubleClick: Boolean(raw.autoTranslateOnDoubleClick),
      enableTTS,
      ttsSpeed: this.number(raw.ttsSpeed, 0.9, 0.5, 2, false),
      ttsVoiceName: raw.ttsVoiceName,
      autoReadOnTranslate: enableTTS && Boolean(raw.autoReadOnTranslate),
      wordSystemPrompt: raw.wordSystemPrompt,
      wordPromptTemplate: raw.wordPromptTemplate,
      sentenceSystemPrompt: raw.sentenceSystemPrompt,
      sentencePromptTemplate: raw.sentencePromptTemplate,
      theme: raw.theme,
      fontSize: raw.fontSize,
      popupPosition: raw.popupPosition,
      requestTimeout: this.number(raw.requestTimeout, 60000, 1000, 60000, true),
      maxOutputTokens: this.number(raw.maxOutputTokens, 2048, 200, 8192, true),
      retryAttempts: this.number(raw.retryAttempts, 1, 0, 3, true),
      temperature: this.number(raw.temperature, 0.2, 0, 2, false),
      topP: this.number(raw.topP, 0.95, 0, 1, false),
      topK: this.number(raw.topK, 64, 1, 500, true)
    };
  },

  read(elements) {
    return this.build({
      endpointType: elements.endpointType.value,
      inferenceEndpoint: elements.inferenceEndpoint.value,
      inferenceModel: elements.modelSelect.value,
      sourceLang: elements.sourceLang.value,
      targetLang: elements.targetLang.value,
      includePronunciation: elements.includePronunciation.checked,
      includeExamples: elements.includeExamples.checked,
      noThinking: elements.noThinking.checked,
      autoTranslateOnDoubleClick: elements.autoTranslateOnDoubleClick.checked,
      enableTTS: elements.enableTTS.checked,
      ttsSpeed: elements.ttsSpeed.value,
      ttsVoiceName: elements.ttsVoiceName.value,
      autoReadOnTranslate: elements.autoReadOnTranslate.checked,
      wordSystemPrompt: elements.wordSystemPrompt.value,
      wordPromptTemplate: elements.wordUserPrompt.value,
      sentenceSystemPrompt: elements.sentenceSystemPrompt.value,
      sentencePromptTemplate: elements.sentenceUserPrompt.value,
      theme: elements.theme.value,
      fontSize: elements.fontSize.value,
      popupPosition: elements.popupPosition.value,
      requestTimeout: elements.requestTimeout.value,
      maxOutputTokens: elements.maxOutputTokens.value,
      retryAttempts: elements.retryAttempts.value,
      temperature: elements.temperature.value,
      topP: elements.topP.value,
      topK: elements.topK.value
    });
  }
};

globalThis.OptionsFormUtils = OptionsFormUtils;
