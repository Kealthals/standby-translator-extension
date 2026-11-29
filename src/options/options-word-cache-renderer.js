const OptionsWordCacheRenderer = {
  render(elements, state, deps) {
    const view = OptionsCacheViewUtils.wordPageView(state);

    elements.wordCacheSummary.textContent = view.summary;
    elements.wordCachePage.textContent = view.pageLabel;
    elements.wordCachePrev.disabled = view.disablePrevious;
    elements.wordCacheNext.disabled = view.disableNext;
    elements.exportWordCache.disabled = view.disableExport;
    if (elements.exportWordCacheCsv) elements.exportWordCacheCsv.disabled = view.disableExport;

    if (view.empty) {
      elements.wordCacheList.innerHTML = '<div class="word-cache-empty">No cached single words found yet.</div>';
      return;
    }

    elements.wordCacheList.innerHTML = state.entries.map(entry => OptionsWordCacheRenderer.cardHtml(entry, deps)).join('');
  },

  cardHtml(entry, deps) {
    return `
    <article class="word-cache-card">
      <div class="word-cache-card-header">
        <strong>${deps.escapeHtml(entry.originalText)}</strong>
        <span>${OptionsWordCacheRenderer.formatDate(entry.lastAccessed)}</span>
      </div>
      ${entry.modelName ? `<div class="word-cache-model-hint" title="${deps.escapeHtml(`Cached model: ${entry.modelName}`)}">Cached model: ${deps.escapeHtml(entry.modelName)}</div>` : ''}
      <div class="word-cache-translation">${deps.escapeHtml(entry.translation || '(empty)')}</div>
      ${OptionsWordCacheRenderer.baseFormHtml(entry.baseForm, entry.originalText, deps)}
      ${OptionsWordCacheRenderer.pronunciationHtml(entry.pronunciation, deps)}
      ${entry.partOfSpeech ? `<div class="word-cache-muted">${deps.escapeHtml(entry.partOfSpeech)}</div>` : ''}
      ${entry.definition ? `<div class="word-cache-definition">${deps.escapeHtml(entry.definition)}</div>` : ''}
      ${entry.example ? `<div class="word-cache-example">"${deps.escapeHtml(entry.example)}"</div>` : ''}
    </article>
  `;
  },

  baseFormHtml(value, originalText, deps) {
    const baseForm = String(value || '').trim();
    const original = String(originalText || '').trim();
    if (!baseForm || baseForm.toLocaleLowerCase() === original.toLocaleLowerCase()) return '';
    return `<div class="word-cache-base-form"><strong>Base form:</strong> ${deps.escapeHtml(baseForm)}</div>`;
  },

  pronunciationHtml(pronunciation, deps) {
    const value = deps.escapeHtml(deps.formatPronunciation(pronunciation));
    return value ? `<div class="word-cache-muted">${value}</div>` : '';
  },

  formatDate(timestamp) {
    return timestamp ? new Date(timestamp).toLocaleString() : '-';
  }
};

globalThis.OptionsWordCacheRenderer = OptionsWordCacheRenderer;
