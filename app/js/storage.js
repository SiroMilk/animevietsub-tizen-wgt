/*
 * AnimeTV v2.3.0 - RAM-Cached Storage, Composite Keys & Prefs (Strict ES5)
 * Preserves all v2.0.x - v2.2.1 localStorage schemas non-destructively.
 * Improvements:
 *   - In-memory RAM cache (eliminates repeated JSON.parse on render/tick/focus)
 *   - Throttled history flush during playback (force flush on pause/close/episode change)
 *   - Composite (providerId, slug) matching with legacy slug-only fallback
 *   - Supports 2 themes ('netflix' | 'crunchyroll') and player prefs
 */

var WGT_STORAGE = (function () {
  var HISTORY_MAX = (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.limits && WGT_CONFIG.limits.historyMax) || 24;
  var MYLIST_MAX = (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.limits && WGT_CONFIG.limits.myListMax) || 80;
  var RECENT_MAX = (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.limits && WGT_CONFIG.limits.recentSearchMax) || 10;
  var WATCHED_MAX_SHOWS = (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.limits && WGT_CONFIG.limits.watchedMaxShows) || 100;
  var PROGRESS_FLUSH_MS = 5000;

  var cache = {
    history: null,
    myList: null,
    watched: null,
    recentSearches: null,
    theme: null,
    franchiseSort: null,
    sportsLeague: null,
    sportsReminders: null,
    hubBase: null,
    prefs: null
  };
  var historyDirty = false;
  var lastHistoryFlushAt = 0;

  function isArray(v) {
    if (typeof WGT_UTILS !== 'undefined' && WGT_UTILS.isArray) {
      return WGT_UTILS.isArray(v);
    }
    return Object.prototype.toString.call(v) === '[object Array]';
  }

  function trim(s) {
    return String(s === null || typeof s === 'undefined' ? '' : s).replace(/^\s+|\s+$/g, '');
  }

  function nowMs() {
    return (typeof Date !== 'undefined' && Date.now) ? Date.now() : 0;
  }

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

  function validThemeId(themeId) {
    var t = String(themeId || '');
    if (t === 'crunchyroll' || t === 'netflix') return t;
    return 'netflix';
  }

  function sameEntry(entry, slug, providerId) {
    if (!entry || !slug || entry.slug !== slug) return false;
    if (providerId && entry.providerId) {
      return entry.providerId === providerId;
    }
    return true;
  }

  function watchedKey(slug, providerId) {
    return providerId ? (providerId + '|' + slug) : slug;
  }

  function resetCache() {
    cache.history = null;
    cache.myList = null;
    cache.watched = null;
    cache.recentSearches = null;
    cache.theme = null;
    cache.franchiseSort = null;
    cache.sportsLeague = null;
    cache.sportsReminders = null;
    cache.hubBase = null;
    cache.prefs = null;
    historyDirty = false;
    lastHistoryFlushAt = 0;
  }

  // ---- History / Continue Watching ----
  function getHistory() {
    if (cache.history === null) {
      var arr = readJson(WGT_CONFIG.storageKeys.history, []);
      cache.history = isArray(arr) ? arr : [];
    }
    return cache.history;
  }

  function getSavedProgress(slug, providerId) {
    if (!slug) return null;
    var list = getHistory();
    var legacyMatch = null;
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it || it.slug !== slug) continue;
      if (providerId) {
        if (it.providerId === providerId) return it;
        if (!it.providerId && !legacyMatch) legacyMatch = it;
      } else {
        return it;
      }
    }
    return legacyMatch;
  }

  function flushHistory() {
    if (!historyDirty || cache.history === null) return;
    historyDirty = false;
    lastHistoryFlushAt = nowMs();
    writeJson(WGT_CONFIG.storageKeys.history, cache.history);
  }

  function saveProgress(entry, forceFlush) {
    if (!entry || !entry.slug) return;
    var list = getHistory();
    var out = [entry];
    for (var i = 0; i < list.length; i++) {
      var cur = list[i];
      if (!cur || !cur.slug) continue;
      if (!sameEntry(cur, entry.slug, entry.providerId)) {
        out.push(cur);
      }
    }
    if (out.length > HISTORY_MAX) out = out.slice(0, HISTORY_MAX);
    cache.history = out;
    historyDirty = true;

    var ts = nowMs();
    if (forceFlush || lastHistoryFlushAt === 0 || (ts - lastHistoryFlushAt) >= PROGRESS_FLUSH_MS) {
      flushHistory();
    }
  }

  function removeFromHistory(slug, providerId) {
    if (!slug) return false;
    var list = getHistory();
    var out = [];
    var removed = false;
    for (var i = 0; i < list.length; i++) {
      if (sameEntry(list[i], slug, providerId)) {
        removed = true;
      } else if (list[i]) {
        out.push(list[i]);
      }
    }
    if (removed) {
      cache.history = out;
      historyDirty = false;
      lastHistoryFlushAt = nowMs();
      writeJson(WGT_CONFIG.storageKeys.history, out);
    }
    return removed;
  }

  function clearHistory() {
    cache.history = [];
    historyDirty = false;
    lastHistoryFlushAt = nowMs();
    try {
      localStorage.removeItem(WGT_CONFIG.storageKeys.history);
    } catch (e) {}
  }

  // ---- Theme Switcher ----
  function getTheme() {
    if (cache.theme === null) {
      var saved = '';
      try {
        saved = localStorage.getItem(WGT_CONFIG.storageKeys.theme) || '';
      } catch (e) {}
      cache.theme = validThemeId(saved);
    }
    return cache.theme;
  }

  function applyTheme(themeId) {
    var id = validThemeId(themeId);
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
    var id = validThemeId(themeId);
    cache.theme = id;
    try {
      localStorage.setItem(WGT_CONFIG.storageKeys.theme, id);
    } catch (e) {}
    return applyTheme(id);
  }

  // ---- My List ----
  function getMyList() {
    if (cache.myList === null) {
      var arr = readJson(WGT_CONFIG.storageKeys.myList, []);
      cache.myList = isArray(arr) ? arr : [];
    }
    return cache.myList;
  }

  function isInMyList(slug, providerId) {
    if (!slug) return false;
    var list = getMyList();
    for (var i = 0; i < list.length; i++) {
      if (sameEntry(list[i], slug, providerId)) return true;
    }
    return false;
  }

  function toggleMyList(item) {
    if (!item || !item.slug) return false;
    var list = getMyList();
    var pId = item.providerId || 'kkphim';
    var exists = false;
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (sameEntry(list[i], item.slug, pId)) {
        exists = true;
      } else if (list[i]) {
        out.push(list[i]);
      }
    }

    if (!exists) {
      out.unshift({
        slug: item.slug,
        providerId: pId,
        title: item.title || '',
        originTitle: item.originTitle || '',
        poster: item.poster || '',
        backdrop: item.backdrop || item.poster || '',
        epBadge: item.epBadge || item.epCurrent || item.quality || 'HD',
        quality: item.quality || '',
        lang: item.lang || '',
        year: item.year ? String(item.year) : '',
        addedAt: nowMs()
      });
      if (out.length > MYLIST_MAX) out = out.slice(0, MYLIST_MAX);
    }

    cache.myList = out;
    writeJson(WGT_CONFIG.storageKeys.myList, out);
    return !exists;
  }

  function clearMyList() {
    cache.myList = [];
    writeJson(WGT_CONFIG.storageKeys.myList, []);
  }

  // ---- Watched Episode Map (supports legacy slug keys & new providerId|slug keys) ----
  function getWatchedMap() {
    if (cache.watched === null) {
      var obj = readJson(WGT_CONFIG.storageKeys.watched, {});
      cache.watched = (obj && typeof obj === 'object' && !isArray(obj)) ? obj : {};
    }
    return cache.watched;
  }

  function getWatchedEpisodes(slug, providerId) {
    if (!slug) return [];
    var map = getWatchedMap();
    if (providerId) {
      var compKey = watchedKey(slug, providerId);
      if (isArray(map[compKey])) return map[compKey];
    }
    var arr = map[slug];
    return isArray(arr) ? arr : [];
  }

  function isEpisodeWatched(slug, epIndex, providerId) {
    var arr = getWatchedEpisodes(slug, providerId);
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === epIndex) return true;
    }
    return false;
  }

  function pruneWatchedMap(map) {
    var keys = [];
    for (var k in map) {
      if (Object.prototype.hasOwnProperty.call(map, k)) {
        keys.push(k);
      }
    }
    if (keys.length <= WATCHED_MAX_SHOWS) return;
    var removeCount = keys.length - WATCHED_MAX_SHOWS;
    for (var r = 0; r < removeCount; r++) {
      delete map[keys[r]];
    }
  }

  function markEpisodeWatched(slug, epIndex, providerId) {
    if (!slug || typeof epIndex !== 'number' || epIndex < 0) return;
    var map = getWatchedMap();
    var targetKey = providerId ? watchedKey(slug, providerId) : slug;
    var arr = isArray(map[targetKey]) ? map[targetKey] : (providerId && isArray(map[slug]) ? map[slug].slice(0) : []);
    var found = false;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === epIndex) {
        found = true;
        break;
      }
    }
    if (!found) {
      arr.push(epIndex);
      map[targetKey] = arr;
      pruneWatchedMap(map);
      cache.watched = map;
      writeJson(WGT_CONFIG.storageKeys.watched, map);
    }
  }

  // ---- Recent Searches ----
  function getRecentSearches() {
    if (cache.recentSearches === null) {
      var arr = readJson(WGT_CONFIG.storageKeys.recentSearches, []);
      cache.recentSearches = isArray(arr) ? arr : [];
    }
    return cache.recentSearches;
  }

  function saveRecentSearch(term) {
    var clean = trim(term);
    if (!clean) return;
    var list = getRecentSearches();
    var out = [clean];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i]).toLowerCase() !== clean.toLowerCase()) {
        out.push(list[i]);
      }
    }
    if (out.length > RECENT_MAX) out = out.slice(0, RECENT_MAX);
    cache.recentSearches = out;
    writeJson(WGT_CONFIG.storageKeys.recentSearches, out);
  }

  function clearRecentSearches() {
    cache.recentSearches = [];
    writeJson(WGT_CONFIG.storageKeys.recentSearches, []);
  }

  // ---- Franchise Sort ----
  function getFranchiseSort() {
    if (cache.franchiseSort === null) {
      var saved = '';
      try {
        saved = localStorage.getItem(WGT_CONFIG.storageKeys.franchiseSort) || '';
      } catch (e) {}
      cache.franchiseSort = (saved === 'year_asc' || saved === 'year_desc' || saved === 'default') ? saved : 'default';
    }
    return cache.franchiseSort;
  }

  function setFranchiseSort(mode) {
    var m = (mode === 'year_asc' || mode === 'year_desc') ? mode : 'default';
    cache.franchiseSort = m;
    try {
      localStorage.setItem(WGT_CONFIG.storageKeys.franchiseSort, m);
    } catch (e) {}
    return m;
  }

  // ---- Sports League Persistence (v2.4.0) ----
  function validSportsLeague(id) {
    var s = String(id || '');
    if (s === 'epl' || s === 'laliga') return s;
    return 'epl';
  }

  function getSportsLeague() {
    if (cache.sportsLeague === null) {
      var saved = '';
      try {
        var key = (WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.sportsLeague) || 'avswgt_v2_sports_league';
        saved = localStorage.getItem(key) || '';
      } catch (e) {}
      cache.sportsLeague = validSportsLeague(saved);
    }
    return cache.sportsLeague;
  }

  function setSportsLeague(id) {
    var v = validSportsLeague(id);
    cache.sportsLeague = v;
    try {
      var key = (WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.sportsLeague) || 'avswgt_v2_sports_league';
      localStorage.setItem(key, v);
    } catch (e) {}
    return v;
  }

  // ---- Sports Match Reminders (v2.5.0) ----
  function reminderKey() {
    return (WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.sportsReminders) || 'avswgt_v2_sports_reminders';
  }

  function sanitizeReminder(item) {
    if (!item || typeof item !== 'object') return null;
    var id = trim(item.id);
    if (!id) return null;
    return {
      id: id,
      home: trim(item.home),
      away: trim(item.away),
      startTimeMs: Number(item.startTimeMs) || 0,
      createdAt: Number(item.createdAt) || nowMs()
    };
  }

  function getSportsReminders() {
    if (cache.sportsReminders === null) {
      var arr = readJson(reminderKey(), []);
      var out = [];
      if (isArray(arr)) {
        for (var i = 0; i < arr.length && out.length < 50; i++) {
          var clean = sanitizeReminder(arr[i]);
          if (clean) out.push(clean);
        }
      }
      cache.sportsReminders = out;
    }
    return cache.sportsReminders;
  }

  function setSportsReminders(list) {
    var out = [];
    if (isArray(list)) {
      for (var i = 0; i < list.length && out.length < 50; i++) {
        var clean = sanitizeReminder(list[i]);
        if (clean) out.push(clean);
      }
    }
    cache.sportsReminders = out;
    writeJson(reminderKey(), out);
    return out;
  }

  function isSportsReminded(matchId) {
    var id = trim(matchId);
    if (!id) return false;
    var list = getSportsReminders();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return true;
    }
    return false;
  }

  function toggleSportsReminder(match) {
    if (!match || !trim(match.id)) return false;
    var id = trim(match.id);
    var list = getSportsReminders();
    var out = [];
    var existed = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) existed = true;
      else out.push(list[i]);
    }
    if (!existed) {
      out.push({
        id: id,
        home: trim(match.home && match.home.name),
        away: trim(match.away && match.away.name),
        startTimeMs: Number(match.startTimeMs) || 0,
        createdAt: nowMs()
      });
    }
    setSportsReminders(out);
    return !existed;
  }

  function removeSportsReminder(matchId) {
    var id = trim(matchId);
    if (!id) return false;
    var list = getSportsReminders();
    var out = [];
    var removed = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) removed = true;
      else out.push(list[i]);
    }
    if (removed) setSportsReminders(out);
    return removed;
  }

  // ---- Player & UX Preferences ----
  function getPrefs() {
    if (cache.prefs === null) {
      var raw = readJson(WGT_CONFIG.storageKeys.prefs, null);
      cache.prefs = {
        autoNextEp: (raw && typeof raw.autoNextEp === 'boolean') ? raw.autoNextEp : true,
        autoSkipIntro: (raw && typeof raw.autoSkipIntro === 'boolean') ? raw.autoSkipIntro : false,
        epSortDesc: (raw && typeof raw.epSortDesc === 'boolean') ? raw.epSortDesc : false
      };
    }
    return cache.prefs;
  }

  function setPref(key, value) {
    var prefs = getPrefs();
    prefs[key] = !!value;
    cache.prefs = prefs;
    writeJson(WGT_CONFIG.storageKeys.prefs, prefs);
    return prefs;
  }

  // ---- AnimeVietSub Hub Base ----
  function normalizeHubBase(raw) {
    if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.trimHubBase) {
      return WGT_CONFIG.trimHubBase(raw);
    }
    var s = trim(raw).replace(/\/+$/, '');
    return s || 'http://127.0.0.1:8787';
  }

  function getHubBase() {
    if (cache.hubBase === null) {
      var base = '';
      if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.getHubBase) {
        base = WGT_CONFIG.getHubBase();
      } else {
        try {
          var key = (WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.hubBase) || 'avs_hub_base';
          base = normalizeHubBase(localStorage.getItem(key) || '');
        } catch (e) {
          base = normalizeHubBase('');
        }
      }
      cache.hubBase = normalizeHubBase(base);
      if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.syncHubBaseToProviders) {
        WGT_CONFIG.syncHubBaseToProviders(cache.hubBase);
      }
    }
    return cache.hubBase;
  }

  function setHubBase(raw) {
    var saved = '';
    if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.setHubBase) {
      saved = WGT_CONFIG.setHubBase(raw);
    } else {
      saved = normalizeHubBase(raw);
      try {
        var key = (WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.hubBase) || 'avs_hub_base';
        localStorage.setItem(key, saved);
      } catch (e) {}
    }
    cache.hubBase = normalizeHubBase(saved);
    if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.syncHubBaseToProviders) {
      WGT_CONFIG.syncHubBaseToProviders(cache.hubBase);
    }
    return cache.hubBase;
  }

  // ---- Safe Non-Destructive Migration (v2.0.x -> v2.3.0) ----
  function migrate() {
    resetCache();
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
        cache.watched = seed;
      }

      // 4. Ensure prefs exists
      if (!localStorage.getItem(WGT_CONFIG.storageKeys.prefs)) {
        writeJson(WGT_CONFIG.storageKeys.prefs, getPrefs());
      }

      localStorage.setItem(WGT_CONFIG.storageKeys.schemaVersion, WGT_CONFIG.version || '2.3.0');
    } catch (e) {}
  }

  return {
    migrate: migrate,
    flush: flushHistory,
    resetCache: resetCache,
    getTheme: getTheme,
    setTheme: setTheme,
    applyTheme: applyTheme,
    getFranchiseSort: getFranchiseSort,
    setFranchiseSort: setFranchiseSort,
    getSportsLeague: getSportsLeague,
    setSportsLeague: setSportsLeague,
    getHubBase: getHubBase,
    setHubBase: setHubBase,
    getSportsReminders: getSportsReminders,
    setSportsReminders: setSportsReminders,
    isSportsReminded: isSportsReminded,
    toggleSportsReminder: toggleSportsReminder,
    removeSportsReminder: removeSportsReminder,
    getPrefs: getPrefs,
    setPref: setPref,
    getHistory: getHistory,
    getSavedProgress: getSavedProgress,
    saveProgress: saveProgress,
    removeFromHistory: removeFromHistory,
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
    saveRecentSearch: saveRecentSearch,
    clearRecentSearches: clearRecentSearches
  };
})();
