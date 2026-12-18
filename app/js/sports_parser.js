/*
 * AnimeTV v2.4.0 - Sports Data Normalizer (Pure ES5, no DOM / no XHR)
 * Normalizes Keovip live/all/fixture payloads into the internal Match / streams contract.
 * Timezone rule: all kickoff display times are GMT+7 (UTC getters after +7h offset).
 */

var WGT_SPORTS_PARSER = (function () {
  var GMT7_OFFSET_MS = 7 * 60 * 60 * 1000;

  function nowMs() {
    return (typeof Date !== 'undefined' && Date.now) ? Date.now() : 0;
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function trimStr(v) {
    return String(v === null || typeof v === 'undefined' ? '' : v).replace(/^\s+|\s+$/g, '');
  }

  function isArray(v) {
    return Object.prototype.toString.call(v) === '[object Array]';
  }

  function getLeagueDef(leagueId) {
    var leagues = (WGT_CONFIG && WGT_CONFIG.sports && WGT_CONFIG.sports.leagues) || [];
    for (var i = 0; i < leagues.length; i++) {
      if (leagues[i].id === leagueId) return leagues[i];
    }
    return null;
  }

  function leagueDisplayName(leagueId) {
    var def = getLeagueDef(leagueId);
    if (def && def.name) return def.name;
    if (leagueId === 'epl') return 'Ngoại hạng Anh';
    if (leagueId === 'laliga') return 'La Liga';
    return '';
  }

  function leagueIdForRawLeague(rawLeague) {
    if (!rawLeague || typeof rawLeague !== 'object') return '';
    var title = trimStr(rawLeague.title || rawLeague.name || '');
    var code = trimStr(rawLeague.code || '');
    var id = trimStr(rawLeague.id || '');
    var leagues = (WGT_CONFIG && WGT_CONFIG.sports && WGT_CONFIG.sports.leagues) || [];
    for (var i = 0; i < leagues.length; i++) {
      var def = leagues[i];
      var aliases = def.aliases || [];
      var rawIds = def.rawIds || [];
      if (title && aliases.indexOf(title) !== -1) return def.id;
      if (code && aliases.indexOf(code) !== -1) return def.id;
      if (id && rawIds.indexOf(id) !== -1) return def.id;
    }
    // Case-insensitive fallback for aliases
    var titleLow = title.toLowerCase();
    var codeLow = code.toLowerCase();
    for (var j = 0; j < leagues.length; j++) {
      var d2 = leagues[j];
      var al = d2.aliases || [];
      for (var a = 0; a < al.length; a++) {
        var aliasLow = String(al[a]).toLowerCase();
        if (titleLow && titleLow === aliasLow) return d2.id;
        if (codeLow && codeLow === aliasLow) return d2.id;
      }
    }
    return '';
  }

  function shortName(name) {
    var clean = String(name || '').replace(/[^A-Za-z0-9]/g, '');
    if (!clean) return '?';
    var s = clean.slice(0, 3).toUpperCase();
    return s;
  }

  function formatKickoff(ms) {
    var t = Number(ms);
    if (!isFinite(t) || t <= 0) return { time: '--:--', date: '--/--' };
    var d = new Date(t + GMT7_OFFSET_MS);
    return {
      time: pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()),
      date: pad2(d.getUTCDate()) + '/' + pad2(d.getUTCMonth() + 1)
    };
  }

  function dayKeyGmt7(ms) {
    var t = Number(ms);
    if (!isFinite(t) || t <= 0) return '';
    var d = new Date(t + GMT7_OFFSET_MS);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function isSameGmt7Day(ms, nowMs) {
    var a = dayKeyGmt7(ms);
    if (!a) return false;
    var b = dayKeyGmt7(nowMs);
    if (!b) return false;
    return a === b;
  }

  function normalizeStatus(rawStatus, now, startTimeMs) {
    var raw = trimStr(rawStatus);
    var up = raw.toUpperCase();
    if (up === 'NS' || up === 'SCHEDULED' || up === 'NOT_STARTED') return 'scheduled';
    if (up === '1H' || up === '2H' || up === 'LIVE' || up === 'HT_LIVE') return 'live';
    if (up === 'HT' || up === 'HALFTIME') return 'halftime';
    if (up === 'FT' || up === 'FINISHED' || up === 'AET' || up === 'PEN') return 'finished';
    if (up === 'PEND' || up === 'POSTP' || up === 'POSTPONED' || up === 'CANC' || up === 'DELAY') return 'postponed';

    var low = raw.toLowerCase();
    if (low) {
      if (low.indexOf('ch\u01b0a b\u1eaft \u0111\u1ea7u') !== -1 || low.indexOf('s\u1eafp') !== -1) return 'scheduled';
      if (low.indexOf('ngh\u1ec9') !== -1 || low.indexOf('halftime') !== -1) return 'halftime';
      if (low.indexOf('\u0111ang di\u1ec5n ra') !== -1 || low.indexOf('live') !== -1 || low.indexOf('hi\u1ec7p') !== -1) return 'live';
      if (low.indexOf('k\u1ebft th\u00fac') !== -1 || low.indexOf('finished') !== -1) return 'finished';
      if (low.indexOf('ho\u00e3n') !== -1 || low.indexOf('postponed') !== -1) return 'postponed';
    }

    // Fallback by clock only when raw status is empty/unknown
    var n = Number(now);
    var st = Number(startTimeMs);
    if (!isFinite(n) || n <= 0 || !isFinite(st) || st <= 0) return 'scheduled';
    if (n < st) return 'scheduled';
    if (n <= st + 150 * 60000) return 'live';
    return 'finished';
  }

  function formatStatus(match, now) {
    if (!match || typeof match !== 'object') return '--:--';
    var status = match.status || 'scheduled';
    if (status === 'live') {
      if (typeof match.minute === 'number' && !isNaN(match.minute)) {
        return 'LIVE ' + match.minute + "'";
      }
      return 'LIVE';
    }
    if (status === 'halftime') return 'HT';
    if (status === 'finished') return 'FT';
    if (status === 'postponed') return 'Ho\u00e3n';
    var k = formatKickoff(match.startTimeMs);
    return k.time;
  }

  function extractResponse(raw) {
    if (!raw) return null;
    if (isArray(raw)) return raw;
    if (typeof raw !== 'object') return null;
    if (isArray(raw.response)) return raw.response;
    if (isArray(raw.items)) return raw.items;
    return null;
  }

  function normalizeScore(rawItem, status) {
    if (status !== 'live' && status !== 'halftime' && status !== 'finished') return null;
    var sc = rawItem && rawItem.score;
    if (!sc || typeof sc !== 'object') return null;
    var ft = sc.fulltime;
    if (!ft || typeof ft !== 'object') return null;
    var h = Number(ft.home);
    var a = Number(ft.away);
    if (!isFinite(h) || !isFinite(a)) return null;
    return { home: h, away: a };
  }

  function normalizeMinute(rawItem, status) {
    if (status === 'halftime') return 45;
    if (status !== 'live') return null;
    var lt = rawItem ? rawItem.live_time : null;
    var m = Number(lt);
    if (isFinite(m) && m > 0) return Math.floor(m);
    return null;
  }

  function buildMatch(rawItem, sourceId, leagueIdOverride, existing) {
    if (!rawItem || typeof rawItem !== 'object') return null;
    var teams = rawItem.teams;
    var homeRaw = teams && teams.home;
    var awayRaw = teams && teams.away;
    var homeName = trimStr(homeRaw && homeRaw.name);
    var awayName = trimStr(awayRaw && awayRaw.name);
    var rawId = trimStr(rawItem.id || (rawItem.fi !== undefined ? rawItem.fi : ''));
    if (existing) {
      if (!rawId && existing.id) rawId = String(existing.id).replace(/^stt_[^_]+_/, '');
      if (!homeName && existing.home) homeName = existing.home.name;
      if (!awayName && existing.away) awayName = existing.away.name;
    }
    if (!rawId || !homeName || !awayName) return null;

    var rawLeague = rawItem.league || null;
    var leagueId = leagueIdOverride || leagueIdForRawLeague(rawLeague);
    if (!leagueId) {
      if (existing && existing.leagueId) leagueId = existing.leagueId;
      else leagueId = leagueIdForRawLeague(rawLeague);
    }
    var sid = sourceId || (existing && existing.sourceId) || 'keovip';
    var startSec = Number(rawItem.time_start);
    var startMs = existing && existing.startTimeMs ? existing.startTimeMs : 0;
    if (isFinite(startSec) && startSec > 0) startMs = startSec * 1000;
    else if (!startMs && rawItem.date && rawItem.time) {
      // No verified parsing of dd-mm-yyyy needed for measured payloads; keep 0 when missing
      startMs = 0;
    }

    var rawStatus = rawItem.status_code;
    if (!rawStatus && typeof rawItem.is_live === 'boolean' && rawItem.is_live) rawStatus = 'LIVE';
    var status;
    if (trimStr(rawStatus)) {
      status = normalizeStatus(rawStatus, 0, 0);
    } else if (existing && existing.status && !rawItem.status_code) {
      status = existing.status;
    } else {
      status = normalizeStatus(rawItem.status || rawStatus, nowMs(), startMs);
    }
    // is_live true always promotes to live unless explicitly ended
    if (rawItem.is_live === true && status !== 'finished' && status !== 'postponed') {
      status = 'live';
    }

    var logoHome = trimStr(homeRaw && homeRaw.logo) || (existing && existing.home ? existing.home.logo : '');
    var logoAway = trimStr(awayRaw && awayRaw.logo) || (existing && existing.away ? existing.away.logo : '');

    return {
      id: 'stt_' + sid + '_' + rawId,
      sourceId: sid,
      leagueId: leagueId,
      leagueName: leagueDisplayName(leagueId),
      home: { name: homeName, short: shortName(homeName), logo: logoHome },
      away: { name: awayName, short: shortName(awayName), logo: logoAway },
      startTimeMs: startMs,
      status: status,
      minute: normalizeMinute(rawItem, status),
      score: normalizeScore(rawItem, status),
      streams: []
    };
  }

  function parseMatchList(raw, sourceId, leagueId) {
    var items = [];
    var resp = extractResponse(raw);
    var updatedAt = nowMs();
    if (!resp) return { leagueId: leagueId || '', updatedAt: updatedAt, items: items };

    var seen = {};
    for (var i = 0; i < resp.length; i++) {
      var r = resp[i];
      if (!r || typeof r !== 'object') continue;
      if (r.type && String(r.type).toLowerCase() !== 'football') continue;
      if (leagueId) {
        var lid = leagueIdForRawLeague(r.league);
        if (lid && lid !== leagueId) continue;
        if (!lid && r.league) continue;
      }
      var m = buildMatch(r, sourceId, leagueId && r.league ? leagueId : '', null);
      if (!m) continue;
      if (seen[m.id]) continue;
      seen[m.id] = true;
      items.push(m);
    }
    items.sort(function (a, b) {
      var d = (a.startTimeMs || 0) - (b.startTimeMs || 0);
      if (d !== 0) return d;
      return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
    });
    return { leagueId: leagueId || '', updatedAt: updatedAt, items: items };
  }

  function streamFormat(url) {
    var u = String(url || '').toLowerCase();
    if (u.indexOf('.m3u8') !== -1) return 'hls';
    if (u.indexOf('.flv') !== -1) return 'flv';
    return 'other';
  }

  function streamQuality(blv, url) {
    var u = String(url || '').toLowerCase();
    if (u.indexOf('_hd') !== -1 || u.indexOf('@720p') !== -1 || trimStr(blv && blv.link_stream_hd)) return 'HD';
    return 'SD';
  }

  function parseMatchDetail(raw, sourceId, match) {
    var resp = null;
    if (raw && typeof raw === 'object') {
      resp = (raw.response && typeof raw.response === 'object') ? raw.response : raw;
    }
    var base = buildMatch(resp, sourceId, '', match) || (match ? buildMatch({
      id: String(match.id || '').replace(/^stt_[^_]+_/, ''),
      teams: { home: match.home, away: match.away },
      time_start: match.startTimeMs ? match.startTimeMs / 1000 : 0,
      status_code: match.status,
      is_live: match.status === 'live'
    }, sourceId || match.sourceId, match.leagueId, match) : null);
    if (!base) return null;

    // Preserve list data when detail omits it
    if (match) {
      if (!base.startTimeMs && match.startTimeMs) base.startTimeMs = match.startTimeMs;
      if ((!resp || !resp.status_code) && match.status && !(resp && resp.is_live === true)) {
        base.status = match.status;
        base.minute = match.minute;
        base.score = match.score;
      }
      if (resp && !resp.teams) {
        base.home = match.home;
        base.away = match.away;
      }
    }

    var blv = (resp && isArray(resp.blv)) ? resp.blv : [];
    var streams = [];
    var seenUrls = {};
    for (var i = 0; i < blv.length; i++) {
      var b = blv[i];
      if (!b || typeof b !== 'object') continue;
      var url = trimStr(b.pc_stream_url) || trimStr(b.mobile_stream_url) || trimStr(b.link_stream_hd) || trimStr(b.link_stream_sd);
      if (!url) continue;
      var fmt = streamFormat(url);
      if (fmt !== 'hls') continue;
      if (seenUrls[url]) continue;
      seenUrls[url] = true;
      var key = trimStr(b.blv_key);
      var streamId = 'blv-' + key.replace(/^blv-/, '');
      if (streamId === 'blv-') streamId = 'blv-' + streams.length;
      var label = trimStr(b.blv_name) || key || ('BLV ' + (streams.length + 1));
      streams.push({
        id: streamId,
        label: label,
        url: url,
        format: fmt,
        quality: streamQuality(b, url),
        isVi: true
      });
    }
    streams.sort(function (a, b) {
      var viDiff = (b.isVi ? 1 : 0) - (a.isVi ? 1 : 0);
      if (viDiff !== 0) return viDiff;
      if (a.label < b.label) return -1;
      if (a.label > b.label) return 1;
      return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
    });
    base.streams = streams;
    return base;
  }

  function toPlayerDetail(detail, streamIdx) {
    var d = detail || {};
    var streams = isArray(d.streams) ? d.streams : [];
    var idx = Number(streamIdx);
    if (!isFinite(idx) || idx < 0) idx = 0;
    if (idx >= streams.length) idx = streams.length ? streams.length - 1 : 0;
    var servers = [];
    for (var i = 0; i < streams.length; i++) {
      var s = streams[i];
      servers.push({
        name: s.label,
        episodes: [{ name: 'TR\u1ef0C TI\u1ebeP', m3u8: s.url, live: true }]
      });
    }
    var homeName = d.home && d.home.name ? d.home.name : 'Đội nhà';
    var awayName = d.away && d.away.name ? d.away.name : 'Đội khách';
    return {
      live: true,
      slug: d.id || 'sports',
      providerId: 'sports',
      title: homeName + ' vs ' + awayName,
      lang: 'Tr\u1ef1c ti\u1ebfp',
      servers: servers,
      preferredServerIdx: idx
    };
  }

  return {
    formatKickoff: formatKickoff,
    dayKeyGmt7: dayKeyGmt7,
    isSameGmt7Day: isSameGmt7Day,
    normalizeStatus: normalizeStatus,
    formatStatus: formatStatus,
    parseMatchList: parseMatchList,
    parseMatchDetail: parseMatchDetail,
    toPlayerDetail: toPlayerDetail,
    shortName: shortName,
    leagueDisplayName: leagueDisplayName
  };
})();
