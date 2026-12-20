/*
 * AnimeTV v2.4.0 - 60fps Fast-Path Matrix + Spatial Remote Focus Engine (Strict ES5)
 * Features:
 *   - Home O(1) Matrix Fast-Path: ZERO getBoundingClientRect/getComputedStyle/offsetWidth/scrollTop in keydown handler
 *   - GPU translate3d horizontal row & vertical stage sliding (will-change/GPU layer ONLY on active row)
 *   - Netflix Top Navbar navigation: UP from Hero row 0 enters bar, LEFT/RIGHT moves, DOWN returns
 *   - Row + Column focus memory (captureFocusState / restoreFocusState)
 *   - Optional performance.now() key latency logger via WGT_CONFIG.debugPerf (default false)
 *   - Full Samsung Tizen media key registration (Play, Pause, PlayPause, FF, RW, Stop)
 */

var WGT_REMOTE = (function () {
  var currentEl = null;
  var lastMainEl = null;
  var callbacks = {};

  // Fast-path Home Matrix state (zero layout reads during navigation)
  var homeGrid = null;
  var homeCurRow = 0;
  var homeCurCol = 0;
  var homeRememberedCol = 0;
  var activeGpuRowEl = null;
  var lastRowsY = -1;
  var cachedRowCount = 0;

  // Cached Left Rail buttons for zero-layout-read rail navigation
  var railButtons = [];
  var railExpanded = false;
  var focusInRail = false;
  var railCurIdx = 1;

  function registerTizenKeys() {
    try {
      if (window.tizen && window.tizen.tvinputdevice) {
        var dev = window.tizen.tvinputdevice;
        for (var i = 0; i < WGT_CONFIG.tizenKeyNames.length; i++) {
          try {
            dev.registerKey(WGT_CONFIG.tizenKeyNames[i]);
          } catch (e) {}
        }
      }
    } catch (e) {}
  }

  function cacheRailButtons() {
    railButtons = [];
    var menu = document.getElementById('nf-rail-menu');
    if (menu && menu.querySelectorAll) {
      var list = menu.querySelectorAll('.nf-rail-btn');
      for (var i = 0; i < list.length; i++) {
        railButtons.push(list[i]);
      }
    }
  }

  function getScrollY() {
    return window.pageYOffset ||
      (document.scrollingElement && document.scrollingElement.scrollTop) ||
      (document.documentElement && document.documentElement.scrollTop) ||
      (document.body && document.body.scrollTop) || 0;
  }

  function getScrollX() {
    return window.pageXOffset ||
      (document.scrollingElement && document.scrollingElement.scrollLeft) ||
      (document.documentElement && document.documentElement.scrollLeft) ||
      (document.body && document.body.scrollLeft) || 0;
  }

  function setScrollY(y) {
    var target = y < 0 ? 0 : Math.round(y);
    try { window.scrollTo(0, target); } catch (e) {}
    try { if (document.scrollingElement) document.scrollingElement.scrollTop = target; } catch (e) {}
    try { if (document.documentElement) document.documentElement.scrollTop = target; } catch (e) {}
    try { if (document.body) document.body.scrollTop = target; } catch (e) {}
  }

  function findAncestorById(el, id) {
    var node = el;
    while (node && node !== document) {
      if (node.id === id) return node;
      node = node.parentNode;
    }
    return null;
  }

  function findAncestorByClass(el, cls) {
    var node = el;
    while (node && node !== document) {
      if (node.className && String(node.className).indexOf(cls) !== -1) return node;
      node = node.parentNode;
    }
    return null;
  }

  function isInDocument(el) {
    if (!el || !document.body) return false;
    if (document.body.contains) return document.body.contains(el);
    var node = el;
    while (node) {
      if (node === document.body) return true;
      node = node.parentNode;
    }
    return false;
  }

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect || !isInDocument(el)) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    var st = window.getComputedStyle ? window.getComputedStyle(el) : null;
    if (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0')) {
      return false;
    }
    return true;
  }

  function isModalOpen() {
    var m = document.getElementById('nf-modal');
    return !!(m && m.style.display !== 'none');
  }

  function setRailExpanded(expanded) {
    var want = !!expanded;
    if (railExpanded === want) return;
    railExpanded = want;
    var rail = document.getElementById('nf-rail');
    var bg = document.getElementById('nf-rail-backdrop');
    if (rail) {
      var rCls = String(rail.className || '').replace(/\bnf-rail-expanded\b/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
      rail.className = want ? (rCls ? rCls + ' ' : '') + 'nf-rail-expanded' : rCls;
    }
    if (bg) {
      var bCls = String(bg.className || '').replace(/\bnf-backdrop-open\b/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
      bg.className = want ? (bCls ? bCls + ' ' : '') + 'nf-backdrop-open' : bCls;
    }
  }

  // Netflix Top Navbar: switch the solid #111111 panel on/off with opacity only
  function setNavSolid(solid) {
    var rail = document.getElementById('nf-rail');
    if (!rail) return;
    var want = !!solid;
    var cls = String(rail.className || '');
    var has = cls.indexOf('nf-nav-solid') !== -1;
    if (has === want) return;
    cls = cls.replace(/\bnf-nav-solid\b/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    rail.className = want ? (cls ? cls + ' nf-nav-solid' : 'nf-nav-solid') : cls;
  }

  function clearFocusClass(el) {
    if (!el) return;
    el.className = String(el.className || '').replace(/\bnf-focused\b/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }

  function addFocusClass(el) {
    if (!el) return;
    if (String(el.className || '').indexOf('nf-focused') === -1) {
      el.className = (el.className ? el.className + ' ' : '') + 'nf-focused';
    }
  }

  function setActiveGpuRow(innerEl) {
    if (activeGpuRowEl === innerEl) return;
    if (activeGpuRowEl) {
      activeGpuRowEl.className = String(activeGpuRowEl.className || '')
        .replace(/\bnf-row-gpu\b/g, '')
        .replace(/\s+/g, ' ')
        .replace(/^\s+|\s+$/g, '');
    }
    activeGpuRowEl = innerEl || null;
    if (activeGpuRowEl && String(activeGpuRowEl.className || '').indexOf('nf-row-gpu') === -1) {
      activeGpuRowEl.className = (activeGpuRowEl.className ? activeGpuRowEl.className + ' ' : '') + 'nf-row-gpu';
    }
  }

  // =========================================================
  // HOME FAST-PATH MATRIX NAVIGATION (ZERO LAYOUT READS)
  // =========================================================
  function registerHomeGrid(grid) {
    homeGrid = grid || null;
    homeCurRow = 0;
    homeCurCol = 0;
    homeRememberedCol = 0;
    activeGpuRowEl = null;
    lastRowsY = -1;
    cachedRowCount = 0;
  }

  function clearHomeGrid() {
    setActiveGpuRow(null);
    homeGrid = null;
    homeCurRow = 0;
    homeCurCol = 0;
    homeRememberedCol = 0;
    lastRowsY = -1;
    cachedRowCount = 0;
  }

  function focusHomeCell(r, c) {
    if (!homeGrid || !homeGrid.rows || !homeGrid.rows.length) return false;
    var rowIdx = Math.max(0, Math.min(r, homeGrid.rows.length - 1));
    var rowObj = homeGrid.rows[rowIdx];
    if (!rowObj || !rowObj.items || !rowObj.items.length) return false;

    var colIdx = Math.max(0, Math.min(c, rowObj.items.length - 1));
    var targetEl = rowObj.items[colIdx];
    if (!targetEl) return false;

    if (currentEl && currentEl !== targetEl) {
      clearFocusClass(currentEl);
    }
    currentEl = targetEl;
    lastMainEl = targetEl;
    focusInRail = false;
    homeCurRow = rowIdx;
    homeCurCol = colIdx;
    addFocusClass(targetEl);
    setNavSolid(rowIdx > 0);

    if (railExpanded) {
      setRailExpanded(false);
    }

    // Promote GPU layer ONLY for the active row's horizontal track
    setActiveGpuRow(rowObj.innerEl || null);

    // GPU Horizontal translate3d with 1-card look-ahead (Netflix-style context)
    if (rowObj.innerEl) {
      var step = rowObj.cardStep || 232;
      var rawTx = colIdx <= 0 ? 0 : (colIdx - 1) * step;
      var tx = Math.min(rowObj.maxScrollX || 0, Math.max(0, rawTx));
      var hTr = 'translate3d(-' + Math.round(tx) + 'px, 0, 0)';
      if (rowObj.innerEl.__nfTx !== hTr) {
        rowObj.innerEl.__nfTx = hTr;
        rowObj.innerEl.style.webkitTransform = hTr;
        rowObj.innerEl.style.transform = hTr;
      }
    }

    // GPU Vertical translate3d for Home rows container (only when the row changes)
    if (homeGrid.rowsInnerEl) {
      var ty = Math.round(rowObj.topOffset || 0);
      if (lastRowsY !== ty) {
        lastRowsY = ty;
        var vTr = 'translate3d(0, -' + ty + 'px, 0)';
        homeGrid.rowsInnerEl.style.webkitTransform = vTr;
        homeGrid.rowsInnerEl.style.transform = vTr;
      }
    }

    if (callbacks.onFocusChange) {
      callbacks.onFocusChange(targetEl, rowIdx, colIdx);
    }
    return true;
  }

  function focusRailIndexFast(idx) {
    if (!railButtons.length) cacheRailButtons();
    if (!railButtons.length) return false;
    var safeIdx = Math.max(0, Math.min(idx, railButtons.length - 1));
    var btn = railButtons[safeIdx];
    if (!btn) return false;

    if (currentEl && currentEl !== btn) {
      clearFocusClass(currentEl);
    }
    currentEl = btn;
    focusInRail = true;
    railCurIdx = safeIdx;
    addFocusClass(btn);
    setRailExpanded(true);
    setNavSolid(true);
    return true;
  }

  function focusRailActiveFast() {
    if (!railButtons.length) cacheRailButtons();
    if (!railButtons.length) return false;
    var activeIdx = 0;
    for (var i = 0; i < railButtons.length; i++) {
      if (String(railButtons[i].className || '').indexOf('nf-rail-active') !== -1) {
        activeIdx = i;
        break;
      }
    }
    return focusRailIndexFast(activeIdx);
  }

  function moveHomeFast(direction) {
    if (focusInRail) {
      if (direction === 'left') {
        if (railCurIdx > 0) focusRailIndexFast(railCurIdx - 1);
        return true;
      }
      if (direction === 'right') {
        if (railCurIdx < railButtons.length - 1) focusRailIndexFast(railCurIdx + 1);
        return true;
      }
      if (direction === 'down') {
        focusHomeCell(homeCurRow, homeCurCol);
        return true;
      }
      return true;
    }

    if (!homeGrid || !homeGrid.rows || !homeGrid.rows.length) return false;
    var curRowObj = homeGrid.rows[homeCurRow];
    if (!curRowObj) return false;

    if (direction === 'left') {
      if (homeCurCol > 0) {
        homeCurCol--;
        homeRememberedCol = homeCurCol;
        focusHomeCell(homeCurRow, homeCurCol);
      }
      return true;
    }

    if (direction === 'right') {
      if (homeCurCol < curRowObj.items.length - 1) {
        homeCurCol++;
        homeRememberedCol = homeCurCol;
        focusHomeCell(homeCurRow, homeCurCol);
      }
      return true;
    }

    if (direction === 'up') {
      if (homeCurRow > 0) {
        var prevRow = homeCurRow - 1;
        var prevLen = homeGrid.rows[prevRow].items.length;
        var upCol = Math.min(homeRememberedCol, prevLen - 1);
        focusHomeCell(prevRow, upCol);
      } else {
        focusRailActiveFast();
      }
      return true;
    }

    if (direction === 'down') {
      if (homeCurRow < homeGrid.rows.length - 1) {
        var nextRow = homeCurRow + 1;
        var nextLen = homeGrid.rows[nextRow].items.length;
        var downCol = Math.min(homeRememberedCol, nextLen - 1);
        focusHomeCell(nextRow, downCol);
      }
      return true;
    }

    return false;
  }

  // =========================================================
  // GENERIC SPATIAL NAVIGATION (Non-Home pages, Detail, Player, Modal)
  // =========================================================
  function getScopeRoot() {
    if (isModalOpen()) return document.getElementById('nf-modal');
    if (WGT_PLAYER.isActive()) {
      if (WGT_PLAYER.isDrawerOpen()) return document.getElementById('nf-ep-drawer');
      var nextCard = document.getElementById('nf-next-card');
      if (nextCard && nextCard.style.display !== 'none') return document.getElementById('nf-player-screen');
      return document.getElementById('nf-player-osd');
    }
    return document;
  }

  function getCandidates() {
    var scope = getScopeRoot();
    if (!scope || !scope.querySelectorAll) return [];
    var raw = scope.querySelectorAll('.nf-focusable');
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      if (isVisible(raw[i])) {
        out.push(raw[i]);
      }
    }
    return out;
  }

  // Single-pass candidate measurement: 1 getBoundingClientRect + 1 getComputedStyle per node,
  // scroll offsets read exactly once (instead of twice per candidate).
  function collectCandidates() {
    var scope = getScopeRoot();
    if (!scope || !scope.querySelectorAll) return { els: [], rects: [] };
    var raw = scope.querySelectorAll('.nf-focusable');
    var sx = getScrollX();
    var sy = getScrollY();
    var inPlayer = WGT_PLAYER.isActive();
    var els = [];
    var rects = [];

    for (var i = 0; i < raw.length; i++) {
      var el = raw[i];
      if (!el || !el.getBoundingClientRect || !isInDocument(el)) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      var st = window.getComputedStyle ? window.getComputedStyle(el) : null;
      if (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0')) continue;

      var absolute = inPlayer || findAncestorById(el, 'nf-rail') || findAncestorById(el, 'nf-modal');
      els.push(el);
      rects.push(absolute
        ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
        : { left: r.left + sx, top: r.top + sy, right: r.right + sx, bottom: r.bottom + sy, width: r.width, height: r.height });
    }

    return { els: els, rects: rects };
  }

  function toAbsRect(el) {
    var r = el.getBoundingClientRect();
    if (
      WGT_PLAYER.isActive() ||
      findAncestorById(el, 'nf-rail') ||
      findAncestorById(el, 'nf-modal')
    ) {
      return {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height
      };
    }
    var sx = getScrollX();
    var sy = getScrollY();
    return {
      left: r.left + sx,
      top: r.top + sy,
      right: r.right + sx,
      bottom: r.bottom + sy,
      width: r.width,
      height: r.height
    };
  }

  function scrollHorizontallyIntoView(el) {
    if (!el || !el.getBoundingClientRect) return;
    var p = el.parentNode;
    var guard = 0;
    while (p && p !== document.body && guard < 12) {
      guard++;
      if (
        p.id !== 'nf-franchise-bar' &&
        typeof p.scrollWidth === 'number' && typeof p.clientWidth === 'number' &&
        p.scrollWidth > p.clientWidth + 2
      ) {
        var st = window.getComputedStyle ? window.getComputedStyle(p) : null;
        var ox = st ? (st.overflowX || '') : '';
        if (ox === 'auto' || ox === 'scroll') {
          var pr = p.getBoundingClientRect ? p.getBoundingClientRect() : null;
          if (pr) {
            var er = el.getBoundingClientRect();
            var pad = 24;
            if (er.left < pr.left + pad) {
              p.scrollLeft = Math.max(0, p.scrollLeft - (pr.left + pad - er.left));
            } else if (er.right > pr.right - pad) {
              p.scrollLeft += (er.right - (pr.right - pad));
            }
          }
        }
      }
      p = p.parentNode;
    }
  }

  function scrollIntoSafeView(el) {
    if (!el || !el.getBoundingClientRect) return;
    if (WGT_PLAYER.isActive() || findAncestorById(el, 'nf-modal')) return;
    if (findAncestorById(el, 'nf-rail')) return;

    // Keep focused franchise button visible inside horizontal #nf-franchise-bar
    var fBar = findAncestorById(el, 'nf-franchise-bar');
    if (fBar && fBar.getBoundingClientRect) {
      var fr = fBar.getBoundingClientRect();
      var er = el.getBoundingClientRect();
      if (er.left < fr.left + 12) {
        fBar.scrollLeft = Math.max(0, fBar.scrollLeft - (fr.left + 20 - er.left));
      } else if (er.right > fr.right - 12) {
        fBar.scrollLeft += (er.right - (fr.right - 20));
      }
    }

    var r = el.getBoundingClientRect();
    var vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 1080;
    var topMargin = 112;
    var bottomMargin = 64;

    if (r.top < topMargin || r.bottom > vh - bottomMargin) {
      var curY = getScrollY();
      var elAbsTop = r.top + curY;
      var safeHeight = vh - topMargin - bottomMargin;
      var targetY = r.height < safeHeight
        ? elAbsTop - topMargin - Math.round((safeHeight - r.height) / 2)
        : elAbsTop - topMargin - 12;
      if (targetY < 0) targetY = 0;

      setScrollY(targetY);

      var afterY = getScrollY();
      if (Math.abs(afterY - curY) < 2 && Math.abs(targetY - curY) > 20) {
        try { el.scrollIntoView(r.top < topMargin); } catch (e) {}
      }
    }

    // Horizontal rails/chip rows (sports filters, highlights, VOD): keep focused item in view
    scrollHorizontallyIntoView(el);
  }

  function setFocus(el) {
    if (!el || !isVisible(el)) return;
    if (currentEl && currentEl !== el) {
      clearFocusClass(currentEl);
    }
    currentEl = el;
    addFocusClass(el);

    var inRail = !!findAncestorById(el, 'nf-rail');
    focusInRail = inRail;
    if (!WGT_PLAYER.isActive() && !isModalOpen()) {
      setRailExpanded(inRail);
      if (inRail) {
        setNavSolid(true);
      } else if (homeGrid) {
        setNavSolid(homeCurRow > 0);
      } else {
        setNavSolid(true);
      }
      if (!inRail && findAncestorById(el, 'nf-main')) {
        lastMainEl = el;
      }
    } else {
      setRailExpanded(false);
    }

    // Avoid native el.focus() on <button> elements: Chromium 47/56 lacks preventScroll
    // and triggers a double-scroll flicker right before scrollIntoSafeView.
    scrollIntoSafeView(el);

    if (callbacks.onFocusChange) {
      callbacks.onFocusChange(el);
    }
  }

  function focusSelector(selector) {
    if (selector) {
      var parts = selector.split(',');
      for (var i = 0; i < parts.length; i++) {
        var sel = parts[i].replace(/^\s+|\s+$/g, '');
        if (!sel) continue;
        var found = document.querySelector(sel);
        if (found && isVisible(found)) {
          setFocus(found);
          return true;
        }
      }
    }
    var all = getCandidates();
    if (all.length) {
      setFocus(all[0]);
      return true;
    }
    return false;
  }

  function ensureFocus(fallbackSelector) {
    if (homeGrid && !isModalOpen() && !WGT_PLAYER.isActive()) {
      return focusHomeCell(homeCurRow, homeCurCol);
    }
    if (currentEl && isVisible(currentEl)) return true;
    return focusSelector(fallbackSelector || '#nf-hero-play, #nf-detail-play, #nf-main .nf-card, #nf-main .nf-focusable, #nf-rail .nf-rail-active');
  }

  function captureFocusState() {
    if (homeGrid) {
      return {
        isHome: true,
        row: String(homeCurRow),
        col: String(homeCurCol),
        rememberedCol: homeRememberedCol,
        id: currentEl ? (currentEl.id || '') : '',
        scrollY: 0
      };
    }
    var target = (currentEl && findAncestorById(currentEl, 'nf-main')) ? currentEl : lastMainEl;
    if (!target) {
      return { row: '', col: '', id: '', scrollY: getScrollY() };
    }
    return {
      row: target.getAttribute ? (target.getAttribute('data-focus-row') || '') : '',
      col: target.getAttribute ? (target.getAttribute('data-focus-col') || '') : '',
      id: target.id || '',
      scrollY: getScrollY()
    };
  }

  function restoreFocusState(saved, fallbackSelector) {
    if (homeGrid) {
      if (saved && saved.row !== '' && saved.col !== '') {
        var r = parseInt(saved.row, 10);
        var c = parseInt(saved.col, 10);
        if (!isNaN(r) && !isNaN(c)) {
          homeRememberedCol = typeof saved.rememberedCol === 'number' ? saved.rememberedCol : c;
          if (focusHomeCell(r, c)) return true;
        }
      }
      return focusHomeCell(0, 0);
    }

    if (saved) {
      if (typeof saved.scrollY === 'number' && saved.scrollY > 0) {
        setScrollY(saved.scrollY);
      }
      if (saved.row !== '' && saved.col !== '') {
        var exact = document.querySelector('[data-focus-row="' + saved.row + '"][data-focus-col="' + saved.col + '"]');
        if (exact && isVisible(exact)) {
          setFocus(exact);
          return true;
        }
        var sameRow = document.querySelector('[data-focus-row="' + saved.row + '"]');
        if (sameRow && isVisible(sameRow)) {
          setFocus(sameRow);
          return true;
        }
      }
      if (saved.id) {
        var byId = document.getElementById(saved.id);
        if (byId && isVisible(byId)) {
          setFocus(byId);
          return true;
        }
      }
    }
    return focusSelector(fallbackSelector);
  }

  function move(direction) {
    // Fast-path O(1) matrix nav on Home (ZERO getBoundingClientRect / getComputedStyle)
    if (homeGrid && !WGT_PLAYER.isActive() && !isModalOpen()) {
      if (moveHomeFast(direction)) return;
    }

    var measured = collectCandidates();
    var candidates = measured.els;
    if (!candidates.length) return;

    if (!currentEl || !isVisible(currentEl)) {
      setFocus(candidates[0]);
      return;
    }

    var inRail = !!findAncestorById(currentEl, 'nf-rail');
    if (inRail && direction === 'down') {
      setRailExpanded(false);
      if (lastMainEl && isVisible(lastMainEl)) {
        setFocus(lastMainEl);
        return;
      }
      focusSelector('#nf-hero-play, #nf-detail-play, #nf-search-input, #nf-main .nf-card, #nf-main .nf-focusable');
      return;
    }
    if (inRail && direction === 'up') return;

    // Detail Page D-pad order: Hero Actions <-> Franchise Bar (lands on active part) <-> Episodes Box
    if (!inRail && !WGT_PLAYER.isActive() && !isModalOpen()) {
      var fSlot = document.getElementById('nf-franchise-slot');
      var fBarEl = document.getElementById('nf-franchise-bar');
      var franchiseReady = !!(fSlot && String(fSlot.className || '').indexOf('nf-franchise-ready') !== -1 && fBarEl);

      if (franchiseReady) {
        var inFranchise = !!findAncestorById(currentEl, 'nf-franchise-bar');
        var inDetailHero = !!findAncestorByClass(currentEl, 'nf-detail-hero');
        var inEpisodes = !!findAncestorByClass(currentEl, 'nf-episodes-box');

        if (inFranchise) {
          if (direction === 'left' || direction === 'right') {
            var fBtns = fBarEl.querySelectorAll('.nf-focusable');
            var curFIdx = -1;
            for (var fi = 0; fi < fBtns.length; fi++) {
              if (fBtns[fi] === currentEl) { curFIdx = fi; break; }
            }
            if (direction === 'left') {
              if (curFIdx > 0) {
                setFocus(fBtns[curFIdx - 1]);
                return;
              }
              return;
            }
            if (direction === 'right') {
              if (curFIdx >= 0 && curFIdx < fBtns.length - 1) {
                setFocus(fBtns[curFIdx + 1]);
              }
              return;
            }
          }
          if (direction === 'up') {
            focusSelector('#nf-detail-play, #nf-detail-mylist, #nf-detail-back');
            return;
          }
          if (direction === 'down') {
            focusSelector('.nf-episodes-box .nf-server-tab.nf-btn-active, .nf-episodes-box .nf-range-tab.nf-btn-active, .nf-episodes-box .nf-ep-btn.nf-btn-active, .nf-episodes-box .nf-focusable');
            return;
          }
        } else if (inDetailHero && direction === 'down') {
          focusSelector('#nf-franchise-bar .nf-btn-active, #nf-franchise-bar .nf-franchise-btn');
          return;
        } else if (inEpisodes && direction === 'up') {
          var epBox = findAncestorByClass(currentEl, 'nf-episodes-box');
          var epCands = epBox ? epBox.querySelectorAll('.nf-focusable') : [];
          var curR = toAbsRect(currentEl);
          var hasAboveInEp = false;
          for (var ei = 0; ei < epCands.length; ei++) {
            if (epCands[ei] === currentEl || !isVisible(epCands[ei])) continue;
            var er2 = toAbsRect(epCands[ei]);
            if (er2.top + er2.height / 2 < curR.top - 4) {
              hasAboveInEp = true;
              break;
            }
          }
          if (!hasAboveInEp) {
            focusSelector('#nf-franchise-bar .nf-btn-active, #nf-franchise-bar .nf-franchise-btn');
            return;
          }
        }
      }

      // Direct 8-column grid navigation inside Detail Episode Grid (eliminates spatial jitter)
      var epGridEl = findAncestorById(currentEl, 'nf-detail-ep-grid');
      if (epGridEl && currentEl.getAttribute) {
        var gAttr = currentEl.getAttribute('data-ep-grid-idx');
        var gIdx = gAttr !== null && gAttr !== '' ? parseInt(gAttr, 10) : -1;
        if (!isNaN(gIdx) && gIdx >= 0) {
          var epBtns = epGridEl.querySelectorAll('.nf-ep-btn');
          var epTotal = epBtns.length;
          var colsAttr = epGridEl.getAttribute ? epGridEl.getAttribute('data-cols') : null;
          var COLS = parseInt(colsAttr, 10) || 8;
          if (direction === 'left') {
            if (gIdx % COLS > 0) {
              setFocus(epBtns[gIdx - 1]);
              return;
            }
            return;
          }
          if (direction === 'right') {
            if (gIdx % COLS < COLS - 1 && gIdx + 1 < epTotal) {
              setFocus(epBtns[gIdx + 1]);
            }
            return;
          }
          if (direction === 'down') {
            var nextRowIdx = gIdx + COLS;
            if (nextRowIdx < epTotal) {
              setFocus(epBtns[nextRowIdx]);
              return;
            }
            var lastRowStart = Math.floor((epTotal - 1) / COLS) * COLS;
            if (gIdx < lastRowStart) {
              setFocus(epBtns[epTotal - 1]);
              return;
            }
            return;
          }
          if (direction === 'up' && gIdx >= COLS) {
            setFocus(epBtns[gIdx - COLS]);
            return;
          }
        }
      }
    }

    var curRect = toAbsRect(currentEl);
    var filtered = [];
    var rects = [];
    for (var i = 0; i < candidates.length; i++) {
      var cand = candidates[i];
      if (cand === currentEl) continue;
      var candInRail = !!findAncestorById(cand, 'nf-rail');
      if (!inRail && candInRail) continue;
      if (inRail && (direction === 'left' || direction === 'right') && !candInRail) continue;
      if (inRail && (direction === 'up' || direction === 'down')) continue;
      filtered.push(cand);
      rects.push(measured.rects[i]);
    }

    var nextIdx = WGT_SPATIAL.findNextIndex(curRect, rects, direction);
    if (nextIdx !== -1) {
      setFocus(filtered[nextIdx]);
      return;
    }

    if (!inRail && !WGT_PLAYER.isActive() && !isModalOpen() && direction === 'up') {
      focusSelector('#nf-rail .nf-rail-active, #nf-rail .nf-focusable');
      return;
    }

    if (!WGT_PLAYER.isActive() && !isModalOpen() && !inRail) {
      var vh = window.innerHeight || 1080;
      if (direction === 'down') {
        setScrollY(getScrollY() + Math.round(vh * 0.45));
      } else if (direction === 'up') {
        setScrollY(Math.max(0, getScrollY() - Math.round(vh * 0.45)));
      }
    }
  }

  function activate() {
    if (homeGrid && !WGT_PLAYER.isActive() && !isModalOpen()) {
      if (!currentEl) focusHomeCell(homeCurRow, homeCurCol);
      if (currentEl && currentEl.click) {
        try { currentEl.click(); } catch (e) {}
      }
      return;
    }
    if (!currentEl || !isVisible(currentEl)) {
      ensureFocus();
      return;
    }
    if (currentEl.tagName === 'INPUT' || currentEl.tagName === 'TEXTAREA') {
      try { currentEl.focus(); } catch (e) {}
      return;
    }
    try { currentEl.click(); } catch (e) {}
  }

  function consume(e) {
    if (e.preventDefault) e.preventDefault();
    if (e.stopPropagation) e.stopPropagation();
  }

  function resolveKeyCode(e) {
    var code = e.keyCode || e.which || 0;
    if (code) return code;
    var k = e.key || '';
    var K = WGT_CONFIG.keys;
    if (k === 'ArrowLeft' || k === 'Left') return K.LEFT;
    if (k === 'ArrowUp' || k === 'Up') return K.UP;
    if (k === 'ArrowRight' || k === 'Right') return K.RIGHT;
    if (k === 'ArrowDown' || k === 'Down') return K.DOWN;
    if (k === 'Enter') return K.ENTER;
    if (k === 'Escape' || k === 'XF86Back' || k === 'GoBack') return K.BACK_TIZEN;
    return 0;
  }

  function handlePlayerKey(code, e) {
    var K = WGT_CONFIG.keys;
    var liveNow = !!(WGT_PLAYER.isLive && WGT_PLAYER.isLive());

    if (WGT_PLAYER.isDrawerOpen()) {
      if (code === K.BACK_TIZEN || code === K.BACK_ESC || code === K.BACK_BS) {
        consume(e);
        WGT_PLAYER.closeDrawer();
        return;
      }
      if (code === K.LEFT) { consume(e); move('left'); return; }
      if (code === K.RIGHT) { consume(e); move('right'); return; }
      if (code === K.UP) { consume(e); move('up'); return; }
      if (code === K.DOWN) { consume(e); move('down'); return; }
      if (code === K.ENTER) { consume(e); activate(); return; }
      return;
    }

    if (code === K.STOP) {
      consume(e);
      WGT_PLAYER.close();
      return;
    }

    if (code === K.BACK_TIZEN || code === K.BACK_ESC || code === K.BACK_BS) {
      consume(e);
      if (WGT_PLAYER.isNextCardOpen && WGT_PLAYER.isNextCardOpen()) {
        WGT_PLAYER.dismissNextPrompt();
        return;
      }
      WGT_PLAYER.close();
      return;
    }

    if (code === K.PLAY_PAUSE) {
      consume(e);
      WGT_PLAYER.togglePlayPause();
      return;
    }
    if (code === K.PLAY) {
      consume(e);
      WGT_PLAYER.setPlayState(true);
      return;
    }
    if (code === K.PAUSE) {
      consume(e);
      WGT_PLAYER.setPlayState(false);
      return;
    }
    if (code === K.REWIND) {
      consume(e);
      if (liveNow) return;
      if (WGT_PLAYER.seekStep) WGT_PLAYER.seekStep(-1); else WGT_PLAYER.seekBy(-10);
      return;
    }
    if (code === K.FAST_FORWARD) {
      consume(e);
      if (liveNow) return;
      if (WGT_PLAYER.seekStep) WGT_PLAYER.seekStep(1); else WGT_PLAYER.seekBy(10);
      return;
    }
    if (code === K.GREEN || code === K.CH_UP) {
      consume(e);
      if (liveNow) return;
      WGT_PLAYER.stepEpisode(1);
      return;
    }
    if (code === K.CH_DOWN) {
      consume(e);
      if (liveNow) return;
      WGT_PLAYER.stepEpisode(-1);
      return;
    }

    if (WGT_PLAYER.isNextCardOpen && WGT_PLAYER.isNextCardOpen()) {
      if (code === K.LEFT) { consume(e); move('left'); return; }
      if (code === K.RIGHT) { consume(e); move('right'); return; }
      if (code === K.UP) { consume(e); move('up'); return; }
      if (code === K.DOWN) { consume(e); move('down'); return; }
      if (code === K.ENTER) { consume(e); activate(); return; }
      return;
    }

    if (!WGT_PLAYER.isOsdVisible()) {
      consume(e);
      if (code === K.ENTER) {
        if (liveNow) {
          WGT_PLAYER.togglePlayPause();
          return;
        }
        if (WGT_PLAYER.isSkipIntroVisible && WGT_PLAYER.isSkipIntroVisible()) {
          WGT_PLAYER.triggerSkipIntro();
          return;
        }
        WGT_PLAYER.togglePlayPause();
        focusSelector('#nf-scrubber');
        return;
      }
      if (liveNow && (code === K.LEFT || code === K.RIGHT)) {
        return;
      }
      if (code === K.LEFT) {
        if (WGT_PLAYER.seekStep) WGT_PLAYER.seekStep(-1); else WGT_PLAYER.seekBy(-10);
        focusSelector('#nf-scrubber');
        return;
      }
      if (code === K.RIGHT) {
        if (WGT_PLAYER.seekStep) WGT_PLAYER.seekStep(1); else WGT_PLAYER.seekBy(10);
        focusSelector('#nf-scrubber');
        return;
      }
      WGT_PLAYER.showOsd(false);
      focusSelector('#nf-scrubber');
      return;
    }

    WGT_PLAYER.showOsd(false);

    if (currentEl && currentEl.id === 'nf-scrubber') {
      if (code === K.LEFT) {
        consume(e);
        if (liveNow) return;
        if (WGT_PLAYER.seekStep) WGT_PLAYER.seekStep(-1); else WGT_PLAYER.seekBy(-10);
        return;
      }
      if (code === K.RIGHT) {
        consume(e);
        if (liveNow) return;
        if (WGT_PLAYER.seekStep) WGT_PLAYER.seekStep(1); else WGT_PLAYER.seekBy(10);
        return;
      }
    }

    if (code === K.LEFT) { consume(e); move('left'); return; }
    if (code === K.RIGHT) { consume(e); move('right'); return; }
    if (code === K.UP) { consume(e); move('up'); return; }
    if (code === K.DOWN) { consume(e); move('down'); return; }
    if (code === K.ENTER) { consume(e); activate(); return; }
  }

  function processKeyDown(e) {
    var code = resolveKeyCode(e);
    var K = WGT_CONFIG.keys;
    if (typeof WGT_SPORTS_VIEWS !== 'undefined' && WGT_SPORTS_VIEWS.isHighlightOverlayOpen &&
        WGT_SPORTS_VIEWS.isHighlightOverlayOpen()) {
      if (code === K.BACK_TIZEN || code === K.BACK_ESC || code === K.BACK_BS || code === K.STOP) {
        consume(e);
        WGT_SPORTS_VIEWS.closeHighlightOverlay();
        return;
      }
      if (code === K.LEFT || code === K.RIGHT || code === K.UP || code === K.DOWN) {
        consume(e);
        var ov = document.getElementById ? document.getElementById('nf-highlight-overlay') : null;
        var btns = (ov && ov.querySelectorAll) ? ov.querySelectorAll('.nf-focusable') : [];
        if (btns && btns.length) {
          var curIdx = -1;
          for (var oi = 0; oi < btns.length; oi++) {
            if (btns[oi] === currentEl) { curIdx = oi; break; }
          }
          if (curIdx === -1) {
            setFocus(btns[0]);
          } else if (code === K.LEFT || code === K.UP) {
            setFocus(btns[(curIdx - 1 + btns.length) % btns.length]);
          } else {
            setFocus(btns[(curIdx + 1) % btns.length]);
          }
        } else {
          focusSelector('#nf-highlight-close');
        }
        return;
      }
      if (code === K.ENTER) {
        consume(e);
        activate();
        return;
      }
      return;
    }
    var active = document.activeElement;
    var inInput = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');

    if (inInput) {
      if (code === K.IME_DONE) return;
      if (code === K.BACK_TIZEN || code === K.BACK_ESC || code === K.IME_CANCEL) {
        consume(e);
        active.__nfManualBlur = true;
        active.blur();
        return;
      }
      if (code === K.RIGHT) {
        var valLen = (active.value || '').length;
        var pos = typeof active.selectionEnd === 'number' ? active.selectionEnd : valLen;
        if (pos >= valLen) {
          consume(e);
          active.__nfManualBlur = true;
          active.blur();
          move('right');
          return;
        }
        return;
      }
      if (code === K.LEFT) {
        var lpos = typeof active.selectionStart === 'number' ? active.selectionStart : 0;
        if (lpos <= 0) {
          consume(e);
          active.__nfManualBlur = true;
          active.blur();
          move('left');
          return;
        }
        return;
      }
      if (code === K.DOWN) {
        consume(e);
        active.__nfManualBlur = true;
        active.blur();
        move('down');
        return;
      }
      if (code === K.UP) {
        consume(e);
        active.__nfManualBlur = true;
        active.blur();
        move('up');
        return;
      }
      return;
    }

    if (WGT_PLAYER.isActive()) {
      handlePlayerKey(code, e);
      return;
    }

    if (code === K.BACK_TIZEN || code === K.BACK_ESC || code === K.BACK_BS) {
      consume(e);
      if (focusInRail && !isModalOpen()) {
        if (homeGrid) {
          focusHomeCell(homeCurRow, homeCurCol);
          return;
        }
        setRailExpanded(false);
        if (lastMainEl && isVisible(lastMainEl)) {
          setFocus(lastMainEl);
          return;
        }
      }
      if (callbacks.onBack) callbacks.onBack();
      return;
    }

    if (code === K.LEFT) { consume(e); move('left'); return; }
    if (code === K.RIGHT) { consume(e); move('right'); return; }
    if (code === K.UP) { consume(e); move('up'); return; }
    if (code === K.DOWN) { consume(e); move('down'); return; }
    if (code === K.ENTER) { consume(e); activate(); return; }

    if (code === K.RED) {
      consume(e);
      if (callbacks.onSearch) callbacks.onSearch();
      return;
    }
    if (code === K.BLUE) {
      consume(e);
      if (callbacks.onHome) callbacks.onHome();
      return;
    }
  }

  function onKeyDown(e) {
    var measure = !!(WGT_CONFIG.debugPerf && window.performance && window.performance.now);
    var t0 = measure ? window.performance.now() : 0;
    processKeyDown(e);
    if (measure && window.console && window.console.log) {
      var dt = window.performance.now() - t0;
      window.console.log('[PERF] key=' + (e.keyCode || e.which || 0) + ' ' + dt.toFixed(2) + 'ms');
    }
  }

  function init(cbs) {
    callbacks = cbs || {};
    cacheRailButtons();
    registerTizenKeys();
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('mouseover', function (e) {
      var node = e.target;
      while (node && node !== document.body) {
        if (node.className && String(node.className).indexOf('nf-focusable') !== -1) {
          if (homeGrid && !WGT_PLAYER.isActive() && !isModalOpen()) {
            var rAttr = node.getAttribute && node.getAttribute('data-focus-row');
            var cAttr = node.getAttribute && node.getAttribute('data-focus-col');
            if (rAttr !== null && rAttr !== '' && cAttr !== null && cAttr !== '') {
              var rN = parseInt(rAttr, 10);
              var cN = parseInt(cAttr, 10);
              if (!isNaN(rN) && !isNaN(cN)) {
                homeRememberedCol = cN;
                focusHomeCell(rN, cN);
                break;
              }
            }
          }
          setFocus(node);
          break;
        }
        node = node.parentNode;
      }
    }, false);
  }

  return {
    init: init,
    setFocus: setFocus,
    focusSelector: focusSelector,
    ensureFocus: ensureFocus,
    captureFocusState: captureFocusState,
    restoreFocusState: restoreFocusState,
    registerHomeGrid: registerHomeGrid,
    clearHomeGrid: clearHomeGrid,
    focusHomeCell: focusHomeCell,
    getCurrentEl: function () { return currentEl; },
    setScrollY: setScrollY,
    isModalOpen: isModalOpen,
    setRailExpanded: setRailExpanded
  };
})();
