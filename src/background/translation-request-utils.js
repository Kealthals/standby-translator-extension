/** Builds the prompt and cache identity for a translation request. */
const TranslationRequestUtils = {
  ensureBaseFormInstruction(prompt = '') {
    if (/\bbaseForm\b/.test(prompt)) return prompt;
    return `${prompt}\n\nFor word responses, also include "baseForm": the source-language dictionary form when the input is inflected, or an empty string when it is already the dictionary form or no distinction applies.`;
  },

  buildOptions(settings = {}, isWord = false) {
    const configuredSystemPrompt = isWord ? settings.wordSystemPrompt : settings.sentenceSystemPrompt;
    const systemPrompt = isWord
      ? TranslationRequestUtils.ensureBaseFormInstruction(configuredSystemPrompt)
      : configuredSystemPrompt;
    const userPromptTemplate = isWord ? settings.wordPromptTemplate : settings.sentencePromptTemplate;
    const inferenceModel = SettingsUtils.getInferenceModel(settings);
    return {
      systemPrompt,
      userPromptTemplate,
      cacheOptions: {
        endpointType: settings.endpointType || 'ollama', sourceLang: settings.sourceLang, targetLang: settings.targetLang,
        isWord, modelName: inferenceModel, noThinking: settings.noThinking, maxOutputTokens: settings.maxOutputTokens,
        temperature: settings.temperature, topP: settings.topP, topK: settings.topK, systemPrompt, userPromptTemplate
      }
    };
  }
};

globalThis.TranslationRequestUtils = TranslationRequestUtils;
