/** Converts cached word translations to portable Markdown flash cards. */
const WordCardMarkdown = {
  escape(text) {
    return String(text || '').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
  },

  build(entries = [], formatPronunciation = value => value, exportedAt = new Date().toISOString()) {
    const cards = entries.map(entry => {
      const lines = [
        `## ${this.escape(entry.originalText)}`,
        '',
        `- **Translation:** ${this.escape(entry.translation || '-')}`
      ];
      if (entry.baseForm) lines.push(`- **Base form:** ${this.escape(entry.baseForm)}`);
      const pronunciation = this.escape(formatPronunciation(entry.pronunciation));
      if (pronunciation) lines.push(`- **Pronunciation:** ${pronunciation}`);
      if (entry.partOfSpeech) lines.push(`- **Part of Speech:** ${this.escape(entry.partOfSpeech)}`);
      if (entry.definition) lines.push(`- **Definition:** ${this.escape(entry.definition)}`);
      if (entry.example) lines.push(`- **Sample:** ${this.escape(entry.example)}`);
      return lines.join('\n');
    });
    return ['# Standby Translator Word Cards', '', `Exported: ${exportedAt}`, `Cards: ${entries.length}`, '', ...cards].join('\n\n');
  }
};

globalThis.WordCardMarkdown = WordCardMarkdown;
