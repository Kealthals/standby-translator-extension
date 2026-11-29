const OptionsDebugController = {
  clear(elements) {
    elements.testTranslationStatus.textContent = '';
    elements.testTranslationStatus.className = '';
    elements.testTranslationResult.innerHTML = '';
    elements.testTranslationResult.style.display = 'none';
  },

  resultHtml(response, escapeHtml) {
    const result = TranslationDebugUtils.normalizeResult(response);

    return `
    <div class="test-result-meta">
      Model: ${escapeHtml(result.model)} | Endpoint Type: ${escapeHtml(result.endpointType)} | Endpoint: ${escapeHtml(result.endpoint)} | Type: ${escapeHtml(result.type)} | Source: ${escapeHtml(result.source)} | Bypass Cache: ${escapeHtml(result.bypassCache)} | Duration: ${escapeHtml(result.durationMs)}ms
    </div>
    <div class="test-result-item">
      <span class="test-result-label">Translation:</span>
      <span class="test-result-value">${escapeHtml(result.translation)}</span>
    </div>
    <div class="test-result-item">
      <span class="test-result-label">Base Form:</span>
      <span class="test-result-value">${escapeHtml(result.baseForm)}</span>
    </div>
    <div class="test-result-item">
      <span class="test-result-label">Pronunciation:</span>
      <span class="test-result-value">${escapeHtml(result.pronunciation)}</span>
    </div>
    <div class="test-result-item">
      <span class="test-result-label">Part of Speech:</span>
      <span class="test-result-value">${escapeHtml(result.partOfSpeech)}</span>
    </div>
    <div class="test-result-item">
      <span class="test-result-label">Definition:</span>
      <span class="test-result-value">${escapeHtml(result.definition)}</span>
    </div>
    <div class="test-result-item">
      <span class="test-result-label">Example:</span>
      <span class="test-result-value">${escapeHtml(result.example)}</span>
    </div>
    ${result.parseWarning ? `<div class="test-result-item"><span class="test-result-label">Parse Warning:</span><span class="test-result-value">${escapeHtml(result.parseWarning)}</span></div>` : ''}
  `;
  },

  renderResult(elements, response, escapeHtml) {
    elements.testTranslationResult.innerHTML = OptionsDebugController.resultHtml(response, escapeHtml);
    elements.testTranslationResult.style.display = 'block';
  },

  async runTranslationTest(forceRefresh, deps) {
    const text = deps.elements.testTranslationText.value.trim();

    if (!text) {
      deps.showStatus('Please enter text for translation test', 'warning');
      return;
    }

    try {
      deps.elements.testTranslation.disabled = true;
      deps.elements.retestTranslation.disabled = true;
      deps.showStatus(forceRefresh ? 'Force re-translating test...' : 'Running translation test...', 'info');

      const response = await deps.sendMessage(
        TranslationDebugUtils.buildRequest(text, deps.getFormSettings(), forceRefresh)
      );

      if (!response || !response.success) {
        throw new Error(response?.error || 'Unknown translation test error');
      }

      OptionsDebugController.renderResult(deps.elements, response, deps.escapeHtml);
      deps.showStatus(forceRefresh ? '✅ Force re-translation test completed' : '✅ Translation test completed', 'success');
    } catch (error) {
      deps.showStatus(`❌ Translation test failed: ${error.message}`, 'error');
    } finally {
      deps.elements.testTranslation.disabled = false;
      deps.elements.retestTranslation.disabled = false;
    }
  },

  async readTestTextAloud(deps) {
    const text = deps.elements.testTranslationText.value.trim();

    if (!text) {
      deps.showStatus('Please enter text to read.', 'warning');
      return;
    }

    if (!deps.elements.enableTTS.checked) {
      deps.showStatus('Enable TTS before reading test text.', 'warning');
      deps.elements.enableTTS.focus();
      return;
    }

    try {
      deps.elements.readTestText.disabled = true;
      deps.showStatus('Reading test text...', 'info');

      const response = await deps.sendMessage({
        type: 'TTS_SPEAK',
        text,
        lang: deps.elements.sourceLang.value,
        rate: deps.getRate(),
        voiceName: deps.elements.ttsVoiceName.value,
        settings: { enableTTS: true }
      });

      if (!response?.success) {
        throw new Error(response?.debounced ? 'Please wait before reading again.' : response?.error || 'Could not read test text.');
      }

      deps.showStatus('✅ Reading test text', 'success');
    } catch (error) {
      deps.showStatus(`❌ TTS test failed: ${error?.message || String(error)}`, 'error');
    } finally {
      deps.elements.readTestText.disabled = false;
    }
  }
};

globalThis.OptionsDebugController = OptionsDebugController;
