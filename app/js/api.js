/*
 * AnimeTV v2.3.0 - Multi-Provider Clean JSON API Client (Strict ES5)
 * Features:
 *   - TTL + LRU RAM cache for Home, Catalog, Detail, and Search responses
 *   - In-flight request deduplication (shares one XHR for concurrent identical URLs)
 *   - Cancellable request handles with xhr.abort()
 *   - Per-provider health / cooldown scoring (deprioritizes failing sources for 45s)
 *   - Fixed fallback persistence in fetchHomeShelves (saveFallback: true)
 *   - Progressive parallel search with optional onPartial callback
 */

var WGT_API = (function () {
  var activeProviderId = '';
  var cacheMap = {};
  var cacheOrder = [];
  var inFlightMap = {};
  var providerHealth = {};
  var COOLDOWN_MS = 45000;
  var FAIL_THRESHOLD = 2;
  var prewarmSeen = {};
  var prewarmSeenCount = 0;
  var prewarmSeenTtlMs = 60000;
  var prewarmTimeoutMs = 2500;
  var prewarmDebounceMs = 220;
  var prewarmTimer = null;
  var prewarmPending = null;
  var prewarmInFlightUrl = '';

  function nowMs() {
    return (typeof Date !== 'undefined' && Date.now) ? Date.now() : 0;
  }

  function getCacheMax() {
    return (WGT_CONFIG.limits && WGT_CONFIG.limits.apiCacheMax) || 48;
  }

  function getTtl(kind) {
    if (WGT_CONFIG.cacheTtl && typeof WGT_CONFIG.cacheTtl[kind] === 'number') {
      return WGT_CONFIG.cacheTtl[kind];
    }
    return 300000;
  }

  function cacheTouch(key) {
    var idx = cacheOrder.indexOf(key);
    if (idx !== -1) {
      cacheOrder.splice(idx, 1);
    }
    cacheOrder.push(key);
  }

  function getCached(key, ttlMs) {
    var entry = Object.prototype.hasOwnProperty.call(cacheMap, key) ? cacheMap[key] : null;
    if (!entry) return null;
    var age = nowMs() - entry.ts;
    if (ttlMs > 0 && age >= ttlMs) {
      delete cacheMap[key];
      var idx = cacheOrder.indexOf(key);
      if (idx !== -1) cacheOrder.splice(idx, 1);
      return null;
    }
    cacheTouch(key);
    return entry.data;
  }

  function setCached(key, data) {
    cacheMap[key] = { ts: nowMs(), data: data };
    cacheTouch(key);
    var max = getCacheMax();
    while (cacheOrder.length > max) {
      var oldest = cacheOrder.shift();
      delete cacheMap[oldest];
    }
  }

  function clearCache() {
    cacheMap = {};
    cacheOrder = [];
  }

  function getHealth(pid) {
    if (!providerHealth[pid]) {
      providerHealth[pid] = { failCount: 0, cooldownUntil: 0 };
    }
    return providerHealth[pid];
  }

  function recordSuccess(pid) {
    if (!pid) return;
    var h = getHealth(pid);
    h.failCount = 0;
    h.cooldownUntil = 0;
  }

  function recordFailure(pid) {
    if (!pid) return;
    var h = getHealth(pid);
    h.failCount++;
    if (h.failCount >= FAIL_THRESHOLD) {
      h.cooldownUntil = nowMs() + COOLDOWN_MS;
    }
  }

  function isCoolingDown(pid) {
    var h = providerHealth[pid];
    if (!h || !h.cooldownUntil) return false;
    return nowMs() < h.cooldownUntil;
  }

  function getSavedProviderId() {
    try {
      var saved = localStorage.getItem(WGT_CONFIG.storageKeys.provider) || '';
      if (saved) return saved;
    } catch (e) {}
    return WGT_CONFIG.providers[0].id;
  }

  function getProviderId() {
    if (!activeProviderId) {
      activeProviderId = getSavedProviderId();
    }
    return activeProviderId;
  }

  function setProviderId(id) {
    var def = WGT_PARSER.getProviderDef(id);
    activeProviderId = def.id;
    try {
      localStorage.setItem(WGT_CONFIG.storageKeys.provider, def.id);
    } catch (e) {}
    return def;
  }

  function getProviderOrder(preferredId) {
    var first = preferredId || getProviderId();
    var all = [first];
    for (var i = 0; i < WGT_CONFIG.providers.length; i++) {
      var pid = WGT_CONFIG.providers[i].id;
      if (all.indexOf(pid) === -1) all.push(pid);
    }
    var healthy = [];
    var cooling = [];
    for (var j = 0; j < all.length; j++) {
      if (isCoolingDown(all[j])) cooling.push(all[j]);
      else healthy.push(all[j]);
    }
    return healthy.concat(cooling);
  }

  function makeNoopHandle() {
    return { abort: function () {} };
  }

  function normalizeHubBase(raw) {
    if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.trimHubBase) {
      return WGT_CONFIG.trimHubBase(raw);
    }
    var s = String(raw === null || typeof raw === 'undefined' ? '' : raw)
      .replace(/^\s+|\s+$/g, '')
      .replace(/\/+$/, '');
    return s || 'http://127.0.0.1:8787';
  }

  function getHubBase() {
    var base = '';
    if (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE && typeof WGT_STORAGE.getHubBase === 'function') {
      base = WGT_STORAGE.getHubBase();
    } else if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG && typeof WGT_CONFIG.getHubBase === 'function') {
      base = WGT_CONFIG.getHubBase();
    } else {
      try {
        var key = (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.hubBase) || 'avs_hub_base';
        base = normalizeHubBase(localStorage.getItem(key) || '');
      } catch (e) {
        base = normalizeHubBase('');
      }
    }
    base = normalizeHubBase(base);
    if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG && WGT_CONFIG.syncHubBaseToProviders) {
      WGT_CONFIG.syncHubBaseToProviders(base);
    }
    return base;
  }

  function setHubBase(raw) {
    var saved = '';
    if (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE && typeof WGT_STORAGE.setHubBase === 'function') {
      saved = WGT_STORAGE.setHubBase(raw);
    } else if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG && typeof WGT_CONFIG.setHubBase === 'function') {
      saved = WGT_CONFIG.setHubBase(raw);
    } else {
      saved = normalizeHubBase(raw);
      try {
        var key = (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.hubBase) || 'avs_hub_base';
        localStorage.setItem(key, saved);
      } catch (e) {}
    }
    saved = normalizeHubBase(saved);
    if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG && WGT_CONFIG.syncHubBaseToProviders) {
      WGT_CONFIG.syncHubBaseToProviders(saved);
    }
    return saved;
  }

  function getProviderBaseUrl(providerId) {
    var def = WGT_PARSER.getProviderDef(providerId);
    if (providerId === 'animevietsub' || (def && def.id === 'animevietsub')) {
      return getHubBase();
    }
    return (def && def.baseUrl) ? def.baseUrl : '';
  }

  function checkHubHealth(baseUrl, onDone) {
    var base = normalizeHubBase((typeof baseUrl === 'string' && baseUrl) ? baseUrl : getHubBase());
    var done = false;
    var xhr = null;
    function finish(ok, status) {
      if (done) return;
      done = true;
      if (onDone) onDone({ ok: !!ok, status: status || 0 });
    }
    if (typeof XMLHttpRequest === 'undefined') {
      finish(false, 0);
      return { abort: function () {} };
    }
    try {
      xhr = new XMLHttpRequest();
      xhr.open('GET', base + '/health', true);
      xhr.timeout = 3000;
      xhr.onreadystatechange = function () {
        if (!xhr || xhr.readyState !== 4 || done) return;
        var ok = xhr.status >= 200 && xhr.status < 300;
        if (ok && xhr.responseText) {
          try {
            var payload = JSON.parse(xhr.responseText);
            if (payload && typeof payload.ok === 'boolean') ok = payload.ok;
          } catch (eParse) {}
        }
        finish(ok, xhr.status);
      };
      xhr.ontimeout = function () { finish(false, 0); };
      xhr.onerror = function () { finish(false, 0); };
      xhr.onabort = function () { finish(false, 0); };
      xhr.send();
    } catch (e) {
      finish(false, 0);
    }
    return {
      abort: function () {
        done = true;
        try {
          if (xhr && xhr.abort) xhr.abort();
        } catch (e) {}
      }
    };
  }

  function flushPrewarm(job) {
    if (!job || !job.url) return;
    if (prewarmInFlightUrl) {
      if (prewarmInFlightUrl === job.url) return;
      if (!prewarmPending) prewarmPending = job;
      if (!prewarmTimer && typeof setTimeout === 'function') {
        prewarmTimer = setTimeout(function () {
          prewarmTimer = null;
          var next = prewarmPending;
          prewarmPending = null;
          if (next) flushPrewarm(next);
        }, 180);
      }
      return;
    }
    var reqUrl = getHubBase() + '/prewarm?url=' + encodeURIComponent(job.url) + (job.fresh ? '&fresh=1' : '');
    prewarmSeen[job.url] = nowMs();
    prewarmSeenCount++;
    if (prewarmSeenCount > 64) {
      prewarmSeen = {};
      prewarmSeen[job.url] = nowMs();
      prewarmSeenCount = 1;
    }
    var requestUrl = job.url;
    prewarmInFlightUrl = requestUrl;
    var done = false;
    var xhr = null;
    function finish() {
      if (done) return;
      done = true;
      if (prewarmInFlightUrl === requestUrl) prewarmInFlightUrl = '';
      if (xhr) {
        xhr.onreadystatechange = null;
        xhr.ontimeout = null;
        xhr.onerror = null;
        xhr.onabort = null;
      }
    }
    try {
      xhr = new XMLHttpRequest();
      xhr.open('GET', reqUrl, true);
      xhr.timeout = prewarmTimeoutMs;
      xhr.onreadystatechange = function () {
        if (xhr.readyState === 4) finish();
      };
      xhr.ontimeout = finish;
      xhr.onerror = finish;
      xhr.onabort = finish;
      xhr.send();
    } catch (e) {
      finish();
    }
  }

  function prewarmEpisode(episodeUrl, opts) {
    try {
      var clean = String(episodeUrl === null || typeof episodeUrl === 'undefined' ? '' : episodeUrl)
        .replace(/^\s+|\s+$/g, '');
      if (!clean || !/^https?:\/\//i.test(clean)) return false;
      if (typeof XMLHttpRequest === 'undefined' || typeof setTimeout !== 'function') return false;
      var o = opts || {};
      var delay = (typeof o.debounceMs === 'number' && o.debounceMs >= 0)
        ? Math.min(o.debounceMs, 2000)
        : prewarmDebounceMs;
      var now = nowMs();
      if (Object.prototype.hasOwnProperty.call(prewarmSeen, clean) && (now - prewarmSeen[clean]) < prewarmSeenTtlMs) return false;
      if (prewarmInFlightUrl === clean) return false;
      if (prewarmPending && prewarmPending.url === clean) return false;
      if (prewarmTimer) {
        clearTimeout(prewarmTimer);
        prewarmTimer = null;
      }
      prewarmPending = { url: clean, fresh: !!o.fresh };
      prewarmTimer = setTimeout(function () {
        prewarmTimer = null;
        var job = prewarmPending;
        prewarmPending = null;
        if (job) flushPrewarm(job);
      }, delay);
      return true;
    } catch (e) {
      return false;
    }
  }

  function xhrJson(url, onOk, onErr, timeoutMs, providerId) {
    var waiter = { onOk: onOk, onErr: onErr, aborted: false };
    var existing = inFlightMap[url];

    if (existing && !existing.done) {
      existing.waiters.push(waiter);
      return {
        abort: function () {
          waiter.aborted = true;
          var idx = existing.waiters.indexOf(waiter);
          if (idx !== -1) existing.waiters.splice(idx, 1);
          if (existing.waiters.length === 0 && !existing.done) {
            existing.done = true;
            delete inFlightMap[url];
            try {
              if (existing.xhr && existing.xhr.abort) existing.xhr.abort();
            } catch (e) {}
          }
        }
      };
    }

    var xhr = new XMLHttpRequest();
    var req = { xhr: xhr, waiters: [waiter], done: false };
    inFlightMap[url] = req;

    function finishOk(parsed) {
      if (req.done) return;
      req.done = true;
      delete inFlightMap[url];
      if (providerId) recordSuccess(providerId);
      var list = req.waiters.slice(0);
      for (var i = 0; i < list.length; i++) {
        if (!list[i].aborted && list[i].onOk) list[i].onOk(parsed);
      }
    }

    function finishErr(msg, isNetworkFail) {
      if (req.done) return;
      req.done = true;
      delete inFlightMap[url];
      if (providerId && isNetworkFail) recordFailure(providerId);
      var list = req.waiters.slice(0);
      for (var i = 0; i < list.length; i++) {
        if (!list[i].aborted && list[i].onErr) list[i].onErr(msg);
      }
    }

    var handle = {
      abort: function () {
        waiter.aborted = true;
        var idx = req.waiters.indexOf(waiter);
        if (idx !== -1) req.waiters.splice(idx, 1);
        if (req.waiters.length === 0 && !req.done) {
          req.done = true;
          delete inFlightMap[url];
          try {
            if (xhr && xhr.abort) xhr.abort();
          } catch (e) {}
        }
      }
    };

    try {
      xhr.open('GET', url, true);
      xhr.timeout = (typeof timeoutMs === 'number' && timeoutMs > 0)
        ? timeoutMs
        : (WGT_CONFIG.requestTimeoutMs || 9000);
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || req.done) return;
        if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
          try {
            var parsed = JSON.parse(xhr.responseText);
            finishOk(parsed);
          } catch (e) {
            finishErr('L\u1ed7i ph\u00e2n t\u00edch d\u1eef li\u1ec7u JSON', false);
          }
        } else {
          finishErr('HTTP ' + xhr.status, xhr.status === 0 || xhr.status >= 500);
        }
      };
      xhr.ontimeout = function () {
        finishErr('H\u1ebft th\u1eddi gian ch\u1edd k\u1ebft n\u1ed1i', true);
      };
      xhr.onerror = function () {
        finishErr('Kh\u00f4ng th\u1ec3 k\u1ebft n\u1ed1i m\u00e1y ch\u1ee7 API', true);
      };
      xhr.send();
    } catch (e) {
      finishErr(e && e.message ? e.message : 'L\u1ed7i m\u1ea1ng', true);
    }

    return handle;
  }

  function buildCatalogUrl(providerId, category, page) {
    var p = page || 1;
    var base = getProviderBaseUrl(providerId);

    if (providerId === 'kkphim') {
      if (category === 'movies') {
        return base + '/v1/api/danh-sach/hoat-hinh?page=' + p + '&limit=20&sort_field=modified.time&sort_type=desc&category=hanh-dong';
      }
      if (category === 'japan') {
        return base + '/v1/api/quoc-gia/nhat-ban?page=' + p + '&limit=20&sort_field=modified.time&sort_type=desc';
      }
      if (category === 'china') {
        return base + '/v1/api/quoc-gia/trung-quoc?page=' + p + '&limit=20&sort_field=modified.time&sort_type=desc';
      }
      return base + '/v1/api/danh-sach/hoat-hinh?page=' + p + '&limit=20&sort_field=modified.time&sort_type=desc';
    }

    if (providerId === 'ophim') {
      if (category === 'japan') {
        return base + '/v1/api/quoc-gia/nhat-ban?page=' + p;
      }
      if (category === 'china') {
        return base + '/v1/api/quoc-gia/trung-quoc?page=' + p;
      }
      return base + '/v1/api/danh-sach/hoat-hinh?page=' + p;
    }

    if (providerId === 'animevietsub') {
      if (category === 'japan') {
        return base + '/api/animevietsub/list/japan?page=' + p;
      }
      if (category === 'china') {
        return base + '/api/animevietsub/list/china?page=' + p;
      }
      if (category === 'movies') {
        return base + '/api/animevietsub/list/movies?page=' + p;
      }
      return base + '/api/animevietsub/list/series?page=' + p;
    }

    if (category === 'japan') {
      return base + '/api/films/quoc-gia/nhat-ban?page=' + p;
    }
    if (category === 'china') {
      return base + '/api/films/quoc-gia/trung-quoc?page=' + p;
    }
    return base + '/api/films/danh-sach/hoat-hinh?page=' + p;
  }

  function buildSearchUrl(providerId, keyword) {
    var base = getProviderBaseUrl(providerId);
    var q = encodeURIComponent(String(keyword || ''));
    if (providerId === 'kkphim') {
      return base + '/v1/api/tim-kiem?keyword=' + q + '&limit=24';
    }
    if (providerId === 'ophim') {
      return base + '/v1/api/tim-kiem?keyword=' + q;
    }
    if (providerId === 'animevietsub') {
      return base + '/api/animevietsub/search?keyword=' + q;
    }
    return base + '/api/films/search?keyword=' + q;
  }

  function buildDetailUrl(providerId, slug) {
    var base = getProviderBaseUrl(providerId);
    var s = encodeURIComponent(String(slug || ''));
    if (providerId === 'nguonc') {
      return base + '/api/film/' + s;
    }
    if (providerId === 'animevietsub') {
      return base + '/api/animevietsub/detail/' + s;
    }
    return base + '/phim/' + s;
  }

  function fetchCatalog(category, page, preferredProvider, onOk, onErr, options) {
    var opts = options || {};
    var p = page || 1;
    var bypass = !!opts.bypassCache;
    var saveFallback = (typeof opts.saveFallback === 'boolean') ? opts.saveFallback : !preferredProvider;
    var order = getProviderOrder(preferredProvider);
    var idx = 0;
    var cancelled = false;
    var activeReq = null;

    if (!bypass) {
      var cached = getCached('cat:' + order[0] + ':' + category + ':' + p, getTtl('catalog'));
      if (cached) {
        if (onOk) onOk(cached);
        return makeNoopHandle();
      }
    }

    function tryNext(lastErr) {
      if (cancelled) return;
      if (idx >= order.length) {
        if (onErr) onErr(lastErr || 'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c danh s\u00e1ch anime');
        return;
      }
      var pid = order[idx++];
      var url = buildCatalogUrl(pid, category, p);
      activeReq = xhrJson(
        url,
        function (json) {
          if (cancelled) return;
          var parsed = WGT_PARSER.parseList(json, pid, '');
          if (parsed && parsed.items && parsed.items.length > 0) {
            setCached('cat:' + pid + ':' + category + ':' + p, parsed);
            if (saveFallback) setProviderId(pid);
            if (onOk) onOk(parsed);
          } else {
            tryNext('Ngu\u1ed3n ' + pid + ' tr\u1ea3 v\u1ec1 danh s\u00e1ch r\u1ed7ng');
          }
        },
        function (err) {
          if (cancelled) return;
          tryNext(err);
        },
        opts.timeoutMs || 0,
        pid
      );
    }

    tryNext('');
    return {
      abort: function () {
        cancelled = true;
        if (activeReq && activeReq.abort) activeReq.abort();
      }
    };
  }

  function fetchHomeShelves(onOk, onErr, options) {
    var opts = options || {};
    var bypass = !!opts.bypassCache;
    var primary = getProviderId();
    var cancelled = false;
    var handles = [];

    if (!bypass) {
      var cachedHome = getCached('home:' + primary, getTtl('home'));
      if (cachedHome) {
        if (onOk) onOk(cachedHome);
        return makeNoopHandle();
      }
    }

    var hMain = fetchCatalog(
      'series',
      1,
      primary,
      function (mainList) {
        if (cancelled) return;
        var resolvedPid = mainList.providerId;
        var shelves = [
          { id: 'newest', title: 'Anime M\u1edbi C\u1eadp Nh\u1eadt', category: 'series', items: mainList.items, providerId: resolvedPid }
        ];

        var pending = 2;
        var japanItems = null;
        var chinaItems = null;

        function finish() {
          if (cancelled) return;
          pending--;
          if (pending > 0) return;
          if (japanItems && japanItems.length) {
            shelves.push({ id: 'japan', title: 'Anime Nh\u1eadt B\u1ea3n', category: 'japan', items: japanItems, providerId: resolvedPid });
          }
          if (chinaItems && chinaItems.length) {
            shelves.push({ id: 'china', title: 'Ho\u1ea1t H\u00ecnh Trung Qu\u1ed1c', category: 'china', items: chinaItems, providerId: resolvedPid });
          }
          var payload = {
            providerId: resolvedPid,
            featured: mainList.items[0] || null,
            shelves: shelves,
            fetchedAt: nowMs()
          };
          setCached('home:' + resolvedPid, payload);
          if (onOk) onOk(payload);
        }

        handles.push(fetchCatalog(
          'japan',
          1,
          resolvedPid,
          function (res) { japanItems = res.items; finish(); },
          function () { finish(); },
          { saveFallback: false, bypassCache: bypass }
        ));

        handles.push(fetchCatalog(
          'china',
          1,
          resolvedPid,
          function (res) { chinaItems = res.items; finish(); },
          function () { finish(); },
          { saveFallback: false, bypassCache: bypass }
        ));
      },
      onErr,
      { saveFallback: true, bypassCache: bypass }
    );
    handles.push(hMain);

    return {
      abort: function () {
        cancelled = true;
        for (var i = 0; i < handles.length; i++) {
          if (handles[i] && handles[i].abort) handles[i].abort();
        }
      }
    };
  }

  function mergeSearchBuckets(order, buckets, counts, keyword, isPartial) {
    var merged = [];
    var seen = {};
    var maxLen = 0;
    for (var b = 0; b < buckets.length; b++) {
      if (buckets[b].length > maxLen) maxLen = buckets[b].length;
    }

    for (var row = 0; row < maxLen; row++) {
      for (var p = 0; p < buckets.length; p++) {
        if (row < buckets[p].length) {
          var item = buckets[p][row];
          var key = item.providerId + '|' + item.slug;
          if (!seen[key]) {
            seen[key] = true;
            merged.push(item);
          }
        }
      }
    }

    var summaryParts = [];
    for (var s = 0; s < order.length; s++) {
      var def = WGT_PARSER.getProviderDef(order[s]);
      summaryParts.push(def.name + ': ' + counts[s]);
    }

    return {
      title: 'K\u1ebft qu\u1ea3: ' + keyword,
      items: merged,
      providerId: getProviderId(),
      partial: !!isPartial,
      sourceSummary: summaryParts.join(' \u2022 ')
    };
  }

  function searchAnime(keyword, onOk, onErr, options) {
    var opts = options || {};
    var cleanKw = String(keyword || '').replace(/^\s+|\s+$/g, '');
    if (!cleanKw) {
      if (onErr) onErr('T\u1eeb kh\u00f3a tr\u1ed1ng');
      return makeNoopHandle();
    }

    var timeoutMs = (typeof opts.timeoutMs === 'number' && opts.timeoutMs > 0)
      ? opts.timeoutMs
      : (WGT_CONFIG.searchTimeoutMs || 6500);
    var order = getProviderOrder(getProviderId());
    var cacheKey = 'search:' + order.join(',') + ':' + cleanKw.toLowerCase();

    if (!opts.bypassCache) {
      var cached = getCached(cacheKey, getTtl('search'));
      if (cached) {
        if (onOk) onOk(cached);
        return makeNoopHandle();
      }
    }

    var total = order.length;
    var pending = total;
    var buckets = [];
    var counts = [];
    var lastErr = '';
    var cancelled = false;
    var handles = [];

    for (var i = 0; i < total; i++) {
      buckets.push([]);
      counts.push(0);
    }

    function onSlotDone(slotHasItems) {
      if (cancelled) return;
      pending--;
      if (pending > 0) {
        if (slotHasItems && opts.onPartial) {
          var partialRes = mergeSearchBuckets(order, buckets, counts, cleanKw, true);
          if (partialRes.items.length > 0) {
            opts.onPartial(partialRes);
          }
        }
        return;
      }

      var finalRes = mergeSearchBuckets(order, buckets, counts, cleanKw, false);
      if (finalRes.items.length > 0) {
        setCached(cacheKey, finalRes);
        if (onOk) onOk(finalRes);
      } else if (onErr) {
        onErr(lastErr || 'Kh\u00f4ng t\u00ecm th\u1ea5y k\u1ebft qu\u1ea3 tr\u00ean c\u1ea3 3 ngu\u1ed3n');
      }
    }

    for (var idx = 0; idx < total; idx++) {
      (function (slot, pid) {
        var url = buildSearchUrl(pid, cleanKw);
        var h = xhrJson(
          url,
          function (json) {
            var parsed = WGT_PARSER.parseList(json, pid, 'K\u1ebft qu\u1ea3: ' + cleanKw);
            var hasItems = !!(parsed && parsed.items && parsed.items.length > 0);
            if (hasItems) {
              buckets[slot] = parsed.items;
              counts[slot] = parsed.items.length;
            }
            onSlotDone(hasItems);
          },
          function (err) {
            lastErr = err || lastErr;
            onSlotDone(false);
          },
          timeoutMs,
          pid
        );
        handles.push(h);
      })(idx, order[idx]);
    }

    return {
      abort: function () {
        cancelled = true;
        for (var k = 0; k < handles.length; k++) {
          if (handles[k] && handles[k].abort) handles[k].abort();
        }
      }
    };
  }

  function fetchDetail(slug, preferredProvider, onOk, onErr, options) {
    var opts = options || {};
    var order = getProviderOrder(preferredProvider);
    var idx = 0;
    var cancelled = false;
    var activeReq = null;

    if (!opts.bypassCache) {
      for (var c = 0; c < order.length; c++) {
        var ck = 'detail:' + order[c] + ':' + slug;
        if (preferredProvider && order[c] !== preferredProvider) continue;
        var hit = getCached(ck, getTtl('detail'));
        if (hit) {
          if (onOk) onOk(hit);
          return makeNoopHandle();
        }
      }
    }

    function tryNext(lastErr) {
      if (cancelled) return;
      if (idx >= order.length) {
        if (onErr) onErr(lastErr || 'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c chi ti\u1ebft anime');
        return;
      }
      var pid = order[idx++];
      var url = buildDetailUrl(pid, slug);
      activeReq = xhrJson(
        url,
        function (json) {
          if (cancelled) return;
          var detail = WGT_PARSER.parseDetail(json, pid);
          if (detail && detail.servers && detail.servers.length > 0) {
            setCached('detail:' + pid + ':' + slug, detail);
            if (onOk) onOk(detail);
          } else if (detail && idx >= order.length) {
            if (onOk) onOk(detail);
          } else {
            tryNext('Ngu\u1ed3n ' + pid + ' ch\u01b0a c\u00f3 t\u1eadp ph\u00e1t');
          }
        },
        function (err) {
          if (cancelled) return;
          tryNext(err);
        },
        opts.timeoutMs || 0,
        pid
      );
    }

    tryNext('');
    return {
      abort: function () {
        cancelled = true;
        if (activeReq && activeReq.abort) activeReq.abort();
      }
    };
  }

  return {
    getProviderId: getProviderId,
    setProviderId: setProviderId,
    getHubBase: getHubBase,
    setHubBase: setHubBase,
    checkHubHealth: checkHubHealth,
    prewarmEpisode: prewarmEpisode,
    clearCache: clearCache,
    fetchCatalog: fetchCatalog,
    fetchHomeShelves: fetchHomeShelves,
    searchAnime: searchAnime,
    fetchDetail: fetchDetail
  };
})();
