const OptionsUiState = {
  applyDirty(elements, body, dirty) {
    const tr = (key, fallback) => (globalThis.UiI18n ? globalThis.UiI18n.t(key) : fallback);
    body.classList.toggle('has-unsaved-changes', dirty);
    elements.saveSettings.disabled = !dirty;
    elements.saveStateTitle.textContent = dirty
      ? tr('options.saveStateDirty', 'Unsaved changes')
      : tr('options.saveStateSaved', 'All changes saved');
    elements.saveStateDetail.textContent = dirty
      ? tr('options.saveDetailDirty', 'Review your edits, then save settings.')
      : tr('options.saveDetailSaved', 'Settings are up to date.');
    return dirty;
  },

  maybeMarkDirty({ isLoading, setDirty }) {
    if (isLoading) {
      return false;
    }

    setDirty(true);
    return true;
  },

  showStatus({ currentTimer, clearTimer, setTimer, delayMs, target, message, className, onHide }) {
    if (currentTimer !== null && currentTimer !== undefined) {
      clearTimer(currentTimer);
    }

    target.textContent = message;
    target.className = className;

    return setTimer(onHide, delayMs);
  },

  showMainStatus({ currentTimer, clearTimer, setTimer, elements, message, type, delayMs = 5000 }) {
    return OptionsUiState.showStatus({
      currentTimer,
      clearTimer,
      setTimer,
      delayMs,
      target: elements.statusMessage,
      message,
      className: `status-message status-${type} visible`,
      onHide: () => elements.statusMessage.classList.remove('visible')
    });
  },

  showCacheStatus({ currentTimer, clearTimer, setTimer, elements, message, type, delayMs = 5000 }) {
    return OptionsUiState.showStatus({
      currentTimer,
      clearTimer,
      setTimer,
      delayMs,
      target: elements.cacheStatus,
      message,
      className: `status-${type}`,
      onHide: () => {
        elements.cacheStatus.textContent = '';
        elements.cacheStatus.className = '';
      }
    });
  },

  showTestStatus(elements, message, type = 'info') {
    elements.testTranslationStatus.textContent = message;
    elements.testTranslationStatus.className = `status-${type}`;
  },

  escapeHtml(text, document) {
    const div = document.createElement('div');
    div.textContent = String(text || '');
    return div.innerHTML
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }
};

globalThis.OptionsUiState = OptionsUiState;
