/** Coordinates one background-to-content translation request. */
const TranslationController = {
  async handle({ text, tab, forceRefresh = false, getSettings, translate, send, getModel, getError }) {
    let settings = null;
    try {
      settings = await getSettings();
      const isWord = Boolean(await translate.isWord(text));
      await send({ type: 'SHOW_LOADING', text, isWord, forceRefresh, settings: { theme: settings.theme, fontSize: settings.fontSize, inferenceModel: getModel(settings) } });
      const { translationData, debug } = await translate.run(text, settings, { applyDisplayFilters: true, forceRefresh });
      await send({
        type: 'SHOW_TRANSLATION',
        data: { originalText: text, ...translationData, isWord: debug.isWord, fromCache: debug.fromCache },
        settings: {
          theme: settings.theme, fontSize: settings.fontSize, popupPosition: settings.popupPosition,
          inferenceModel: getModel(settings), sourceLang: settings.sourceLang, targetLang: settings.targetLang,
          enableTTS: settings.enableTTS, ttsSpeed: settings.ttsSpeed, ttsVoiceName: settings.ttsVoiceName,
          autoReadOnTranslate: settings.autoReadOnTranslate
        }
      });
    } catch (error) {
      await send({
        type: 'SHOW_ERROR', error: getError(error), text,
        settings: { theme: settings?.theme, fontSize: settings?.fontSize, popupPosition: settings?.popupPosition, inferenceModel: settings ? getModel(settings) : '' }
      });
    }
  }
};

globalThis.TranslationController = TranslationController;
