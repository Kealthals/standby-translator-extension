/** Structured JSON response extraction, string-literal escape recovery, and field normalization. */
const InferenceResponseUtils = {
  unwrapCodeFence(raw = '') {
    const trimmed = String(raw || '').trim();
    const openMatch = trimmed.match(/^(`{3,}|~{3,})(?:json)?[ \t]*(?:\r?\n)?/i);
    if (!openMatch) return trimmed;

    const markerChar = openMatch[1][0];
    const markerLen = openMatch[1].length;
    let body = trimmed.slice(openMatch[0].length);
    const closeMatch = body.match(/[ \t]*\r?\n?(`{3,}|~{3,})$/);
    if (closeMatch && closeMatch[1][0] === markerChar && closeMatch[1].length >= markerLen) {
      body = body.slice(0, body.length - closeMatch[0].length);
    }
    return body.trim();
  },

  repairJsonStringLiterals(text = '') {
    let out = '';
    let inString = false;
    let index = 0;

    while (index < text.length) {
      const ch = text[index];
      if (!inString) {
        if (ch === '"') inString = true;
        out += ch;
        index += 1;
        continue;
      }

      if (ch === '"') {
        inString = false;
        out += ch;
        index += 1;
        continue;
      }

      if (ch === '\\') {
        const next = text[index + 1];
        if (next && '"\\/bfnrt'.includes(next)) {
          out += `\\${next}`;
          index += 2;
          continue;
        }
        if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(index + 2, index + 6))) {
          out += text.slice(index, index + 6);
          index += 6;
          continue;
        }
        out += '\\\\';
        index += 1;
        continue;
      }

      const code = ch.charCodeAt(0);
      if (code < 0x20) {
        if (ch === '\n') out += '\\n';
        else if (ch === '\r') out += '\\r';
        else if (ch === '\t') out += '\\t';
        else out += `\\u${code.toString(16).padStart(4, '0')}`;
        index += 1;
        continue;
      }

      out += ch;
      index += 1;
    }

    return out;
  },

  parseJsonObject(llmResponse = '') {
    const jsonText = this.unwrapCodeFence(llmResponse);
    try {
      return JSON.parse(jsonText);
    } catch {
      return JSON.parse(this.repairJsonStringLiterals(jsonText));
    }
  },

  normalizeBaseForm(value, originalText) {
    const baseForm = String(value || '').trim();
    const original = String(originalText || '').trim();
    const comparable = text => text.normalize('NFKC').toLocaleLowerCase();
    return !baseForm || comparable(baseForm) === comparable(original) ? '' : baseForm;
  },

  normalizeSynonyms(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    return value
      .map(item => String(item ?? '').trim())
      .filter(item => {
        const key = item.toLowerCase();
        if (!item || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 3);
  },

  parseResponse(llmResponse, options = {}) {
    try {
      const parsed = this.parseJsonObject(llmResponse);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Response must be a JSON object');
      }

      const field = (...names) => names.find(name => Object.prototype.hasOwnProperty.call(parsed, name));
      const translationKey = field('translation', 'Translation');
      if (!translationKey || typeof parsed[translationKey] !== 'string' || !parsed[translationKey].trim()) {
        throw new Error('Response must contain a non-empty string translation');
      }

      const pronunciationKey = field('pronunciation', 'Pronunciation');
      const baseFormKey = field('baseForm', 'base_form', 'BaseForm');
      const partOfSpeechKey = field('partOfSpeech', 'part_of_speech', 'PartOfSpeech');
      const definitionKey = field('definition', 'Definition');
      const exampleKey = field('example', 'Example');
      const textFields = [baseFormKey, pronunciationKey, partOfSpeechKey, definitionKey, exampleKey].filter(Boolean);
      if (textFields.some(key => typeof parsed[key] !== 'string')) {
        throw new Error('Response text fields must be strings');
      }

      const synonymsKey = field('synonyms', 'Synonyms');
      if (synonymsKey && (!Array.isArray(parsed[synonymsKey]) || parsed[synonymsKey].some(item => typeof item !== 'string'))) {
        throw new Error('Response synonyms must be an array of strings');
      }

      const baseForm = options.isWord && baseFormKey
        ? this.normalizeBaseForm(parsed[baseFormKey], options.originalText)
        : '';
      return {
        translation: parsed[translationKey].trim(),
        ...(baseForm ? { baseForm } : {}),
        pronunciation: pronunciationKey ? parsed[pronunciationKey] : '',
        partOfSpeech: partOfSpeechKey ? parsed[partOfSpeechKey] : '',
        synonyms: this.normalizeSynonyms(synonymsKey ? parsed[synonymsKey] : undefined),
        definition: definitionKey ? parsed[definitionKey] : '',
        example: exampleKey ? parsed[exampleKey] : ''
      };
    } catch (error) {
      if (options.willRetryOnInvalid) {
        console.warn('Retrying after invalid LLM response:', error?.message || String(error));
      } else {
        console.error('Error parsing LLM response:', error);
      }
      const invalidResponseError = new Error('Could not parse structured response');
      invalidResponseError.code = 'INVALID_LLM_RESPONSE';
      invalidResponseError.reason = error?.message || 'Invalid JSON structure';
      throw invalidResponseError;
    }
  }
};

globalThis.InferenceResponseUtils = InferenceResponseUtils;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { InferenceResponseUtils };
}
