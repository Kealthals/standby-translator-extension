const ContentPopupRenderer = {
  tr(key, params, fallback) {
    return globalThis.UiI18n ? globalThis.UiI18n.t(key, params) : fallback;
  },

  shortcutHint(platform = '', userAgent = '') {
    const isMac = String(platform || '').toUpperCase().includes('MAC') ||
      String(userAgent || '').includes('Mac');
    const shortcut = isMac ? 'Cmd+Shift+X' : 'Ctrl+Shift+X';
    return ContentPopupRenderer.tr('content.shortcutHint', { shortcut }, `Press ${shortcut} to translate selected text`);
  },

  popupClass(settings = {}) {
    return ContentPopupRenderer.safePopupClass(settings);
  },

  safePopupClass(settings = {}) {
    const theme = ['light', 'dark', 'auto'].includes(settings.theme) ? settings.theme : 'auto';
    const fontSize = ['small', 'medium', 'large'].includes(settings.fontSize) ? settings.fontSize : 'medium';
    return `standby-translator-popup ${theme} ${fontSize}`;
  },

  modelName(model) {
    return model
      ? ContentPopupRenderer.tr('common.currentModel', { model }, `Current model: ${model}`)
      : ContentPopupRenderer.tr('common.noModelSelected', {}, 'No model selected');
  },

  header(modelName, escapeHtml, closeLabel = ContentPopupRenderer.tr('common.close', {}, 'Close')) {
    const escapeAttr = (value) => escapeHtml(value)
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
    const escapedModelName = escapeHtml(modelName);
    return `
    <div class="standby-popup-header">
      <div class="standby-popup-heading">
        <div class="standby-popup-title">Standby Translator</div>
        <div class="standby-popup-model" title="${escapeAttr(modelName)}">${escapedModelName}</div>
      </div>
      <button class="standby-close-btn" aria-label="${escapeAttr(closeLabel)}">&times;</button>
    </div>
  `;
  },

  loadingHtml({ modelName, shortcutHint, forceRefresh, escapeHtml }) {
    const statusText = forceRefresh
      ? ContentPopupRenderer.tr('common.retranslating', {}, 'Retranslating...')
      : ContentPopupRenderer.tr('common.translating', {}, 'Translating...');
    return `
      ${ContentPopupRenderer.header(modelName, escapeHtml)}
      <div class="standby-popup-content">
        <div class="standby-loading-state">
          <div class="standby-spinner"></div>
          <p>${escapeHtml(statusText)}</p>
        </div>
      </div>
      <div class="standby-popup-footer">
        <span>${escapeHtml(shortcutHint)}</span>
      </div>
    `;
  },

  translationView({ data = {}, settings = {}, ttsEnabled = false, modelName, shortcutHint, escapeHtml, formatPronunciation }) {
    const ttsTargets = {};
    const noTransText = escapeHtml(ContentPopupRenderer.tr('common.noTranslation', {}, 'No translation returned.'));
    let content = `
      ${ContentPopupRenderer.header(modelName, escapeHtml)}
      <div class="standby-popup-content">
        <div class="standby-result-state">
          ${ContentPopupRenderer.cachedMeta(data, escapeHtml)}
    `;

    if (!data.isWord) {
      content += data.translation
        ? `<div class="standby-translation standby-sentence-translation">${escapeHtml(data.translation)}</div>`
        : `<div class="standby-warning">${noTransText}</div>`;
    } else {
      if (data.originalText) {
        const readLabel = ContentPopupRenderer.tr('common.readOriginal', {}, 'Read original text');
        const ttsButton = ttsEnabled ? ContentPopupRenderer.ttsButton('original', readLabel, escapeHtml) : '';
        if (ttsButton) {
          ttsTargets.original = {
            text: data.originalText,
            lang: ContentPopupRenderer.ttsLang(settings, 'source')
          };
        }
        content += `<div class="standby-original-text${ttsEnabled ? ' standby-text-with-tts' : ''}">"${escapeHtml(data.originalText)}" ${ttsButton}</div>`;
      }

      if (data.translation) {
        content += `<div class="standby-translation">${escapeHtml(data.translation)}</div>`;
      } else {
        content += `<div class="standby-warning">${noTransText}</div>`;
      }

      content += ContentPopupRenderer.baseForm(data.baseForm, data.originalText, escapeHtml);

      const pronunciation = formatPronunciation(data.pronunciation);
      if (pronunciation) {
        content += `<div class="standby-pronunciation">${escapeHtml(pronunciation)}</div>`;
      }

      if (data.partOfSpeech) {
        content += `<div class="standby-part-of-speech"><em>${escapeHtml(data.partOfSpeech)}</em></div>`;
      }

      content += ContentPopupRenderer.synonyms(data.synonyms, escapeHtml);

      if (data.definition) {
        content += `<div class="standby-definition">${escapeHtml(data.definition)}</div>`;
      }

      if (data.example) {
        content += `<div class="standby-example">"${escapeHtml(data.example)}"</div>`;
      }
    }

    if (data.error) {
      content += `<div class="standby-warning">${escapeHtml(data.error)}</div>`;
    }

    const copyLabel = escapeHtml(ContentPopupRenderer.tr('common.copy', {}, 'Copy'));
    const retranslateLabel = escapeHtml(ContentPopupRenderer.tr('common.retranslate', {}, 'Retranslate'));
    content += `
        </div>
      </div>
      <div class="standby-popup-footer standby-popup-footer-actions">
        <div class="standby-popup-action-buttons">
          <button class="standby-copy-btn" type="button">${copyLabel}</button>
          <button class="standby-force-btn" type="button">${retranslateLabel}</button>
        </div>
        <span>${escapeHtml(shortcutHint)}</span>
      </div>
    `;

    return {
      html: content,
      copyText: data.translation || '',
      ttsTargets
    };
  },

  errorHtml({ errorMessage, showRetry, modelName, shortcutHint, escapeHtml }) {
    const retryLabel = escapeHtml(ContentPopupRenderer.tr('common.retry', {}, 'Retry'));
    const retryMarkup = showRetry
      ? `<button class="standby-retry-btn">${retryLabel}</button>`
      : '';

    return `
      ${ContentPopupRenderer.header(modelName, escapeHtml)}
      <div class="standby-popup-content">
        <div class="standby-error-state">
          <p class="standby-error-message">${escapeHtml(errorMessage)}</p>
          ${retryMarkup}
        </div>
      </div>
      <div class="standby-popup-footer">
        <span>${escapeHtml(shortcutHint)}</span>
      </div>
    `;
  },

  cachedMeta(data = {}, escapeHtml) {
    if (!data.fromCache) {
      return '';
    }

    const escapeAttr = (value) => escapeHtml(value)
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
    const cachedText = ContentPopupRenderer.tr('common.cached', {}, 'Cached');
    const title = data.modelName
      ? ContentPopupRenderer.tr('common.cachedModel', { model: data.modelName }, `Cached model: ${data.modelName}`)
      : cachedText;

    return `
    <div class="standby-card-meta">
      <span class="standby-card-cache-badge" title="${escapeAttr(title)}">${escapeHtml(cachedText)}</span>
    </div>
  `;
  },

  baseForm(value, originalText, escapeHtml) {
    const baseForm = String(value || '').trim();
    const original = String(originalText || '').trim();
    if (!baseForm || baseForm.toLocaleLowerCase() === original.toLocaleLowerCase()) return '';
    const label = escapeHtml(ContentPopupRenderer.tr('common.baseForm', {}, 'Base form:'));
    return `
    <div class="standby-base-form">
      <span class="standby-base-form-label">${label}</span>
      <span>${escapeHtml(baseForm)}</span>
    </div>
  `;
  },

  synonyms(value, escapeHtml) {
    if (!Array.isArray(value)) {
      return '';
    }

    const items = value
      .map(item => String(item ?? '').trim())
      .filter(Boolean);

    if (!items.length) {
      return '';
    }

    const label = escapeHtml(ContentPopupRenderer.tr('common.synonyms', {}, 'Synonyms:'));
    return `
    <div class="standby-synonyms">
      <span class="standby-synonyms-label">${label}</span>
      <span class="standby-synonyms-list">${items.map(item => escapeHtml(item)).join(', ')}</span>
    </div>
  `;
  },

  ttsButton(target, label, escapeHtml) {
    const escapeAttr = (value) => escapeHtml(value)
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
    return `
    <button type="button" class="standby-tts-button" data-tts-target="${escapeAttr(target)}" title="${escapeAttr(label)}" aria-label="${escapeAttr(label)}">
      <span aria-hidden="true">🔊</span>
    </button>
  `;
  },

  ttsLang(settings = {}, kind) {
    const lang = kind === 'source' ? settings.sourceLang : settings.targetLang;
    return lang && lang !== 'auto' ? lang : '';
  }
};

globalThis.ContentPopupRenderer = ContentPopupRenderer;
