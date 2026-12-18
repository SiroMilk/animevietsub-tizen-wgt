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
  var sportsAbort = null;
  var sportsReqToken = 0;
  var SPORTS_REFRESH_MS = (WGT_CONFIG.sports && WGT_CONFIG.sports.refreshMs) || 30000;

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

  // ---- Sports (Siêu Thể Thao v2.4.0) ----
  function clearSportsTimer() {
    if (sportsTimer) {
      clearTimeout(sportsTimer);
      sportsTimer = null;
    }
  }

  function abortSportsRequest() {
    sportsReqToken++;
    if (sportsAbort && sportsAbort.abort) {
      try { sportsAbort.abort(); } catch (e) {}
    }
    sportsAbort = null;
  }

  function sportsSig(res) {
    var items = (res && res.items) || [];
    var parts = [];
    for (var i = 0; i < items.length; i++) {
      var m = items[i] || {};
      var sc = m.score ? (m.score.home + ':' + m.score.away) : '';
      parts.push([m.id, m.status, m.minute === null || typeof m.minute === 'undefined' ? '' : m.minute, sc, m.startTimeMs].join('|'));
    }
    return (res && res.stale ? '1' : '0') + '#' + parts.join(';');
  }

  function renderSportsHubResult(res, route, savedFocus, restoring) {
    route.__sportsData = res;
    route.__sportsSig = sportsSig(res);
    WGT_SPORTS_VIEWS.renderSportsHub(
      { leagueId: res.leagueId, items: res.items || [], stale: !!res.stale },
      { leagueId: route.leagueId, activeTab: route.leagueId },
      {
        onSelectLeague: function (id) { selectSportsLeague(id); },
        onOpenMatch: function (match) { openSportsMatch(match); },
        onRetry: function () { renderRoute(currentRoute || route, false); }
      }
    );
    if (restoring && savedFocus) {
      WGT_REMOTE.restoreFocusState(savedFocus, '#nf-main .nf-sports-tab-active, #nf-main .nf-sports-card');
    } else {
      WGT_REMOTE.focusSelector('#nf-main .nf-sports-tab-active, #nf-main .nf-sports-card');
    }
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
    abortSportsRequest();
    var leagueId = route.leagueId || 'epl';
    var myToken = ++sportsReqToken;
    sportsAbort = WGT_SPORTS_API.fetchSchedule(leagueId, function (res) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
      sportsAbort = null;
      var nextSig = sportsSig(res);
      if (nextSig === route.__sportsSig) {
        scheduleSportsPoll(route);
        return;
      }
      var saved = WGT_REMOTE.captureFocusState();
      renderSportsHubResult(res, route, saved, true);
      scheduleSportsPoll(route);
    }, function () {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute !== route) return;
      sportsAbort = null;
      if (route.__sportsData) {
        scheduleSportsPoll(route);
      }
    }, { bypassCache: true });
  }

  function loadSportsRoute(route, restoring) {
    setActiveRail('sports');
    clearSportsTimer();
    abortSportsRequest();
    var leagueId = route.leagueId || (WGT_STORAGE.getSportsLeague ? WGT_STORAGE.getSportsLeague() : 'epl');
    route.leagueId = leagueId;
    if (!restoring || !route.__sportsData) {
      WGT_SPORTS_VIEWS.renderSportsLoading(leagueId);
    }
    var myToken = ++sportsReqToken;
    sportsAbort = WGT_SPORTS_API.fetchSchedule(leagueId, function (res) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
      sportsAbort = null;
      renderSportsHubResult(res, route, route.savedFocus, restoring);
      scheduleSportsPoll(route);
    }, function (err) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sports' || currentRoute !== route) return;
      sportsAbort = null;
      WGT_SPORTS_VIEWS.renderSportsError(leagueId, err, {
        onRetry: function () { renderRoute(currentRoute, false); }
      });
      WGT_REMOTE.focusSelector('#nf-sports-retry');
    });
  }

  function selectSportsLeague(id) {
    var leagueId = WGT_STORAGE.setSportsLeague ? WGT_STORAGE.setSportsLeague(id) : id;
    clearSportsTimer();
    abortSportsRequest();
    if (currentRoute && currentRoute.type === 'sports') {
      pushRoute({ type: 'sports', leagueId: leagueId }, true);
    } else {
      pushRoute({ type: 'sports', leagueId: leagueId });
    }
  }

  function openSportsMatch(match) {
    if (!match) return;
    var lid = match.leagueId || (currentRoute && currentRoute.leagueId) || 'epl';
    pushRoute({ type: 'sportsMatch', matchId: match.id, leagueId: lid, match: match, streamIdx: 0 });
  }

  function renderSportsMatchDetail(route, detail) {
    WGT_SPORTS_VIEWS.renderSportsMatch(detail, {
      onPlay: function (streamIdx) { launchSportsPlayer(detail, streamIdx); },
      onRetry: function () { renderRoute(currentRoute || route, false); },
      onBack: goBack
    });
    var hasStreams = !!(detail && detail.streams && detail.streams.length);
    if (hasStreams) {
      WGT_REMOTE.focusSelector('#nf-main .nf-stream-item-active, #nf-match-play');
    } else {
      WGT_REMOTE.focusSelector('#nf-match-retry, #nf-match-back');
    }
  }

  function loadSportsMatchRoute(route, restoring) {
    setActiveRail('sports');
    clearSportsTimer();
    abortSportsRequest();
    if (!restoring) {
      WGT_SPORTS_VIEWS.renderSportsMatchLoading(route.match);
    }
    var myToken = ++sportsReqToken;
    sportsAbort = WGT_SPORTS_API.fetchMatchDetail(route.match, function (detail) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sportsMatch' || currentRoute !== route) return;
      sportsAbort = null;
      route.__detail = detail;
      renderSportsMatchDetail(route, detail);
    }, function (err) {
      if (myToken !== sportsReqToken) return;
      if (!currentRoute || currentRoute.type !== 'sportsMatch' || currentRoute !== route) return;
      sportsAbort = null;
      WGT_SPORTS_VIEWS.renderSportsMatchError(err, {
        onRetry: function () { renderRoute(currentRoute || route, false); },
        onBack: goBack
      });
      WGT_REMOTE.focusSelector('#nf-match-retry');
    });
  }

  function launchSportsPlayer(detail, streamIdx) {
    var idx = typeof streamIdx === 'number' ? streamIdx : 0;
    var payload = WGT_SPORTS_PARSER.toPlayerDetail(detail, idx);
    WGT_PLAYER.open(payload, idx, 0, 0, {
      onFocusRequest: function (sel) {
        WGT_REMOTE.focusSelector(sel);
      },
      onClose: function () {
        renderRoute(currentRoute, true);
      }
    });
  }

  function launchPlayer(detail, serverIdx, epIndex, resumeSec) {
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

  function init() {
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
