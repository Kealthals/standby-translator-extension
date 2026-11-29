/** Validates and persists an immediate language-pair swap. */
const LanguageSwapController = {
  async swap(getSettings, saveSettings) {
    const settings = await getSettings();
    if (settings.sourceLang === 'auto') throw new Error('Choose a specific source language before switching.');
    const sourceLang = settings.targetLang;
    const targetLang = settings.sourceLang;
    await saveSettings({ sourceLang, targetLang });
    return { success: true, sourceLang, targetLang };
  },

  async swapElements({ elements, saveSettings, showStatus, setDirty }) {
    const sourceLang = elements.sourceLang.value;
    const targetLang = elements.targetLang.value;

    if (sourceLang === 'auto') {
      showStatus('Choose a specific source language before switching.', 'warning');
      elements.sourceLang.focus();
      return false;
    }

    try {
      elements.sourceLang.value = targetLang;
      elements.targetLang.value = sourceLang;

      await saveSettings({
        sourceLang: elements.sourceLang.value,
        targetLang: elements.targetLang.value
      });

      showStatus('Languages switched and saved.', 'success');
      setDirty(false);
      return true;
    } catch (error) {
      elements.sourceLang.value = sourceLang;
      elements.targetLang.value = targetLang;
      const message = error?.message || String(error);
      showStatus(`Error switching languages: ${message}`, 'error');
      return false;
    }
  }
};

globalThis.LanguageSwapController = LanguageSwapController;
