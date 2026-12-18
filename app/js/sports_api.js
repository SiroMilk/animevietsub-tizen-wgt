/*
 * AnimeTV v2.4.0 - Sports API Client (Strict ES5, XHR only)
 * Sources: Keovip mirror pair (live-api.keovip88.net + live-api.keonhacaitp.one)
 *   - GET /storage/livestream/all.json   (schedule + results)
 *   - GET /storage/livestream/live.json  (live matches)
 *   - GET /api/fixtures/<rawId>          (detail + Vietnamese BLV streams)
 * Features: TTL cache, stale fallback, in-flight dedupe, abort handles, source health/cooldown.
 * Note: Socolive JSONP fallback is not wired in this build (documented as unconnected backup).
 */

var WGT_SPORTS_API = (function () {
  var cacheMap = {};
  var cacheOrder = [];
  var inFlightMap = {};
  var sourceHealth = {};
  var COOLDOWN_MS = 45000;
  var FAIL_THRESHOLD = 2;
  var CACHE_MAX = 24;

  function nowMs() {
    return (typeof Date !== 'undefined' && Date.now) ? Date.now() : 0;
  }

  function sportsCfg() {
    var cfg = (WGT_CONFIG && WGT_CONFIG.sports) || {};
    return cfg;
  }

  function getTtl(kind) {
    var ttls = sportsCfg().cacheTtl || {};
    if (kind === 'detail') return typeof ttls.detail === 'number' ? ttls.detail : 20000;
    if (kind === 'staleMax') return typeof ttls.staleMax === 'number' ? ttls.staleMax : 1800000;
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
    return {
      leagueId: result.leagueId,
      sourceId: result.sourceId,
      items: result.items,
      updatedAt: result.updatedAt,
      stale: !!stale
    };
  }

  function copyDetail(detail, stale) {
    if (!detail) return detail;
    var out = {
      id: detail.id,
      sourceId: detail.sourceId,
      leagueId: detail.leagueId,
      leagueName: detail.leagueName,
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

  function fetchSchedule(leagueId, onOk, onErr, opts) {
    var options = opts || {};
    var lid = normalizeLeagueId(leagueId);
    var cacheKey = 'sports:schedule:' + lid;
    var ttl = getTtl('schedule');
    var staleMax = getTtl('staleMax');
    var timeoutMs = getTimeout(options);

    if (!options.bypassCache) {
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
          leagueId: result.leagueId,
          sourceId: result.sourceId,
          items: result.items,
          updatedAt: result.updatedAt
        });
      }
      if (onOk) onOk(copySchedule(result, stale));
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
        if (!allJson || Object.prototype.toString.call(allJson.response) !== '[object Array]') {
          tryNext('\u0044\u1eef li\u1ec7u l\u1ecbch kh\u00f4ng h\u1ee3p l\u1ec7');
          return;
        }
        activeHandle = xhrJson(liveUrl, function (liveJson) {
          if (cancelled) return;
          var merged = [];
          if (liveJson && Object.prototype.toString.call(liveJson.response) === '[object Array]') {
            merged = merged.concat(liveJson.response);
          }
          merged = merged.concat(allJson.response);
          var parsed = WGT_SPORTS_PARSER.parseMatchList({ response: merged }, sid, lid);
          recordSuccess(src);
          finishOk({
            leagueId: lid,
            sourceId: sid,
            items: parsed.items,
            updatedAt: parsed.updatedAt
          }, false);
        }, function () {
          if (cancelled) return;
          // live.json failure is tolerated: schedule still valid from all.json
          var parsedOnlyAll = WGT_SPORTS_PARSER.parseMatchList(allJson, sid, lid);
          recordSuccess(src);
          finishOk({
            leagueId: lid,
            sourceId: sid,
            items: parsedOnlyAll.items,
            updatedAt: parsedOnlyAll.updatedAt
          }, false);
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

    if (!options.bypassCache) {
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

  return {
    fetchSchedule: fetchSchedule,
    fetchMatchDetail: fetchMatchDetail,
    clearCache: clearCache
  };
})();
