/*
 * AnimeTV v2.4.0 - Netflix x Crunchyroll 10-Foot Views (Strict ES5)
 * UI: Full-bleed cinematic Hero (lazy detail description, 2-layer backdrop crossfade)
 *     + Netflix Top Navbar home shelves (2:3 portrait + 16:9 Continue Watching)
 *     + My List / Category Grid / Search / Detail / Settings / Sports.
 */

var WGT_VIEWS = (function () {
  var heroState = {
    card: null,
    progress: null,
    activeLayer: 'a',
    debounceTimer: null,
    loadSeq: 0,
    currentBgUrl: '',
    detailToken: 0,
    detailHandle: null,
    detailKey: ''
  };

  // Session LRU preload cache for Hero backdrop URLs (max 20 entries)
  var heroPreloadMap = {};
  var heroPreloadOrder = [];
  var HERO_CACHE_MAX = 20;

  // Home row registry for windowed image hydration (no off-screen image fetch)
  var homeRowMeta = [];

  function stage() {
    return document.getElementById('nf-main');
  }

  function clear(el) {
    while (el && el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function abortHeroDetail() {
    heroState.detailToken++;
    heroState.detailKey = '';
    if (heroState.detailHandle && heroState.detailHandle.abort) {
      try { heroState.detailHandle.abort(); } catch (e) {}
    }
    heroState.detailHandle = null;
  }

  function clearHeroTimers() {
    if (heroState.debounceTimer) {
      clearTimeout(heroState.debounceTimer);
      heroState.debounceTimer = null;
    }
    abortHeroDetail();
    heroState.loadSeq++;
    heroState.currentBgUrl = '';
    heroState.card = null;
    heroState.progress = null;
    homeRowMeta = [];
    if (typeof WGT_REMOTE !== 'undefined' && WGT_REMOTE.clearHomeGrid) {
      WGT_REMOTE.clearHomeGrid();
    }
  }

  function recordPreloadedHero(url) {
    if (!url || heroPreloadMap[url]) return;
    heroPreloadMap[url] = true;
    heroPreloadOrder.push(url);
    while (heroPreloadOrder.length > HERO_CACHE_MAX) {
      var oldest = heroPreloadOrder.shift();
      delete heroPreloadMap[oldest];
    }
  }

  function cleanMeta(val) {
    if (typeof WGT_UTILS !== 'undefined' && WGT_UTILS.cleanMeta) {
      return WGT_UTILS.cleanMeta(val);
    }
    var s = String(val === null || typeof val === 'undefined' ? '' : val);
    s = s.replace(/^\s+|\s+$/g, '');
    if (!s || s === 'undefined' || s === 'null') return '';
    return s;
  }

  function setScaleX(el, ratio) {
    var clamped = Math.max(0, Math.min(1, ratio || 0));
    var tr = 'scaleX(' + clamped.toFixed(4) + ')';
    if (typeof WGT_UTILS !== 'undefined' && WGT_UTILS.setTransform) {
      WGT_UTILS.setTransform(el, tr);
    } else {
      el.style.webkitTransform = tr;
      el.style.transform = tr;
    }
  }

  function attachSmartImage(img, primaryUrl, fallbackUrl, opts) {
    if (!img) return;
    var o = opts || {};
    var triedFallback = false;
    var wantWide = !!o.wide;
    img.__nfLoaded = false;
    img.className = '';

    function applyUrl(url) {
      if (!url) {
        img.style.visibility = 'hidden';
        return;
      }
      img.onload = function () {
        var w = img.naturalWidth || 0;
        var h = img.naturalHeight || 0;
        if (w > 0 && h > 0) {
          var ratio = w / h;
          var expectWide = wantWide ? 1.2 : 0.9;
          var mismatch = wantWide ? (ratio < expectWide) : (ratio > (1 / expectWide));
          if (mismatch) {
            img.className = 'nf-img-ready nf-img-contain';
          } else {
            img.className = 'nf-img-ready';
          }
        } else {
          img.className = 'nf-img-ready';
        }
        img.__nfLoaded = true;
        img.style.visibility = 'visible';
      };
      img.onerror = function () {
        if (!triedFallback && fallbackUrl && fallbackUrl !== url) {
          triedFallback = true;
          applyUrl(fallbackUrl);
          return;
        }
        img.onerror = null;
        img.onload = null;
        img.style.visibility = 'hidden';
        img.className = '';
      };
      img.src = url;
    }

    applyUrl(primaryUrl || fallbackUrl || '');
  }

  function formatDurationLabel(posSec, durSec) {
    var m = Math.floor((posSec || 0) / 60);
    var d = Math.floor((durSec || 0) / 60);
    if (d > 0) return m + ' / ' + d + ' ph\u00fat';
    return '\u0110\u00e3 xem ' + m + ' ph\u00fat';
  }

  function buildMetaLine(card, progressInfo) {
    var parts = [];
    var origin = cleanMeta(card && card.originTitle);
    var year = cleanMeta(card && card.year);
    var ep = cleanMeta(card && card.epBadge);
    if (origin) parts.push(origin);
    if (year) parts.push(year);
    if (progressInfo && cleanMeta(progressInfo.epName)) {
      parts.push(cleanMeta(progressInfo.epName) + ' (' + formatDurationLabel(progressInfo.positionSec, progressInfo.durationSec) + ')');
    } else if (ep) {
      parts.push(ep);
    }
    return parts.join(' \u2022 ');
  }

  function createPosterCard(card, onSelect, options) {
    var opts = options || {};
    var isWide = !!opts.wide;
    var progressInfo = opts.progressInfo || null;
    var showSourceBadge = !!opts.showSourceBadge;
    var deferImg = !!opts.deferImg;

    var wrap = document.createElement('div');
    wrap.className = isWide ? 'nf-card-wrap nf-card-wrap-wide' : 'nf-card-wrap';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = (isWide ? 'nf-card nf-card-wide nf-focusable' : 'nf-card nf-focusable');
    if (typeof opts.rowIdx === 'number') {
      btn.setAttribute('data-focus-row', String(opts.rowIdx));
    }
    if (typeof opts.colIdx === 'number') {
      btn.setAttribute('data-focus-col', String(opts.colIdx));
    }
    btn.__nfCard = card;
    btn.__nfProgress = progressInfo;
    btn.__nfKicker = opts.kicker || '';

    btn.addEventListener('click', function () {
      if (onSelect) onSelect(card);
    });

    var clip = document.createElement('div');
    clip.className = 'nf-card-clip';

    var thumb = document.createElement('div');
    thumb.className = isWide ? 'nf-card-thumb-wide' : 'nf-card-thumb';

    var imgUrl = isWide ? (card.backdrop || card.poster || '') : (card.poster || card.backdrop || '');
    var fallbackUrl = isWide ? (card.poster || '') : (card.backdrop || '');
    var img = null;
    if (imgUrl) {
      img = document.createElement('img');
      img.alt = cleanMeta(card.title);
      if (deferImg) {
        img.setAttribute('data-src', imgUrl);
      } else {
        attachSmartImage(img, imgUrl, fallbackUrl, { wide: isWide });
      }
      thumb.appendChild(img);
    }
    btn.__nfImg = img;
    btn.__nfImgUrl = imgUrl;
    btn.__nfImgFallback = fallbackUrl;
    btn.__nfImgWide = isWide;

    var shade = document.createElement('div');
    shade.className = 'nf-card-shade';
    thumb.appendChild(shade);

    if (showSourceBadge && card.providerId) {
      var provDef = WGT_PARSER.getProviderDef(card.providerId);
      var srcBadge = document.createElement('span');
      srcBadge.className = 'nf-card-source nf-src-' + card.providerId;
      srcBadge.textContent = provDef ? provDef.name : card.providerId;
      thumb.appendChild(srcBadge);
    }

    var badgeText = cleanMeta(progressInfo ? progressInfo.epName : card.epBadge);
    if (badgeText) {
      var badge = document.createElement('span');
      badge.className = 'nf-card-badge';
      badge.textContent = badgeText;
      thumb.appendChild(badge);
    }

    if (progressInfo && progressInfo.durationSec > 0) {
      var pct = Math.max(4, Math.min(100, Math.round((progressInfo.positionSec / progressInfo.durationSec) * 100)));
      var pTrack = document.createElement('div');
      pTrack.className = 'nf-card-progress';
      var pFill = document.createElement('div');
      pFill.className = 'nf-card-progress-fill';
      setScaleX(pFill, pct / 100);
      pTrack.appendChild(pFill);
      thumb.appendChild(pTrack);
    }

    var body = document.createElement('div');
    body.className = 'nf-card-body';

    var t = document.createElement('div');
    t.className = 'nf-card-title';
    t.textContent = cleanMeta(card.title);
    body.appendChild(t);

    var sub = document.createElement('div');
    sub.className = 'nf-card-sub';
    if (progressInfo) {
      sub.textContent = (cleanMeta(progressInfo.epName) || 'T\u1eadp 1') + ' \u2022 ' + formatDurationLabel(progressInfo.positionSec, progressInfo.durationSec);
    } else {
      sub.textContent = cleanMeta(card.originTitle) || (cleanMeta(card.year) ? (cleanMeta(card.year) + ' \u2022 ' + (cleanMeta(card.lang) || 'Vietsub')) : (cleanMeta(card.lang) || 'Vietsub'));
    }
    body.appendChild(sub);

    clip.appendChild(thumb);
    clip.appendChild(body);
    btn.appendChild(clip);
    wrap.appendChild(btn);
    return { wrap: wrap, btn: btn };
  }

  function createMoreCard(label, rowIdx, colIdx, onClick) {
    var wrap = document.createElement('div');
    wrap.className = 'nf-card-wrap';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nf-card nf-card-more nf-focusable';
    btn.setAttribute('data-focus-row', String(rowIdx));
    btn.setAttribute('data-focus-col', String(colIdx));
    btn.addEventListener('click', function () {
      if (onClick) onClick();
    });

    var ic = document.createElement('div');
    ic.className = 'nf-card-more-icon';
    ic.textContent = '\u00bb';
    btn.appendChild(ic);

    var lbl = document.createElement('div');
    lbl.className = 'nf-card-more-label';
    lbl.textContent = label || 'Xem t\u1ea5t c\u1ea3';
    btn.appendChild(lbl);

    wrap.appendChild(btn);
    return { wrap: wrap, btn: btn };
  }

  function hydrateWindow(centerRow, centerCol) {
    var rMin = Math.max(0, centerRow - 1);
    var rMax = Math.min(homeRowMeta.length - 1, centerRow + 1);
    for (var r = rMin; r <= rMax; r++) {
      var meta = homeRowMeta[r];
      if (!meta || !meta.items || !meta.items.length) continue;
      var cStart = (r === centerRow) ? Math.max(0, centerCol - 2) : 0;
      var cEnd = (r === centerRow)
        ? Math.min(meta.items.length - 1, centerCol + (meta.visibleCols || 7) + 1)
        : Math.min(meta.items.length - 1, (meta.visibleCols || 7));
      for (var c = cStart; c <= cEnd; c++) {
        var btn = meta.items[c];
        if (btn && btn.__nfImg && btn.__nfImgUrl && !btn.__nfImgLoaded) {
          btn.__nfImgLoaded = true;
          attachSmartImage(btn.__nfImg, btn.__nfImgUrl, btn.__nfImgFallback || '', { wide: !!btn.__nfImgWide });
          if (btn.__nfImg.removeAttribute) {
            btn.__nfImg.removeAttribute('data-src');
          }
        }
      }
    }
  }

  function swapHeroBackdrop(url) {
    var layerA = document.getElementById('nf-hero-bg-a');
    var layerB = document.getElementById('nf-hero-bg-b');
    if (!layerA || !layerB || !url || url === heroState.currentBgUrl) return;

    var seq = ++heroState.loadSeq;
    var nextKey = heroState.activeLayer === 'a' ? 'b' : 'a';
    var nextEl = nextKey === 'a' ? layerA : layerB;
    var prevEl = nextKey === 'a' ? layerB : layerA;

    function doSwap() {
      if (seq !== heroState.loadSeq) return;
      nextEl.src = url;
      nextEl.className = 'nf-hero-bg-layer nf-hero-bg-show';
      prevEl.className = 'nf-hero-bg-layer';
      heroState.activeLayer = nextKey;
      heroState.currentBgUrl = url;
    }

    if (heroPreloadMap[url]) {
      doSwap();
      return;
    }

    if (typeof Image === 'function') {
      var pre = new Image();
      pre.onload = function () {
        recordPreloadedHero(url);
        doSwap();
      };
      pre.onerror = function () {
        // Keep the previous clean layer instead of showing a broken image
        heroState.currentBgUrl = url;
      };
      pre.src = url;
    } else {
      recordPreloadedHero(url);
      doSwap();
    }
  }

  function isHeroInMyList(card) {
    if (!card || typeof WGT_STORAGE === 'undefined' || !WGT_STORAGE.isInMyList) return false;
    return !!WGT_STORAGE.isInMyList(card.slug, card.providerId);
  }

  function updateHeroMyListLabel(card) {
    var btn = document.getElementById('nf-hero-mylist');
    if (!btn) return;
    var inList = isHeroInMyList(card);
    btn.textContent = inList ? '\u2713  Trong danh s\u00e1ch' : '+  Danh s\u00e1ch';
    btn.className = 'nf-btn nf-focusable ' + (inList ? 'nf-btn-saved' : 'nf-btn-glass') +
      (String(btn.className || '').indexOf('nf-focused') !== -1 ? ' nf-focused' : '');
  }

  function addHeroMetaItem(container, cls, text) {
    if (!text) return;
    var el = document.createElement('span');
    el.className = cls;
    el.textContent = text;
    container.appendChild(el);
  }

  function renderHeroMeta(container, card, progressInfo) {
    if (!container) return;
    clear(container);
    if (!card) return;
    var quality = cleanMeta(card.quality);
    var epBadge = cleanMeta(progressInfo ? progressInfo.epName : card.epBadge);
    addHeroMetaItem(container, 'nf-hero-match', cleanMeta(card.lang) || 'Vietsub');
    addHeroMetaItem(container, 'nf-hero-year', cleanMeta(card.year));
    if (quality && quality.toLowerCase() !== epBadge.toLowerCase()) {
      addHeroMetaItem(container, 'nf-hero-chip', quality);
    }
    if (epBadge && epBadge.toLowerCase() !== quality.toLowerCase()) {
      addHeroMetaItem(container, 'nf-hero-chip', epBadge);
    }
    if (progressInfo) {
      addHeroMetaItem(container, 'nf-hero-resume', formatDurationLabel(progressInfo.positionSec, progressInfo.durationSec));
    }
  }

  function loadHeroDescription(card) {
    var descEl = document.getElementById('nf-hero-desc');
    var inline = cleanMeta(card && card.description);
    if (descEl) descEl.textContent = inline;

    if (!card || !card.slug || inline) {
      abortHeroDetail();
      return;
    }

    var key = (card.providerId || '') + '|' + card.slug;
    if (heroState.detailKey === key && heroState.detailHandle) return;

    abortHeroDetail();
    var token = ++heroState.detailToken;
    heroState.detailKey = key;
    if (typeof WGT_API === 'undefined' || !WGT_API.fetchDetail) return;

    var tLimit = (WGT_CONFIG && WGT_CONFIG.requestTimeoutMs) ? Math.min(6000, WGT_CONFIG.requestTimeoutMs) : 6000;
    heroState.detailHandle = WGT_API.fetchDetail(
      card.slug,
      card.providerId,
      function (detail) {
        if (token !== heroState.detailToken) return;
        heroState.detailHandle = null;
        if (!detail || !cleanMeta(detail.description)) return;
        card.description = cleanMeta(detail.description);
        var el = document.getElementById('nf-hero-desc');
        if (el && heroState.card === card) {
          el.textContent = cleanMeta(detail.description);
        }
      },
      function () {
        if (token === heroState.detailToken) heroState.detailHandle = null;
      },
      { timeoutMs: tLimit }
    );
  }

  function applyHeroContent(card, kickerText, progressInfo) {
    if (!card) return;
    heroState.card = card;
    heroState.progress = progressInfo || null;

    var kickerEl = document.getElementById('nf-hero-kicker');
    var titleEl = document.getElementById('nf-hero-title');
    var metaEl = document.getElementById('nf-hero-sub');
    var playBtn = document.getElementById('nf-hero-play');
    var qualityEl = document.getElementById('nf-hero-quality');

    if (kickerEl) {
      kickerEl.textContent = cleanMeta(kickerText) || 'N\u1ed4I B\u1eacT H\u00d4M NAY';
    }
    if (titleEl) {
      titleEl.textContent = cleanMeta(card.title);
    }
    if (metaEl) {
      renderHeroMeta(metaEl, card, progressInfo);
    }
    loadHeroDescription(card);
    updateHeroMyListLabel(card);
    if (qualityEl) {
      var qTxt = cleanMeta(card.quality);
      qualityEl.textContent = qTxt ? qTxt.toUpperCase() : '';
      qualityEl.style.display = qTxt ? 'block' : 'none';
    }
    if (playBtn) {
      if (progressInfo && cleanMeta(progressInfo.epName)) {
        playBtn.textContent = '\u25b6  Ti\u1ebfp t\u1ee5c ' + cleanMeta(progressInfo.epName);
      } else {
        playBtn.textContent = '\u25b6  Ph\u00e1t';
      }
    }

    var bgUrl = cleanMeta(card.backdrop) || cleanMeta(card.poster);
    if (bgUrl) {
      swapHeroBackdrop(bgUrl);
    }
  }

  function scheduleHeroUpdate(card, kickerText, progressInfo) {
    if (!card) return;
    if (heroState.debounceTimer) {
      clearTimeout(heroState.debounceTimer);
    }
    heroState.debounceTimer = setTimeout(function () {
      heroState.debounceTimer = null;
      applyHeroContent(card, kickerText, progressInfo);
    }, 320);
  }

  function updateFranchiseSub(btn) {
    var subEl = document.getElementById('nf-franchise-sub');
    if (!subEl || !btn) return;
    if (btn.id === 'nf-franchise-sort') {
      subEl.textContent = 'B\u1ea5m OK \u0111\u1ec3 \u0111\u1ed5i th\u1ee9 t\u1ef1: Theo ph\u1ea7n / N\u0103m c\u0169 \u2192 m\u1edbi / N\u0103m m\u1edbi \u2192 c\u0169';
      return;
    }
    var yr = btn.getAttribute ? cleanMeta(btn.getAttribute('data-year')) : '';
    var title = btn.getAttribute ? cleanMeta(btn.getAttribute('data-title')) : '';
    var parts = [];
    if (yr) parts.push('N\u0103m ' + yr);
    if (title) parts.push(title);
    subEl.textContent = parts.join(' \u2022 ');
  }

  function prewarmAnimeVietSubEpisode(providerId, episodeUrl, opts) {
    if (providerId !== 'animevietsub' || !episodeUrl) return;
    if (typeof WGT_API === 'undefined' || !WGT_API || typeof WGT_API.prewarmEpisode !== 'function') return;
    try {
      WGT_API.prewarmEpisode(episodeUrl, opts);
    } catch (e) {}
  }

  function handleFocusChange(el, rowIdx, colIdx) {
    if (!el) return;
    if (typeof rowIdx === 'number' && typeof colIdx === 'number') {
      hydrateWindow(rowIdx, colIdx);
    }
    if (el.__nfPrewarmUrl) {
      prewarmAnimeVietSubEpisode(el.__nfProviderId || '', el.__nfPrewarmUrl);
    }
    if (el.className && (String(el.className).indexOf('nf-franchise-btn') !== -1 || String(el.className).indexOf('nf-franchise-sort-btn') !== -1)) {
      updateFranchiseSub(el);
    }
    if (el.__nfCard && document.getElementById('nf-hero-box')) {
      scheduleHeroUpdate(el.__nfCard, el.__nfKicker, el.__nfProgress);
    }
  }

  function renderSkeleton(kind) {
    clearHeroTimers();
    var root = stage();
    if (!root) return;
    clear(root);
    root.className = (kind === 'home') ? 'nf-route-home' : '';

    var wrap = document.createElement('div');
    wrap.className = 'nf-skel-stage' + (kind === 'home' ? ' nf-skel-home' : '');

    if (kind === 'home' || kind === 'detail') {
      var h = document.createElement('div');
      h.className = 'nf-skel-box nf-skel-hero';
      wrap.appendChild(h);
    }

    var rows = kind === 'grid' ? 2 : 1;
    for (var r = 0; r < rows; r++) {
      var t = document.createElement('div');
      t.className = 'nf-skel-box nf-skel-title';
      wrap.appendChild(t);

      var row = document.createElement('div');
      row.className = 'nf-skel-row';
      for (var c = 0; c < 6; c++) {
        var card = document.createElement('div');
        card.className = 'nf-skel-box nf-skel-card';
        row.appendChild(card);
      }
      wrap.appendChild(row);
    }

    root.appendChild(wrap);
  }

  function renderLoading(msg) {
    clearHeroTimers();
    var root = stage();
    if (!root) return;
    clear(root);
    root.className = '';

    var box = document.createElement('div');
    box.className = 'nf-center-state';

    var spin = document.createElement('div');
    spin.className = 'nf-spinner';
    box.appendChild(spin);

    var txt = document.createElement('div');
    txt.className = 'nf-state-text';
    txt.textContent = msg || '\u0110ang t\u1ea3i...';
    box.appendChild(txt);

    root.appendChild(box);
  }

  function renderError(title, detail, onRetry, onSettings) {
    clearHeroTimers();
    var root = stage();
    if (!root) return;
    clear(root);
    root.className = '';

    var box = document.createElement('div');
    box.className = 'nf-center-state';

    var h = document.createElement('div');
    h.className = 'nf-state-title';
    h.textContent = title || 'Kh\u00f4ng th\u1ec3 k\u1ebft n\u1ed1i';
    box.appendChild(h);

    var p = document.createElement('div');
    p.className = 'nf-state-text';
    p.textContent = detail || 'Ki\u1ec3m tra k\u1ebft n\u1ed1i m\u1ea1ng ho\u1eb7c \u0111\u1ed5i ngu\u1ed3n API trong C\u00e0i \u0111\u1eb7t.';
    box.appendChild(p);

    var row = document.createElement('div');
    row.className = 'nf-hero-actions';
    row.style.justifyContent = 'center';

    var retry = document.createElement('button');
    retry.type = 'button';
    retry.id = 'nf-btn-retry';
    retry.className = 'nf-btn nf-btn-white nf-focusable';
    retry.textContent = 'Th\u1eed l\u1ea1i';
    retry.addEventListener('click', function () {
      if (onRetry) onRetry();
    });
    row.appendChild(retry);

    if (onSettings) {
      var stBtn = document.createElement('button');
      stBtn.type = 'button';
      stBtn.className = 'nf-btn nf-btn-glass nf-focusable';
      stBtn.textContent = '\u0110\u1ed5i ngu\u1ed3n API';
      stBtn.addEventListener('click', onSettings);
      row.appendChild(stBtn);
    }

    box.appendChild(row);
    root.appendChild(box);
  }

  function renderHome(homeData, historyList, myList, handlers) {
    clearHeroTimers();
    var root = stage();
    if (!root) return;
    clear(root);
    root.className = 'nf-route-home';
    handlers = handlers || {};

    var winW = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 1920;
    var winH = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 1080;
    var compact = (winW < 1500 || winH < 850);
    var edgePad = compact ? 54 : 68;
    var stepPortrait = compact ? 164 : 216;
    var stepWide = compact ? 268 : 356;
    var visiblePortrait = compact ? 7 : 8;
    var visibleWide = compact ? 4 : 5;
    var gap = compact ? 12 : 16;

    var homeStage = document.createElement('div');
    homeStage.id = 'nf-home-stage';
    homeStage.className = 'nf-home-stage';

    var gridRows = [];
    var featured = homeData && homeData.featured ? homeData.featured : null;
    if (!featured && historyList && historyList.length) {
      featured = historyList[0];
    }

    if (featured) {
      var hero = document.createElement('section');
      hero.id = 'nf-hero-box';
      hero.className = 'nf-hero';

      var initBgUrl = cleanMeta(featured.backdrop) || cleanMeta(featured.poster);
      var bgA = document.createElement('img');
      bgA.id = 'nf-hero-bg-a';
      bgA.className = 'nf-hero-bg-layer nf-hero-bg-show';
      bgA.src = initBgUrl;
      bgA.alt = '';
      hero.appendChild(bgA);
      recordPreloadedHero(initBgUrl);

      var bgB = document.createElement('img');
      bgB.id = 'nf-hero-bg-b';
      bgB.className = 'nf-hero-bg-layer';
      bgB.alt = '';
      hero.appendChild(bgB);

      heroState.activeLayer = 'a';
      heroState.currentBgUrl = initBgUrl;
      heroState.card = featured;

      var gradL = document.createElement('div');
      gradL.className = 'nf-hero-grad-left';
      hero.appendChild(gradL);

      var gradB = document.createElement('div');
      gradB.className = 'nf-hero-grad-bottom';
      hero.appendChild(gradB);

      var vignette = document.createElement('div');
      vignette.className = 'nf-hero-vignette';
      hero.appendChild(vignette);

      var content = document.createElement('div');
      content.className = 'nf-hero-content';

      var tag = document.createElement('div');
      tag.id = 'nf-hero-kicker';
      tag.className = 'nf-hero-kicker';
      tag.textContent = 'N\u1ed4I B\u1eacT H\u00d4M NAY';
      content.appendChild(tag);

      var title = document.createElement('h1');
      title.id = 'nf-hero-title';
      title.className = 'nf-hero-title';
      title.textContent = cleanMeta(featured.title);
      content.appendChild(title);

      var sub = document.createElement('div');
      sub.id = 'nf-hero-sub';
      sub.className = 'nf-hero-sub nf-hero-meta';
      content.appendChild(sub);

      var desc = document.createElement('div');
      desc.id = 'nf-hero-desc';
      desc.className = 'nf-hero-desc';
      content.appendChild(desc);

      var actions = document.createElement('div');
      actions.className = 'nf-hero-actions';

      var playNow = document.createElement('button');
      playNow.type = 'button';
      playNow.id = 'nf-hero-play';
      playNow.className = 'nf-btn nf-btn-white nf-focusable';
      playNow.setAttribute('data-focus-row', '0');
      playNow.setAttribute('data-focus-col', '0');
      playNow.textContent = '\u25b6  Ph\u00e1t';
      playNow.addEventListener('click', function () {
        if (handlers.onQuickPlay && heroState.card) {
          handlers.onQuickPlay(heroState.card);
        }
      });
      actions.appendChild(playNow);

      var listBtn = document.createElement('button');
      listBtn.type = 'button';
      listBtn.id = 'nf-hero-mylist';
      listBtn.className = 'nf-btn nf-btn-glass nf-focusable';
      listBtn.setAttribute('data-focus-row', '0');
      listBtn.setAttribute('data-focus-col', '1');
      listBtn.textContent = '+  Danh s\u00e1ch';
      listBtn.addEventListener('click', function () {
        if (!heroState.card) return;
        var nowSaved = false;
        if (handlers.onToggleMyList) {
          nowSaved = !!handlers.onToggleMyList(heroState.card);
        } else if (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE.toggleMyList) {
          nowSaved = !!WGT_STORAGE.toggleMyList(heroState.card);
        }
        var focusedCls = String(listBtn.className || '').indexOf('nf-focused') !== -1 ? ' nf-focused' : '';
        listBtn.className = 'nf-btn nf-focusable ' + (nowSaved ? 'nf-btn-saved' : 'nf-btn-glass') + focusedCls;
        listBtn.textContent = nowSaved ? '\u2713  Trong danh s\u00e1ch' : '+  Danh s\u00e1ch';
      });
      actions.appendChild(listBtn);

      var infoBtn = document.createElement('button');
      infoBtn.type = 'button';
      infoBtn.id = 'nf-hero-detail';
      infoBtn.className = 'nf-btn nf-btn-glass nf-focusable';
      infoBtn.setAttribute('data-focus-row', '0');
      infoBtn.setAttribute('data-focus-col', '2');
      infoBtn.textContent = 'Th\u00f4ng tin th\u00eam';
      infoBtn.addEventListener('click', function () {
        if (handlers.onOpenDetail && heroState.card) {
          handlers.onOpenDetail(heroState.card);
        }
      });
      actions.appendChild(infoBtn);

      content.appendChild(actions);
      hero.appendChild(content);

      var qualityBadge = document.createElement('div');
      qualityBadge.id = 'nf-hero-quality';
      qualityBadge.className = 'nf-hero-quality';
      hero.appendChild(qualityBadge);

      homeStage.appendChild(hero);

      var heroItems = [playNow, listBtn, infoBtn];
      gridRows.push({
        type: 'hero',
        items: heroItems,
        innerEl: null,
        cardStep: 0,
        maxScrollX: 0,
        topOffset: 0,
        visibleCols: 3
      });
      homeRowMeta.push({ items: heroItems, visibleCols: 3 });
    }

    var rowsVp = document.createElement('div');
    rowsVp.id = 'nf-home-rows-viewport';
    rowsVp.className = 'nf-home-rows-viewport';

    var rowsInner = document.createElement('div');
    rowsInner.id = 'nf-home-rows-inner';
    rowsInner.className = 'nf-home-rows-inner';
    rowsVp.appendChild(rowsInner);
    homeStage.appendChild(rowsVp);
    root.appendChild(homeStage);

    if (featured) {
      // Populate initial Hero content (title/meta/actions + lazy description fetch)
      applyHeroContent(featured, 'N\u1ed4I B\u1eacT H\u00d4M NAY', null);
    }

    // Measure viewport width ONCE right after attaching (never during keydown!)
    var viewportWidth = (rowsVp && rowsVp.offsetWidth) ? rowsVp.offsetWidth : winW;
    var usableWidth = viewportWidth - edgePad * 2;
    var rowCursor = gridRows.length;
    var shelfSections = [];

    function addShelfRow(titleText, items, opts) {
      if (!items || !items.length) return;
      var isWide = !!opts.wide;
      var maxCards = Math.min(items.length, 15);
      var cardStep = isWide ? stepWide : stepPortrait;
      var visibleCols = isWide ? visibleWide : visiblePortrait;

      var sec = document.createElement('section');
      sec.className = 'nf-row-section';

      var head = document.createElement('div');
      head.className = 'nf-row-head';
      var st = document.createElement('h2');
      st.className = 'nf-row-title';
      st.textContent = titleText;
      head.appendChild(st);
      sec.appendChild(head);

      var vp = document.createElement('div');
      vp.className = 'nf-row-viewport';

      var inner = document.createElement('div');
      inner.className = 'nf-row-inner';

      var rowBtns = [];
      for (var i = 0; i < maxCards; i++) {
        (function (item, cIdx) {
          var cardData = opts.mapItem ? opts.mapItem(item) : item;
          var progInfo = opts.getProgress ? opts.getProgress(item) : null;
          var onClick = opts.onItemClick ? function () { opts.onItemClick(item); } : handlers.onOpenDetail;
          var created = createPosterCard(cardData, onClick, {
            wide: isWide,
            progressInfo: progInfo,
            rowIdx: rowCursor,
            colIdx: cIdx,
            kicker: opts.kicker || titleText,
            deferImg: true
          });
          inner.appendChild(created.wrap);
          rowBtns.push(created.btn);
        })(items[i], i);
      }

      if (opts.onMore) {
        var moreTile = createMoreCard('Xem t\u1ea5t c\u1ea3', rowCursor, rowBtns.length, opts.onMore);
        inner.appendChild(moreTile.wrap);
        rowBtns.push(moreTile.btn);
      }

      vp.appendChild(inner);
      sec.appendChild(vp);
      rowsInner.appendChild(sec);

      var totalWidth = rowBtns.length * cardStep;
      var maxScrollX = Math.max(0, totalWidth - gap - usableWidth);
      var rowDescriptor = {
        type: 'shelf',
        items: rowBtns,
        innerEl: inner,
        cardStep: cardStep,
        maxScrollX: maxScrollX,
        topOffset: 0,
        visibleCols: visibleCols
      };
      gridRows.push(rowDescriptor);
      homeRowMeta.push({ items: rowBtns, visibleCols: visibleCols });
      var fbHead = compact ? 32 : 36;
      var fbRow = isWide ? (compact ? 196 : 252) : (compact ? 228 : 300);
      var fbPad = compact ? 24 : 38;
      shelfSections.push({ sec: sec, descriptor: rowDescriptor, fallbackHeight: fbHead + fbRow + fbPad });
      rowCursor++;
    }

    // Row 1: Continue Watching (16:9 wide cards, hidden if empty)
    if (historyList && historyList.length) {
      addShelfRow('Ti\u1ebfp t\u1ee5c xem', historyList, {
        wide: true,
        kicker: '\u0110ANG XEM D\u1ede',
        mapItem: function (item) {
          return {
            slug: item.slug,
            title: item.title,
            originTitle: item.originTitle,
            poster: item.poster,
            backdrop: item.backdrop || item.poster,
            epBadge: item.epName || 'Ti\u1ebfp t\u1ee5c',
            providerId: item.providerId
          };
        },
        getProgress: function (item) { return item; },
        onItemClick: function (item) {
          if (handlers.onResumeItem) handlers.onResumeItem(item);
        }
      });
    }

    // Row 2: My List (2:3 cards, hidden if empty)
    if (myList && myList.length) {
      addShelfRow('Danh s\u00e1ch c\u1ee7a t\u00f4i', myList, {
        wide: false,
        kicker: 'DANH S\u00c1CH C\u1ee6A T\u00d4I',
        onMore: function () {
          if (handlers.onOpenMyList) handlers.onOpenMyList();
        }
      });
    }

    // Catalog Shelves (Anime Mới Cập Nhật, Anime Nhật Bản, Hoạt Hình Trung Quốc)
    var shelves = homeData && homeData.shelves ? homeData.shelves : [];
    for (var s = 0; s < shelves.length; s++) {
      (function (shelf) {
        if (!shelf || !shelf.items || !shelf.items.length) return;
        addShelfRow(shelf.title, shelf.items, {
          wide: false,
          kicker: shelf.title,
          onMore: function () {
            if (handlers.onOpenCategory) handlers.onOpenCategory(shelf.category, shelf.title, 1);
          }
        });
      })(shelves[s]);
    }

    // Cache vertical offsets ONCE after render (fallback to deterministic heights in headless tests)
    var yCursor = 0;
    for (var k = 0; k < shelfSections.length; k++) {
      var entry = shelfSections[k];
      entry.descriptor.topOffset = (typeof entry.sec.offsetTop === 'number' && entry.sec.offsetTop > 0)
        ? entry.sec.offsetTop
        : yCursor;
      var hMeasured = (typeof entry.sec.offsetHeight === 'number' && entry.sec.offsetHeight > 0)
        ? entry.sec.offsetHeight
        : entry.fallbackHeight;
      yCursor += hMeasured;
    }

    // Hydrate ONLY initial visible window (row 0..2, visible columns)
    hydrateWindow(0, 0);
    hydrateWindow(1, 0);

    if (typeof WGT_REMOTE !== 'undefined' && WGT_REMOTE.registerHomeGrid) {
      WGT_REMOTE.registerHomeGrid({
        rowsInnerEl: rowsInner,
        viewportWidth: viewportWidth,
        rows: gridRows
      });
    }
  }

  function renderGrid(listData, titleOverride, handlers) {
    clearHeroTimers();
    var root = stage();
    if (!root) return;
    clear(root);
    root.className = '';

    var sec = document.createElement('section');
    sec.className = 'nf-grid-section';

    var head = document.createElement('div');
    head.className = 'nf-row-head';

    var title = document.createElement('h1');
    title.className = 'nf-page-title';
    title.textContent = titleOverride || listData.title || 'Danh s\u00e1ch Anime';
    head.appendChild(title);

    if (listData.pagination && listData.pagination.totalPages > 1) {
      var pill = document.createElement('div');
      pill.className = 'nf-page-pill';
      pill.textContent = 'Trang ' + listData.pagination.currentPage + ' / ' + listData.pagination.totalPages;
      head.appendChild(pill);
    }
    sec.appendChild(head);

    var items = listData.items || [];
    if (!items.length) {
      var empty = document.createElement('div');
      empty.className = 'nf-state-text';
      empty.textContent = handlers.emptyMessage || 'Kh\u00f4ng t\u00ecm th\u1ea5y anime n\u00e0o.';
      sec.appendChild(empty);
      root.appendChild(sec);
      return;
    }

    var grid = document.createElement('div');
    grid.className = 'nf-grid';
    for (var i = 0; i < items.length; i++) {
      grid.appendChild(createPosterCard(items[i], handlers.onOpenDetail, {
        rowIdx: Math.floor(i / 7),
        colIdx: i % 7
      }).wrap);
    }
    sec.appendChild(grid);
    if (listData.pagination && listData.pagination.totalPages > 1 && handlers.onPageChange) {
      var cur = listData.pagination.currentPage;
      var total = listData.pagination.totalPages;
      var pBar = document.createElement('div');
      pBar.className = 'nf-pagination';

      if (cur > 1) {
        var prev = document.createElement('button');
        prev.type = 'button';
        prev.className = 'nf-page-btn nf-focusable';
        prev.textContent = '\u00ab Trang tr\u01b0\u1edbc';
        prev.addEventListener('click', function () {
          handlers.onPageChange(cur - 1);
        });
        pBar.appendChild(prev);
      }

      var startP = Math.max(1, cur - 2);
      var endP = Math.min(total, cur + 2);
      for (var p = startP; p <= endP; p++) {
        (function (pg) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'nf-page-btn nf-focusable' + (pg === cur ? ' nf-btn-active' : '');
          b.textContent = String(pg);
          b.addEventListener('click', function () {
            if (pg !== cur) handlers.onPageChange(pg);
          });
          pBar.appendChild(b);
        })(p);
      }

      if (cur < total) {
        var next = document.createElement('button');
        next.type = 'button';
        next.className = 'nf-page-btn nf-focusable';
        next.textContent = 'Trang sau \u00bb';
        next.addEventListener('click', function () {
          handlers.onPageChange(cur + 1);
        });
        pBar.appendChild(next);
      }

      sec.appendChild(pBar);
    }

    root.appendChild(sec);
  }

  function renderSearch(query, recentList, resultData, handlers) {
    clearHeroTimers();
    var root = stage();
    if (!root) return;
    clear(root);
    root.className = '';

    var sec = document.createElement('section');
    sec.className = 'nf-grid-section nf-search-section';

    var searchHead = document.createElement('h1');
    searchHead.className = 'nf-page-title nf-search-title';
    searchHead.textContent = 'T\u00ecm ki\u1ebfm';
    sec.appendChild(searchHead);

    var bar = document.createElement('div');
    bar.className = 'nf-search-bar';

    var input = document.createElement('input');
    input.id = 'nf-search-input';
    input.type = 'text';
    input.className = 'nf-input nf-focusable';
    input.placeholder = 'Nh\u1eadp t\u00ean anime (v\u00ed d\u1ee5: Naruto, One Piece, Conan)...';
    input.value = query || '';
    input.setAttribute('autocomplete', 'off');
    var submittedValue = query || '';

    function triggerSearch() {
      var val = String(input.value || '').replace(/^\s+|\s+$/g, '');
      if (!val) return;
      submittedValue = val;
      input.__nfManualBlur = true;
      try { input.blur(); } catch (e) {}
      if (handlers.onSubmit) handlers.onSubmit(val);
    }

    input.addEventListener('keydown', function (e) {
      var code = e.keyCode || e.which || 0;
      if (code === WGT_CONFIG.keys.ENTER || code === WGT_CONFIG.keys.IME_DONE) {
        e.preventDefault();
        e.stopPropagation();
        triggerSearch();
      } else if (code === WGT_CONFIG.keys.IME_CANCEL) {
        e.preventDefault();
        e.stopPropagation();
        input.__nfManualBlur = true;
        try { input.blur(); } catch (err) {}
      }
    });

    input.addEventListener('blur', function () {
      if (input.__nfManualBlur) {
        input.__nfManualBlur = false;
        return;
      }
      var val = String(input.value || '').replace(/^\s+|\s+$/g, '');
      if (val && val !== submittedValue) {
        triggerSearch();
      }
    });
    bar.appendChild(input);

    var submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.id = 'nf-search-submit';
    submitBtn.className = 'nf-btn nf-btn-accent nf-focusable';
    submitBtn.textContent = 'T\u00ecm ki\u1ebfm';
    submitBtn.addEventListener('click', function () {
      var v = String(input.value || '').replace(/^\s+|\s+$/g, '');
      if (v && handlers.onSubmit) handlers.onSubmit(v);
    });
    bar.appendChild(submitBtn);
    sec.appendChild(bar);

    if (recentList && recentList.length) {
      var chipsHead = document.createElement('div');
      chipsHead.className = 'nf-chips-head';
      var chipsLabel = document.createElement('span');
      chipsLabel.className = 'nf-chips-label';
      chipsLabel.textContent = 'T\u00ecm g\u1ea7n \u0111\u00e2y';
      chipsHead.appendChild(chipsLabel);

      if (handlers.onClearRecent) {
        var clrChip = document.createElement('button');
        clrChip.type = 'button';
        clrChip.className = 'nf-chip-clear nf-focusable';
        clrChip.textContent = 'X\u00f3a l\u1ecbch s\u1eed t\u00ecm';
        clrChip.addEventListener('click', function () {
          handlers.onClearRecent();
        });
        chipsHead.appendChild(clrChip);
      }
      sec.appendChild(chipsHead);

      var chips = document.createElement('div');
      chips.className = 'nf-chips';
      for (var r = 0; r < recentList.length; r++) {
        (function (term) {
          var chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'nf-chip nf-focusable';
          chip.textContent = term;
          chip.addEventListener('click', function () {
            input.value = term;
            if (handlers.onSubmit) handlers.onSubmit(term);
          });
          chips.appendChild(chip);
        })(recentList[r]);
      }
      sec.appendChild(chips);
    }

    if (!resultData && WGT_CONFIG.popularSearches && WGT_CONFIG.popularSearches.length) {
      var popHead = document.createElement('div');
      popHead.className = 'nf-chips-head';
      var popLabel = document.createElement('span');
      popLabel.className = 'nf-chips-label';
      popLabel.textContent = 'G\u1ee3i \u00fd ph\u1ed5 bi\u1ebfn';
      popHead.appendChild(popLabel);
      sec.appendChild(popHead);

      var popChips = document.createElement('div');
      popChips.className = 'nf-chips';
      for (var ps = 0; ps < WGT_CONFIG.popularSearches.length; ps++) {
        (function (term) {
          var pchip = document.createElement('button');
          pchip.type = 'button';
          pchip.className = 'nf-chip nf-chip-suggest nf-focusable';
          pchip.textContent = term;
          pchip.addEventListener('click', function () {
            input.value = term;
            if (handlers.onSubmit) handlers.onSubmit(term);
          });
          popChips.appendChild(pchip);
        })(WGT_CONFIG.popularSearches[ps]);
      }
      sec.appendChild(popChips);
    }

    if (resultData) {
      var head = document.createElement('div');
      head.className = 'nf-row-head';
      var title = document.createElement('h2');
      title.className = 'nf-row-title';
      title.textContent = 'K\u1ebft qu\u1ea3 cho "' + query + '"';
      head.appendChild(title);

      if (resultData.sourceSummary) {
        var sumPill = document.createElement('div');
        sumPill.className = 'nf-page-pill';
        sumPill.textContent = resultData.sourceSummary;
        head.appendChild(sumPill);
      }
      sec.appendChild(head);

      var items = resultData.items || [];
      if (items.length) {
        var grid = document.createElement('div');
        grid.className = 'nf-grid';
        for (var i = 0; i < items.length; i++) {
          grid.appendChild(createPosterCard(items[i], handlers.onOpenDetail, {
            showSourceBadge: true,
            rowIdx: Math.floor(i / 7),
            colIdx: i % 7
          }).wrap);
        }
        sec.appendChild(grid);
      } else {
        var none = document.createElement('div');
        none.className = 'nf-state-text';
        none.textContent = 'Kh\u00f4ng t\u00ecm th\u1ea5y anime ph\u00f9 h\u1ee3p tr\u00ean c\u1ea3 3 ngu\u1ed3n.';
        sec.appendChild(none);
      }
    }

    root.appendChild(sec);
  }

  function renderDetail(detail, savedProg, selectedServerIdx, handlers, selectedTabIdx) {
    clearHeroTimers();
    var root = stage();
    if (!root) return;
    clear(root);
    root.className = '';

    var sIdx = Math.max(0, Math.min(selectedServerIdx || 0, (detail.servers.length || 1) - 1));
    var inMyList = (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE.isInMyList)
      ? WGT_STORAGE.isInMyList(detail.slug, detail.providerId)
      : false;
    var watchedEps = (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE.getWatchedEpisodes)
      ? WGT_STORAGE.getWatchedEpisodes(detail.slug, detail.providerId)
      : [];

    var page = document.createElement('div');
    page.className = 'nf-detail-page';

    // Fullscreen background image + dark overlay scrim
    var bgUrl = cleanMeta(detail.backdrop) || cleanMeta(detail.poster);
    if (bgUrl) {
      var bgWrap = document.createElement('div');
      bgWrap.className = 'nf-detail-backdrop-wrap';
      var bgImg = document.createElement('img');
      bgImg.className = 'nf-detail-backdrop-img';
      bgImg.src = bgUrl;
      bgImg.alt = '';
      bgWrap.appendChild(bgImg);
      var scrim = document.createElement('div');
      scrim.className = 'nf-detail-backdrop-scrim';
      bgWrap.appendChild(scrim);
      page.appendChild(bgWrap);
    }

    var hero = document.createElement('section');
    hero.className = 'nf-detail-hero';

    var inner = document.createElement('div');
    inner.className = 'nf-detail-inner';

    var poster = document.createElement('img');
    poster.className = 'nf-detail-poster';
    poster.src = cleanMeta(detail.poster);
    poster.alt = cleanMeta(detail.title);
    inner.appendChild(poster);

    var info = document.createElement('div');
    info.className = 'nf-detail-info';

    var h1 = document.createElement('h1');
    h1.className = 'nf-detail-title';
    h1.textContent = cleanMeta(detail.title);
    info.appendChild(h1);

    if (cleanMeta(detail.originTitle)) {
      var sub = document.createElement('div');
      sub.className = 'nf-hero-sub nf-detail-origin';
      sub.textContent = cleanMeta(detail.originTitle);
      info.appendChild(sub);
    }

    // Metadata pills: hide completely if empty/undefined
    var meta = document.createElement('div');
    meta.className = 'nf-meta-row';
    var badges = [
      cleanMeta(detail.quality),
      cleanMeta(detail.lang),
      cleanMeta(detail.year),
      cleanMeta(detail.time),
      cleanMeta(detail.categories),
      cleanMeta(detail.epCurrent),
      cleanMeta(detail.countries)
    ];
    var badgeExtra = ['', '', '', ' nf-meta-duration', '', '', ''];
    var pillCount = 0;
    for (var b = 0; b < badges.length; b++) {
      if (badges[b]) {
        var chip = document.createElement('span');
        chip.className = 'nf-meta-chip' + badgeExtra[b];
        chip.textContent = badges[b];
        meta.appendChild(chip);
        pillCount++;
      }
    }
    if (pillCount > 0) {
      info.appendChild(meta);
    }

    if (cleanMeta(detail.description)) {
      var desc = document.createElement('div');
      desc.className = 'nf-detail-desc';
      desc.textContent = cleanMeta(detail.description);
      info.appendChild(desc);
    }

    // 3 Action Buttons: Play/Resume, + My List (toggle), Back
    var actions = document.createElement('div');
    actions.className = 'nf-hero-actions';

    if (detail.servers && detail.servers.length) {
      var playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.id = 'nf-detail-play';
      playBtn.className = 'nf-btn nf-btn-white nf-focusable';

      if (savedProg && (savedProg.positionSec > 5 || savedProg.epIndex > 0)) {
        playBtn.textContent = '\u25b6  Ti\u1ebfp t\u1ee5c ' + (cleanMeta(savedProg.epName) || ('T\u1eadp ' + ((savedProg.epIndex || 0) + 1)));
        playBtn.addEventListener('click', function () {
          if (handlers.onPlay) handlers.onPlay(savedProg.serverIdx || sIdx, savedProg.epIndex || 0, savedProg.positionSec || 0);
        });
      } else {
        var firstName = detail.servers[sIdx] && detail.servers[sIdx].episodes && detail.servers[sIdx].episodes[0]
          ? cleanMeta(detail.servers[sIdx].episodes[0].name)
          : 'T\u1eadp 1';
        playBtn.textContent = '\u25b6  Xem ' + (firstName || 'T\u1eadp 1');
        playBtn.addEventListener('click', function () {
          if (handlers.onPlay) handlers.onPlay(sIdx, 0, 0);
        });
      }
      actions.appendChild(playBtn);
    }

    var myListBtn = document.createElement('button');
    myListBtn.type = 'button';
    myListBtn.id = 'nf-detail-mylist';
    myListBtn.className = 'nf-btn nf-focusable ' + (inMyList ? 'nf-btn-saved' : 'nf-btn-glass');
    myListBtn.textContent = inMyList ? '\u2713  Trong danh s\u00e1ch' : '+  Danh s\u00e1ch c\u1ee7a t\u00f4i';
    myListBtn.addEventListener('click', function () {
      if (handlers.onToggleMyList) {
        var nowSaved = !!handlers.onToggleMyList();
        var focusedCls = myListBtn.className.indexOf('nf-focused') !== -1 ? ' nf-focused' : '';
        myListBtn.className = 'nf-btn nf-focusable ' + (nowSaved ? 'nf-btn-saved' : 'nf-btn-glass') + focusedCls;
        myListBtn.textContent = nowSaved ? '\u2713  Trong danh s\u00e1ch' : '+  Danh s\u00e1ch c\u1ee7a t\u00f4i';
      }
    });
    actions.appendChild(myListBtn);

    var backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.id = 'nf-detail-back';
    backBtn.className = 'nf-btn nf-btn-glass nf-focusable';
    backBtn.textContent = 'Quay l\u1ea1i';
    backBtn.addEventListener('click', function () {
      if (handlers.onBack) handlers.onBack();
    });
    actions.appendChild(backBtn);

    info.appendChild(actions);
    inner.appendChild(info);
    hero.appendChild(inner);
    page.appendChild(hero);

    // Fixed-height Franchise / Seasons Slot (anti-jump; revealed via opacity when >=2 parts resolve)
    var franSlot = document.createElement('section');
    franSlot.id = 'nf-franchise-slot';
    franSlot.className = 'nf-franchise-slot';

    var franHead = document.createElement('div');
    franHead.className = 'nf-franchise-head';
    var franTitle = document.createElement('span');
    franTitle.className = 'nf-franchise-title';
    franTitle.textContent = 'C\u00e1c ph\u1ea7n';
    franHead.appendChild(franTitle);
    var franSub = document.createElement('span');
    franSub.id = 'nf-franchise-sub';
    franSub.className = 'nf-franchise-sub';
    franHead.appendChild(franSub);
    franSlot.appendChild(franHead);

    var franBar = document.createElement('div');
    franBar.id = 'nf-franchise-bar';
    franBar.className = 'nf-franchise-bar';
    franSlot.appendChild(franBar);
    page.appendChild(franSlot);

    // Episodes & Smart 24-Episode Chunk Tabs
    if (detail.servers && detail.servers.length) {
      var epSec = document.createElement('section');
      epSec.className = 'nf-episodes-box';

      if (detail.servers.length > 1) {
        var srvRow = document.createElement('div');
        srvRow.className = 'nf-server-tabs';
        for (var s = 0; s < detail.servers.length; s++) {
          (function (idx) {
            var sBtn = document.createElement('button');
            sBtn.type = 'button';
            sBtn.className = 'nf-server-tab nf-focusable' + (idx === sIdx ? ' nf-btn-active' : '');
            sBtn.textContent = detail.servers[idx].name;
            sBtn.addEventListener('click', function () {
              if (handlers.onSelectServer) handlers.onSelectServer(idx);
            });
            srvRow.appendChild(sBtn);
          })(s);
        }
        epSec.appendChild(srvRow);
      }

      var curSrv = detail.servers[sIdx];
      var allEps = curSrv ? curSrv.episodes : [];
      var totalEps = allEps.length;
      var activeEpIdx = (savedProg && typeof savedProg.epIndex === 'number') ? savedProg.epIndex : -1;

      var epHead = document.createElement('div');
      epHead.className = 'nf-row-head';
      var epTitle = document.createElement('h2');
      epTitle.className = 'nf-row-title';
      epTitle.textContent = 'Danh s\u00e1ch t\u1eadp (' + totalEps + ' t\u1eadp)';
      epHead.appendChild(epTitle);
      epSec.appendChild(epHead);

      var CHUNK = 24;
      var numTabs = Math.max(1, Math.ceil(totalEps / CHUNK));
      var autoTab = activeEpIdx >= 0 ? Math.floor(activeEpIdx / CHUNK) : 0;
      var currentTab = (typeof selectedTabIdx === 'number' && selectedTabIdx >= 0 && selectedTabIdx < numTabs)
        ? selectedTabIdx
        : Math.min(autoTab, numTabs - 1);

      var tabRow = null;
      var tabBtns = [];
      var epGrid = document.createElement('div');
      epGrid.id = 'nf-detail-ep-grid';
      epGrid.className = 'nf-ep-grid';
      epGrid.setAttribute('data-cols', '8');

      function isEpWatched(epIndex) {
        for (var w = 0; w < watchedEps.length; w++) {
          if (watchedEps[w] === epIndex) return true;
        }
        return false;
      }

      function renderChunk(tabIdx) {
        currentTab = tabIdx;
        for (var tb = 0; tb < tabBtns.length; tb++) {
          var isAct = tb === currentTab;
          var hasFocus = tabBtns[tb].className.indexOf('nf-focused') !== -1 ? ' nf-focused' : '';
          tabBtns[tb].className = 'nf-range-tab nf-focusable' + (isAct ? ' nf-btn-active' : '') + hasFocus;
        }

        clear(epGrid);
        var start = currentTab * CHUNK;
        var end = Math.min(totalEps, start + CHUNK);

        for (var e = start; e < end; e++) {
          (function (ep, gridPos) {
            var wrap = document.createElement('div');
            wrap.className = 'nf-ep-wrap';

            var isCurrent = ep.index === activeEpIdx;
            var isWatched = isEpWatched(ep.index);

            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'nf-ep-btn nf-focusable' +
              (isCurrent ? ' nf-btn-active' : (isWatched ? ' nf-ep-watched' : ''));
            btn.setAttribute('data-ep-index', String(ep.index));
            btn.setAttribute('data-ep-grid-idx', String(gridPos));
            btn.__nfProviderId = detail.providerId || '';
            btn.__nfPrewarmUrl = ep.embed ? String(ep.embed) : '';

            if (isWatched && !isCurrent) {
              var chk = document.createElement('span');
              chk.className = 'nf-ep-check';
              chk.textContent = '\u2713';
              btn.appendChild(chk);
            }
            btn.appendChild(document.createTextNode(cleanMeta(ep.name) || String(ep.index + 1)));

            if (isCurrent && savedProg && savedProg.durationSec > 0 && savedProg.positionSec > 0) {
              var pct = Math.max(4, Math.min(100, Math.round((savedProg.positionSec / savedProg.durationSec) * 100)));
              var pBar = document.createElement('span');
              pBar.className = 'nf-ep-progress';
              var pFill = document.createElement('span');
              pFill.className = 'nf-ep-progress-fill';
              setScaleX(pFill, pct / 100);
              pBar.appendChild(pFill);
              btn.appendChild(pBar);
            }

            btn.addEventListener('click', function () {
              prewarmAnimeVietSubEpisode(detail.providerId, ep.embed);
              var resume = (savedProg && savedProg.epIndex === ep.index) ? savedProg.positionSec : 0;
              if (handlers.onPlay) handlers.onPlay(sIdx, ep.index, resume);
            });

            wrap.appendChild(btn);
            epGrid.appendChild(wrap);
          })(allEps[e], e - start);
        }
      }

      if (totalEps > CHUNK) {
        tabRow = document.createElement('div');
        tabRow.id = 'nf-ep-range-tabs';
        tabRow.className = 'nf-ep-range-tabs';
        for (var t = 0; t < numTabs; t++) {
          (function (tIdx) {
            var fromNum = tIdx * CHUNK + 1;
            var toNum = Math.min(totalEps, (tIdx + 1) * CHUNK);
            var tBtn = document.createElement('button');
            tBtn.type = 'button';
            tBtn.className = 'nf-range-tab nf-focusable' + (tIdx === currentTab ? ' nf-btn-active' : '');
            tBtn.setAttribute('data-tab-idx', String(tIdx));
            tBtn.textContent = fromNum + '\u2013' + toNum;
            tBtn.addEventListener('click', function () {
              renderChunk(tIdx);
              if (handlers.onSelectTab) handlers.onSelectTab(tIdx);
            });
            tabBtns.push(tBtn);
            tabRow.appendChild(tBtn);
          })(t);
        }
        epSec.appendChild(tabRow);
      }

      renderChunk(currentTab);
      epSec.appendChild(epGrid);
      page.appendChild(epSec);

      if (totalEps > 0) {
        var initialEp = (activeEpIdx >= 0 && activeEpIdx < totalEps) ? allEps[activeEpIdx] : allEps[0];
        if (initialEp) prewarmAnimeVietSubEpisode(detail.providerId, initialEp.embed);
      }
    }

    root.appendChild(page);
  }

  function renderSettings(activeProviderId, activeThemeId, handlers) {
    clearHeroTimers();
    var root = stage();
    if (!root) return;
    clear(root);
    root.className = '';

    var sec = document.createElement('section');
    sec.className = 'nf-grid-section nf-settings-section';

    var settingsHead = document.createElement('div');
    settingsHead.className = 'nf-row-head nf-settings-head';
    var settingsTitle = document.createElement('h1');
    settingsTitle.className = 'nf-page-title';
    settingsTitle.textContent = 'C\u00e0i \u0111\u1eb7t';
    settingsHead.appendChild(settingsTitle);
    sec.appendChild(settingsHead);

    // Card 1: Theme Accent Switcher
    var cardTheme = document.createElement('div');
    cardTheme.className = 'nf-settings-card';
    cardTheme.innerHTML =
      '<h2>Giao di\u1ec7n &amp; T\u00f4ng m\u00e0u nh\u1ea5n</h2>' +
      '<p>N\u1ec1n Netflix (#111111) t\u1ed1i \u01b0u cho TV. Ch\u1ecdn m\u00e0u nh\u1ea5n y\u00eau th\u00edch c\u1ee7a b\u1ea1n:</p>';

    var themeRow = document.createElement('div');
    themeRow.className = 'nf-hero-actions';
    for (var t = 0; t < WGT_CONFIG.themes.length; t++) {
      (function (th) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'nf-theme-' + th.id;
        btn.className = 'nf-btn nf-focusable ' + (th.id === activeThemeId ? 'nf-btn-accent' : 'nf-btn-glass');
        var sw = document.createElement('span');
        sw.className = 'nf-theme-swatch';
        sw.style.backgroundColor = th.accent;
        btn.appendChild(sw);
        btn.appendChild(document.createTextNode(th.name + (th.id === activeThemeId ? ' (\u0110ang d\u00f9ng)' : '')));
        btn.addEventListener('click', function () {
          if (handlers.onSelectTheme) handlers.onSelectTheme(th.id);
        });
        themeRow.appendChild(btn);
      })(WGT_CONFIG.themes[t]);
    }
    cardTheme.appendChild(themeRow);
    sec.appendChild(cardTheme);

    // Card 2: API Providers
    var card1 = document.createElement('div');
    card1.className = 'nf-settings-card';
    card1.innerHTML =
      '<h2>Ngu\u1ed3n API Anime Vietsub (Lu\u1ed3ng HLS .m3u8 s\u1ea1ch)</h2>' +
      '<p>Ch\u1ecdn m\u00e1y ch\u1ee7 d\u1eef li\u1ec7u ch\u00ednh. M\u1ee5c T\u00ecm ki\u1ebfm lu\u00f4n g\u1ed9p song song c\u1ea3 3 ngu\u1ed3n.</p>';

    var row1 = document.createElement('div');
    row1.className = 'nf-hero-actions';

    for (var i = 0; i < WGT_CONFIG.providers.length; i++) {
      (function (prov) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nf-btn nf-focusable ' + (prov.id === activeProviderId ? 'nf-btn-white' : 'nf-btn-glass');
        btn.textContent = prov.name + (prov.id === activeProviderId ? ' (\u0110ang d\u00f9ng)' : '');
        btn.addEventListener('click', function () {
          if (handlers.onSelectProvider) handlers.onSelectProvider(prov.id);
        });
        row1.appendChild(btn);
      })(WGT_CONFIG.providers[i]);
    }
    card1.appendChild(row1);

    // AnimeVietSub Hub endpoint (runtime configurable)
    var hubRow = document.createElement('div');
    hubRow.className = 'nf-hub-row';
    var hubLabel = document.createElement('span');
    hubLabel.className = 'nf-hub-label';
    hubLabel.textContent = 'Hub AnimeVietSub:';
    hubRow.appendChild(hubLabel);

    var hubInput = document.createElement('input');
    hubInput.type = 'text';
    hubInput.id = 'nf-hub-base-input';
    hubInput.className = 'nf-input nf-focusable';
    if (hubInput.setAttribute) {
      hubInput.setAttribute('autocomplete', 'off');
    }
    var hubInitial = '';
    if (typeof WGT_API !== 'undefined' && WGT_API && typeof WGT_API.getHubBase === 'function') {
      hubInitial = WGT_API.getHubBase();
    } else if (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE && typeof WGT_STORAGE.getHubBase === 'function') {
      hubInitial = WGT_STORAGE.getHubBase();
    } else if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG && typeof WGT_CONFIG.getHubBase === 'function') {
      hubInitial = WGT_CONFIG.getHubBase();
    }
    hubInput.value = hubInitial;
    hubRow.appendChild(hubInput);

    var hubSave = document.createElement('button');
    hubSave.type = 'button';
    hubSave.id = 'nf-hub-save';
    hubSave.className = 'nf-btn nf-btn-white nf-focusable';
    hubSave.textContent = 'L\u01b0u';
    hubRow.appendChild(hubSave);

    var hubTest = document.createElement('button');
    hubTest.type = 'button';
    hubTest.id = 'nf-hub-test';
    hubTest.className = 'nf-btn nf-btn-glass nf-focusable';
    hubTest.textContent = 'Ki\u1ec3m tra';
    hubRow.appendChild(hubTest);

    var hubStatus = document.createElement('span');
    hubStatus.id = 'nf-hub-status';
    hubStatus.className = 'nf-hub-status';
    hubStatus.textContent = '';
    hubRow.appendChild(hubStatus);

    function normalizeHubValue(raw) {
      if (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG && typeof WGT_CONFIG.trimHubBase === 'function') {
        return WGT_CONFIG.trimHubBase(raw);
      }
      var s = String(raw === null || typeof raw === 'undefined' ? '' : raw)
        .replace(/^\s+|\s+$/g, '')
        .replace(/\/+$/, '');
      return s || 'http://127.0.0.1:8787';
    }

    function setHubStatus(msg, okState) {
      if (!hubStatus) return;
      hubStatus.textContent = msg || '';
      hubStatus.className = 'nf-hub-status' + (okState === true ? ' nf-hub-ok' : (okState === false ? ' nf-hub-fail' : ''));
    }

    function saveHubValue() {
      var normalized = normalizeHubValue(hubInput ? hubInput.value : '');
      if (hubInput) hubInput.value = normalized;
      var saved = normalized;
      if (handlers && typeof handlers.onSaveHubBase === 'function') {
        var ret = handlers.onSaveHubBase(normalized);
        if (typeof ret === 'string' && ret) saved = ret;
      } else if (typeof WGT_API !== 'undefined' && WGT_API && typeof WGT_API.setHubBase === 'function') {
        saved = WGT_API.setHubBase(normalized);
      } else if (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE && typeof WGT_STORAGE.setHubBase === 'function') {
        saved = WGT_STORAGE.setHubBase(normalized);
      }
      saved = normalizeHubValue(saved);
      if (hubInput) hubInput.value = saved;
      setHubStatus('\u0110\u00e3 l\u01b0u Hub: ' + saved, true);
      return saved;
    }

    function testHubValue() {
      var candidate = normalizeHubValue(hubInput ? hubInput.value : '');
      if (hubInput) hubInput.value = candidate;
      setHubStatus('\u0110ang ki\u1ec3m tra Hub...', null);
      if (typeof WGT_API !== 'undefined' && WGT_API && typeof WGT_API.checkHubHealth === 'function') {
        WGT_API.checkHubHealth(candidate, function (res) {
          if (res && res.ok) setHubStatus('Hub OK (HTTP ' + res.status + ')', true);
          else setHubStatus('Hub kh\u00f4ng ph\u1ea3n h\u1ed3i', false);
        });
      } else {
        setHubStatus('Kh\u00f4ng ki\u1ec3m tra \u0111\u01b0\u1ee3c Hub', false);
      }
    }

    if (hubSave && hubSave.addEventListener) {
      hubSave.addEventListener('click', saveHubValue);
    }
    if (hubTest && hubTest.addEventListener) {
      hubTest.addEventListener('click', testHubValue);
    }
    if (hubInput && hubInput.addEventListener) {
      hubInput.addEventListener('keydown', function (e) {
        var code = e.keyCode || e.which || 0;
        var keys = (typeof WGT_CONFIG !== 'undefined' && WGT_CONFIG.keys) || {};
        if (code === keys.ENTER || code === keys.IME_DONE) {
          if (e.preventDefault) e.preventDefault();
          if (e.stopPropagation) e.stopPropagation();
          saveHubValue();
        } else if (code === keys.IME_CANCEL) {
          if (e.preventDefault) e.preventDefault();
          if (e.stopPropagation) e.stopPropagation();
          if (hubInput.blur) hubInput.blur();
        }
      });
    }

    card1.appendChild(hubRow);
    sec.appendChild(card1);

    // Card 3: Playback & Player Preferences
    var prefs = (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE.getPrefs)
      ? WGT_STORAGE.getPrefs()
      : { autoNextEp: true, autoSkipIntro: false };

    var cardPrefs = document.createElement('div');
    cardPrefs.className = 'nf-settings-card';
    cardPrefs.innerHTML =
      '<h2>Tr\u1ea3i nghi\u1ec7m ph\u00e1t</h2>' +
      '<p>T\u1ef1 \u0111\u1ed9ng h\u00f3a khi xem phim. Thay \u0111\u1ed5i c\u00f3 hi\u1ec7u l\u1ef1c ngay t\u1ee9c th\u00ec.</p>';

    var prefRow = document.createElement('div');
    prefRow.className = 'nf-hero-actions';

    var autoNextBtn = document.createElement('button');
    autoNextBtn.type = 'button';
    autoNextBtn.id = 'nf-pref-autonext';
    autoNextBtn.className = 'nf-btn nf-focusable ' + (prefs.autoNextEp ? 'nf-btn-white' : 'nf-btn-glass');
    autoNextBtn.textContent = (prefs.autoNextEp ? '\u2713 ' : '\u25cb ') + 'T\u1ef1 chuy\u1ec3n t\u1eadp ti\u1ebfp theo';
    autoNextBtn.addEventListener('click', function () {
      if (handlers.onTogglePref) handlers.onTogglePref('autoNextEp', !prefs.autoNextEp);
    });
    prefRow.appendChild(autoNextBtn);

    var autoIntroBtn = document.createElement('button');
    autoIntroBtn.type = 'button';
    autoIntroBtn.id = 'nf-pref-autointro';
    autoIntroBtn.className = 'nf-btn nf-focusable ' + (prefs.autoSkipIntro ? 'nf-btn-white' : 'nf-btn-glass');
    autoIntroBtn.textContent = (prefs.autoSkipIntro ? '\u2713 ' : '\u25cb ') + 'T\u1ef1 b\u1ecf qua Intro (+85s)';
    autoIntroBtn.addEventListener('click', function () {
      if (handlers.onTogglePref) handlers.onTogglePref('autoSkipIntro', !prefs.autoSkipIntro);
    });
    prefRow.appendChild(autoIntroBtn);

    cardPrefs.appendChild(prefRow);
    sec.appendChild(cardPrefs);

    // Card 4: History, My List & Remote Shortcuts
    var card2 = document.createElement('div');
    card2.className = 'nf-settings-card';
    card2.innerHTML =
      '<h2>D\u1eef li\u1ec7u &amp; Ph\u00edm t\u1eaft Remote Samsung TV (v' + WGT_CONFIG.version + ')</h2>' +
      '<p>Ph\u00edm \u0110\u1ecf: T\u00ecm ki\u1ebfm &nbsp;|&nbsp; Xanh l\u00e1 / CH+: T\u1eadp ti\u1ebfp &nbsp;|&nbsp; CH-: T\u1eadp tr\u01b0\u1edbc &nbsp;|&nbsp; Xanh d\u01b0\u01a1ng: Trang ch\u1ee7 &nbsp;|&nbsp; Trong Player: Tr\u00e1i/Ph\u1ea3i tua &plusmn;10s (&plusmn;30s khi b\u1ea5m li\u00ean ti\u1ebfp), OK t\u1ea1m d\u1eebng/b\u1ecf qua Intro.</p>';

    var row2 = document.createElement('div');
    row2.className = 'nf-hero-actions';

    var clr = document.createElement('button');
    clr.type = 'button';
    clr.className = 'nf-btn nf-btn-danger nf-focusable';
    clr.textContent = 'X\u00f3a l\u1ecbch s\u1eed xem';
    clr.addEventListener('click', function () {
      if (handlers.onClearHistory) handlers.onClearHistory();
    });
    row2.appendChild(clr);

    var clrList = document.createElement('button');
    clrList.type = 'button';
    clrList.className = 'nf-btn nf-btn-danger nf-focusable';
    clrList.textContent = 'X\u00f3a Danh s\u00e1ch c\u1ee7a t\u00f4i';
    clrList.addEventListener('click', function () {
      if (handlers.onClearMyList) handlers.onClearMyList();
    });
    row2.appendChild(clrList);

    card2.appendChild(row2);
    sec.appendChild(card2);

    root.appendChild(sec);
  }

  function isInsideNodeByClass(el, cls) {
    var node = el;
    while (node && node !== document) {
      if (node.className && String(node.className).indexOf(cls) !== -1) return true;
      node = node.parentNode;
    }
    return false;
  }

  function getFranchiseSortLabel(sortMode) {
    if (sortMode === 'year_asc') return '\u21c5 N\u0103m c\u0169 \u2192 m\u1edbi';
    if (sortMode === 'year_desc') return '\u21c5 N\u0103m m\u1edbi \u2192 c\u0169';
    return '\u21c5 Theo ph\u1ea7n';
  }

  function updateDetailFranchise(parts, onSelectPart, currentFocusEl, options) {
    var slot = document.getElementById('nf-franchise-slot');
    var bar = document.getElementById('nf-franchise-bar');
    if (!slot || !bar) return;

    var opts = options || {};
    var sortMode = (opts.sortMode === 'year_asc' || opts.sortMode === 'year_desc') ? opts.sortMode : 'default';

    if (!parts || parts.length <= 1) {
      clear(bar);
      // Anti-jump rule: ONLY collapse slot if focus is still in Hero actions;
      // if focus has already moved into Episodes box, preserve slot height and never change focus
      var inEpisodes = currentFocusEl && isInsideNodeByClass(currentFocusEl, 'nf-episodes-box');
      if (!inEpisodes) {
        slot.className = 'nf-franchise-slot nf-franchise-collapsed';
      } else {
        slot.className = 'nf-franchise-slot';
      }
      return;
    }

    var displayParts = (typeof WGT_FRANCHISE !== 'undefined' && WGT_FRANCHISE.sortFranchiseList)
      ? WGT_FRANCHISE.sortFranchiseList(parts, sortMode)
      : parts;

    clear(bar);

    // Filter / Sort toggle button (Theo phần / Năm cũ -> mới / Năm mới -> cũ)
    if (opts.onToggleSort) {
      var sortBtn = document.createElement('button');
      sortBtn.type = 'button';
      sortBtn.id = 'nf-franchise-sort';
      sortBtn.className = 'nf-franchise-sort-btn nf-focusable' + (sortMode !== 'default' ? ' nf-sort-active' : '');
      sortBtn.setAttribute('data-sort-mode', sortMode);
      sortBtn.textContent = getFranchiseSortLabel(sortMode);
      sortBtn.addEventListener('click', function () {
        var nextMode = sortMode === 'default' ? 'year_asc' : (sortMode === 'year_asc' ? 'year_desc' : 'default');
        opts.onToggleSort(nextMode);
      });
      bar.appendChild(sortBtn);
    }

    var currentBtn = null;
    for (var i = 0; i < displayParts.length; i++) {
      (function (part, idx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'nf-franchise-item-' + idx;
        btn.className = 'nf-franchise-btn nf-focusable' + (part.isCurrent ? ' nf-btn-active' : '');
        btn.setAttribute('data-franchise-idx', String(idx));
        btn.setAttribute('data-year', cleanMeta(part.year));
        btn.setAttribute('data-title', cleanMeta(part.title || part.originTitle));
        if (part.isCurrent) {
          btn.setAttribute('data-current', '1');
          currentBtn = btn;
        }
        btn.appendChild(document.createTextNode(cleanMeta(part.label)));
        if (sortMode !== 'default' && cleanMeta(part.year)) {
          var yTag = document.createElement('span');
          yTag.className = 'nf-franchise-year-tag';
          yTag.textContent = '\u2022 ' + cleanMeta(part.year);
          btn.appendChild(yTag);
        }
        btn.addEventListener('click', function () {
          if (onSelectPart) onSelectPart(part);
        });
        bar.appendChild(btn);
      })(displayParts[i], i);
    }

    if (currentBtn) {
      updateFranchiseSub(currentBtn);
    }
    slot.className = 'nf-franchise-slot nf-franchise-ready';
  }

  return {
    renderSkeleton: renderSkeleton,
    renderLoading: renderLoading,
    renderError: renderError,
    renderHome: renderHome,
    renderGrid: renderGrid,
    renderSearch: renderSearch,
    renderDetail: renderDetail,
    updateDetailFranchise: updateDetailFranchise,
    renderSettings: renderSettings,
    handleFocusChange: handleFocusChange
  };
})();
