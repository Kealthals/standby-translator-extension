/**
 * Content Script
 * Handles popup injection and display on web pages
 */

let currentPopup = null;
let currentText = null;
let currentSettings = {};
let outsideClickTimer = null;
let popupAnimationFrame = null;

if (typeof UiLocaleService !== 'undefined' && typeof UiI18n !== 'undefined') {
  UiLocaleService.init(UiI18n, null);
  UiLocaleService.onChanged(state => UiLocaleService.applyStateToI18n(state, UiI18n));
}

document.addEventListener('dblclick', handleAutoTranslateDoubleClick);

function cleanupInvalidatedContext() {
  document.removeEventListener('dblclick', handleAutoTranslateDoubleClick);
}

function sendRuntimeMessageSafely(message) {
  if (!chrome?.runtime?.id) {
    cleanupInvalidatedContext();
    return Promise.resolve(null);
  }
  try {
    const result = chrome.runtime.sendMessage(message);
    if (result && typeof result.catch === 'function') {
      return result.catch((error) => {
        if (/Extension context invalidated/i.test(error?.message || '')) {
          cleanupInvalidatedContext();
        }
        return null;
      });
    }
    return Promise.resolve(result);
  } catch (error) {
    if (/Extension context invalidated/i.test(error?.message || '')) {
      cleanupInvalidatedContext();
    }
    return Promise.resolve(null);
  }
}

function getShortcutHint() {
  return ContentPopupRenderer.shortcutHint(navigator.platform, navigator.userAgent);
}

function handleAutoTranslateDoubleClick(event) {
  if (!chrome?.runtime?.id) {
    cleanupInvalidatedContext();
    return;
  }
  if (event.button !== 0 || currentPopup?.contains(event.target)) {
    return;
  }

  const target = event.target;
  setTimeout(() => {
    if (!selectionContainsTarget(target)) {
      return;
    }

    const text = getSelectedTextWithFormat();
    if (!isSingleWordLikeText(text)) {
      return;
    }

    sendRuntimeMessageSafely({
      type: 'AUTO_TRANSLATE_SELECTION',
      text: text.trim()
    });
  }, 0);
}

function selectionContainsTarget(target) {
  return ContentSelectionUtils.selectionContainsTarget(target, document.activeElement, window.getSelection(), Node);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SHOW_LOADING') {
    currentText = message.text;
    currentSettings = message.settings || {};
    displayLoadingPopup(message.text, message.settings, Boolean(message.forceRefresh));
  } else if (message.type === 'SHOW_TRANSLATION') {
    currentText = message.data?.originalText || currentText;
    currentSettings = message.settings || currentSettings;
    displayTranslationPopup(message.data, message.settings || currentSettings).catch((error) => {
      console.error('Could not display translation popup:', error);
      displayErrorPopup(error.message || String(error), Boolean(currentText), message.settings || currentSettings);
    });
  } else if (message.type === 'SHOW_ERROR') {
    if (typeof message.text === 'string') {
      currentText = message.text;
    }
    displayErrorPopup(message.error, Boolean(currentText), message.settings || currentSettings);
  } else if (message.type === 'GET_SELECTED_TEXT') {
    sendResponse({
      text: getSelectedTextWithFormat()
    });
    return true;
  }
});

function getSelectedTextWithFormat() {
  return ContentSelectionUtils.selectedTextWithFormat(document.activeElement, window.getSelection(), Node);
}

function isSingleWordLikeText(text) {
  return ContentSelectionUtils.isSingleWordLikeText(text);
}

/**
 * Display loading state popup
 */
function displayLoadingPopup(text, settings = {}, forceRefresh = false) {
  removeCurrentPopup({ clearText: false });
  
  const popup = createPopupElement();
  const modelName = formatModelName(SettingsUtils.getInferenceModel(settings));
  popup.className = ContentPopupRenderer.popupClass(settings);
  popup.innerHTML = ContentPopupRenderer.loadingHtml({
    modelName,
    shortcutHint: getShortcutHint(),
    forceRefresh,
    escapeHtml
  });
  
  positionAndShowPopup(popup);
}

/**
 * Display translation result popup
 */
async function displayTranslationPopup(data, settings = {}) {
  removeCurrentPopup({ clearText: false });
  
  const popup = createPopupElement();
  const modelName = formatModelName(SettingsUtils.getInferenceModel(settings));
  popup.className = ContentPopupRenderer.popupClass(settings);
  const ttsEnabled = data.isWord ? await SettingsUtils.shouldRenderTtsControls(settings) : false;
  const view = ContentPopupRenderer.translationView({
    data,
    settings,
    ttsEnabled,
    modelName,
    shortcutHint: getShortcutHint(),
    escapeHtml,
    formatPronunciation: SettingsUtils.formatPronunciation.bind(SettingsUtils)
  });
  
  popup.innerHTML = view.html;
  popup._standbyCopyText = view.copyText;
  popup._standbyTtsTargets = view.ttsTargets;
  popup._standbyTtsSettings = settings;
  positionAndShowPopup(popup);

  if (ttsEnabled && data.isWord && settings.autoReadOnTranslate) {
    speakPopupTts(popup, 'original', { silent: true });
  }
}

/**
 * Display error popup
 */
function displayErrorPopup(errorMessage, showRetry, settings = {}) {
  removeCurrentPopup({ clearText: false });
  
  const popup = createPopupElement();
  popup.className = ContentPopupRenderer.safePopupClass(settings);
  const modelName = formatModelName(SettingsUtils.getInferenceModel(settings));
  popup.innerHTML = ContentPopupRenderer.errorHtml({
    errorMessage,
    showRetry,
    modelName,
    shortcutHint: getShortcutHint(),
    escapeHtml
  });
  
  positionAndShowPopup(popup);
  
  // Add retry handler
  const retryBtn = popup.querySelector('.standby-retry-btn');
  if (retryBtn && currentText) {
    retryBtn.addEventListener('click', () => {
      sendRuntimeMessageSafely({
        type: 'RETRY_TRANSLATION',
        text: currentText
      });
    });
  }
}

function formatModelName(model) {
  return ContentPopupRenderer.modelName(model);
}

/**
 * Create popup DOM element
 */
function createPopupElement() {
  const popup = document.createElement('div');
  popup.className = 'standby-translator-popup';
  popup.id = 'standby-translator-popup';
  return popup;
}

/**
 * Position and show popup
 */
function positionAndShowPopup(popup) {
  document.body.appendChild(popup);
  currentPopup = popup;
  
  const anchorRect = getPopupAnchorRect();
  if (anchorRect) {
    applyPopupPosition(popup, anchorRect);
  }
  
  ContentPopupLifecycle.bindActions(popup, {
    removeCurrentPopup,
    currentText: () => currentText,
    sendMessage: sendRuntimeMessageSafely,
    copyText: (text, button) => clipboardUtils.copyTranslationText(text, button),
    speakTts: speakPopupTts
  });
  
  outsideClickTimer = ContentPopupLifecycle.scheduleOutsideClick({
    setTimer: (callback, delay) => setTimeout(() => {
      outsideClickTimer = null;
      callback();
    }, delay),
    documentRef: document,
    handler: handleOutsideClick
  });
  
  popupAnimationFrame = ContentPopupLifecycle.animateIn({
    requestFrame: callback => requestAnimationFrame(() => {
      popupAnimationFrame = null;
      callback();
    }),
    popup
  });
}

function getPopupAnchorRect() {
  const selection = window.getSelection();
  if (selection?.rangeCount > 0) {
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (hasUsableRect(rect)) {
      return rect;
    }
  }

  const activeElement = document.activeElement;
  if (ContentSelectionUtils.isTextInput(activeElement)) {
    const rect = activeElement.getBoundingClientRect();
    if (hasUsableRect(rect)) {
      return rect;
    }
  }

  return null;
}

function hasUsableRect(rect) {
  return ContentPopupPosition.hasUsableRect(rect);
}

function applyPopupPosition(popup, anchorRect) {
  ContentPopupPosition.apply(
    popup,
    anchorRect,
    { width: window.innerWidth, height: window.innerHeight },
    { x: window.scrollX, y: window.scrollY }
  );
}

/**
 * Handle clicks outside popup
 */
function handleOutsideClick(event) {
  if (ContentPopupLifecycle.shouldCloseForOutsideClick(currentPopup, event)) {
    removeCurrentPopup({ clearText: true });
  }
}

/**
 * Remove current popup
 */
function removeCurrentPopup(options = {}) {
  const { clearText = false } = options;
  const state = { outsideClickTimer, popupAnimationFrame, currentPopup, currentText };
  ContentPopupLifecycle.remove({
    state,
    clearText,
    clearTimer: clearTimeout,
    cancelFrame: cancelAnimationFrame,
    documentRef: document,
    outsideClickHandler: handleOutsideClick
  });
  outsideClickTimer = state.outsideClickTimer;
  popupAnimationFrame = state.popupAnimationFrame;
  currentPopup = state.currentPopup;
  currentText = state.currentText;
}

async function speakPopupTts(popup, target, options = {}) {
  await ContentTtsController.speak(popup, target, options, {
    sendMessage: sendRuntimeMessageSafely,
    showNotice: showInlinePopupNotice
  });
}

function showInlinePopupNotice(popup, message) {
  ContentTtsController.showNotice(popup, message, {
    document,
    setTimer: setTimeout
  });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

console.log('Standby Translator content script loaded');
