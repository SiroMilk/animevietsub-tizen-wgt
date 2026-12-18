/*
 * AnimeTV v2.4.0 - Sports Views (Strict ES5, DOM API only for source data)
 * Renders the Siêu Thể Thao hub (league tabs + live/upcoming/finished sections)
 * and the match page (scoreboard + Vietnamese BLV stream picker + CTA).
 * Security: never uses innerHTML with source data; only textContent / setAttribute.
 */

var WGT_SPORTS_VIEWS = (function () {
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

  function sportsCfg() {
    return (WGT_CONFIG && WGT_CONFIG.sports) || {};
  }

  function getLeagues() {
    return sportsCfg().leagues || [];
  }

  function brandName() {
    return sportsCfg().brand || 'Siêu Thể Thao';
  }

  function formatKickoff(ms) {
    if (typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.formatKickoff) {
      return WGT_SPORTS_PARSER.formatKickoff(ms);
    }
    return { time: '--:--', date: '--/--' };
  }

  function isSameGmt7Day(ms, nowMs) {
    if (typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.isSameGmt7Day) {
      return WGT_SPORTS_PARSER.isSameGmt7Day(ms, nowMs);
    }
    var OFFSET = 7 * 60 * 60 * 1000;
    var a = Number(ms);
    var b = Number(nowMs);
    if (!isFinite(a) || a <= 0 || !isFinite(b) || b <= 0) return false;
    var da = new Date(a + OFFSET);
    var db = new Date(b + OFFSET);
    return da.getUTCFullYear() === db.getUTCFullYear() &&
      da.getUTCMonth() === db.getUTCMonth() &&
      da.getUTCDate() === db.getUTCDate();
  }

  function formatStatus(match, now) {
    if (typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.formatStatus) {
      return WGT_SPORTS_PARSER.formatStatus(match, now);
    }
    return '--:--';
  }

  function scoreText(score) {
    if (!score || typeof score.home !== 'number' || typeof score.away !== 'number') return '';
    return score.home + ' - ' + score.away;
  }

  function makeCrest(team) {
    var wrap = mk('span', 'nf-sports-crest-wrap');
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

  function appendHeader(container, activeLeague, onSelectLeague, stale, interactive) {
    var header = mk('div', 'nf-sports-header');
    var brandWrap = mk('div', 'nf-sports-brand-wrap');
    brandWrap.appendChild(mk('div', 'nf-sports-brand', brandName()));
    brandWrap.appendChild(mk('div', 'nf-sports-tagline', 'Trực tiếp Ngoại hạng Anh & La Liga • BLV tiếng Việt'));
    header.appendChild(brandWrap);
    if (stale) {
      header.appendChild(mk('span', 'nf-sports-stale', 'Dữ liệu lưu tạm'));
    }
    container.appendChild(header);

    var tabs = mk('div', 'nf-sports-tabs');
    var leagues = getLeagues();
    for (var i = 0; i < leagues.length; i++) {
      (function (lg) {
        var active = lg.id === activeLeague;
        var btn = mk('button', 'nf-sports-tab nf-focusable' + (active ? ' nf-sports-tab-active' : ''), lg.name);
        btn.type = 'button';
        attr(btn, 'data-sports-league', lg.id);
        if (interactive && typeof onSelectLeague === 'function') {
          btn.addEventListener('click', function () {
            onSelectLeague(lg.id);
          });
        }
        tabs.appendChild(btn);
      })(leagues[i]);
    }
    container.appendChild(tabs);
  }

  function renderSportsLoading(leagueId) {
    var r = root();
    if (!r) return;
    clearNode(r);
    var hub = mk('div', 'nf-sports-hub');
    var active = leagueId || 'epl';
    appendHeader(hub, active, null, false, false);
    var loading = mk('div', 'nf-sports-loading');
    loading.appendChild(mk('div', 'nf-spinner'));
    loading.appendChild(mk('div', 'nf-sports-loading-text', 'Đang tải lịch thể thao...'));
    hub.appendChild(loading);
    r.appendChild(hub);
  }

  function renderSportsError(leagueId, errMsg, handlers) {
    var r = root();
    if (!r) return;
    var h = handlers || {};
    clearNode(r);
    var hub = mk('div', 'nf-sports-hub');
    var active = leagueId || 'epl';
    appendHeader(hub, active, null, false, false);
    var box = mk('div', 'nf-sports-error');
    box.appendChild(mk('div', 'nf-sports-error-title', 'Không tải được lịch thể thao'));
    box.appendChild(mk('div', 'nf-sports-error-msg', String(errMsg || 'Vui lòng thử lại sau.')));
    var retry = mk('button', 'nf-btn nf-btn-white nf-focusable', 'Thử lại');
    retry.type = 'button';
    retry.id = 'nf-sports-retry';
    retry.addEventListener('click', function () {
      if (typeof h.onRetry === 'function') h.onRetry();
    });
    box.appendChild(retry);
    hub.appendChild(box);
    r.appendChild(hub);
  }

  function renderCard(match, onOpenMatch) {
    var card = mk('button', 'nf-sports-card nf-focusable');
    card.type = 'button';
    attr(card, 'data-match-id', match.id || '');

    var top = mk('div', 'nf-sports-card-top');
    top.appendChild(mk('span', 'nf-sports-league-tag', match.leagueName || ''));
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
      top.appendChild(mk('span', 'nf-sports-status', 'Hoãn'));
    } else {
      var k = formatKickoff(match.startTimeMs);
      top.appendChild(mk('span', 'nf-sports-time', k.time + ' · ' + k.date));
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
      card.appendChild(mk('span', 'nf-sports-blv-pill', 'Có BLV'));
    }

    card.addEventListener('click', function () {
      if (typeof onOpenMatch === 'function') onOpenMatch(match);
    });
    return card;
  }

  function renderSportsHub(data, state, handlers) {
    var r = root();
    if (!r) return;
    var d = data || {};
    var st = state || {};
    var h = handlers || {};
    var activeLeague = st.activeTab || st.leagueId || d.leagueId || 'epl';

    clearNode(r);
    var hub = mk('div', 'nf-sports-hub');
    appendHeader(hub, activeLeague, h.onSelectLeague, !!d.stale, true);

    var items = d.items || [];
    var nowMs = (typeof st.nowMs === 'number' && isFinite(st.nowMs)) ? st.nowMs : Date.now();
    var buckets = { live: [], upcoming: [], finished: [] };
    for (var i = 0; i < items.length; i++) {
      var m = items[i];
      if (!m) continue;
      if (m.status === 'live' || m.status === 'halftime') {
        buckets.live.push(m);
      } else if (m.status === 'finished') {
        // Keovip all.json keeps yesterday's FT results too: "Kết thúc hôm nay" only shows same GMT+7 day.
        if (isSameGmt7Day(m.startTimeMs, nowMs)) buckets.finished.push(m);
      } else {
        buckets.upcoming.push(m);
      }
    }

    var defs = [
      { key: 'live', title: 'Đang trực tiếp' },
      { key: 'upcoming', title: 'Sắp diễn ra' },
      { key: 'finished', title: 'Kết thúc hôm nay' }
    ];
    for (var s = 0; s < defs.length; s++) {
      var def = defs[s];
      var section = mk('div', 'nf-sports-section');
      attr(section, 'data-section', def.key);
      section.appendChild(mk('h2', 'nf-sports-section-title', def.title));
      var list = buckets[def.key];
      if (!list.length) {
        section.appendChild(mk('div', 'nf-sports-empty', 'Chưa có trận nào'));
      } else {
        var grid = mk('div', 'nf-sports-cards');
        for (var c = 0; c < list.length; c++) {
          grid.appendChild(renderCard(list[c], h.onOpenMatch));
        }
        section.appendChild(grid);
      }
      hub.appendChild(section);
    }
    r.appendChild(hub);
  }

  function appendScoreboard(page, detail) {
    var d = detail || {};
    page.appendChild(mk('div', 'nf-sports-league-tag nf-match-league', d.leagueName || ''));

    var board = mk('div', 'nf-match-scoreboard');
    var home = mk('div', 'nf-match-team nf-match-home');
    home.appendChild(makeCrest(d.home));
    home.appendChild(mk('div', 'nf-match-team-name', d.home && d.home.name ? d.home.name : ''));
    board.appendChild(home);

    var center = mk('div', 'nf-match-center');
    center.appendChild(mk('div', 'nf-match-score', scoreText(d.score) || 'VS'));
    center.appendChild(mk('div', 'nf-match-status', formatStatus(d, Date.now ? Date.now() : 0)));
    var k = formatKickoff(d.startTimeMs);
    center.appendChild(mk('div', 'nf-match-kickoff', k.time + ' · ' + k.date));
    board.appendChild(center);

    var away = mk('div', 'nf-match-team nf-match-away');
    away.appendChild(makeCrest(d.away));
    away.appendChild(mk('div', 'nf-match-team-name', d.away && d.away.name ? d.away.name : ''));
    board.appendChild(away);
    page.appendChild(board);
  }

  function renderSportsMatch(detail, handlers) {
    var r = root();
    if (!r) return;
    var d = detail || {};
    var h = handlers || {};
    clearNode(r);

    var page = mk('div', 'nf-match-page');
    var back = mk('button', 'nf-match-back nf-focusable', '← Quay lại');
    back.type = 'button';
    back.id = 'nf-match-back';
    back.addEventListener('click', function () {
      if (typeof h.onBack === 'function') h.onBack();
    });
    page.appendChild(back);

    appendScoreboard(page, d);

    var streams = d.streams || [];
    if (streams.length) {
      page.appendChild(mk('div', 'nf-match-streams-title', 'Chọn bình luận viên (BLV)'));
      var list = mk('div', 'nf-match-streams');
      var selectedIdx = 0;
      var itemNodes = [];
      for (var i = 0; i < streams.length; i++) {
        (function (idx, s) {
          var item = mk('button', 'nf-stream-item nf-focusable' + (idx === 0 ? ' nf-stream-item-active' : ''));
          item.type = 'button';
          attr(item, 'data-stream-idx', idx);
          attr(item, 'data-stream-id', s.id || '');
          item.appendChild(mk('span', 'nf-stream-label', s.label || 'BLV'));
          item.appendChild(mk('span', 'nf-stream-quality', s.quality || ''));
          if (s.isVi) item.appendChild(mk('span', 'nf-stream-vi', 'Tiếng Việt'));
          item.addEventListener('click', function () {
            selectedIdx = idx;
            for (var j = 0; j < itemNodes.length; j++) {
              itemNodes[j].className = 'nf-stream-item nf-focusable' + (j === selectedIdx ? ' nf-stream-item-active' : '');
            }
          });
          itemNodes.push(item);
          list.appendChild(item);
        })(i, streams[i]);
      }
      page.appendChild(list);

      var cta = mk('button', 'nf-match-play nf-btn nf-btn-white nf-focusable', '▶ Xem trực tiếp');
      cta.type = 'button';
      cta.id = 'nf-match-play';
      cta.addEventListener('click', function () {
        if (typeof h.onPlay === 'function') h.onPlay(selectedIdx);
      });
      page.appendChild(cta);
    } else {
      page.appendChild(mk('div', 'nf-match-empty', 'Chưa có luồng BLV, thử lại sau'));
      var retry = mk('button', 'nf-btn nf-btn-white nf-focusable', 'Thử lại');
      retry.type = 'button';
      retry.id = 'nf-match-retry';
      retry.addEventListener('click', function () {
        if (typeof h.onRetry === 'function') h.onRetry();
      });
      page.appendChild(retry);
    }
    r.appendChild(page);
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
    loading.appendChild(mk('div', 'nf-match-loading-text', 'Đang tải chi tiết trận đấu...'));
    page.appendChild(loading);
    r.appendChild(page);
  }

  function renderSportsMatchError(errMsg, handlers) {
    var r = root();
    if (!r) return;
    var h = handlers || {};
    clearNode(r);
    var page = mk('div', 'nf-match-page');
    var back = mk('button', 'nf-match-back nf-focusable', '← Quay lại');
    back.type = 'button';
    back.id = 'nf-match-back';
    back.addEventListener('click', function () {
      if (typeof h.onBack === 'function') h.onBack();
    });
    page.appendChild(back);
    page.appendChild(mk('div', 'nf-match-error-title', 'Không tải được chi tiết trận đấu'));
    page.appendChild(mk('div', 'nf-match-error-msg', String(errMsg || 'Vui lòng thử lại sau.')));
    var retry = mk('button', 'nf-btn nf-btn-white nf-focusable', 'Thử lại');
    retry.type = 'button';
    retry.id = 'nf-match-retry';
    retry.addEventListener('click', function () {
      if (typeof h.onRetry === 'function') h.onRetry();
    });
    page.appendChild(retry);
    r.appendChild(page);
  }

  return {
    renderSportsLoading: renderSportsLoading,
    renderSportsError: renderSportsError,
    renderSportsHub: renderSportsHub,
    renderSportsMatch: renderSportsMatch,
    renderSportsMatchLoading: renderSportsMatchLoading,
    renderSportsMatchError: renderSportsMatchError
  };
})();
