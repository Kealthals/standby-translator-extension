/** Pure rendering helpers for the browser-action quick translation popup. */
const ActionPopupRenderer = {
  tr(key, params, fallback) {
    return globalThis.UiI18n ? globalThis.UiI18n.t(key, params) : fallback;
  },

  escapeHtml(text, documentRef = document) {
    const div = documentRef.createElement('div');
    div.textContent = String(text ?? '');
    return div.innerHTML
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  },

  formatLanguage(language) {
    if (!language || language === 'auto') {
      return ActionPopupRenderer.tr('lang.autoShort', {}, 'Auto');
    }
    return language.toUpperCase();
  },

  languageSummary(settings = {}) {
    return `${ActionPopupRenderer.formatLanguage(settings.sourceLang)} -> ${ActionPopupRenderer.formatLanguage(settings.targetLang)}`;
  },

  modelSummary(settings = {}, getInferenceModel) {
    const inferenceModel = getInferenceModel(settings);
    return inferenceModel
      ? ActionPopupRenderer.tr('common.currentModel', { model: inferenceModel }, `Current model: ${inferenceModel}`)
      : ActionPopupRenderer.tr('common.noModelSelected', {}, 'No model selected');
  },

  textState(text = '') {
    const count = text.length;
    const formatted = count.toLocaleString();
    const label = count === 1
      ? ActionPopupRenderer.tr('popup.charCountOne', { count: formatted }, `${formatted} character`)
      : ActionPopupRenderer.tr('popup.charCountMany', { count: formatted }, `${formatted} characters`);
    return {
      count,
      label,
      isEmpty: count === 0,
      isLong: count > 600
    };
  },

  statusHtml(message, type, escapeHtml = ActionPopupRenderer.escapeHtml) {
    return type === 'loading'
      ? `<span class="spinner" aria-hidden="true"></span><span>${escapeHtml(message)}</span>`
      : escapeHtml(message);
  },

  errorHtml(message, escapeHtml = ActionPopupRenderer.escapeHtml) {
    const retryLabel = escapeHtml(ActionPopupRenderer.tr('common.retry', {}, 'Retry'));
    return `
    <p>${escapeHtml(message)}</p>
    <button type="button" id="retry-button" class="secondary-button">${retryLabel}</button>
  `;
  },

  cacheBadge(modelName, escapeHtml = ActionPopupRenderer.escapeHtml) {
    const cachedText = ActionPopupRenderer.tr('common.cached', {}, 'Cached');
    const title = modelName
      ? ActionPopupRenderer.tr('common.cachedModel', { model: modelName }, `Cached model: ${modelName}`)
      : cachedText;
    return `<span class="cache-badge" title="${escapeHtml(title)}">${escapeHtml(cachedText)}</span>`;
  },

  ttsButton(target, label, escapeHtml = ActionPopupRenderer.escapeHtml) {
    return `
    <button type="button" class="tts-button" data-tts-target="${escapeHtml(target)}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">
      <span aria-hidden="true">🔊</span>
    </button>
  `;
  },

  ttsLang(settings = {}, kind) {
    const lang = kind === 'source' ? settings.sourceLang : settings.targetLang;
    return lang && lang !== 'auto' ? lang : '';
  },

  originalText(text, { ttsEnabled = false, settings = {}, escapeHtml = ActionPopupRenderer.escapeHtml } = {}) {
    if (!text) {
      return { html: '', targets: {} };
    }

    const escapedText = escapeHtml(text);
    const readLabel = ActionPopupRenderer.tr('common.readOriginal', {}, 'Read original text');
    const summaryLabel = escapeHtml(ActionPopupRenderer.tr('common.originalText', {}, 'Original text'));
    const ttsButton = ttsEnabled ? ActionPopupRenderer.ttsButton('original', readLabel, escapeHtml) : '';
    const targets = ttsEnabled
      ? { original: { text, lang: ActionPopupRenderer.ttsLang(settings, 'source') } }
      : {};

    if (text.length > 180 || text.includes('\n')) {
      if (!ttsButton) {
        return {
          targets,
          html: `
        <details class="original-details">
          <summary>${summaryLabel}</summary>
          <div class="original-text long">${escapedText}</div>
        </details>
      `
        };
      }

      return {
        targets,
        html: `
      <div class="original-details-with-tts">
        <details class="original-details">
          <summary>${summaryLabel}</summary>
          <div class="original-text long">${escapedText}</div>
        </details>
        ${ttsButton}
      </div>
    `
      };
    }

    return {
      targets,
      html: `<div class="original-text${ttsEnabled ? ' text-with-tts' : ''}">"${escapedText}" ${ttsButton}</div>`
    };
  },

  sentenceResult(data = {}, escapeHtml = ActionPopupRenderer.escapeHtml) {
    const noTrans = escapeHtml(ActionPopupRenderer.tr('common.noTranslation', {}, 'No translation returned.'));
    return data.translation
      ? `<div class="translation sentence-translation">${escapeHtml(data.translation)}</div>`
      : `<div class="empty-result">${noTrans}</div>`;
  },

  wordResult(data = {}, { escapeHtml = ActionPopupRenderer.escapeHtml, formatPronunciation = value => value } = {}) {
    let content = '';

    if (data.translation) {
      content += `<div class="translation">${escapeHtml(data.translation)}</div>`;
    }

    content += ActionPopupRenderer.baseForm(data.baseForm, data.originalText, escapeHtml);

    const pronunciation = formatPronunciation(data.pronunciation);
    if (pronunciation) {
      content += `<div class="pronunciation">${escapeHtml(pronunciation)}</div>`;
    }

    if (data.partOfSpeech) {
      content += `<div class="part-of-speech"><em>${escapeHtml(data.partOfSpeech)}</em></div>`;
    }

    content += ActionPopupRenderer.synonyms(data.synonyms, escapeHtml);

    if (data.definition) {
      content += `<div class="definition">${escapeHtml(data.definition)}</div>`;
    }

    if (data.example) {
      content += `<div class="example">"${escapeHtml(data.example)}"</div>`;
    }

    const noTrans = escapeHtml(ActionPopupRenderer.tr('common.noTranslation', {}, 'No translation returned.'));
    return content || `<div class="empty-result">${noTrans}</div>`;
  },

  baseForm(value, originalText, escapeHtml = ActionPopupRenderer.escapeHtml) {
    const baseForm = String(value || '').trim();
    const original = String(originalText || '').trim();
    if (!baseForm || baseForm.toLocaleLowerCase() === original.toLocaleLowerCase()) return '';
    const label = escapeHtml(ActionPopupRenderer.tr('common.baseForm', {}, 'Base form:'));
    return `<div class="base-form"><span class="base-form-label">${label}</span> ${escapeHtml(baseForm)}</div>`;
  },

  synonyms(value, escapeHtml = ActionPopupRenderer.escapeHtml) {
    if (!Array.isArray(value)) {
      return '';
    }

    const items = value
      .map(item => String(item ?? '').trim())
      .filter(Boolean);

    if (!items.length) {
      return '';
    }

    const label = escapeHtml(ActionPopupRenderer.tr('common.synonyms', {}, 'Synonyms:'));
    return `<div class="synonyms"><span class="synonyms-label">${label}</span> ${items.map(item => escapeHtml(item)).join(', ')}</div>`;
  },

  result(data = {}, {
    ttsEnabled = false,
    settings = {},
    escapeHtml = ActionPopupRenderer.escapeHtml,
    formatPronunciation
  } = {}) {
    const original = data.isWord
      ? ActionPopupRenderer.originalText(data.originalText, { ttsEnabled, settings, escapeHtml })
      : { html: '', targets: {} };
    const resultHtml = data.isWord
      ? ActionPopupRenderer.wordResult(data, { escapeHtml, formatPronunciation })
      : ActionPopupRenderer.sentenceResult(data, escapeHtml);
    const cacheBadge = data.fromCache ? ActionPopupRenderer.cacheBadge(data.modelName, escapeHtml) : '';
    const modeLabel = escapeHtml(data.isWord
      ? ActionPopupRenderer.tr('common.word', {}, 'Word')
      : ActionPopupRenderer.tr('common.sentence', {}, 'Sentence'));
    const copyLabel = escapeHtml(ActionPopupRenderer.tr('common.copy', {}, 'Copy'));
    const retranslateLabel = escapeHtml(ActionPopupRenderer.tr('common.retranslate', {}, 'Retranslate'));

    return {
      targets: original.targets,
      html: `
    <div class="result-heading">
      <span>${modeLabel}</span>
      <div class="result-actions">
        ${cacheBadge}
        <button type="button" id="copy-translation-button" class="secondary-button compact-button">${copyLabel}</button>
        <button type="button" id="force-translate-button" class="secondary-button compact-button">${retranslateLabel}</button>
      </div>
    </div>
    ${original.html}
    <div class="result-scroll">
      ${resultHtml}
      ${data.error ? `<div class="warning">${escapeHtml(data.error)}</div>` : ''}
    </div>
  `
    };
  }
};

globalThis.ActionPopupRenderer = ActionPopupRenderer;
