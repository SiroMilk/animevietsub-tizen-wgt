/*
 * AnimeTV v2.5.0 - Sports Data Normalizer v2 (Pure ES5, no DOM / no XHR)
 * Normalizes Keovip live/all/fixture payloads (multi-sport, multi-league),
 * Socolive JSONP rooms, ScoreBat highlights and VTV Go sports VOD.
 * Timezone rule: all kickoff display times and day keys are GMT+7.
 */

var WGT_SPORTS_PARSER = (function () {
  var GMT7_OFFSET_MS = 7 * 60 * 60 * 1000;
  var DAY_MS = 24 * 60 * 60 * 1000;

  var DEFAULT_SPORTS = {
    football: 'B\u00f3ng \u0111\u00e1',
    basketball: 'B\u00f3ng r\u1ed5',
    tennis: 'Tennis',
    volleyball: 'B\u00f3ng chuy\u1ec1n',
    fighting: 'V\u00f5 thu\u1eadt',
    amfootball: 'B\u00f3ng b\u1ea7u d\u1ee5c',
    hockey: 'Kh\u00fac c\u00f4n c\u1ea7u',
    other: 'Kh\u00e1c'
  };

  var DEFAULT_LEAGUES = [
    { id: 'epl', name: 'Ngo\u1ea1i h\u1ea1ng Anh', aliases: ['Ngo\u1ea1i h\u1ea1ng Anh', 'Premier League', 'ENG PR'], rawIds: ['97'] },
    { id: 'laliga', name: 'La Liga', aliases: ['La Liga', 'LaLiga', 'SPA D1'], rawIds: ['140'] },
    { id: 'serie-a', name: 'Serie A', aliases: ['Seria A', 'Serie A', 'ITA D1'] },
    { id: 'bundesliga', name: 'Bundesliga', aliases: ['Bundesliga', 'GER D1'] },
    { id: 'v-league', name: 'V-League', aliases: ['V-League', 'VIE D1'] },
    { id: 'uefa-conference-league', name: 'Europa Conference League', aliases: ['Europa Conference League', 'UEFA ECL'] },
    { id: 'nba', name: 'NBA', aliases: ['National Basketball Association', 'NBA'] },
    { id: 'cba', name: 'CBA', aliases: ['Chinese Basketball Association', 'CBA'] },
    { id: 'euroleague', name: 'EuroLeague', aliases: ['EuroLeague'] },
    { id: 'nfl', name: 'NFL', aliases: ['NFL'] },
    { id: 'nhl', name: 'NHL', aliases: ['NHL', 'NHL - Tour Du \u0110\u1ea5u \u0110\u1ee9c'] }
  ];

  var ACCENT_MAP = {
    '\u00e0': 'a', '\u00e1': 'a', '\u1ea1': 'a', '\u1ea3': 'a', '\u00e3': 'a',
    '\u00e2': 'a', '\u1ea7': 'a', '\u1ea5': 'a', '\u1ead': 'a', '\u1ea9': 'a', '\u1eab': 'a',
    '\u0103': 'a', '\u1eb1': 'a', '\u1eaf': 'a', '\u1eb7': 'a', '\u1eb3': 'a', '\u1eb5': 'a',
    '\u00e8': 'e', '\u00e9': 'e', '\u1eb9': 'e', '\u1ebb': 'e', '\u1ebd': 'e',
    '\u00ea': 'e', '\u1ec1': 'e', '\u1ebf': 'e', '\u1ec7': 'e', '\u1ec3': 'e', '\u1ec5': 'e',
    '\u00ec': 'i', '\u00ed': 'i', '\u1ecb': 'i', '\u1ec9': 'i', '\u0129': 'i',
    '\u00f2': 'o', '\u00f3': 'o', '\u1ecd': 'o', '\u1ecf': 'o', '\u00f5': 'o',
    '\u00f4': 'o', '\u1ed3': 'o', '\u1ed1': 'o', '\u1ed9': 'o', '\u1ed5': 'o', '\u1ed7': 'o',
    '\u01a1': 'o', '\u1edd': 'o', '\u1edb': 'o', '\u1ee3': 'o', '\u1edf': 'o', '\u1ee1': 'o',
    '\u00f9': 'u', '\u00fa': 'u', '\u1ee5': 'u', '\u1ee7': 'u', '\u0169': 'u',
    '\u01b0': 'u', '\u1eeb': 'u', '\u1ee9': 'u', '\u1ef1': 'u', '\u1eed': 'u', '\u1eef': 'u',
    '\u1ef3': 'y', '\u00fd': 'y', '\u1ef5': 'y', '\u1ef7': 'y', '\u1ef9': 'y',
    '\u0111': 'd'
  };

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

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function stripAccents(s) {
    var low = trimStr(s).toLowerCase();
    var out = '';
    for (var i = 0; i < low.length; i++) {
      var ch = low.charAt(i);
      out += Object.prototype.hasOwnProperty.call(ACCENT_MAP, ch) ? ACCENT_MAP[ch] : ch;
    }
    return out;
  }

  function safeHttpUrl(url) {
    var u = trimStr(url);
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) return '';
    return u;
  }

  function sportsCfg() {
    return (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG && WGT_CONFIG.sports) || {};
  }

  function sportMap() {
    var m = sportsCfg().sports;
    return (m && typeof m === 'object') ? m : DEFAULT_SPORTS;
  }

  function allLeagueDefs() {
    var cfg = sportsCfg();
    var out = [];
    var seen = {};
    var lists = [cfg.showcaseLeagues || [], cfg.leagues || [], DEFAULT_LEAGUES];
    for (var l = 0; l < lists.length; l++) {
      for (var i = 0; i < lists[l].length; i++) {
        var def = lists[l][i];
        if (!def || !def.id || seen[def.id]) continue;
        seen[def.id] = true;
        out.push(def);
      }
    }
    return out;
  }

  function getLeagueDef(leagueId) {
    var defs = allLeagueDefs();
    for (var i = 0; i < defs.length; i++) {
      if (defs[i].id === leagueId) return defs[i];
    }
    return null;
  }

  function titleCaseSlug(slug) {
    var s = trimStr(slug);
    if (!s) return '';
    var parts = s.split('-');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      out.push(parts[i].charAt(0).toUpperCase() + parts[i].slice(1));
    }
    return out.join(' ');
  }

  function leagueDisplayName(leagueId, rawLeague) {
    var def = getLeagueDef(leagueId);
    if (def && def.name) return def.name;
    if (leagueId === 'epl') return 'Ngo\u1ea1i h\u1ea1ng Anh';
    if (leagueId === 'laliga') return 'La Liga';
    if (rawLeague && typeof rawLeague === 'object') {
      var rt = trimStr(rawLeague.title || rawLeague.name || '');
      if (rt) return rt;
    }
    return titleCaseSlug(leagueId);
  }

  function slugifyLeague(title, code) {
    var src = trimStr(title) || trimStr(code) || 'other';
    var ascii = stripAccents(src).toLowerCase()
      .replace(/&/g, ' va ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return ascii || 'other';
  }

  function leagueIdForRawLeague(rawLeague) {
    if (!rawLeague || typeof rawLeague !== 'object') return '';
    var title = trimStr(rawLeague.title || rawLeague.name || '');
    var code = trimStr(rawLeague.code || '');
    var id = trimStr(rawLeague.id || '');
    if (!title && !code && !id) return '';
    var defs = allLeagueDefs();
    for (var i = 0; i < defs.length; i++) {
      var def = defs[i];
      var aliases = def.aliases || [];
      var rawIds = def.rawIds || [];
      if (title && aliases.indexOf(title) !== -1) return def.id;
      if (code && aliases.indexOf(code) !== -1) return def.id;
      if (id && rawIds.indexOf(id) !== -1) return def.id;
    }
    var titleLow = title.toLowerCase();
    var codeLow = code.toLowerCase();
    for (var j = 0; j < defs.length; j++) {
      var d2 = defs[j];
      var al = d2.aliases || [];
      for (var a = 0; a < al.length; a++) {
        var aliasLow = String(al[a]).toLowerCase();
        if (titleLow && titleLow === aliasLow) return d2.id;
        if (codeLow && codeLow === aliasLow) return d2.id;
      }
    }
    return slugifyLeague(title, code);
  }

  function sportLabel(sport) {
    var m = sportMap();
    if (sport && m[sport]) return m[sport];
    if (sport && DEFAULT_SPORTS[sport]) return DEFAULT_SPORTS[sport];
    return DEFAULT_SPORTS.other;
  }

  function hasAny(str, words) {
    for (var i = 0; i < words.length; i++) {
      if (words[i] && str.indexOf(words[i]) !== -1) return true;
    }
    return false;
  }

  function sportForRaw(raw) {
    var type = raw && raw.type ? trimStr(raw.type).toLowerCase() : '';
    var league = (raw && raw.league && typeof raw.league === 'object') ? raw.league : {};
    var titleRaw = trimStr(league.title || league.name || '');
    var codeRaw = trimStr(league.code || '');
    var title = stripAccents(titleRaw.toLowerCase());
    var code = stripAccents(codeRaw.toLowerCase());
    var combined = (title + ' ' + code).replace(/\s+/g, ' ');

    if (type === 'football' || type === 'soccer') return 'football';
    if (type === 'basketball') return 'basketball';
    if (type === 'bongchuyen' || type === 'volleyball') return 'volleyball';
    if (type === 'vothuat' || type === 'mma' || type === 'boxing' || type === 'fighting' || type === 'kickboxing' || type === 'martialarts') return 'fighting';
    if (type === 'tennis') return 'tennis';
    if (type === 'amfootball' || type === 'americanfootball') return 'amfootball';
    if (type === 'hockey' || type === 'icehockey') return 'hockey';
    if (type === 'rugby') {
      if (hasAny(combined, ['nhl', 'hockey', 'khuc con cau'])) return 'hockey';
      if (hasAny(combined, ['nfl', 'ncaa', 'bong bau duc', 'american football'])) return 'amfootball';
      return 'other';
    }
    if (type === 'esport') {
      if (hasAny(combined, ['nhl', 'hockey', 'khuc con cau'])) return 'hockey';
      if (hasAny(combined, ['tennis', 'atp', 'wta'])) return 'tennis';
      return 'other';
    }
    if (type === 'other') return 'other';

    if (hasAny(combined, ['bong ro', 'basketball', 'nba', 'cba', 'euroleague', 'kbl'])) return 'basketball';
    if (hasAny(combined, ['bong chuyen', 'volleyball', 'sv. league', 'sultanlar'])) return 'volleyball';
    if (hasAny(combined, ['vo thuat', 'mma', 'ufc', 'boxing', 'lion championship', 'pfl', 'rizin', 'one friday', 'rise world', 'mvp dubai'])) return 'fighting';
    if (hasAny(combined, ['tennis', 'atp', 'wta', 'wimbledon'])) return 'tennis';
    if (hasAny(combined, ['nfl', 'ncaa', 'bong bau duc'])) return 'amfootball';
    if (hasAny(combined, ['nhl', 'hockey', 'khuc con cau'])) return 'hockey';
    if (hasAny(combined, ['football', 'bong da', 'premier', 'la liga', 'serie a', 'seria a', 'bundesliga', 'v-league', 'conference league', 'v-league', 'vdqg', 'cup', 'liga'])) return 'football';
    return 'other';
  }

  function shortName(name) {
    var clean = String(name || '').replace(/[^A-Za-z0-9]/g, '');
    if (!clean) return '?';
    return clean.slice(0, 3).toUpperCase();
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

  function isSameGmt7Day(ms, now) {
    var a = dayKeyGmt7(ms);
    if (!a) return false;
    var b = dayKeyGmt7(now);
    if (!b) return false;
    return a === b;
  }

  function dayDiffFromNow(key, now) {
    if (!key) return NaN;
    var parts = key.split('-');
    if (parts.length !== 3) return NaN;
    var keyUtc = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    var todayKey = dayKeyGmt7(now);
    if (!todayKey) return NaN;
    var tp = todayKey.split('-');
    var todayUtc = Date.UTC(Number(tp[0]), Number(tp[1]) - 1, Number(tp[2]));
    return Math.round((keyUtc - todayUtc) / DAY_MS);
  }

  function dayLabel(key, now) {
    var diff = dayDiffFromNow(key, now);
    if (diff === 0) return 'H\u00f4m nay';
    if (diff === -1) return 'H\u00f4m qua';
    if (diff === 1) return 'Ng\u00e0y mai';
    if (diff > 1) return '+' + diff + ' ng\u00e0y';
    if (diff < -1) return diff + ' ng\u00e0y';
    var parts = key.split('-');
    return parts.length === 3 ? (parts[2] + '/' + parts[1]) : key;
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

  function scoreText(score) {
    if (!score || typeof score.home !== 'number' || typeof score.away !== 'number') return '';
    return score.home + ' - ' + score.away;
  }

  function extractResponse(raw) {
    if (!raw) return null;
    if (isArray(raw)) return raw;
    if (typeof raw !== 'object') return null;
    if (isArray(raw.response)) return raw.response;
    if (isArray(raw.items)) return raw.items;
    if (isArray(raw.data)) return raw.data;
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

    var rawLeague = (rawItem.league && typeof rawItem.league === 'object') ? rawItem.league : null;
    var leagueId = leagueIdOverride || leagueIdForRawLeague(rawLeague);
    if (!leagueId && existing && existing.leagueId) leagueId = existing.leagueId;
    if (!leagueId) leagueId = 'other';
    var rawLeagueForName = rawLeague;
    if ((!rawLeagueForName || (!trimStr(rawLeagueForName.title) && !trimStr(rawLeagueForName.name))) && existing && existing.leagueName) {
      rawLeagueForName = { title: existing.leagueName };
    }
    var sid = sourceId || (existing && existing.sourceId) || 'keovip';
    var startSec = Number(rawItem.time_start);
    var startMs = existing && existing.startTimeMs ? existing.startTimeMs : 0;
    if (isFinite(startSec) && startSec > 0) startMs = startSec * 1000;
    else if (!startMs && rawItem.date && rawItem.time) startMs = 0;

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
    if (rawItem.is_live === true && status !== 'finished' && status !== 'postponed') {
      status = 'live';
    }

    var logoHome = trimStr(homeRaw && homeRaw.logo) || (existing && existing.home ? existing.home.logo : '');
    var logoAway = trimStr(awayRaw && awayRaw.logo) || (existing && existing.away ? existing.away.logo : '');

    var sport;
    if (trimStr(rawItem.type)) sport = sportForRaw(rawItem);
    else if (existing && existing.sport) sport = existing.sport;
    else sport = sportForRaw({ type: '', league: rawLeague });

    return {
      id: 'stt_' + sid + '_' + rawId,
      sourceId: sid,
      sport: sport,
      sportLabel: sportLabel(sport),
      leagueId: leagueId,
      leagueCode: trimStr(rawLeague && rawLeague.code) || (existing && existing.leagueCode) || '',
      leagueName: leagueDisplayName(leagueId, rawLeagueForName),
      round: trimStr(rawItem.round || rawItem.round_name || (existing && existing.round) || ''),
      home: { name: homeName, short: shortName(homeName), logo: logoHome },
      away: { name: awayName, short: shortName(awayName), logo: logoAway },
      startTimeMs: startMs,
      status: status,
      minute: normalizeMinute(rawItem, status),
      score: normalizeScore(rawItem, status),
      streams: (existing && isArray(existing.streams)) ? existing.streams.slice(0) : []
    };
  }

  function mergeDuplicate(a, b) {
    if (!a || !b) return a || b;
    var order = { scheduled: 0, postponed: 0, live: 1, halftime: 1, finished: 2 };
    var ao = order[a.status] || 0;
    var bo = order[b.status] || 0;
    if (bo > ao || (bo === ao && !a.score && b.score)) {
      a.status = b.status;
      a.minute = b.minute;
      a.score = b.score;
    } else if (b.score && !a.score) {
      a.score = b.score;
    }
    if (b.minute !== null && b.minute !== undefined && a.minute === null) a.minute = b.minute;
    if (!a.startTimeMs && b.startTimeMs) a.startTimeMs = b.startTimeMs;
    if (b.streams && b.streams.length) {
      var have = {};
      for (var i = 0; i < a.streams.length; i++) have[a.streams[i].url || a.streams[i].id] = true;
      for (var j = 0; j < b.streams.length; j++) {
        var key = b.streams[j].url || b.streams[j].id;
        if (!have[key]) {
          have[key] = true;
          a.streams.push(b.streams[j]);
        }
      }
    }
    return a;
  }

  function sortMatches(items) {
    items.sort(function (a, b) {
      var d = (a.startTimeMs || 0) - (b.startTimeMs || 0);
      if (d !== 0) return d;
      return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
    });
    return items;
  }

  function buildSportsMeta(items, nowMsVal) {
    var list = isArray(items) ? items : [];
    var now = isFiniteNumber(nowMsVal) && nowMsVal > 0 ? nowMsVal : nowMs();
    var orderCfg = sportsCfg().sports || DEFAULT_SPORTS;
    var sportOrder = [];
    for (var sk in orderCfg) {
      if (Object.prototype.hasOwnProperty.call(orderCfg, sk)) sportOrder.push(sk);
    }
    var sportCounts = {};
    var leagueMap = {};
    var leagueList = [];
    var dayMap = {};
    var i;
    for (i = 0; i < list.length; i++) {
      var m = list[i];
      if (!m) continue;
      var sp = m.sport || 'other';
      if (!Object.prototype.hasOwnProperty.call(orderCfg, sp)) sp = 'other';
      sportCounts[sp] = (sportCounts[sp] || 0) + 1;
      var lid = m.leagueId || 'other';
      if (!leagueMap[lid]) {
        leagueMap[lid] = {
          id: lid,
          name: m.leagueName || leagueDisplayName(lid, null),
          sport: sp,
          count: 0
        };
        leagueList.push(leagueMap[lid]);
      }
      leagueMap[lid].count++;
      var stMs = Number(m.startTimeMs);
      if (!isFinite(stMs) || stMs <= 0) {
        if (m.status === 'live' || m.status === 'halftime') stMs = now;
      }
      var dk = dayKeyGmt7(stMs);
      if (dk) dayMap[dk] = (dayMap[dk] || 0) + 1;
    }
    var sports = [];
    for (i = 0; i < sportOrder.length; i++) {
      var sid = sportOrder[i];
      if (sportCounts[sid]) {
        sports.push({ id: sid, label: sportLabel(sid), count: sportCounts[sid] });
      }
    }
    leagueList.sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    var maxLeagues = Number(sportsCfg().maxLeagues);
    if (isFinite(maxLeagues) && maxLeagues > 0 && leagueList.length > maxLeagues) {
      leagueList = leagueList.slice(0, maxLeagues);
    }
    var dayKeys = [];
    for (var dk2 in dayMap) {
      if (Object.prototype.hasOwnProperty.call(dayMap, dk2)) dayKeys.push(dk2);
    }
    dayKeys.sort();
    var days = [];
    for (i = 0; i < dayKeys.length; i++) {
      var key = dayKeys[i];
      days.push({
        key: key,
        label: dayLabel(key, now),
        date: key.slice(8, 10) + '/' + key.slice(5, 7),
        count: dayMap[key]
      });
    }
    return {
      leagues: leagueList,
      sports: sports,
      days: days
    };
  }

  function parseSchedule(raw, sourceId, opts) {
    var options = opts || {};
    var filterLeague = trimStr(options.leagueId || '');
    var filterSport = trimStr(options.sport || '');
    var items = [];
    var resp = extractResponse(raw);
    var updatedAt = nowMs();
    if (!resp) {
      var emptyMeta = buildSportsMeta([], options.nowMs || updatedAt);
      return {
        leagueId: filterLeague,
        sourceId: sourceId || '',
        items: items,
        leagues: emptyMeta.leagues,
        sports: emptyMeta.sports,
        days: emptyMeta.days,
        updatedAt: updatedAt,
        fetchedAt: updatedAt,
        count: 0
      };
    }
    var seen = {};
    var sid = sourceId || 'keovip';
    for (var i = 0; i < resp.length; i++) {
      var r = resp[i];
      if (!r || typeof r !== 'object') continue;
      var m = buildMatch(r, sid, '', null);
      if (!m) continue;
      if (filterLeague && m.leagueId !== filterLeague) continue;
      if (filterSport && m.sport !== filterSport) continue;
      if (seen[m.id]) {
        mergeDuplicate(seen[m.id], m);
        continue;
      }
      seen[m.id] = m;
      items.push(m);
    }
    sortMatches(items);
    var meta = buildSportsMeta(items, options.nowMs || updatedAt);
    return {
      leagueId: filterLeague,
      sourceId: sid,
      items: items,
      leagues: meta.leagues,
      sports: meta.sports,
      days: meta.days,
      updatedAt: updatedAt,
      fetchedAt: updatedAt,
      count: items.length
    };
  }

  function parseMatchList(raw, sourceId, leagueId) {
    var lid = trimStr(leagueId || '');
    var parsed = parseSchedule(raw, sourceId, { leagueId: lid });
    return {
      leagueId: lid,
      updatedAt: parsed.updatedAt,
      items: parsed.items
    };
  }

  function streamFormat(url) {
    var u = String(url || '').toLowerCase();
    if (u.indexOf('.m3u8') !== -1) return 'hls';
    if (u.indexOf('.flv') !== -1) return 'flv';
    return 'other';
  }

  function streamQuality(blv, url) {
    var u = String(url || '').toLowerCase();
    if (u.indexOf('1080') !== -1 || u.indexOf('fhd') !== -1) return 'FHD';
    if (u.indexOf('720') !== -1 || u.indexOf('_hd') !== -1 || u.indexOf('@hd') !== -1 || trimStr(blv && blv.link_stream_hd)) return 'HD';
    return 'SD';
  }

  function parseMatchDetail(raw, sourceId, match) {
    var resp = null;
    if (raw && typeof raw === 'object') {
      resp = (raw.response && typeof raw.response === 'object') ? raw.response : raw;
    }
    var base = resp ? buildMatch(resp, sourceId, '', match) : null;
    if (!base && match) {
      base = buildMatch({
        id: String(match.id || '').replace(/^stt_[^_]+_/, ''),
        teams: { home: match.home, away: match.away },
        time_start: match.startTimeMs ? match.startTimeMs / 1000 : 0,
        status_code: match.status,
        is_live: match.status === 'live',
        type: match.sourceId === 'socolive' ? '' : ''
      }, sourceId || match.sourceId, '', match);
    }
    if (!base) return null;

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
      if ((!resp || !resp.league) && match.leagueId) {
        base.leagueId = match.leagueId;
        base.leagueName = match.leagueName || base.leagueName;
      }
      if ((!resp || !resp.type) && match.sport) {
        base.sport = match.sport;
        base.sportLabel = sportLabel(base.sport);
      }
    }

    var blv = (resp && isArray(resp.blv)) ? resp.blv : null;
    var streams = [];
    if (blv && blv.length) {
      var seenUrls = {};
      for (var i = 0; i < blv.length; i++) {
        var b = blv[i];
        if (!b || typeof b !== 'object') continue;
        var url = safeHttpUrl(trimStr(b.pc_stream_url) || trimStr(b.mobile_stream_url) || trimStr(b.link_stream_hd) || trimStr(b.link_stream_sd));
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
    } else if (match && isArray(match.streams)) {
      streams = match.streams.slice(0);
    }
    base.streams = streams;
    return base;
  }

  function parseJsonpPayload(input) {
    if (input && typeof input === 'object') return input;
    var text = trimStr(input);
    if (!text) return null;
    if (text.charAt(0) !== '{' && text.charAt(0) !== '[') {
      var m = text.match(/^[A-Za-z_$][A-Za-z0-9_$]*\s*\(([\s\S]*)\)\s*;?\s*$/);
      if (m) text = m[1];
    }
    try {
      return JSON.parse(text);
    } catch (e) {
      return null;
    }
  }

  function collectSocoliveRooms(root) {
    var out = [];
    if (!root) return out;
    if (isArray(root)) return root;
    var candidates = [root.rooms, root.items, root.response];
    for (var c = 0; c < candidates.length; c++) {
      if (isArray(candidates[c])) return candidates[c];
    }
    if (root.data) {
      if (isArray(root.data)) return root.data;
      if (typeof root.data === 'object') {
        if (isArray(root.data.rooms)) return root.data.rooms;
        if (isArray(root.data.items)) return root.data.items;
        for (var k in root.data) {
          if (Object.prototype.hasOwnProperty.call(root.data, k) && isArray(root.data[k])) {
            for (var i = 0; i < root.data[k].length; i++) out.push(root.data[k][i]);
          }
        }
        if (out.length) return out;
      }
    }
    return out;
  }

  function socoliveRawType(prefix) {
    var p = stripAccents(prefix.toLowerCase());
    if (hasAny(p, ['nba', 'cba', 'basketball', 'bong ro', 'euroleague', 'kbl'])) return 'basketball';
    if (hasAny(p, ['bong chuyen', 'volleyball', 'volleyball league'])) return 'bongchuyen';
    if (hasAny(p, ['mma', 'ufc', 'boxing', 'vo thuat'])) return 'vothuat';
    if (hasAny(p, ['tennis', 'atp', 'wta'])) return 'tennis';
    if (hasAny(p, ['nhl', 'hockey'])) return 'esport';
    if (hasAny(p, ['nfl', 'ncaa'])) return 'rugby';
    return 'football';
  }

  function parseSocoliveRooms(input, opts) {
    var options = opts || {};
    var now = isFiniteNumber(options.nowMs) && options.nowMs > 0 ? options.nowMs : nowMs();
    var root = parseJsonpPayload(input);
    var rooms = collectSocoliveRooms(root);
    var items = [];
    var seen = {};
    for (var i = 0; i < rooms.length; i++) {
      var room = rooms[i];
      if (!room || typeof room !== 'object') continue;
      var roomNum = trimStr(room.roomNum !== undefined ? room.roomNum : (room.id !== undefined ? room.id : room.num));
      if (!roomNum || seen[roomNum]) continue;
      seen[roomNum] = true;
      var title = trimStr(room.title || room.name);
      if (!title) continue;
      var colon = title.indexOf(':');
      var prefix = '';
      var teamsPart = title;
      if (colon > 0) {
        prefix = trimStr(title.slice(0, colon));
        teamsPart = trimStr(title.slice(colon + 1));
      }
      var sides = teamsPart.split(/\s+(?:vs\.?|v)\s+|\s+-\s+/i);
      if (sides.length < 2) continue;
      var homeName = trimStr(sides[0]);
      var awayName = trimStr(sides[1]);
      if (!homeName || !awayName) continue;
      var leagueTitle = prefix || 'Socolive';
      var rawType = socoliveRawType(leagueTitle);
      var rawRoom = {
        id: roomNum,
        type: rawType,
        league: { id: roomNum, title: leagueTitle, code: prefix || '' },
        teams: { home: { name: homeName, logo: '' }, away: { name: awayName, logo: '' } },
        time_start: 0,
        status_code: room.liveStatus === 0 ? 'FT' : 'LIVE',
        is_live: room.liveStatus !== 0,
        live_time: 0,
        score: []
      };
      var m = buildMatch(rawRoom, 'socolive', '', null);
      if (!m) continue;
      m.startTimeMs = now;
      m.round = '';
      m.streams = [];
      var st = room.stream && typeof room.stream === 'object' ? room.stream : null;
      if (st) {
        var url = safeHttpUrl(trimStr(st.hdM3u8) || trimStr(st.m3u8));
        if (url) {
          var anchorName = room.anchor && trimStr(room.anchor.nickName) ? ' \u2022 ' + trimStr(room.anchor.nickName) : '';
          m.streams.push({
            id: 'blv-soco-' + roomNum,
            label: 'Socolive' + anchorName,
            url: url,
            format: 'hls',
            quality: streamQuality(null, url),
            isVi: true
          });
        }
      }
      items.push(m);
    }
    sortMatches(items);
    var meta = buildSportsMeta(items, now);
    return {
      sourceId: 'socolive',
      items: items,
      leagues: meta.leagues,
      sports: meta.sports,
      days: meta.days,
      updatedAt: now,
      fetchedAt: now,
      count: items.length
    };
  }

  function highlightLeagueKey(competition) {
    var comp = trimStr(competition);
    if (!comp) return 'other';
    comp = comp.replace(/^[A-Z][A-Z0-9 .&'-]*:\s*/, '');
    return leagueIdForRawLeague({ title: comp, code: '' }) || slugifyLeague(comp);
  }

  function extractEmbedId(embed, videoId) {
    var vid = trimStr(videoId);
    if (vid) return vid;
    var text = String(embed || '');
    var m = text.match(/\/embed\/v\/([A-Za-z0-9_-]+)/i);
    if (m) return m[1];
    var m2 = text.match(/src=['"]([^'"]+)['"]/i);
    if (m2) {
      var m3 = m2[1].match(/\/embed\/v\/([A-Za-z0-9_-]+)/i);
      if (m3) return m3[1];
    }
    return '';
  }

  function parseScorebatHighlights(json, opts) {
    var options = opts || {};
    var cfgHl = sportsCfg().highlights || {};
    var max = Number(options.max || cfgHl.max || 50);
    if (!isFinite(max) || max <= 0) max = 50;
    var list = [];
    if (isArray(json)) list = json;
    else if (json && typeof json === 'object' && isArray(json.response)) list = json.response;
    else if (json && typeof json === 'object' && isArray(json.items)) list = json.items;
    if (!list.length) return [];
    var out = [];
    var seen = {};
    for (var i = 0; i < list.length && out.length < max; i++) {
      var raw = list[i];
      if (!raw || typeof raw !== 'object') continue;
      var videos = isArray(raw.videos) ? raw.videos : [];
      var video = null;
      for (var v = 0; v < videos.length; v++) {
        if (videos[v] && typeof videos[v] === 'object') {
          var vId = extractEmbedId(videos[v].embed, videos[v].id);
          if (vId) {
            video = videos[v];
            break;
          }
        }
      }
      if (!video) continue;
      var vidId = extractEmbedId(video.embed, video.id);
      if (!vidId) continue;
      var hlId = 'sb_' + vidId;
      if (seen[hlId]) continue;
      seen[hlId] = true;
      var embedUrl = 'https://www.scorebat.com/embed/v/' + encodeURIComponent(vidId) + '/';
      var dateIso = trimStr(raw.date);
      var dateMs = Date.parse(dateIso);
      if (!isFinite(dateMs) || dateMs <= 0) dateMs = 0;
      var title = trimStr(raw.title) || trimStr(video.title) || '';
      if (!title) continue;
      out.push({
        id: hlId,
        source: 'scorebat',
        title: title,
        competition: trimStr(raw.competition),
        leagueKey: highlightLeagueKey(raw.competition),
        dateIso: dateIso,
        dateMs: dateMs,
        thumbnail: safeHttpUrl(raw.thumbnail),
        embedUrl: embedUrl
      });
    }
    return out;
  }

  var TEAM_ALIASES = {
    psg: 'paris saint germain',
    parissaintgermain: 'paris saint germain',
    parissaintgermainfc: 'paris saint germain',
    manutd: 'manchester united',
    manchesterutd: 'manchester united',
    manunited: 'manchester united',
    manchesterunited: 'manchester united',
    mancity: 'manchester city',
    manchestercity: 'manchester city',
    spurs: 'tottenham',
    tottenhamhotspur: 'tottenham',
    tottenham: 'tottenham',
    arsenal: 'arsenal',
    liverpool: 'liverpool',
    chelsea: 'chelsea',
    atleticomadrid: 'atletico madrid',
    atletico: 'atletico madrid',
    atleticobilbao: 'athletic bilbao',
    athleticbilbao: 'athletic bilbao',
    athleticclub: 'athletic bilbao',
    celtavigo: 'celta',
    celta: 'celta',
    espanyol: 'espanyol',
    barcelona: 'barcelona',
    barca: 'barcelona',
    realmadrid: 'real madrid',
    real: 'real madrid',
    bayernmunich: 'bayern munich',
    bayernmunchen: 'bayern munich',
    bayern: 'bayern munich',
    koln: 'koln',
    cologne: 'koln',
    leverkusen: 'bayer leverkusen',
    bayerleverkusen: 'bayer leverkusen',
    dortmund: 'borussia dortmund',
    borussiadortmund: 'borussia dortmund',
    inter: 'inter milan',
    intermilan: 'inter milan',
    acmilan: 'milan',
    milan: 'milan',
    juventus: 'juventus',
    juve: 'juventus',
    napoli: 'napoli',
    roma: 'roma',
    asroma: 'roma',
    lazio: 'lazio',
    angers: 'angers'
  };

  var TEAM_STOPWORDS = {
    fc: true, cf: true, afc: true, sc: true, club: true, the: true, de: true,
    do: true, da: true, and: true, vs: true, v: true, football: true, futebol: true,
    sports: true, sport: true, team: true, calcio: true, cd: true, ca: true, ac: true,
    sk: true, bk: true, fk: true, if: true, ik: true, sv: true, vfb: true, vfl: true,
    tsg: true, spvgg: true, olympique: true, ogc: true, osc: true, aj: true, rc: true,
    stade: true, sporting: true, real: false
  };

  function normalizeTeamText(name) {
    var ascii = stripAccents(String(name || '').toLowerCase());
    ascii = ascii.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    if (!ascii) return { norm: '', tokens: [] };
    var words = ascii.split(' ');
    var mapped = [];
    for (var w = 0; w < words.length; w++) {
      var word = words[w];
      if (!word) continue;
      if (word === 'man' && words[w + 1] === 'utd') {
        mapped.push('manchester');
        mapped.push('united');
        w++;
        continue;
      }
      if (word === 'man' && words[w + 1] === 'city') {
        mapped.push('manchester');
        mapped.push('city');
        w++;
        continue;
      }
      if (TEAM_STOPWORDS[word]) continue;
      mapped.push(word);
    }
    var compact = mapped.join('');
    if (TEAM_ALIASES[compact]) {
      mapped = TEAM_ALIASES[compact].split(' ');
    } else if (mapped.length > 1) {
      var joined = mapped.join(' ');
      if (TEAM_ALIASES[joined.replace(/\s+/g, '')]) mapped = TEAM_ALIASES[joined.replace(/\s+/g, '')].split(' ');
    }
    if (!mapped.length) mapped = words;
    // Resolve per-word aliases such as psg inside a longer label.
    var resolved = [];
    for (var i = 0; i < mapped.length; i++) {
      var t = mapped[i];
      if (TEAM_ALIASES[t] && TEAM_ALIASES[t].indexOf(' ') !== -1) {
        var pieces = TEAM_ALIASES[t].split(' ');
        for (var p = 0; p < pieces.length; p++) resolved.push(pieces[p]);
      } else {
        resolved.push(t);
      }
    }
    return { norm: resolved.join(' '), tokens: resolved };
  }

  function sideMatchesTeam(side, team) {
    if (!side || !team || !side.tokens.length || !team.tokens.length) return false;
    if (side.norm === team.norm) return true;
    if (side.norm.length >= 4 && team.norm.length >= 4) {
      if (side.norm.indexOf(team.norm) !== -1 || team.norm.indexOf(side.norm) !== -1) return true;
    }
    var sideSet = {};
    var i;
    for (i = 0; i < side.tokens.length; i++) sideSet[side.tokens[i]] = true;
    var shared = 0;
    for (i = 0; i < team.tokens.length; i++) {
      if (sideSet[team.tokens[i]]) shared++;
    }
    var threshold = Math.min(2, team.tokens.length, side.tokens.length);
    return shared >= threshold;
  }

  function splitHighlightSides(title) {
    var text = trimStr(title);
    if (!text) return null;
    var parts = text.split(/\s+(?:vs\.?|v)\s+|\s+[-\u2013\u2014]\s+/i);
    if (parts.length === 2) return [parts[0], parts[1]];
    if (parts.length > 2) return [parts[0], parts[parts.length - 1]];
    return null;
  }

  function matchHighlightsFor(highlights, homeName, awayName) {
    if (!isArray(highlights)) return [];
    var home = normalizeTeamText(homeName);
    var away = normalizeTeamText(awayName);
    if (!home.tokens.length || !away.tokens.length) return [];
    var out = [];
    for (var i = 0; i < highlights.length; i++) {
      var hl = highlights[i];
      if (!hl || typeof hl !== 'object') continue;
      var title = trimStr(hl.title);
      if (!title) continue;
      var sides = splitHighlightSides(title);
      var matched = false;
      if (sides) {
        var s1 = normalizeTeamText(sides[0]);
        var s2 = normalizeTeamText(sides[1]);
        matched = (sideMatchesTeam(s1, home) && sideMatchesTeam(s2, away)) ||
          (sideMatchesTeam(s1, away) && sideMatchesTeam(s2, home));
      }
      if (!matched) {
        var whole = normalizeTeamText(title);
        if (sideMatchesTeam(whole, home) && sideMatchesTeam(whole, away)) matched = true;
      }
      if (matched) out.push(hl);
    }
    return out;
  }

  function parseVtvgoSportsVod(json, opts) {
    var options = opts || {};
    var list = [];
    if (isArray(json)) list = json;
    else if (json && typeof json === 'object') {
      if (isArray(json.data)) list = json.data;
      else if (json.data && isArray(json.data.items)) list = json.data.items;
      else if (isArray(json.items)) list = json.items;
      else if (json.data && typeof json.data === 'object' && isArray(json.data.data)) list = json.data.data;
    }
    var out = [];
    var seen = {};
    var max = Number(options.max || 60);
    if (!isFinite(max) || max <= 0) max = 60;
    for (var i = 0; i < list.length && out.length < max; i++) {
      var item = list[i];
      if (!item || typeof item !== 'object') continue;
      var rawId = trimStr(item.id);
      if (!rawId || rawId.indexOf('vtv_') === 0) {
        if (rawId.indexOf('vtv_') === 0) rawId = rawId.slice(4);
      }
      if (!rawId) continue;
      var id = 'vtv_' + rawId;
      if (seen[id]) continue;
      var title = trimStr(item.title || item.name);
      if (!title) continue;
      seen[id] = true;
      var plans = [];
      var rawPlans = item.planIDs || item.planIds || item.planids || [];
      if (isArray(rawPlans)) {
        for (var p = 0; p < rawPlans.length; p++) {
          var pl = trimStr(rawPlans[p]);
          if (pl && plans.indexOf(pl) === -1) plans.push(pl);
        }
      }
      var images = item.images && typeof item.images === 'object' ? item.images : {};
      var thumb = safeHttpUrl(images.horizontal || images.horizontalBig || images.first || images.background || item.thumbnail || '');
      var duration = Number(item.durationSecond !== undefined ? item.durationSecond : (item.tech && item.tech.durationSec));
      if (!isFinite(duration) || duration < 0) duration = 0;
      var def = trimStr(item.definition || (item.tech && item.tech.definition) || '').toLowerCase();
      out.push({
        id: id,
        source: 'vtvgo',
        title: title,
        description: trimStr(item.description),
        definition: def,
        durationSec: Math.floor(duration),
        planIds: plans,
        isVip: plans.length > 0,
        requireLogin: !!item.requireLogin,
        thumbnail: thumb,
        availableDate: trimStr(item.availableDate),
        nodeId: trimStr(options.nodeId || '')
      });
    }
    return out;
  }

  function inferRawTypeForSport(sport) {
    if (sport === 'basketball') return 'basketball';
    if (sport === 'volleyball') return 'bongchuyen';
    if (sport === 'fighting') return 'vothuat';
    if (sport === 'tennis') return 'tennis';
    if (sport === 'football') return 'football';
    if (sport === 'amfootball') return 'rugby';
    if (sport === 'hockey') return 'esport';
    return 'other';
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
    var homeName = d.home && d.home.name ? d.home.name : '\u0110\u1ed9i nh\u00e0';
    var awayName = d.away && d.away.name ? d.away.name : '\u0110\u1ed9i kh\u00e1ch';
    var minuteVal = (typeof d.minute === 'number' && !isNaN(d.minute)) ? d.minute : null;
    return {
      live: true,
      slug: d.id || 'sports',
      providerId: 'sports',
      title: homeName + ' vs ' + awayName,
      lang: 'Tr\u1ef1c ti\u1ebfp',
      servers: servers,
      preferredServerIdx: idx,
      liveMeta: {
        scoreText: scoreText(d.score),
        minute: minuteVal,
        round: trimStr(d.round),
        sportLabel: d.sportLabel || sportLabel(d.sport),
        leagueName: trimStr(d.leagueName),
        matchId: d.id || '',
        onRefreshStream: null
      }
    };
  }

  return {
    formatKickoff: formatKickoff,
    dayKeyGmt7: dayKeyGmt7,
    isSameGmt7Day: isSameGmt7Day,
    dayLabel: dayLabel,
    normalizeStatus: normalizeStatus,
    formatStatus: formatStatus,
    parseMatchList: parseMatchList,
    parseSchedule: parseSchedule,
    parseMatchDetail: parseMatchDetail,
    parseSocoliveRooms: parseSocoliveRooms,
    parseScorebatHighlights: parseScorebatHighlights,
    parseVtvgoSportsVod: parseVtvgoSportsVod,
    matchHighlightsFor: matchHighlightsFor,
    buildSportsMeta: buildSportsMeta,
    toPlayerDetail: toPlayerDetail,
    shortName: shortName,
    leagueDisplayName: leagueDisplayName,
    leagueIdForRawLeague: leagueIdForRawLeague,
    slugifyLeague: slugifyLeague,
    sportForRaw: sportForRaw,
    sportLabel: sportLabel,
    streamQuality: streamQuality,
    streamFormat: streamFormat,
    safeHttpUrl: safeHttpUrl,
    scoreText: scoreText
  };
})();
