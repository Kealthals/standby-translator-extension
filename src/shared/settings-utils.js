/**
 * Shared settings helpers.
 * Keeps generic inference settings and legacy Ollama aliases compatible.
 */

const SettingsUtils = {
  hasOwn(settings, key) {
    return Object.prototype.hasOwnProperty.call(settings, key);
  },

  getInferenceEndpoint(settings = {}) {
    return settings.inferenceEndpoint || settings.ollamaEndpoint || '';
  },

  getInferenceModel(settings = {}) {
    return settings.inferenceModel || settings.ollamaModel || '';
  },

  normalizeSettings(savedSettings = {}, defaults = {}) {
    const normalized = { ...defaults, ...savedSettings };

    const hasInferenceEndpoint = this.hasOwn(savedSettings, 'inferenceEndpoint');
    const hasLegacyEndpoint = this.hasOwn(savedSettings, 'ollamaEndpoint');
    const hasInferenceModel = this.hasOwn(savedSettings, 'inferenceModel');
    const hasLegacyModel = this.hasOwn(savedSettings, 'ollamaModel');

    if (hasInferenceEndpoint) {
      normalized.inferenceEndpoint = savedSettings.inferenceEndpoint;
    } else if (hasLegacyEndpoint) {
      normalized.inferenceEndpoint = savedSettings.ollamaEndpoint;
    } else {
      normalized.inferenceEndpoint = defaults.inferenceEndpoint || defaults.ollamaEndpoint || '';
    }

    if (hasInferenceModel) {
      normalized.inferenceModel = savedSettings.inferenceModel;
    } else if (hasLegacyModel) {
      normalized.inferenceModel = savedSettings.ollamaModel;
    } else {
      normalized.inferenceModel = defaults.inferenceModel || defaults.ollamaModel || '';
    }

    normalized.ollamaEndpoint = hasLegacyEndpoint
      ? savedSettings.ollamaEndpoint
      : normalized.inferenceEndpoint;
    normalized.ollamaModel = hasLegacyModel
      ? savedSettings.ollamaModel
      : normalized.inferenceModel;

    return normalized;
  },

  withLegacyConnectionAliases(settings = {}) {
    const settingsToSave = { ...settings };

    if (this.hasOwn(settingsToSave, 'inferenceEndpoint')) {
      settingsToSave.ollamaEndpoint = settingsToSave.inferenceEndpoint;
    } else if (this.hasOwn(settingsToSave, 'ollamaEndpoint')) {
      settingsToSave.inferenceEndpoint = settingsToSave.ollamaEndpoint;
    }

    if (this.hasOwn(settingsToSave, 'inferenceModel')) {
      settingsToSave.ollamaModel = settingsToSave.inferenceModel;
    } else if (this.hasOwn(settingsToSave, 'ollamaModel')) {
      settingsToSave.inferenceModel = settingsToSave.ollamaModel;
    }

    return settingsToSave;
  },

  hasPronunciationDelimiters(pronunciation) {
    const value = String(pronunciation || '').trim();

    return (value.startsWith('/') && value.endsWith('/')) ||
      (value.startsWith('[') && value.endsWith(']'));
  },

  formatPronunciation(pronunciation) {
    const value = String(pronunciation || '').trim();

    if (!value) {
      return '';
    }

    if (this.hasPronunciationDelimiters(value)) {
      return value;
    }

    return `/${value}/`;
  },

  async shouldRenderTtsControls(settings = {}) {
    if (!settings.enableTTS) {
      return false;
    }

    const now = Date.now();
    const cached = this.ttsAvailabilityCache;
    if (cached && (now - cached.checkedAt) < 10000) {
      return cached.available;
    }

    try {
      const response = await chrome.runtime.sendMessage({ type: 'TTS_GET_AVAILABILITY' });
      const available = Boolean(response?.available);
      this.ttsAvailabilityCache = { available, checkedAt: now };
      return available;
    } catch (error) {
      console.warn('Unable to check TTS availability:', error);
      this.ttsAvailabilityCache = { available: false, checkedAt: now };
      return false;
    }
  }
};

globalThis.SettingsUtils = SettingsUtils;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SettingsUtils };
}
