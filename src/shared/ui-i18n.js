/** Synchronous UI localization runtime, safe DOM attribute binder, and Intl language-name formatter. */
const UiI18n = {
  activeLocale: 'en',
  activeBcp47: 'en',
  activeTranslations: {},

  catalog() {
    return globalThis.UiCatalog;
  },

  setPack(localeKey = 'en', entries = {}, bcp47 = '') {
    const catalog = this.catalog();
    this.activeLocale = localeKey || 'en';
    this.activeBcp47 = bcp47 || (localeKey.startsWith('custom:') ? '' : localeKey);
    this.activeTranslations = {};
    if (!catalog || this.activeLocale === 'en') return;

    for (const [key, record] of Object.entries(entries || {})) {
      const rawValue = typeof record === 'string' ? record : record?.value;
      const valid = catalog.validateTranslation(key, rawValue);
      if (valid) {
        this.activeTranslations[key] = valid;
      }
    }
  },

  t(key, params = {}) {
    const catalog = this.catalog();
    const base = catalog ? catalog.defaultText(key) : key;
    const template = (this.activeLocale !== 'en' && this.activeTranslations[key]) || base;
    return String(template).replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => (
      Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
    ));
  },

  languageName(code, fallbackName = '') {
    const normalized = String(code || '').trim();
    if (!normalized || normalized === 'auto') {
      return this.t('lang.auto');
    }
    if (this.activeLocale !== 'en' && this.activeBcp47 && typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      try {
        const display = new Intl.DisplayNames([this.activeBcp47], { type: 'language', fallback: 'none' }).of(normalized);
        if (display && display.toLowerCase() !== normalized.toLowerCase()) {
          return display;
        }
      } catch {
        // Fall back to default English name when locale tag is non-standard.
      }
    }
    return fallbackName || normalized.toUpperCase();
  },

  translateLanguageSelect(selectEl) {
    if (!selectEl?.options) return;
    Array.from(selectEl.options).forEach(option => {
      const code = option.value;
      if (!code) return;
      if (!option.dataset.defaultLabel) {
        option.dataset.defaultLabel = option.textContent;
      }
      option.textContent = code === 'auto'
        ? this.t('lang.auto')
        : this.languageName(code, option.dataset.defaultLabel);
    });
  },

  translateDocument(root = globalThis.document) {
    if (!root?.querySelectorAll) return;
    if (root.documentElement && this.activeBcp47) {
      root.documentElement.lang = this.activeBcp47;
    }

    root.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (!key) return;
      el.textContent = this.t(key);
      if (el.dataset && 'originalLabel' in el.dataset) {
        delete el.dataset.originalLabel;
      }
    });

    root.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', this.t(key));
    });

    root.querySelectorAll('[data-i18n-title]').forEach(el => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', this.t(key));
    });

    root.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
      const key = el.getAttribute('data-i18n-aria-label');
      if (key) el.setAttribute('aria-label', this.t(key));
    });

    root.querySelectorAll('select[data-i18n-lang-select]').forEach(sel => {
      this.translateLanguageSelect(sel);
    });
  }
};

globalThis.UiI18n = UiI18n;
