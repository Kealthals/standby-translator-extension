/** Shared localhost HTTP utilities: endpoint normalization, abort/timeout scopes, and error-body extraction. */
const LocalHttpUtils = {
  normalizeEndpoint(endpoint, fallback = 'http://localhost:11434') {
    return String(endpoint || fallback).trim().replace(/\/+$/, '');
  },

  createAbortScope({ timeout = 60000, minTimeout = 1, signal: externalSignal } = {}) {
    const controller = new AbortController();
    let cancelled = Boolean(externalSignal?.aborted);
    const cancel = () => {
      cancelled = true;
      controller.abort();
    };
    if (externalSignal) externalSignal.addEventListener('abort', cancel, { once: true });
    if (cancelled) controller.abort();

    const ms = Math.max(minTimeout, Number(timeout) || 60000);
    let timeoutId = setTimeout(() => controller.abort(), ms);

    return {
      signal: controller.signal,
      isCancelled: () => cancelled,
      resetTimeout(nextTimeout = ms) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => controller.abort(), Math.max(minTimeout, Number(nextTimeout) || ms));
      },
      dispose() {
        clearTimeout(timeoutId);
        externalSignal?.removeEventListener('abort', cancel);
      }
    };
  },

  async readErrorDetail(response) {
    try {
      let data = null;
      let rawText = '';
      if (typeof response?.text === 'function') {
        rawText = (await response.text()).trim();
        if (rawText.startsWith('{')) {
          try { data = JSON.parse(rawText); } catch {}
        }
      } else if (typeof response?.json === 'function') {
        data = await response.json();
      }
      const msg = typeof data?.error === 'string'
        ? data.error
        : (typeof data?.error?.message === 'string' ? data.error.message : (typeof data?.message === 'string' ? data.message : ''));
      const detail = (msg || (!rawText.startsWith('<') ? rawText : '')).replace(/\s+/g, ' ').trim();
      return detail ? detail.slice(0, 200) : '';
    } catch {
      return '';
    }
  }
};

globalThis.LocalHttpUtils = LocalHttpUtils;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { LocalHttpUtils };
}
