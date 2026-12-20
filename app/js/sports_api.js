/*
 * AnimeTV v2.5.0 - Sports API Client v2 (Strict ES5, XHR + Socolive JSONP)
 * Sources:
 *   - Keovip mirror pair: /storage/livestream/all.json + live.json, /api/fixtures/<rawId>
 *   - Socolive JSONP fallback: https://json.vnres.co/all_live_rooms.json
 *   - ScoreBat free highlights: https://www.scorebat.com/video-api/v3/
 *   - VTV Go sports VOD (paid/VIP): /content/v21.0/vod/list-vod?nodeId=<id>
 * Features: TTL cache, stale fallback, in-flight dedupe, abort handles, source health/cooldown,
 * stream failure cooldown (15s) and multi-sport normalization.
 */

var WGT_SPORTS_API = (function () {
  var cacheMap = {};
  var cacheOrder = [];
  var inFlightMap = {};
  var sourceHealth = {};
  var streamFailures = {};
  var jsonpSeq = 0;
  var COOLDOWN_MS = 45000;
  var FAIL_THRESHOLD = 2;
  var CACHE_MAX = 32;
  var rootObj = (typeof window !== 'undefined' && window) ? window : this;

  function nowMs() {
    return (typeof Date !== 'undefined' && Date.now) ? Date.now() : 0;
  }

  function sportsCfg() {
    return (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG && WGT_CONFIG.sports) || {};
  }

  function isArray(v) {
    return Object.prototype.toString.call(v) === '[object Array]';
  }

  function getTtl(kind) {
    var ttls = sportsCfg().cacheTtl || {};
    if (kind === 'detail') return typeof ttls.detail === 'number' ? ttls.detail : 20000;
    if (kind === 'staleMax') return typeof ttls.staleMax === 'number' ? ttls.staleMax : 1800000;
    if (kind === 'highlights') return typeof ttls.highlights === 'number' ? ttls.highlights : 600000;
    if (kind === 'vtvVod') return typeof ttls.vtvVod === 'number' ? ttls.vtvVod : 600000;
    return typeof ttls.schedule === 'number' ? ttls.schedule : 120000;
  }

  function getTimeout(opts) {
    if (opts && typeof opts.timeoutMs === 'number' && opts.timeoutMs > 0) return opts.timeoutMs;
    var t = sportsCfg().timeoutMs;
    return typeof t === 'number' && t > 0 ? t : 8000;
  }

  function normalizeLeagueId(id) {
    var s = String(id || '');
    if (s === 'epl' || s === 'laliga') return s;
    return 'epl';
  }

  function cacheTouch(key) {
    var idx = cacheOrder.indexOf(key);
    if (idx !== -1) cacheOrder.splice(idx, 1);
    cacheOrder.push(key);
  }

  function getCacheEntry(key) {
    return Object.prototype.hasOwnProperty.call(cacheMap, key) ? cacheMap[key] : null;
  }

  function getFreshCached(key, ttlMs) {
    var entry = getCacheEntry(key);
    if (!entry) return null;
    var age = nowMs() - entry.ts;
    if (age < 0) age = 0;
    if (age >= ttlMs) return null;
    cacheTouch(key);
    return entry.data;
  }

  function getStaleCached(key, maxMs) {
    var entry = getCacheEntry(key);
    if (!entry) return null;
    var age = nowMs() - entry.ts;
    if (age < 0) age = 0;
    if (age > maxMs) return null;
    cacheTouch(key);
    return entry.data;
  }

  function setCached(key, data) {
    cacheMap[key] = { ts: nowMs(), data: data };
    cacheTouch(key);
    while (cacheOrder.length > CACHE_MAX) {
      var oldest = cacheOrder.shift();
      delete cacheMap[oldest];
    }
  }

  function clearCache() {
    cacheMap = {};
    cacheOrder = [];
  }

  function sourceKey(src) {
    return src.baseUrl || src.id || 'source';
  }

  function getHealth(key) {
    if (!sourceHealth[key]) sourceHealth[key] = { failCount: 0, cooldownUntil: 0 };
    return sourceHealth[key];
  }

  function recordSuccess(src) {
    var h = getHealth(sourceKey(src));
    h.failCount = 0;
    h.cooldownUntil = 0;
  }

  function recordFailure(src) {
    var h = getHealth(sourceKey(src));
    h.failCount++;
    if (h.failCount >= FAIL_THRESHOLD) {
      h.cooldownUntil = nowMs() + COOLDOWN_MS;
    }
  }

  function isCoolingDown(src) {
    var h = sourceHealth[sourceKey(src)];
    if (!h || !h.cooldownUntil) return false;
    return nowMs() < h.cooldownUntil;
  }

  function getSourceOrder() {
    var all = (sportsCfg().sources || []).slice(0);
    var healthy = [];
    var cooling = [];
    for (var i = 0; i < all.length; i++) {
      if (!all[i] || !all[i].baseUrl) continue;
      if (isCoolingDown(all[i])) cooling.push(all[i]);
      else healthy.push(all[i]);
    }
    return healthy.concat(cooling);
  }

  function baseUrlOf(src) {
    return String(src.baseUrl || '').replace(/\/+$/, '');
  }

  function makeNoopHandle() {
    return { abort: function () {} };
  }

  function xhrJson(url, onOk, onErr, timeoutMs, src) {
    var waiter = { onOk: onOk, onErr: onErr, aborted: false };
    var existing = inFlightMap[url];

    function removeWaiter(req, w) {
      var idx = req.waiters.indexOf(w);
      if (idx !== -1) req.waiters.splice(idx, 1);
      if (req.waiters.length === 0 && !req.done) {
        req.done = true;
        delete inFlightMap[url];
        try {
          if (req.xhr && req.xhr.abort) req.xhr.abort();
        } catch (e) {}
      }
    }

    if (existing && !existing.done) {
      existing.waiters.push(waiter);
      return {
        abort: function () {
          waiter.aborted = true;
          removeWaiter(existing, waiter);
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
      if (src) recordSuccess(src);
      var list = req.waiters.slice(0);
      for (var i = 0; i < list.length; i++) {
        if (!list[i].aborted && list[i].onOk) list[i].onOk(parsed);
      }
    }

    function finishErr(msg, isNetworkFail) {
      if (req.done) return;
      req.done = true;
      delete inFlightMap[url];
      if (src && isNetworkFail) recordFailure(src);
      var list = req.waiters.slice(0);
      for (var i = 0; i < list.length; i++) {
        if (!list[i].aborted && list[i].onErr) list[i].onErr(msg);
      }
    }

    var handle = {
      abort: function () {
        waiter.aborted = true;
        removeWaiter(req, waiter);
      }
    };

    try {
      xhr.open('GET', url, true);
      xhr.timeout = timeoutMs;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || req.done) return;
        if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
          try {
            var parsed = JSON.parse(xhr.responseText);
            finishOk(parsed);
          } catch (e) {
            finishErr('L\u1ed7i ph\u00e2n t\u00edch d\u1eef li\u1ec7u th\u1ec3 thao', false);
          }
        } else {
          finishErr('HTTP ' + xhr.status, xhr.status === 0 || xhr.status >= 500);
        }
      };
      xhr.ontimeout = function () {
        finishErr('H\u1ebft th\u1eddi gian ch\u1edd k\u1ebft n\u1ed1i', true);
      };
      xhr.onerror = function () {
        finishErr('Kh\u00f4ng th\u1ec3 k\u1ebft n\u1ed1i m\u00e1y ch\u1ee7 th\u1ec3 thao', true);
      };
      xhr.send();
    } catch (e) {
      finishErr(e && e.message ? e.message : 'L\u1ed7i m\u1ea1ng', true);
    }

    return handle;
  }

  function copySchedule(result, stale) {
    var out = {
      leagueId: result.leagueId || '',
      sourceId: result.sourceId,
      items: result.items || [],
      leagues: result.leagues || [],
      sports: result.sports || [],
      days: result.days || [],
      updatedAt: result.updatedAt,
      stale: !!stale
    };
    return out;
  }

  function copyDetail(detail, stale) {
    if (!detail) return detail;
    var out = {
      id: detail.id,
      sourceId: detail.sourceId,
      sport: detail.sport || 'other',
      sportLabel: detail.sportLabel || '',
      leagueId: detail.leagueId,
      leagueCode: detail.leagueCode || '',
      leagueName: detail.leagueName,
      round: detail.round || '',
      home: detail.home,
      away: detail.away,
      startTimeMs: detail.startTimeMs,
      status: detail.status,
      minute: detail.minute,
      score: detail.score,
      streams: detail.streams || []
    };
    if (stale) out.stale = true;
    return out;
  }

  function fetchList(kind, leagueId, onOk, onErr, opts) {
    var options = opts || {};
    var isAll = kind === 'all';
    var lid = isAll ? '' : normalizeLeagueId(leagueId);
    var cacheKey = isAll ? 'sports:all' : ('sports:schedule:' + lid);
    var ttl = getTtl('schedule');
    var staleMax = getTtl('staleMax');
    var timeoutMs = getTimeout(options);
    var bypass = !!(options.bypassCache || options.forceRefresh);

    if (!bypass) {
      var fresh = getFreshCached(cacheKey, ttl);
      if (fresh) {
        if (onOk) onOk(copySchedule(fresh, false));
        return makeNoopHandle();
      }
    }

    var sources = getSourceOrder();
    var idx = 0;
    var cancelled = false;
    var activeHandle = null;
    var lastErr = '';

    function finishOk(result, stale) {
      if (!stale) {
        setCached(cacheKey, {
          leagueId: result.leagueId || '',
          sourceId: result.sourceId,
          items: result.items || [],
          leagues: result.leagues || [],
          sports: result.sports || [],
          days: result.days || [],
          updatedAt: result.updatedAt
        });
      }
      if (onOk) onOk(copySchedule(result, stale));
    }

    function parseMerged(merged, sid) {
      var parseOpts = isAll ? { allSports: true, nowMs: nowMs() } : { leagueId: lid, nowMs: nowMs() };
      var parsed = WGT_SPORTS_PARSER.parseSchedule({ response: merged }, sid, parseOpts);
      return {
        leagueId: isAll ? '' : lid,
        sourceId: sid,
        items: parsed.items,
        leagues: parsed.leagues,
        sports: parsed.sports,
        days: parsed.days,
        updatedAt: parsed.updatedAt
      };
    }

    function tryNext(err) {
      if (cancelled) return;
      if (err) lastErr = err;
      if (idx >= sources.length) {
        var stale = getStaleCached(cacheKey, staleMax);
        if (stale) {
          finishOk(stale, true);
        } else if (onErr) {
          onErr(lastErr || 'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c l\u1ecbch th\u1ec3 thao');
        }
        return;
      }
      attemptSource(sources[idx++]);
    }

    function attemptSource(src) {
      if (cancelled) return;
      var base = baseUrlOf(src);
      var allUrl = base + '/storage/livestream/all.json';
      var liveUrl = base + '/storage/livestream/live.json';
      var sid = src.id || 'keovip';

      activeHandle = xhrJson(allUrl, function (allJson) {
        if (cancelled) return;
        if (!allJson || !isArray(allJson.response)) {
          tryNext('D\u1eef li\u1ec7u l\u1ecbch kh\u00f4ng h\u1ee3p l\u1ec7');
          return;
        }
        activeHandle = xhrJson(liveUrl, function (liveJson) {
          if (cancelled) return;
          var merged = [];
          if (liveJson && isArray(liveJson.response)) {
            merged = merged.concat(liveJson.response);
          }
          merged = merged.concat(allJson.response);
          recordSuccess(src);
          finishOk(parseMerged(merged, sid), false);
        }, function () {
          if (cancelled) return;
          recordSuccess(src);
          finishOk(parseMerged(allJson.response.slice(0), sid), false);
        }, timeoutMs, src);
      }, function (err) {
        if (cancelled) return;
        tryNext(err);
      }, timeoutMs, src);
    }

    tryNext('');
    return {
      abort: function () {
        cancelled = true;
        if (activeHandle && activeHandle.abort) activeHandle.abort();
      }
    };
  }

  function fetchSchedule(arg, onOk, onErr, opts) {
    var leagueId = arg;
    var options = opts || {};
    if (arg && typeof arg === 'object') {
      leagueId = arg.leagueId || arg.league || arg.id || 'epl';
      if (arg.onOk) onOk = arg.onOk;
      if (arg.onErr) onErr = arg.onErr;
      if (arg.bypassCache || arg.forceRefresh) {
        options = { bypassCache: !!arg.bypassCache, forceRefresh: !!arg.forceRefresh, timeoutMs: arg.timeoutMs };
      }
    }
    return fetchList('schedule', leagueId, onOk, onErr, options);
  }

  function fetchAll(onOk, onErr, opts) {
    return fetchList('all', '', onOk, onErr, opts || {});
  }

  function extractRawId(match) {
    if (match && match.rawId) return String(match.rawId);
    var id = String((match && match.id) || '');
    var m = id.match(/^stt_[^_]+_(.+)$/);
    if (m) return m[1];
    return id;
  }

  function fetchMatchDetail(match, onOk, onErr, opts) {
    var options = opts || {};
    if (!match || !match.id) {
      if (onErr) onErr('Tr\u1eadn \u0111\u1ea5u kh\u00f4ng h\u1ee3p l\u1ec7');
      return makeNoopHandle();
    }
    var rawId = extractRawId(match);
    var cacheKey = 'sports:detail:' + match.id;
    var ttl = getTtl('detail');
    var staleMax = getTtl('staleMax');
    var timeoutMs = getTimeout(options);
    var bypass = !!(options.bypassCache || options.forceRefresh);

    if (!bypass) {
      var fresh = getFreshCached(cacheKey, ttl);
      if (fresh) {
        if (onOk) onOk(copyDetail(fresh, false));
        return makeNoopHandle();
      }
    }

    var sources = getSourceOrder();
    var idx = 0;
    var cancelled = false;
    var activeHandle = null;
    var lastErr = '';

    function finishOk(detail, stale) {
      if (!stale) setCached(cacheKey, copyDetail(detail, false));
      if (onOk) onOk(copyDetail(detail, stale));
    }

    function tryNext(err) {
      if (cancelled) return;
      if (err) lastErr = err;
      if (idx >= sources.length) {
        var stale = getStaleCached(cacheKey, staleMax);
        if (stale) {
          finishOk(stale, true);
        } else if (onErr) {
          onErr(lastErr || 'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c chi ti\u1ebft tr\u1eadn');
        }
        return;
      }
      attemptDetail(sources[idx++]);
    }

    function attemptDetail(src) {
      if (cancelled) return;
      var url = baseUrlOf(src) + '/api/fixtures/' + encodeURIComponent(rawId);
      var sid = src.id || 'keovip';
      activeHandle = xhrJson(url, function (json) {
        if (cancelled) return;
        var detail = WGT_SPORTS_PARSER.parseMatchDetail(json, sid, match);
        if (detail && detail.id) {
          recordSuccess(src);
          finishOk(detail, false);
        } else {
          tryNext('Chi ti\u1ebft tr\u1eadn kh\u00f4ng h\u1ee3p l\u1ec7');
        }
      }, function (err) {
        if (cancelled) return;
        tryNext(err);
      }, timeoutMs, src);
    }

    tryNext('');
    return {
      abort: function () {
        cancelled = true;
        if (activeHandle && activeHandle.abort) activeHandle.abort();
      }
    };
  }

  function fetchDetail(matchId, onOk, onErr, opts) {
    var match = matchId;
    if (typeof matchId === 'string') match = { id: matchId };
    return fetchMatchDetail(match, onOk, onErr, opts);
  }

  // ---- Socolive JSONP live fallback (fixed global callback all_live_rooms) ----
  function fetchSocoliveLive(onOk, onErr, opts) {
    var options = opts || {};
    var cfg = sportsCfg();
    var jp = (cfg.sourcesJsonp && cfg.sourcesJsonp.socolive) || {};
    var base = String(jp.baseUrl || '').replace(/\/+$/, '');
    var path = String(jp.roomsPath || '/all_live_rooms.json');
    if (!base) {
      if (onErr) onErr('Ch\u01b0a c\u1ea5u h\u00ecnh ngu\u1ed3n Socolive');
      return makeNoopHandle();
    }
    var url = base + (path.charAt(0) === '/' ? path : ('/' + path));
    var timeoutMs = typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : (jp.timeoutMs || getTimeout(options));
    var done = false;
    var timer = null;
    var script = null;
    var prevCb = rootObj ? rootObj.all_live_rooms : undefined;
    var cbName = '__wgtSocoCb_' + (++jsonpSeq);

    function cleanup() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (rootObj) {
        try {
          if (typeof prevCb === 'undefined') delete rootObj.all_live_rooms;
          else rootObj.all_live_rooms = prevCb;
        } catch (e) {
          rootObj.all_live_rooms = prevCb;
        }
      }
      if (script) {
        try { script.onerror = null; script.onload = null; } catch (e2) {}
        try {
          if (script.parentNode && script.parentNode.removeChild) script.parentNode.removeChild(script);
        } catch (e3) {}
        script = null;
      }
    }

    function finishOk(data) {
      if (done) return;
      done = true;
      cleanup();
      var parsed = WGT_SPORTS_PARSER.parseSocoliveRooms(data, { nowMs: nowMs() });
      if (!parsed || !isArray(parsed.items)) {
        if (onErr) onErr('D\u1eef li\u1ec7u Socolive kh\u00f4ng h\u1ee3p l\u1ec7');
        return;
      }
      if (onOk) onOk(parsed);
    }

    function finishErr(msg) {
      if (done) return;
      done = true;
      cleanup();
      if (onErr) onErr(msg || 'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c Socolive');
    }

    try {
      rootObj.all_live_rooms = function (data) {
        if (done) return;
        if (data && typeof data === 'object') {
          finishOk(data);
        } else {
          finishErr('D\u1eef li\u1ec7u Socolive kh\u00f4ng h\u1ee3p l\u1ec7');
        }
      };
      script = document.createElement('script');
      script.type = 'text/javascript';
      script.async = true;
      script.onload = function () {
        if (!done) finishErr('Socolive kh\u00f4ng tr\u1ea3 d\u1eef li\u1ec7u');
      };
      script.onerror = function () {
        finishErr('Kh\u00f4ng k\u1ebft n\u1ed1i \u0111\u01b0\u1ee3c Socolive');
      };
      timer = setTimeout(function () {
        if (!done) finishErr('H\u1ebft th\u1eddi gian ch\u1edd Socolive');
      }, timeoutMs);
      script.src = url;
      var parent = (document.getElementsByTagName && document.getElementsByTagName('head')[0]) ||
        document.body || document.documentElement;
      if (parent && parent.appendChild) parent.appendChild(script);
      else finishErr('Kh\u00f4ng th\u1ec3 t\u1ea3i m\u00e3 Socolive');
    } catch (e) {
      finishErr(e && e.message ? e.message : 'L\u1ed7i t\u1ea3i Socolive');
    }

    return {
      abort: function () {
        if (done) return;
        done = true;
        cleanup();
      },
      callbackName: cbName
    };
  }

  // ---- Stream failure cooldown (15s) ----
  function streamFailCooldown() {
    var ms = Number(sportsCfg().streamFailCooldownMs);
    return (isFinite(ms) && ms > 0) ? ms : 15000;
  }

  function markStreamFailed(url) {
    var key = String(url || '');
    if (!key) return;
    streamFailures[key] = nowMs() + streamFailCooldown();
  }

  function isStreamFailed(url) {
    var key = String(url || '');
    if (!key) return false;
    var until = streamFailures[key];
    if (!until) return false;
    if (nowMs() >= until) {
      delete streamFailures[key];
      return false;
    }
    return true;
  }

  function clearStreamFailures() {
    streamFailures = {};
  }

  // ---- ScoreBat free highlights ----
  function highlightsLocalKey() {
    return (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.sportsHighlights) ||
      'avswgt_v2_sports_highlights';
  }

  function readHighlightsLocal() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage.getItem) return null;
      var raw = localStorage.getItem(highlightsLocalKey());
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object' || !isArray(obj.items)) return null;
      var ts = Number(obj.ts);
      if (!isFinite(ts) || ts <= 0) return null;
      return { ts: ts, items: obj.items };
    } catch (e) {
      return null;
    }
  }

  function writeHighlightsLocal(items) {
    try {
      if (typeof localStorage === 'undefined' || !localStorage.setItem) return;
      localStorage.setItem(highlightsLocalKey(), JSON.stringify({ ts: nowMs(), items: items }));
    } catch (e) {}
  }

  function copyHighlightsResult(items, stale, updatedAt) {
    return {
      items: isArray(items) ? items.slice(0) : [],
      stale: !!stale,
      updatedAt: updatedAt || nowMs()
    };
  }

  function fetchHighlights(onOk, onErr, opts) {
    var options = opts || {};
    var cfgHl = sportsCfg().highlights || {};
    var cacheKey = 'sports:highlights';
    var ttl = typeof cfgHl.ttlMs === 'number' && cfgHl.ttlMs > 0 ? cfgHl.ttlMs : getTtl('highlights');
    var staleMax = typeof cfgHl.staleMaxMs === 'number' && cfgHl.staleMaxMs > 0 ? cfgHl.staleMaxMs : 86400000;
    var timeoutMs = typeof cfgHl.timeoutMs === 'number' && cfgHl.timeoutMs > 0 ? cfgHl.timeoutMs : getTimeout(options);
    if (typeof options.timeoutMs === 'number' && options.timeoutMs > 0) timeoutMs = options.timeoutMs;
    var url = cfgHl.scorebatUrl || 'https://www.scorebat.com/video-api/v3/';
    var bypass = !!(options.bypassCache || options.forceRefresh);

    if (!bypass) {
      var fresh = getFreshCached(cacheKey, ttl);
      if (fresh) {
        if (onOk) onOk(copyHighlightsResult(fresh.items, false, fresh.updatedAt));
        return makeNoopHandle();
      }
      var localFresh = readHighlightsLocal();
      if (localFresh) {
        var age = nowMs() - localFresh.ts;
        if (age < 0) age = 0;
        if (age < ttl) {
          var dataFresh = { items: localFresh.items, updatedAt: localFresh.ts };
          setCached(cacheKey, dataFresh);
          if (onOk) onOk(copyHighlightsResult(localFresh.items, false, localFresh.ts));
          return makeNoopHandle();
        }
      }
    }

    function tryStale() {
      var stale = getStaleCached(cacheKey, staleMax);
      if (stale) {
        if (onOk) onOk(copyHighlightsResult(stale.items, true, stale.updatedAt));
        return true;
      }
      var local = readHighlightsLocal();
      if (local) {
        var age = nowMs() - local.ts;
        if (age < 0) age = 0;
        if (age <= staleMax) {
          var data = { items: local.items, updatedAt: local.ts };
          setCached(cacheKey, data);
          if (onOk) onOk(copyHighlightsResult(local.items, true, local.ts));
          return true;
        }
      }
      return false;
    }

    var handle = xhrJson(url, function (json) {
      var items = WGT_SPORTS_PARSER.parseScorebatHighlights(json, { max: cfgHl.max || 50 });
      if (!isArray(items)) {
        if (!tryStale() && onErr) onErr('D\u1eef li\u1ec7u highlights kh\u00f4ng h\u1ee3p l\u1ec7');
        return;
      }
      var data = { items: items, updatedAt: nowMs() };
      setCached(cacheKey, data);
      writeHighlightsLocal(items);
      if (onOk) onOk(copyHighlightsResult(items, false, data.updatedAt));
    }, function (err) {
      if (!tryStale() && onErr) onErr(err || 'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c highlights');
    }, timeoutMs, null);
    return handle;
  }

  // ---- VTV Go sports VOD (paid VIP node listing) ----
  function vtvVodNodes() {
    var cfg = sportsCfg();
    var nodes = cfg.vtvgoVodNodes || {};
    var out = [];
    var order = ['laligaHighlights', 'laligaFull', 'ligue1Highlights'];
    for (var i = 0; i < order.length; i++) {
      var id = nodes[order[i]];
      if (id && out.indexOf(String(id)) === -1) out.push(String(id));
    }
    return out;
  }

  function fetchVtvgoSportsVod(onOk, onErr, opts) {
    var options = opts || {};
    var cacheKey = 'sports:vtvVod';
    var ttl = getTtl('vtvVod');
    var staleMax = getTtl('staleMax');
    var base = sportsCfg().vtvgoVodApi || 'https://api.vtvdigital.org/content/v21.0/vod/list-vod?nodeId=';
    var timeoutMs = getTimeout(options);
    var bypass = !!(options.bypassCache || options.forceRefresh);

    if (!bypass) {
      var fresh = getFreshCached(cacheKey, ttl);
      if (fresh) {
        if (onOk) onOk({ items: fresh.items.slice(0), stale: false, updatedAt: fresh.updatedAt });
        return makeNoopHandle();
      }
    }

    var nodes = vtvVodNodes();
    if (!nodes.length) {
      if (onOk) onOk({ items: [], stale: false, updatedAt: nowMs() });
      return makeNoopHandle();
    }

    var cancelled = false;
    var remaining = nodes.length;
    var errorCount = 0;
    var lastErr = '';
    var merged = [];
    var seen = {};
    var handles = [];
    var finished = false;

    function finish() {
      if (finished || cancelled) return;
      finished = true;
      if (merged.length) {
        var out = { items: merged, updatedAt: nowMs() };
        setCached(cacheKey, out);
        if (onOk) onOk({ items: merged.slice(0), stale: false, updatedAt: out.updatedAt });
        return;
      }
      if (errorCount < nodes.length) {
        var emptyOut = { items: [], updatedAt: nowMs() };
        setCached(cacheKey, emptyOut);
        if (onOk) onOk({ items: [], stale: false, updatedAt: emptyOut.updatedAt });
        return;
      }
      var stale = getStaleCached(cacheKey, staleMax);
      if (stale) {
        if (onOk) onOk({ items: stale.items.slice(0), stale: true, updatedAt: stale.updatedAt });
        return;
      }
      if (onErr) onErr(lastErr || 'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c VTV Go VOD');
    }

    function nodeDone() {
      remaining--;
      if (remaining <= 0) finish();
    }

    for (var i = 0; i < nodes.length; i++) {
      (function (nodeId) {
        var url = base + encodeURIComponent(nodeId);
        var handle = xhrJson(url, function (json) {
          if (cancelled) return;
          var items = WGT_SPORTS_PARSER.parseVtvgoSportsVod(json, { nodeId: nodeId });
          for (var k = 0; k < items.length; k++) {
            if (seen[items[k].id]) continue;
            seen[items[k].id] = true;
            merged.push(items[k]);
          }
          nodeDone();
        }, function (err) {
          if (cancelled) return;
          errorCount++;
          if (err) lastErr = err;
          nodeDone();
        }, timeoutMs, null);
        handles.push(handle);
      })(nodes[i]);
    }

    return {
      abort: function () {
        cancelled = true;
        for (var h = 0; h < handles.length; h++) {
          if (handles[h] && handles[h].abort) handles[h].abort();
        }
      }
    };
  }

  return {
    fetchSchedule: fetchSchedule,
    fetchAll: fetchAll,
    fetchMatchDetail: fetchMatchDetail,
    fetchDetail: fetchDetail,
    fetchSocoliveLive: fetchSocoliveLive,
    markStreamFailed: markStreamFailed,
    isStreamFailed: isStreamFailed,
    clearStreamFailures: clearStreamFailures,
    fetchHighlights: fetchHighlights,
    fetchVtvgoSportsVod: fetchVtvgoSportsVod,
    clearCache: clearCache
  };
})();
