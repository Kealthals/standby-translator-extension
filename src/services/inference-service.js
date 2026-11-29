/**
 * Local inference service
 * Handles communication with Ollama and llama.cpp APIs
 */

class InferenceService {
  constructor(endpoint = 'http://localhost:11434', model = 'qwen3:0.6B', endpointType = 'ollama') {
    this.endpoint = endpoint;
    this.model = model;
    this.endpointType = endpointType;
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
      temperature = 1.0,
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

    for (let attempt = 0; attempt <= invalidResponseRetries; attempt += 1) {
      const attemptPrompt = attempt === 0
        ? prompt
        : `${prompt}\n\nYour previous response was invalid. Regenerate the answer as exactly one valid JSON object matching the requested schema, with no markdown fences or extra text, and escape all backslashes (\\\\), double quotes (\\"), and newlines (\\n) inside JSON string values.`;

      const controller = new AbortController();
      let cancelled = Boolean(externalSignal?.aborted);
      const cancel = () => {
        cancelled = true;
        controller.abort();
      };
      if (externalSignal) externalSignal.addEventListener('abort', cancel, { once: true });
      if (cancelled) controller.abort();

      try {
        const timeoutId = setTimeout(() => controller.abort(), timeout);
        let response;

        try {
          response = await (this.endpointType === 'llamacpp'
            ? this.fetchLlamaCppChatCompletion(attemptPrompt, { systemPrompt, noThinking, isWord, maxOutputTokens, temperature, topP, topK, signal: controller.signal })
            : this.fetchOllamaGenerate(attemptPrompt, { systemPrompt, noThinking, isWord, maxOutputTokens, temperature, topP, topK, signal: controller.signal }));
        } finally {
          clearTimeout(timeoutId);
          externalSignal?.removeEventListener('abort', cancel);
        }

        if (!response.ok) {
          throw new Error(`Local inference API error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        const llmResponse = this.endpointType === 'llamacpp'
          ? this.extractLlamaCppResponse(data)
          : data.response;
        console.debug('Local inference response received:', {
          endpointType: this.endpointType,
          model: data.model,
          done: data.done,
          responseLength: llmResponse?.length || 0
        });
        return this.parseResponse(llmResponse, {
          isWord,
          originalText: text,
          willRetryOnInvalid: attempt < invalidResponseRetries
        });
      } catch (error) {
        if (error.name === 'AbortError') {
          throw new Error(cancelled ? 'Translation request cancelled' : 'Translation request timed out');
        }
        if (error.code === 'INVALID_LLM_RESPONSE' && attempt < invalidResponseRetries) {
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

  fetchOllamaGenerate(prompt, options) {
    const { systemPrompt, noThinking, isWord, maxOutputTokens, temperature, topP, topK, signal } = options;
    const apiOptions = {
      temperature,
      top_p: topP,
      top_k: topK,
      num_predict: this.getPredictionLimit(isWord, maxOutputTokens)
    };

    return fetch(`${this.endpoint}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        prompt,
        stream: false,
        system: noThinking ? systemPrompt + '\n\nBe extremely concise. No reasoning or explanations. Just provide the requested JSON output directly.' : systemPrompt,
        options: apiOptions,
        think: !noThinking
      }),
      signal
    });
  }

  fetchLlamaCppChatCompletion(prompt, options) {
    const { systemPrompt, noThinking, isWord, maxOutputTokens, temperature, topP, topK, signal } = options;
    const system = [
      systemPrompt,
      noThinking ? 'Be extremely concise. No reasoning or explanations. Just provide the requested JSON output directly.' : ''
    ].filter(Boolean).join('\n\n');

    const body = {
      model: this.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt }
      ],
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

  extractLlamaCppResponse(data) {
    return data.choices?.[0]?.message?.content ?? '';
  }

  getPredictionLimit(isWord, maxOutputTokens) {
    if (isWord) {
      return 200;
    }

    const parsedLimit = Number(maxOutputTokens);
    if (!Number.isFinite(parsedLimit)) {
      return 2048;
    }

    return Math.min(Math.max(Math.trunc(parsedLimit), 200), 8192);
  }

  /**
   * Build prompt from template
   */
  buildPrompt(text, options) {
    const { sourceLang, targetLang, userPromptTemplate } = options;
    
    // Replace template variables
    let prompt = userPromptTemplate
      .replace(/{text}/g, text)
      .replace(/{source_lang}/g, sourceLang)
      .replace(/{target_lang}/g, targetLang);
    
    return prompt;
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

  /**
   * Test connection to the selected local inference endpoint
   */
  async testConnection() {
    try {
      const path = this.endpointType === 'llamacpp' ? '/health' : '/api/version';
      const response = await fetch(`${this.endpoint}${path}`, {
        method: 'GET'
      });

      if (!response.ok) {
        throw new Error(`Connection failed: ${response.status}`);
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
  async listModels() {
    try {
      const path = this.endpointType === 'llamacpp' ? '/v1/models' : '/api/tags';
      const response = await fetch(`${this.endpoint}${path}`, {
        method: 'GET'
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.status}`);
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
    this.endpoint = endpoint;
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
