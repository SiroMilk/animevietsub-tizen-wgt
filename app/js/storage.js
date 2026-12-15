/*
 * AnimeVietsub TV v2.1 - Safe Storage, Theme, My List & Watched Tracker (Strict ES5)
 * Preserves all v2.0.x localStorage schemas (provider, history, recentSearches).
 * Adds theme ('netflix' | 'crunchyroll'), myList, and watched episode map with safe migration.
 */

var WGT_STORAGE = (function () {
  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  function isArray(v) {
    return Object.prototype.toString.call(v) === '[object Array]';
  }

  function getHistory() {
    var arr = readJson(WGT_CONFIG.storageKeys.history, []);
    return isArray(arr) ? arr : [];
  }

  function getSavedProgress(slug) {
    if (!slug) return null;
    var list = getHistory();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].slug === slug) {
        return list[i];
      }
    }
    return null;
  }

  function saveProgress(entry) {
    if (!entry || !entry.slug) return;
    var list = getHistory();
    var out = [entry];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].slug !== entry.slug) {
        out.push(list[i]);
      }
    }
    if (out.length > 15) out = out.slice(0, 15);
    writeJson(WGT_CONFIG.storageKeys.history, out);
  }

  function clearHistory() {
    try {
      localStorage.removeItem(WGT_CONFIG.storageKeys.history);
    } catch (e) {}
  }

  function getTheme() {
    try {
      var saved = localStorage.getItem(WGT_CONFIG.storageKeys.theme) || '';
      if (saved === 'crunchyroll' || saved === 'netflix') return saved;
    } catch (e) {}
    return 'netflix';
  }

  function applyTheme(themeId) {
    var id = themeId === 'crunchyroll' ? 'crunchyroll' : 'netflix';
    var body = document.body;
    if (body) {
      var cls = String(body.className || '')
        .replace(/\btheme-netflix\b/g, '')
        .replace(/\btheme-crunchyroll\b/g, '')
        .replace(/\s+/g, ' ')
        .replace(/^\s+|\s+$/g, '');
      body.className = (cls ? cls + ' ' : '') + 'theme-' + id;
    }
    return id;
  }

  function setTheme(themeId) {
    var id = themeId === 'crunchyroll' ? 'crunchyroll' : 'netflix';
    try {
      localStorage.setItem(WGT_CONFIG.storageKeys.theme, id);
    } catch (e) {}
    return applyTheme(id);
  }

  function getMyList() {
    var arr = readJson(WGT_CONFIG.storageKeys.myList, []);
    return isArray(arr) ? arr : [];
  }

  function isInMyList(slug) {
    if (!slug) return false;
    var list = getMyList();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].slug === slug) return true;
    }
    return false;
  }

  function toggleMyList(item) {
    if (!item || !item.slug) return false;
    var list = getMyList();
    var exists = false;
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].slug === item.slug) {
        exists = true;
      } else if (list[i]) {
        out.push(list[i]);
      }
    }

    if (!exists) {
      out.unshift({
        slug: item.slug,
        providerId: item.providerId || 'kkphim',
        title: item.title || '',
        originTitle: item.originTitle || '',
        poster: item.poster || '',
        backdrop: item.backdrop || item.poster || '',
        epBadge: item.epBadge || item.epCurrent || item.quality || 'HD',
        quality: item.quality || '',
        lang: item.lang || '',
        year: item.year ? String(item.year) : '',
        addedAt: Date.now()
      });
      if (out.length > 50) out = out.slice(0, 50);
    }

    writeJson(WGT_CONFIG.storageKeys.myList, out);
    return !exists;
  }

  function clearMyList() {
    writeJson(WGT_CONFIG.storageKeys.myList, []);
  }

  function getWatchedMap() {
    var obj = readJson(WGT_CONFIG.storageKeys.watched, {});
    if (!obj || typeof obj !== 'object' || isArray(obj)) return {};
    return obj;
  }

  function getWatchedEpisodes(slug) {
    if (!slug) return [];
    var map = getWatchedMap();
    var arr = map[slug];
    return isArray(arr) ? arr : [];
  }

  function isEpisodeWatched(slug, epIndex) {
    var arr = getWatchedEpisodes(slug);
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === epIndex) return true;
    }
    return false;
  }

  function markEpisodeWatched(slug, epIndex) {
    if (!slug || typeof epIndex !== 'number' || epIndex < 0) return;
    var map = getWatchedMap();
    var arr = isArray(map[slug]) ? map[slug] : [];
    var found = false;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === epIndex) {
        found = true;
        break;
      }
    }
    if (!found) {
      arr.push(epIndex);
      map[slug] = arr;
      writeJson(WGT_CONFIG.storageKeys.watched, map);
    }
  }

  function getRecentSearches() {
    var arr = readJson(WGT_CONFIG.storageKeys.recentSearches, []);
    return isArray(arr) ? arr : [];
  }

  function saveRecentSearch(term) {
    var clean = String(term || '').replace(/^\s+|\s+$/g, '');
    if (!clean) return;
    var list = getRecentSearches();
    var out = [clean];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i]).toLowerCase() !== clean.toLowerCase()) {
        out.push(list[i]);
      }
    }
    if (out.length > 8) out = out.slice(0, 8);
    writeJson(WGT_CONFIG.storageKeys.recentSearches, out);
  }

  // Safe non-destructive migration from v2.0.x -> v2.1.0
  function migrate() {
    try {
      // 1. Validate theme without overwriting user choice
      var t = localStorage.getItem(WGT_CONFIG.storageKeys.theme);
      if (t !== 'netflix' && t !== 'crunchyroll') {
        localStorage.setItem(WGT_CONFIG.storageKeys.theme, 'netflix');
      }

      // 2. Ensure myList exists as an array
      var rawList = localStorage.getItem(WGT_CONFIG.storageKeys.myList);
      if (!rawList) {
        writeJson(WGT_CONFIG.storageKeys.myList, []);
      } else {
        var parsedList = readJson(WGT_CONFIG.storageKeys.myList, null);
        if (!isArray(parsedList)) {
          writeJson(WGT_CONFIG.storageKeys.myList, []);
        }
      }

      // 3. Seed watched map from existing v2.0.x history (never mutating history!)
      var rawWatched = localStorage.getItem(WGT_CONFIG.storageKeys.watched);
      if (!rawWatched) {
        var seed = {};
        var hist = getHistory();
        for (var i = 0; i < hist.length; i++) {
          var item = hist[i];
          if (!item || !item.slug) continue;
          var epIdx = typeof item.epIndex === 'number' ? item.epIndex : -1;
          var watchedEps = [];
          if (epIdx > 0) {
            for (var prev = 0; prev < epIdx; prev++) {
              watchedEps.push(prev);
            }
          }
          if (epIdx >= 0 && item.durationSec > 0 && (item.positionSec / item.durationSec) >= 0.85) {
            watchedEps.push(epIdx);
          }
          if (watchedEps.length) {
            seed[item.slug] = watchedEps;
          }
        }
        writeJson(WGT_CONFIG.storageKeys.watched, seed);
      }

      localStorage.setItem(WGT_CONFIG.storageKeys.schemaVersion, '2.1.0');
    } catch (e) {}
  }

  function getFranchiseSort() {
    try {
      var saved = localStorage.getItem(WGT_CONFIG.storageKeys.franchiseSort) || '';
      if (saved === 'year_asc' || saved === 'year_desc' || saved === 'default') return saved;
    } catch (e) {}
    return 'default';
  }

  function setFranchiseSort(mode) {
    var m = (mode === 'year_asc' || mode === 'year_desc') ? mode : 'default';
    try {
      localStorage.setItem(WGT_CONFIG.storageKeys.franchiseSort, m);
    } catch (e) {}
    return m;
  }

  return {
    migrate: migrate,
    getTheme: getTheme,
    setTheme: setTheme,
    applyTheme: applyTheme,
    getFranchiseSort: getFranchiseSort,
    setFranchiseSort: setFranchiseSort,
    getHistory: getHistory,
    getSavedProgress: getSavedProgress,
    saveProgress: saveProgress,
    clearHistory: clearHistory,
    getMyList: getMyList,
    isInMyList: isInMyList,
    toggleMyList: toggleMyList,
    clearMyList: clearMyList,
    getWatchedMap: getWatchedMap,
    getWatchedEpisodes: getWatchedEpisodes,
    isEpisodeWatched: isEpisodeWatched,
    markEpisodeWatched: markEpisodeWatched,
    getRecentSearches: getRecentSearches,
    saveRecentSearch: saveRecentSearch
  };
})();
