/** Background-only workflows used by the service-worker message router. */
const BackgroundWorkflows = {
  async runAutoTranslation(message, sender, getSettings, isSingleWord, translate) {
    const settings = await getSettings();
    const text = String(message.text || '').trim();
    if (!settings.autoTranslateOnDoubleClick || !text || !isSingleWord(text) || !sender.tab) {
      return { success: false };
    }

    await translate(text, sender.tab);
    return { success: true };
  },

  async runQuickTranslation(message, getSettings, translate) {
    const text = String(message.text || '').trim();
    if (!text) throw new Error('Text is required');

    const settings = await getSettings();
    const forceRefresh = Boolean(message.forceRefresh || message.bypassCache);
    const { translationData, debug } = await translate(text, settings, { applyDisplayFilters: true, forceRefresh });

    return {
      success: true,
      data: { originalText: text, ...translationData, isWord: debug.isWord, fromCache: debug.fromCache },
      settings: {
        theme: settings.theme,
        fontSize: settings.fontSize,
        sourceLang: settings.sourceLang,
        targetLang: settings.targetLang,
        enableTTS: settings.enableTTS,
        ttsSpeed: settings.ttsSpeed,
        ttsVoiceName: settings.ttsVoiceName,
        autoReadOnTranslate: settings.autoReadOnTranslate
      },
      debug
    };
  },

  async runTestTranslation(message, getSettings, translate) {
    const text = String(message.text || '').trim();
    if (!text) throw new Error('Test text is required');

    const settings = { ...(await getSettings()), ...(message.settings || {}) };
    const forceRefresh = Boolean(message.forceRefresh || message.bypassCache);
    const { translationData, debug } = await translate(text, settings, { applyDisplayFilters: false, forceRefresh });
    return { success: true, data: translationData, debug };
  },

  async setAutoTranslateMode(enabled, saveSettings) {
    const value = Boolean(enabled);
    await saveSettings({ autoTranslateOnDoubleClick: value });
    return { success: true, enabled: value };
  },

  async runCacheCommand(message, cacheService) {
    switch (message.type) {
      case 'GET_CACHE_STATS': return { stats: await cacheService.getStats() };
      case 'CLEAR_CACHE': return { success: await cacheService.clear() };
      case 'CLEANUP_CACHE': return { removedCount: await cacheService.cleanupExpired() };
      case 'LIST_CACHE_ENTRIES': return { entries: await cacheService.listEntries(message.limit || 50) };
      case 'LIST_WORD_CACHE_ENTRIES': return cacheService.listWordEntries(message.page || 1, message.pageSize || 50, message.sourceLang || 'auto');
      default: return null;
    }
  },

  contextMenuTitle(i18n) {
    return i18n ? i18n.t('menu.translateSelection') : 'Translate with Standby';
  },

  bindContextMenuLocale({ localeService, i18n, contextMenus, runtime }) {
    if (!localeService || !i18n) return;
    const syncMenu = () => {
      contextMenus?.update?.('standby-translate', { title: this.contextMenuTitle(i18n) }, () => {
        void runtime?.lastError;
      });
    };
    localeService.init(i18n, null).then(syncMenu);
    localeService.onChanged((state) => {
      localeService.applyStateToI18n(state, i18n);
      syncMenu();
    });
  }
};

globalThis.BackgroundWorkflows = BackgroundWorkflows;
