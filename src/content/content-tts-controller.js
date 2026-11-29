const ContentTtsController = {
  request(popup, target) {
    const item = popup?._standbyTtsTargets?.[target];
    if (!item) {
      return null;
    }

    return {
      type: 'TTS_SPEAK',
      text: item.text,
      lang: item.lang,
      rate: popup._standbyTtsSettings?.ttsSpeed,
      voiceName: popup._standbyTtsSettings?.ttsVoiceName
    };
  },

  async speak(popup, target, options = {}, deps) {
    const request = ContentTtsController.request(popup, target);
    if (!request) {
      return false;
    }

    try {
      const response = await deps.sendMessage(request);

      if (!response?.success && !response?.debounced && !options.silent) {
        deps.showNotice(popup, response?.error || 'Could not play pronunciation.');
      }
    } catch (error) {
      if (!options.silent) {
        deps.showNotice(popup, error?.message || String(error));
      }
    }

    return true;
  },

  showNotice(popup, message, deps) {
    const content = popup?.querySelector('.standby-result-state');
    if (!content) {
      return null;
    }

    const notice = deps.document.createElement('div');
    notice.className = 'standby-warning';
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    notice.setAttribute('aria-atomic', 'true');
    notice.textContent = message;
    content.appendChild(notice);
    deps.setTimer(() => notice.remove(), 3000);
    return notice;
  }
};

globalThis.ContentTtsController = ContentTtsController;
