const WorkerMessageRouter = {
  create(deps) {
    const respondAsync = (sendResponse, run, onError) => {
      (async () => {
        try {
          sendResponse(await run());
        } catch (error) {
          onError(error);
        }
      })();
      return true;
    };

    const runtimeError = error => deps.getError(error);

    return function handleWorkerMessage(message = {}, sender = {}, sendResponse = () => {}) {
      if (message.type === 'GET_SETTINGS') {
        return respondAsync(sendResponse, async () => ({ settings: await deps.getSettings() }), error => {
          sendResponse({ error: runtimeError(error) });
        });
      }

      if (message.type === 'TTS_GET_AVAILABILITY') {
        return respondAsync(sendResponse, deps.getTtsAvailability, error => {
          sendResponse({ available: false, error: runtimeError(error) });
        });
      }

      if (message.type === 'TTS_LIST_VOICES') {
        return respondAsync(sendResponse, async () => ({ voices: await deps.getTtsVoices() }), error => {
          sendResponse({ voices: [], error: runtimeError(error) });
        });
      }

      if (message.type === 'TTS_SPEAK') {
        const senderUrl = String(sender?.url || '');
        const allowEnableTTS = senderUrl.startsWith('chrome-extension://') && (
          senderUrl.includes('/options/options.html') ||
          senderUrl.includes('/options.html')
        );
        return respondAsync(
          sendResponse,
          () => deps.speakText({ ...message, _allowEnableTTS: allowEnableTTS }),
          error => sendResponse({ success: false, error: runtimeError(error) })
        );
      }

      if (message.type === 'TTS_STOP') {
        deps.stopTts();
        sendResponse({ success: true });
        return false;
      }

      if (message.type === 'AUTO_TRANSLATE_SELECTION') {
        return respondAsync(sendResponse, () => deps.runAutoTranslation(message, sender), error => {
          console.error('Auto translation error:', error);
          sendResponse({ success: false, error: runtimeError(error) });
        });
      }

      if (message.type === 'RETRY_TRANSLATION') {
        deps.handleTranslationRequest(message.text, sender.tab);
        return false;
      }

      if (message.type === 'FORCE_TRANSLATION') {
        deps.handleTranslationRequest(message.text, sender.tab, { forceRefresh: true });
        return false;
      }

      if (message.type === 'QUICK_TRANSLATION') {
        return respondAsync(sendResponse, () => deps.runQuickTranslation(message), error => {
          console.error('Quick translation error:', error);
          sendResponse({ success: false, error: runtimeError(error) });
        });
      }

      if (message.type === 'SWAP_LANGUAGES') {
        return respondAsync(sendResponse, deps.swapLanguages, error => {
          console.error('Language swap error:', error);
          sendResponse({ success: false, error: error.message || String(error) });
        });
      }

      if (message.type === 'TEST_TRANSLATION') {
        return respondAsync(sendResponse, () => deps.runTestTranslation(message), error => {
          console.error('Translation test error:', error);
          sendResponse({ success: false, error: runtimeError(error) });
        });
      }

      if (message.type === 'SET_AUTO_TRANSLATE_MODE') {
        return respondAsync(sendResponse, () => deps.setAutoTranslateMode(message.enabled), error => {
          console.error('Auto translation setting error:', error);
          sendResponse({ success: false, error: error?.message || String(error) });
        });
      }

      if ([
        'GET_CACHE_STATS',
        'CLEAR_CACHE',
        'CLEANUP_CACHE',
        'LIST_CACHE_ENTRIES',
        'LIST_WORD_CACHE_ENTRIES'
      ].includes(message.type)) {
        return respondAsync(sendResponse, () => deps.runCacheCommand(message), error => {
          sendResponse({ error: runtimeError(error) });
        });
      }

      return false;
    };
  }
};
