/*
 * AnimeTV v2.2 - Franchise / Seasons Auto-Grouper (Strict ES5)
 * Features:
 *   - extractFranchiseQuery(originTitle, title, opts): strips season/part/movie/ova/special/sub suffixes,
 *     normalizes diacritics + lowercase; Roman numerals II/III/IV only treated as season for multi-episode series
 *   - Anti-false-positive guard: blocks short (<4 chars) or generic single-word keys; prefix-strict matching
 *   - Metadata-first classification (type/episodeCount/category) with title-marker fallback
 *   - 3-source deduplication (prefer current source, else higher episodeCount), max 12 items
 *   - Parallel async 3-source lookup (4s timeout/source), RAM cache by franchiseKey & cancellation tokens
 */

var WGT_FRANCHISE = (function () {
  var ramCache = {};
  var activeToken = 0;
  var MAX_ITEMS = 12;

  var GENERIC_SINGLE_WORDS = {
    anime: 1, movie: 1, film: 1, phim: 1, special: 1, ova: 1, oad: 1,
    love: 1, life: 1, hero: 1, king: 1, queen: 1, star: 1, world: 1,
    dark: 1, zero: 1, blue: 1, black: 1, white: 1, dragon: 1, magic: 1,
    school: 1, story: 1, tale: 1, tales: 1, legend: 1, chronicle: 1,
    tinh: 1, yeu: 1, chien: 1, than: 1, kiem: 1, vo: 1, dao: 1, tien: 1,
    phieu: 1, luu: 1, hanh: 1, dong: 1, huyen: 1, long: 1, thien: 1,
    gioi: 1, truyen: 1, vuong: 1, vien: 1, shadow: 1, angel: 1, demon: 1,
    dream: 1, night: 1, light: 1, fire: 1, soul: 1, heart: 1, blood: 1,
    game: 1, girl: 1, girls: 1, boys: 1, summer: 1, winter: 1, spring: 1
  };

  function stripDiacritics(str) {
    var s = String(str || '');
    s = s.replace(/[\u00e0\u00e1\u1ea1\u1ea3\u00e3\u00e2\u1ea7\u1ea5\u1ead\u1ea9\u1eab\u0103\u1eb1\u1eaf\u1eb7\u1eb3\u1eb5]/g, 'a');
    s = s.replace(/[\u00c0\u00c1\u1ea0\u1ea2\u00c3\u00c2\u1ea6\u1ea4\u1eac\u1ea8\u1eaa\u0102\u1eb0\u1eae\u1eb6\u1eb2\u1eb4]/g, 'a');
    s = s.replace(/[\u00e8\u00e9\u1eb9\u1ebb\u1ebd\u00ea\u1ec1\u1ebf\u1ec7\u1ec3\u1ec5]/g, 'e');
    s = s.replace(/[\u00c8\u00c9\u1eb8\u1eba\u1ebc\u00ca\u1ec0\u1ebe\u1ec6\u1ec2\u1ec4]/g, 'e');
    s = s.replace(/[\u00ec\u00ed\u1ecb\u1ec9\u0129]/g, 'i');
    s = s.replace(/[\u00cc\u00cd\u1eca\u1ec8\u0128]/g, 'i');
    s = s.replace(/[\u00f2\u00f3\u1ecd\u1ecf\u00f5\u00f4\u1ed3\u1ed1\u1ed9\u1ed5\u1ed7\u01a1\u1edd\u1edb\u1ee3\u1edf\u1ee1]/g, 'o');
    s = s.replace(/[\u00d2\u00d3\u1ecc\u1ece\u00d5\u00d4\u1ed2\u1ed0\u1ed8\u1ed4\u1ed6\u01a0\u1edc\u1eda\u1ee2\u1ede\u1ee0]/g, 'o');
    s = s.replace(/[\u00f9\u00fa\u1ee5\u1ee7\u0169\u01b0\u1eeb\u1ee9\u1ef1\u1eed\u1eef]/g, 'u');
    s = s.replace(/[\u00d9\u00da\u1ee4\u1ee6\u0168\u01af\u1eea\u1ee8\u1ef0\u1eec\u1eee]/g, 'u');
    s = s.replace(/[\u1ef3\u00fd\u1ef5\u1ef7\u1ef9]/g, 'y');
    s = s.replace(/[\u1ef2\u00dd\u1ef4\u1ef6\u1ef8]/g, 'y');
    s = s.replace(/[\u0111\u0110]/g, 'd');
    return s;
  }

  function normalizeText(str) {
    var s = stripDiacritics(str).toLowerCase();
    s = s.replace(/\([^)]*(?:vietsub|long\s*tieng|thuyet\s*minh|raw|uncen|full|fhd|hd|engsub)[^)]*\)/gi, ' ');
    s = s.replace(/\[[^\]]*(?:vietsub|long\s*tieng|thuyet\s*minh|raw|uncen|full|fhd|hd)[^\]]*\]/gi, ' ');
    s = s.replace(/[^a-z0-9\s:;\-\u2013\u2014]/g, ' ');
    s = s.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    return s;
  }

  function normalizeWordsOnly(str) {
    var s = stripDiacritics(str).toLowerCase();
    s = s.replace(/\([^)]*(?:vietsub|long\s*tieng|thuyet\s*minh|raw|uncen|full|fhd|hd|engsub)[^)]*\)/gi, ' ');
    s = s.replace(/\[[^\]]*(?:vietsub|long\s*tieng|thuyet\s*minh|raw|uncen|full|fhd|hd)[^\]]*\]/gi, ' ');
    s = s.replace(/[^a-z0-9]+/g, ' ').replace(/^\s+|\s+$/g, '');
    return s;
  }

  function isGenericKey(normKey) {
    if (!normKey || normKey.length < 4) return true;
    var parts = normKey.split(' ');
    if (parts.length === 1) {
      if (GENERIC_SINGLE_WORDS[parts[0]]) return true;
    }
    return false;
  }

  function stripSuffixesFromBase(raw, isSeries) {
    var s = normalizeText(raw);
    if (!s) return '';

    // If there is a franchise prefix before ": " (e.g. "code geass: hangyaku no lelouch"),
    // prefer the franchise head when it is specific enough (>=5 chars & not generic)
    var colonIdx = s.indexOf(': ');
    if (colonIdx >= 5) {
      var head = normalizeWordsOnly(s.slice(0, colonIdx));
      if (!isGenericKey(head)) {
        s = head;
      }
    }

    // Remove trailing subtitle after " - " if it contains movie/ova/special/season/part markers
    s = s.replace(/\s+[\-\u2013\u2014]\s+(?:phan|season|ss|mua|part|cour|ova|oad|special|tap dac biet|movie|gekijouban|film|final|r2|nunnally|koudou|handou|oudou).*$/i, ' ');

    // Strip known season/part/movie/ova/special suffixes iteratively
    var patterns = [
      /\b(?:phan|season|mua|part|cour)\s*\d+\b.*$/i,
      /\bss\s*\d+\b.*$/i,
      /\bs\d+\b.*$/i,
      /\b(?:\d+(?:st|nd|rd|th))\s+season\b.*$/i,
      /\bfinal\s+season\b.*$/i,
      /\br2\b.*$/i,
      /\b(?:movie|gekijouban|film|the\s+movie|phim\s+chieu\s+rap)\b.*$/i,
      /\b(?:ova|oad|specials?|tap\s+dac\s+biet|recap)\b.*$/i
    ];
    for (var i = 0; i < patterns.length; i++) {
      s = s.replace(patterns[i], ' ');
    }

    // Roman numerals II/III/IV only treated as season suffix for multi-episode series
    if (isSeries) {
      s = s.replace(/\b(?:ii|iii|iv|v|vi)\s*$/i, ' ');
    }

    s = s.replace(/[^a-z0-9]+/g, ' ').replace(/^\s+|\s+$/g, '');
    return s;
  }

  function extractFranchiseQuery(originTitle, title, opts) {
    var isSeries = false;
    if (typeof opts === 'boolean') {
      isSeries = opts;
    } else if (opts && typeof opts === 'object') {
      isSeries = !!(opts.isSeries || opts.type === 'series' || opts.type === 'tv' || (opts.episodeCount && opts.episodeCount > 1));
    }

    var primary = stripSuffixesFromBase(originTitle, isSeries);
    if (!isGenericKey(primary)) {
      return primary;
    }
    var secondary = stripSuffixesFromBase(title, isSeries);
    if (!isGenericKey(secondary)) {
      return secondary;
    }
    return '';
  }

  function matchesPrefix(candidateStr, key) {
    var norm = normalizeWordsOnly(candidateStr);
    if (!norm || !key) return false;
    if (norm === key) return true;
    return norm.indexOf(key + ' ') === 0;
  }

  function matchesFranchise(item, franchiseKey) {
    if (!item || !franchiseKey) return false;
    return matchesPrefix(item.originTitle, franchiseKey) || matchesPrefix(item.title, franchiseKey);
  }

  function romanToInt(rom) {
    var r = String(rom || '').toLowerCase();
    if (r === 'i') return 1;
    if (r === 'ii') return 2;
    if (r === 'iii') return 3;
    if (r === 'iv') return 4;
    if (r === 'v') return 5;
    if (r === 'vi') return 6;
    return 0;
  }

  function parseYear(y) {
    var n = parseInt(String(y || ''), 10);
    return (n >= 1950 && n <= 2100) ? n : 0;
  }

  function parseEpCount(item) {
    if (typeof item.episodeCount === 'number' && item.episodeCount > 0) {
      return item.episodeCount;
    }
    var raw = String(item.epTotal || item.epCurrent || item.epBadge || '');
    var m = raw.match(/(\d+)\s*\/\s*(\d+)/);
    if (m) return parseInt(m[2], 10) || parseInt(m[1], 10) || 0;
    m = raw.match(/(\d+)/);
    if (m) return parseInt(m[1], 10) || 0;
    return 0;
  }

  function classifyItem(item) {
    var originNorm = normalizeText(item.originTitle || '');
    var titleNorm = normalizeText(item.title || '');
    var catNorm = normalizeText(item.categories || '');
    var combined = (originNorm + ' ' + titleNorm).replace(/\s+/g, ' ');
    var typeLower = String(item.type || '').toLowerCase();
    var epCount = parseEpCount(item);

    // 1. Metadata priority
    var isSingleMeta = (typeLower === 'single' || typeLower === 'movie' || typeLower === 'phim-le');
    var isSeriesMeta = (typeLower === 'series' || typeLower === 'tv' || epCount > 1);
    var isOvaMeta = (/\b(ova|oad)\b/.test(catNorm) || typeLower === 'ova');
    var isSpecialMeta = (/\bspecial\b/.test(catNorm) || typeLower === 'special');

    // 2. Title marker fallback
    var isOvaMarker = isOvaMeta || /\b(?:ova|oad)\b/.test(combined);
    var isSpecialMarker = isSpecialMeta || /\b(?:specials?|tap\s+dac\s+biet|picture\s+drama|omake|recap)\b/.test(combined);
    var isMovieMarker = /\b(?:movie|gekijouban|film|the\s+movie|phim\s+chieu\s+rap|ban\s+dien\s+anh)\b/.test(combined);
    var hasExplicitSeason = /\b(?:phan|season|mua|ss)\s*\d+\b|\bs\d+\b|\br2\b|\bfinal\s+season\b|\b(?:2nd|3rd|4th|5th)\s+season\b/.test(combined);

    var kind = 'main';
    if (isOvaMarker) {
      kind = 'ova';
    } else if (isSpecialMarker) {
      kind = 'special';
    } else if (isSingleMeta || isMovieMarker || (!isSeriesMeta && epCount === 1 && !hasExplicitSeason)) {
      kind = 'movie';
    } else {
      kind = 'main';
    }

    var seqNum = 0;
    var m;
    if (kind === 'main') {
      m = combined.match(/\b(?:phan|season|mua)\s*(\d+)\b/) ||
          combined.match(/\bss\s*(\d+)\b/) ||
          combined.match(/\bs(\d+)\b/) ||
          combined.match(/\b(\d+)(?:st|nd|rd|th)\s+season\b/) ||
          combined.match(/\br(\d+)\b/);
      if (m) {
        seqNum = parseInt(m[1], 10) || 0;
      } else if (/\bfinal\s+season\b/.test(combined)) {
        seqNum = 99;
      } else if (isSeriesMeta) {
        // Roman numeral II/III/IV only treated as season number when item is a multi-episode series
        var rm = combined.match(/\b(ii|iii|iv|v|vi)\b/);
        if (rm) {
          seqNum = romanToInt(rm[1]);
        }
      }
    } else if (kind === 'movie') {
      m = combined.match(/\b(?:movie|film|phan|part)\s*(\d+)\b/);
      if (m) {
        seqNum = parseInt(m[1], 10) || 0;
      } else {
        var rmm = combined.match(/\b(i|ii|iii|iv|v|vi)\b/);
        if (rmm) {
          seqNum = romanToInt(rmm[1]);
        }
      }
    } else if (kind === 'ova') {
      m = combined.match(/\b(?:ova|oad)\s*(\d+)\b/);
      if (m) seqNum = parseInt(m[1], 10) || 0;
    } else if (kind === 'special') {
      m = combined.match(/\bspecial\s*(\d+)\b/);
      if (m) seqNum = parseInt(m[1], 10) || 0;
    }

    return {
      kind: kind,
      seqNum: seqNum,
      year: parseYear(item.year),
      episodeCount: epCount
    };
  }

  function makeDedupKey(item, cls) {
    var normOrigin = normalizeWordsOnly(item.originTitle || '');
    var normTitle = normalizeWordsOnly(item.title || '');
    var baseName = normOrigin || normTitle || String(item.slug || '');
    // Canonicalize common R2/Season 2 variations for main series deduplication
    if (cls.kind === 'main' && cls.seqNum > 0) {
      return 'main#' + cls.seqNum + '|' + (cls.year || '');
    }
    return cls.kind + '|' + baseName;
  }

  function compareWithinGroup(a, b) {
    if (a.kind === 'main') {
      var aNum = a.seqNum > 0 ? a.seqNum : 1;
      var bNum = b.seqNum > 0 ? b.seqNum : 1;
      if (aNum !== bNum) return aNum - bNum;
    } else {
      if (a.seqNum > 0 && b.seqNum > 0 && a.seqNum !== b.seqNum) {
        return a.seqNum - b.seqNum;
      }
    }
    if (a.year > 0 && b.year > 0 && a.year !== b.year) {
      return a.year - b.year;
    }
    if (a.seqNum !== b.seqNum) {
      if (a.seqNum > 0 && b.seqNum === 0) return -1;
      if (b.seqNum > 0 && a.seqNum === 0) return 1;
      return a.seqNum - b.seqNum;
    }
    if (a.year !== b.year) {
      return a.year > 0 ? -1 : 1;
    }
    return String(a.slug || '').localeCompare(String(b.slug || ''));
  }

  function buildFranchiseList(currentDetail, rawCandidates, franchiseKey) {
    if (!currentDetail || !franchiseKey) return [];

    var curSource = currentDetail.providerId || '';
    var curSlug = currentDetail.slug || '';

    // Include current detail in pool so it is always represented
    var pool = [{
      slug: curSlug,
      providerId: curSource,
      title: currentDetail.title || '',
      originTitle: currentDetail.originTitle || '',
      year: currentDetail.year || '',
      type: currentDetail.type || '',
      categories: currentDetail.categories || '',
      epCurrent: currentDetail.epCurrent || '',
      epTotal: currentDetail.epTotal || '',
      episodeCount: currentDetail.episodeCount || 0,
      __isCurrentExact: true
    }];

    for (var i = 0; i < (rawCandidates || []).length; i++) {
      var cand = rawCandidates[i];
      if (!cand || !cand.slug) continue;
      if (cand.slug === curSlug && cand.providerId === curSource) continue;
      if (!matchesFranchise(cand, franchiseKey)) continue;
      pool.push(cand);
    }

    // Classify and deduplicate across the 3 sources
    var dedupMap = {};
    var dedupList = [];

    for (var p = 0; p < pool.length; p++) {
      var it = pool[p];
      var cls = classifyItem(it);
      var dKey = makeDedupKey(it, cls);
      var isCurrent = !!(it.__isCurrentExact || (it.slug === curSlug && it.providerId === curSource));

      var entry = {
        source: it.providerId || curSource,
        slug: it.slug,
        year: cls.year ? String(cls.year) : '',
        yearNum: cls.year,
        label: '',
        episodeCount: cls.episodeCount,
        title: it.title || '',
        originTitle: it.originTitle || '',
        kind: cls.kind,
        seqNum: cls.seqNum,
        isCurrent: isCurrent
      };

      if (!dedupMap[dKey]) {
        dedupMap[dKey] = entry;
        dedupList.push(entry);
      } else {
        var existing = dedupMap[dKey];
        var replace = false;
        if (entry.isCurrent && !existing.isCurrent) {
          replace = true;
        } else if (!existing.isCurrent) {
          var entrySameSrc = entry.source === curSource;
          var existSameSrc = existing.source === curSource;
          if (entrySameSrc && !existSameSrc) {
            replace = true;
          } else if (entrySameSrc === existSameSrc && entry.episodeCount > existing.episodeCount) {
            replace = true;
          }
        }
        if (replace) {
          // Carry over year if replacement lacks year
          if (!entry.year && existing.year) {
            entry.year = existing.year;
            entry.yearNum = existing.yearNum;
          }
          var idx = dedupList.indexOf(existing);
          if (idx !== -1) dedupList[idx] = entry;
          dedupMap[dKey] = entry;
        } else if (!existing.year && entry.year) {
          existing.year = entry.year;
          existing.yearNum = entry.yearNum;
        }
      }
    }

    if (dedupList.length <= 1) return [];

    // Group & sort: main -> special -> ova -> movie
    var groups = { main: [], special: [], ova: [], movie: [] };
    for (var g = 0; g < dedupList.length; g++) {
      groups[dedupList[g].kind].push(dedupList[g]);
    }

    var groupOrder = ['main', 'special', 'ova', 'movie'];
    for (var go = 0; go < groupOrder.length; go++) {
      groups[groupOrder[go]].sort(compareWithinGroup);
    }

    // Assign short AnimeVietsub-style labels
    for (var mIdx = 0; mIdx < groups.main.length; mIdx++) {
      groups.main[mIdx].label = 'Ph\u1ea7n ' + (mIdx + 1);
    }
    for (var spIdx = 0; spIdx < groups.special.length; spIdx++) {
      groups.special[spIdx].label = groups.special.length === 1 ? 'Special' : ('Special ' + (spIdx + 1));
    }
    for (var ovIdx = 0; ovIdx < groups.ova.length; ovIdx++) {
      groups.ova[ovIdx].label = groups.ova.length === 1 ? 'OVA' : ('OVA ' + (ovIdx + 1));
    }
    for (var mvIdx = 0; mvIdx < groups.movie.length; mvIdx++) {
      groups.movie[mvIdx].label = groups.movie.length === 1 ? 'Movie' : ('Movie ' + (mvIdx + 1));
    }

    var ordered = groups.main
      .concat(groups.special)
      .concat(groups.ova)
      .concat(groups.movie);

    // Cap to MAX_ITEMS while guaranteeing current item is preserved
    if (ordered.length > MAX_ITEMS) {
      var curPos = -1;
      for (var c = 0; c < ordered.length; c++) {
        if (ordered[c].isCurrent) { curPos = c; break; }
      }
      var trimmed = ordered.slice(0, MAX_ITEMS);
      if (curPos >= MAX_ITEMS) {
        trimmed[MAX_ITEMS - 1] = ordered[curPos];
      }
      ordered = trimmed;
    }

    var out = [];
    for (var o = 0; o < ordered.length; o++) {
      var item = ordered[o];
      out.push({
        source: item.source,
        slug: item.slug,
        year: item.year,
        label: item.label,
        episodeCount: item.episodeCount,
        title: item.title,
        originTitle: item.originTitle,
        isCurrent: item.isCurrent
      });
    }
    return out;
  }

  function sortFranchiseList(list, sortMode) {
    if (!list || !list.length) return [];
    var mode = (sortMode === 'year_asc' || sortMode === 'year_desc') ? sortMode : 'default';
    var copy = [];
    for (var i = 0; i < list.length; i++) {
      copy.push({ item: list[i], idx: i, yr: parseYear(list[i] && list[i].year) });
    }
    if (mode === 'default') {
      return list.slice(0);
    }
    copy.sort(function (a, b) {
      var aHas = a.yr > 0;
      var bHas = b.yr > 0;
      if (aHas && bHas) {
        if (a.yr !== b.yr) {
          return mode === 'year_asc' ? (a.yr - b.yr) : (b.yr - a.yr);
        }
        return mode === 'year_asc' ? (a.idx - b.idx) : (b.idx - a.idx);
      }
      if (aHas && !bHas) return -1;
      if (!aHas && bHas) return 1;
      return a.idx - b.idx;
    });
    var sorted = [];
    for (var j = 0; j < copy.length; j++) {
      sorted.push(copy[j].item);
    }
    return sorted;
  }

  function cancelActive() {
    activeToken++;
  }

  function clearCache() {
    ramCache = {};
  }

  function loadForDetail(detail, onResult) {
    var myToken = ++activeToken;

    if (!detail) {
      if (onResult) onResult([]);
      return myToken;
    }

    var query = extractFranchiseQuery(detail.originTitle, detail.title, {
      type: detail.type,
      episodeCount: detail.episodeCount
    });

    if (!query) {
      if (onResult) onResult([]);
      return myToken;
    }

    if (ramCache[query]) {
      var fromCache = buildFranchiseList(detail, ramCache[query], query);
      if (myToken === activeToken && onResult) {
        onResult(fromCache);
      }
      return myToken;
    }

    if (typeof WGT_API === 'undefined' || !WGT_API.searchAnime) {
      if (onResult) onResult([]);
      return myToken;
    }

    WGT_API.searchAnime(
      query,
      function (res) {
        if (myToken !== activeToken) return; // Cancelled / navigated away
        var rawItems = (res && res.items) ? res.items : [];
        ramCache[query] = rawItems;
        var list = buildFranchiseList(detail, rawItems, query);
        if (onResult) onResult(list);
      },
      function () {
        if (myToken !== activeToken) return;
        if (onResult) onResult([]);
      },
      { timeoutMs: 4000 }
    );

    return myToken;
  }

  return {
    extractFranchiseQuery: extractFranchiseQuery,
    buildFranchiseList: buildFranchiseList,
    sortFranchiseList: sortFranchiseList,
    loadForDetail: loadForDetail,
    cancelActive: cancelActive,
    clearCache: clearCache
  };
})();
