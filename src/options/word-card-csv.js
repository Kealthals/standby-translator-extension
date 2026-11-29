/** Converts cached word translations to CSV rows without a header. */
const WordCardCsv = {
  escape(value) {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  },

  build(entries = []) {
    return entries
      .map(entry => `${this.escape(entry.originalText)},${this.escape(entry.translation || '')}`)
      .join('\n');
  }
};

globalThis.WordCardCsv = WordCardCsv;
