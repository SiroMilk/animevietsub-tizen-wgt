/*
 * AnimeTV v2.1 - Netflix x Crunchyroll 10-Foot Remote & Spatial Focus Engine (Strict ES5)
 * Features:
 *   - Collapsible Left Icon Rail overlay expand/collapse on focus
 *   - Left-edge anchored horizontal row scrolling
 *   - Row + Column focus memory (captureFocusState / restoreFocusState)
 *   - Guaranteed non-lost focus recovery (ensureFocus)
 *   - Full Samsung Tizen media key registration (Play, Pause, PlayPause, FF, RW, Stop)
 */

var WGT_REMOTE = (function () {
  var currentEl = null;
  var lastMainEl = null;
  var callbacks = {};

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
    var rail = document.getElementById('nf-rail');
    var bg = document.getElementById('nf-rail-backdrop');
    if (rail) {
      var rCls = String(rail.className || '').replace(/\bnf-rail-expanded\b/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
      rail.className = expanded ? (rCls ? rCls + ' ' : '') + 'nf-rail-expanded' : rCls;
    }
    if (bg) {
      var bCls = String(bg.className || '').replace(/\bnf-backdrop-open\b/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
      bg.className = expanded ? (bCls ? bCls + ' ' : '') + 'nf-backdrop-open' : bCls;
    }
  }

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

  function scrollIntoSafeView(el) {
    if (!el || !el.getBoundingClientRect) return;
    if (WGT_PLAYER.isActive() || findAncestorById(el, 'nf-modal')) return;

    // Left-edge anchored horizontal scroll inside Netflix rows
    var track = findAncestorByClass(el, 'nf-row-track');
    if (track) {
      var wrap = findAncestorByClass(el, 'nf-card-wrap');
      if (wrap && typeof wrap.offsetLeft === 'number') {
        var desiredLeft = Math.max(0, wrap.offsetLeft - 8);
        track.scrollLeft = desiredLeft;
      } else if (track.getBoundingClientRect) {
        var tr = track.getBoundingClientRect();
        var er = el.getBoundingClientRect();
        if (er.left < tr.left + 12) {
          track.scrollLeft = Math.max(0, track.scrollLeft - (tr.left + 16 - er.left));
        } else if (er.right > tr.right - 20) {
          track.scrollLeft += (er.right - (tr.right - 36));
        }
      }
    }

    if (findAncestorById(el, 'nf-rail')) {
      return;
    }

    var r = el.getBoundingClientRect();
    var vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 1080;
    var topMargin = 54;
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
  }

  function clearFocus(el) {
    if (!el) return;
    el.className = String(el.className || '').replace(/\bnf-focused\b/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }

  function setFocus(el) {
    if (!el || !isVisible(el)) return;
    if (currentEl && currentEl !== el) {
      clearFocus(currentEl);
    }
    currentEl = el;
    if (String(el.className || '').indexOf('nf-focused') === -1) {
      el.className = (el.className ? el.className + ' ' : '') + 'nf-focused';
    }

    var inRail = !!findAncestorById(el, 'nf-rail');
    if (!WGT_PLAYER.isActive() && !isModalOpen()) {
      setRailExpanded(inRail);
      if (!inRail && findAncestorById(el, 'nf-main')) {
        lastMainEl = el;
      }
    } else {
      setRailExpanded(false);
    }

    if (el.focus && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') {
      try { el.focus(); } catch (e) {}
    }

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
    if (currentEl && isVisible(currentEl)) return true;
    return focusSelector(fallbackSelector || '#nf-hero-play, #nf-detail-play, #nf-main .nf-card, #nf-main .nf-focusable, #nf-rail .nf-rail-active');
  }

  function captureFocusState() {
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
    var candidates = getCandidates();
    if (!candidates.length) return;

    if (!currentEl || !isVisible(currentEl)) {
      setFocus(candidates[0]);
      return;
    }

    // Smooth transition from Left Rail back into Main content
    var inRail = !!findAncestorById(currentEl, 'nf-rail');
    if (inRail && direction === 'right') {
      if (lastMainEl && isVisible(lastMainEl)) {
        setFocus(lastMainEl);
        return;
      }
      focusSelector('#nf-hero-play, #nf-detail-play, #nf-search-input, #nf-main .nf-card, #nf-main .nf-focusable');
      return;
    }

    // Inside a horizontal row track, Left/Right stay cleanly within the same row
    var track = findAncestorByClass(currentEl, 'nf-row-track');
    if (track && (direction === 'left' || direction === 'right')) {
      var rowAttr = currentEl.getAttribute('data-focus-row');
      var colNum = parseInt(currentEl.getAttribute('data-focus-col'), 10);
      if (rowAttr !== null && !isNaN(colNum)) {
        var targetCol = direction === 'right' ? colNum + 1 : colNum - 1;
        if (targetCol >= 0) {
          var sibling = track.querySelector('[data-focus-row="' + rowAttr + '"][data-focus-col="' + targetCol + '"]');
          if (sibling && isVisible(sibling)) {
            setFocus(sibling);
            return;
          }
          if (direction === 'right') {
            return; // At right end of horizontal shelf
          }
        } else if (direction === 'left') {
          focusSelector('#nf-rail .nf-rail-active, #nf-rail .nf-focusable');
          return;
        }
      }
    }

    var curRect = toAbsRect(currentEl);
    var filtered = [];
    var rects = [];
    for (var i = 0; i < candidates.length; i++) {
      var cand = candidates[i];
      if (cand === currentEl) continue;
      // Do not jump directly from main into rail on up/down; only on explicit Left
      if (!inRail && (direction === 'up' || direction === 'down') && findAncestorById(cand, 'nf-rail')) {
        continue;
      }
      if (inRail && (direction === 'up' || direction === 'down') && !findAncestorById(cand, 'nf-rail')) {
        continue;
      }
      filtered.push(cand);
      rects.push(toAbsRect(cand));
    }

    var nextIdx = WGT_SPATIAL.findNextIndex(curRect, rects, direction);
    if (nextIdx !== -1) {
      setFocus(filtered[nextIdx]);
      return;
    }

    // Pressing Left at leftmost edge of #nf-main enters Left Rail
    if (!inRail && !WGT_PLAYER.isActive() && !isModalOpen() && direction === 'left') {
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
      if (WGT_PLAYER.seekStep) WGT_PLAYER.seekStep(-1); else WGT_PLAYER.seekBy(-10);
      return;
    }
    if (code === K.FAST_FORWARD) {
      consume(e);
      if (WGT_PLAYER.seekStep) WGT_PLAYER.seekStep(1); else WGT_PLAYER.seekBy(10);
      return;
    }
    if (code === K.GREEN || code === K.CH_UP) {
      consume(e);
      WGT_PLAYER.stepEpisode(1);
      return;
    }
    if (code === K.CH_DOWN) {
      consume(e);
      WGT_PLAYER.stepEpisode(-1);
      return;
    }

    // If Next Episode card is open, allow D-pad + OK directly on it
    if (WGT_PLAYER.isNextCardOpen && WGT_PLAYER.isNextCardOpen()) {
      if (code === K.LEFT) { consume(e); move('left'); return; }
      if (code === K.RIGHT) { consume(e); move('right'); return; }
      if (code === K.UP) { consume(e); move('up'); return; }
      if (code === K.DOWN) { consume(e); move('down'); return; }
      if (code === K.ENTER) { consume(e); activate(); return; }
      return;
    }

    // If OSD is hidden, check floating Skip Intro button first on OK
    if (!WGT_PLAYER.isOsdVisible()) {
      consume(e);
      if (code === K.ENTER) {
        if (WGT_PLAYER.isSkipIntroVisible && WGT_PLAYER.isSkipIntroVisible()) {
          WGT_PLAYER.triggerSkipIntro();
          return;
        }
        WGT_PLAYER.togglePlayPause();
        focusSelector('#nf-scrubber');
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

    // OSD is visible: keep it alive and navigate controls
    WGT_PLAYER.showOsd(false);

    if (currentEl && currentEl.id === 'nf-scrubber') {
      if (code === K.LEFT) {
        consume(e);
        if (WGT_PLAYER.seekStep) WGT_PLAYER.seekStep(-1); else WGT_PLAYER.seekBy(-10);
        return;
      }
      if (code === K.RIGHT) {
        consume(e);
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

  function onKeyDown(e) {
    var code = resolveKeyCode(e);
    var K = WGT_CONFIG.keys;
    var active = document.activeElement;
    var inInput = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');

    if (inInput) {
      if (code === K.IME_DONE) {
        return;
      }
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

    // If focus is in rail and user presses Back, collapse rail back to main content
    if (code === K.BACK_TIZEN || code === K.BACK_ESC || code === K.BACK_BS) {
      consume(e);
      if (currentEl && findAncestorById(currentEl, 'nf-rail') && !isModalOpen()) {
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

  function init(cbs) {
    callbacks = cbs || {};
    registerTizenKeys();
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('mouseover', function (e) {
      var node = e.target;
      while (node && node !== document.body) {
        if (node.className && String(node.className).indexOf('nf-focusable') !== -1) {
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
    setScrollY: setScrollY,
    isModalOpen: isModalOpen,
    setRailExpanded: setRailExpanded
  };
})();
