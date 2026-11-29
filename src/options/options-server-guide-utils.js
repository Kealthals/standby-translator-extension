/** OS detection, local server setup command builders, and 3-step live connection diagnostics. */
const OptionsServerGuideUtils = {
  PLATFORMS: [
    { id: 'mac', label: 'macOS' },
    { id: 'windows', label: 'Windows' },
    { id: 'linux', label: 'Linux' }
  ],

  tr(key, params, fallback) {
    return globalThis.UiI18n ? globalThis.UiI18n.t(key, params) : fallback;
  },

  detectPlatform(platformHint = '') {
    const raw = String(platformHint || '').toLowerCase();
    if (raw.includes('win')) return 'windows';
    if (raw.includes('linux') && !raw.includes('android')) return 'linux';
    return 'mac';
  },

  resolveExtensionOrigin(runtimeId = '') {
    const clean = String(runtimeId || '').trim();
    return clean ? `chrome-extension://${clean}` : 'chrome-extension://*';
  },

  normalizeEndpointInfo(endpoint = '', endpointType = 'ollama') {
    const fallback = endpointType === 'llamacpp' ? 'http://127.0.0.1:8080' : 'http://localhost:11434';
    const raw = String(endpoint || fallback).trim().replace(/\/+$/, '');
    try {
      const parsed = new URL(raw);
      const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol !== 'http:' || !isLocalHost) {
        return { valid: false, cleanEndpoint: raw, host: '127.0.0.1', port: endpointType === 'llamacpp' ? '8080' : '11434' };
      }
      const defaultPort = endpointType === 'llamacpp' ? '8080' : '11434';
      return {
        valid: true,
        cleanEndpoint: `${parsed.protocol}//${parsed.host}`,
        host: parsed.hostname,
        port: parsed.port || defaultPort
      };
    } catch {
      return { valid: false, cleanEndpoint: raw, host: '127.0.0.1', port: endpointType === 'llamacpp' ? '8080' : '11434' };
    }
  },

  buildSetupSteps({ endpointType = 'ollama', platform = 'mac', endpoint = '', extensionOrigin = 'chrome-extension://*' } = {}) {
    const os = this.PLATFORMS.some(p => p.id === platform) ? platform : 'mac';
    const info = this.normalizeEndpointInfo(endpoint, endpointType);

    if (endpointType === 'llamacpp') {
      const binary = os === 'windows' ? '.\\llama-server.exe -m .\\model.gguf' : 'llama-server -m ./model.gguf';
      return [
        {
          title: this.tr('options.guide.llamaStep1Title', {}, '1. Start llama-server with a local GGUF model'),
          command: `${binary} --host ${info.host} --port ${info.port}`,
          note: this.tr('options.guide.llamaStep1Note', { endpoint: info.cleanEndpoint }, `Exposes /health, /v1/models, and /v1/chat/completions on ${info.cleanEndpoint}.`)
        },
        {
          title: this.tr('options.guide.llamaStep2Title', {}, '2. Verify server & load models'),
          command: `curl ${info.cleanEndpoint}/health`,
          note: this.tr('options.guide.llamaStep2Note', {}, 'Click "Test Connection" above to run the 3-step check and populate Translation Model.')
        }
      ];
    }

    const customHost = info.port !== '11434' || info.host === '127.0.0.1';
    const pullCard = {
      title: this.tr('options.guide.pullModelTitle', {}, '2. Pull a local translation model'),
      command: 'ollama pull gemma4:e4b',
      note: this.tr('options.guide.pullModelNote', {}, 'Or use ollama pull translategemma:4b, then click "Test Connection" above.')
    };

    if (os === 'windows') {
      const hostEnv = customHost ? `$env:OLLAMA_HOST="${info.host}:${info.port}"; ` : '';
      return [
        {
          title: this.tr('options.guide.winAppTitle', {}, '1A. Ollama Desktop App (PowerShell — recommended)'),
          command: `[Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "${extensionOrigin}", "User")`,
          note: this.tr('options.guide.winAppNote', {}, 'Run in PowerShell, then Quit Ollama from the Windows system tray and reopen Ollama.')
        },
        {
          title: this.tr('options.guide.winCliTitle', {}, '1B. Or run Ollama CLI session in PowerShell'),
          command: `${hostEnv}$env:OLLAMA_ORIGINS="${extensionOrigin}"; ollama serve`,
          note: this.tr('options.guide.winCliNote', { port: info.port }, `Quit the tray app first so port ${info.port} is free.`)
        },
        pullCard
      ];
    }

    if (os === 'linux') {
      const hostPrefix = customHost ? `OLLAMA_HOST="${info.host}:${info.port}" ` : '';
      return [
        {
          title: this.tr('options.guide.linuxServiceTitle', {}, '1A. systemd background service (ollama.service)'),
          command: `sudo systemctl set-environment OLLAMA_ORIGINS="${extensionOrigin}" && sudo systemctl restart ollama`,
          note: this.tr('options.guide.linuxServiceNote', { origin: extensionOrigin }, `To persist across reboots, add Environment="OLLAMA_ORIGINS=${extensionOrigin}" via: sudo systemctl edit ollama`)
        },
        {
          title: this.tr('options.guide.linuxCliTitle', {}, '1B. Or run Ollama CLI directly'),
          command: `${hostPrefix}OLLAMA_ORIGINS="${extensionOrigin}" ollama serve`,
          note: this.tr('options.guide.linuxCliNote', { port: info.port }, `Stop ollama.service first if port ${info.port} is already bound.`)
        },
        pullCard
      ];
    }

    const hostPrefix = customHost ? `OLLAMA_HOST="${info.host}:${info.port}" ` : '';
    return [
      {
        title: this.tr('options.guide.macAppTitle', {}, '1A. Ollama Desktop App (Recommended on macOS)'),
        command: `launchctl setenv OLLAMA_ORIGINS "${extensionOrigin}"`,
        note: this.tr('options.guide.macAppNote', {}, 'Run in Terminal, then Quit Ollama from the top menu bar and reopen Ollama.app.')
      },
      {
        title: this.tr('options.guide.macCliTitle', {}, '1B. Or run Ollama CLI directly in Terminal'),
        command: `${hostPrefix}OLLAMA_ORIGINS="${extensionOrigin}" ollama serve`,
        note: this.tr('options.guide.macCliNote', { port: info.port }, `Quit the menu-bar Ollama app first so port ${info.port} is not already in use.`)
      },
      pullCard
    ];
  },

  initialDiagnosticSteps(extensionOrigin = 'chrome-extension://*') {
    return [
      {
        id: 'reachability',
        state: 'pending',
        title: this.tr('options.guide.diag1Title', {}, '1. Local server reachable'),
        detail: this.tr('options.guide.diag1Pending', {}, 'Click "Test Connection" to verify your local server.')
      },
      {
        id: 'cors',
        state: 'pending',
        title: this.tr('options.guide.diag2Title', {}, '2. Extension CORS origin allowed'),
        detail: this.tr('options.guide.diag2Pending', { origin: extensionOrigin }, `Checks API access from ${extensionOrigin}.`)
      },
      {
        id: 'models',
        state: 'pending',
        title: this.tr('options.guide.diag3Title', {}, '3. Translation models installed'),
        detail: this.tr('options.guide.diag3Pending', {}, 'Checks available models on the local server.')
      }
    ];
  },

  async runDiagnostics({ endpoint = '', endpointType = 'ollama', extensionOrigin = 'chrome-extension://*', fetchImpl = globalThis.fetch } = {}) {
    const isLlama = endpointType === 'llamacpp';
    const serverName = isLlama ? 'llama-server' : 'Ollama';
    const steps = this.initialDiagnosticSteps(extensionOrigin);
    const info = this.normalizeEndpointInfo(endpoint, endpointType);

    if (!info.valid) {
      steps[0] = { ...steps[0], state: 'fail', detail: this.tr('options.guide.diag1InvalidUrl', {}, 'Invalid URL. Use http://localhost:<port> or http://127.0.0.1:<port>.') };
      return { overall: 'error', badge: 'Invalid URL', summary: '❌ Use a valid http://localhost or http://127.0.0.1 endpoint.', models: [], steps };
    }

    let versionLabel = 'ok';
    try {
      const res = await fetchImpl(`${info.cleanEndpoint}${isLlama ? '/health' : '/api/version'}`, { method: 'GET' });
      if (res.status === 403) {
        steps[0] = { ...steps[0], state: 'pass', detail: this.tr('options.guide.diag1Responded', { server: serverName, endpoint: info.cleanEndpoint }, `${serverName} responded at ${info.cleanEndpoint}.`) };
        steps[1] = { ...steps[1], state: 'fail', detail: this.tr('options.guide.diag2Blocked403', { origin: extensionOrigin, server: serverName }, `HTTP 403 Forbidden — ${extensionOrigin} is blocked. Run Step 1 below and restart ${serverName}.`) };
        return { overall: 'error', badge: 'CORS blocked', summary: `❌ ${serverName} blocked ${extensionOrigin} (HTTP 403). Follow Step 1 below.`, models: [], steps };
      }
      if (!res.ok) {
        steps[0] = { ...steps[0], state: 'fail', detail: this.tr('options.guide.diag1HttpError', { server: serverName, status: res.status }, `${serverName} returned HTTP ${res.status}. Verify Endpoint Type and port.`) };
        return { overall: 'error', badge: `HTTP ${res.status}`, summary: `❌ Connection failed: HTTP ${res.status}`, models: [], steps };
      }
      const data = await res.json().catch(() => ({}));
      versionLabel = data.version || data.status || 'ok';
      steps[0] = { ...steps[0], state: 'pass', detail: this.tr('options.guide.diag1Online', { server: serverName, endpoint: info.cleanEndpoint, version: versionLabel }, `${serverName} online at ${info.cleanEndpoint} (${versionLabel}).`) };
    } catch {
      steps[0] = { ...steps[0], state: 'fail', detail: this.tr('options.guide.diag1Offline', { server: serverName, endpoint: info.cleanEndpoint }, `Cannot reach ${serverName} at ${info.cleanEndpoint}. Start it using Step 1 below.`) };
      return { overall: 'error', badge: 'Offline', summary: `❌ Cannot reach ${serverName} at ${info.cleanEndpoint}.`, models: [], steps };
    }

    let llamaModelsData = null;
    if (!isLlama) {
      try {
        const corsRes = await fetchImpl(`${info.cleanEndpoint}/api/show`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: '' })
        });
        if (corsRes.status === 403) {
          steps[1] = { ...steps[1], state: 'fail', detail: this.tr('options.guide.diag2Blocked403', { origin: extensionOrigin, server: serverName }, `POST blocked (HTTP 403) for ${extensionOrigin}. Run Step 1A/1B below and restart Ollama.`) };
          return { overall: 'error', badge: 'CORS blocked', summary: `❌ Ollama blocked POST requests from ${extensionOrigin} (403). Set OLLAMA_ORIGINS below.`, models: [], steps };
        }
        steps[1] = { ...steps[1], state: 'pass', detail: this.tr('options.guide.diag2AllowedPost', { origin: extensionOrigin }, `POST requests from ${extensionOrigin} are allowed.`) };
      } catch {
        steps[1] = { ...steps[1], state: 'fail', detail: this.tr('options.guide.diag2Rejected', { origin: extensionOrigin, server: serverName }, `CORS rejected requests from ${extensionOrigin}. Run Step 1 below and restart Ollama.`) };
        return { overall: 'error', badge: 'CORS blocked', summary: `❌ CORS blocked ${extensionOrigin}. Set OLLAMA_ORIGINS below and restart Ollama.`, models: [], steps };
      }
    } else {
      try {
        const modelsRes = await fetchImpl(`${info.cleanEndpoint}/v1/models`, { method: 'GET' });
        if (modelsRes.status === 403) {
          steps[1] = { ...steps[1], state: 'fail', detail: this.tr('options.guide.diag2Blocked403', { origin: extensionOrigin, server: serverName }, `HTTP 403 for ${extensionOrigin}. Enable CORS on llama-server.`) };
          return { overall: 'error', badge: 'CORS blocked', summary: `❌ llama-server blocked ${extensionOrigin} (403).`, models: [], steps };
        }
        if (!modelsRes.ok) throw new Error(`HTTP ${modelsRes.status}`);
        llamaModelsData = await modelsRes.json().catch(() => ({}));
        steps[1] = { ...steps[1], state: 'pass', detail: this.tr('options.guide.diag2AllowedApi', { origin: extensionOrigin }, `API requests from ${extensionOrigin} are allowed.`) };
      } catch (err) {
        const errMsg = err.message || 'CORS or endpoint error';
        steps[1] = { ...steps[1], state: 'fail', detail: this.tr('options.guide.diag2ModelsFailed', { error: errMsg }, `Failed reading /v1/models (${errMsg}).`) };
        return { overall: 'error', badge: 'API error', summary: '❌ llama-server /v1/models check failed.', models: [], steps };
      }
    }

    try {
      let modelNames = [];
      if (isLlama) {
        modelNames = (llamaModelsData?.data || []).map(m => m?.id || m?.name || '').filter(Boolean);
      } else {
        const tagsRes = await fetchImpl(`${info.cleanEndpoint}/api/tags`, { method: 'GET' });
        if (!tagsRes.ok) throw new Error(`HTTP ${tagsRes.status}`);
        const tagsData = await tagsRes.json().catch(() => ({}));
        modelNames = (tagsData?.models || []).map(m => m?.name || '').filter(Boolean);
      }

      if (modelNames.length === 0) {
        steps[2] = {
          ...steps[2],
          state: 'warn',
          detail: isLlama
            ? this.tr('options.guide.diag3NoModelsLlama', {}, '0 models returned by /v1/models. Pass -m model.gguf when starting llama-server.')
            : this.tr('options.guide.diag3NoModelsOllama', {}, '0 models installed. Run Step 2 below (e.g. ollama pull gemma4:e4b).')
        };
        return {
          overall: 'warning',
          badge: 'No models',
          summary: `⚠️ ${serverName} (${versionLabel}) is connected, but 0 models are installed.`,
          models: [],
          version: versionLabel,
          steps
        };
      }

      const preview = modelNames.slice(0, 3).join(', ') + (modelNames.length > 3 ? '…' : '');
      steps[2] = {
        ...steps[2],
        state: 'pass',
        detail: this.tr('options.guide.diag3Ready', { count: modelNames.length, models: preview }, `${modelNames.length} model(s) ready: ${preview}`)
      };
      return {
        overall: 'ready',
        badge: 'Ready',
        summary: `✅ Connected (${serverName}: ${versionLabel}) · ${modelNames.length} model(s) ready`,
        models: modelNames,
        version: versionLabel,
        steps
      };
    } catch (err) {
      const errMsg = err.message || 'request failed';
      steps[2] = { ...steps[2], state: 'fail', detail: this.tr('options.guide.diag3Failed', { error: errMsg }, `Could not list models (${errMsg}).`) };
      return { overall: 'error', badge: 'Model list error', summary: '❌ Connected, but listing models failed.', models: [], steps };
    }
  }
};

globalThis.OptionsServerGuideUtils = OptionsServerGuideUtils;
