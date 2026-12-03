/** Streaming plain-Markdown article inference across Ollama (/api/chat) and llama.cpp (/v1/chat/completions). */
class ArticleInferenceService {
  constructor(endpoint = 'http://localhost:11434', model = 'translategemma:latest', endpointType = 'ollama') {
    this.endpoint = globalThis.LocalHttpUtils.normalizeEndpoint(endpoint, '');
    this.model = model;
    this.endpointType = endpointType || 'ollama';
  }

  validateLanguages(text, options = {}) {
    const sourceCode = String(options.sourceLang || '').trim();
    const targetCode = String(options.targetLang || '').trim();
    const sourceName = String(options.sourceLanguageName || '').trim();
    const targetName = String(options.targetLanguageName || '').trim();
    if (!text || !sourceCode || !targetCode || !sourceName || !targetName) {
      throw new Error('Article translation requires text and explicit source and target languages.');
    }
    return { sourceCode, targetCode, sourceName, targetName };
  }

  buildPrompt(text, options = {}) {
    const { sourceCode, targetCode, sourceName, targetName } = this.validateLanguages(text, options);
    return `You are a professional ${sourceName} (${sourceCode}) to ${targetName} (${targetCode}) translator. Your goal is to accurately convey the meaning and nuances of the original ${sourceName} text while adhering to ${targetName} grammar, vocabulary, and cultural sensitivities.\nIf the input contains Markdown, preserve its structure and syntax. Keep headings, list markers, links, tables, block quotes, and code fences. Do not translate fenced code or inline code.\nProduce only the ${targetName} translation in the same plain-text or Markdown format, without any additional explanations or commentary. Please translate the following ${sourceName} text into ${targetName}:\n\n\n${text}`;
  }

  buildMessages(text, options = {}) {
    const promptMode = options.promptMode === 'general' ? 'general' : 'translategemma';
    if (promptMode === 'translategemma') {
      return [{ role: 'user', content: this.buildPrompt(text, options) }];
    }

    const { sourceCode, targetCode, sourceName, targetName } = this.validateLanguages(text, options);
    const systemParts = [
      `You are a professional ${sourceName} (${sourceCode}) to ${targetName} (${targetCode}) article translator.`,
      `Translate all source content accurately and naturally into ${targetName}; do not summarize, omit content, or stop early.`,
      'Preserve Markdown structure and syntax, including headings, list markers, indentation, block quotes, links, tables, inline code, and fenced code blocks. Do not translate fenced code blocks or inline code spans.',
      `Output only the ${targetName} translation in plain text or Markdown directly, with no preamble, explanations, commentary, or surrounding Markdown code fences.`
    ];
    if (options.noThinking) {
      systemParts.push('Be concise and direct. Do not include reasoning or thinking steps.');
    }

    return [
      { role: 'system', content: systemParts.join('\n') },
      { role: 'user', content: `Translate the following ${sourceName} text into ${targetName}:\n\n\n${text}` }
    ];
  }

  resolveTemperature(value, cap) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return cap;
    return Math.min(Math.max(parsed, 0), cap);
  }

  resolveMaxTokens(value) {
    return Math.min(Math.max(Math.trunc(Number(value) || 2048), 200), 8192);
  }

  resolveTopP(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0), 1) : 0.95;
  }

  resolveTopK(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.min(Math.max(Math.trunc(parsed), 1), 500) : 64;
  }

  getSourceFlags(sourceText = '') {
    const raw = String(sourceText || '');
    return {
      sourceStartsWithFence: /^(`{3,}|~{3,})/.test(raw.trimStart()),
      preserveLeadingIndent: /^[ \t]{4,}/.test(raw)
    };
  }

  normalizeTranslation(rawContent = '', sourceText = '', flags = null) {
    const { sourceStartsWithFence, preserveLeadingIndent } = flags || this.getSourceFlags(sourceText);
    let cleaned = preserveLeadingIndent
      ? String(rawContent || '').replace(/^\r?\n+|\s+$/g, '')
      : String(rawContent || '').trim();

    if (!sourceStartsWithFence && (cleaned[0] === '`' || cleaned[0] === '~')) {
      const wrapped = cleaned.match(/^(`{3,}|~{3,})(?:markdown|md)[ \t]*\r?\n([\s\S]*?)\r?\n\1$/i);
      if (wrapped) cleaned = wrapped[2].trim();
    }
    return cleaned;
  }

  buildRequestPayload(messages, options = {}) {
    const promptMode = options.promptMode === 'general' ? 'general' : 'translategemma';
    const tempCap = promptMode === 'general' ? 0.2 : 0.1;
    const temperature = this.resolveTemperature(options.temperature, tempCap);
    const maxTokens = this.resolveMaxTokens(options.maxOutputTokens);
    const topP = this.resolveTopP(options.topP);
    const topK = this.resolveTopK(options.topK);
    const stream = options.stream !== false;

    if (this.endpointType === 'llamacpp') {
      const body = {
        model: this.model,
        messages,
        temperature,
        top_p: topP,
        top_k: topK,
        max_tokens: maxTokens,
        stream
      };
      if (options.noThinking) {
        body.reasoning_effort = 'none';
        body.chat_template_kwargs = { enable_thinking: false };
      }
      return { url: `${this.endpoint}/v1/chat/completions`, body };
    }

    const body = {
      model: this.model,
      messages,
      stream,
      options: {
        temperature,
        top_p: topP,
        top_k: topK,
        num_predict: maxTokens
      }
    };
    if (promptMode === 'general' && options.noThinking !== undefined) {
      body.think = !options.noThinking;
    }
    return { url: `${this.endpoint}/api/chat`, body };
  }

  parseStreamEvent(line) {
    const trimmed = String(line || '').trim();
    if (!trimmed || trimmed.startsWith(':')) return { piece: '', truncated: false };

    if (this.endpointType === 'llamacpp') {
      if (!trimmed.startsWith('data:') && !trimmed.startsWith('{')) {
        return { piece: '', truncated: false };
      }
      const payload = trimmed.startsWith('data:') ? trimmed.slice(5).trim() : trimmed;
      if (!payload || payload === '[DONE]') return { piece: '', truncated: false };
      const data = JSON.parse(payload);
      if (data?.error) throw new Error(data.error.message || String(data.error));
      const choice = data?.choices?.[0];
      return {
        piece: choice?.delta?.content ?? choice?.message?.content ?? '',
        truncated: choice?.finish_reason === 'length'
      };
    }

    const data = JSON.parse(trimmed);
    if (data?.error) throw new Error(String(data.error));
    return {
      piece: data?.message?.content ?? '',
      truncated: data?.done_reason === 'length'
    };
  }

  parseStreamLine(line) {
    return this.parseStreamEvent(line).piece;
  }

  readNextChunk(reader, signal) {
    const makeAbort = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });
    if (signal?.aborted) return Promise.reject(makeAbort());
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        reader.cancel?.().catch(() => {});
        reject(makeAbort());
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      reader.read().then(
        res => { signal?.removeEventListener('abort', onAbort); resolve(res); },
        err => { signal?.removeEventListener('abort', onAbort); reject(err); }
      );
    });
  }

  async readResponseContent(response, sourceText, onProgress, resetIdleTimer, signal) {
    if (!response.body || typeof response.body.getReader !== 'function') {
      const data = await response.json();
      const rawContent = this.endpointType === 'llamacpp'
        ? (data?.choices?.[0]?.message?.content ?? '')
        : (data?.message?.content ?? '');
      const truncated = this.endpointType === 'llamacpp'
        ? data?.choices?.[0]?.finish_reason === 'length'
        : data?.done_reason === 'length';
      return { rawContent, truncated };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    const sourceFlags = this.getSourceFlags(sourceText);
    let buffer = '';
    let rawContent = '';
    let lastPreview = '';
    let truncated = false;
    const handleEvent = ({ piece, truncated: hitLimit }) => {
      if (hitLimit) truncated = true;
      if (!piece) return;
      rawContent += piece;
      if (typeof onProgress === 'function') {
        const preview = this.normalizeTranslation(rawContent, sourceText, sourceFlags);
        if (preview && preview !== lastPreview) {
          lastPreview = preview;
          onProgress(preview);
        }
      }
    };

    try {
      while (true) {
        const { value, done } = await this.readNextChunk(reader, signal);
        if (done) break;
        resetIdleTimer();
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) handleEvent(this.parseStreamEvent(line));
      }
      buffer += decoder.decode();
      if (buffer.trim()) handleEvent(this.parseStreamEvent(buffer));
      return { rawContent, truncated };
    } finally {
      reader.releaseLock?.();
    }
  }

  readErrorDetail(response) {
    return globalThis.LocalHttpUtils.readErrorDetail(response);
  }

  async translate(text, options = {}) {
    const messages = this.buildMessages(text, options);
    const initialTimeout = Math.max(100, Number(options.timeout) || 120000);
    const idleTimeout = Math.min(initialTimeout, Math.max(50, Number(options.idleTimeout) || 45000));
    const scope = globalThis.LocalHttpUtils.createAbortScope({
      timeout: initialTimeout,
      minTimeout: 50,
      signal: options.signal
    });
    const resetIdleTimer = () => scope.resetTimeout(idleTimeout);

    try {
      const { url, body } = this.buildRequestPayload(messages, options);
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: scope.signal
      });

      if (!response.ok) {
        const provider = this.endpointType === 'llamacpp' ? 'llama.cpp' : 'Ollama';
        const detail = await this.readErrorDetail(response);
        throw new Error(`${provider} article translation error: ${response.status} ${response.statusText}${detail ? ` — ${detail}` : ''}`);
      }
      resetIdleTimer();
      const { rawContent, truncated } = await this.readResponseContent(
        response, text, options.onProgress, resetIdleTimer, scope.signal
      );
      if (truncated) {
        const limit = this.resolveMaxTokens(options.maxOutputTokens);
        throw new Error(`Article chunk translation was truncated at the ${limit}-token limit. Increase Max Output Tokens in Options and retry this chunk.`);
      }
      const translation = this.normalizeTranslation(rawContent, text);
      if (!translation.trim()) throw new Error('Model returned an empty translation.');
      return translation;
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error(scope.isCancelled() ? 'Article translation cancelled.' : 'Article translation request timed out.');
      }
      throw error;
    } finally {
      scope.dispose();
    }
  }
}

globalThis.ArticleInferenceService = ArticleInferenceService;
