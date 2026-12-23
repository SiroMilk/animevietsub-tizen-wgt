/*
 * AnimeTV v2.1 - Main Application Controller, Router & Focus Memory (Strict ES5)
 */

(function bootstrapAnimeTv() {
  var navStack = [];
  var currentRoute = null;
  var toastTimer = null;
  var homeCache = null;
  var clockTimer = null;
  var HOME_CACHE_TTL_MS = (WGT_CONFIG.cacheTtl && WGT_CONFIG.cacheTtl.home) || 300000;
  var sportsTimer = null;
  var sportsDataAborts = [];
  var sportsAuxAborts = [];
  var sportsReqToken = 0;
  var SPORTS_REFRESH_MS = (WGT_CONFIG.sports && WGT_CONFIG.sports.refreshMs) || 30000;
  var SPORTS_DETAIL_POLL_MS = (WGT_CONFIG.sports && WGT_CONFIG.sports.detailPollMs) || 30000;

  function updateClock() {
    var el = document.getElementById('nf-clock');
    if (!el) return;
    if (typeof WGT_UTILS !== 'undefined' && WGT_UTILS.formatClock) {
      el.textContent = WGT_UTILS.formatClock();
    } else {
      var d = new Date();
      var hh = d.getHours();
      var mm = d.getMinutes();
      el.textContent = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
    }
  }

  function startClock() {
    updateClock();
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = setInterval(updateClock, 30000);
  }

  function showToast(msg, durationMs) {
    var el = document.getElementById('nf-toast');
    if (!el) return;
    el.textContent = String(msg || '');
    el.style.display = 'block';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.style.display = 'none';
    }, durationMs || 2600);
  }

  function updateProviderBadge(providerId) {
    var def = WGT_PARSER.getProviderDef(providerId || WGT_API.getProviderId());
    var el = document.getElementById('nf-rail-source');
    if (el) el.textContent = def.name;
  }

  function setActiveRail(routeKey) {
    var btns = document.querySelectorAll('#nf-rail-menu .nf-rail-btn');
    for (var i = 0; i < btns.length; i++) {
      var r = btns[i].getAttribute('data-route');
      var active = r === routeKey;
      btns[i].className = 'nf-rail-btn nf-focusable' + (active ? ' nf-rail-active' : '');
    }
  }

  function openExitModal() {
    var m = document.getElementById('nf-modal');
    if (!m) return;
    m.style.display = '-webkit-flex';
    m.style.display = 'flex';
    WGT_REMOTE.setRailExpanded(false);
    WGT_REMOTE.focusSelector('#nf-modal-cancel');
  }

  function closeExitModal() {
    var m = document.getElementById('nf-modal');
    if (!m) return;
    m.style.display = 'none';
    WGT_REMOTE.ensureFocus('#nf-hero-play, #nf-main .nf-card, #nf-main .nf-focusable');
  }

  function exitApp() {
    try {
      if (window.tizen && window.tizen.application) {
        window.tizen.application.getCurrentApplication().exit();
        return;
      }
    } catch (e) {}
    closeExitModal();
    showToast('B\u1ea5m n\u00fat Home tr\u00ean remote \u0111\u1ec3 tho\u00e1t.');
  }

  // ---- Sports (Siêu Thể Thao v2.5.0) ----
  function clearSportsTimer() {
    if (sportsTimer) {
      clearTimeout(sportsTimer);
      sportsTimer = null;
    }
  }

  function abortHandleList(list) {
    if (!list) return;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].abort) {
        try { list[i].abort(); } catch (e) {}
      }
    }
    list.length = 0;
  }

  function trackSportsHandle(handle, aux) {
    if (!handle) return;
    if (aux) sportsAuxAborts.push(handle);
    else sportsDataAborts.push(handle);
  }

  function abortSportsRequest() {
    sportsReqToken++;
    abortHandleList(sportsDataAborts);
    abortHandleList(sportsAuxAborts);
  }

  function sportsNow() {
    return Date.now ? Date.now() : 0;
  }

  function sportsSig(res) {
    var items = (res && res.items) || [];
    var parts = [];
    for (var i = 0; i < items.length; i++) {
      var m = items[i] || {};
      var sc = m.score ? (m.score.home + ':' + m.score.away) : '';
      parts.push([m.id, m.status, m.minute === null || typeof m.minute === 'undefined' ? '' : m.minute, sc, m.startTimeMs, m.sport || '', m.leagueId || ''].join('|'));
    }
    return (res && res.stale ? '1' : '0') + '#' + parts.join(';');
  }

  function sportsDetailSig(detail) {
    if (!detail) return '';
    var streams = detail.streams || [];
    var parts = [];
    for (var i = 0; i < streams.length; i++) {
      parts.push([streams[i].id || '', streams[i].url || '', streams[i].quality || '', streams[i].label || ''].join('|'));
    }
    var sc = detail.score ? (detail.score.home + ':' + detail.score.away) : '';
    return [detail.id || '', detail.status || '', detail.minute === null || typeof detail.minute === 'undefined' ? '' : detail.minute,
      sc, detail.startTimeMs || '', detail.round || '', detail.sport || '', detail.leagueId || '', parts.join('~')].join('#');
  }

  // ---- Sports reminders (localStorage key avswgt_v2_sports_reminders) ----
  function reminderNow() {
    return Date.now ? Date.now() : 0;
  }

  function readSportsReminders() {
    if (WGT_STORAGE && WGT_STORAGE.getSportsReminders) return WGT_STORAGE.getSportsReminders();
    try {
      var key = (WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.sportsReminders) || 'avswgt_v2_sports_reminders';
      var raw = localStorage.getItem(key);
      var arr = raw ? JSON.parse(raw) : [];
      return Object.prototype.toString.call(arr) === '[object Array]' ? arr : [];
    } catch (e) { return []; }
  }

  function writeSportsReminders(list) {
    if (WGT_STORAGE && WGT_STORAGE.setSportsReminders) {
      WGT_STORAGE.setSportsReminders(list);
      return;
    }
    try {
      var key = (WGT_CONFIG.storageKeys && WGT_CONFIG.storageKeys.sportsReminders) || 'avswgt_v2_sports_reminders';
      localStorage.setItem(key, JSON.stringify(list));
    } catch (e) {}
  }

  function isSportsReminded(matchId) {
    if (WGT_STORAGE && WGT_STORAGE.isSportsReminded) return WGT_STORAGE.isSportsReminded(matchId);
    var list = readSportsReminders();
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === matchId) return true;
    return false;
  }

  function toggleSportsReminder(match) {
    if (!match || !match.id) return false;
    if (WGT_STORAGE && WGT_STORAGE.toggleSportsReminder) return WGT_STORAGE.toggleSportsReminder(match);
    var list = readSportsReminders();
    var out = [];
    var existed = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === match.id) existed = true;
      else out.push(list[i]);
    }
    if (!existed) {
      out.push({
        id: match.id,
        home: (match.home && match.home.name) || '',
        away: (match.away && match.away.name) || '',
        startTimeMs: Number(match.startTimeMs) || 0,
        createdAt: reminderNow()
      });
    }
    writeSportsReminders(out);
    return !existed;
  }

  function checkSportsReminders(data) {
    var items = (data && data.items) || [];
    var reminders = readSportsReminders();
    if (!reminders || !reminders.length) return [];
    var now = reminderNow();
    var byId = {};
    for (var i = 0; i < items.length; i++) {
      if (items[i] && items[i].id) byId[items[i].id] = items[i];
    }
    var keep = [];
    var triggered = [];
    var changed = false;
    for (var r = 0; r < reminders.length; r++) {
      var rem = reminders[r];
      if (!rem || !rem.id) { changed = true; continue; }
      var m = byId[rem.id];
      if (!m) {
        if (rem.startTimeMs && now - rem.startTimeMs > 24 * 3600 * 1000) { changed = true; continue; }
        keep.push(rem);
        continue;
      }
      if (m.status === 'live' || m.status === 'halftime') {
        triggered.push(rem);
        changed = true;
        var homeName = (rem.home || (m.home && m.home.name) || '');
        var awayName = (rem.away || (m.away && m.away.name) || '');
        var label = homeName && awayName ? (homeName + ' vs ' + awayName) : (homeName || awayName || 'Tr\u1eadn \u0111\u1ea5u');
        showToast('\ud83d\udd14 ' + label + ' \u0111\u00e3 b\u1eaft \u0111\u1ea7u tr\u1ef1c ti\u1ebfp!', 5000);
      } else if (m.status === 'finished' || m.status === 'postponed') {
        changed = true;
      } else {
        if (m.startTimeMs && now - m.startTimeMs > 2 * 3600 * 1000) { changed = true; continue; }
        keep.push(rem);
      }
    }
    if (changed) writeSportsReminders(keep);
    return triggered;
  }

  // ---- Sports aux data (ScoreBat highlights + VTV Go VOD) ----
  function loadSportsHighlightsForRoute(route, opts) {
    var options = opts || {};
    if (!route || (route.__hlRequested && !options.force)) return;
    route.__hlRequested = true;
    if (!route.highlights) route.highlights = [];
    route.highlightsState = options.force || !route.highlights.length ? 'loading' : (route.highlightsState || 'ready');
    if (!WGT_SPORTS_API.fetchHighlights) {
      route.highlightsState = 'error';
      rerenderSportsRouteAux(route);
      return;
    }
    var reqOpts = options.force ? { forceRefresh: true, bypassCache: true } : {};
    var handle = WGT_SPORTS_API.fetchHighlights(function (res) {
      if (!currentRoute || currentRoute !== route) return;
      route.highlights = (res && res.items) ? res.items : [];
      route.highlightsState = 'ready';
      route.highlightsStale = !!(res && res.stale);
      route.highlightsUpdatedAt = (res && res.updatedAt) || reminderNow();
      rerenderSportsRouteAux(route);
    }, function () {
      if (!currentRoute || currentRoute !== route) return;
      route.highlightsState = 'error';
      rerenderSportsRouteAux(route);
    }, reqOpts);
    trackSportsHandle(handle, true);
  }

  function loadSportsVodForRoute(route, opts) {
    var options = opts || {};
    if (!route || (route.__vodRequested && !options.force)) return;
    route.__vodRequested = true;
    if (!route.vtvVod) route.vtvVod = [];
    if (!WGT_SPORTS_API.fetchVtvgoSportsVod) {
      route.vtvVodState = 'ready';
      return;
    }
    var reqOpts = options.force ? { forceRefresh: true, bypassCache: true } : {};
    var handle = WGT_SPORTS_API.fetchVtvgoSportsVod(function (res) {
      if (!currentRoute || currentRoute !== route) return;
      var prevCount = route.vtvVod ? route.vtvVod.length : 0;
      route.vtvVod = (res && res.items) ? res.items : [];
      route.vtvVodState = 'ready';
      if (route.vtvVod.length !== prevCount || options.force) rerenderSportsRouteAux(route);
    }, function () {
      if (!currentRoute || currentRoute !== route) return;
      route.vtvVodState = 'ready';
    }, reqOpts);
    trackSportsHandle(handle, true);
  }

  function ensureSportsAuxForRoute(route) {
    if (!route) return;
    if (!route.__hlRequested) loadSportsHighlightsForRoute(route, { force: false });
    if (!route.__vodRequested) loadSportsVodForRoute(route, { force: false });
  }

  function rerenderSportsRouteAux(route) {
    if (!route || !currentRoute || currentRoute !== route) return;
    if (typeof WGT_PLAYER !== 'undefined' && WGT_PLAYER.isActive && WGT_PLAYER.isActive()) return;
    if (route.type === 'sports' && route.__sportsData) {
      var saved = WGT_REMOTE.captureFocusState();
      renderSportsHubResult(route, null, saved);
    } else if (route.type === 'sportsMatch' && route.__detail) {
      var saved2 = WGT_REMOTE.captureFocusState();
      renderSportsMatchDetail(route, route.__detail, { savedFocus: saved2 });
    }
  }

  function retrySportsHighlights(route) {
    route.__hlRequested = false;
    route.highlightsState = 'loading';
    if (route.type === 'sports' && route.__sportsData) {
      var saved = WGT_REMOTE.captureFocusState();
      renderSportsHubResult(route, null, saved);
    } else if (route.type === 'sportsMatch' && route.__detail) {
      var saved2 = WGT_REMOTE.captureFocusState();
      renderSportsMatchDetail(route, route.__detail, { savedFocus: saved2 });
    }
    loadSportsHighlightsForRoute(route, { force: true });
  }

  // ---- Sports highlight overlay & VTV VOD ----
  function openExternalHighlight(url) {
    if (!url) return;
    try {
      if (typeof window !== 'undefined' && window.open) {
        window.open(url, '_blank');
        return;
      }
    } catch (e) {}
    showToast('M\u1edf li\u00ean k\u1ebft trong tr\u00ecnh duy\u1ec7t');
  }

  function highlightFocusBackSelector(route, hl) {
    var id = hl && hl.id ? String(hl.id).replace(/"/g, '') : '';
    if (route && route.type === 'sportsMatch') {
      if (id) return '#nf-match-highlights .nf-match-hl-item[data-hl-id="' + id + '"], #nf-match-play, #nf-match-back';
      return '#nf-match-highlights .nf-focusable, #nf-match-play, #nf-match-back';
    }
    if (id) return '#nf-main .nf-hl-card[data-hl-id="' + id + '"], #nf-main .nf-sports-highlights .nf-hl-card, #nf-main .nf-sports-chip-active';
    return '#nf-main .nf-sports-highlights .nf-hl-card, #nf-main .nf-sports-chip-active, #nf-main .nf-sports-card';
  }

  function openHighlightOverlayForRoute(route, hl) {
    if (!hl || !WGT_SPORTS_VIEWS.renderHighlightOverlay) return;
    var backSel = highlightFocusBackSelector(route, hl);
    WGT_SPORTS_VIEWS.renderHighlightOverlay(hl, function () {
      WGT_REMOTE.focusSelector(backSel);
    }, { onExternal: openExternalHighlight });
    WGT_REMOTE.focusSelector('#nf-highlight-close');
  }

  function handleOpenVtvVod(vod) {
    var vip = false;
    if (WGT_STORAGE && WGT_STORAGE.isVtvgoVip) vip = !!WGT_STORAGE.isVtvgoVip();
    if (!vip) {
      showToast('C\u1ea7n \u0111\u0103ng nh\u1eadp VTV Go VIP \u0111\u1ec3 xem l\u1ea1i 1080p', 3600);
      return;
    }
    showToast('\u0110ang m\u1edf VTV Go VIP: ' + ((vod && vod.title) || ''), 3000);
    try {
      if (typeof window !== 'undefined' && window.open) window.open('https://vtvgo.vn/', '_blank');
    } catch (e) {}
  }

  function hubFocusFallback() {
    return '#nf-main .nf-sports-chip-active, #nf-main .nf-sports-hero-watch, #nf-main .nf-sports-card';
  }

  function renderSportsHubResult(route, focusSelector, savedFocus) {
    if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
    var data = route.__sportsData || { items: [], leagues: [], sports: [], days: [] };
    var state = {
      activeSport: route.sport || 'all',
      activeLeague: route.league || 'all',
      activeDay: route.day || 'today',
      nowMs: sportsNow(),
      highlights: route.highlights || [],
      highlightsState: route.highlightsState || 'ready',
      activeHighlightLeague: route.hlLeague || 'all',
      vtvVod: route.vtvVod || [],
      vtvVodState: route.vtvVodState || 'ready'
    };
    var handlers = {
      onSelectSport: function (id) {
        route.sport = id || 'all';
        route.league = 'all';
        renderSportsHubResult(route, '#nf-main .nf-sports-sport-chip.nf-sports-chip-active', null);
      },
      onSelectLeague: function (id) {
        route.league = id || 'all';
        renderSportsHubResult(route, '#nf-main .nf-sports-league-chip.nf-sports-chip-active', null);
      },
      onSelectDay: function (day) {
        route.day = day || 'today';
        renderSportsHubResult(route, '#nf-main .nf-sports-day-chip.nf-sports-chip-active', null);
      },
      onSelectHighlightLeague: function (key) {
        route.hlLeague = key || 'all';
        renderSportsHubResult(route, '#nf-main .nf-hl-chip.nf-hl-chip-active', null);
      },
      onRetryHighlights: function () { retrySportsHighlights(route); },
      onOpenMatch: function (match) { openSportsMatch(match, false); },
      onQuickWatch: function (match) { openSportsMatch(match, true); },
      onOpenHighlight: function (hl) { openHighlightOverlayForRoute(route, hl); },
      onOpenVtvVod: handleOpenVtvVod
    };
    WGT_SPORTS_VIEWS.renderSportsHub(data, state, handlers);
    var fallback = focusSelector || hubFocusFallback();
    if (savedFocus) WGT_REMOTE.restoreFocusState(savedFocus, fallback);
    else WGT_REMOTE.focusSelector(fallback);
  }

  function scheduleSportsPoll(route) {
    clearSportsTimer();
    if (!route || route.type !== 'sports' || currentRoute !== route) return;
    if (document.hidden) return;
    sportsTimer = setTimeout(function () {
      sportsTimer = null;
      if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
      if (document.hidden) return;
      if (WGT_PLAYER.isActive && WGT_PLAYER.isActive()) {
        scheduleSportsPoll(route);
        return;
      }
      pollSportsRoute(route);
    }, SPORTS_REFRESH_MS);
  }

  function pollSportsRoute(route) {
    if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
    clearSportsTimer();
    abortHandleList(sportsDataAborts);
    var myToken = ++sportsReqToken;
    var handle = WGT_SPORTS_API.fetchAll(function (res) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
      var nextSig = sportsSig(res);
      route.__sportsData = {
        leagueId: res.leagueId || '',
        sourceId: res.sourceId,
        items: res.items || [],
        leagues: res.leagues || [],
        sports: res.sports || [],
        days: res.days || [],
        stale: !!res.stale,
        updatedAt: res.updatedAt
      };
      checkSportsReminders(route.__sportsData);
      if (nextSig === route.__sportsSig) {
        scheduleSportsPoll(route);
        return;
      }
      route.__sportsSig = nextSig;
      var saved = WGT_REMOTE.captureFocusState();
      renderSportsHubResult(route, null, saved);
      scheduleSportsPoll(route);
    }, function () {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
      if (route.__sportsData) scheduleSportsPoll(route);
    }, { bypassCache: true });
    trackSportsHandle(handle, false);
  }

  function fetchSportsAllForRoute(route, myToken, bypass, restoring) {
    var reqOpts = bypass ? { bypassCache: true } : {};
    var handle = WGT_SPORTS_API.fetchAll(function (res) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
      route.__sportsData = {
        leagueId: res.leagueId || '',
        sourceId: res.sourceId,
        items: res.items || [],
        leagues: res.leagues || [],
        sports: res.sports || [],
        days: res.days || [],
        stale: !!res.stale,
        updatedAt: res.updatedAt
      };
      route.__sportsSig = sportsSig(res);
      checkSportsReminders(route.__sportsData);
      var saved = restoring && route.savedFocus ? route.savedFocus : null;
      renderSportsHubResult(route, hubFocusFallback(), saved);
      scheduleSportsPoll(route);
    }, function (err) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
      sportsFallbackSocolive(route, myToken, restoring, err);
    }, reqOpts);
    trackSportsHandle(handle, false);
  }

  function sportsFallbackSocolive(route, myToken, restoring, primaryErr) {
    if (!WGT_SPORTS_API.fetchSocoliveLive) {
      renderSportsFallbackError(route, primaryErr);
      return;
    }
    var fallbackHandle = WGT_SPORTS_API.fetchSocoliveLive(function (res) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
      var items = (res && res.items) || [];
      var meta = (res && res.leagues) ? { leagues: res.leagues, sports: res.sports || [], days: res.days || [] } :
        WGT_SPORTS_PARSER.buildSportsMeta(items, sportsNow());
      route.__sportsData = {
        leagueId: '',
        sourceId: 'socolive',
        items: items,
        leagues: meta.leagues || [],
        sports: meta.sports || [],
        days: meta.days || [],
        stale: false,
        updatedAt: (res && res.updatedAt) || sportsNow()
      };
      route.__sportsSig = sportsSig(route.__sportsData);
      checkSportsReminders(route.__sportsData);
      var saved = restoring && route.savedFocus ? route.savedFocus : null;
      renderSportsHubResult(route, hubFocusFallback(), saved);
      scheduleSportsPoll(route);
    }, function (fbErr) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
      renderSportsFallbackError(route, fbErr || primaryErr);
    }, {});
    trackSportsHandle(fallbackHandle, false);
  }

  function renderSportsFallbackError(route, errMsg) {
    if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
    WGT_SPORTS_VIEWS.renderSportsError('all', errMsg, {
      onRetry: function () { renderRoute(currentRoute || route, false); }
    });
    WGT_REMOTE.focusSelector('#nf-sports-retry');
  }

  function loadSportsRoute(route, restoring) {
    setActiveRail('sports');
    clearSportsTimer();
    abortSportsRequest();
    route.sport = route.sport || 'all';
    route.league = route.league || 'all';
    route.day = route.day || 'today';
    route.hlLeague = route.hlLeague || 'all';
    if (!restoring) {
      if (route.highlightsState !== 'ready') route.highlightsState = 'loading';
      route.__hlRequested = false;
      route.__vodRequested = false;
    }
    if (!route.highlights) route.highlights = [];
    if (!route.vtvVod) route.vtvVod = [];
    ensureSportsAuxForRoute(route);
    if (!restoring || !route.__sportsData) {
      WGT_SPORTS_VIEWS.renderSportsLoading();
    }
    var myToken = ++sportsReqToken;
    fetchSportsAllForRoute(route, myToken, false, !!restoring);
  }

  function selectSportsLeague(id) {
    if (currentRoute && currentRoute.type === 'sports') {
      currentRoute.league = id || 'all';
      renderSportsHubResult(currentRoute, '#nf-main .nf-sports-league-chip.nf-sports-chip-active', null);
    }
  }

  function openSportsMatch(match, autoPlay) {
    if (!match) return;
    var lid = match.leagueId || (currentRoute && currentRoute.leagueId) || 'all';
    var cur = currentRoute && currentRoute.type === 'sports' ? currentRoute : null;
    var route = {
      type: 'sportsMatch',
      matchId: match.id,
      leagueId: lid,
      match: match,
      streamIdx: 0,
      autoPlay: !!autoPlay,
      highlights: (cur && cur.highlightsState === 'ready') ? (cur.highlights || []) : [],
      highlightsState: (cur && cur.highlightsState === 'ready') ? 'ready' : 'loading',
      vtvVod: (cur && cur.vtvVodState === 'ready') ? (cur.vtvVod || []) : [],
      vtvVodState: (cur && cur.vtvVodState === 'ready') ? 'ready' : 'loading'
    };
    pushRoute(route);
  }

  function matchFocusFallback(detail) {
    var hasStreams = !!(detail && detail.streams && detail.streams.length);
    return hasStreams ? '#nf-main .nf-stream-item-active, #nf-match-play' : '#nf-match-retry, #nf-match-back';
  }

  function renderSportsMatchDetail(route, detail, opts) {
    if (!currentRoute || currentRoute !== route) return;
    var o = opts || {};
    var handlers = {
      onPlay: function (idx, s) {
        route.streamIdx = idx;
        launchSportsPlayer(detail, idx);
      },
      onSelectStream: function (idx) { route.streamIdx = idx; },
      onRetry: function () { reloadSportsMatchDetail(route, true); },
      onBack: goBack,
      reminded: WGT_STORAGE && WGT_STORAGE.isSportsReminded ? WGT_STORAGE.isSportsReminded(detail.id || route.matchId) : false,
      onToggleRemind: function (d) {
        var on = toggleSportsReminder(d);
        showToast(on ? '\ud83d\udd14 \u0110\u00e3 \u0111\u1eb7t nh\u1eafc tr\u1eadn' : '\u0110\u00e3 h\u1ee7y nh\u1eafc tr\u1eadn');
        return on;
      },
      highlights: route.highlights || [],
      vtvVod: route.vtvVod || [],
      onOpenHighlight: function (hl) { openHighlightOverlayForRoute(route, hl); },
      onOpenVtvVod: handleOpenVtvVod,
      isStreamFailed: (WGT_SPORTS_API && WGT_SPORTS_API.isStreamFailed) ? function (url) { return WGT_SPORTS_API.isStreamFailed(url); } : null,
      selectedStreamIdx: typeof route.streamIdx === 'number' ? route.streamIdx : 0
    };
    WGT_SPORTS_VIEWS.renderSportsMatch(detail, handlers);
    var fallback = matchFocusFallback(detail);
    if (o.savedFocus) WGT_REMOTE.restoreFocusState(o.savedFocus, fallback);
    else WGT_REMOTE.focusSelector(fallback);
  }

  function shouldPollSportsDetail(detail) {
    if (!detail) return false;
    var st = detail.status;
    if (st === 'live' || st === 'halftime') return true;
    if (st === 'scheduled') {
      var stMs = Number(detail.startTimeMs);
      var now = sportsNow();
      if (!isFinite(stMs) || stMs <= 0) return false;
      return (stMs - now) <= 30 * 60 * 1000 && (now - stMs) <= 3 * 60 * 60 * 1000;
    }
    return false;
  }

  function scheduleSportsDetailPoll(route) {
    clearSportsTimer();
    if (!route || route.type !== 'sportsMatch' || currentRoute !== route) return;
    if (document.hidden) return;
    if (!route.__detail || !shouldPollSportsDetail(route.__detail)) return;
    sportsTimer = setTimeout(function () {
      sportsTimer = null;
      if (!currentRoute || currentRoute.type !== 'sportsMatch' || currentRoute !== route) return;
      if (document.hidden) return;
      if (WGT_PLAYER.isActive && WGT_PLAYER.isActive()) {
        scheduleSportsDetailPoll(route);
        return;
      }
      pollSportsMatchDetail(route);
    }, SPORTS_DETAIL_POLL_MS);
  }

  function pollSportsMatchDetail(route) {
    if (!currentRoute || currentRoute.type !== 'sportsMatch' || currentRoute !== route) return;
    clearSportsTimer();
    abortHandleList(sportsDataAborts);
    var myToken = ++sportsReqToken;
    var handle = WGT_SPORTS_API.fetchMatchDetail(route.match, function (detail) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sportsMatch' || currentRoute !== route) return;
      if (!detail) return;
      var prevSig = route.__detailSig || sportsDetailSig(route.__detail);
      var nextSig = sportsDetailSig(detail);
      if (nextSig === prevSig) {
        scheduleSportsDetailPoll(route);
        return;
      }
      route.match = detail;
      route.__detail = detail;
      route.__detailSig = nextSig;
      if (WGT_PLAYER.isActive && WGT_PLAYER.isActive()) {
        scheduleSportsDetailPoll(route);
        return;
      }
      var updated = false;
      if (WGT_SPORTS_VIEWS.updateSportsMatchLive) updated = WGT_SPORTS_VIEWS.updateSportsMatchLive(detail);
      if (!updated) {
        var saved = WGT_REMOTE.captureFocusState();
        renderSportsMatchDetail(route, detail, { savedFocus: saved });
      }
      scheduleSportsDetailPoll(route);
    }, function () {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sportsMatch' || currentRoute !== route) return;
      if (route.__detail) scheduleSportsDetailPoll(route);
    }, { bypassCache: true, forceRefresh: true });
    trackSportsHandle(handle, false);
  }

  function fetchSportsDetailNow(route, myToken, force, restoring) {
    var reqOpts = force ? { bypassCache: true, forceRefresh: true } : {};
    var handle = WGT_SPORTS_API.fetchMatchDetail(route.match, function (detail) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sportsMatch' || currentRoute !== route) return;
      route.match = detail;
      route.__detail = detail;
      route.__detailSig = sportsDetailSig(detail);
      var saved = restoring && route.savedFocus ? route.savedFocus : null;
      renderSportsMatchDetail(route, detail, { savedFocus: saved });
      if (route.autoPlay && detail.streams && detail.streams.length) {
        route.autoPlay = false;
        route.streamIdx = 0;
        launchSportsPlayer(detail, 0);
      }
      scheduleSportsDetailPoll(route);
    }, function (err) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sportsMatch' || currentRoute !== route) return;
      WGT_SPORTS_VIEWS.renderSportsMatchError(err, {
        onRetry: function () { reloadSportsMatchDetail(route, true); },
        onBack: goBack
      });
      WGT_REMOTE.focusSelector('#nf-match-retry');
    }, reqOpts);
    trackSportsHandle(handle, false);
  }

  function loadSportsMatchRoute(route, restoring) {
    setActiveRail('sports');
    clearSportsTimer();
    abortSportsRequest();
    if (!route.highlights) route.highlights = [];
    if (!route.highlightsState) route.highlightsState = 'loading';
    if (!route.vtvVod) route.vtvVod = [];
    if (!route.vtvVodState) route.vtvVodState = 'loading';
    route.__hlRequested = route.highlightsState === 'ready' || route.highlightsState === 'error';
    route.__vodRequested = route.vtvVodState === 'ready';
    ensureSportsAuxForRoute(route);
    if (!restoring || !route.__detail) {
      WGT_SPORTS_VIEWS.renderSportsMatchLoading(route.match);
    }
    var myToken = ++sportsReqToken;
    fetchSportsDetailNow(route, myToken, false, !!restoring);
  }

  function reloadSportsMatchDetail(route, force) {
    clearSportsTimer();
    abortHandleList(sportsDataAborts);
    var myToken = ++sportsReqToken;
    WGT_SPORTS_VIEWS.renderSportsMatchLoading(route.match);
    WGT_REMOTE.focusSelector('#nf-match-retry, #nf-match-back');
    fetchSportsDetailNow(route, myToken, !!force, false);
  }

  function launchSportsPlayer(detail, streamIdx) {
    var streams = (detail && detail.streams) || [];
    if (!streams.length) {
      showToast('Ch\u01b0a c\u00f3 lu\u1ed3ng BLV cho tr\u1eadn n\u00e0y');
      return;
    }
    var idx = typeof streamIdx === 'number' && streamIdx >= 0 && streamIdx < streams.length ? streamIdx : 0;
    if (WGT_SPORTS_API && WGT_SPORTS_API.isStreamFailed && WGT_SPORTS_API.isStreamFailed(streams[idx].url)) {
      for (var alt = 0; alt < streams.length; alt++) {
        if (!WGT_SPORTS_API.isStreamFailed(streams[alt].url)) {
          idx = alt;
          showToast('BLV v\u1eeba l\u1ed7i, chuy\u1ec3n sang ' + (streams[alt].label || ('BLV ' + (alt + 1))));
          break;
        }
      }
    }
    var chosenStream = streams[idx];
    var payload = WGT_SPORTS_PARSER.toPlayerDetail(detail, idx);
    var meta = payload.liveMeta || {
      scoreText: '', minute: null, round: '', sportLabel: '', leagueName: '', matchId: ''
    };
    meta.onRefreshStream = function (oldUrl, done) {
      if (WGT_SPORTS_API && WGT_SPORTS_API.markStreamFailed) WGT_SPORTS_API.markStreamFailed(oldUrl);
      var called = false;
      function finishFresh(fresh) {
        if (called) return;
        called = true;
        if (!fresh || !fresh.streams || !fresh.streams.length) {
          done(null);
          return;
        }
        var fs = fresh.streams;
        var same = null;
        for (var i = 0; i < fs.length; i++) {
          if (chosenStream && ((chosenStream.id && fs[i].id === chosenStream.id) || fs[i].url === oldUrl)) {
            same = fs[i];
            break;
          }
        }
        if (!same && idx < fs.length) same = fs[idx];
        if (same && same.url && same.url !== oldUrl) {
          done({ url: same.url, stream: same, detail: fresh });
        } else {
          done(null);
        }
      }
      if (!WGT_SPORTS_API || !WGT_SPORTS_API.fetchMatchDetail) {
        done(null);
        return;
      }
      WGT_SPORTS_API.fetchMatchDetail(detail, finishFresh, function () {
        if (!called) {
          called = true;
          done(null);
        }
      }, { bypassCache: true, forceRefresh: true });
    };
    payload.liveMeta = meta;
    WGT_PLAYER.open(payload, idx, 0, 0, {
      onFocusRequest: function (sel) {
        WGT_REMOTE.focusSelector(sel);
      },
      onClose: function () {
        renderRoute(currentRoute, true);
      },
      liveMeta: meta
    });
  }

  function launchPlayer(detail, serverIdx, epIndex, resumeSec) {
    if (detail && detail.providerId === 'animevietsub' && typeof WGT_API !== 'undefined' && WGT_API && typeof WGT_API.prewarmEpisode === 'function') {
      var srv = detail.servers && detail.servers[serverIdx || 0];
      var ep = srv && srv.episodes && srv.episodes[epIndex || 0];
      if (ep && ep.embed) {
        try { WGT_API.prewarmEpisode(ep.embed); } catch (e) {}
      }
    }
    WGT_PLAYER.open(detail, serverIdx, epIndex, resumeSec, {
      onFocusRequest: function (sel) {
        WGT_REMOTE.focusSelector(sel);
      },
      onClose: function () {
        renderRoute(currentRoute, true);
      }
    });
  }

  function quickPlayCard(card, resumeEntry) {
    if (!card || !card.slug) return;
    WGT_VIEWS.renderLoading('\u0110ang m\u1edf ' + card.title + '...');
    WGT_API.fetchDetail(
      card.slug,
      card.providerId,
      function (detail) {
        if (!detail || !detail.servers || !detail.servers.length) {
          showToast('B\u1ed9 n\u00e0y ch\u01b0a c\u00f3 t\u1eadp ph\u00e1t.');
          renderRoute(currentRoute, true);
          return;
        }
        var sIdx = resumeEntry ? (resumeEntry.serverIdx || 0) : 0;
        var eIdx = resumeEntry ? (resumeEntry.epIndex || 0) : 0;
        var pos = resumeEntry ? (resumeEntry.positionSec || 0) : 0;
        launchPlayer(detail, sIdx, eIdx, pos);
      },
      function (err) {
        showToast(err || 'Kh\u00f4ng m\u1edf \u0111\u01b0\u1ee3c video');
        renderRoute(currentRoute, true);
      }
    );
  }

  function pushRoute(route, replace) {
    if (typeof WGT_SPORTS_VIEWS !== 'undefined' && WGT_SPORTS_VIEWS.isHighlightOverlayOpen && WGT_SPORTS_VIEWS.isHighlightOverlayOpen()) {
      WGT_SPORTS_VIEWS.closeHighlightOverlay();
    }
    clearSportsTimer();
    abortSportsRequest();
    if (typeof WGT_FRANCHISE !== 'undefined' && WGT_FRANCHISE.cancelActive) {
      WGT_FRANCHISE.cancelActive();
    }
    if (!replace && currentRoute) {
      currentRoute.savedFocus = WGT_REMOTE.captureFocusState();
      navStack.push(currentRoute);
      // Cap Detail back stack depth to max 10 consecutive detail routes
      var detailCount = 0;
      for (var d = navStack.length - 1; d >= 0; d--) {
        if (navStack[d] && navStack[d].type === 'detail') {
          detailCount++;
          if (detailCount > 10) {
            navStack.splice(d, 1);
          }
        } else {
          break;
        }
      }
      if (navStack.length > 25) navStack.shift();
    }
    currentRoute = route;
    WGT_REMOTE.setRailExpanded(false);
    WGT_REMOTE.setScrollY(0);
    renderRoute(route, false);
  }

  function goBack() {
    if (WGT_REMOTE.isModalOpen()) {
      closeExitModal();
      return;
    }
    if (typeof WGT_SPORTS_VIEWS !== 'undefined' && WGT_SPORTS_VIEWS.isHighlightOverlayOpen && WGT_SPORTS_VIEWS.isHighlightOverlayOpen()) {
      WGT_SPORTS_VIEWS.closeHighlightOverlay();
      return;
    }
    if (WGT_PLAYER.isActive()) {
      WGT_PLAYER.close();
      return;
    }
    if (typeof WGT_FRANCHISE !== 'undefined' && WGT_FRANCHISE.cancelActive) {
      WGT_FRANCHISE.cancelActive();
    }
    clearSportsTimer();
    abortSportsRequest();
    if (navStack.length > 0) {
      currentRoute = navStack.pop();
      WGT_REMOTE.setRailExpanded(false);
      renderRoute(currentRoute, true);
      return;
    }
    if (currentRoute && currentRoute.type !== 'home') {
      pushRoute({ type: 'home' }, true);
      return;
    }
    openExitModal();
  }

  function paintHome(homeData, restoreFocus, savedFocus) {
    updateProviderBadge(homeData.providerId);
    WGT_VIEWS.renderHome(
      homeData,
      WGT_STORAGE.getHistory(),
      WGT_STORAGE.getMyList(),
      {
        onQuickPlay: function (card) {
          var prog = WGT_STORAGE.getSavedProgress(card.slug, card.providerId);
          quickPlayCard(card, prog);
        },
        onResumeItem: function (item) {
          quickPlayCard(item, item);
        },
        onToggleMyList: function (card) {
          var nowSaved = WGT_STORAGE.toggleMyList(card);
          showToast(nowSaved ? '\u0110\u00e3 th\u00eam v\u00e0o Danh s\u00e1ch c\u1ee7a t\u00f4i' : '\u0110\u00e3 x\u00f3a kh\u1ecfi Danh s\u00e1ch c\u1ee7a t\u00f4i');
          return nowSaved;
        },
        onOpenDetail: function (card) {
          pushRoute({ type: 'detail', slug: card.slug, providerId: card.providerId });
        },
        onOpenMyList: function () {
          pushRoute({ type: 'mylist' });
        },
        onOpenCategory: function (cat, title, page) {
          var railKey = cat === 'series' ? 'newest' : cat;
          pushRoute({ type: 'category', category: cat, title: title, page: page || 1, rail: railKey });
        }
      }
    );
    if (restoreFocus && savedFocus) {
      WGT_REMOTE.restoreFocusState(savedFocus, '#nf-hero-play, #nf-main .nf-card');
    } else {
      WGT_REMOTE.focusHomeCell(0, 0);
    }
  }

  function renderRoute(route, restoring) {
    if (!route) return;

    if (route.type === 'home') {
      setActiveRail('home');
      var homeFresh = homeCache && homeCache.fetchedAt && (Date.now() - homeCache.fetchedAt) < HOME_CACHE_TTL_MS;
      if (homeCache && homeFresh && homeCache.providerId === WGT_API.getProviderId()) {
        paintHome(homeCache, !!restoring, route.savedFocus);
        return;
      }
      WGT_VIEWS.renderSkeleton('home');
      WGT_API.fetchHomeShelves(
        function (homeData) {
          homeCache = homeData;
          paintHome(homeData, !!restoring, route.savedFocus);
        },
        function (err) {
          WGT_VIEWS.renderError(
            'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c danh s\u00e1ch Anime',
            err,
            function () { homeCache = null; renderRoute(route, false); },
            function () { pushRoute({ type: 'settings' }); }
          );
          WGT_REMOTE.focusSelector('#nf-btn-retry');
        }
      );
      return;
    }

    if (route.type === 'mylist') {
      setActiveRail('mylist');
      var myItems = WGT_STORAGE.getMyList();
      WGT_VIEWS.renderGrid(
        {
          title: 'Danh s\u00e1ch c\u1ee7a t\u00f4i (' + myItems.length + ')',
          items: myItems,
          pagination: { currentPage: 1, totalPages: 1 }
        },
        'Danh s\u00e1ch c\u1ee7a t\u00f4i',
        {
          emptyMessage: 'Ch\u01b0a c\u00f3 anime n\u00e0o trong Danh s\u00e1ch c\u1ee7a t\u00f4i. V\u00e0o trang chi ti\u1ebft phim v\u00e0 b\u1ea5m "+ Danh s\u00e1ch c\u1ee7a t\u00f4i" \u0111\u1ec3 l\u01b0u.',
          onOpenDetail: function (card) {
            pushRoute({ type: 'detail', slug: card.slug, providerId: card.providerId });
          }
        }
      );
      if (restoring && route.savedFocus) {
        WGT_REMOTE.restoreFocusState(route.savedFocus, '#nf-main .nf-card, #rail-mylist');
      } else {
        WGT_REMOTE.focusSelector('#nf-main .nf-card, #rail-mylist');
      }
      return;
    }

    if (route.type === 'category') {
      setActiveRail(route.rail || route.category || '');
      WGT_VIEWS.renderSkeleton('grid');
      WGT_API.fetchCatalog(
        route.category,
        route.page || 1,
        null,
        function (listData) {
          updateProviderBadge(listData.providerId);
          WGT_VIEWS.renderGrid(listData, route.title, {
            onOpenDetail: function (card) {
              pushRoute({ type: 'detail', slug: card.slug, providerId: card.providerId });
            },
            onPageChange: function (nextPage) {
              pushRoute({
                type: 'category',
                category: route.category,
                title: route.title,
                page: nextPage,
                rail: route.rail
              }, true);
            }
          });
          if (restoring && route.savedFocus) {
            WGT_REMOTE.restoreFocusState(route.savedFocus, '#nf-main .nf-card');
          } else {
            WGT_REMOTE.focusSelector('#nf-main .nf-card');
          }
        },
        function (err) {
          WGT_VIEWS.renderError(
            'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c danh m\u1ee5c',
            err,
            function () { renderRoute(route, false); },
            function () { pushRoute({ type: 'settings' }); }
          );
          WGT_REMOTE.focusSelector('#nf-btn-retry');
        }
      );
      return;
    }

    if (route.type === 'search') {
      setActiveRail('search');
      var q = route.query || '';
      var handlers = {
        onSubmit: function (newQuery) {
          var clean = String(newQuery || '').replace(/^\s+|\s+$/g, '');
          if (!clean) {
            showToast('Nh\u1eadp t\u00ean anime c\u1ea7n t\u00ecm');
            return;
          }
          WGT_STORAGE.saveRecentSearch(clean);
          pushRoute({ type: 'search', query: clean }, true);
        },
        onOpenDetail: function (card) {
          pushRoute({ type: 'detail', slug: card.slug, providerId: card.providerId });
        },
        onClearRecent: function () {
          WGT_STORAGE.clearRecentSearches();
          showToast('\u0110\u00e3 x\u00f3a l\u1ecbch s\u1eed t\u00ecm ki\u1ebfm');
          renderRoute(route, false);
        }
      };

      if (!q) {
        WGT_VIEWS.renderSearch('', WGT_STORAGE.getRecentSearches(), null, handlers);
        WGT_REMOTE.focusSelector('#nf-search-input');
        return;
      }
      WGT_VIEWS.renderLoading('\u0110ang t\u00ecm "' + q + '" tr\u00ean c\u1ea3 3 ngu\u1ed3n...');
      WGT_API.searchAnime(
        q,
        function (res) {
          WGT_VIEWS.renderSearch(q, WGT_STORAGE.getRecentSearches(), res, handlers);
          if (restoring && route.savedFocus) {
            WGT_REMOTE.restoreFocusState(route.savedFocus, res.items && res.items.length ? '#nf-main .nf-card' : '#nf-search-input');
          } else {
            WGT_REMOTE.focusSelector(res.items && res.items.length ? '#nf-main .nf-card' : '#nf-search-input');
          }
        },
        function () {
          WGT_VIEWS.renderSearch(q, WGT_STORAGE.getRecentSearches(), { items: [] }, handlers);
          WGT_REMOTE.focusSelector('#nf-search-input');
        }
      );
      return;
    }

    if (route.type === 'detail') {
      setActiveRail('');
      if (typeof WGT_FRANCHISE !== 'undefined' && WGT_FRANCHISE.cancelActive) {
        WGT_FRANCHISE.cancelActive();
      }
      var reqSlug = route.slug;
      WGT_VIEWS.renderSkeleton('detail');
      WGT_API.fetchDetail(
        route.slug,
        route.providerId,
        function (detail) {
          if (!currentRoute || currentRoute.type !== 'detail' || currentRoute.slug !== reqSlug) {
            return;
          }
          updateProviderBadge(detail.providerId);
          var savedProg = WGT_STORAGE.getSavedProgress(detail.slug, detail.providerId);
          var sIdx = typeof route.serverIdx === 'number'
            ? route.serverIdx
            : (savedProg ? (savedProg.serverIdx || 0) : 0);

          WGT_VIEWS.renderDetail(detail, savedProg, sIdx, {
            onPlay: function (srvIdx, epIdx, resumeSec) {
              launchPlayer(detail, srvIdx, epIdx, resumeSec);
            },
            onSelectServer: function (nextSrvIdx) {
              route.serverIdx = nextSrvIdx;
              route.tabIdx = 0;
              renderRoute(route, false);
            },
            onToggleMyList: function () {
              var added = WGT_STORAGE.toggleMyList(detail);
              showToast(added ? '\u0110\u00e3 th\u00eam v\u00e0o Danh s\u00e1ch c\u1ee7a t\u00f4i' : '\u0110\u00e3 b\u1ecf kh\u1ecfi Danh s\u00e1ch c\u1ee7a t\u00f4i');
              return added;
            },
            onSelectTab: function (tIdx) {
              route.tabIdx = tIdx;
            },
            onBack: goBack
          }, route.tabIdx);

          if (restoring && route.savedFocus && (!route.savedFocus.id || route.savedFocus.id.indexOf('nf-franchise-') !== 0)) {
            WGT_REMOTE.restoreFocusState(route.savedFocus, '#nf-detail-play, #nf-main .nf-ep-btn');
          } else {
            WGT_REMOTE.focusSelector('#nf-detail-play, #nf-main .nf-ep-btn');
          }

          // Load Franchise / Seasons bar asynchronously AFTER Detail renders
          if (typeof WGT_FRANCHISE !== 'undefined' && WGT_FRANCHISE.loadForDetail) {
            WGT_FRANCHISE.loadForDetail(detail, function (parts) {
              if (!currentRoute || currentRoute.type !== 'detail' || currentRoute.slug !== reqSlug) {
                return;
              }
              function paintFranchiseBar(keepFocusOnSort) {
                var sortMode = WGT_STORAGE.getFranchiseSort ? WGT_STORAGE.getFranchiseSort() : 'default';
                WGT_VIEWS.updateDetailFranchise(
                  parts,
                  function (part) {
                    if (!part || part.isCurrent) return;
                    pushRoute({ type: 'detail', slug: part.slug, providerId: part.source });
                  },
                  WGT_REMOTE.getCurrentEl ? WGT_REMOTE.getCurrentEl() : null,
                  {
                    sortMode: sortMode,
                    onToggleSort: function (nextMode) {
                      if (WGT_STORAGE.setFranchiseSort) {
                        WGT_STORAGE.setFranchiseSort(nextMode);
                      }
                      paintFranchiseBar(true);
                    }
                  }
                );
                if (keepFocusOnSort) {
                  WGT_REMOTE.focusSelector('#nf-franchise-sort');
                }
              }

              paintFranchiseBar(false);
              // If returning via Back from a franchise part and user had focused a franchise button
              if (restoring && route.savedFocus && route.savedFocus.id && route.savedFocus.id.indexOf('nf-franchise-') === 0) {
                WGT_REMOTE.restoreFocusState(route.savedFocus, '#nf-franchise-bar .nf-btn-active, #nf-detail-play');
              }
            });
          }
        },
        function (err) {
          WGT_VIEWS.renderError(
            'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c chi ti\u1ebft phim',
            err,
            function () { renderRoute(route, false); },
            function () { pushRoute({ type: 'settings' }); }
          );
          WGT_REMOTE.focusSelector('#nf-btn-retry');
        }
      );
      return;
    }

    if (route.type === 'sports') {
      loadSportsRoute(route, !!restoring);
      return;
    }

    if (route.type === 'sportsMatch') {
      loadSportsMatchRoute(route, !!restoring);
      return;
    }

    if (route.type === 'settings') {
      setActiveRail('settings');
      WGT_VIEWS.renderSettings(WGT_API.getProviderId(), WGT_STORAGE.getTheme(), {
        onSelectTheme: function (themeId) {
          var applied = WGT_STORAGE.setTheme(themeId);
          showToast('\u0110\u00e3 \u0111\u1ed5i giao di\u1ec7n: ' + (applied === 'crunchyroll' ? 'Crunchyroll Cam' : 'Netflix \u0110\u1ecf'));
          renderRoute(route, false);
          WGT_REMOTE.focusSelector('#nf-theme-' + applied);
        },
        onSelectProvider: function (pid) {
          var def = WGT_API.setProviderId(pid);
          homeCache = null;
          updateProviderBadge(def.id);
          showToast('\u0110\u00e3 chuy\u1ec3n sang ngu\u1ed3n ' + def.name);
          renderRoute(route, false);
        },
        onSaveHubBase: function (url) {
          var saved = WGT_API.setHubBase(url);
          if (typeof WGT_API.clearCache === 'function') WGT_API.clearCache();
          homeCache = null;
          showToast('\u0110\u00e3 l\u01b0u Hub AnimeVietSub: ' + saved);
          var input = document.getElementById('nf-hub-base-input');
          if (input) input.value = saved;
          return saved;
        },
        onClearHistory: function () {
          WGT_STORAGE.clearHistory();
          showToast('\u0110\u00e3 x\u00f3a to\u00e0n b\u1ed9 l\u1ecbch s\u1eed xem');
        },
        onClearMyList: function () {
          WGT_STORAGE.clearMyList();
          showToast('\u0110\u00e3 x\u00f3a Danh s\u00e1ch c\u1ee7a t\u00f4i');
        },
        onTogglePref: function (key, value) {
          WGT_STORAGE.setPref(key, value);
          showToast(value ? 'B\u1eadt: ' + (key === 'autoNextEp' ? 'T\u1ef1 chuy\u1ec3n t\u1eadp' : 'T\u1ef1 b\u1ecf qua Intro') : 'T\u1eaft: ' + (key === 'autoNextEp' ? 'T\u1ef1 chuy\u1ec3n t\u1eadp' : 'T\u1ef1 b\u1ecf qua Intro'));
          renderRoute(route, false);
          WGT_REMOTE.focusSelector('#nf-pref-' + (key === 'autoNextEp' ? 'autonext' : 'autointro'));
        }
      });
      WGT_REMOTE.focusSelector('#nf-theme-' + WGT_STORAGE.getTheme() + ', #nf-main .nf-btn');
    }
  }

  function bindRailAndModal() {
    var routesMap = {
      search: function () { pushRoute({ type: 'search', query: '' }); },
      home: function () { navStack = []; pushRoute({ type: 'home' }, true); },
      newest: function () { pushRoute({ type: 'category', category: 'series', title: 'Anime M\u1edbi C\u1eadp Nh\u1eadt', page: 1, rail: 'newest' }); },
      japan: function () { pushRoute({ type: 'category', category: 'japan', title: 'Anime Nh\u1eadt B\u1ea3n', page: 1, rail: 'japan' }); },
      china: function () { pushRoute({ type: 'category', category: 'china', title: 'Ho\u1ea1t H\u00ecnh Trung Qu\u1ed1c', page: 1, rail: 'china' }); },
      mylist: function () { pushRoute({ type: 'mylist' }); },
      sports: function () {
        var lid = WGT_STORAGE.getSportsLeague ? WGT_STORAGE.getSportsLeague() : 'epl';
        pushRoute({ type: 'sports', leagueId: lid });
      },
      settings: function () { pushRoute({ type: 'settings' }); }
    };

    var btns = document.querySelectorAll('#nf-rail-menu .nf-rail-btn');
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var key = btn.getAttribute('data-route');
          if (routesMap[key]) routesMap[key]();
        });
      })(btns[i]);
    }

    var cBtn = document.getElementById('nf-modal-confirm');
    var xBtn = document.getElementById('nf-modal-cancel');
    if (cBtn) cBtn.addEventListener('click', exitApp);
    if (xBtn) xBtn.addEventListener('click', closeExitModal);
  }

  function dismissBootSplash() {
    var boot = document.getElementById('nf-boot');
    if (!boot) return;
    setTimeout(function () {
      boot.className = 'nf-boot-out';
    }, 700);
    setTimeout(function () {
      boot.className = 'nf-boot-out nf-boot-done';
      boot.style.display = 'none';
    }, 1000);
  }

  function init() {
    dismissBootSplash();
    WGT_STORAGE.migrate();
    WGT_STORAGE.applyTheme(WGT_STORAGE.getTheme());
    updateProviderBadge(WGT_API.getProviderId());
    startClock();
    if (document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          clearSportsTimer();
          abortSportsRequest();
          if (typeof WGT_STORAGE.flush === 'function') {
            WGT_STORAGE.flush();
          }
        }
      }, false);
    }
    WGT_PLAYER.bindControls();
    bindRailAndModal();
    WGT_REMOTE.init({
      onBack: goBack,
      onSearch: function () { pushRoute({ type: 'search', query: '' }); },
      onHome: function () { navStack = []; pushRoute({ type: 'home' }, true); },
      onFocusChange: function (el, rowIdx, colIdx) {
        WGT_VIEWS.handleFocusChange(el, rowIdx, colIdx);
      }
    });
    pushRoute({ type: 'home' }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
