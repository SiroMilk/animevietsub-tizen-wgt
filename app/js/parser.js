/*
 * AnimeTV v2.3.0 - Unified JSON API Normalizer (Strict ES5)
 * Normalizes KKPhim (phimapi.com), OPhim (ophim1.com), and NguonC (phim.nguonc.com)
 */

var WGT_PARSER = (function () {
  function trim(s) {
    if (typeof WGT_UTILS !== 'undefined' && WGT_UTILS.collapseSpace) {
      return WGT_UTILS.collapseSpace(s);
    }
    return String(s === null || typeof s === 'undefined' ? '' : s)
      .replace(/\s+/g, ' ')
      .replace(/^\s+|\s+$/g, '');
  }

  function stripHtml(html) {
    var s = String(html === null || typeof html === 'undefined' ? '' : html)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/p>/gi, ' ')
      .replace(/<\/div>/gi, ' ')
      .replace(/<[^>]+>/g, ' ');
    if (typeof WGT_UTILS !== 'undefined' && WGT_UTILS.decodeHtmlEntities) {
      s = WGT_UTILS.decodeHtmlEntities(s);
    } else {
      s = s
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#0*39;/gi, "'")
        .replace(/&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>');
    }
    return trim(s);
  }

  function resolveImage(rawUrl, cdnHost) {
    var u = trim(rawUrl);
    if (!u) return '';
    if (u.indexOf('http://') === 0 || u.indexOf('https://') === 0) return u;
    if (u.indexOf('//') === 0) return 'https:' + u;
    var host = String(cdnHost || '').replace(/\/+$/, '');
    if (!host) return u;
    if (u.charAt(0) === '/') return host + u;
    return host + '/' + u;
  }

  function getProviderDef(providerId) {
    for (var i = 0; i < WGT_CONFIG.providers.length; i++) {
      if (WGT_CONFIG.providers[i].id === providerId) {
        return WGT_CONFIG.providers[i];
      }
    }
    return WGT_CONFIG.providers[0];
  }

  function joinNames(arr) {
    if (!arr || Object.prototype.toString.call(arr) !== '[object Array]') return '';
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].name) {
        var name = trim(arr[i].name);
        if (name) out.push(name);
      }
    }
    return out.join(', ');
  }

  function parseEpisodeCount(epCurrent, epTotal, type) {
    var tot = trim(epTotal);
    var cur = trim(epCurrent);
    var m;
    if (tot) {
      m = tot.match(/(\d+)/);
      if (m) return parseInt(m[1], 10) || 0;
    }
    if (cur) {
      m = cur.match(/(\d+)\s*\/\s*(\d+)/);
      if (m) return parseInt(m[2], 10) || parseInt(m[1], 10) || 0;
      m = cur.match(/(\d+)/);
      if (m) return parseInt(m[1], 10) || 0;
      if (/full/i.test(cur) && (type === 'single' || type === 'movie' || type === 'phim-le')) {
        return 1;
      }
    }
    return 0;
  }

  function normalizeCard(item, providerId, cdnHost) {
    if (!item) return null;
    var slug = trim(item.slug || '');
    var title = stripHtml(item.name || item.title || '');
    if (!slug || !title) return null;

    var originTitle = stripHtml(item.origin_name || item.original_name || '');
    var posterRaw = item.poster_url || item.thumb_url || '';
    var backdropRaw = item.thumb_url || item.poster_url || '';

    var poster = resolveImage(posterRaw, cdnHost);
    var backdrop = resolveImage(backdropRaw, cdnHost) || poster;
    var epCur = trim(item.episode_current || item.current_episode || '');
    var epTotal = trim(item.episode_total || item.total_episodes || '');
    var quality = trim(item.quality || 'HD');
    var lang = trim(item.lang || item.language || 'Vietsub');
    var year = item.year ? trim(String(item.year)) : '';
    var type = trim(item.type || '');
    var categories = joinNames(item.category);
    var epCount = parseEpisodeCount(epCur, epTotal, type);

    return {
      slug: slug,
      title: title,
      originTitle: originTitle,
      poster: poster,
      backdrop: backdrop,
      epBadge: epCur || (quality ? quality : 'HD'),
      epCurrent: epCur,
      epTotal: epTotal,
      episodeCount: epCount,
      quality: quality,
      lang: lang,
      year: year,
      type: type,
      categories: categories,
      providerId: providerId
    };
  }

  function parseList(json, providerId, fallbackTitle) {
    var def = getProviderDef(providerId);
    var dataNode = (json && json.data) ? json.data : json;
    var cdnHost = (dataNode && dataNode.APP_DOMAIN_CDN_IMAGE)
      ? dataNode.APP_DOMAIN_CDN_IMAGE
      : def.defaultImgHost;

    var rawItems = [];
    if (dataNode && Object.prototype.toString.call(dataNode.items) === '[object Array]') {
      rawItems = dataNode.items;
    } else if (json && Object.prototype.toString.call(json.items) === '[object Array]') {
      rawItems = json.items;
    }

    var items = [];
    for (var i = 0; i < rawItems.length; i++) {
      var card = normalizeCard(rawItems[i], providerId, cdnHost);
      if (card) items.push(card);
    }

    var title = fallbackTitle || 'Danh s\u00e1ch Anime';
    if (dataNode && dataNode.titlePage) {
      title = stripHtml(dataNode.titlePage);
    }

    var currentPage = 1;
    var totalPages = 1;
    var pag = (dataNode && dataNode.params && dataNode.params.pagination)
      ? dataNode.params.pagination
      : (json && json.pagination ? json.pagination : (json && json.paginate ? json.paginate : null));

    if (pag) {
      currentPage = parseInt(pag.currentPage || pag.current_page || 1, 10) || 1;
      if (pag.totalPages || pag.total_page) {
        totalPages = parseInt(pag.totalPages || pag.total_page || 1, 10) || 1;
      } else if (pag.totalItems && pag.totalItemsPerPage) {
        totalPages = Math.max(1, Math.ceil(pag.totalItems / pag.totalItemsPerPage));
      }
    }

    return {
      title: title,
      items: items,
      providerId: providerId,
      pagination: {
        currentPage: currentPage,
        totalPages: totalPages
      }
    };
  }

  function parseDetail(json, providerId) {
    var def = getProviderDef(providerId);
    var movie = (json && json.movie) ? json.movie : (json && json.data && json.data.item ? json.data.item : null);
    if (!movie) return null;

    var cdnHost = (json && json.data && json.data.APP_DOMAIN_CDN_IMAGE)
      ? json.data.APP_DOMAIN_CDN_IMAGE
      : def.defaultImgHost;

    var title = stripHtml(movie.name || movie.title || '');
    var originTitle = stripHtml(movie.origin_name || movie.original_name || '');
    var poster = resolveImage(movie.poster_url || movie.thumb_url || '', cdnHost);
    var backdrop = resolveImage(movie.thumb_url || movie.poster_url || '', cdnHost) || poster;
    var description = stripHtml(movie.content || movie.description || '');
    var year = movie.year ? trim(String(movie.year)) : '';
    var time = trim(movie.time || '');
    var quality = trim(movie.quality || 'HD');
    var lang = trim(movie.lang || movie.language || 'Vietsub');
    var epCurrent = trim(movie.episode_current || movie.current_episode || '');
    var epTotal = trim(movie.episode_total || movie.total_episodes || '');
    var categories = joinNames(movie.category);
    var countries = joinNames(movie.country);

    var rawServers = [];
    if (json && Object.prototype.toString.call(json.episodes) === '[object Array]') {
      rawServers = json.episodes;
    } else if (Object.prototype.toString.call(movie.episodes) === '[object Array]') {
      rawServers = movie.episodes;
    }

    var servers = [];
    for (var s = 0; s < rawServers.length; s++) {
      var srv = rawServers[s];
      if (!srv) continue;
      var sName = stripHtml(srv.server_name || ('Server #' + (s + 1)));
      var rawList = srv.server_data || srv.items || [];
      if (Object.prototype.toString.call(rawList) !== '[object Array]') continue;

      var episodes = [];
      for (var e = 0; e < rawList.length; e++) {
        var ep = rawList[e];
        if (!ep) continue;
        var m3u8 = trim(ep.link_m3u8 || ep.m3u8 || '');
        var embed = trim(ep.link_embed || ep.embed || '');
        if (!m3u8 && !embed) continue;
        var epName = stripHtml(ep.name || String(e + 1));
        episodes.push({
          index: episodes.length,
          name: epName,
          slug: trim(ep.slug || ('tap-' + (episodes.length + 1))),
          m3u8: m3u8,
          embed: embed
        });
      }

      if (episodes.length) {
        servers.push({
          name: sName,
          episodes: episodes
        });
      }
    }

    var maxEpLen = 0;
    for (var sm = 0; sm < servers.length; sm++) {
      if (servers[sm].episodes.length > maxEpLen) {
        maxEpLen = servers[sm].episodes.length;
      }
    }
    var movieType = trim(movie.type || '');
    var epCount = maxEpLen || parseEpisodeCount(epCurrent, epTotal, movieType);

    return {
      slug: trim(movie.slug || ''),
      title: title,
      originTitle: originTitle,
      poster: poster,
      backdrop: backdrop,
      description: description,
      year: year,
      time: time,
      quality: quality,
      lang: lang,
      type: movieType,
      epCurrent: epCurrent,
      epTotal: epTotal,
      episodeCount: epCount,
      categories: categories,
      countries: countries,
      providerId: providerId,
      servers: servers
    };
  }

  return {
    getProviderDef: getProviderDef,
    parseList: parseList,
    parseDetail: parseDetail,
    stripHtml: stripHtml
  };
})();
