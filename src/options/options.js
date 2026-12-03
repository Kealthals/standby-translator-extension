/**
 * Options Page Script
 * Handles settings UI and user interactions
 */

// DOM elements
let elements = {};
let wordCacheState = {
  page: 1,
  pageSize: 50,
  total: 0,
  totalPages: 1,
  entries: []
};
let isDirty = false;
let isLoadingSettings = false;
let statusHideTimer = null;
let cacheStatusHideTimer = null;
let availableModelLists = {};
let ttsAvailabilityState = { checkId: 0 };
let ttsActions = {};
let modelActions = {};
let settingsActions = {};
let cacheActions = {};
let i18nActions = {};
let serverGuideActions = {};

function applyPageTheme(theme) {
  document.body.classList.remove('light', 'dark', 'auto');
  document.body.classList.add(theme);
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', init);

/**
 * Initialize options page
 */
async function init() {
  // Cache DOM elements
  cacheElements();

  setupExpandableSections();
  
  // Load current settings
  await loadSettings();
  serverGuideActions.initialize();
  await i18nActions.load();
  
  // Load cache statistics
  await cacheActions.loadCacheStats();
  
  // Attach event listeners
  attachEventListeners();
}

/**
 * Cache DOM elements
 */
function cacheElements() {
  elements = OptionsElements.get(document);
  ttsActions = OptionsTtsController.createActions(elements, ttsAvailabilityState, {
    sendMessage: message => chrome.runtime.sendMessage(message),
    Option,
    warn: console.warn.bind(console)
  });
  modelActions = OptionsModelController.createActions(
    elements,
    {
      getCache: () => availableModelLists,
      setCache: cache => { availableModelLists = cache; }
    },
    {
      readLocal: key => chrome.storage.local.get(key),
      writeLocal: value => chrome.storage.local.set(value),
      createService: (endpoint, model, endpointType) => new InferenceService(endpoint, model, endpointType),
      escapeHtml,
      showStatus,
      logError: console.error.bind(console)
    }
  );
  settingsActions = OptionsSettingsController.createActions(elements, {
    createService: (endpoint, model, endpointType) => new InferenceService(endpoint, model, endpointType),
    getFormSettings,
    saveSettings: settings => storageManager.saveSettings(settings),
    applyTheme: applyPageTheme,
    setDirty: setDirtyState,
    getDefaults: () => storageManager.getDefaults(),
    confirm,
    resetToDefaults: () => storageManager.resetToDefaults(),
    removeLocal: key => chrome.storage.local.remove(key),
    clearModelLists: () => { availableModelLists = {}; },
    reloadSettings: loadSettings,
    showStatus
  });
  cacheActions = OptionsCacheController.createActions(
    elements,
    {
      get: () => wordCacheState,
      set: state => { wordCacheState = state; }
    },
    {
      send: message => chrome.runtime.sendMessage(message),
      readLocal: keys => chrome.storage.local.get(keys),
      listEntries: WordCacheUtils.listWordEntries.bind(WordCacheUtils),
      getSourceLang: () => elements.sourceLang.value || 'auto',
      getSourceLabel: () => elements.sourceLang.value === 'auto'
        ? 'All source languages'
        : elements.sourceLang.options[elements.sourceLang.selectedIndex]?.textContent || elements.sourceLang.value,
      renderWordCache: (viewElements, state) => OptionsWordCacheRenderer.render(viewElements, state, {
        escapeHtml,
        formatPronunciation: SettingsUtils.formatPronunciation.bind(SettingsUtils)
      }),
      buildMarkdown: WordCardMarkdown.build.bind(WordCardMarkdown),
      buildCsv: WordCardCsv.build.bind(WordCardCsv),
      formatPronunciation: SettingsUtils.formatPronunciation.bind(SettingsUtils),
      createBlob: (content, type = 'text/markdown') => new Blob([content], { type }),
      createObjectUrl: blob => URL.createObjectURL(blob),
      createLink: () => document.createElement('a'),
      revokeObjectUrl: url => URL.revokeObjectURL(url),
      escapeHtml,
      showStatus: showCacheStatus,
      logError: console.error.bind(console),
      confirm,
      now: () => new Date()
    }
  );
  i18nActions = OptionsI18nController.createActions(elements, {
    catalog: UiCatalog,
    i18n: UiI18n,
    localeService: UiLocaleService,
    documentRef: document,
    getConnectionConfig: () => ({
      endpointType: elements.endpointType.value || 'ollama',
      endpoint: elements.inferenceEndpoint.value || 'http://localhost:11434',
      model: elements.modelSelect.value || 'Gemma4:E4B',
      noThinking: Boolean(elements.noThinking.checked)
    }),
    onAfterTranslate: () => {
      setDirtyState(isDirty);
      if (!elements.modelSelect.value) modelActions.refreshModelOptionsFromCache?.();
      serverGuideActions.refreshLocaleText?.();
      ttsActions.loadTtsVoiceOptions?.(elements.ttsVoiceName.value, elements.sourceLang.value);
      ttsActions.updateTtsControlsState?.();
    }
  });
  serverGuideActions = OptionsServerGuideController.createActions(elements, {
    guideUtils: OptionsServerGuideUtils,
    i18n: UiI18n,
    runtimeId: chrome?.runtime?.id || '',
    platformHint: navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '',
    fetchImpl: fetch.bind(globalThis),
    copyText: text => navigator.clipboard.writeText(text),
    setTimer: setTimeout.bind(globalThis),
    escapeHtml,
    showStatus,
    hasVerifiedModels: () => modelActions.getCachedModelNames().length > 0 && Boolean(elements.modelSelect.value),
    onModelsDiscovered: async (endpointType, endpoint, models) => {
      availableModelLists = await modelActions.saveAvailableModelList(endpointType, endpoint, models);
      const current = elements.modelSelect.value;
      const selected = models.includes(current) ? current : (models[0] || '');
      modelActions.setModelOptions(models, selected);
    }
  });
}

function setupExpandableSections() {
  OptionsSectionController.setup(document.querySelectorAll('.settings-section'), {
    document,
    escapeHtml
  });
  OptionsSectionController.openFromHash(document, window.location.hash);
}

/**
 * Load settings from storage and populate form
 */
async function loadSettings() {
  const result = await OptionsSettingsController.load({
    getSettings: () => storageManager.getSettings(),
    elements,
    applyTheme: applyPageTheme,
    loadAvailableModelLists: modelActions.loadAvailableModelLists,
    getCachedModelNames: modelLists => OptionsModelController.getCachedModelNames(
      modelLists,
      elements.endpointType.value,
      elements.inferenceEndpoint.value
    ),
    setModelOptions: modelActions.setModelOptions,
    updateTtsSpeedValue: ttsActions.updateTtsSpeedValue,
    loadTtsVoiceOptions: ttsActions.loadTtsVoiceOptions,
    updateTtsControlsState: ttsActions.updateTtsControlsState,
    setDirty: setDirtyState,
    setLoading: value => { isLoadingSettings = value; },
    showStatus
  });

  if (result) {
    availableModelLists = result.availableModelLists;
  }
}

/**
 * Refresh available models from the selected local endpoint and cache them for reuse.
 */
async function loadModels() {
  await modelActions.loadModels();
  const verified = modelActions.getCachedModelNames().length > 0 && Boolean(elements.modelSelect.value);
  serverGuideActions.handleModelRefreshResult?.(verified, !verified);
}

function refreshModelOptionsFromCache() {
  modelActions.refreshModelOptionsFromCache();
}

/**
 * Switch source and target languages and persist that pair immediately
 */
async function swapLanguages() {
  await LanguageSwapController.swapElements({
    elements,
    saveSettings: settings => storageManager.saveSettings(settings),
    showStatus,
    setDirty: setDirtyState
  });
}

function setDirtyState(dirty) {
  isDirty = OptionsUiState.applyDirty(elements, document.body, dirty);
}

function markDirty() {
  OptionsUiState.maybeMarkDirty({
    isLoading: isLoadingSettings,
    setDirty: setDirtyState
  });
}

/**
 * Collect current settings from form fields
 */
function getFormSettings() {
  return OptionsFormUtils.read(elements);
}

/**
 * Show status message
 */
function showStatus(message, type = 'info') {
  statusHideTimer = OptionsUiState.showMainStatus({
    currentTimer: statusHideTimer,
    clearTimer: clearTimeout,
    setTimer: setTimeout,
    elements,
    message,
    type
  });
}

/**
 * Show cache-specific status message
 */
function showCacheStatus(message, type = 'info') {
  cacheStatusHideTimer = OptionsUiState.showCacheStatus({
    currentTimer: cacheStatusHideTimer,
    clearTimer: clearTimeout,
    setTimer: setTimeout,
    elements,
    message,
    type
  });
}

/**
 * Show translation test status message
 */
function showTestStatus(message, type = 'info') {
  OptionsUiState.showTestStatus(elements, message, type);
}

/**
 * Escape HTML to prevent unsafe rendering
 */
function escapeHtml(text) {
  return OptionsUiState.escapeHtml(text, document);
}

/**
 * Clear translation test result panel
 */
function clearTranslationTestResult() {
  OptionsDebugController.clear(elements);
}

/**
 * Run translation test through background service worker
 */
async function runTranslationTest(forceRefresh = false) {
  await OptionsDebugController.runTranslationTest(forceRefresh, {
    elements,
    getFormSettings,
    sendMessage: message => chrome.runtime.sendMessage(message),
    showStatus: showTestStatus,
    escapeHtml
  });
}

async function readTestTextAloud() {
  await OptionsDebugController.readTestTextAloud({
    elements,
    sendMessage: message => chrome.runtime.sendMessage(message),
    showStatus: showTestStatus,
    getRate: ttsActions.getRate
  });
}

/**
 * Attach event listeners
 */
function attachEventListeners() {
  OptionsEventBindings.bind(elements, {
    testConnection: serverGuideActions.testConnection,
    toggleServerGuide: serverGuideActions.toggle,
    handleEndpointConfigChange: serverGuideActions.handleEndpointConfigChange,
    loadModels,
    saveSettings: settingsActions.saveSettings,
    swapLanguages,
    resetPrompts: settingsActions.resetPrompts,
    resetAll: settingsActions.resetAll,
    loadCacheStats: cacheActions.loadCacheStats,
    clearCache: cacheActions.clearCache,
    cleanupCache: cacheActions.cleanupCache,
    loadWordCachePage: cacheActions.loadWordCachePage,
    getWordCachePage: () => wordCacheState.page,
    exportWordCacheMarkdown: cacheActions.exportWordCacheMarkdown,
    exportWordCacheCsv: cacheActions.exportWordCacheCsv,
    refreshWordCacheForSourceLang: cacheActions.refreshWordCacheForSourceLang,
    runTranslationTest,
    readTestTextAloud,
    clearTranslationTestResult,
    refreshModelOptionsFromCache,
    updateTtsControlsState: ttsActions.updateTtsControlsState,
    updateTtsSpeedValue: ttsActions.updateTtsSpeedValue,
    loadTtsVoiceOptions: ttsActions.loadTtsVoiceOptions,
    handleUiLanguageSelectionChange: i18nActions.syncControls,
    applyUiLanguage: i18nActions.applyLanguage,
    cancelUiLanguage: i18nActions.cancelGeneration,
    handleHashNavigation: () => OptionsSectionController.openFromHash(document, window.location.hash),
    copyContactEmail: async () => {
      const btn = elements.copyContactEmail;
      if (!btn) return;
      try {
        await navigator.clipboard.writeText('brain_qiu@hotmail.com');
        btn.textContent = UiI18n ? UiI18n.t('common.copied') : 'Copied';
      } catch {
        btn.textContent = UiI18n ? UiI18n.t('common.copyFailed') : 'Copy failed';
      }
      setTimeout(() => { btn.textContent = UiI18n ? UiI18n.t('common.copy') : 'Copy'; }, 1500);
    },
    markDirty,
    isDirty: () => isDirty,
    document,
    window,
    bindNumericFields: OptionsNumericFields.bind.bind(OptionsNumericFields)
  });
}

console.log('Options page script loaded');
