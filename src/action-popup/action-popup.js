const elements = {
  root: document.getElementById('quick-popup'),
  form: document.getElementById('translate-form'),
  textarea: document.getElementById('source-text'),
  textCount: document.getElementById('text-count'),
  clearButton: document.getElementById('clear-button'),
  articleModeButton: document.getElementById('article-mode-button'),
  translateButton: document.getElementById('translate-button'),
  statusPanel: document.getElementById('status-panel'),
  resultPanel: document.getElementById('result-panel'),
  helpButton: document.getElementById('help-button'),
  optionsButton: document.getElementById('options-button'),
  swapLanguagesButton: document.getElementById('swap-languages-button'),
  autoTranslateToggle: document.getElementById('auto-translate-toggle'),
  languageSummary: document.getElementById('language-summary'),
  modelSummary: document.getElementById('model-summary')
};

let lastText = '';
let currentSettings = null;
let lastTranslationText = '';
let lastTtsTargets = {};

document.addEventListener('DOMContentLoaded', initializePopup);

async function initializePopup() {
  if (typeof UiLocaleService !== 'undefined') {
    await UiLocaleService.init(UiI18n, document);
    UiLocaleService.onChanged((state) => {
      UiLocaleService.applyStateToI18n(state, UiI18n);
      UiI18n.translateDocument(document);
      updateTextState();
      if (currentSettings) {
        updateLanguageSummary(currentSettings);
        updateModelSummary(currentSettings);
      }
    });
  }
  elements.textarea.focus();
  updateTextState();

  elements.form.addEventListener('submit', handleTranslate);
  elements.textarea.addEventListener('input', updateTextState);
  elements.textarea.addEventListener('keydown', handleTextareaKeydown);
  elements.clearButton.addEventListener('click', clearInput);
  elements.articleModeButton.addEventListener('click', openArticleMode);
  elements.swapLanguagesButton.addEventListener('click', swapLanguages);
  elements.helpButton?.addEventListener('click', openHelpAbout);
  elements.optionsButton.addEventListener('click', () => chrome.runtime.openOptionsPage());

  await loadSettingsSummary();
  elements.autoTranslateToggle.addEventListener('change', updateAutoTranslateMode);
  elements.autoTranslateToggle.disabled = false;
}

function openHelpAbout() {
  chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html#help-about') });
  window.close();
}

function openArticleMode() {
  chrome.tabs.create({ url: chrome.runtime.getURL('article/article.html') });
  window.close();
}

async function loadSettingsSummary() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
    const settings = response?.settings;
    if (!settings) {
      return;
    }

    currentSettings = settings;
    elements.root.classList.add(settings.theme || 'auto', settings.fontSize || 'medium');
    elements.autoTranslateToggle.checked = Boolean(settings.autoTranslateOnDoubleClick);
    updateLanguageSummary(settings);
    updateModelSummary(settings);
  } catch (error) {
    console.warn('Unable to load settings summary:', error);
    const unavailable = typeof UiI18n !== 'undefined' ? UiI18n.t('common.modelUnavailable') : 'Current model: Unavailable';
    elements.modelSummary.textContent = unavailable;
    elements.modelSummary.title = unavailable;
  }
}

function popupT(key, fallback) {
  return typeof UiI18n !== 'undefined' ? UiI18n.t(key) : fallback;
}

async function swapLanguages() {
  if (!currentSettings) {
    showStatus(popupT('popup.languagesLoading', 'Language settings are still loading.'), 'notice');
    return;
  }

  if (currentSettings.sourceLang === 'auto') {
    showStatus(popupT('popup.chooseSourceBeforeSwap', 'Choose a specific source language before switching.'), 'notice');
    return;
  }

  try {
    elements.swapLanguagesButton.disabled = true;
    const response = await chrome.runtime.sendMessage({ type: 'SWAP_LANGUAGES' });

    if (!response?.success) {
      throw new Error(response?.error || 'Could not switch languages');
    }

    currentSettings = {
      ...currentSettings,
      sourceLang: response.sourceLang,
      targetLang: response.targetLang
    };
    updateLanguageSummary(currentSettings);
    elements.resultPanel.hidden = true;
    elements.resultPanel.innerHTML = '';
    showStatus(popupT('popup.languagesSwitched', 'Languages switched.'), 'notice');
  } catch (error) {
    showStatus(error.message || String(error), 'notice');
  } finally {
    elements.swapLanguagesButton.disabled = false;
  }
}

async function updateAutoTranslateMode() {
  const enabled = elements.autoTranslateToggle.checked;

  try {
    elements.autoTranslateToggle.disabled = true;
    const response = await chrome.runtime.sendMessage({
      type: 'SET_AUTO_TRANSLATE_MODE',
      enabled
    });

    if (!response?.success) {
      throw new Error(response?.error || 'Could not update auto-translation');
    }

    if (currentSettings) {
      currentSettings = {
        ...currentSettings,
        autoTranslateOnDoubleClick: enabled
      };
    }
    showStatus(
      enabled
        ? popupT('popup.autoEnabled', 'Auto-translation enabled.')
        : popupT('popup.autoDisabled', 'Auto-translation disabled.'),
      'notice'
    );
  } catch (error) {
    elements.autoTranslateToggle.checked = !enabled;
    showStatus(error.message || String(error), 'error');
  } finally {
    elements.autoTranslateToggle.disabled = false;
  }
}

function updateLanguageSummary(settings) {
  elements.languageSummary.textContent = ActionPopupRenderer.languageSummary(settings);
}

function updateModelSummary(settings) {
  const modelSummary = ActionPopupRenderer.modelSummary(settings, SettingsUtils.getInferenceModel.bind(SettingsUtils));
  elements.modelSummary.textContent = modelSummary;
  elements.modelSummary.title = modelSummary;
}

function handleTextareaKeydown(event) {
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault();
    elements.form.requestSubmit();
  }
}

async function handleTranslate(event) {
  event.preventDefault();
  translateCurrentText(false);
}

async function translateCurrentText(forceRefresh = false) {
  const text = elements.textarea.value.trim();
  if (!text) {
    showStatus(popupT('popup.enterTextNotice', 'Paste or type text to translate.'), 'notice');
    elements.textarea.focus();
    return;
  }

  lastText = text;
  setLoading(true, forceRefresh);
  showStatus(forceRefresh ? popupT('common.retranslating', 'Retranslating...') : popupT('common.translating', 'Translating...'), 'loading');
  elements.resultPanel.hidden = true;
  elements.resultPanel.innerHTML = '';

  try {
    const response = await chrome.runtime.sendMessage({
      type: 'QUICK_TRANSLATION',
      text,
      forceRefresh
    });

    if (!response?.success) {
      throw new Error(response?.error || 'Translation failed');
    }

    currentSettings = {
      ...(currentSettings || {}),
      ...(response.settings || {})
    };
    await renderResult(response.data, response.debug);
    clearStatus();
  } catch (error) {
    showError(error.message || String(error));
  } finally {
    setLoading(false, false);
  }
}

function updateTextState() {
  const state = ActionPopupRenderer.textState(elements.textarea.value);
  elements.textCount.textContent = state.label;
  elements.clearButton.disabled = state.isEmpty;
  elements.translateButton.disabled = state.isEmpty;
  elements.textarea.classList.toggle('long-input', state.isLong);
}

function clearInput() {
  elements.textarea.value = '';
  elements.textarea.focus();
  updateTextState();
  clearStatus();
  elements.resultPanel.hidden = true;
  elements.resultPanel.innerHTML = '';
}

function setLoading(isLoading, forceRefresh = false) {
  elements.translateButton.disabled = isLoading || !elements.textarea.value.trim();
  elements.translateButton.textContent = isLoading
    ? (forceRefresh ? popupT('common.retranslating', 'Retranslating...') : popupT('common.translating', 'Translating...'))
    : popupT('popup.translateBtn', 'Translate');
  elements.textarea.disabled = isLoading;
  elements.clearButton.disabled = isLoading || !elements.textarea.value;
}

function showStatus(message, type) {
  elements.statusPanel.className = `status-panel ${type}`;
  elements.statusPanel.innerHTML = ActionPopupRenderer.statusHtml(message, type, escapeHtml);
}

function clearStatus() {
  elements.statusPanel.className = 'status-panel';
  elements.statusPanel.innerHTML = '';
}

function showError(message) {
  elements.statusPanel.className = 'status-panel error';
  elements.statusPanel.innerHTML = ActionPopupRenderer.errorHtml(message, escapeHtml);

  document.getElementById('retry-button')?.addEventListener('click', () => {
    if (lastText) {
      elements.form.requestSubmit();
    }
  });
}

async function renderResult(data, debug = {}) {
  const ttsEnabled = data.isWord ? await SettingsUtils.shouldRenderTtsControls(currentSettings) : false;
  const rendered = ActionPopupRenderer.result(data, {
    ttsEnabled,
    settings: currentSettings,
    escapeHtml,
    formatPronunciation: SettingsUtils.formatPronunciation.bind(SettingsUtils)
  });
  lastTtsTargets = rendered.targets;
  elements.resultPanel.innerHTML = rendered.html;
  elements.resultPanel.hidden = false;
  lastTranslationText = data.translation || '';

  document.getElementById('force-translate-button')?.addEventListener('click', () => {
    translateCurrentText(true);
  });

  elements.resultPanel.querySelectorAll('[data-tts-target]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      speakTtsTarget(button.dataset.ttsTarget);
    });
  });

  const copyButton = document.getElementById('copy-translation-button');
  if (copyButton) {
    copyButton.disabled = !lastTranslationText;
    copyButton.addEventListener('click', async () => {
      await clipboardUtils.copyTranslationText(lastTranslationText, copyButton);
    });
  }

  if (ttsEnabled && data.isWord && currentSettings?.autoReadOnTranslate) {
    speakTtsTarget('original', { silent: true });
  }
}

async function speakTtsTarget(target, options = {}) {
  const item = lastTtsTargets[target];
  if (!item) {
    return;
  }

  try {
    const response = await chrome.runtime.sendMessage({
      type: 'TTS_SPEAK',
      text: item.text,
      lang: item.lang,
      rate: currentSettings?.ttsSpeed,
      voiceName: currentSettings?.ttsVoiceName
    });

    if (!response?.success && !response?.debounced && !options.silent) {
      showStatus(response?.error || popupT('popup.ttsFailed', 'Could not play pronunciation.'), 'notice');
    }
  } catch (error) {
    if (!options.silent) {
      showStatus(error?.message || String(error), 'notice');
    }
  }
}

function escapeHtml(text) {
  return ActionPopupRenderer.escapeHtml(text, document);
}
