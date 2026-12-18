/*
 * AnimeTV v2.3.0 - Shared ES5 Utilities (Chromium 47/56 Safe)
 */

var WGT_UTILS = (function () {
  var NAMED_ENTITIES = {
    nbsp: ' ',
    amp: '&',
    quot: '"',
    apos: "'",
    lt: '<',
    gt: '>',
    ndash: '\u2013',
    mdash: '\u2014',
    hellip: '\u2026',
    lsquo: '\u2018',
    rsquo: '\u2019',
    ldquo: '\u201c',
    rdquo: '\u201d',
    copy: '\u00a9',
    reg: '\u00ae',
    bull: '\u2022',
    middot: '\u00b7'
  };

  function isArray(v) {
    return Object.prototype.toString.call(v) === '[object Array]';
  }

  function trim(s) {
    return String(s === null || typeof s === 'undefined' ? '' : s)
      .replace(/^\s+|\s+$/g, '');
  }

  function collapseSpace(s) {
    return trim(s).replace(/\s+/g, ' ');
  }

  function cleanMeta(val) {
    var s = trim(val);
    if (!s || s === 'undefined' || s === 'null') return '';
    return s;
  }

  function clamp(num, min, max) {
    var n = typeof num === 'number' && !isNaN(num) ? num : min;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function decodeHtmlEntities(str) {
    var s = String(str === null || typeof str === 'undefined' ? '' : str);
    return s
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, hex) {
        var code = parseInt(hex, 16);
        if (isNaN(code) || code <= 0 || code > 0xFFFF) return '';
        return String.fromCharCode(code);
      })
      .replace(/&#(\d+);/g, function (_, dec) {
        var code = parseInt(dec, 10);
        if (isNaN(code) || code <= 0 || code > 0xFFFF) return '';
        return String.fromCharCode(code);
      })
      .replace(/&([a-zA-Z]+);/g, function (match, name) {
        var key = String(name).toLowerCase();
        return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, key)
          ? NAMED_ENTITIES[key]
          : match;
      });
  }

  function stripDiacritics(str) {
    var s = String(str === null || typeof str === 'undefined' ? '' : str);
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

  function hasClass(el, cls) {
    if (!el || !cls) return false;
    var padded = ' ' + String(el.className || '') + ' ';
    return padded.indexOf(' ' + cls + ' ') !== -1;
  }

  function addClass(el, cls) {
    if (!el || !cls || hasClass(el, cls)) return;
    var cur = collapseSpace(el.className || '');
    el.className = cur ? (cur + ' ' + cls) : cls;
  }

  function removeClass(el, cls) {
    if (!el || !cls) return;
    var parts = String(el.className || '').split(/\s+/);
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      if (parts[i] && parts[i] !== cls) {
        out.push(parts[i]);
      }
    }
    el.className = out.join(' ');
  }

  function toggleClass(el, cls, active) {
    if (active) addClass(el, cls);
    else removeClass(el, cls);
  }

  function setTransform(el, value) {
    if (!el || !el.style) return;
    el.style.webkitTransform = value;
    el.style.transform = value;
  }

  function formatTime(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    var mm = (m < 10 ? '0' : '') + m;
    var ss = (r < 10 ? '0' : '') + r;
    if (h > 0) return h + ':' + mm + ':' + ss;
    return mm + ':' + ss;
  }

  function formatClock(dateObj) {
    var d = dateObj || new Date();
    var hh = d.getHours();
    var mm = d.getMinutes();
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  function formatDurationLabel(posSec, durSec) {
    var m = Math.floor((posSec || 0) / 60);
    var d = Math.floor((durSec || 0) / 60);
    if (d > 0) return m + ' / ' + d + ' ph\u00fat';
    return '\u0110\u00e3 xem ' + m + ' ph\u00fat';
  }

  function itemKey(providerId, slug) {
    return String(providerId || '') + '|' + String(slug || '');
  }

  function compareAscii(a, b) {
    var sa = String(a || '');
    var sb = String(b || '');
    if (sa < sb) return -1;
    if (sa > sb) return 1;
    return 0;
  }

  return {
    isArray: isArray,
    trim: trim,
    collapseSpace: collapseSpace,
    cleanMeta: cleanMeta,
    clamp: clamp,
    decodeHtmlEntities: decodeHtmlEntities,
    stripDiacritics: stripDiacritics,
    hasClass: hasClass,
    addClass: addClass,
    removeClass: removeClass,
    toggleClass: toggleClass,
    setTransform: setTransform,
    formatTime: formatTime,
    formatClock: formatClock,
    formatDurationLabel: formatDurationLabel,
    itemKey: itemKey,
    compareAscii: compareAscii
  };
})();
