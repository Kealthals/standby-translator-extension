/** Interactive UI controller for the collapsible Local Server Setup & Troubleshooter in Options. */
const OptionsServerGuideController = {
  tr(i18n, key, fallback) {
    return i18n ? i18n.t(key) : fallback;
  },

  stepIcon(state) {
    if (state === 'pass') return '✓';
    if (state === 'warn') return '!';
    if (state === 'fail') return '✕';
    return '•';
  },

  createActions(elements, deps = {}) {
    const {
      guideUtils = globalThis.OptionsServerGuideUtils,
      i18n = globalThis.UiI18n,
      runtimeId = '',
      platformHint = '',
      fetchImpl = globalThis.fetch,
      copyText = text => globalThis.navigator?.clipboard?.writeText?.(text),
      setTimer = globalThis.setTimeout?.bind(globalThis),
      escapeHtml = s => String(s),
      showStatus = () => {},
      hasVerifiedModels = () => Boolean(elements.modelSelect?.value),
      onModelsDiscovered = async () => {}
    } = deps;

    const extensionOrigin = guideUtils.resolveExtensionOrigin(runtimeId);
    let activePlatform = guideUtils.detectPlatform(platformHint);
    let expanded = true;
    let userOpenedManually = false;
    let hasLiveDiagnostics = false;
    let currentSteps = guideUtils.initialDiagnosticSteps(extensionOrigin);
    let guideState = 'setup'; // 'setup' | 'ready' | 'action'

    const syncExpandedDom = () => {
      if (!elements.serverGuideToggle || !elements.serverGuideBody) return;
      elements.serverGuideToggle.setAttribute('aria-expanded', String(expanded));
      elements.serverGuideBody.hidden = !expanded;
      elements.serverGuideCard?.classList?.toggle('collapsed', !expanded);
    };

    const syncPillDom = () => {
      const pill = elements.serverGuideBadge;
      if (!pill) return;
      if (guideState === 'ready') {
        pill.textContent = this.tr(i18n, 'options.guideStatusReady', 'Ready');
        pill.className = 'server-guide-pill status-ready';
      } else if (guideState === 'action') {
        pill.textContent = this.tr(i18n, 'options.guideStatusAction', 'Action needed');
        pill.className = 'server-guide-pill status-action';
      } else {
        pill.textContent = this.tr(i18n, 'options.guideStatusSetup', 'Setup guide');
        pill.className = 'server-guide-pill status-setup';
      }
    };

    const renderDiagnostics = (steps = currentSteps) => {
      currentSteps = steps;
      if (!elements.serverDiagnosticSteps) return;
      elements.serverDiagnosticSteps.innerHTML = steps
        .map(step => `
          <li class="diag-step diag-${escapeHtml(step.state)}" data-diag-id="${escapeHtml(step.id)}">
            <span class="diag-icon" aria-hidden="true">${this.stepIcon(step.state)}</span>
            <div class="diag-copy">
              <strong>${escapeHtml(step.title)}</strong>
              <span>${escapeHtml(step.detail)}</span>
            </div>
          </li>`)
        .join('');
    };

    const handleCopyCommand = async (button, command) => {
      try {
        await copyText(command);
        button.textContent = this.tr(i18n, 'common.copied', 'Copied');
      } catch {
        button.textContent = this.tr(i18n, 'common.copyFailed', 'Copy failed');
      }
      setTimer?.(() => {
        button.textContent = this.tr(i18n, 'common.copy', 'Copy');
      }, 1500);
    };

    const renderPlatformTabs = () => {
      if (!elements.serverOsTabs) return;
      elements.serverOsTabs.innerHTML = guideUtils.PLATFORMS
        .map(p => `<button type="button" class="os-tab-btn${p.id === activePlatform ? ' active' : ''}" data-os="${p.id}" data-ignore-dirty="true" aria-pressed="${String(p.id === activePlatform)}">${escapeHtml(p.label)}</button>`)
        .join('');
      elements.serverOsTabs.querySelectorAll?.('button[data-os]').forEach(btn => {
        btn.addEventListener('click', () => {
          activePlatform = btn.getAttribute('data-os') || 'mac';
          renderPlatformTabs();
          renderCommands();
        });
      });
    };

    const renderCommands = () => {
      if (!elements.serverCommandList) return;
      const endpointType = elements.endpointType?.value || 'ollama';
      const endpoint = elements.inferenceEndpoint?.value || '';
      const cards = guideUtils.buildSetupSteps({
        endpointType,
        platform: activePlatform,
        endpoint,
        extensionOrigin
      });
      const copyLabel = this.tr(i18n, 'common.copy', 'Copy');

      elements.serverCommandList.innerHTML = cards
        .map((card, idx) => `
          <div class="server-cmd-card">
            <div class="server-cmd-header">
              <strong>${escapeHtml(card.title)}</strong>
              <button type="button" class="secondary-btn slds-button slds-button_neutral copy-cmd-btn" data-cmd-idx="${idx}" data-ignore-dirty="true">${escapeHtml(copyLabel)}</button>
            </div>
            <pre class="server-cmd-code"><code>${escapeHtml(card.command)}</code></pre>
            <small class="server-cmd-note">${escapeHtml(card.note)}</small>
          </div>`)
        .join('');

      elements.serverCommandList.querySelectorAll?.('button[data-cmd-idx]').forEach(btn => {
        const idx = Number(btn.getAttribute('data-cmd-idx'));
        const cmd = cards[idx]?.command || '';
        btn.addEventListener('click', () => handleCopyCommand(btn, cmd));
      });
    };

    const initialize = () => {
      if (elements.serverOriginCode) {
        elements.serverOriginCode.textContent = extensionOrigin;
      }
      const hasConfiguredModel = Boolean(hasVerifiedModels());
      expanded = !hasConfiguredModel;
      guideState = hasConfiguredModel ? 'ready' : 'setup';
      syncExpandedDom();
      syncPillDom();
      renderDiagnostics(guideUtils.initialDiagnosticSteps(extensionOrigin));
      renderPlatformTabs();
      renderCommands();
    };

    const toggle = () => {
      expanded = !expanded;
      userOpenedManually = expanded;
      syncExpandedDom();
    };

    const handleEndpointConfigChange = () => {
      guideState = 'setup';
      hasLiveDiagnostics = false;
      syncPillDom();
      renderDiagnostics(guideUtils.initialDiagnosticSteps(extensionOrigin));
      renderCommands();
    };

    const handleModelRefreshResult = (hasModels, failed = false) => {
      if (failed || !hasModels) {
        guideState = 'action';
        expanded = true;
      } else {
        guideState = 'ready';
        if (!userOpenedManually) expanded = false;
      }
      syncPillDom();
      syncExpandedDom();
    };

    const testConnection = async () => {
      const endpointType = elements.endpointType?.value || 'ollama';
      const endpoint = elements.inferenceEndpoint?.value || '';
      showStatus('Running 3-step server & CORS check...', 'info');

      const diag = await guideUtils.runDiagnostics({
        endpoint,
        endpointType,
        extensionOrigin,
        fetchImpl
      });

      hasLiveDiagnostics = true;
      renderDiagnostics(diag.steps);
      renderCommands();

      if (diag.overall === 'ready') {
        guideState = 'ready';
        if (elements.connectionStatus) {
          elements.connectionStatus.textContent = `✅ ${diag.badge}`;
          elements.connectionStatus.className = 'status-success';
        }
        await onModelsDiscovered(endpointType, endpoint, diag.models);
        if (!userOpenedManually) expanded = false;
        showStatus(diag.summary, 'success');
      } else if (diag.overall === 'warning') {
        guideState = 'action';
        expanded = true;
        if (elements.connectionStatus) {
          elements.connectionStatus.textContent = `⚠️ ${diag.badge}`;
          elements.connectionStatus.className = 'status-warning';
        }
        showStatus(diag.summary, 'warning');
      } else {
        guideState = 'action';
        expanded = true;
        if (elements.connectionStatus) {
          elements.connectionStatus.textContent = `❌ ${diag.badge}`;
          elements.connectionStatus.className = 'status-error';
        }
        showStatus(diag.summary, 'error');
      }

      syncPillDom();
      syncExpandedDom();
      return diag.overall === 'ready';
    };

    const refreshLocaleText = () => {
      syncPillDom();
      if (!hasLiveDiagnostics) {
        renderDiagnostics(guideUtils.initialDiagnosticSteps(extensionOrigin));
      } else {
        const freshTitles = guideUtils.initialDiagnosticSteps(extensionOrigin);
        renderDiagnostics(currentSteps.map((step, idx) => ({
          ...step,
          title: freshTitles[idx]?.title || step.title
        })));
      }
      renderCommands();
    };

    return {
      initialize,
      toggle,
      handleEndpointConfigChange,
      handleModelRefreshResult,
      testConnection,
      refreshLocaleText
    };
  }
};

globalThis.OptionsServerGuideController = OptionsServerGuideController;
