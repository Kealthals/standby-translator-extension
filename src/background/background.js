/**
 * Background Service Worker
 * Handles context menu, message passing, and translation requests
 */

// Import dependencies
importScripts('../shared/settings-utils.js', '../shared/ui-catalog.js', '../shared/ui-i18n.js', '../services/storage.js', '../services/local-http-utils.js', '../services/inference-response-utils.js', '../services/ui-locale-service.js', '../services/inference-service.js', '../services/word-cache-utils.js', '../services/cache-entry-utils.js', 'translation-request-utils.js', 'worker-error-utils.js', 'tts-controller.js', 'tab-selection-controller.js', 'translation-controller.js', '../shared/language-swap-controller.js', 'background-workflows.js', 'worker-message-router.js', '../services/cache-service.js');

console.log('Dependencies loaded:', {
  storageManager: typeof storageManager,
  InferenceService: typeof InferenceService,
  cacheService: typeof cacheService
});

let lastTtsStartedAt = 0;
const TTS_DEBOUNCE_MS = 500;

// Initialize context menu when extension is installed
chrome.runtime.onInstalled.addListener(async () => {
  if (typeof UiLocaleService !== 'undefined') await UiLocaleService.init(UiI18n, null);
  createContextMenu();
  console.log('Standby Translator installed');
});

if (typeof BackgroundWorkflows !== 'undefined' && typeof UiLocaleService !== 'undefined') {
  BackgroundWorkflows.bindContextMenuLocale({ localeService: UiLocaleService, i18n: UiI18n, contextMenus: chrome.contextMenus, runtime: chrome.runtime });
}

function contextMenuTitle() {
  return typeof BackgroundWorkflows !== 'undefined'
    ? BackgroundWorkflows.contextMenuTitle(typeof UiI18n !== 'undefined' ? UiI18n : null)
    : 'Translate with Standby';
}

/**
 * Safely send a message to a tab content script.
 * Returns null when the tab cannot receive extension messages.
 */
function sendTabMessageSafely(tabId, message) {
  if (!tabId) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      chrome.tabs.sendMessage(tabId, message, (response) => {
        if (chrome.runtime.lastError) {
          console.warn('Could not send tab message:', chrome.runtime.lastError.message, message.type);
          resolve(null);
          return;
        }

        resolve(response ?? true);
      });
    } catch (error) {
      console.warn('Could not send tab message:', error.message || String(error), message.type);
      resolve(null);
    }
  });
}

/**
 * Create context menu item
 */
function createContextMenu() {
  chrome.contextMenus.removeAll(() => {
    if (chrome.runtime.lastError) {
      console.warn('Could not reset context menus:', chrome.runtime.lastError.message);
    }

    chrome.contextMenus.create({
      id: 'standby-translate',
      title: contextMenuTitle(),
      contexts: ['selection']
    }, () => {
      if (chrome.runtime.lastError) {
        console.warn('Could not create context menu:', chrome.runtime.lastError.message);
      }
    });
  });
}

/**
 * Handle context menu clicks
 */
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'standby-translate') {
    return;
  }

  const selectedText = await getSelectedTextFromTab(tab, info.selectionText);
  if (selectedText) {
    await handleTranslationRequest(selectedText, tab);
  }
});

/**
 * Handle keyboard shortcut commands
 */
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'translate-selection') {
    return;
  }

  try {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!activeTab || !activeTab.id) {
      return;
    }

    const selectedText = await getSelectedTextFromTab(activeTab);
    if (!selectedText) {
      await sendTabMessageSafely(activeTab.id, {
        type: 'SHOW_ERROR',
        error: typeof UiI18n !== 'undefined' ? UiI18n.t('content.selectFirstError') : 'Please select text first, then use the shortcut to translate.',
        text: null
      });
      return;
    }

    handleTranslationRequest(selectedText, activeTab);
  } catch (error) {
    console.error('Shortcut command error:', error);
  }
});

async function getSelectedTextFromTab(tab, fallbackText = '') {
  return TabSelectionController.getText(tab, fallbackText, sendTabMessageSafely);
}

function trimBoundaryLineBreaks(text) {
  return TabSelectionController.trimBoundaryLineBreaks(text);
}

function getTtsVoices() {
  return TtsController.getVoices(chrome.tts);
}

function stopTts() {
  TtsController.stop(chrome.tts);
}

function normalizeTtsRate(rate) {
  return TtsController.normalizeRate(rate);
}

async function getTtsAvailability() {
  return TtsController.getAvailability(chrome.tts);
}


async function speakTextWithTts(message = {}) {
  const savedSettings = await storageManager.getSettings();
  const allowEnableTTS = Boolean(message._allowEnableTTS);
  const incomingSettings = message.settings && typeof message.settings === 'object' ? message.settings : {};
  const settings = {
    ...savedSettings,
    ...incomingSettings,
    // Never allow untrusted callers to force-enable TTS when the persisted setting is off.
    enableTTS: savedSettings.enableTTS || (allowEnableTTS && Boolean(incomingSettings.enableTTS))
  };
  const text = String(message.text || '').trim();
  const now = Date.now();

  if (!settings.enableTTS) {
    return { success: false, error: 'TTS is disabled.' };
  }

  if (!text) {
    return { success: false, error: 'No text to read.' };
  }

  if (now - lastTtsStartedAt < TTS_DEBOUNCE_MS) {
    return { success: false, debounced: true };
  }

  const previousTtsStartedAt = lastTtsStartedAt;
  lastTtsStartedAt = now;

  const voices = await getTtsVoices();
  if (!voices.length) {
    lastTtsStartedAt = previousTtsStartedAt;
    return { success: false, error: 'TTS is not available on this system.' };
  }

  const preferredVoiceName = String(message.voiceName || settings.ttsVoiceName || '').trim();
  const voiceName = TtsController.selectedVoiceName(voices, preferredVoiceName);
  stopTts();

  return new Promise((resolve) => {
    const options = {
      rate: normalizeTtsRate(message.rate || settings.ttsSpeed),
      pitch: 1.0,
      volume: 1.0,
      enqueue: false,
      onEvent(event) {
        if (event.type === 'error') {
          resolve({
            success: false,
            error: event.errorMessage || 'TTS playback failed.'
          });
          return;
        }

        if (event.type === 'start') {
          resolve({ success: true });
          return;
        }

        if (event.type === 'interrupted' || event.type === 'cancelled') {
          resolve({
            success: false,
            error: event.type === 'cancelled' ? 'TTS was cancelled.' : 'TTS was interrupted.'
          });
        }
      }
    };

    if (message.lang && message.lang !== 'auto') {
      options.lang = message.lang;
    }

    if (voiceName) {
      options.voiceName = voiceName;
    }

    chrome.tts.speak(text, options, () => {
      if (chrome.runtime.lastError) {
        resolve({
          success: false,
          error: chrome.runtime.lastError.message
        });
        return;
      }

      // Fallback: if no `start`/`error` event arrives, avoid leaving callers awaiting forever.
      setTimeout(() => {
        const isSpeakingFn = chrome.tts?.isSpeaking;
        if (typeof isSpeakingFn !== 'function') {
          resolve({ success: true });
          return;
        }

        isSpeakingFn((speaking) => {
          resolve(speaking ? { success: true } : { success: false, error: 'TTS did not start.' });
        });
      }, 1500);
    });
  });
}

/**
 * Determine if text is a single word or sentence/phrase
 */
function isSingleWord(text) {
  return WordCacheUtils.isSingleWordText(text);
}

/**
 * Build prompt and cache options for a translation request
 */
function buildTranslationOptions(settings, isWord) {
  return TranslationRequestUtils.buildOptions(settings, isWord);
}

/**
 * Execute translation flow with cache and return result details
 */
async function processTranslation(text, settings, options = {}) {
  const { applyDisplayFilters = true, forceRefresh = false } = options;
  const isWord = isSingleWord(text);
  const startedAt = Date.now();
  const inferenceEndpoint = SettingsUtils.getInferenceEndpoint(settings);
  const inferenceModel = SettingsUtils.getInferenceModel(settings);
  const { systemPrompt, userPromptTemplate, cacheOptions } = buildTranslationOptions(settings, isWord);

  // Check cache first
  if (forceRefresh) {
    console.log('Bypassing cache for:', text.substring(0, 50));
  }
  const cachedData = forceRefresh ? null : await cacheService.get(text, cacheOptions);
  let translationData;
  let fromCache = false;

  if (cachedData) {
    fromCache = true;
    translationData = { ...cachedData };
  } else {
    // Create local inference service instance
    const inferenceService = new InferenceService(
      inferenceEndpoint,
      inferenceModel,
      settings.endpointType || 'ollama'
    );

    // Translate text with appropriate prompts
    translationData = await inferenceService.translate(text, {
      sourceLang: settings.sourceLang,
      targetLang: settings.targetLang,
      systemPrompt,
      userPromptTemplate,
      timeout: settings.requestTimeout || 60000,
      noThinking: settings.noThinking || false,
      isWord,
      retryAttempts: settings.retryAttempts,
      maxOutputTokens: settings.maxOutputTokens,
      temperature: settings.temperature,
      topP: settings.topP,
      topK: settings.topK
    });
    translationData.modelName = inferenceModel;

    // Store in cache for future use
    await cacheService.set(text, translationData, cacheOptions);
  }

  // Filter data based on user preferences
  if (applyDisplayFilters) {
    if (!settings.includePronunciation) {
      translationData.pronunciation = '';
    }
    if (!settings.includeExamples) {
      translationData.example = '';
    }
  }

  return {
    translationData,
    debug: {
      isWord,
      fromCache,
      forceRefresh,
      durationMs: Date.now() - startedAt,
      endpointType: settings.endpointType || 'ollama',
      model: inferenceModel,
      endpoint: inferenceEndpoint
    }
  };
}

/**
 * Handle translation requests
 */
async function handleTranslationRequest(text, tab, options = {}) {
  const { forceRefresh = false } = options;
  return TranslationController.handle({
    text, tab, forceRefresh,
    getSettings: () => storageManager.getSettings(),
    translate: { isWord: isSingleWord, run: processTranslation },
    send: message => sendTabMessageSafely(tab.id, message),
    getModel: SettingsUtils.getInferenceModel.bind(SettingsUtils),
    getError: getErrorMessage
  });
}

/**
 * Get user-friendly error message
 */
function getErrorMessage(error) {
  return WorkerErrorUtils.message(error);
}

const workerMessageRouter = WorkerMessageRouter.create({
  getSettings: () => storageManager.getSettings(),
  getTtsAvailability,
  getTtsVoices,
  speakText: speakTextWithTts,
  stopTts,
  runAutoTranslation: (message, sender) => BackgroundWorkflows.runAutoTranslation(
    message,
    sender,
    () => storageManager.getSettings(),
    isSingleWord,
    handleTranslationRequest
  ),
  handleTranslationRequest,
  runQuickTranslation: message => BackgroundWorkflows.runQuickTranslation(message, () => storageManager.getSettings(), processTranslation),
  swapLanguages: () => LanguageSwapController.swap(
    () => storageManager.getSettings(),
    settings => storageManager.saveSettings(settings)
  ),
  runTestTranslation: message => BackgroundWorkflows.runTestTranslation(message, () => storageManager.getSettings(), processTranslation),
  setAutoTranslateMode: enabled => BackgroundWorkflows.setAutoTranslateMode(enabled, settings => storageManager.saveSettings(settings)),
  runCacheCommand: message => BackgroundWorkflows.runCacheCommand(message, cacheService),
  getError: getErrorMessage
});

chrome.runtime.onMessage.addListener(workerMessageRouter);

console.log('Standby Translator background service worker loaded');
