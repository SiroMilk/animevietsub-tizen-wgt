/*
 * AnimeVietsub TV v2.0 - Multi-Provider Clean JSON API Client (Strict ES5)
 * Uses Tizen <access origin="*" subdomains="true"/> for direct CORS-free JSON requests.
 */

var WGT_API = (function () {
  var activeProviderId = '';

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
    var out = [first];
    for (var i = 0; i < WGT_CONFIG.providers.length; i++) {
      var pid = WGT_CONFIG.providers[i].id;
      if (out.indexOf(pid) === -1) out.push(pid);
    }
    return out;
  }

  function xhrJson(url, onOk, onErr, timeoutMs) {
    var xhr = new XMLHttpRequest();
    var done = false;

    function fail(msg) {
      if (done) return;
      done = true;
      if (onErr) onErr(msg);
    }

    try {
      xhr.open('GET', url, true);
      xhr.timeout = (typeof timeoutMs === 'number' && timeoutMs > 0) ? timeoutMs : WGT_CONFIG.requestTimeoutMs;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || done) return;
        if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
          done = true;
          try {
            var parsed = JSON.parse(xhr.responseText);
            if (onOk) onOk(parsed);
          } catch (e) {
            if (onErr) onErr('L\u1ed7i ph\u00e2n t\u00edch d\u1eef li\u1ec7u JSON');
          }
        } else {
          fail('HTTP ' + xhr.status);
        }
      };
      xhr.ontimeout = function () { fail('H\u1ebft th\u1eddi gian ch\u1edd k\u1ebft n\u1ed1i'); };
      xhr.onerror = function () { fail('Kh\u00f4ng th\u1ec3 k\u1ebft n\u1ed1i m\u00e1y ch\u1ee7 API'); };
      xhr.send();
    } catch (e) {
      fail(e && e.message ? e.message : 'L\u1ed7i m\u1ea1ng');
    }
  }

  function buildCatalogUrl(providerId, category, page) {
    var p = page || 1;
    var def = WGT_PARSER.getProviderDef(providerId);
    var base = def.baseUrl;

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

    // nguonc
    if (category === 'japan') {
      return base + '/api/films/quoc-gia/nhat-ban?page=' + p;
    }
    if (category === 'china') {
      return base + '/api/films/quoc-gia/trung-quoc?page=' + p;
    }
    return base + '/api/films/danh-sach/hoat-hinh?page=' + p;
  }

  function buildSearchUrl(providerId, keyword) {
    var def = WGT_PARSER.getProviderDef(providerId);
    var q = encodeURIComponent(String(keyword || ''));
    if (providerId === 'kkphim') {
      return def.baseUrl + '/v1/api/tim-kiem?keyword=' + q + '&limit=24';
    }
    if (providerId === 'ophim') {
      return def.baseUrl + '/v1/api/tim-kiem?keyword=' + q;
    }
    return def.baseUrl + '/api/films/search?keyword=' + q;
  }

  function buildDetailUrl(providerId, slug) {
    var def = WGT_PARSER.getProviderDef(providerId);
    var s = encodeURIComponent(String(slug || ''));
    if (providerId === 'nguonc') {
      return def.baseUrl + '/api/film/' + s;
    }
    return def.baseUrl + '/phim/' + s;
  }

  function fetchCatalog(category, page, preferredProvider, onOk, onErr) {
    var order = getProviderOrder(preferredProvider);
    var idx = 0;

    function tryNext(lastErr) {
      if (idx >= order.length) {
        if (onErr) onErr(lastErr || 'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c danh s\u00e1ch anime');
        return;
      }
      var pid = order[idx++];
      var url = buildCatalogUrl(pid, category, page);
      xhrJson(
        url,
        function (json) {
          var parsed = WGT_PARSER.parseList(json, pid, '');
          if (parsed && parsed.items && parsed.items.length > 0) {
            if (!preferredProvider) setProviderId(pid);
            if (onOk) onOk(parsed);
          } else {
            tryNext('Ngu\u1ed3n ' + pid + ' tr\u1ea3 v\u1ec1 danh s\u00e1ch r\u1ed7ng');
          }
        },
        function (err) {
          tryNext(err);
        }
      );
    }

    tryNext('');
  }

  function fetchHomeShelves(onOk, onErr) {
    var primary = getProviderId();
    fetchCatalog(
      'series',
      1,
      primary,
      function (mainList) {
        var resolvedPid = mainList.providerId;
        var shelves = [
          { id: 'newest', title: 'Anime M\u1edbi C\u1eadp Nh\u1eadt', category: 'series', items: mainList.items, providerId: resolvedPid }
        ];

        var pending = 2;
        var japanItems = null;
        var chinaItems = null;

        function finish() {
          pending--;
          if (pending > 0) return;
          if (japanItems && japanItems.length) {
            shelves.push({ id: 'japan', title: 'Anime Nh\u1eadt B\u1ea3n', category: 'japan', items: japanItems, providerId: resolvedPid });
          }
          if (chinaItems && chinaItems.length) {
            shelves.push({ id: 'china', title: 'Ho\u1ea1t H\u00ecnh Trung Qu\u1ed1c', category: 'china', items: chinaItems, providerId: resolvedPid });
          }
          if (onOk) {
            onOk({
              providerId: resolvedPid,
              featured: mainList.items[0] || null,
              shelves: shelves
            });
          }
        }

        fetchCatalog(
          'japan',
          1,
          resolvedPid,
          function (res) { japanItems = res.items; finish(); },
          function () { finish(); }
        );

        fetchCatalog(
          'china',
          1,
          resolvedPid,
          function (res) { chinaItems = res.items; finish(); },
          function () { finish(); }
        );
      },
      onErr
    );
  }

  function searchAnime(keyword, onOk, onErr, options) {
    var opts = options || {};
    var timeoutMs = (typeof opts.timeoutMs === 'number' && opts.timeoutMs > 0) ? opts.timeoutMs : 0;
    var order = getProviderOrder(getProviderId());
    var total = order.length;
    var pending = total;
    var buckets = [];
    var counts = [];
    var lastErr = '';

    for (var i = 0; i < total; i++) {
      buckets.push([]);
      counts.push(0);
    }

    function onAllDone() {
      var merged = [];
      var seen = {};
      var maxLen = 0;
      for (var b = 0; b < buckets.length; b++) {
        if (buckets[b].length > maxLen) maxLen = buckets[b].length;
      }

      // Interleave top results across all 3 sources so matches from OPhim/NguonC surface immediately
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

      if (merged.length > 0) {
        if (onOk) {
          onOk({
            title: 'K\u1ebft qu\u1ea3: ' + keyword,
            items: merged,
            providerId: getProviderId(),
            sourceSummary: summaryParts.join(' \u2022 ')
          });
        }
      } else if (onErr) {
        onErr(lastErr || 'Kh\u00f4ng t\u00ecm th\u1ea5y k\u1ebft qu\u1ea3 tr\u00ean c\u1ea3 3 ngu\u1ed3n');
      }
    }

    for (var idx = 0; idx < total; idx++) {
      (function (slot, pid) {
        var url = buildSearchUrl(pid, keyword);
        xhrJson(
          url,
          function (json) {
            var parsed = WGT_PARSER.parseList(json, pid, 'K\u1ebft qu\u1ea3: ' + keyword);
            if (parsed && parsed.items && parsed.items.length > 0) {
              buckets[slot] = parsed.items;
              counts[slot] = parsed.items.length;
            }
            pending--;
            if (pending === 0) onAllDone();
          },
          function (err) {
            lastErr = err || lastErr;
            pending--;
            if (pending === 0) onAllDone();
          },
          timeoutMs
        );
      })(idx, order[idx]);
    }
  }

  function fetchDetail(slug, preferredProvider, onOk, onErr) {
    var order = getProviderOrder(preferredProvider);
    var idx = 0;

    function tryNext(lastErr) {
      if (idx >= order.length) {
        if (onErr) onErr(lastErr || 'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c chi ti\u1ebft anime');
        return;
      }
      var pid = order[idx++];
      var url = buildDetailUrl(pid, slug);
      xhrJson(
        url,
        function (json) {
          var detail = WGT_PARSER.parseDetail(json, pid);
          if (detail && detail.servers && detail.servers.length > 0) {
            if (onOk) onOk(detail);
          } else if (detail && idx >= order.length) {
            if (onOk) onOk(detail);
          } else {
            tryNext('Ngu\u1ed3n ' + pid + ' ch\u01b0a c\u00f3 t\u1eadp ph\u00e1t');
          }
        },
        function (err) {
          tryNext(err);
        }
      );
    }

    tryNext('');
  }

  return {
    getProviderId: getProviderId,
    setProviderId: setProviderId,
    fetchCatalog: fetchCatalog,
    fetchHomeShelves: fetchHomeShelves,
    searchAnime: searchAnime,
    fetchDetail: fetchDetail
  };
})();
