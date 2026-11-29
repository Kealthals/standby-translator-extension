class CacheService {
  constructor(options = {}) {
    this.maxCacheSize = options.maxCacheSize || 1000; // Maximum number of cached items
    this.cacheExpiryDays = options.cacheExpiryDays || 30; // Cache expiry in days
    this.storageKey = 'translation_cache';
    this.metadataKey = 'cache_metadata';
  }

  /**
   * Generate a cache key from text and translation parameters
   */
  generateCacheKey(text, options = {}) {
    return CacheEntryUtils.generateCacheKey(text, options);
  }

  /**
   * Simple hash function for generating cache keys
   */
  simpleHash(str) {
    return CacheEntryUtils.simpleHash(str);
  }

  /**
   * Get cached translation if available and not expired
   */
  async get(text, options = {}) {
    try {
      const cacheKey = this.generateCacheKey(text, options);
      const result = await chrome.storage.local.get([this.storageKey, this.metadataKey]);
      
      const cache = result[this.storageKey] || {};
      const metadata = result[this.metadataKey] || {};
      
      if (!cache[cacheKey]) {
        return null; // Cache miss
      }

      // Check if cache entry has expired
      const entry = cache[cacheKey];
      const cacheTime = metadata[cacheKey]?.timestamp || 0;
      const expiryTime = cacheTime + (this.cacheExpiryDays * 24 * 60 * 60 * 1000);
      
      if (Date.now() > expiryTime) {
        // Cache expired, remove it
        await this.remove(cacheKey);
        return null;
      }

      metadata[cacheKey] = CacheEntryUtils.touchMetadata(metadata[cacheKey]);
      await chrome.storage.local.set({ [this.metadataKey]: metadata });

      console.log('Cache hit for:', text.substring(0, 50));
      return entry;
    } catch (error) {
      console.error('Error reading from cache:', error);
      return null;
    }
  }

  /**
   * Store translation result in cache
   */
  async set(text, translationData, options = {}) {
    try {
      const cacheKey = this.generateCacheKey(text, options);
      const result = await chrome.storage.local.get([this.storageKey, this.metadataKey]);
      
      let cache = result[this.storageKey] || {};
      let metadata = result[this.metadataKey] || {};

      // Check if we need to evict old entries based on count
      const cacheSize = Object.keys(cache).length;
      if (cacheSize >= this.maxCacheSize && !cache[cacheKey]) {
        await this.evictOldest(cache, metadata, 0.1); // Evict 10%
        // Reload after eviction
        const newResult = await chrome.storage.local.get([this.storageKey, this.metadataKey]);
        cache = newResult[this.storageKey] || {};
        metadata = newResult[this.metadataKey] || {};
      }

      cache[cacheKey] = CacheEntryUtils.buildStoredEntry(text, translationData, options);

      metadata[cacheKey] = CacheEntryUtils.buildMetadata(text, options);

      // Attempt to save with quota handling
      await this.saveWithQuotaHandling(cache, metadata);

      console.log('Cached translation for:', text.substring(0, 50), 'model:', options.modelName || '');
    } catch (error) {
      console.error('Error writing to cache:', error);
      // Cache write failure shouldn't break the extension
    }
  }

  buildGenerationMetadata(options = {}) {
    return CacheEntryUtils.buildGenerationMetadata(options);
  }

  /**
   * Save cache data with automatic quota handling
   */
  async saveWithQuotaHandling(cache, metadata, retryCount = 0) {
    try {
      await chrome.storage.local.set({
        [this.storageKey]: cache,
        [this.metadataKey]: metadata
      });
    } catch (error) {
      // Check if quota exceeded
      if (this.isQuotaError(error) && retryCount < 3) {
        console.warn('Storage quota exceeded, evicting entries...');
        
        // Aggressively evict entries (20% on first attempt, then 30%, then 40%)
        const evictionRate = 0.2 + (retryCount * 0.1);
        await this.evictOldest(cache, metadata, evictionRate);
        
        // Reload after eviction
        const result = await chrome.storage.local.get([this.storageKey, this.metadataKey]);
        const newCache = result[this.storageKey] || {};
        const newMetadata = result[this.metadataKey] || {};
        
        // Retry with reduced cache
        return this.saveWithQuotaHandling(newCache, newMetadata, retryCount + 1);
      } else {
        throw error; // Re-throw if not quota error or max retries exceeded
      }
    }
  }

  /**
   * Check if error is a storage quota error
   */
  isQuotaError(error) {
    return CacheEntryUtils.isQuotaError(error);
  }

  /**
   * Remove a specific cache entry
   */
  async remove(cacheKey) {
    try {
      const result = await chrome.storage.local.get([this.storageKey, this.metadataKey]);
      const cache = result[this.storageKey] || {};
      const metadata = result[this.metadataKey] || {};

      delete cache[cacheKey];
      delete metadata[cacheKey];

      await chrome.storage.local.set({
        [this.storageKey]: cache,
        [this.metadataKey]: metadata
      });
    } catch (error) {
      console.error('Error removing cache entry:', error);
    }
  }

  /**
   * Evict oldest/least recently used cache entries
   * @param {Object} cache - Cache data
   * @param {Object} metadata - Metadata
   * @param {Number} evictionRate - Percentage of entries to remove (0.1 = 10%)
   */
  async evictOldest(cache, metadata, evictionRate = 0.1) {
    try {
      const keysToRemove = CacheEntryUtils.oldestKeys(metadata, evictionRate);
      CacheEntryUtils.removeKeys(cache, metadata, keysToRemove);

      await chrome.storage.local.set({
        [this.storageKey]: cache,
        [this.metadataKey]: metadata
      });

      console.log(`Evicted ${keysToRemove.length} cache entries (${(evictionRate * 100).toFixed(0)}%)`);
    } catch (error) {
      console.error('Error evicting cache entries:', error);
    }
  }

  /**
   * Clear all cache entries
   */
  async clear() {
    try {
      await chrome.storage.local.remove([this.storageKey, this.metadataKey]);
      console.log('Cache cleared');
      return true;
    } catch (error) {
      console.error('Error clearing cache:', error);
      return false;
    }
  }

  /**
   * Get cache statistics
   */
  async getStats() {
    try {
      const result = await chrome.storage.local.get([this.storageKey, this.metadataKey]);
      const cache = result[this.storageKey] || {};
      const metadata = result[this.metadataKey] || {};

      const quotaInfo = await CacheEntryUtils.estimateQuota(navigator.storage);
      return CacheEntryUtils.stats(cache, metadata, this.maxCacheSize, quotaInfo);
    } catch (error) {
      console.error('Error getting cache stats:', error);
      return null;
    }
  }

  /**
   * Get list of cached entries (for debugging/management)
   */
  async listEntries(limit = 50) {
    try {
      const result = await chrome.storage.local.get([this.storageKey, this.metadataKey]);
      const cache = result[this.storageKey] || {};
      const metadata = result[this.metadataKey] || {};

      return CacheEntryUtils.listEntries(metadata, limit);
    } catch (error) {
      console.error('Error listing cache entries:', error);
      return [];
    }
  }

  /**
   * Determine whether cached text should be treated as a single word
   */
  isSingleWordText(text) {
    return WordCacheUtils.isSingleWordText(text);
  }

  /**
   * Get paginated cached single-word translations sorted by most recent use
   */
  async listWordEntries(page = 1, pageSize = 50, sourceLang = 'auto') {
    try {
      const result = await chrome.storage.local.get([this.storageKey, this.metadataKey]);
      const cache = result[this.storageKey] || {};
      const metadata = result[this.metadataKey] || {};
      return WordCacheUtils.listWordEntries(cache, metadata, page, pageSize, sourceLang);
    } catch (error) {
      console.error('Error listing cached word entries:', error);
      return {
        entries: [],
        page: 1,
        pageSize: 50,
        total: 0,
        totalPages: 1
      };
    }
  }

  /**
   * Remove expired entries
   */
  async cleanupExpired() {
    try {
      const result = await chrome.storage.local.get([this.storageKey, this.metadataKey]);
      const cache = result[this.storageKey] || {};
      const metadata = result[this.metadataKey] || {};

      const expiryMs = this.cacheExpiryDays * 24 * 60 * 60 * 1000;
      const expiredKeys = CacheEntryUtils.expiredKeys(metadata, expiryMs);
      CacheEntryUtils.removeKeys(cache, metadata, expiredKeys);
      const removedCount = expiredKeys.length;

      if (removedCount > 0) {
        await chrome.storage.local.set({
          [this.storageKey]: cache,
          [this.metadataKey]: metadata
        });
        console.log(`Cleaned up ${removedCount} expired cache entries`);
      }

      return removedCount;
    } catch (error) {
      console.error('Error cleaning up expired cache:', error);
      return 0;
    }
  }
}

// Export singleton instance
const cacheService = new CacheService({
  maxCacheSize: 1000,
  cacheExpiryDays: 30
});

// Make it available globally for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { cacheService, CacheService };
}
