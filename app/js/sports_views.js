/*
 * AnimeTV v2.5.0 - Sports Views v2 (Strict ES5, DOM API only for source data)
 * Renders the multi-sport Siêu Thể Thao hub (sport/league/day chips, live hero,
 * ScoreBat highlights row, VTV Go VOD row), the match page v2 and the
 * highlight iframe overlay. Security: never uses innerHTML with source data.
 */

var WGT_SPORTS_VIEWS = (function () {
  var activeMatch = null;
  var overlayState = null;
  var DAY_MS = 24 * 60 * 60 * 1000;

  function root() {
    return document.getElementById('nf-main');
  }

  function releaseHomeNav() {
    if (typeof WGT_REMOTE !== 'undefined' && WGT_REMOTE && WGT_REMOTE.clearHomeGrid) {
      WGT_REMOTE.clearHomeGrid();
    }
  }

  function clearNode(node) {
    if (!node) return;
    // Sports routes replace #nf-main: must release Home grid fast-path or D-pad stays trapped in detached Home rows.
    releaseHomeNav();
    node.className = '';
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function mk(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (typeof text !== 'undefined' && text !== null) n.textContent = String(text);
    return n;
  }

  function attr(n, k, v) {
    if (n && n.setAttribute) n.setAttribute(k, String(v));
  }

  function isArray(v) {
    return Object.prototype.toString.call(v) === '[object Array]';
  }

  function sportsCfg() {
    return (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG && WGT_CONFIG.sports) || {};
  }

  function brandName() {
    return sportsCfg().brand || 'Si\u00eau Th\u1ec3 Thao';
  }

  function formatKickoff(ms) {
    if (typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.formatKickoff) {
      return WGT_SPORTS_PARSER.formatKickoff(ms);
    }
    return { time: '--:--', date: '--/--' };
  }

  function dayKey(ms) {
    if (typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.dayKeyGmt7) {
      return WGT_SPORTS_PARSER.dayKeyGmt7(ms);
    }
    var t = Number(ms);
    if (!isFinite(t) || t <= 0) return '';
    var d = new Date(t + 7 * 60 * 60 * 1000);
    var mm = d.getUTCMonth() + 1;
    var dd = d.getUTCDate();
    return d.getUTCFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
  }

  function isSameGmt7Day(ms, nowMs) {
    if (typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.isSameGmt7Day) {
      return WGT_SPORTS_PARSER.isSameGmt7Day(ms, nowMs);
    }
    var a = dayKey(ms);
    return !!a && a === dayKey(nowMs);
  }

  function parseDayKeyUtc(key) {
    var p = String(key || '').split('-');
    if (p.length !== 3) return NaN;
    return Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function dayDiff(key, now) {
    var k = parseDayKeyUtc(key);
    var t = parseDayKeyUtc(dayKey(now));
    if (!isFinite(k) || !isFinite(t)) return NaN;
    return Math.round((k - t) / DAY_MS);
  }

  function targetDayKey(dayValue, now) {
    var v = String(dayValue || 'today');
    var today = dayKey(now);
    if (v === 'today') return today;
    if (v === 'yesterday') return dayKey(Number(now) - DAY_MS);
    if (v === 'tomorrow') return dayKey(Number(now) + DAY_MS);
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    return today;
  }

  function dayValueForKey(key, now) {
    var diff = dayDiff(key, now);
    if (diff === 0) return 'today';
    if (diff === -1) return 'yesterday';
    if (diff === 1) return 'tomorrow';
    return key;
  }

  function dayChipLabel(key, now) {
    var diff = dayDiff(key, now);
    if (diff === 0) return 'H\u00f4m nay';
    if (diff === -1) return 'H\u00f4m qua';
    if (diff === 1) return 'Ng\u00e0y mai';
    if (diff > 1) return '+' + diff + ' ng\u00e0y';
    var p = key.split('-');
    return p.length === 3 ? (p[2] + '/' + p[1]) : key;
  }

  function formatStatus(match, now) {
    if (typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.formatStatus) {
      return WGT_SPORTS_PARSER.formatStatus(match, now);
    }
    return '--:--';
  }

  function scoreText(score) {
    if (typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.scoreText) {
      return WGT_SPORTS_PARSER.scoreText(score);
    }
    if (!score || typeof score.home !== 'number' || typeof score.away !== 'number') return '';
    return score.home + ' - ' + score.away;
  }

  function sportLabelFor(match) {
    if (match && match.sportLabel) return match.sportLabel;
    if (typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.sportLabel) {
      return WGT_SPORTS_PARSER.sportLabel(match && match.sport);
    }
    return '';
  }

  function formatShortDate(ms) {
    var t = Number(ms);
    if (!isFinite(t) || t <= 0) return '';
    var d = new Date(t + 7 * 60 * 60 * 1000);
    var dd = d.getUTCDate();
    var mm = d.getUTCMonth() + 1;
    return (dd < 10 ? '0' : '') + dd + '/' + (mm < 10 ? '0' : '') + mm + '/' + d.getUTCFullYear();
  }

  function formatClockShort(ms) {
    var t = Number(ms);
    if (!isFinite(t) || t <= 0) return '';
    var d = new Date(t + 7 * 60 * 60 * 1000);
    var hh = d.getUTCHours();
    var mm = d.getUTCMinutes();
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  function formatDuration(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    var h = Math.floor(m / 60);
    if (h > 0) {
      var mm2 = m % 60;
      return h + ':' + (mm2 < 10 ? '0' : '') + mm2 + ':' + (r < 10 ? '0' : '') + r;
    }
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function makeCrest(team, big) {
    var wrap = mk('span', 'nf-sports-crest-wrap' + (big ? ' nf-sports-crest-wrap-big' : ''));
    var short = (team && team.short) ? String(team.short) : '?';
    function fallback() {
      var fb = mk('span', 'nf-sports-crest-fallback', short.slice(0, 3) || '?');
      wrap.appendChild(fb);
    }
    if (team && team.logo) {
      var img = document.createElement('img');
      img.className = 'nf-sports-crest';
      attr(img, 'src', team.logo);
      attr(img, 'alt', team.name || '');
      img.onerror = function () {
        img.style.display = 'none';
        if (!wrap.__fallbackShown) {
          wrap.__fallbackShown = true;
          fallback();
        }
      };
      wrap.appendChild(img);
    } else {
      fallback();
    }
    return wrap;
  }

  function makeThumb(thumbUrl, cls, fallbackText) {
    var wrap = mk('div', cls + '-wrap');
    wrap.appendChild(mk('span', cls + '-fallback', fallbackText || '\u25b6'));
    if (thumbUrl) {
      var img = document.createElement('img');
      img.className = cls;
      attr(img, 'src', thumbUrl);
      attr(img, 'alt', '');
      img.onerror = function () {
        img.style.display = 'none';
      };
      wrap.appendChild(img);
    }
    return wrap;
  }

  function appendHeader(container, opts) {
    var o = opts || {};
    var header = mk('div', 'nf-sports-header');
    var brandWrap = mk('div', 'nf-sports-brand-wrap');
    brandWrap.appendChild(mk('div', 'nf-sports-brand', brandName()));
    brandWrap.appendChild(mk('div', 'nf-sports-tagline',
      'Ngo\u1ea1i h\u1ea1ng Anh, La Liga, Champions League, NBA\u2026 \u2022 BLV ti\u1ebfng Vi\u1ec7t'));
    header.appendChild(brandWrap);

    var meta = mk('div', 'nf-sports-header-meta');
    if (o.liveCount && o.liveCount > 0) {
      meta.appendChild(mk('span', 'nf-sports-live-count', o.liveCount + ' LIVE'));
    }
    if (o.updatedAt) {
      var up = formatClockShort(o.updatedAt);
      if (up) meta.appendChild(mk('span', 'nf-sports-updated', 'C\u1eadp nh\u1eadt ' + up));
    }
    if (o.stale) {
      meta.appendChild(mk('span', 'nf-sports-stale', 'D\u1eef li\u1ec7u l\u01b0u t\u1ea1m'));
    }
    if (meta.children && meta.children.length) header.appendChild(meta);
    container.appendChild(header);
  }

  function renderSportsLoading() {
    var r = root();
    if (!r) return;
    clearNode(r);
    var hub = mk('div', 'nf-sports-hub');
    appendHeader(hub, {});
    var loading = mk('div', 'nf-sports-loading');
    loading.appendChild(mk('div', 'nf-spinner'));
    loading.appendChild(mk('div', 'nf-sports-loading-text', '\u0110ang t\u1ea3i l\u1ecbch th\u1ec3 thao...'));
    hub.appendChild(loading);
    r.appendChild(hub);
  }

  function renderSportsError(leagueId, errMsg, handlers) {
    var r = root();
    if (!r) return;
    var h = handlers || {};
    clearNode(r);
    var hub = mk('div', 'nf-sports-hub');
    appendHeader(hub, {});
    var box = mk('div', 'nf-sports-error');
    box.appendChild(mk('div', 'nf-sports-error-title', 'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c l\u1ecbch th\u1ec3 thao'));
    box.appendChild(mk('div', 'nf-sports-error-msg', String(errMsg || 'Vui l\u00f2ng th\u1eed l\u1ea1i sau.')));
    var retry = mk('button', 'nf-btn nf-btn-white nf-focusable', 'Th\u1eed l\u1ea1i');
    retry.type = 'button';
    retry.id = 'nf-sports-retry';
    retry.addEventListener('click', function () {
      if (typeof h.onRetry === 'function') h.onRetry();
    });
    box.appendChild(retry);
    hub.appendChild(box);
    r.appendChild(hub);
  }

  function makeFilterChip(cls, dataKey, value, label, active, onClick) {
    var activeCls = active ? (' nf-sports-chip-active' + (cls.indexOf('nf-hl-chip') !== -1 ? ' nf-hl-chip-active' : '')) : '';
    var btn = mk('button', cls + ' nf-focusable' + activeCls);
    btn.type = 'button';
    attr(btn, dataKey, value);
    btn.appendChild(mk('span', 'nf-sports-chip-label', label));
    btn.addEventListener('click', function () {
      if (typeof onClick === 'function') onClick(value);
    });
    return btn;
  }

  function appendFilters(hub, items, meta, state, handlers) {
    var now = state.nowMs;
    var activeSport = state.activeSport;
    var activeLeague = state.activeLeague;
    var activeDay = state.activeDay;
    var filters = mk('div', 'nf-sports-filters');

    // Sport chips
    var sportsRow = mk('div', 'nf-sports-filter-row nf-sports-sports-row');
    sportsRow.appendChild(makeFilterChip('nf-sports-chip nf-sports-sport-chip', 'data-sports-sport', 'all', 'T\u1ea5t c\u1ea3',
      activeSport === 'all', handlers.onSelectSport));
    var sportOpts = meta.sports;
    for (var s = 0; s < sportOpts.length; s++) {
      sportsRow.appendChild(makeFilterChip('nf-sports-chip nf-sports-sport-chip', 'data-sports-sport',
        sportOpts[s].id, sportOpts[s].label, activeSport === sportOpts[s].id, handlers.onSelectSport));
    }
    filters.appendChild(sportsRow);

    // League chips (filtered by active sport)
    var leagueRow = mk('div', 'nf-sports-filter-row nf-sports-leagues-row');
    leagueRow.appendChild(makeFilterChip('nf-sports-chip nf-sports-league-chip', 'data-sports-league', 'all',
      'T\u1ea5t c\u1ea3 gi\u1ea3i', activeLeague === 'all', handlers.onSelectLeague));
    var leagues = meta.leagues;
    for (var l = 0; l < leagues.length; l++) {
      if (activeSport !== 'all' && leagues[l].sport !== activeSport) continue;
      leagueRow.appendChild(makeFilterChip('nf-sports-chip nf-sports-league-chip', 'data-sports-league',
        leagues[l].id, leagues[l].name, activeLeague === leagues[l].id, handlers.onSelectLeague));
    }
    filters.appendChild(leagueRow);

    // Day chips
    var dayRow = mk('div', 'nf-sports-filter-row nf-sports-days-row');
    var activeDayValue = dayValueForKey(state.targetDayKey, now);
    for (var d = 0; d < meta.dayKeys.length; d++) {
      var dk = meta.dayKeys[d];
      var dv = dayValueForKey(dk, now);
      dayRow.appendChild(makeFilterChip('nf-sports-chip nf-sports-day-chip', 'data-sports-day', dv,
        dayChipLabel(dk, now), dv === activeDayValue, handlers.onSelectDay));
    }
    filters.appendChild(dayRow);

    hub.appendChild(filters);
  }

  function renderHero(match, onQuickWatch, onOpenMatch) {
    var hero = mk('section', 'nf-sports-hero');
    attr(hero, 'data-match-id', match.id || '');
    attr(hero, 'data-sport', match.sport || 'other');
    attr(hero, 'data-league', match.leagueId || '');
    var info = mk('div', 'nf-sports-hero-info');

    var tags = mk('div', 'nf-sports-hero-tags');
    if (match.leagueName) tags.appendChild(mk('span', 'nf-sports-league-tag', match.leagueName));
    if (sportLabelFor(match)) tags.appendChild(mk('span', 'nf-sports-sport-tag', sportLabelFor(match)));
    tags.appendChild(mk('span', 'nf-sports-live-badge', 'LIVE'));
    if (typeof match.minute === 'number' && !isNaN(match.minute)) {
      tags.appendChild(mk('span', 'nf-sports-minute', match.minute + "'"));
    }
    info.appendChild(tags);

    var teams = mk('div', 'nf-sports-hero-teams');
    var home = mk('div', 'nf-sports-hero-team nf-sports-hero-home');
    home.appendChild(makeCrest(match.home, true));
    home.appendChild(mk('span', 'nf-sports-hero-team-name', match.home && match.home.name ? match.home.name : ''));
    teams.appendChild(home);
    teams.appendChild(mk('div', 'nf-sports-hero-score', scoreText(match.score) || 'VS'));
    var away = mk('div', 'nf-sports-hero-team nf-sports-hero-away');
    away.appendChild(mk('span', 'nf-sports-hero-team-name', match.away && match.away.name ? match.away.name : ''));
    away.appendChild(makeCrest(match.away, true));
    teams.appendChild(away);
    info.appendChild(teams);

    var actions = mk('div', 'nf-sports-hero-actions');
    var watch = mk('button', 'nf-sports-hero-watch nf-btn nf-btn-white nf-focusable', '\u25b6 Xem ngay');
    watch.type = 'button';
    watch.id = 'nf-sports-hero-watch';
    watch.addEventListener('click', function () {
      if (typeof onQuickWatch === 'function') onQuickWatch(match);
      else if (typeof onOpenMatch === 'function') onOpenMatch(match);
    });
    actions.appendChild(watch);
    var detail = mk('button', 'nf-sports-hero-detail nf-btn nf-btn-glass nf-focusable', 'Chi ti\u1ebft');
    detail.type = 'button';
    detail.addEventListener('click', function () {
      if (typeof onOpenMatch === 'function') onOpenMatch(match);
    });
    actions.appendChild(detail);
    info.appendChild(actions);
    hero.appendChild(info);
    return hero;
  }

  function renderCard(match, onOpenMatch) {
    var card = mk('button', 'nf-sports-card nf-focusable');
    card.type = 'button';
    attr(card, 'data-match-id', match.id || '');
    attr(card, 'data-sport', match.sport || 'other');
    attr(card, 'data-league', match.leagueId || '');
    attr(card, 'data-day', dayKey(match.startTimeMs));

    var top = mk('div', 'nf-sports-card-top');
    top.appendChild(mk('span', 'nf-sports-league-tag', match.leagueName || ''));
    var sl = sportLabelFor(match);
    if (sl) top.appendChild(mk('span', 'nf-sports-sport-tag', sl));
    if (match.status === 'live') {
      top.appendChild(mk('span', 'nf-sports-live-badge', 'LIVE'));
      var minuteLabel = (typeof match.minute === 'number' && !isNaN(match.minute)) ? (' ' + match.minute + "'") : '';
      top.appendChild(mk('span', 'nf-sports-minute', minuteLabel));
      if (scoreText(match.score)) top.appendChild(mk('span', 'nf-sports-score', scoreText(match.score)));
    } else if (match.status === 'halftime') {
      top.appendChild(mk('span', 'nf-sports-live-badge', 'HT'));
      if (scoreText(match.score)) top.appendChild(mk('span', 'nf-sports-score', scoreText(match.score)));
    } else if (match.status === 'finished') {
      top.appendChild(mk('span', 'nf-sports-status', 'FT'));
      if (scoreText(match.score)) top.appendChild(mk('span', 'nf-sports-score', scoreText(match.score)));
    } else if (match.status === 'postponed') {
      top.appendChild(mk('span', 'nf-sports-status', 'Ho\u00e3n'));
    } else {
      var k = formatKickoff(match.startTimeMs);
      top.appendChild(mk('span', 'nf-sports-time', k.time + ' \u00b7 ' + k.date));
    }
    card.appendChild(top);

    var teams = mk('div', 'nf-sports-teams');
    var homeRow = mk('div', 'nf-sports-team nf-sports-team-home');
    homeRow.appendChild(makeCrest(match.home));
    homeRow.appendChild(mk('span', 'nf-sports-team-name', match.home && match.home.name ? match.home.name : ''));
    teams.appendChild(homeRow);
    var awayRow = mk('div', 'nf-sports-team nf-sports-team-away');
    awayRow.appendChild(makeCrest(match.away));
    awayRow.appendChild(mk('span', 'nf-sports-team-name', match.away && match.away.name ? match.away.name : ''));
    teams.appendChild(awayRow);
    card.appendChild(teams);

    var streamCount = (match.streams && match.streams.length) ? match.streams.length : 0;
    if (streamCount > 0) {
      card.appendChild(mk('span', 'nf-sports-blv-pill', streamCount + ' BLV'));
    } else if (match.hasStreams) {
      card.appendChild(mk('span', 'nf-sports-blv-pill', 'C\u00f3 BLV'));
    }

    card.addEventListener('click', function () {
      if (typeof onOpenMatch === 'function') onOpenMatch(match);
    });
    return card;
  }

  function appendHighlightsSection(hub, st, h) {
    var hlItems = isArray(st.highlights) ? st.highlights : [];
    var hlStateRaw = st.highlightsState || 'ready';
    var hlLoading = hlStateRaw === 'loading' || !!(hlStateRaw && hlStateRaw.loading);
    var hlError = hlStateRaw === 'error' || !!(hlStateRaw && hlStateRaw.error);
    var activeLeague = st.activeHighlightLeague || 'all';

    var section = mk('section', 'nf-sports-hl-section');
    attr(section, 'data-section', 'highlights');
    var head = mk('div', 'nf-sports-hl-head');
    head.appendChild(mk('h2', 'nf-sports-section-title', 'Xem l\u1ea1i / Highlights'));
    head.appendChild(mk('span', 'nf-sports-hl-sub', 'Clip b\u00f3ng \u0111\u00e1 m\u1edbi nh\u1ea5t \u2022 ScoreBat'));
    section.appendChild(head);

    var leagueLabels = {};
    var leagueOrder = [];
    for (var i = 0; i < hlItems.length; i++) {
      var key = hlItems[i] && hlItems[i].leagueKey ? String(hlItems[i].leagueKey) : 'other';
      if (!leagueLabels[key]) {
        leagueLabels[key] = (hlItems[i] && hlItems[i].competition) ? String(hlItems[i].competition) : key;
        leagueOrder.push(key);
      }
    }
    var chips = mk('div', 'nf-hl-chips');
    chips.appendChild(makeFilterChip('nf-hl-chip', 'data-hl-league', 'all', 'T\u1ea5t c\u1ea3', activeLeague === 'all', h.onSelectHighlightLeague));
    for (var c = 0; c < leagueOrder.length; c++) {
      var lk = leagueOrder[c];
      chips.appendChild(makeFilterChip('nf-hl-chip', 'data-hl-league', lk, leagueLabels[lk], activeLeague === lk, h.onSelectHighlightLeague));
    }
    if (!hlLoading && !hlError && leagueOrder.length) section.appendChild(chips);

    if (hlLoading) {
      var load = mk('div', 'nf-sports-hl-loading');
      load.appendChild(mk('div', 'nf-spinner'));
      load.appendChild(mk('div', 'nf-sports-hl-loading-text', '\u0110ang t\u1ea3i highlights...'));
      section.appendChild(load);
    } else if (hlError) {
      var errBox = mk('div', 'nf-sports-hl-error');
      errBox.appendChild(mk('div', 'nf-sports-hl-error-text', 'Ch\u01b0a t\u1ea3i \u0111\u01b0\u1ee3c highlights'));
      var retryBtn = mk('button', 'nf-btn nf-btn-white nf-focusable', 'Th\u1eed l\u1ea1i');
      retryBtn.type = 'button';
      retryBtn.id = 'nf-sports-hl-retry';
      retryBtn.addEventListener('click', function () {
        if (typeof h.onRetryHighlights === 'function') h.onRetryHighlights();
      });
      errBox.appendChild(retryBtn);
      section.appendChild(errBox);
    } else {
      var filtered = [];
      for (var j = 0; j < hlItems.length; j++) {
        var item = hlItems[j];
        if (!item) continue;
        if (activeLeague !== 'all' && String(item.leagueKey || 'other') !== activeLeague) continue;
        filtered.push(item);
      }
      if (!filtered.length) {
        section.appendChild(mk('div', 'nf-sports-hl-empty',
          hlItems.length ? 'Kh\u00f4ng c\u00f3 highlight cho gi\u1ea3i n\u00e0y' : 'Ch\u01b0a c\u00f3 highlight m\u1edbi'));
      } else {
        var row = mk('div', 'nf-sports-highlights');
        for (var k = 0; k < filtered.length; k++) {
          (function (hl) {
            var card = mk('button', 'nf-hl-card nf-focusable');
            card.type = 'button';
            attr(card, 'data-hl-id', hl.id || '');
            attr(card, 'data-hl-league', hl.leagueKey || 'other');
            var thumbWrap = makeThumb(hl.thumbnail, 'nf-hl-thumb', '\u25b6');
            thumbWrap.appendChild(mk('span', 'nf-hl-badge', '\u25b6 Xem l\u1ea1i'));
            card.appendChild(thumbWrap);
            var body = mk('div', 'nf-hl-body');
            body.appendChild(mk('div', 'nf-hl-title', hl.title || ''));
            var meta = mk('div', 'nf-hl-meta');
            meta.appendChild(mk('span', 'nf-hl-league', hl.competition || ''));
            var dateTxt = formatShortDate(hl.dateMs);
            if (dateTxt) meta.appendChild(mk('span', 'nf-hl-date', dateTxt));
            body.appendChild(meta);
            card.appendChild(body);
            card.addEventListener('click', function () {
              if (typeof h.onOpenHighlight === 'function') h.onOpenHighlight(hl);
            });
            row.appendChild(card);
          })(filtered[k]);
        }
        section.appendChild(row);
      }
    }
    hub.appendChild(section);
  }

  function appendVodSection(hub, st, h) {
    var vods = isArray(st.vtvVod) ? st.vtvVod : [];
    if (!vods.length) return;
    var section = mk('section', 'nf-sports-vod-section');
    attr(section, 'data-section', 'vtv-vod');
    var head = mk('div', 'nf-sports-vod-head');
    head.appendChild(mk('h2', 'nf-sports-section-title', 'VTV Go Th\u1ec3 Thao'));
    head.appendChild(mk('span', 'nf-sports-vod-sub', 'B\u1ea3n quy\u1ec1n 1080p \u2022 G\u00f3i ONE VTV SPORT'));
    section.appendChild(head);
    var row = mk('div', 'nf-sports-vod-list');
    for (var i = 0; i < vods.length; i++) {
      (function (vod) {
        var card = mk('button', 'nf-vod-card nf-focusable');
        card.type = 'button';
        attr(card, 'data-vod-id', vod.id || '');
        attr(card, 'data-vod-node', vod.nodeId || '');
        var thumbWrap = makeThumb(vod.thumbnail, 'nf-vod-thumb', 'VTV');
        thumbWrap.appendChild(mk('span', 'nf-vod-badge nf-vod-badge-fhd', String(vod.definition || 'fhd').toUpperCase()));
        if (vod.isVip || (vod.planIds && vod.planIds.length)) {
          thumbWrap.appendChild(mk('span', 'nf-vod-badge nf-vod-badge-vip', 'VIP'));
        }
        card.appendChild(thumbWrap);
        var body = mk('div', 'nf-vod-body');
        body.appendChild(mk('div', 'nf-vod-title', vod.title || ''));
        var meta = mk('div', 'nf-vod-meta');
        if (vod.durationSec) meta.appendChild(mk('span', 'nf-vod-duration', formatDuration(vod.durationSec)));
        if (vod.planIds && vod.planIds.length) meta.appendChild(mk('span', 'nf-vod-plan', 'ONE VTV SPORT'));
        body.appendChild(meta);
        card.appendChild(body);
        card.addEventListener('click', function () {
          if (typeof h.onOpenVtvVod === 'function') h.onOpenVtvVod(vod);
        });
        row.appendChild(card);
      })(vods[i]);
    }
    section.appendChild(row);
    hub.appendChild(section);
  }

  function normalizeSportOptions(d) {
    if (isArray(d.sports) && d.sports.length) return d.sports.slice(0);
    var cfgSports = sportsCfg().sports || {};
    var counts = {};
    var items = isArray(d.items) ? d.items : [];
    for (var i = 0; i < items.length; i++) {
      var sp = (items[i] && items[i].sport) || 'other';
      if (!cfgSports[sp]) sp = 'other';
      counts[sp] = (counts[sp] || 0) + 1;
    }
    var out = [];
    for (var key in cfgSports) {
      if (Object.prototype.hasOwnProperty.call(cfgSports, key) && counts[key]) {
        out.push({ id: key, label: cfgSports[key], count: counts[key] });
      }
    }
    return out;
  }

  function normalizeLeagueOptions(d) {
    if (isArray(d.leagues) && d.leagues.length) return d.leagues.slice(0);
    var items = isArray(d.items) ? d.items : [];
    var map = {};
    var out = [];
    for (var i = 0; i < items.length; i++) {
      var m = items[i];
      if (!m) continue;
      var id = m.leagueId || 'other';
      if (!map[id]) {
        map[id] = { id: id, name: m.leagueName || id, sport: m.sport || 'other', count: 0 };
        out.push(map[id]);
      }
      map[id].count++;
    }
    out.sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    return out;
  }

  function renderSportsHub(data, state, handlers) {
    var r = root();
    if (!r) return;
    var d = data || {};
    var st = state || {};
    var h = handlers || {};
    var items = isArray(d.items) ? d.items : [];
    var now = (typeof st.nowMs === 'number' && isFinite(st.nowMs) && st.nowMs > 0) ? st.nowMs : Date.now();
    var sportOpts = normalizeSportOptions(d);
    var leagueOptsAll = normalizeLeagueOptions(d);
    var activeSport = st.activeSport || 'all';
    if (activeSport !== 'all') {
      var hasSport = false;
      for (var si = 0; si < sportOpts.length; si++) {
        if (sportOpts[si].id === activeSport) { hasSport = true; break; }
      }
      if (!hasSport) activeSport = 'all';
    }
    var activeLeague = st.activeLeague || 'all';
    if (activeLeague !== 'all') {
      var hasLeague = false;
      for (var li = 0; li < leagueOptsAll.length; li++) {
        if (leagueOptsAll[li].id === activeLeague && (activeSport === 'all' || leagueOptsAll[li].sport === activeSport)) {
          hasLeague = true;
          break;
        }
      }
      if (!hasLeague) activeLeague = 'all';
    }
    var activeDay = st.activeDay || 'today';
    var targetDay = targetDayKey(activeDay, now);

    var dayMap = {};
    dayMap[dayKey(now)] = true;
    for (var di = 0; di < items.length; di++) {
      var dm = items[di];
      if (!dm) continue;
      var dk = dayKey(dm.startTimeMs);
      if (!dk && (dm.status === 'live' || dm.status === 'halftime')) dk = dayKey(now);
      if (dk) dayMap[dk] = true;
    }
    var dayKeys = [];
    for (var dk2 in dayMap) {
      if (Object.prototype.hasOwnProperty.call(dayMap, dk2)) dayKeys.push(dk2);
    }
    dayKeys.sort();
    if (!dayMap[targetDay]) {
      dayKeys.push(targetDay);
      dayKeys.sort();
    }

    var meta = {
      sports: sportOpts,
      leagues: leagueOptsAll,
      dayKeys: dayKeys
    };
    var viewState = {
      nowMs: now,
      activeSport: activeSport,
      activeLeague: activeLeague,
      activeDay: activeDay,
      targetDayKey: targetDay
    };

    clearNode(r);
    var hub = mk('div', 'nf-sports-hub');

    var filtered = [];
    var liveCount = 0;
    for (var i = 0; i < items.length; i++) {
      var m = items[i];
      if (!m) continue;
      var mSport = m.sport || 'other';
      if (activeSport !== 'all' && mSport !== activeSport) continue;
      if (activeLeague !== 'all' && (m.leagueId || '') !== activeLeague) continue;
      var mkDay = dayKey(m.startTimeMs);
      if (!mkDay && (m.status === 'live' || m.status === 'halftime')) mkDay = dayKey(now);
      if (mkDay !== targetDay) continue;
      filtered.push(m);
      if (m.status === 'live' || m.status === 'halftime') liveCount++;
    }

    appendHeader(hub, { liveCount: liveCount, stale: !!d.stale, updatedAt: d.updatedAt });
    appendFilters(hub, items, meta, viewState, h);

    var buckets = { live: [], upcoming: [], finished: [] };
    for (var b = 0; b < filtered.length; b++) {
      var match = filtered[b];
      if (match.status === 'live' || match.status === 'halftime') buckets.live.push(match);
      else if (match.status === 'finished') buckets.finished.push(match);
      else buckets.upcoming.push(match);
    }

    if (buckets.live.length) {
      hub.appendChild(renderHero(buckets.live[0], h.onQuickWatch, h.onOpenMatch));
    }

    var defs = [
      { key: 'live', title: '\u0110ang tr\u1ef1c ti\u1ebfp', empty: 'Ch\u01b0a c\u00f3 tr\u1eadn tr\u1ef1c ti\u1ebfp' },
      { key: 'upcoming', title: 'S\u1eafp di\u1ec5n ra', empty: 'Ch\u01b0a c\u00f3 tr\u1eadn s\u1eafp di\u1ec5n ra' },
      { key: 'finished', title: targetDay === dayKey(now) ? 'K\u1ebft th\u00fac h\u00f4m nay' : 'K\u1ebft th\u00fac', empty: 'Ch\u01b0a c\u00f3 tr\u1eadn k\u1ebft th\u00fac' }
    ];
    for (var s = 0; s < defs.length; s++) {
      var def = defs[s];
      var section = mk('div', 'nf-sports-section');
      attr(section, 'data-section', def.key);
      section.appendChild(mk('h2', 'nf-sports-section-title', def.title));
      var list = buckets[def.key];
      if (!list.length) {
        section.appendChild(mk('div', 'nf-sports-empty', def.empty));
      } else {
        var grid = mk('div', 'nf-sports-cards');
        for (var c = 0; c < list.length; c++) {
          grid.appendChild(renderCard(list[c], h.onOpenMatch));
        }
        section.appendChild(grid);
      }
      hub.appendChild(section);
    }

    appendHighlightsSection(hub, st, h);
    appendVodSection(hub, st, h);
    r.appendChild(hub);
  }

  function appendScoreboard(page, detail, now) {
    var d = detail || {};
    var badges = mk('div', 'nf-match-badges');
    var sl = sportLabelFor(d);
    if (sl) badges.appendChild(mk('span', 'nf-match-sport', sl));
    badges.appendChild(mk('span', 'nf-sports-league-tag nf-match-league', d.leagueName || ''));
    if (d.round) badges.appendChild(mk('span', 'nf-match-round', d.round));
    page.appendChild(badges);

    var board = mk('div', 'nf-match-scoreboard');
    var home = mk('div', 'nf-match-team nf-match-home');
    home.appendChild(makeCrest(d.home));
    var homeName = mk('div', 'nf-match-team-name', d.home && d.home.name ? d.home.name : '');
    home.appendChild(homeName);
    board.appendChild(home);

    var center = mk('div', 'nf-match-center');
    var scoreEl = mk('div', 'nf-match-score', scoreText(d.score) || 'VS');
    scoreEl.id = 'nf-match-score';
    center.appendChild(scoreEl);
    var statusEl = mk('div', 'nf-match-status', formatStatus(d, now));
    statusEl.id = 'nf-match-status';
    center.appendChild(statusEl);
    var k = formatKickoff(d.startTimeMs);
    var kickoffEl = mk('div', 'nf-match-kickoff', k.time + ' \u00b7 ' + k.date);
    kickoffEl.id = 'nf-match-kickoff';
    center.appendChild(kickoffEl);
    board.appendChild(center);

    var away = mk('div', 'nf-match-team nf-match-away');
    var awayName = mk('div', 'nf-match-team-name', d.away && d.away.name ? d.away.name : '');
    away.appendChild(awayName);
    away.appendChild(makeCrest(d.away));
    board.appendChild(away);
    page.appendChild(board);
  }

  function setStreamActive(itemNodes, selectedIdx) {
    for (var j = 0; j < itemNodes.length; j++) {
      itemNodes[j].className = 'nf-stream-item nf-focusable' +
        (j === selectedIdx ? ' nf-stream-item-active' : '') +
        (itemNodes[j].__failed ? ' nf-stream-failed' : '');
    }
  }

  function renderSportsMatch(detail, handlers) {
    var r = root();
    if (!r) return;
    var d = detail || {};
    var h = handlers || {};
    var streams = isArray(d.streams) ? d.streams : [];
    var selectedIdx = 0;
    if (typeof h.selectedStreamIdx === 'number' && h.selectedStreamIdx >= 0 && h.selectedStreamIdx < streams.length) {
      selectedIdx = h.selectedStreamIdx;
    }
    var now = Date.now ? Date.now() : 0;
    clearNode(r);

    var page = mk('div', 'nf-match-page');
    page.id = 'nf-match-page';
    attr(page, 'data-match-id', d.id || '');
    var back = mk('button', 'nf-match-back nf-focusable', '\u2190 Quay l\u1ea1i');
    back.type = 'button';
    back.id = 'nf-match-back';
    back.addEventListener('click', function () {
      if (typeof h.onBack === 'function') h.onBack();
    });
    page.appendChild(back);

    appendScoreboard(page, d, now);

    var itemNodes = [];
    if (streams.length) {
      page.appendChild(mk('div', 'nf-match-streams-title', 'Ch\u1ecdn b\u00ecnh lu\u1eadn vi\u00ean (BLV)'));
      var list = mk('div', 'nf-match-streams');
      for (var i = 0; i < streams.length; i++) {
        (function (idx, s) {
          var failed = false;
          try {
            if (typeof h.isStreamFailed === 'function' && h.isStreamFailed(s.url)) failed = true;
          } catch (e) {}
          var item = mk('button', 'nf-stream-item nf-focusable' +
            (idx === selectedIdx ? ' nf-stream-item-active' : '') +
            (failed ? ' nf-stream-failed' : ''));
          item.type = 'button';
          attr(item, 'data-stream-idx', idx);
          attr(item, 'data-stream-id', s.id || '');
          item.__failed = failed;
          item.appendChild(mk('span', 'nf-stream-label', s.label || 'BLV'));
          item.appendChild(mk('span', 'nf-stream-quality', s.quality || ''));
          if (s.isVi) item.appendChild(mk('span', 'nf-stream-vi', 'Ti\u1ebfng Vi\u1ec7t'));
          item.addEventListener('click', function () {
            selectedIdx = idx;
            setStreamActive(itemNodes, selectedIdx);
            if (activeMatch) activeMatch.selectedIdx = selectedIdx;
            if (typeof h.onSelectStream === 'function') h.onSelectStream(idx, s);
          });
          itemNodes.push(item);
          list.appendChild(item);
        })(i, streams[i]);
      }
      page.appendChild(list);

      var cta = mk('button', 'nf-match-play nf-btn nf-btn-white nf-focusable', '\u25b6 Xem tr\u1ef1c ti\u1ebfp');
      cta.type = 'button';
      cta.id = 'nf-match-play';
      cta.addEventListener('click', function () {
        if (activeMatch) activeMatch.selectedIdx = selectedIdx;
        if (typeof h.onPlay === 'function') h.onPlay(selectedIdx, streams[selectedIdx]);
      });
      page.appendChild(cta);
    } else {
      page.appendChild(mk('div', 'nf-match-empty', 'Ch\u01b0a c\u00f3 lu\u1ed3ng BLV, th\u1eed l\u1ea1i sau'));
      var retry = mk('button', 'nf-btn nf-btn-white nf-focusable', 'Th\u1eed l\u1ea1i');
      retry.type = 'button';
      retry.id = 'nf-match-retry';
      retry.addEventListener('click', function () {
        if (typeof h.onRetry === 'function') h.onRetry();
      });
      page.appendChild(retry);
    }

    var actions = mk('div', 'nf-match-actions');
    if (d.status === 'scheduled' || d.status === 'postponed') {
      var reminderOn = !!h.reminded;
      var remind = mk('button', 'nf-btn nf-btn-glass nf-focusable nf-match-remind' + (reminderOn ? ' nf-remind-active' : ''),
        reminderOn ? '\ud83d\udd14 \u0110\u00e3 nh\u1eafc' : '\ud83d\udd14 Nh\u1eafc t\u00f4i');
      remind.type = 'button';
      remind.id = 'nf-match-remind';
      remind.addEventListener('click', function () {
        var next = !reminderOn;
        if (typeof h.onToggleRemind === 'function') {
          var ret = h.onToggleRemind(d);
          if (typeof ret === 'boolean') next = ret;
        }
        reminderOn = next;
        remind.textContent = reminderOn ? '\ud83d\udd14 \u0110\u00e3 nh\u1eafc' : '\ud83d\udd14 Nh\u1eafc t\u00f4i';
        remind.className = 'nf-btn nf-btn-glass nf-focusable nf-match-remind' + (reminderOn ? ' nf-remind-active' : '');
      });
      actions.appendChild(remind);
    }
    if (actions.children && actions.children.length) page.appendChild(actions);

    // Match highlights (ScoreBat clips matching the two teams) + VTV Go VIP VOD match
    var clips = [];
    if (isArray(h.matchHighlights)) clips = h.matchHighlights;
    else if (isArray(h.highlights) && typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.matchHighlightsFor) {
      clips = WGT_SPORTS_PARSER.matchHighlightsFor(h.highlights, d.home && d.home.name, d.away && d.away.name);
    }
    var vods = [];
    if (isArray(h.matchVod)) vods = h.matchVod;
    else if (isArray(h.vtvVod) && typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.matchHighlightsFor) {
      vods = WGT_SPORTS_PARSER.matchHighlightsFor(h.vtvVod, d.home && d.home.name, d.away && d.away.name);
    }
    if (clips.length || vods.length) {
      var hlBox = mk('section', 'nf-match-highlights');
      hlBox.id = 'nf-match-highlights';
      hlBox.appendChild(mk('div', 'nf-match-hl-title', 'Xem l\u1ea1i / Highlights'));
      var hlList = mk('div', 'nf-match-hl-list');
      for (var c = 0; c < clips.length; c++) {
        (function (hl) {
          var b = mk('button', 'nf-match-hl-item nf-focusable');
          b.type = 'button';
          attr(b, 'data-hl-id', hl.id || '');
          b.appendChild(mk('span', 'nf-match-hl-play', '\u25b6'));
          b.appendChild(mk('span', 'nf-match-hl-name', hl.title || ''));
          if (hl.competition) b.appendChild(mk('span', 'nf-match-hl-comp', hl.competition));
          b.addEventListener('click', function () {
            if (typeof h.onOpenHighlight === 'function') h.onOpenHighlight(hl);
          });
          hlList.appendChild(b);
        })(clips[c]);
      }
      for (var v = 0; v < vods.length; v++) {
        (function (vod, idx) {
          var b = mk('button', 'nf-match-hl-item nf-match-vod-item nf-focusable');
          b.type = 'button';
          if (idx === 0) b.id = 'nf-match-vod';
          attr(b, 'data-vod-id', vod.id || '');
          b.appendChild(mk('span', 'nf-match-hl-play', '\u25b6'));
          b.appendChild(mk('span', 'nf-vod-badge nf-vod-badge-fhd', String(vod.definition || 'fhd').toUpperCase()));
          b.appendChild(mk('span', 'nf-vod-badge nf-vod-badge-vip', 'VIP'));
          b.appendChild(mk('span', 'nf-match-hl-name', vod.title || ''));
          b.addEventListener('click', function () {
            if (typeof h.onOpenVtvVod === 'function') h.onOpenVtvVod(vod);
          });
          hlList.appendChild(b);
        })(vods[v], v);
      }
      hlBox.appendChild(hlList);
      page.appendChild(hlBox);
    }

    r.appendChild(page);
    activeMatch = {
      detail: d,
      selectedIdx: selectedIdx,
      handlers: h,
      streamsSig: streamsSig(streams)
    };
  }

  function streamsSig(streams) {
    var arr = isArray(streams) ? streams : [];
    var parts = [];
    for (var i = 0; i < arr.length; i++) {
      var s = arr[i] || {};
      parts.push([s.id || '', s.label || '', s.url || '', s.quality || ''].join('|'));
    }
    return parts.join(';');
  }

  function updateSportsMatchLive(detail) {
    if (!activeMatch || !detail) return false;
    var d = detail;
    if (streamsSig(d.streams) !== activeMatch.streamsSig) return false;
    activeMatch.detail = d;
    var scoreEl = document.getElementById('nf-match-score');
    var statusEl = document.getElementById('nf-match-status');
    var kickoffEl = document.getElementById('nf-match-kickoff');
    var now = Date.now ? Date.now() : 0;
    if (scoreEl) scoreEl.textContent = scoreText(d.score) || 'VS';
    if (statusEl) statusEl.textContent = formatStatus(d, now);
    if (kickoffEl) {
      var k = formatKickoff(d.startTimeMs);
      kickoffEl.textContent = k.time + ' \u00b7 ' + k.date;
    }
    return true;
  }

  function renderSportsMatchLoading(match) {
    var r = root();
    if (!r) return;
    clearNode(r);
    var page = mk('div', 'nf-match-page');
    var title = '';
    if (match && match.home && match.away) {
      title = match.home.name + ' vs ' + match.away.name;
    }
    if (title) page.appendChild(mk('div', 'nf-match-loading-title', title));
    var loading = mk('div', 'nf-match-loading');
    loading.appendChild(mk('div', 'nf-spinner'));
    loading.appendChild(mk('div', 'nf-match-loading-text', '\u0110ang t\u1ea3i chi ti\u1ebft tr\u1eadn \u0111\u1ea5u...'));
    page.appendChild(loading);
    r.appendChild(page);
  }

  function renderSportsMatchError(errMsg, handlers) {
    var r = root();
    if (!r) return;
    var h = handlers || {};
    clearNode(r);
    var page = mk('div', 'nf-match-page');
    var back = mk('button', 'nf-match-back nf-focusable', '\u2190 Quay l\u1ea1i');
    back.type = 'button';
    back.id = 'nf-match-back';
    back.addEventListener('click', function () {
      if (typeof h.onBack === 'function') h.onBack();
    });
    page.appendChild(back);
    page.appendChild(mk('div', 'nf-match-error-title', 'Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c chi ti\u1ebft tr\u1eadn \u0111\u1ea5u'));
    page.appendChild(mk('div', 'nf-match-error-msg', String(errMsg || 'Vui l\u00f2ng th\u1eed l\u1ea1i sau.')));
    var retry = mk('button', 'nf-btn nf-btn-white nf-focusable', 'Th\u1eed l\u1ea1i');
    retry.type = 'button';
    retry.id = 'nf-match-retry';
    retry.addEventListener('click', function () {
      if (typeof h.onRetry === 'function') h.onRetry();
    });
    page.appendChild(retry);
    r.appendChild(page);
  }

  // ---- Highlight iframe overlay (focus trap via remote.js) ----
  function externalOpen(url, handler) {
    if (typeof handler === 'function') {
      try { handler(url); return; } catch (e) {}
    }
    try {
      if (typeof window !== 'undefined' && window.open) {
        window.open(url, '_blank');
      }
    } catch (e2) {}
  }

  function destroyOverlay(notify) {
    if (!overlayState) return false;
    var st = overlayState;
    overlayState = null;
    if (st.timer) {
      clearTimeout(st.timer);
      st.timer = null;
    }
    try {
      if (st.iframe) {
        st.iframe.onerror = null;
        st.iframe.onload = null;
        if (st.iframe.parentNode && st.iframe.parentNode.removeChild) st.iframe.parentNode.removeChild(st.iframe);
      }
    } catch (e) {}
    try {
      if (st.root && st.root.parentNode && st.root.parentNode.removeChild) st.root.parentNode.removeChild(st.root);
    } catch (e2) {}
    if (notify && typeof st.onClose === 'function') {
      try { st.onClose(); } catch (e3) {}
    }
    return true;
  }

  function renderHighlightOverlay(hl, onClose, opts) {
    if (overlayState) destroyOverlay(false);
    if (!hl || typeof hl !== 'object') return null;
    var options = opts || {};
    var embedUrl = String(hl.embedUrl || '');
    var safe = /^https?:\/\//i.test(embedUrl) ? embedUrl : '';

    var overlay = mk('div', 'nf-highlight-overlay');
    overlay.id = 'nf-highlight-overlay';
    var modal = mk('div', 'nf-highlight-modal');
    var head = mk('div', 'nf-highlight-head');
    head.appendChild(mk('div', 'nf-highlight-title', hl.title || 'Xem l\u1ea1i'));
    var closeBtn = mk('button', 'nf-btn nf-btn-white nf-focusable', '\u0110\u00f3ng');
    closeBtn.type = 'button';
    closeBtn.id = 'nf-highlight-close';
    closeBtn.addEventListener('click', function () {
      closeHighlightOverlay();
    });
    head.appendChild(closeBtn);
    modal.appendChild(head);

    var stage = mk('div', 'nf-highlight-stage');
    var iframe = null;
    var fallback = mk('div', 'nf-highlight-fallback');
    fallback.id = 'nf-highlight-fallback';
    fallback.style.display = 'none';
    fallback.appendChild(mk('div', 'nf-highlight-fallback-msg',
      'Kh\u00f4ng ph\u00e1t \u0111\u01b0\u1ee3c highlight trong \u1ee9ng d\u1ee5ng. H\u00e3y m\u1edf trong tr\u00ecnh duy\u1ec7t.'));
    stage.appendChild(fallback);
    modal.appendChild(stage);

    var foot = mk('div', 'nf-highlight-foot');
    var comp = mk('span', 'nf-highlight-meta', hl.competition ? (hl.competition + (hl.dateIso ? ' \u2022 ' + formatShortDate(hl.dateMs) : '')) : '');
    foot.appendChild(comp);
    var ext = mk('button', 'nf-btn nf-btn-glass nf-focusable', 'M\u1edf trong tr\u00ecnh duy\u1ec7t');
    ext.type = 'button';
    ext.id = 'nf-highlight-external';
    ext.addEventListener('click', function () {
      externalOpen(safe, options.onExternal);
    });
    foot.appendChild(ext);
    modal.appendChild(foot);
    overlay.appendChild(modal);

    function showFallback() {
      fallback.style.display = '';
      if (iframe) iframe.style.display = 'none';
    }

    var state = {
      root: overlay,
      iframe: null,
      onClose: typeof onClose === 'function' ? onClose : null,
      onExternal: options.onExternal || null,
      timer: null,
      loaded: false
    };

    if (!safe) {
      showFallback();
    } else {
      iframe = document.createElement('iframe');
      iframe.className = 'nf-highlight-iframe';
      iframe.id = 'nf-highlight-iframe';
      attr(iframe, 'allowfullscreen', 'true');
      attr(iframe, 'allow', 'autoplay; fullscreen');
      attr(iframe, 'frameborder', '0');
      attr(iframe, 'sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups');
      attr(iframe, 'src', safe);
      iframe.onload = function () {
        state.loaded = true;
        if (state.timer) {
          clearTimeout(state.timer);
          state.timer = null;
        }
      };
      iframe.onerror = function () {
        showFallback();
      };
      stage.appendChild(iframe);
      state.iframe = iframe;
      state.timer = setTimeout(function () {
        state.timer = null;
        if (!state.loaded) showFallback();
      }, 8000);
    }

    var parent = document.body || document.documentElement;
    if (parent && parent.appendChild) parent.appendChild(overlay);
    overlayState = state;
    return overlay;
  }

  function closeHighlightOverlay() {
    return destroyOverlay(true);
  }

  function isHighlightOverlayOpen() {
    return !!overlayState;
  }

  return {
    renderSportsLoading: renderSportsLoading,
    renderSportsError: renderSportsError,
    renderSportsHub: renderSportsHub,
    renderSportsMatch: renderSportsMatch,
    updateSportsMatchLive: updateSportsMatchLive,
    renderSportsMatchLoading: renderSportsMatchLoading,
    renderSportsMatchError: renderSportsMatchError,
    renderHighlightOverlay: renderHighlightOverlay,
    closeHighlightOverlay: closeHighlightOverlay,
    isHighlightOverlayOpen: isHighlightOverlayOpen
  };
})();
