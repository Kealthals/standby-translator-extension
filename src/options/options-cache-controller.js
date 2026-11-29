const OptionsCacheController = {
  createActions(elements, state, deps) {
    const actions = {
      async loadCacheStats() {
        await OptionsCacheController.loadStats(elements, deps.send, deps.showStatus, deps.logError);
      },

      async clearCache() {
        await OptionsCacheController.clear({
          confirm: deps.confirm,
          send: deps.send,
          showStatus: deps.showStatus,
          reloadStats: actions.loadCacheStats,
          reloadWords: actions.loadWordCachePage,
          isWordPanelVisible: actions.isWordPanelVisible
        });
      },

      async cleanupCache() {
        await OptionsCacheController.cleanup({
          send: deps.send,
          showStatus: deps.showStatus,
          reloadStats: actions.loadCacheStats,
          reloadWords: actions.loadWordCachePage,
          getWordPage: () => state.get().page,
          isWordPanelVisible: actions.isWordPanelVisible,
          logError: deps.logError
        });
      },

      async loadWordCachePage(page = 1) {
        const sourceLang = deps.getSourceLang();
        const sourceLabel = deps.getSourceLabel();
        const nextState = await OptionsCacheController.loadWordPage({
          page,
          pageSize: state.get().pageSize,
          sourceLang,
          sourceLabel,
          elements,
          getEntries: actions.getWordCacheEntries,
          render: next => {
            state.set(next);
            actions.renderWordCache();
          },
          escapeHtml: deps.escapeHtml
        });

        if (nextState) {
          state.set(nextState);
        }
      },

      async getWordCacheEntries(page, pageSize) {
        return OptionsCacheController.wordEntriesWithLocalFallback(page, pageSize, deps.getSourceLang(), {
          send: deps.send,
          readLocal: deps.readLocal,
          listEntries: deps.listEntries
        });
      },

      renderWordCache() {
        deps.renderWordCache(elements, state.get());
      },

      async exportWordCacheMarkdown() {
        const sourceLang = deps.getSourceLang();
        await OptionsCacheController.exportWordCacheMarkdown({
          getEntries: (page, pageSize) => OptionsCacheController.wordEntriesWithLocalFallback(page, pageSize, sourceLang, {
            send: deps.send,
            readLocal: deps.readLocal,
            listEntries: deps.listEntries
          }),
          buildMarkdown: deps.buildMarkdown,
          formatPronunciation: deps.formatPronunciation,
          createBlob: deps.createBlob,
          createObjectUrl: deps.createObjectUrl,
          createLink: deps.createLink,
          revokeObjectUrl: deps.revokeObjectUrl,
          showStatus: deps.showStatus,
          now: deps.now,
          sourceLang
        });
      },

      async exportWordCacheCsv() {
        const sourceLang = deps.getSourceLang();
        await OptionsCacheController.exportWordCacheCsv({
          getEntries: (page, pageSize) => OptionsCacheController.wordEntriesWithLocalFallback(page, pageSize, sourceLang, {
            send: deps.send,
            readLocal: deps.readLocal,
            listEntries: deps.listEntries
          }),
          buildCsv: deps.buildCsv,
          createBlob: deps.createBlob,
          createObjectUrl: deps.createObjectUrl,
          createLink: deps.createLink,
          revokeObjectUrl: deps.revokeObjectUrl,
          showStatus: deps.showStatus,
          now: deps.now,
          sourceLang
        });
      },

      async refreshWordCacheForSourceLang() {
        if (actions.isWordPanelVisible()) {
          await actions.loadWordCachePage(1);
        }
      },

      isWordPanelVisible() {
        return elements.wordCachePanel.style.display !== 'none';
      }
    };

    return actions;
  },

  applyStats(elements, stats) {
    const view = OptionsCacheViewUtils.statsView(stats);
    elements.cacheEntries.textContent = view.entries;
    elements.cacheAccesses.textContent = view.accesses;
    elements.cacheAvgAccesses.textContent = view.averageAccesses;
    elements.cacheSize.textContent = view.size;
    elements.cacheUtilization.textContent = view.utilization;
    if (view.quota) {
      elements.storageQuota.textContent = view.quota.text;
      elements.storageQuotaRow.style.display = 'flex';
      elements.storageQuota.style.color = view.quota.high ? '#dc3545' : '#667eea';
    } else {
      elements.storageQuotaRow.style.display = 'none';
    }
  },

  async loadStats(elements, send, showStatus, logError) {
    try {
      const response = await send({ type: 'GET_CACHE_STATS' });
      OptionsCacheController.applyStats(elements, response?.stats);
    } catch (error) {
      logError('Error loading cache stats:', error);
      showStatus('Error loading cache statistics', 'error');
    }
  },

  async clear({ confirm, send, showStatus, reloadStats, reloadWords, isWordPanelVisible }) {
    if (!confirm('Clear all cached translations? This cannot be undone.')) {
      return false;
    }

    try {
      showStatus('Clearing cache...', 'info');
      const response = await send({ type: 'CLEAR_CACHE' });

      if (!response?.success) {
        throw new Error('Failed to clear cache');
      }

      showStatus('✅ Cache cleared successfully!', 'success');
      await reloadStats();
      if (isWordPanelVisible()) {
        await reloadWords(1);
      }
      return true;
    } catch (error) {
      showStatus('❌ Error clearing cache: ' + error.message, 'error');
      return false;
    }
  },

  async cleanup({ send, showStatus, reloadStats, reloadWords, getWordPage, isWordPanelVisible, logError }) {
    try {
      showStatus('Cleaning up expired entries...', 'info');
      const response = await send({ type: 'CLEANUP_CACHE' });

      if (!response || response.removedCount === undefined) {
        throw new Error('Failed to cleanup cache');
      }

      const status = OptionsCacheViewUtils.cleanupStatus(response.removedCount);
      showStatus(status.message, status.type);
      await reloadStats();
      if (isWordPanelVisible()) {
        await reloadWords(getWordPage());
      }
      return true;
    } catch (error) {
      logError('Error cleaning up cache:', error);
      showStatus('❌ Error cleaning up cache: ' + error.message, 'error');
      return false;
    }
  },

  async loadWordPage({ page, pageSize, sourceLang = 'auto', sourceLabel = 'All source languages', elements, getEntries, render, escapeHtml }) {
    try {
      elements.wordCachePanel.style.display = 'block';
      elements.wordCacheList.innerHTML = '<div class="word-cache-empty">Loading cached words...</div>';

      const response = await getEntries(page, pageSize);
      const nextState = {
        page: response.page || 1,
        pageSize: response.pageSize || 50,
        total: response.total || 0,
        totalPages: response.totalPages || 1,
        sourceLang,
        sourceLabel,
        entries: response.entries
      };

      render(nextState);
      return nextState;
    } catch (error) {
      elements.wordCacheList.innerHTML = `<div class="word-cache-empty">Error loading cached words: ${escapeHtml(error.message)}</div>`;
      elements.exportWordCache.disabled = true;
      if (elements.exportWordCacheCsv) elements.exportWordCacheCsv.disabled = true;
      return null;
    }
  },

  async wordEntries(page, pageSize, sourceLang, send, localFallback) {
    try {
      const response = await send({ type: 'LIST_WORD_CACHE_ENTRIES', page, pageSize, sourceLang });
      if (response && Array.isArray(response.entries)) return response;
    } catch (error) {
      // Fall through to the local cache fallback.
    }
    return localFallback(page, pageSize);
  },

  async localWordEntries(page, pageSize, sourceLang, readLocal, listEntries) {
    const result = await readLocal(['translation_cache', 'cache_metadata']);
    return listEntries(result.translation_cache || {}, result.cache_metadata || {}, page, pageSize, sourceLang);
  },

  async wordEntriesWithLocalFallback(page, pageSize, sourceLang, { send, readLocal, listEntries }) {
    return OptionsCacheController.wordEntries(
      page,
      pageSize,
      sourceLang,
      message => send(message),
      (fallbackPage, fallbackPageSize) => OptionsCacheController.localWordEntries(
        fallbackPage,
        fallbackPageSize,
        sourceLang,
        readLocal,
        listEntries
      )
    );
  },

  async exportWordCacheMarkdown({
    getEntries,
    buildMarkdown,
    formatPronunciation,
    createBlob,
    createObjectUrl,
    createLink,
    revokeObjectUrl,
    showStatus,
    now,
    sourceLang = 'auto'
  }) {
    return OptionsWordExporter.exportMarkdown({
      collectEntries: () => OptionsWordExporter.collectEntries(getEntries),
      buildMarkdown: entries => buildMarkdown(entries, formatPronunciation),
      createBlob,
      createObjectUrl,
      createLink,
      revokeObjectUrl,
      showStatus,
      now,
      sourceLang
    });
  },

  async exportWordCacheCsv({
    getEntries,
    buildCsv,
    createBlob,
    createObjectUrl,
    createLink,
    revokeObjectUrl,
    showStatus,
    now,
    sourceLang = 'auto'
  }) {
    return OptionsWordExporter.exportCsv({
      collectEntries: () => OptionsWordExporter.collectEntries(getEntries),
      buildCsv,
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
globalThis.OptionsCacheController = OptionsCacheController;
