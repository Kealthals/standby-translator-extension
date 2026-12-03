/** DOM rendering for progressive article chunk states and Markdown views. */
const ArticleResultView = {
  tr(key, params, fallback) {
    return globalThis.UiI18n ? globalThis.UiI18n.t(key, params) : fallback;
  },

  preserveViewportAbove(output, element, mutateFn) {
    if (typeof element?.getBoundingClientRect !== 'function') {
      mutateFn();
      return;
    }
    const useInnerScroll = Boolean(output && output.scrollHeight > output.clientHeight && output.scrollTop > 0);
    const viewportTop = useInnerScroll && typeof output.getBoundingClientRect === 'function'
      ? output.getBoundingClientRect().top
      : 0;
    const beforeRect = element.getBoundingClientRect();
    if (beforeRect.bottom > viewportTop) {
      mutateFn();
      return;
    }
    const prevHeight = beforeRect.height;
    mutateFn();
    const delta = element.getBoundingClientRect().height - prevHeight;
    if (!delta) return;
    if (useInnerScroll) output.scrollTop += delta;
    else globalThis.window?.scrollBy?.(0, delta);
  },

  populateLanguages(sourceSelect, targetSelect, languages) {
    const options = Object.entries(languages)
      .map(([code, name]) => {
        const display = globalThis.UiI18n ? globalThis.UiI18n.languageName(code, name) : name;
        return `<option value="${code}" data-default-label="${name}">${display}</option>`;
      })
      .join('');
    sourceSelect.innerHTML = options;
    targetSelect.innerHTML = options;
  },

  applyAppearance(rootElement, appElement, settings = {}) {
    const theme = settings.theme || 'auto';
    const fontSize = settings.fontSize || 'medium';
    rootElement.dataset.theme = theme;
    appElement.classList.remove('light', 'dark', 'auto', 'small', 'medium', 'large');
    appElement.classList.add(theme, fontSize);
  },

  setModelOptions(select, models, selected, escapeHtml) {
    const names = ArticleTranslationUtils.normalizeModelNames(models);
    if (selected && !names.includes(selected)) names.unshift(selected);
    select.innerHTML = names
      .map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
      .join('');
    select.value = selected || names[0] || '';
  },

  updateStrategy(strategyElement, translateButton, strategy, running, hasText) {
    strategyElement.textContent = strategy.label;
    strategyElement.classList.toggle('incompatible', !strategy.compatible);
    translateButton.disabled = running || !hasText || !strategy.compatible;
  },

  chunkElement(output, index) {
    return output.querySelector(`[data-chunk-index="${index}"]`);
  },

  renderPlaceholders(output, chunks) {
    output.innerHTML = chunks.map((_, index) => {
      const text = this.tr('article.waitingChunk', { current: index + 1, total: chunks.length }, `Waiting · chunk ${index + 1} of ${chunks.length}`);
      return `
      <section class="translation-chunk waiting" data-chunk-index="${index}">
        <span class="chunk-state">${text}</span>
      </section>`;
    }).join('');
  },

  markChunk(output, index, status, content) {
    const element = this.chunkElement(output, index);
    this.preserveViewportAbove(output, element, () => {
      element.className = `translation-chunk ${status}`;
      element.textContent = content;
    });
  },

  populateRenderedMarkdown(rendered, markdown, documentRef, markdownRenderer) {
    rendered.innerHTML = markdownRenderer.render(markdown);
    if (rendered.innerHTML.includes('<table')) {
      rendered.querySelectorAll('table').forEach(table => {
        const wrapper = documentRef.createElement('div');
        wrapper.className = 'markdown-table-wrap';
        table.replaceWith(wrapper);
        wrapper.append(table);
      });
    }
    rendered.querySelectorAll('a').forEach(link => {
      if (!link.getAttribute('href')) {
        link.replaceWith(...link.childNodes);
        return;
      }
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    });
  },

  renderStreaming(output, index, label, partialText, documentRef, options = {}) {
    if (!partialText) return;
    const element = this.chunkElement(output, index);
    const { mode = 'rendered', markdownRenderer = null } = options;

    this.preserveViewportAbove(output, element, () => {
      if (!markdownRenderer) {
        let statusNode = element.querySelector?.('.chunk-stream-status');
        let previewNode = element.querySelector?.('.chunk-stream-preview');
        if (!statusNode || !previewNode) {
          element.className = 'translation-chunk active streaming';
          element.innerHTML = '';
          statusNode = documentRef.createElement('div');
          statusNode.className = 'chunk-state chunk-stream-status';
          previewNode = documentRef.createElement('div');
          previewNode.className = 'chunk-stream-preview';
          element.append(statusNode, previewNode);
        }
        statusNode.textContent = label;
        previewNode.textContent = partialText;
        return;
      }

      const bodySelector = mode === 'markdown' ? '.markdown-source' : '.markdown-body';
      let statusNode = element.querySelector?.('.chunk-stream-status');
      let bodyNode = element.querySelector?.(bodySelector);
      if (!statusNode || !bodyNode) {
        element.className = 'translation-chunk active streaming';
        element.innerHTML = '';
        const toolbar = documentRef.createElement('div');
        toolbar.className = 'chunk-toolbar';
        statusNode = documentRef.createElement('span');
        statusNode.className = 'chunk-index-label chunk-stream-status';
        toolbar.append(statusNode);
        bodyNode = documentRef.createElement(mode === 'markdown' ? 'pre' : 'div');
        bodyNode.className = mode === 'markdown' ? 'markdown-source' : 'markdown-body';
        element.append(toolbar, bodyNode);
      }
      statusNode.textContent = label;
      if (mode === 'markdown') {
        bodyNode.textContent = partialText;
      } else {
        this.populateRenderedMarkdown(bodyNode, partialText, documentRef, markdownRenderer);
      }
    });
  },

  renderCompleted(output, index, translation, mode, documentRef, markdownRenderer, options = {}) {
    const element = this.chunkElement(output, index);
    this.preserveViewportAbove(output, element, () => {
      element.className = 'translation-chunk complete';
      element.innerHTML = '';

      if (typeof options.onRetranslate === 'function') {
        const toolbar = documentRef.createElement('div');
        toolbar.className = 'chunk-toolbar';
        const label = documentRef.createElement('span');
        label.className = 'chunk-index-label';
        label.textContent = options.totalChunks
          ? this.tr('article.chunkIndex', { current: index + 1, total: options.totalChunks }, `Chunk ${index + 1} of ${options.totalChunks}`)
          : `Chunk ${index + 1}`;
        const button = documentRef.createElement('button');
        button.type = 'button';
        button.className = 'chunk-retranslate-button';
        button.textContent = this.tr('common.retranslate', {}, 'Retranslate');
        button.disabled = Boolean(options.running);
        button.addEventListener('click', () => options.onRetranslate(index));
        toolbar.append(label, button);
        element.append(toolbar);
      }

      if (mode === 'markdown') {
        const source = documentRef.createElement('pre');
        source.className = 'markdown-source';
        source.textContent = translation;
        element.append(source);
        return;
      }

      const rendered = documentRef.createElement('div');
      rendered.className = 'markdown-body';
      this.populateRenderedMarkdown(rendered, translation, documentRef, markdownRenderer);
      element.append(rendered);
    });
  },

  setRetranslateDisabled(output, disabled) {
    output.querySelectorAll?.('.chunk-retranslate-button').forEach(button => {
      button.disabled = Boolean(disabled);
    });
  },

  markFailed(output, index, escapedMessage, onRetry) {
    const element = this.chunkElement(output, index);
    this.preserveViewportAbove(output, element, () => {
      element.className = 'translation-chunk failed';
      const retryText = this.tr('article.retryChunk', {}, 'Retry chunk');
      element.innerHTML = `<div class="chunk-error"><span>${escapedMessage}</span><button class="secondary-button retry-chunk-button" type="button">${retryText}</button></div>`;
      element.querySelector('button').addEventListener('click', () => onRetry(index));
    });
  },

  updateModeButtons(renderedButton, markdownButton, mode) {
    const rendered = mode === 'rendered';
    renderedButton.classList.toggle('active', rendered);
    markdownButton.classList.toggle('active', !rendered);
    renderedButton.setAttribute('aria-pressed', String(rendered));
    markdownButton.setAttribute('aria-pressed', String(!rendered));
  },

  updateLayoutMode(workspace, toggleButton, layoutMode) {
    const full = layoutMode === 'full';
    workspace?.classList?.toggle('full-result-view', full);
    if (!toggleButton) return;
    toggleButton.classList.toggle('active', full);
    toggleButton.setAttribute('aria-pressed', String(full));
    toggleButton.textContent = full
      ? this.tr('article.splitView', {}, 'Split view')
      : this.tr('article.fullView', {}, 'Full view');
  },

  applyControlsState(elements, actions, running, hasText) {
    elements.source.disabled = running;
    elements.model.disabled = running;
    elements.refreshModels.disabled = running;
    elements.sourceLanguage.disabled = running;
    elements.targetLanguage.disabled = running;
    elements.swapLanguages.disabled = running;
    elements.clear.disabled = running || !hasText;
    elements.translate.disabled = actions.translateDisabled;
    elements.translate.textContent = actions.translateLabel;
    elements.resume.hidden = actions.resumeHidden;
    elements.resume.textContent = actions.resumeLabel;
    elements.stop.hidden = !running;
    this.setRetranslateDisabled(elements.output, running);
  },

  setStatus(statusElement, message = '', type = '') {
    this.preserveViewportAbove(null, statusElement, () => {
      statusElement.className = type ? `status-banner ${type}` : 'status-banner';
      statusElement.textContent = message;
    });
  },

  setExportDisabled(elements, disabled) {
    elements.copy.disabled = Boolean(disabled);
    if (elements.download) elements.download.disabled = Boolean(disabled);
  },

  resetWorkspace(elements) {
    const emptyText = this.tr('article.emptyOutput', {}, 'Translated chunks will appear here as they finish.');
    elements.source.value = '';
    elements.output.innerHTML = `<div class="empty-state"><p data-i18n="article.emptyOutput">${emptyText}</p></div>`;
    elements.progress.textContent = this.tr('article.waitingSource', {}, 'Waiting for source text');
    this.setExportDisabled(elements, true);
    elements.copy.textContent = this.tr('article.copyCompleted', {}, 'Copy completed');
  }
};

globalThis.ArticleResultView = ArticleResultView;
