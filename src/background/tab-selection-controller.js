/** Retrieves selected text from a content script with a safe fallback. */
const TabSelectionController = {
  trimBoundaryLineBreaks(text) {
    return String(text || '').replace(/^[\r\n]+|[\r\n]+$/g, '');
  },

  async getText(tab, fallbackText, send) {
    if (!tab?.id) return String(fallbackText || '').trim();
    const response = await send(tab.id, { type: 'GET_SELECTED_TEXT' });
    return typeof response?.text === 'string'
      ? this.trimBoundaryLineBreaks(response.text)
      : String(fallbackText || '').trim();
  }
};

globalThis.TabSelectionController = TabSelectionController;
