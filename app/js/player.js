/*
 * AnimeTV v2.1 - Fullscreen Netflix x Crunchyroll Player Engine (Strict ES5)
 * Core Playback (UNCHANGED):
 *   - Primary: Samsung Hardware webapis.avplay (HLS .m3u8) + visibility suspend/restore
 *   - Fallback: Native HTML5 <video> HLS
 * Phase 3 OSD Upgrades:
 *   - Floating "Bỏ qua Intro (+85s)" button (00:15-03:30, 1x per ep, auto-hide 8s, skipped if seeked past)
 *   - Accelerated seek: ±10s normal, ±30s when pressed consecutively (<600ms), 1s center time badge
 *   - Crisp inline SVG bottom controls (Play/Pause, -10s, +10s, Next, Episodes, Server)
 *   - Auto Next Episode card (<=10s remaining or ended) with transform:scaleX 10s countdown (Back cancels)
 */

var WGT_PLAYER = (function () {
  var active = false;
  var engine = 'none'; // 'avplay' | 'html5' | 'none'
  var isPlaying = false;
  var durationMs = 0;
  var currentMs = 0;
  var osdVisible = true;
  var osdTimer = null;
  var seekBadgeTimer = null;
  var saveTickCounter = 0;
  var drawerOpen = false;
  var visibilityBound = false;
  var resizeBound = false;
  var cachedTrackWidth = 0;

  // Phase 3 OSD state: Floating Skip Intro
  var introPromptShown = false;
  var introSkippedOrPassed = false;
  var introVisible = false;
  var introHideTimer = null;

  // Phase 3 OSD state: Accelerated Seek (<600ms -> ±30s)
  var lastSeekTime = 0;
  var lastSeekDir = 0;

  // Phase 3 OSD state: Auto Next Episode 10s Countdown
  var nextPromptDismissed = false;
  var nextCardOpen = false;
  var nextCountdownTimer = null;
  var nextCountdownSec = 10;
  var watchedMarkedForEp = false;

  // v2.4.0 Live/Sports mode state (v2.5.0: refresh hook + OSD score line)
  var liveMode = false;
  var liveRetryCount = 0;
  var liveRetryTimer = null;
  var liveRefreshAttempted = false;
  var liveIncidentSeq = 0;
  var streamFreshRetried = false;
  var streamAttemptSeq = 0;

  var SVG_PAUSE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
  var SVG_PLAY = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>';

  var state = {
    detail: null,
    serverIdx: 0,
    epIndex: 0,
    onClose: null,
    onFocusRequest: null,
    liveMeta: null
  };

  function el(id) {
    return document.getElementById(id);
  }

  function formatTime(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    var mm = (m < 10 ? '0' : '') + m;
    var ss = (r < 10 ? '0' : '') + r;
    if (h > 0) {
      return h + ':' + mm + ':' + ss;
    }
    return mm + ':' + ss;
  }

  function getHistory() {
    if (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE.getHistory) {
      return WGT_STORAGE.getHistory();
    }
    try {
      var raw = localStorage.getItem(WGT_CONFIG.storageKeys.history);
      var arr = raw ? JSON.parse(raw) : [];
      return Object.prototype.toString.call(arr) === '[object Array]' ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function getSavedProgress(slug, providerId) {
    if (liveMode) return null;
    if (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE.getSavedProgress) {
      return WGT_STORAGE.getSavedProgress(slug, providerId);
    }
    if (!slug) return null;
    var list = getHistory();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].slug === slug) {
        return list[i];
      }
    }
    return null;
  }

  function saveProgress(forceFlush) {
    if (liveMode) return;
    if (!state.detail || !state.detail.slug) return;
    var srv = state.detail.servers[state.serverIdx];
    var ep = srv && srv.episodes[state.epIndex];
    if (!ep) return;

    var posSec = Math.floor(currentMs / 1000);
    var durSec = Math.floor(durationMs / 1000);
    var entry = {
      slug: state.detail.slug,
      providerId: state.detail.providerId,
      title: state.detail.title,
      originTitle: state.detail.originTitle || '',
      poster: state.detail.poster || '',
      backdrop: state.detail.backdrop || state.detail.poster || '',
      serverIdx: state.serverIdx,
      epIndex: state.epIndex,
      epName: ep.name,
      positionSec: posSec,
      durationSec: durSec,
      updatedAt: Date.now()
    };

    if (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE.saveProgress) {
      WGT_STORAGE.saveProgress(entry, !!forceFlush);
    } else {
      var list = getHistory();
      var out = [entry];
      for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].slug !== entry.slug) {
          out.push(list[i]);
        }
      }
      if (out.length > 15) out = out.slice(0, 15);
      try {
        localStorage.setItem(WGT_CONFIG.storageKeys.history, JSON.stringify(out));
      } catch (e) {}
    }

    // Mark episode watched once >= 85% completed
    if (!watchedMarkedForEp && durSec > 30 && (posSec / durSec) >= 0.85) {
      watchedMarkedForEp = true;
      if (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE.markEpisodeWatched) {
        WGT_STORAGE.markEpisodeWatched(state.detail.slug, state.epIndex, state.detail.providerId);
      }
    }
  }

  function clearHistory() {
    if (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE.clearHistory) {
      WGT_STORAGE.clearHistory();
      return;
    }
    try {
      localStorage.removeItem(WGT_CONFIG.storageKeys.history);
    } catch (e) {}
  }

  function setBuffering(show, text, isError) {
    var box = el('nf-player-buffering');
    var txt = el('nf-buffer-text');
    var spin = el('nf-buffer-spinner');
    var kick = el('nf-buffer-kicker');
    var errAct = el('nf-player-err-actions');
    if (txt && text) txt.textContent = text;
    if (kick) kick.textContent = isError ? 'L\u1ed6I PH\u00c1T' : '\u0110ANG T\u1ea2I';
    if (spin) spin.style.display = isError ? 'none' : 'block';
    if (errAct) errAct.style.display = isError ? 'flex' : 'none';
    if (box) {
      box.style.display = show ? 'block' : 'none';
    }
  }

  function showSeekBadge(label) {
    var badge = el('nf-seek-badge');
    if (!badge) return;
    badge.textContent = label;
    badge.style.display = 'block';
    if (seekBadgeTimer) clearTimeout(seekBadgeTimer);
    seekBadgeTimer = setTimeout(function () {
      badge.style.display = 'none';
    }, 1000);
  }

  // ---- Floating Skip Intro (+85s) ----
  function hideSkipIntro() {
    introVisible = false;
    if (introHideTimer) {
      clearTimeout(introHideTimer);
      introHideTimer = null;
    }
    var btn = el('nf-skip-intro-float');
    if (btn) btn.style.display = 'none';
  }

  function showSkipIntro() {
    if (introPromptShown || introSkippedOrPassed || nextCardOpen || drawerOpen) return;
    var btn = el('nf-skip-intro-float');
    if (!btn) return;
    introPromptShown = true;
    introVisible = true;
    btn.style.display = '-webkit-flex';
    btn.style.display = 'flex';
    if (introHideTimer) clearTimeout(introHideTimer);
    introHideTimer = setTimeout(function () {
      hideSkipIntro();
    }, 8000);
  }

  function triggerSkipIntro() {
    introSkippedOrPassed = true;
    hideSkipIntro();
    seekBy(85);
  }

  function maybeAutoSkipIntro() {
    if (typeof WGT_STORAGE === 'undefined' || !WGT_STORAGE.getPrefs) return false;
    if (!WGT_STORAGE.getPrefs().autoSkipIntro) return false;
    if (introSkippedOrPassed || introPromptShown) return false;
    var curSec = currentMs / 1000;
    if (curSec >= 15 && curSec <= 210) {
      triggerSkipIntro();
      return true;
    }
    return false;
  }

  // ---- Auto Next Episode Card (10s scaleX Countdown) ----
  function setCountdownScale(ratio) {
    var fill = el('nf-next-countdown-fill');
    if (!fill) return;
    var clamped = Math.max(0, Math.min(1, ratio));
    if (typeof WGT_UTILS !== 'undefined' && WGT_UTILS.setTransform) {
      WGT_UTILS.setTransform(fill, 'scaleX(' + ratio.toFixed(4) + ')');
    } else {
      var sx = 'scaleX(' + ratio.toFixed(4) + ')';
      fill.style.webkitTransform = sx;
      fill.style.transform = sx;
    }
  }

  function stopNextCountdown() {
    if (nextCountdownTimer) {
      clearInterval(nextCountdownTimer);
      nextCountdownTimer = null;
    }
  }

  function hideNextPrompt(dismissed) {
    stopNextCountdown();
    nextCardOpen = false;
    if (dismissed) nextPromptDismissed = true;
    var card = el('nf-next-card');
    if (card) card.style.display = 'none';
  }

  function dismissNextPrompt() {
    hideNextPrompt(true);
    if (active && state.onFocusRequest) {
      state.onFocusRequest('#nf-scrubber');
    }
  }

  function showNextPrompt(nextEp, initialSec) {
    var card = el('nf-next-card');
    if (!card || !nextEp || nextPromptDismissed || nextCardOpen) return;

    hideSkipIntro();
    nextCardOpen = true;
    nextCountdownSec = typeof initialSec === 'number' ? Math.max(1, Math.min(10, Math.ceil(initialSec))) : 10;

    var sub = el('nf-next-card-sub');
    var title = el('nf-next-card-title');
    if (title) title.textContent = nextEp.name;
    if (sub) sub.textContent = 'T\u1eadp ti\u1ebfp theo trong ' + nextCountdownSec + 's';

    card.style.display = 'block';
    setCountdownScale(nextCountdownSec / 10);

    if (state.onFocusRequest) {
      state.onFocusRequest('#nf-btn-play-next-now');
    }

    stopNextCountdown();
    nextCountdownTimer = setInterval(function () {
      nextCountdownSec--;
      if (nextCountdownSec <= 0) {
        stopNextCountdown();
        setCountdownScale(0);
        playEpisode(state.serverIdx, nextEp.index, 0);
        return;
      }
      if (sub) sub.textContent = 'T\u1eadp ti\u1ebfp theo trong ' + nextCountdownSec + 's';
      setCountdownScale(nextCountdownSec / 10);
    }, 1000);
  }

  function measureScrubberTrack() {
    var track = el('nf-scrubber-track');
    if (track) {
      var w = track.offsetWidth || 0;
      if (!w && track.getBoundingClientRect) {
        var r = track.getBoundingClientRect();
        w = r && r.width ? r.width : 0;
      }
      if (w > 0) {
        cachedTrackWidth = w;
      }
    }
    if (cachedTrackWidth <= 0) {
      cachedTrackWidth = 1540;
    }
    return cachedTrackWidth;
  }

  function updateEndTimeLabel() {
    var endEl = el('nf-osd-end-time');
    if (!endEl) return;
    if (durationMs > 60000 && currentMs < durationMs && typeof Date === 'function') {
      try {
        var finishDate = new Date(Date.now() + (durationMs - currentMs));
        var hhmm = (typeof WGT_UTILS !== 'undefined' && WGT_UTILS.formatClock)
          ? WGT_UTILS.formatClock(finishDate)
          : ((finishDate.getHours() < 10 ? '0' : '') + finishDate.getHours() + ':' + (finishDate.getMinutes() < 10 ? '0' : '') + finishDate.getMinutes());
        endEl.textContent = 'K\u1ebft th\u00fac l\u00fac ' + hhmm;
        endEl.style.display = 'block';
        return;
      } catch (e) {}
    }
    endEl.style.display = 'none';
  }

  function updateTimelineUI() {
    var curEl = el('nf-time-cur');
    var durEl = el('nf-time-dur');
    var fill = el('nf-scrubber-fill');
    var thumb = el('nf-scrubber-thumb');
    var bufEl = el('nf-scrubber-buffered');

    if (liveMode) {
      if (curEl) curEl.textContent = 'LIVE';
      return;
    }

    var curSec = currentMs / 1000;
    var durSec = durationMs / 1000;
    if (curEl) curEl.textContent = formatTime(curSec);
    if (durEl) durEl.textContent = formatTime(durSec);

    var ratio = 0;
    if (durSec > 0) {
      ratio = Math.max(0, Math.min(1, curSec / durSec));
    }
    if (fill) {
      var sx = 'scaleX(' + ratio.toFixed(4) + ')';
      fill.style.webkitTransform = sx;
      fill.style.transform = sx;
    }
    if (thumb) {
      var trackW = cachedTrackWidth > 0 ? cachedTrackWidth : measureScrubberTrack();
      var txPx = Math.round(ratio * trackW);
      var tx = 'translateX(' + txPx + 'px)';
      thumb.style.webkitTransform = tx;
      thumb.style.transform = tx;
    }

    if (bufEl) {
      var bufRatio = 0;
      if (engine === 'html5' && durationMs > 0) {
        var vid = el('nf-html5-video');
        try {
          if (vid && vid.buffered && vid.buffered.length) {
            var bufEndMs = vid.buffered.end(vid.buffered.length - 1) * 1000;
            bufRatio = Math.max(0, Math.min(1, bufEndMs / durationMs));
          }
        } catch (eBuf) {}
      }
      var bsx = 'scaleX(' + bufRatio.toFixed(4) + ')';
      bufEl.style.webkitTransform = bsx;
      bufEl.style.transform = bsx;
    }

    if (osdVisible) {
      updateEndTimeLabel();
    }

    // Floating Skip Intro check: 00:15 - 03:30 (15s..210s), once per episode, skip if already passed
    if (curSec > 210) {
      introSkippedOrPassed = true;
      if (introVisible) hideSkipIntro();
    } else if (!introPromptShown && !introSkippedOrPassed && curSec >= 15 && curSec <= 210) {
      if (!maybeAutoSkipIntro()) {
        showSkipIntro();
      }
    }

    // Auto Next Episode prompt when <= 10s remaining
    var nextEp = getAdjacentEpisode(1);
    var autoNextOn = true;
    if (typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE.getPrefs) {
      autoNextOn = !!WGT_STORAGE.getPrefs().autoNextEp;
    }
    if (autoNextOn && nextEp && !nextPromptDismissed && !nextCardOpen && durSec > 60 && (durSec - curSec) <= 10 && (durSec - curSec) >= 0) {
      showNextPrompt(nextEp, 10);
    }
  }

  function updatePlayPauseLabel() {
    var icon = el('nf-osd-pp-icon');
    var label = el('nf-osd-pp-label');
    if (icon) {
      icon.innerHTML = isPlaying ? SVG_PAUSE : SVG_PLAY;
    }
    if (label) {
      label.textContent = isPlaying ? 'T\u1ea1m d\u1eebng' : 'Ph\u00e1t ti\u1ebfp';
    }
  }

  function showOsd(keepOpen) {
    var wasVisible = osdVisible;
    var osd = el('nf-player-osd');
    if (osd) {
      osd.className = 'nf-osd-visible';
    }
    osdVisible = true;
    if (!wasVisible || cachedTrackWidth <= 0) {
      measureScrubberTrack();
      updateTimelineUI();
    }
    if (osdTimer) clearTimeout(osdTimer);
    if (!keepOpen && isPlaying && !drawerOpen) {
      osdTimer = setTimeout(function () {
        hideOsd();
      }, 3800);
    }
  }

  function hideOsd() {
    if (!isPlaying || drawerOpen) return;
    var osd = el('nf-player-osd');
    if (osd) {
      osd.className = 'nf-osd-hidden';
    }
    osdVisible = false;
  }

  // =========================================================
  // CORE PLAYBACK ENGINES (AVPlay HW + HTML5 Fallback)
  // =========================================================
  function stopEngines() {
    try {
      if (window.webapis && window.webapis.avplay) {
        var avState = window.webapis.avplay.getState();
        if (avState && avState !== 'NONE' && avState !== 'IDLE') {
          window.webapis.avplay.stop();
        }
        window.webapis.avplay.close();
      }
    } catch (e) {}

    var avObj = el('av-player');
    if (avObj) avObj.style.display = 'none';

    var vid = el('nf-html5-video');
    if (vid) {
      try {
        vid.pause();
        vid.removeAttribute('src');
        vid.load();
      } catch (e) {}
      vid.style.display = 'none';
    }

    engine = 'none';
    isPlaying = false;
  }

  function isAnimeVietSubStream() {
    return !!(state.detail && state.detail.providerId === 'animevietsub');
  }

  function appendFreshParam(url) {
    var s = String(url || '');
    if (!s) return '';
    if (/[?&]fresh=1(?:&|$)/.test(s)) return s;
    return s + (s.indexOf('?') === -1 ? '?' : '&') + 'fresh=1';
  }

  function retryAnimeVietSubWithFresh(streamUrl, resumeSec) {
    if (liveMode || !isAnimeVietSubStream() || streamFreshRetried) return false;
    var freshUrl = appendFreshParam(streamUrl);
    if (!freshUrl || freshUrl === streamUrl) return false;
    streamFreshRetried = true;
    startAvplay(freshUrl, resumeSec || 0);
    return true;
  }

  function markEpisodeWatchedFromPlayer() {
    if (liveMode) return;
    if (state.detail && state.detail.slug && typeof WGT_STORAGE !== 'undefined' && WGT_STORAGE.markEpisodeWatched) {
      watchedMarkedForEp = true;
      WGT_STORAGE.markEpisodeWatched(state.detail.slug, state.epIndex, state.detail.providerId);
    }
  }

  function handleStreamEnded() {
    isPlaying = false;
    updatePlayPauseLabel();
    if (liveMode) {
      handleLiveStreamFailure();
      return;
    }
    markEpisodeWatchedFromPlayer();
    saveProgress(true);

    var nextEp = getAdjacentEpisode(1);
    if (nextEp && !nextPromptDismissed) {
      if (!nextCardOpen) {
        showNextPrompt(nextEp, 10);
      }
    } else {
      showOsd(true);
    }
  }

  function startHtml5Fallback(streamUrl, resumeSec) {
    stopEngines();
    var vid = el('nf-html5-video');
    if (!vid) return;

    document.documentElement.className = document.documentElement.className.replace(/\bnf-avplay-hw\b/g, '');
    vid.style.display = 'block';
    engine = 'html5';

    var engBadge = el('nf-osd-engine');
    if (engBadge) engBadge.textContent = 'HTML5 HLS';

    var seekApplied = false;

    vid.onloadedmetadata = function () {
      durationMs = (vid.duration || 0) * 1000;
      if (!liveMode && resumeSec > 3 && !seekApplied && vid.duration > resumeSec + 5) {
        seekApplied = true;
        try { vid.currentTime = resumeSec; } catch (e) {}
      }
      updateTimelineUI();
    };

    vid.onplaying = function () {
      isPlaying = true;
      if (liveMode && liveRetryCount > 0) {
        liveRetryCount = 0;
        liveRefreshAttempted = false;
      }
      setBuffering(false);
      updatePlayPauseLabel();
      showOsd(false);
    };

    vid.onpause = function () {
      isPlaying = false;
      updatePlayPauseLabel();
      saveProgress(true);
      showOsd(true);
    };

    vid.onwaiting = function () {
      setBuffering(true, '\u0110ang \u0111\u1ec7m d\u1eef li\u1ec7u video...');
    };

    vid.ontimeupdate = function () {
      currentMs = (vid.currentTime || 0) * 1000;
      if (liveMode && liveRetryCount > 0 && currentMs > 0) {
        liveRetryCount = 0;
        liveRefreshAttempted = false;
      }
      if (vid.duration && !isNaN(vid.duration)) {
        durationMs = vid.duration * 1000;
      }
      updateTimelineUI();
      saveTickCounter++;
      if (saveTickCounter >= 15) {
        saveTickCounter = 0;
        saveProgress();
      }
    };

    vid.onended = function () {
      handleStreamEnded();
    };

    vid.onerror = function () {
      if (liveMode) {
        handleLiveStreamFailure();
        return;
      }
      if (retryAnimeVietSubWithFresh(streamUrl, resumeSec)) return;
      setBuffering(true, 'L\u1ed7i lu\u1ed3ng ph\u00e1t. H\u00e3y b\u1ea5m \u0110\u1ed5i Server kh\u00e1c b\u00ean d\u01b0\u1edbi.', true);
      showOsd(true);
    };

    vid.src = streamUrl;
    try {
      var p = vid.play();
      if (p && p.catch) {
        p.catch(function () {
          isPlaying = false;
          setBuffering(false);
          updatePlayPauseLabel();
          showOsd(true);
        });
      }
    } catch (e) {}
  }

  function startAvplay(streamUrl, resumeSec) {
    if (!window.webapis || !window.webapis.avplay) {
      startHtml5Fallback(streamUrl, resumeSec);
      return;
    }

    var attemptId = ++streamAttemptSeq;
    stopEngines();
    var avObj = el('av-player');
    if (avObj) avObj.style.display = 'block';

    if (document.documentElement.className.indexOf('nf-avplay-hw') === -1) {
      document.documentElement.className += ' nf-avplay-hw';
    }

    var av = window.webapis.avplay;
    var engBadge = el('nf-osd-engine');
    if (engBadge) engBadge.textContent = 'AVPlay HW';

    try {
      av.open(streamUrl);
      av.setDisplayRect(0, 0, 1920, 1080);
      try {
        av.setDisplayMethod('PLAYER_DISPLAY_MODE_FULL_SCREEN');
      } catch (eMethod) {}

      av.setListener({
        onbufferingstart: function () {
          setBuffering(true, '\u0110ang t\u1ea3i lu\u1ed3ng video...');
        },
        onbufferingprogress: function (percent) {
          setBuffering(true, '\u0110ang \u0111\u1ec7m video: ' + percent + '%');
        },
        onbufferingcomplete: function () {
          setBuffering(false);
        },
        oncurrentplaytime: function (ms) {
          currentMs = ms || 0;
          if (liveMode && liveRetryCount > 0 && currentMs > 0) {
            // Playback has recovered and is advancing: give the next incident a fresh 3-retry budget.
            liveRetryCount = 0;
            liveRefreshAttempted = false;
          }
          if (!liveMode) {
            try {
              var d = av.getDuration();
              if (d > 0) durationMs = d;
            } catch (e) {}
          }
          updateTimelineUI();
          saveTickCounter++;
          if (saveTickCounter >= 5) {
            saveTickCounter = 0;
            saveProgress();
          }
        },
        onstreamcompleted: function () {
          handleStreamEnded();
        },
        onerror: function () {
          if (attemptId !== streamAttemptSeq) return;
          if (liveMode) {
            handleLiveStreamFailure();
            return;
          }
          if (retryAnimeVietSubWithFresh(streamUrl, currentMs > 0 ? Math.floor(currentMs / 1000) : resumeSec)) return;
          startHtml5Fallback(streamUrl, Math.floor(currentMs / 1000));
        }
      });

      engine = 'avplay';
      av.prepareAsync(
        function () {
          if (attemptId !== streamAttemptSeq) return;
          try {
            if (!liveMode) {
              durationMs = av.getDuration() || 0;
              if (resumeSec > 3 && durationMs > (resumeSec + 5) * 1000) {
                av.seekTo(resumeSec * 1000);
                currentMs = resumeSec * 1000;
              }
            }
            av.play();
            isPlaying = true;
            setBuffering(false);
            updateTimelineUI();
            updatePlayPauseLabel();
            showOsd(false);
          } catch (ePlay) {
            if (liveMode) {
              handleLiveStreamFailure();
            } else if (!retryAnimeVietSubWithFresh(streamUrl, resumeSec)) {
              startHtml5Fallback(streamUrl, resumeSec);
            }
          }
        },
        function () {
          if (attemptId !== streamAttemptSeq) return;
          if (liveMode) {
            handleLiveStreamFailure();
          } else if (!retryAnimeVietSubWithFresh(streamUrl, resumeSec)) {
            startHtml5Fallback(streamUrl, resumeSec);
          }
        }
      );
    } catch (eOpen) {
      if (attemptId !== streamAttemptSeq) return;
      if (liveMode) {
        handleLiveStreamFailure();
      } else if (!retryAnimeVietSubWithFresh(streamUrl, resumeSec)) {
        startHtml5Fallback(streamUrl, resumeSec);
      }
    }
  }

  function bindVisibilitySuspendRestore() {
    if (visibilityBound || !document.addEventListener) return;
    visibilityBound = true;
    document.addEventListener('visibilitychange', function () {
      if (!active || engine !== 'avplay' || !window.webapis || !window.webapis.avplay) return;
      try {
        if (document.hidden) {
          saveProgress(true);
          if (typeof window.webapis.avplay.suspend === 'function') {
            window.webapis.avplay.suspend();
          }
        } else if (typeof window.webapis.avplay.restore === 'function') {
          window.webapis.avplay.restore();
        }
      } catch (e) {}
    }, false);
  }

  function liveScoreLineText() {
    if (!liveMode) return '';
    var meta = state.liveMeta || {};
    var detail = state.detail || {};
    var minute = null;
    if (typeof meta.minute === 'number' && !isNaN(meta.minute)) minute = meta.minute;
    else if (typeof detail.minute === 'number' && !isNaN(detail.minute)) minute = detail.minute;
    var sc = meta.scoreText ? String(meta.scoreText) : '';
    if (!sc && typeof WGT_SPORTS_PARSER !== 'undefined' && WGT_SPORTS_PARSER.scoreText) {
      sc = WGT_SPORTS_PARSER.scoreText(detail.score);
    }
    if (!sc && detail.score && typeof detail.score.home === 'number' && typeof detail.score.away === 'number') {
      sc = detail.score.home + ' - ' + detail.score.away;
    }
    var parts = [];
    if (minute !== null) parts.push("LIVE " + minute + "'");
    else if (sc) parts.push('LIVE');
    if (sc) parts.push(sc);
    if (meta.round) parts.push(String(meta.round));
    return parts.join(' \u2022 ');
  }

  function updateLiveLine() {
    var line = el('nf-osd-live-line');
    if (!line) return;
    if (!liveMode) {
      line.textContent = '';
      line.style.display = 'none';
      return;
    }
    var txt = liveScoreLineText();
    line.textContent = txt;
    line.style.display = txt ? 'block' : 'none';
  }

  function updateLiveMeta(meta) {
    if (!meta || typeof meta !== 'object') return;
    var cur = state.liveMeta || {};
    for (var k in meta) {
      if (Object.prototype.hasOwnProperty.call(meta, k) && typeof meta[k] !== 'undefined') {
        cur[k] = meta[k];
      }
    }
    state.liveMeta = cur;
    updateLiveLine();
  }

  function applyLiveUi(isLive) {
    var scrub = el('nf-scrubber');
    var timeDur = el('nf-time-dur');
    var nextBtn = el('nf-osd-next');
    var kicker = el('nf-osd-kicker');
    var screen = el('nf-player-screen');
    if (kicker) kicker.textContent = isLive ? 'TR\u1ef0C TI\u1ebeP' : '\u0110ANG PH\u00c1T';
    if (screen) {
      if (isLive) {
        if (screen.className.indexOf('nf-live-mode') === -1) {
          screen.className += ' nf-live-mode';
        }
      } else {
        screen.className = screen.className.replace(/\bnf-live-mode\b/g, '').replace(/\s+/g, ' ');
      }
    }
    if (scrub) scrub.style.display = isLive ? 'none' : '';
    if (timeDur) timeDur.style.display = isLive ? 'none' : '';
    if (nextBtn) nextBtn.style.display = isLive ? 'none' : '';
    var timeCur = el('nf-time-cur');
    if (timeCur && isLive) timeCur.textContent = 'LIVE';
    var errRetry = el('nf-err-retry');
    var errSwitch = el('nf-err-switch-srv');
    if (errRetry) {
      errRetry.textContent = 'Th\u1eed l\u1ea1i';
      errRetry.style.display = isLive ? '' : 'none';
    }
    if (errSwitch) {
      errSwitch.textContent = isLive ? '\u0110\u1ed5i BLV' : '\u0110\u1ed5i Server kh\u00e1c';
    }
    updateLiveLine();
  }

  function clearLiveRetryTimer() {
    if (liveRetryTimer) {
      clearTimeout(liveRetryTimer);
      liveRetryTimer = null;
    }
  }

  function showLiveFailure() {
    clearLiveRetryTimer();
    setBuffering(true, 'Kh\u00f4ng th\u1ec3 ph\u00e1t lu\u1ed3ng tr\u1ef1c ti\u1ebfp', true);
    showOsd(true);
    if (state.onFocusRequest) {
      state.onFocusRequest('#nf-err-retry, #nf-err-switch-srv');
    }
  }

  function currentLiveUrl() {
    var srv = state.detail && state.detail.servers && state.detail.servers[state.serverIdx];
    var ep = srv && srv.episodes && srv.episodes[state.epIndex];
    return ep && ep.m3u8 ? String(ep.m3u8) : '';
  }

  function scheduleLiveRetry(count) {
    var delay = count === 1 ? 1500 : 3000;
    setBuffering(true, 'M\u1ea5t t\u00edn hi\u1ec7u \u2014 \u0111ang k\u1ebft n\u1ed1i l\u1ea1i (' + count + '/3)...');
    showOsd(true);
    liveRetryTimer = setTimeout(function () {
      liveRetryTimer = null;
      if (!active || !liveMode) return;
      var url = currentLiveUrl();
      if (!url) {
        showLiveFailure();
        return;
      }
      startAvplay(url, 0);
    }, delay);
  }

  function handleLiveStreamFailure() {
    if (!liveMode || !active) return;
    clearLiveRetryTimer();
    stopEngines();
    if (liveRetryCount >= 3) {
      showLiveFailure();
      return;
    }
    var nextCount = liveRetryCount + 1;
    var meta = state.liveMeta || {};
    // Before retry #2, call the host refresh hook once per incident to fetch a fresh stream URL.
    if (nextCount === 2 && !liveRefreshAttempted && typeof meta.onRefreshStream === 'function') {
      liveRefreshAttempted = true;
      liveRetryCount = nextCount;
      var curUrl = currentLiveUrl();
      if (!curUrl) {
        scheduleLiveRetry(nextCount);
        return;
      }
      var incident = ++liveIncidentSeq;
      var settled = false;
      setBuffering(true, '\u0110ang l\u00e0m m\u1edbi lu\u1ed3ng tr\u1ef1c ti\u1ebfp...');
      showOsd(true);
      try {
        meta.onRefreshStream(curUrl, function (fresh) {
          if (settled) return;
          settled = true;
          if (!active || !liveMode || incident !== liveIncidentSeq) return;
          var newUrl = '';
          if (typeof fresh === 'string') newUrl = fresh;
          else if (fresh && fresh.url) newUrl = String(fresh.url);
          if (newUrl && newUrl !== curUrl && /^https?:\/\//i.test(newUrl)) {
            var srv = state.detail && state.detail.servers && state.detail.servers[state.serverIdx];
            if (srv && srv.episodes && srv.episodes[state.epIndex]) {
              srv.episodes[state.epIndex].m3u8 = newUrl;
            }
            startAvplay(newUrl, 0);
            return;
          }
          scheduleLiveRetry(nextCount);
        });
      } catch (eRefresh) {
        if (!settled) {
          settled = true;
          scheduleLiveRetry(nextCount);
        }
      }
      return;
    }
    liveRetryCount = nextCount;
    scheduleLiveRetry(nextCount);
  }

  function playEpisode(serverIdx, epIndex, resumeSec) {
    if (!state.detail || !state.detail.servers || !state.detail.servers.length) return;
    var sIdx = Math.max(0, Math.min(serverIdx, state.detail.servers.length - 1));
    var srv = state.detail.servers[sIdx];
    if (!srv || !srv.episodes || !srv.episodes.length) return;

    var eIdx = Math.max(0, Math.min(epIndex, srv.episodes.length - 1));
    var ep = srv.episodes[eIdx];
    if (!ep) return;

    var isLiveEp = (state.detail.live === true) || (ep.live === true);
    liveMode = isLiveEp;
    clearLiveRetryTimer();
    liveRetryCount = 0;
    liveRefreshAttempted = false;
    liveIncidentSeq++;
    streamFreshRetried = false;
    if (liveMode) resumeSec = 0;

    state.serverIdx = sIdx;
    state.epIndex = eIdx;
    currentMs = 0;
    durationMs = 0;
    watchedMarkedForEp = false;
    nextPromptDismissed = false;
    hideNextPrompt(false);

    // Reset Skip Intro flags for new episode (do not show if resuming past 03:30)
    introPromptShown = false;
    introSkippedOrPassed = (!liveMode && (resumeSec || 0) > 210);
    hideSkipIntro();
    closeDrawer();

    var titleEl = el('nf-osd-title');
    var subEl = el('nf-osd-sub');
    var srvLabel = el('nf-osd-server-label');
    if (titleEl) titleEl.textContent = state.detail.title;
    if (subEl) {
      subEl.textContent = liveMode
        ? (srv.name + ' \u2022 TR\u1ef0C TI\u1ebeP')
        : (ep.name + ' \u2022 ' + (state.detail.lang || 'Vietsub'));
    }
    if (srvLabel) srvLabel.textContent = liveMode ? srv.name : ('Server: ' + srv.name);

    applyLiveUi(liveMode);
    updateTimelineUI();
    setBuffering(true, '\u0110ang m\u1edf ' + (liveMode ? 'tr\u1ef1c ti\u1ebfp' : ep.name) + '...');
    showOsd(true);

    var streamUrl = ep.m3u8 || '';
    if (!liveMode) saveProgress(true);

    if (streamUrl) {
      startAvplay(streamUrl, resumeSec || 0);
    } else if (ep.embed) {
      stopEngines();
      setBuffering(true, 'T\u1eadp n\u00e0y ch\u1ec9 c\u00f3 link nh\u00fang (kh\u00f4ng h\u1ed7 tr\u1ee3 HLS tr\u1ef1c ti\u1ebfp tr\u00ean TV). H\u00e3y b\u1ea5m \u0110\u1ed5i Server kh\u00e1c.', true);
      showOsd(true);
    } else {
      stopEngines();
      setBuffering(true, 'T\u1eadp n\u00e0y ch\u01b0a c\u00f3 ngu\u1ed3n ph\u00e1t. H\u00e3y b\u1ea5m \u0110\u1ed5i Server kh\u00e1c.', true);
      showOsd(true);
    }
  }

  function open(detail, serverIdx, epIndex, resumeSec, callbacks) {
    state.detail = detail;
    state.onClose = callbacks && callbacks.onClose ? callbacks.onClose : null;
    state.onFocusRequest = callbacks && callbacks.onFocusRequest ? callbacks.onFocusRequest : null;
    if (callbacks && callbacks.liveMeta && typeof callbacks.liveMeta === 'object') {
      state.liveMeta = callbacks.liveMeta;
    } else if (detail && detail.liveMeta && typeof detail.liveMeta === 'object') {
      state.liveMeta = detail.liveMeta;
    } else {
      state.liveMeta = null;
    }

    active = true;
    var screen = el('nf-player-screen');
    if (screen) screen.style.display = 'block';
    if (document.documentElement.className.indexOf('nf-playing') === -1) {
      document.documentElement.className += ' nf-playing';
    }

    playEpisode(serverIdx || 0, epIndex || 0, resumeSec || 0);
    if (state.onFocusRequest) {
      state.onFocusRequest(liveMode ? '#nf-osd-playpause, #nf-osd-back' : '#nf-scrubber');
    }
  }

  function close() {
    saveProgress(true);
    stopEngines();
    closeDrawer();
    hideSkipIntro();
    hideNextPrompt(false);
    if (osdTimer) clearTimeout(osdTimer);
    if (seekBadgeTimer) clearTimeout(seekBadgeTimer);
    clearLiveRetryTimer();
    liveRetryCount = 0;
    liveRefreshAttempted = false;
    liveIncidentSeq++;
    streamFreshRetried = false;
    streamAttemptSeq++;
    liveMode = false;
    state.liveMeta = null;
    updateLiveLine();

    active = false;
    var screen = el('nf-player-screen');
    if (screen) screen.style.display = 'none';
    document.documentElement.className = document.documentElement.className
      .replace(/\bnf-playing\b/g, '')
      .replace(/\bnf-avplay-hw\b/g, '')
      .replace(/\s+/g, ' ');

    if (state.onClose) {
      state.onClose();
    }
  }

  function togglePlayPause() {
    if (!active) return;
    if (engine === 'avplay' && window.webapis && window.webapis.avplay) {
      try {
        var st = window.webapis.avplay.getState();
        if (st === 'PLAYING') {
          window.webapis.avplay.pause();
          isPlaying = false;
          saveProgress(true);
          showOsd(true);
        } else {
          window.webapis.avplay.play();
          isPlaying = true;
          showOsd(false);
        }
        updatePlayPauseLabel();
      } catch (e) {}
      return;
    }

    var vid = el('nf-html5-video');
    if (vid && engine === 'html5') {
      if (vid.paused) {
        vid.play();
      } else {
        vid.pause();
      }
    }
  }

  function setPlayState(playWanted) {
    if (!active) return;
    if (playWanted && !isPlaying) togglePlayPause();
    if (!playWanted && isPlaying) togglePlayPause();
  }

  function seekBy(deltaSec) {
    if (!active || liveMode) return;
    var targetMs = Math.max(0, currentMs + deltaSec * 1000);
    if (durationMs > 0 && targetMs > durationMs - 1000) {
      targetMs = Math.max(0, durationMs - 1000);
    }

    // If user manually seeks past the intro window (00:15-03:30), never pop Skip Intro later
    if (targetMs >= 210000 || (deltaSec > 0 && currentMs < 15000 && targetMs > 15000)) {
      introSkippedOrPassed = true;
      if (introVisible) hideSkipIntro();
    }

    var sign = deltaSec > 0 ? '+' : '';
    showSeekBadge(sign + deltaSec + 's \u2022 ' + formatTime(targetMs / 1000));
    showOsd(false);

    if (engine === 'avplay' && window.webapis && window.webapis.avplay) {
      try {
        window.webapis.avplay.seekTo(Math.round(targetMs));
        currentMs = targetMs;
        updateTimelineUI();
      } catch (e) {}
      return;
    }

    var vid = el('nf-html5-video');
    if (vid && engine === 'html5') {
      try {
        vid.currentTime = targetMs / 1000;
        currentMs = targetMs;
        updateTimelineUI();
      } catch (e) {}
    }
  }

  // Accelerated seek: ±10s normally, ±30s on consecutive presses within 600ms
  function seekStep(direction) {
    if (liveMode) return 0;
    var dir = direction < 0 ? -1 : 1;
    var now = Date.now();
    var step = (lastSeekDir === dir && (now - lastSeekTime) < 600) ? 30 : 10;
    lastSeekDir = dir;
    lastSeekTime = now;
    seekBy(dir * step);
    return dir * step;
  }

  function getAdjacentEpisode(delta) {
    if (!state.detail || !state.detail.servers) return null;
    var srv = state.detail.servers[state.serverIdx];
    if (!srv || !srv.episodes) return null;
    var nextIdx = state.epIndex + delta;
    if (nextIdx >= 0 && nextIdx < srv.episodes.length) {
      return srv.episodes[nextIdx];
    }
    return null;
  }

  function stepEpisode(delta) {
    if (liveMode) return false;
    var target = getAdjacentEpisode(delta);
    if (!target) return false;
    playEpisode(state.serverIdx, target.index, 0);
    return true;
  }

  function openDrawer() {
    if (!state.detail || !state.detail.servers) return;
    drawerOpen = true;
    hideSkipIntro();
    showOsd(true);

    var drawer = el('nf-ep-drawer');
    var srvBox = el('nf-drawer-servers');
    var tabsBox = el('nf-drawer-tabs');
    var gridBox = el('nf-drawer-grid');
    if (!drawer || !srvBox || !gridBox) return;

    var drawerTitle = el('nf-drawer-title');
    if (drawerTitle) drawerTitle.textContent = liveMode ? 'Ch\u1ecdn BLV' : 'Ch\u1ecdn t\u1eadp & Server';

    srvBox.innerHTML = '';
    for (var s = 0; s < state.detail.servers.length; s++) {
      (function (sIdx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nf-osd-btn nf-focusable' + (sIdx === state.serverIdx ? ' nf-btn-active' : '');
        btn.textContent = state.detail.servers[sIdx].name;
        btn.addEventListener('click', function () {
          if (liveMode) {
            playEpisode(sIdx, 0, 0);
          } else {
            playEpisode(sIdx, state.epIndex, Math.floor(currentMs / 1000));
          }
        });
        srvBox.appendChild(btn);
      })(s);
    }

    if (liveMode) {
      if (tabsBox) tabsBox.style.display = 'none';
      gridBox.innerHTML = '';
      gridBox.style.display = 'none';
      drawer.style.display = 'block';
      if (state.onFocusRequest) {
        state.onFocusRequest('#nf-drawer-servers .nf-btn-active, #nf-drawer-servers .nf-focusable');
      }
      return;
    }
    gridBox.style.display = '';

    var curSrv = state.detail.servers[state.serverIdx];
    var eps = curSrv ? curSrv.episodes : [];
    var CHUNK = 24;
    var numTabs = Math.max(1, Math.ceil(eps.length / CHUNK));
    var curTab = Math.min(Math.floor(state.epIndex / CHUNK), numTabs - 1);
    var tabBtns = [];

    function renderDrawerChunk(tIdx) {
      curTab = tIdx;
      for (var tb = 0; tb < tabBtns.length; tb++) {
        var activeCls = tb === curTab ? ' nf-btn-active' : '';
        tabBtns[tb].className = 'nf-range-tab nf-focusable' + activeCls;
      }
      gridBox.innerHTML = '';
      var start = curTab * CHUNK;
      var end = Math.min(eps.length, start + CHUNK);
      for (var e = start; e < end; e++) {
        (function (ep) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'nf-drawer-ep nf-focusable' + (ep.index === state.epIndex ? ' nf-btn-active' : '');
          btn.textContent = ep.name;
          btn.addEventListener('click', function () {
            playEpisode(state.serverIdx, ep.index, 0);
          });
          gridBox.appendChild(btn);
        })(eps[e]);
      }
    }

    if (tabsBox) {
      tabsBox.innerHTML = '';
      if (eps.length > CHUNK) {
        tabsBox.style.display = 'flex';
        for (var t = 0; t < numTabs; t++) {
          (function (tIdx) {
            var fromNum = tIdx * CHUNK + 1;
            var toNum = Math.min(eps.length, (tIdx + 1) * CHUNK);
            var tBtn = document.createElement('button');
            tBtn.type = 'button';
            tBtn.className = 'nf-range-tab nf-focusable' + (tIdx === curTab ? ' nf-btn-active' : '');
            tBtn.textContent = fromNum + '\u2013' + toNum;
            tBtn.addEventListener('click', function () {
              renderDrawerChunk(tIdx);
            });
            tabBtns.push(tBtn);
            tabsBox.appendChild(tBtn);
          })(t);
        }
      } else {
        tabsBox.style.display = 'none';
      }
    }

    renderDrawerChunk(curTab);
    drawer.style.display = 'block';
    if (state.onFocusRequest) {
      state.onFocusRequest('#nf-drawer-grid .nf-btn-active, #nf-drawer-grid .nf-focusable');
    }
  }

  function closeDrawer() {
    drawerOpen = false;
    var drawer = el('nf-ep-drawer');
    if (drawer) drawer.style.display = 'none';
    if (active && state.onFocusRequest) {
      state.onFocusRequest('#nf-osd-episodes');
    }
  }

  function cycleServer() {
    if (!state.detail || !state.detail.servers || state.detail.servers.length <= 1) {
      openDrawer();
      return;
    }
    var nextSrv = (state.serverIdx + 1) % state.detail.servers.length;
    if (liveMode) {
      playEpisode(nextSrv, 0, 0);
    } else {
      playEpisode(nextSrv, state.epIndex, Math.floor(currentMs / 1000));
    }
  }

  function bindControls() {
    bindVisibilitySuspendRestore();
    if (!resizeBound && window.addEventListener) {
      resizeBound = true;
      window.addEventListener('resize', function () {
        if (active) {
          measureScrubberTrack();
          updateTimelineUI();
        }
      }, false);
    }

    var bBack = el('nf-osd-back');
    if (bBack) bBack.addEventListener('click', close);

    var bScrub = el('nf-scrubber');
    if (bScrub) bScrub.addEventListener('click', togglePlayPause);

    var bPP = el('nf-osd-playpause');
    if (bPP) bPP.addEventListener('click', togglePlayPause);

    var bRw = el('nf-osd-rw');
    if (bRw) bRw.addEventListener('click', function () { seekStep(-1); });

    var bFf = el('nf-osd-ff');
    if (bFf) bFf.addEventListener('click', function () { seekStep(1); });

    var bSkipFloat = el('nf-skip-intro-float');
    if (bSkipFloat) bSkipFloat.addEventListener('click', triggerSkipIntro);

    var bNext = el('nf-osd-next');
    if (bNext) bNext.addEventListener('click', function () { stepEpisode(1); });

    var bEps = el('nf-osd-episodes');
    if (bEps) bEps.addEventListener('click', openDrawer);

    var bSrv = el('nf-osd-server');
    if (bSrv) bSrv.addEventListener('click', cycleServer);

    var bDrawerClose = el('nf-drawer-close');
    if (bDrawerClose) bDrawerClose.addEventListener('click', closeDrawer);

    var bPlayNextNow = el('nf-btn-play-next-now');
    if (bPlayNextNow) bPlayNextNow.addEventListener('click', function () { stepEpisode(1); });

    var bCancelNext = el('nf-btn-cancel-next');
    if (bCancelNext) bCancelNext.addEventListener('click', dismissNextPrompt);

    var bErrRetry = el('nf-err-retry');
    if (bErrRetry) {
      bErrRetry.addEventListener('click', function () {
        if (liveMode) {
          clearLiveRetryTimer();
          liveRetryCount = 0;
          liveRefreshAttempted = false;
          liveIncidentSeq++;
          playEpisode(state.serverIdx, state.epIndex, 0);
        } else {
          playEpisode(state.serverIdx, state.epIndex, Math.floor(currentMs / 1000));
        }
      });
    }

    var bErrSwitch = el('nf-err-switch-srv');
    if (bErrSwitch) bErrSwitch.addEventListener('click', cycleServer);

    var bErrBack = el('nf-err-back');
    if (bErrBack) bErrBack.addEventListener('click', close);
  }

  return {
    bindControls: bindControls,
    open: open,
    close: close,
    isActive: function () { return active; },
    isLive: function () { return !!liveMode; },
    isDrawerOpen: function () { return drawerOpen; },
    closeDrawer: closeDrawer,
    isOsdVisible: function () { return osdVisible; },
    showOsd: showOsd,
    isSkipIntroVisible: function () { return introVisible; },
    triggerSkipIntro: triggerSkipIntro,
    isNextCardOpen: function () { return nextCardOpen; },
    dismissNextPrompt: dismissNextPrompt,
    togglePlayPause: togglePlayPause,
    setPlayState: setPlayState,
    seekBy: seekBy,
    seekStep: seekStep,
    stepEpisode: stepEpisode,
    updateLiveMeta: updateLiveMeta,
    getHistory: getHistory,
    getSavedProgress: getSavedProgress,
    clearHistory: clearHistory
  };
})();
