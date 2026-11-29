/** Pure cache-management display state for the options page. */
const OptionsCacheViewUtils = {
  statsView(stats) {
    if (!stats) return { entries: '0', accesses: '0', averageAccesses: '0', size: '0 KB', utilization: '0%', quota: null };
    const quotaInfo = stats.quotaInfo;
    return {
      entries: `${stats.entries} / ${stats.maxCacheSize}`,
      accesses: `${stats.totalAccesses ?? 0}`,
      averageAccesses: `${stats.averageAccesses ?? 0}`,
      size: `${stats.estimatedSizeKB} KB`,
      utilization: `${stats.utilizationPercent}%`,
      quota: quotaInfo ? {
        text: `${(quotaInfo.usedBytes / (1024 * 1024)).toFixed(2)} MB / ${(quotaInfo.quotaBytes / (1024 * 1024)).toFixed(1)} MB (${quotaInfo.percentUsed}%)`,
        high: parseFloat(quotaInfo.percentUsed) > 80
      } : null
    };
  },

  cleanupStatus(removedCount) {
    return removedCount > 0
      ? { message: `✅ Removed ${removedCount} expired entries`, type: 'success' }
      : { message: 'No expired entries found', type: 'info' };
  },

  wordPageView({ entries = [], page = 1, pageSize = 50, total = 0, totalPages = 1, sourceLabel = 'All source languages' } = {}) {
    const filterText = `Showing recent words for: ${sourceLabel}`;
    return {
      summary: total === 0
        ? `${filterText}. No cached single words found.`
        : `${filterText}. Showing up to ${pageSize} per page. ${total} cached ${total === 1 ? 'word' : 'words'} found.`,
      pageLabel: `Page ${page} / ${totalPages}`,
      disablePrevious: page <= 1,
      disableNext: page >= totalPages,
      disableExport: total === 0,
      empty: entries.length === 0
    };
  }
};

globalThis.OptionsCacheViewUtils = OptionsCacheViewUtils;
