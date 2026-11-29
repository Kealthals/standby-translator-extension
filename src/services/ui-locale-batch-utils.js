/** Batch prompt construction, JSON delimiter recovery, and candidate text extraction for LLM UI localization. */
const UiLocaleBatchUtils = {
  extractCandidateText(rawValue) {
    if (typeof rawValue === 'string') return rawValue;
    if (rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)) {
      const nested = rawValue.text ?? rawValue.translation ?? rawValue.value;
      if (typeof nested === 'string') return nested;
    }
    return null;
  },

  repairBatchDelimiters(text = '') {
    const trimmed = String(text || '').trim();
    if (!trimmed.startsWith('{')) return trimmed;

    let out = '';
    let inString = false;
    const expectedClosers = [];

    for (let i = 0; i < trimmed.length; i += 1) {
      const ch = trimmed[i];
      if (inString) {
        out += ch;
        if (ch === '\\' && i + 1 < trimmed.length) {
          out += trimmed[i + 1];
          i += 1;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
        out += ch;
        continue;
      }
      if (ch === ',') {
        let next = i + 1;
        while (next < trimmed.length && /\s/.test(trimmed[next])) next += 1;
        if (trimmed[next] === '}' || trimmed[next] === ']') continue;
      }
      if (ch === '{' || ch === '[') {
        expectedClosers.push(ch === '{' ? '}' : ']');
        out += ch;
      } else if (ch === '}' || ch === ']') {
        if (expectedClosers.length > 0) out += expectedClosers.pop();
      } else {
        out += ch;
      }
    }
    if (!inString && expectedClosers.length > 0) {
      out += expectedClosers.reverse().join('');
    }
    return out;
  },

  parseBatchJson(rawContent = '', responseUtils = globalThis.InferenceResponseUtils) {
    let parsed;
    try {
      parsed = responseUtils.parseJsonObject(rawContent);
    } catch {
      const unwrapped = responseUtils.unwrapCodeFence(rawContent);
      const repaired = this.repairBatchDelimiters(responseUtils.repairJsonStringLiterals(unwrapped));
      parsed = JSON.parse(repaired);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Model did not return a JSON object for UI localization.');
    }
    return parsed;
  },

  buildBatchMessages(batchKeys, targetLanguage, { catalog = globalThis.UiCatalog, model = '', isRetry = false } = {}) {
    const inputMap = {};
    const notes = [];
    for (const key of batchKeys) {
      inputMap[key] = catalog.defaultText(key);
      notes.push(`- ${key}: ${catalog.hint(key)}`);
    }

    const system = [
      `You are a software UI localization expert translating a browser extension interface from English into ${targetLanguage}.`,
      'Return ONLY one valid flat JSON object mapping each exact input key to its translated string value: {"key": "translated string"}.',
      'Do not return nested objects, arrays, markdown code fences, commentary, or extra keys.',
      'Rules:',
      '- Keep every {placeholder} token (such as {count}, {current}, {total}, {completed}, {chunk}, {chars}, {chunks}, {model}, {models}, {server}, {endpoint}, {port}, {origin}, {status}, {version}, {error}, {voice}, {language}, {done}, {shortcut}, {filename}) character-for-character identical.',
      '- Keep the product names "Standby" and "Standby Translator" untranslated.',
      '- Keep button labels concise and natural for software UI; use context notes only to disambiguate meaning.',
      '- Preserve leading emojis if present in the source text, and do not add line breaks.'
    ].join('\n');

    const userParts = [
      'Context notes (for disambiguation only — do NOT include in output):',
      notes.join('\n'),
      '',
      `Translate the English string values into ${targetLanguage} and return {"<key>": "<translated string>"} JSON only:`,
      JSON.stringify(inputMap)
    ];
    if (isRetry) {
      userParts.push(
        '',
        'IMPORTANT: Your previous output was invalid JSON. Return ONLY one flat JSON object starting with { and ending with }, where every value is a plain string with escaped double quotes (\\").'
      );
    }
    const user = userParts.join('\n');

    if (/translategemma/i.test(String(model || ''))) {
      return [{ role: 'user', content: `${system}\n\n${user}` }];
    }
    return [{ role: 'system', content: system }, { role: 'user', content: user }];
  }
};

globalThis.UiLocaleBatchUtils = UiLocaleBatchUtils;
