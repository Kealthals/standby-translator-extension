/**
 * Storage Manager
 * Handles all extension settings storage and retrieval
 */

const DEFAULT_SETTINGS = {
  // Connection
  endpointType: 'ollama',
  inferenceEndpoint: 'http://localhost:11434',
  inferenceModel: 'Gemma4:E4B',
  articleModel: 'translategemma:latest',
  articleSourceLang: '',
  articleTargetLang: '',
  // Legacy aliases kept for existing installs and older code paths.
  ollamaEndpoint: 'http://localhost:11434',
  ollamaModel: 'Gemma4:E4B',
  
  // Translation
  sourceLang: 'auto',
  targetLang: 'en',
  includePronunciation: true,
  includeExamples: true,
  noThinking: true,
  autoTranslateOnDoubleClick: true,
  enableTTS: false,
  ttsSpeed: 0.9,
  ttsVoiceName: '',
  autoReadOnTranslate: false,
  
  // Prompts - Word Translation
  wordSystemPrompt: `You are a bilingual dictionary assistant. For a single word, return only valid JSON with no markdown, no code fences, and no extra text.

Use this exact schema:
{
  "translation": "best translation in target language",
  "baseForm": "dictionary form of the source word, or an empty string when the input is already the dictionary form",
  "partOfSpeech": "noun/verb/adjective/adverb/preposition/conjunction/pronoun/interjection/phrase/other",
  "pronunciation": "IPA pronunciation of the source word without surrounding slashes or brackets",
  "synonyms": ["1 to 3 common source-language synonyms"],
  "definition": "concise definition in target language, followed by a brief explanation in source language in parentheses",
  "example": "short natural example sentence using the source word"
}

Rules:
- Keep "translation" concise.
- Keep "baseForm" in the source language. Use the dictionary form for conjugated, declined, comparative, or otherwise inflected input; otherwise use an empty string.
- Keep "synonyms" in the source language and prefer familiar common words.
- Use the most common meaning unless context suggests otherwise.
- Keep "definition" under 40 words before the parenthesized source language explanation.
- Write "example" in the source language, not English, unless the source word is English.
- Do not add fields.
- Do not omit fields.
- If unsure, use an empty string for unknown text values and an empty array for "synonyms".`,
  
  wordPromptTemplate: `Translate the following word from {source_lang} to {target_lang}:
"{text}"

Provide the translation, source-language dictionary form when the input is inflected, IPA pronunciation without surrounding slashes or brackets, part of speech, 1 to 3 common synonyms in {source_lang}, bilingual definition, and one example sentence in {source_lang}. Return valid JSON only.`,
  
  // Prompts - Sentence Translation
  sentenceSystemPrompt: `You are a translation assistant. Provide accurate, natural translations for sentences and phrases. Translate all source content; do not summarize, omit content, or stop early. Avoid long sentences. Preserve the source text structure, including line breaks, paragraph breaks, list markers, and indentation where possible.
Output your response in the following JSON format:
{
  "translation": "translated text"
}`,
  
  sentencePromptTemplate: `Translate the following text from {source_lang} to {target_lang}:
"{text}"

Provide only the translation in valid JSON format.`,
  
  // UI
  theme: 'auto', // light, dark, auto
  fontSize: 'medium', // small, medium, large
  popupPosition: 'cursor', // cursor, fixed
  
  // Advanced
  requestTimeout: 60000, // ms
  retryAttempts: 1,
  maxOutputTokens: 2048,
  temperature: 0.2,
  topP: 0.95,
  topK: 64
};

class StorageManager {
  /**
   * Get all settings, merging saved settings with defaults
   */
  async getSettings() {
    try {
      const result = await chrome.storage.sync.get(null);
      // Merge with defaults to ensure all keys exist
      return SettingsUtils.normalizeSettings(result, DEFAULT_SETTINGS);
    } catch (error) {
      console.error('Error loading settings:', error);
      return DEFAULT_SETTINGS;
    }
  }

  /**
   * Get a single setting value
   */
  async getSetting(key) {
    const settings = await this.getSettings();
    return settings[key];
  }

  /**
   * Save a single setting
   */
  async saveSetting(key, value) {
    // Validate before saving
    if (!this.validateSetting(key, value)) {
      throw new Error(`Invalid value for setting: ${key}`);
    }
    
    try {
      await chrome.storage.sync.set(SettingsUtils.withLegacyConnectionAliases({ [key]: value }));
      return true;
    } catch (error) {
      console.error('Error saving setting:', error);
      throw error;
    }
  }

  /**
   * Save multiple settings at once
   */
  async saveSettings(settings) {
    // Validate all settings
    for (const [key, value] of Object.entries(settings)) {
      if (!this.validateSetting(key, value)) {
        throw new Error(`Invalid value for setting: ${key}`);
      }
    }
    
    try {
      await chrome.storage.sync.set(SettingsUtils.withLegacyConnectionAliases(settings));
      return true;
    } catch (error) {
      console.error('Error saving settings:', error);
      throw error;
    }
  }

  /**
   * Reset all settings to defaults
   */
  async resetToDefaults() {
    try {
      await chrome.storage.sync.clear();
      await chrome.storage.sync.set(DEFAULT_SETTINGS);
      return true;
    } catch (error) {
      console.error('Error resetting settings:', error);
      throw error;
    }
  }

  /**
   * Validate a setting value
   */
  validateSetting(key, value) {
    switch (key) {
      case 'inferenceEndpoint':
      case 'ollamaEndpoint':
        // Must be a supported local inference endpoint allowed by manifest host permissions
        try {
          const url = new URL(value);
          return url.protocol === 'http:' &&
            ['localhost', '127.0.0.1'].includes(url.hostname);
        } catch {
          return false;
        }

      case 'endpointType':
        return ['ollama', 'llamacpp'].includes(value);
      
      case 'requestTimeout':
        return typeof value === 'number' && value >= 1000 && value <= 60000;
      
      case 'retryAttempts':
        return typeof value === 'number' && value >= 0 && value <= 3;

      case 'maxOutputTokens':
        return typeof value === 'number' && value >= 200 && value <= 8192;

      case 'temperature':
        return typeof value === 'number' && value >= 0 && value <= 2;

      case 'topP':
        return typeof value === 'number' && value >= 0 && value <= 1;

      case 'topK':
        return typeof value === 'number' && value >= 1 && value <= 500;

      case 'theme':
        return ['light', 'dark', 'auto'].includes(value);
      
      case 'fontSize':
        return ['small', 'medium', 'large'].includes(value);
      
      case 'popupPosition':
        return ['cursor', 'fixed'].includes(value);
      
      case 'includePronunciation':
      case 'includeExamples':
      case 'noThinking':
      case 'autoTranslateOnDoubleClick':
      case 'enableTTS':
      case 'autoReadOnTranslate':
        return typeof value === 'boolean';

      case 'ttsSpeed':
        return typeof value === 'number' && value >= 0.5 && value <= 2.0;

      case 'ttsVoiceName':
        return typeof value === 'string';
      
      case 'wordSystemPrompt':
      case 'wordPromptTemplate':
      case 'sentenceSystemPrompt':
      case 'sentencePromptTemplate':
        return typeof value === 'string' && value.length > 0;
      
      case 'inferenceModel':
      case 'ollamaModel':
      case 'articleModel':
      case 'sourceLang':
      case 'targetLang':
        return typeof value === 'string' && value.length > 0;

      case 'articleSourceLang':
      case 'articleTargetLang':
        return typeof value === 'string' && value !== 'auto';
      
      default:
        return true; // Allow unknown settings
    }
  }

  /**
   * Get default settings
   */
  getDefaults() {
    return { ...DEFAULT_SETTINGS };
  }

  /**
   * Subscribe to persisted sync settings updates
   */
  onSettingsChanged(callback) {
    if (typeof callback !== 'function' || !chrome?.storage?.onChanged?.addListener) {
      return () => {};
    }
    const listener = async (changes, areaName) => {
      if (areaName !== 'sync' || !changes || !Object.keys(changes).length) return;
      const settings = await this.getSettings();
      callback(settings, Object.keys(changes));
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener?.(listener);
  }
}

// Export singleton instance
const storageManager = new StorageManager();

// Make it available globally for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { storageManager, StorageManager, DEFAULT_SETTINGS };
}
