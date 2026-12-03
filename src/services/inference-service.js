/**
 * Local inference service
 * Handles communication with Ollama and llama.cpp APIs
 */

class InferenceService {
  constructor(endpoint = 'http://localhost:11434', model = 'qwen3:0.6B', endpointType = 'ollama') {
    this.endpoint = this.normalizeEndpoint(endpoint);
    this.model = model;
    this.endpointType = endpointType;
  }

  normalizeEndpoint(endpoint) {
    return globalThis.LocalHttpUtils.normalizeEndpoint(endpoint);
  }

  /**
   * Translate text using the selected local inference endpoint
   */
  async translate(text, options = {}) {
    const {
      sourceLang = 'auto',
      targetLang = 'en',
      systemPrompt = '',
      userPromptTemplate = '',
      timeout = 60000,
      noThinking = false,
      isWord = false,
      retryAttempts = 1,
      maxOutputTokens = 2048,
      temperature = 0.2,
      topP = 0.95,
      topK = 64,
      signal: externalSignal
    } = options;

    const prompt = this.buildPrompt(text, {
      sourceLang,
      targetLang,
      systemPrompt,
      userPromptTemplate
    });

    const invalidResponseRetries = this.normalizeRetryAttempts(retryAttempts);
    let lastInvalidReason = '';

    for (let attempt = 0; attempt <= invalidResponseRetries; attempt += 1) {
      const reasonHint = lastInvalidReason ? ` Reason: ${lastInvalidReason}.` : '';
      const attemptPrompt = attempt === 0
        ? prompt
        : `${prompt}\n\nYour previous response was invalid.${reasonHint} Regenerate the answer as exactly one valid JSON object matching the requested schema, with no markdown fences or extra text, and escape all backslashes (\\\\), double quotes (\\"), and newlines (\\n) inside JSON string values.`;
      const attemptTemperature = attempt === 0 ? temperature : Math.min(temperature, 0.2);

      const scope = globalThis.LocalHttpUtils.createAbortScope({ timeout, signal: externalSignal });

      try {
        let response;

        try {
          response = await (this.endpointType === 'llamacpp'
            ? this.fetchLlamaCppChatCompletion(attemptPrompt, { systemPrompt, noThinking, isWord, maxOutputTokens, temperature: attemptTemperature, topP, topK, signal: scope.signal })
            : this.fetchOllamaChat(attemptPrompt, { systemPrompt, noThinking, isWord, maxOutputTokens, temperature: attemptTemperature, topP, topK, signal: scope.signal }));
        } finally {
          scope.dispose();
        }

        if (!response.ok) {
          const detail = await this.readErrorDetail(response);
          throw new Error(`Local inference API error: ${response.status} ${response.statusText}${detail ? ` — ${detail}` : ''}`);
        }

        const data = await response.json();
        const llmResponse = this.endpointType === 'llamacpp'
          ? this.extractLlamaCppResponse(data)
          : this.extractOllamaResponse(data);
        const truncated = this.isTruncatedResponse(data);
        console.debug('Local inference response received:', {
          endpointType: this.endpointType,
          model: data.model,
          done: data.done,
          truncated,
          responseLength: llmResponse?.length || 0
        });
        try {
          return this.parseResponse(llmResponse, {
            isWord,
            originalText: text,
            willRetryOnInvalid: !truncated && attempt < invalidResponseRetries
          });
        } catch (parseError) {
          if (parseError.code === 'INVALID_LLM_RESPONSE' && truncated) {
            const limit = this.getPredictionLimit(isWord, maxOutputTokens);
            throw new Error(`Translation output was truncated at the ${limit}-token limit. Increase Max Output Tokens in Options or shorten the text.`);
          }
          throw parseError;
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          throw new Error(scope.isCancelled() ? 'Translation request cancelled' : 'Translation request timed out');
        }
        if (error.code === 'INVALID_LLM_RESPONSE' && attempt < invalidResponseRetries) {
          lastInvalidReason = error.reason || '';
          continue;
        }
        if (error.code === 'INVALID_LLM_RESPONSE') {
          const totalAttempts = invalidResponseRetries + 1;
          throw new Error(`Model returned invalid structured output after ${totalAttempts} ${totalAttempts === 1 ? 'attempt' : 'attempts'}.`);
        }
        throw error;
      }
    }
  }

  normalizeRetryAttempts(value) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return 1;
    return Math.min(Math.max(Math.trunc(parsed), 0), 3);
  }

  isTranslateGemmaModel() {
    return /translategemma/i.test(String(this.model || ''));
  }

  buildMessages(prompt, { systemPrompt = '', noThinking = false } = {}) {
    const system = [
      systemPrompt,
      noThinking ? 'Be extremely concise. No reasoning or explanations. Just provide the requested JSON output directly.' : ''
    ].filter(Boolean).join('\n\n');

    if (this.isTranslateGemmaModel()) {
      return [{ role: 'user', content: [system, prompt].filter(Boolean).join('\n\n') }];
    }

    const messages = [];
    if (system) messages.push({ role: 'system', content: system });
    messages.push({ role: 'user', content: prompt });
    return messages;
  }

  fetchOllamaChat(prompt, options) {
    const { systemPrompt, noThinking, isWord, maxOutputTokens, temperature, topP, topK, signal } = options;
    const body = {
      model: this.model,
      messages: this.buildMessages(prompt, { systemPrompt, noThinking }),
      format: 'json',
      stream: false,
      options: {
        temperature,
        top_p: topP,
        top_k: topK,
        num_predict: this.getPredictionLimit(isWord, maxOutputTokens)
      }
    };
    if (!this.isTranslateGemmaModel()) {
      body.think = !noThinking;
    }

    return fetch(`${this.endpoint}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal
    });
  }

  fetchLlamaCppChatCompletion(prompt, options) {
    const { systemPrompt, noThinking, isWord, maxOutputTokens, temperature, topP, topK, signal } = options;
    const body = {
      model: this.model,
      messages: this.buildMessages(prompt, { systemPrompt, noThinking }),
      response_format: { type: 'json_object' },
      temperature,
      top_p: topP,
      top_k: topK,
      max_tokens: this.getPredictionLimit(isWord, maxOutputTokens),
      stream: false
    };
    if (noThinking) {
      body.reasoning_effort = 'none';
      body.chat_template_kwargs = { enable_thinking: false };
    }

    return fetch(`${this.endpoint}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal
    });
  }

  extractOllamaResponse(data) {
    return data?.message?.content ?? data?.response ?? '';
  }

  extractLlamaCppResponse(data) {
    return data.choices?.[0]?.message?.content ?? '';
  }

  isTruncatedResponse(data) {
    if (this.endpointType === 'llamacpp') {
      return data?.choices?.[0]?.finish_reason === 'length';
    }
    return data?.done_reason === 'length';
  }

  readErrorDetail(response) {
    return globalThis.LocalHttpUtils.readErrorDetail(response);
  }

  getPredictionLimit(isWord, maxOutputTokens) {
    if (isWord) {
      return 384;
    }

    const parsedLimit = Number(maxOutputTokens);
    if (!Number.isFinite(parsedLimit)) {
      return 2048;
    }

    return Math.min(Math.max(Math.trunc(parsedLimit), 200), 8192);
  }

  /**
   * Build prompt from template in a single pass so input text containing
   * placeholders ({source_lang}, {target_lang}) or JS $ replacement tokens
   * ($&, $$, $`, $') is inserted verbatim.
   */
  buildPrompt(text, options = {}) {
    const { sourceLang = '', targetLang = '', userPromptTemplate = '' } = options;
    const values = {
      text: String(text ?? ''),
      source_lang: String(sourceLang ?? ''),
      target_lang: String(targetLang ?? '')
    };

    return String(userPromptTemplate ?? '').replace(
      /\{(text|source_lang|target_lang)\}/g,
      (_, key) => values[key]
    );
  }

  /**
   * Parse LLM response into structured data
   */
  parseResponse(llmResponse, options = {}) {
    return globalThis.InferenceResponseUtils.parseResponse(llmResponse, options);
  }

  normalizeBaseForm(value, originalText) {
    return globalThis.InferenceResponseUtils.normalizeBaseForm(value, originalText);
  }

  normalizeSynonyms(value) {
    return globalThis.InferenceResponseUtils.normalizeSynonyms(value);
  }

  async fetchWithTimeout(url, init, { timeout = 10000, signal: externalSignal, timeoutMessage, cancelMessage }) {
    const scope = globalThis.LocalHttpUtils.createAbortScope({ timeout, signal: externalSignal });
    try {
      return await fetch(url, { ...init, signal: scope.signal });
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error(scope.isCancelled() ? cancelMessage : timeoutMessage);
      }
      throw error;
    } finally {
      scope.dispose();
    }
  }

  /**
   * Test connection to the selected local inference endpoint
   */
  async testConnection({ timeout = 10000, signal } = {}) {
    try {
      const path = this.endpointType === 'llamacpp' ? '/health' : '/api/version';
      const response = await this.fetchWithTimeout(`${this.endpoint}${path}`, { method: 'GET' }, {
        timeout,
        signal,
        timeoutMessage: 'Connection check timed out',
        cancelMessage: 'Connection check cancelled'
      });

      if (!response.ok) {
        const detail = await this.readErrorDetail(response);
        throw new Error(`Connection failed: ${response.status}${detail ? ` — ${detail}` : ''}`);
      }

      const data = await response.json();
      return {
        success: true,
        label: this.endpointType === 'llamacpp' ? 'llama-server health' : 'Ollama version',
        version: data.version || data.status || 'ok'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * List available models from the selected local inference endpoint
   */
  async listModels({ timeout = 10000, signal } = {}) {
    try {
      const path = this.endpointType === 'llamacpp' ? '/v1/models' : '/api/tags';
      const response = await this.fetchWithTimeout(`${this.endpoint}${path}`, { method: 'GET' }, {
        timeout,
        signal,
        timeoutMessage: 'Model list request timed out',
        cancelMessage: 'Model list request cancelled'
      });

      if (!response.ok) {
        const detail = await this.readErrorDetail(response);
        throw new Error(`Failed to fetch models: ${response.status}${detail ? ` — ${detail}` : ''}`);
      }

      const data = await response.json();
      if (this.endpointType === 'llamacpp') {
        return (data.data || []).map(model => ({
          name: model.id || model.name || String(model)
        }));
      }

      return data.models || [];
    } catch (error) {
      console.error('Error listing models:', error);
      throw error;
    }
  }

  /**
   * Update endpoint
   */
  setEndpoint(endpoint) {
    this.endpoint = this.normalizeEndpoint(endpoint);
  }

  /**
   * Update model
   */
  setModel(model) {
    this.model = model;
  }

  setEndpointType(endpointType) {
    this.endpointType = endpointType;
  }
}

// Make it available globally
const OllamaService = InferenceService;
globalThis.InferenceService = InferenceService;
globalThis.OllamaService = OllamaService;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { InferenceService, OllamaService };
}
