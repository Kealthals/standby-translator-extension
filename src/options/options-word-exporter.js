/** Export orchestration for options-page cached word entries. */
const OptionsWordExporter = {
  async collectEntries(getPage) {
    const entries = [];
    let page = 1;
    let totalPages = 1;
    do {
      const response = await getPage(page, 50);
      entries.push(...response.entries);
      totalPages = response.totalPages || 1;
      page += 1;
    } while (page <= totalPages);
    return entries;
  },

  fileSuffix(sourceLang = 'auto') {
    return String(sourceLang || 'auto') === 'auto' ? 'all' : String(sourceLang);
  },

  async exportFile({ collectEntries, buildContent, extension, mimeType, emptyMessage, successMessage, errorPrefix, createBlob, createObjectUrl, createLink, revokeObjectUrl, showStatus, now, sourceLang = 'auto' }) {
    try {
      const allEntries = await collectEntries();

      if (allEntries.length === 0) {
        showStatus(emptyMessage, 'warning');
        return false;
      }

      const content = buildContent(allEntries);
      const blob = createBlob(content, mimeType);
      const url = createObjectUrl(blob);
      const link = createLink();
      link.href = url;
      link.download = `standby-word-cache-${OptionsWordExporter.fileSuffix(sourceLang)}-${now().toISOString().slice(0, 10)}.${extension}`;
      link.click();
      revokeObjectUrl(url);

      showStatus(successMessage(allEntries.length), 'success');
      return true;
    } catch (error) {
      showStatus(`${errorPrefix}: ${error.message}`, 'error');
      return false;
    }
  },

  async exportMarkdown({ collectEntries, buildMarkdown, createBlob, createObjectUrl, createLink, revokeObjectUrl, showStatus, now, sourceLang = 'auto' }) {
    return OptionsWordExporter.exportFile({
      collectEntries,
      buildContent: buildMarkdown,
      extension: 'md',
      mimeType: 'text/markdown',
      emptyMessage: 'No cached single words to export.',
      successMessage: count => `Exported ${count} word cards.`,
      errorPrefix: 'Error exporting word cards',
      createBlob,
      createObjectUrl,
      createLink,
      revokeObjectUrl,
      showStatus,
      now,
      sourceLang
    });
  },

  async exportCsv({ collectEntries, buildCsv, createBlob, createObjectUrl, createLink, revokeObjectUrl, showStatus, now, sourceLang = 'auto' }) {
    return OptionsWordExporter.exportFile({
      collectEntries,
      buildContent: buildCsv,
      extension: 'csv',
      mimeType: 'text/csv',
      emptyMessage: 'No cached single words to export as CSV.',
      successMessage: count => `Exported ${count} word rows as CSV.`,
      errorPrefix: 'Error exporting word CSV',
      createBlob,
      createObjectUrl,
      createLink,
      revokeObjectUrl,
      showStatus,
      now,
      sourceLang
    });
  }
};

globalThis.OptionsWordExporter = OptionsWordExporter;
