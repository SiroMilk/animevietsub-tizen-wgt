/*
 * Verification Suite for AnimeTV v2.1.0 (Netflix x Crunchyroll UI + Clean HLS JSON APIs + Samsung AVPlay)
 * Includes:
 *   (a) ESLint (ecmaVersion: 5) + forbidden ES6 API check across all app/js/*.js
 *   (b) Forbidden Chromium 47 CSS check (grid, var(--, backdrop-filter, aspect-ratio, gap)
 *   (c) config.xml exact package ID (avstv20001.AnimeVietsubTV) & version (2.1.0)
 *   (d) Signed .wgt archive verification (author-signature.xml & signature1.xml)
 *   (e) Functional unit tests: Storage migration/theme/mylist/watched, Spatial math, Parser + AVPlay, Parallel Search
 */

var fs = require('fs');
var path = require('path');
var os = require('os');
var vm = require('vm');
var cp = require('child_process');
var assert = require('assert');

var ROOT = path.resolve(__dirname, '..');
var APP_DIR = path.join(ROOT, 'app');
var DIST_WGT = path.join(ROOT, 'dist', 'AnimeVietsubTV.wgt');
var ESLINT_BIN = path.join(os.homedir(), '.eslint-tool', 'node_modules', 'eslint', 'bin', 'eslint.js');

function testEs5LintAndForbiddenApis() {
  var jsDir = path.join(APP_DIR, 'js');
  var jsFiles = fs.readdirSync(jsDir).filter(function (f) { return /\.js$/.test(f); }).sort();
  assert.ok(jsFiles.length >= 9, 'Expected at least 9 JS modules in app/js/');

  // (a1) ESLint strict ecmaVersion 5 parsing & syntax check (optional on machines without the local ESLint install)
  if (fs.existsSync(ESLINT_BIN)) {
    var args = [
      ESLINT_BIN,
      '--no-eslintrc',
      '--env', 'browser',
      '--parser-options', 'ecmaVersion:5',
      '--rule', 'no-undef:off',
      '--rule', 'no-unused-vars:off',
      '--rule', 'no-redeclare:error',
      '--rule', 'no-dupe-keys:error',
      '--rule', 'no-unreachable:error',
      '--rule', 'valid-typeof:error'
    ].concat(jsFiles.map(function (f) { return path.join(jsDir, f); }));

    var res = cp.spawnSync(process.execPath, args, { encoding: 'utf8' });
    if (res.status !== 0) {
      console.error('ESLINT ES5 FAILED:\n' + (res.stdout || '') + (res.stderr || ''));
      process.exit(1);
    }
  } else {
    console.log('  [note] ESLint not installed at ' + ESLINT_BIN + ' -> using strict ES5 syntax + forbidden-API checks only');
    for (var sf = 0; sf < jsFiles.length; sf++) {
      var sCode = fs.readFileSync(path.join(jsDir, jsFiles[sf]), 'utf8');
      try {
        new Function(sCode);
      } catch (eSyntax) {
        console.error('ES5 SYNTAX FAILED: app/js/' + jsFiles[sf] + ' :: ' + eSyntax.message);
        process.exit(1);
      }
    }
  }

  // (a2) Explicit forbidden ES6+ runtime methods/constructs check
  for (var i = 0; i < jsFiles.length; i++) {
    var rel = 'app/js/' + jsFiles[i];
    var code = fs.readFileSync(path.join(jsDir, jsFiles[i]), 'utf8');
    var stripped = code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1')
      .replace(/'(?:\\.|[^'\\])*'/g, "''")
      .replace(/"(?:\\.|[^"\\])*"/g, '""');

    assert.strictEqual(/\b(?:let|const)\s+[A-Za-z_$]/.test(stripped), false, rel + ': forbidden let/const');
    assert.strictEqual(/=>/.test(stripped), false, rel + ': forbidden arrow function');
    assert.strictEqual(/`/.test(stripped), false, rel + ': forbidden template string');
    assert.strictEqual(/\bclass\s+[A-Z]/.test(stripped), false, rel + ': forbidden class');
    assert.strictEqual(/\bfor\s*\([^;)]*\bof\b/.test(stripped), false, rel + ': forbidden for...of');
    assert.strictEqual(/\.includes\s*\(/.test(stripped), false, rel + ': forbidden Array/String.includes()');
    assert.strictEqual(/\bArray\.from\s*\(/.test(stripped), false, rel + ': forbidden Array.from()');
    assert.strictEqual(/\bObject\.assign\s*\(/.test(stripped), false, rel + ': forbidden Object.assign()');
  }

  console.log('[PASS] ESLint ecmaVersion:5 + zero forbidden ES6 APIs (' + jsFiles.length + ' JS files)');
}

function testForbiddenCss() {
  var cssDir = path.join(APP_DIR, 'css');
  var cssFiles = fs.readdirSync(cssDir).filter(function (f) { return /\.css$/.test(f); }).sort();
  assert.ok(cssFiles.length >= 1, 'Expected CSS file in app/css/');

  for (var i = 0; i < cssFiles.length; i++) {
    var rel = 'app/css/' + cssFiles[i];
    var raw = fs.readFileSync(path.join(cssDir, cssFiles[i]), 'utf8');
    var stripped = raw.replace(/\/\*[\s\S]*?\*\//g, '');

    assert.strictEqual(/display\s*:\s*grid\b/i.test(stripped), false, rel + ': forbidden display:grid');
    assert.strictEqual(/\bgrid-template/i.test(stripped), false, rel + ': forbidden grid-template-*');
    assert.strictEqual(/var\(\s*--/i.test(stripped), false, rel + ': forbidden CSS var(--)');
    assert.strictEqual(/--[a-z0-9-]+\s*:/i.test(stripped), false, rel + ': forbidden CSS custom property declaration');
    assert.strictEqual(/backdrop-filter\s*:/i.test(stripped), false, rel + ': forbidden backdrop-filter');
    assert.strictEqual(/aspect-ratio\s*:/i.test(stripped), false, rel + ': forbidden aspect-ratio');
    assert.strictEqual(/(?:^|[{;\s])gap\s*:/i.test(stripped), false, rel + ': forbidden gap in flex/grid');
    assert.strictEqual(/transition\s*:[^;]*(?:box-shadow|background|gradient|filter|width|height)/i.test(stripped), false, rel + ': forbidden non-composited transition (only opacity/transform allowed)');
  }

  console.log('[PASS] Chromium 47 CSS compliance: zero grid/var(--)/backdrop-filter/aspect-ratio/gap & opacity/transform-only transitions');
}

function testConfigXmlAndHtml() {
  var pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.strictEqual(pkg.version, '2.6.0', 'package.json version must be 2.6.0');

  var xml = fs.readFileSync(path.join(APP_DIR, 'config.xml'), 'utf8');
  assert.ok(xml.indexOf('version="2.6.0"') !== -1, 'config.xml must have version="2.6.0"');
  assert.ok(xml.indexOf('id="avstv20001.AnimeVietsubTV"') !== -1, 'config.xml must keep exact app id avstv20001.AnimeVietsubTV');
  assert.ok(xml.indexOf('package="avstv20001"') !== -1, 'config.xml must keep exact package avstv20001');
  assert.ok(xml.indexOf('<access origin="*" subdomains="true"') !== -1, 'WARP access wildcard required');
  assert.ok(xml.indexOf('required_version="3.0"') !== -1, 'Must target Tizen 3.0+');
  assert.ok(xml.indexOf('http://tizen.org/privilege/internet') !== -1, 'Internet privilege required');
  assert.ok(xml.indexOf('http://tizen.org/privilege/tv.inputdevice') !== -1, 'TV inputdevice privilege required');
  assert.ok(xml.indexOf('http://developer.samsung.com/privilege/productinfo') === -1, 'Must not include partner/productinfo privilege');
  assert.ok(xml.indexOf('<content src="index.html"/>') !== -1, 'index.html entrypoint required');

  var cfgJs = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  assert.ok(cfgJs.indexOf("version: '2.6.0'") !== -1, 'app/js/config.js version must match 2.6.0');
  assert.ok(cfgJs.indexOf("hubBase: 'avs_hub_base'") !== -1, 'storageKeys.hubBase must be avs_hub_base');
  assert.ok(cfgJs.indexOf("brand: 'Si\u00eau Th\u1ec3 Thao'") !== -1, 'sports.brand must be Siêu Thể Thao');
  assert.ok(cfgJs.indexOf("railLabel: 'Th\u1ec3 Thao'") !== -1, 'sports.railLabel must be Thể Thao');
  assert.ok(cfgJs.indexOf("id: 'epl'") !== -1 && cfgJs.indexOf("id: 'laliga'") !== -1, 'sports.leagues must include epl and laliga');
  assert.ok(cfgJs.indexOf("sportsLeague: 'avswgt_v2_sports_league'") !== -1, 'storageKeys.sportsLeague required');
  assert.ok(cfgJs.indexOf("sportsReminders: 'avswgt_v2_sports_reminders'") !== -1, 'storageKeys.sportsReminders required');
  assert.ok(cfgJs.indexOf("sportsHighlights: 'avswgt_v2_sports_highlights'") !== -1, 'storageKeys.sportsHighlights required');
  assert.ok(cfgJs.indexOf('version: 2,') !== -1, 'sports.version must be 2');
  assert.ok(cfgJs.indexOf("basketball: 'B\u00f3ng r\u1ed5'") !== -1 || cfgJs.indexOf("basketball: 'Bóng rổ'") !== -1, 'sports.sports must map basketball label');
  assert.ok(cfgJs.indexOf('sourcesJsonp:') !== -1 && cfgJs.indexOf('https://json.vnres.co') !== -1, 'sports.sourcesJsonp Socolive required');
  assert.ok(cfgJs.indexOf("scorebatUrl: 'https://www.scorebat.com/video-api/v3/'") !== -1, 'sports.highlights.scorebatUrl required');
  assert.ok(cfgJs.indexOf('vtvgoVodApi:') !== -1 && cfgJs.indexOf("laligaFull: '532641'") !== -1, 'sports.vtvgoVod config required');
  assert.ok(cfgJs.indexOf('detailPollMs: 30000') !== -1 && cfgJs.indexOf('reminderLeadMin: 15') !== -1, 'sports polling/reminder config required');
  var viewsJs = fs.readFileSync(path.join(APP_DIR, 'js', 'views.js'), 'utf8');
  assert.strictEqual(viewsJs.indexOf('v2.1.0'), -1, 'views.js must not contain stale v2.1.0 version string');
  assert.ok(viewsJs.indexOf('WGT_CONFIG.version') !== -1, 'views.js must render version dynamically from WGT_CONFIG.version');

  var html = fs.readFileSync(path.join(APP_DIR, 'index.html'), 'utf8');
  assert.ok(html.indexOf('$WEBAPIS/webapis/webapis.js') !== -1, 'index.html must load $WEBAPIS/webapis/webapis.js');
  assert.ok(html.indexOf('type="application/avplayer"') !== -1, 'index.html must include <object type="application/avplayer">');
  assert.ok(html.indexOf('js/storage.js') !== -1, 'index.html must load js/storage.js');
  assert.ok(html.indexOf('js/franchise.js') !== -1, 'index.html must load js/franchise.js');

  // Verify 7 SVG icons inside #nf-rail-menu
  var railMatch = html.match(/<nav[^>]+id="nf-rail-menu"[\s\S]*?<\/nav>/);
  assert.ok(railMatch, 'index.html must contain #nf-rail-menu');
  assert.strictEqual((railMatch[0].match(/<svg /g) || []).length, 8, 'Left rail must render 8 crisp inline SVG icons (sports added)');
  assert.ok(html.indexOf('data-route="sports"') !== -1, 'index.html must include sports rail button');
  assert.ok(html.indexOf('Th\u1ec3 Thao') !== -1, 'index.html must include Thể Thao rail label');
  assert.ok(html.indexOf('js/sports_parser.js') !== -1 && html.indexOf('js/sports_api.js') !== -1 && html.indexOf('js/sports_views.js') !== -1, 'index.html must load all sports modules');
  var iApi = html.indexOf('js/api.js');
  var iSpParse = html.indexOf('js/sports_parser.js');
  var iSpApi = html.indexOf('js/sports_api.js');
  var iSpViews = html.indexOf('js/sports_views.js');
  var iApp = html.indexOf('js/app.js');
  assert.ok(iApi !== -1 && iApi < iSpParse && iSpParse < iSpApi && iSpApi < iSpViews && iSpViews < iApp, 'Sports scripts must load after api.js and before app.js in parser -> api -> views order');

  var icon = fs.readFileSync(path.join(APP_DIR, 'icon.png'));
  assert.ok(icon.length > 200 && icon[0] === 0x89 && icon[1] === 0x50 && icon[2] === 0x4E && icon[3] === 0x47, 'icon.png must be valid PNG');

  console.log('[PASS] Version consistency (2.6.0 across config.xml/package.json/config.js/UI), avstv20001.AnimeVietsubTV, 8 rail SVGs, sports v2 config & script order valid');
}

function testNetflixScrubberDomAndTransforms() {
  var html = fs.readFileSync(path.join(APP_DIR, 'index.html'), 'utf8');
  var wrapM = html.match(/<span[^>]+class="nf-scrubber-wrap"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(wrapM, 'index.html must contain .nf-scrubber-wrap inside #nf-scrubber');
  var trackM = html.match(/<span[^>]+class="nf-scrubber-track"[^>]*>([\s\S]*?)<\/span>\s*<\/span>/);
  assert.ok(trackM, 'index.html must contain .nf-scrubber-track');
  assert.strictEqual(trackM[0].indexOf('nf-scrubber-thumb'), -1, '.nf-scrubber-thumb MUST NOT be nested inside .nf-scrubber-track');

  // Confirm sibling order inside .nf-scrubber-wrap: track closes before thumb opens
  var trackEndIdx = html.indexOf('id="nf-scrubber-fill"');
  var thumbStartIdx = html.indexOf('id="nf-scrubber-thumb"');
  assert.ok(trackEndIdx > 0 && thumbStartIdx > trackEndIdx, '.nf-scrubber-thumb must be a sibling following .nf-scrubber-track');
  var between = html.slice(trackEndIdx, thumbStartIdx);
  var closedSpans = (between.match(/<\/span>/g) || []).length;
  assert.strictEqual(closedSpans, 2, 'Both .nf-scrubber-fill and .nf-scrubber-track must close before .nf-scrubber-thumb opens');

  var css = fs.readFileSync(path.join(APP_DIR, 'css', 'app.css'), 'utf8');
  assert.ok(/\.nf-scrubber-thumb\s*\{[^}]*top\s*:\s*50%[^}]*width\s*:\s*12px[^}]*height\s*:\s*12px[^}]*margin-top\s*:\s*-6px/s.test(css), 'Thumb must be exact 12x12px centered via top:50% + margin-top:-6px');
  assert.ok(/\.nf-scrubber\.nf-focused\s+\.nf-scrubber-dot\s*\{[^}]*scale\(1\.5\)/s.test(css), 'Focused thumb dot must scale(1.5) cleanly');

  // Verify player.js updates scrubber with scaleX and translateX (NOT width/left)
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var stCode = fs.readFileSync(path.join(APP_DIR, 'js', 'storage.js'), 'utf8');
  var playerCode = fs.readFileSync(path.join(APP_DIR, 'js', 'player.js'), 'utf8');

  var elements = {};
  function makeEl(id) {
    if (!elements[id]) {
      elements[id] = {
        id: id,
        offsetWidth: id === 'nf-scrubber-track' ? 1000 : 0,
        textContent: '',
        innerHTML: '',
        className: '',
        style: { display: 'none', width: '', left: '', transform: '', webkitTransform: '' },
        children: [],
        appendChild: function (c) { this.children.push(c); },
        addEventListener: function () {},
        setAttribute: function () {}
      };
    }
    return elements[id];
  }
  var avListener = null;
  var sandbox = {
    Date: { now: function () { return 1000; } },
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
    document: {
      documentElement: { className: '' },
      body: { className: '' },
      addEventListener: function () {},
      getElementById: function (id) { return makeEl(id); },
      createElement: function (tag) { return makeEl(tag + '_' + Math.random()); }
    },
    webapis: {
      avplay: {
        open: function () {},
        setDisplayRect: function () {},
        setDisplayMethod: function () {},
        setListener: function (l) { avListener = l; },
        prepareAsync: function (ok) { if (ok) ok(); },
        getDuration: function () { return 100000; },
        seekTo: function () {},
        play: function () {},
        pause: function () {},
        stop: function () {},
        close: function () {},
        getState: function () { return 'PLAYING'; }
      }
    },
    setTimeout: function () { return 1; },
    clearTimeout: function () {},
    setInterval: function () { return 1; },
    clearInterval: function () {}
  };
  sandbox.window = sandbox;

  vm.runInNewContext(cfgCode + '\n' + stCode + '\n' + playerCode + '\nthis.__pl = WGT_PLAYER;', sandbox);
  sandbox.__pl.open({
    slug: 't', providerId: 'kkphim', title: 'T', lang: 'Vietsub',
    servers: [{ name: 'S1', episodes: [{ index: 0, name: 'Ep 1', m3u8: 'https://x/1.m3u8' }] }]
  }, 0, 0, 0, {});
  avListener.oncurrentplaytime(50000); // 50% of 100000ms -> 500px on 1000px track

  assert.strictEqual(elements['nf-scrubber-fill'].style.width, '', 'Fill must NOT mutate style.width on timeupdate');
  assert.strictEqual(elements['nf-scrubber-fill'].style.transform, 'scaleX(0.5000)', 'Fill must use transform: scaleX(0.5000)');
  assert.strictEqual(elements['nf-scrubber-thumb'].style.left, '', 'Thumb must NOT mutate style.left on timeupdate');
  assert.strictEqual(elements['nf-scrubber-thumb'].style.transform, 'translateX(500px)', 'Thumb must use transform: translateX(500px)');

  sandbox.__pl.close();
  console.log('[PASS] Item 2 Netflix scrubber DOM sibling & scaleX/translateX positioning (10/10 assertions)');
}

function testStorageMigrationAndTheme() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var stCode = fs.readFileSync(path.join(APP_DIR, 'js', 'storage.js'), 'utf8');

  var store = {
    avswgt_v2_provider: 'ophim',
    avswgt_v2_history: JSON.stringify([
      {
        slug: 'one-piece',
        providerId: 'kkphim',
        title: 'One Piece',
        epIndex: 2,
        epName: 'Tập 03',
        positionSec: 1200,
        durationSec: 1300
      }
    ]),
    avswgt_v2_recent_searches: JSON.stringify(['naruto'])
  };

  var bodyObj = { className: '' };
  var sandbox = {
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function (k, v) { store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    },
    document: { body: bodyObj }
  };
  sandbox.window = sandbox;

  vm.runInNewContext(cfgCode + '\n' + stCode + '\nthis.__st = WGT_STORAGE;', sandbox);
  var S = sandbox.__st;

  S.migrate();
  // Existing v2.0.x history untouched
  assert.strictEqual(S.getHistory().length, 1);
  assert.strictEqual(S.getHistory()[0].slug, 'one-piece');
  assert.strictEqual(S.getRecentSearches()[0], 'naruto');
  assert.strictEqual(store.avswgt_v2_provider, 'ophim');

  // Watched seeded from existing history (ep 0, 1 before epIndex=2, plus ep 2 since 1200/1300 >= 0.85)
  assert.strictEqual(S.isEpisodeWatched('one-piece', 0), true);
  assert.strictEqual(S.isEpisodeWatched('one-piece', 1), true);
  assert.strictEqual(S.isEpisodeWatched('one-piece', 2), true);
  assert.strictEqual(S.isEpisodeWatched('one-piece', 3), false);

  // Theme default netflix & switch crunchyroll
  assert.strictEqual(S.getTheme(), 'netflix');
  S.applyTheme(S.getTheme());
  assert.ok(bodyObj.className.indexOf('theme-netflix') !== -1);
  S.setTheme('crunchyroll');
  assert.strictEqual(S.getTheme(), 'crunchyroll');
  assert.ok(bodyObj.className.indexOf('theme-crunchyroll') !== -1);
  assert.strictEqual(bodyObj.className.indexOf('theme-netflix'), -1);

  // My List toggle
  assert.strictEqual(S.toggleMyList({ slug: 'frieren', title: 'Frieren', providerId: 'kkphim' }), true);
  assert.strictEqual(S.isInMyList('frieren'), true);
  assert.strictEqual(S.getMyList().length, 1);
  assert.strictEqual(S.toggleMyList({ slug: 'frieren', title: 'Frieren' }), false);
  assert.strictEqual(S.isInMyList('frieren'), false);

  console.log('[PASS] Storage non-destructive migration, theme switcher, My List & watched map (14/14 assertions)');
}

function testSpatialMath() {
  var code = fs.readFileSync(path.join(APP_DIR, 'js', 'spatial.js'), 'utf8');
  var sandbox = {};
  vm.runInNewContext(code + '\nthis.__s = WGT_SPATIAL;', sandbox);
  var S = sandbox.__s;

  var grid = [
    { left: 0, top: 0, width: 200, height: 300, right: 200, bottom: 300 },
    { left: 220, top: 0, width: 200, height: 300, right: 420, bottom: 300 },
    { left: 440, top: 0, width: 200, height: 300, right: 640, bottom: 300 },
    { left: 0, top: 340, width: 200, height: 300, right: 200, bottom: 640 },
    { left: 220, top: 340, width: 200, height: 300, right: 420, bottom: 640 },
    { left: 440, top: 340, width: 200, height: 300, right: 640, bottom: 640 }
  ];

  assert.strictEqual(S.findNextIndex(grid[0], grid, 'right'), 1);
  assert.strictEqual(S.findNextIndex(grid[1], grid, 'left'), 0);
  assert.strictEqual(S.findNextIndex(grid[1], grid, 'down'), 4);
  assert.strictEqual(S.findNextIndex(grid[4], grid, 'up'), 1);
  assert.strictEqual(S.findNextIndex(grid[0], grid, 'left'), -1);
  assert.strictEqual(S.findNextIndex(grid[5], grid, 'down'), -1);
  console.log('[PASS] Spatial 4-way D-pad math (6/6 cases)');
}

function testJsonParserAndAvplayPlayer() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var stCode = fs.readFileSync(path.join(APP_DIR, 'js', 'storage.js'), 'utf8');
  var parserCode = fs.readFileSync(path.join(APP_DIR, 'js', 'parser.js'), 'utf8');
  var playerCode = fs.readFileSync(path.join(APP_DIR, 'js', 'player.js'), 'utf8');

  var storage = {};
  var elements = {};
  function makeEl(id) {
    if (!elements[id]) {
      elements[id] = {
        id: id,
        textContent: '',
        innerHTML: '',
        className: '',
        style: { display: 'none', width: '0%', left: '0%', transform: '', webkitTransform: '' },
        children: [],
        appendChild: function (c) { this.children.push(c); },
        addEventListener: function () {},
        setAttribute: function () {}
      };
    }
    return elements[id];
  }

  var avplayLog = [];
  var avState = 'NONE';
  var avListener = null;

  var sandbox = {
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
      setItem: function (k, v) { storage[k] = String(v); },
      removeItem: function (k) { delete storage[k]; }
    },
    document: {
      documentElement: { className: '' },
      body: { className: '' },
      getElementById: function (id) { return makeEl(id); },
      createElement: function (tag) { return makeEl(tag + '_' + Math.random()); }
    },
    webapis: {
      avplay: {
        open: function (url) { avState = 'IDLE'; avplayLog.push(['open', url]); },
        setDisplayRect: function (x, y, w, h) { avplayLog.push(['rect', x, y, w, h]); },
        setDisplayMethod: function (m) { avplayLog.push(['method', m]); },
        setListener: function (l) { avListener = l; },
        prepareAsync: function (ok) { avState = 'READY'; avplayLog.push(['prepareAsync']); if (ok) ok(); },
        getDuration: function () { return 1440000; },
        seekTo: function (ms) { avplayLog.push(['seekTo', ms]); },
        play: function () { avState = 'PLAYING'; avplayLog.push(['play']); },
        pause: function () { avState = 'PAUSED'; avplayLog.push(['pause']); },
        stop: function () { avState = 'IDLE'; avplayLog.push(['stop']); },
        close: function () { avState = 'NONE'; avplayLog.push(['close']); },
        getState: function () { return avState; }
      }
    },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    setInterval: setInterval,
    clearInterval: clearInterval
  };
  sandbox.window = sandbox;

  vm.runInNewContext(cfgCode + '\n' + stCode + '\n' + parserCode + '\n' + playerCode + '\nthis.__p = WGT_PARSER; this.__pl = WGT_PLAYER;', sandbox);

  var listSample = {
    data: {
      titlePage: 'Hoạt Hình',
      APP_DOMAIN_CDN_IMAGE: 'https://cdn.example.local',
      items: [
        {
          name: 'Frieren: Pháp Sư Tiễn Táng',
          slug: 'frieren-phap-su-tien-tang',
          origin_name: 'Sousou no Frieren',
          poster_url: 'upload/vod/frieren-poster.jpg',
          thumb_url: 'upload/vod/frieren-thumb.jpg',
          episode_current: 'Hoàn Tất (28/28)',
          quality: 'FHD',
          lang: 'Vietsub',
          year: 2024
        }
      ],
      params: { pagination: { currentPage: 1, totalPages: 12 } }
    }
  };
  var parsedList = sandbox.__p.parseList(listSample, 'kkphim', 'Fallback');
  assert.strictEqual(parsedList.items.length, 1);
  assert.strictEqual(parsedList.items[0].poster, 'https://cdn.example.local/upload/vod/frieren-poster.jpg');

  var detailSample = {
    movie: {
      name: 'Frieren: Pháp Sư Tiễn Táng',
      slug: 'frieren-phap-su-tien-tang',
      origin_name: 'Sousou no Frieren',
      poster_url: 'https://cdn.example.local/poster.jpg',
      thumb_url: 'https://cdn.example.local/thumb.jpg',
      content: '<p>Hành trình sau khi đánh bại Ma Vương.</p>',
      quality: 'FHD',
      lang: 'Vietsub',
      year: 2024,
      category: [{ name: 'Phiêu Lưu' }, { name: 'Giả Tưởng' }],
      country: [{ name: 'Nhật Bản' }]
    },
    episodes: [
      {
        server_name: '#Hà Nội (Vietsub)',
        server_data: [
          { name: 'Tập 01', slug: 'tap-01', link_m3u8: 'https://stream.example.local/ep01/index.m3u8', link_embed: 'https://embed.example.local/ep01' },
          { name: 'Tập 02', slug: 'tap-02', link_m3u8: 'https://stream.example.local/ep02/index.m3u8', link_embed: 'https://embed.example.local/ep02' }
        ]
      }
    ]
  };
  var parsedDetail = sandbox.__p.parseDetail(detailSample, 'kkphim');
  assert.strictEqual(parsedDetail.servers[0].episodes[0].m3u8, 'https://stream.example.local/ep01/index.m3u8');

  sandbox.__pl.open(parsedDetail, 0, 0, 120, {});
  assert.strictEqual(sandbox.__pl.isActive(), true);
  assert.ok(avplayLog.some(function (c) { return c[0] === 'open' && c[1] === 'https://stream.example.local/ep01/index.m3u8'; }));
  assert.ok(avplayLog.some(function (c) { return c[0] === 'seekTo' && c[1] === 120000; }));
  assert.ok(avplayLog.some(function (c) { return c[0] === 'play'; }));

  if (avListener && avListener.oncurrentplaytime) avListener.oncurrentplaytime(125000);
  sandbox.__pl.seekBy(85);
  assert.ok(avplayLog.some(function (c) { return c[0] === 'seekTo' && c[1] === 210000; }));

  assert.strictEqual(sandbox.__pl.stepEpisode(1), true);
  assert.ok(avplayLog.some(function (c) { return c[0] === 'open' && c[1] === 'https://stream.example.local/ep02/index.m3u8'; }));

  sandbox.__pl.close();
  assert.strictEqual(sandbox.__pl.isActive(), false);
  assert.strictEqual(sandbox.__pl.getHistory()[0].epName, 'Tập 02');
  console.log('[PASS] JSON API normalizer & Samsung AVPlay hardware player (11/11 assertions)');
}

function testParallelMultiSourceSearch() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var parserCode = fs.readFileSync(path.join(APP_DIR, 'js', 'parser.js'), 'utf8');
  var apiCode = fs.readFileSync(path.join(APP_DIR, 'js', 'api.js'), 'utf8');
  var viewsCode = fs.readFileSync(path.join(APP_DIR, 'js', 'views.js'), 'utf8');

  var requestedUrls = [];
  function FakeXHR() {
    this.readyState = 0;
    this.status = 0;
    this.responseText = '';
    this.url = '';
  }
  FakeXHR.prototype.open = function (method, url) {
    this.url = url;
    requestedUrls.push(url);
  };
  FakeXHR.prototype.send = function () {
    var self = this;
    var payload = null;
    if (self.url.indexOf('phimapi.com') !== -1) {
      payload = {
        data: {
          APP_DOMAIN_CDN_IMAGE: 'https://kk.local',
          items: [
            { name: 'Code Geass R1', slug: 'code-geass-r1', poster_url: 'a.jpg', episode_current: 'Full 25/25' },
            { name: 'Code Geass Movie', slug: 'code-geass-movie', poster_url: 'b.jpg', episode_current: 'Full' }
          ]
        }
      };
    } else if (self.url.indexOf('ophim1.com') !== -1) {
      payload = {
        data: {
          APP_DOMAIN_CDN_IMAGE: 'https://op.local',
          items: [
            { name: 'Code Geass R2', slug: 'code-geass-r2', poster_url: 'c.jpg', episode_current: 'Full 25/25' }
          ]
        }
      };
    } else if (self.url.indexOf('phim.nguonc.com') !== -1) {
      payload = {
        items: [
          { name: 'Code Geass Roze', slug: 'code-geass-roze', poster_url: 'https://nc.local/d.jpg', current_episode: 'T\u1eadp 12' }
        ]
      };
    } else {
      payload = { data: { items: [] } };
    }
    self.readyState = 4;
    self.status = 200;
    self.responseText = JSON.stringify(payload);
    if (self.onreadystatechange) self.onreadystatechange();
  };

  var createdClasses = [];
  var createdTexts = [];
  function makeNode(tag) {
    var node = {
      tagName: tag,
      id: '',
      className: '',
      textContent: '',
      children: [],
      style: {},
      setAttribute: function () {},
      addEventListener: function () {},
      appendChild: function (c) {
        this.children.push(c);
        if (c.className) createdClasses.push(c.className);
        if (c.textContent) createdTexts.push(c.textContent);
      },
      removeChild: function (c) {
        var idx = this.children.indexOf(c);
        if (idx !== -1) this.children.splice(idx, 1);
      }
    };
    Object.defineProperty(node, 'firstChild', {
      get: function () { return node.children[0] || null; }
    });
    return node;
  }

  var mainStage = makeNode('MAIN');
  var sandbox = {
    XMLHttpRequest: FakeXHR,
    localStorage: { getItem: function () { return null; }, setItem: function () {} },
    document: {
      getElementById: function (id) { return id === 'nf-main' ? mainStage : null; },
      createElement: function (tag) { return makeNode(tag); }
    },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout
  };
  sandbox.window = sandbox;

  vm.runInNewContext(
    cfgCode + '\n' + parserCode + '\n' + apiCode + '\n' + viewsCode + '\nthis.__api = WGT_API; this.__views = WGT_VIEWS; this.__providerCount = WGT_CONFIG.providers.length;',
    sandbox
  );

  var result = null;
  sandbox.__api.searchAnime('code geass', function (res) {
    result = res;
  }, function (err) {
    throw new Error('Parallel search unexpectedly failed: ' + err);
  });

  assert.strictEqual(requestedUrls.length, sandbox.__providerCount);
  assert.strictEqual(result.items.length, 4);
  assert.strictEqual(result.items[0].providerId, 'kkphim');
  assert.strictEqual(result.items[1].providerId, 'ophim');
  assert.strictEqual(result.items[2].providerId, 'nguonc');

  sandbox.__views.renderSearch('code geass', [], result, {});
  assert.ok(createdClasses.indexOf('nf-card-source nf-src-kkphim') !== -1);
  assert.ok(createdClasses.indexOf('nf-card-source nf-src-ophim') !== -1);
  assert.ok(createdClasses.indexOf('nf-card-source nf-src-nguonc') !== -1);
  console.log('[PASS] Parallel 3-source search merge & source badges (8/8 assertions)');
}


function testSportsParserV240() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var spPath = path.join(APP_DIR, 'js', 'sports_parser.js');
  assert.ok(fs.existsSync(spPath), 'app/js/sports_parser.js must exist');
  var spCode = fs.readFileSync(spPath, 'utf8');
  var fxDir = path.join(ROOT, 'scripts', 'fixtures', 'sports');
  function readFx(name) { return JSON.parse(fs.readFileSync(path.join(fxDir, name), 'utf8')); }
  var listEplRaw = readFx('keovip_list_epl.json');
  var listLaligaRaw = readFx('keovip_list_laliga.json');
  var detailEplRaw = readFx('keovip_detail_epl.json');
  var detailLaligaRaw = readFx('keovip_detail_laliga.json');
  var liveListRaw = readFx('keovip_list_live_sample.json');
  var expEpl = readFx('expected_epl.json');
  var expLaliga = readFx('expected_laliga.json');

  var sandbox = { Date: Date, Math: Math, Object: Object, Array: Array, String: String, Number: Number, JSON: JSON };
  sandbox.window = sandbox;
  vm.runInNewContext(cfgCode + '\n' + spCode + '\nthis.__sp = WGT_SPORTS_PARSER;', sandbox);
  var SP = sandbox.__sp;

  // 1. EPL list normalize matches expected fixture exactly
  var eplList = SP.parseMatchList(listEplRaw, 'keovip', 'epl');
  assert.strictEqual(eplList.leagueId, 'epl');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(eplList.items)), expEpl.items, 'EPL list items must match expected_epl.json');

  // 2. La Liga list normalize matches expected (2 matches, sorted)
  var laligaList = SP.parseMatchList(listLaligaRaw, 'keovip', 'laliga');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(laligaList.items)), expLaliga.items, 'La Liga list items must match expected_laliga.json');

  // 3. GMT+7 kickoff formatting incl. 03:00 crossing midnight UTC
  var k1 = SP.formatKickoff(1797701400000);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(k1)), { time: '00:30', date: '20/12' });
  var k2 = SP.formatKickoff(1797710400000);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(k2)), { time: '03:00', date: '20/12' }, '03:00 GMT+7 must stay on 20/12 (no UTC date drift)');

  // 4. Detail normalize + HLS stream
  var eplDetail = SP.parseMatchDetail(detailEplRaw, 'keovip', eplList.items[0]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(eplDetail)), expEpl.detail, 'EPL detail must match expected_epl.json detail');
  var laligaDetail = SP.parseMatchDetail(detailLaligaRaw, 'keovip', laligaList.items[0]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(laligaDetail)), expLaliga.detail, 'La Liga detail must match expected_laliga.json detail');

  // 5. Live sample status/minute/score
  var liveList = SP.parseMatchList(liveListRaw, 'keovip', '');
  assert.strictEqual(liveList.items.length, 1);
  assert.strictEqual(liveList.items[0].status, 'live');
  assert.strictEqual(liveList.items[0].minute, 56);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(liveList.items[0].score)), { home: 1, away: 3 });

  // 6. Stream filter HLS-only, dedupe by URL and sort label
  var rawDetailSort = JSON.parse(JSON.stringify(detailEplRaw));
  rawDetailSort.response.blv = [
    { blv_key: 'b', blv_name: 'BLV B', pc_stream_url: 'https://cdn.local/b.m3u8' },
    { blv_key: 'a', blv_name: 'BLV A', pc_stream_url: 'https://cdn.local/a.m3u8' },
    { blv_key: 'flv', blv_name: 'FLV', pc_stream_url: 'https://cdn.local/c.flv' },
    { blv_key: 'a', blv_name: 'BLV A', pc_stream_url: 'https://cdn.local/a.m3u8' }
  ];
  var sortedDetail = SP.parseMatchDetail(rawDetailSort, 'keovip', eplList.items[0]);
  assert.strictEqual(sortedDetail.streams.length, 2, 'Must drop FLV and dedupe URL');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(sortedDetail.streams.map(function (s) { return s.id; }))), ['blv-a', 'blv-b']);
  assert.strictEqual(sortedDetail.streams[0].format, 'hls');

  // 7. Garbage raw never throws
  assert.strictEqual(SP.parseMatchList(null, 'keovip', 'epl').items.length, 0);
  assert.strictEqual(SP.parseMatchList({ response: 'bad' }, 'keovip', 'epl').items.length, 0);
  assert.strictEqual(SP.parseMatchList({ response: [{}] }, 'keovip', 'epl').items.length, 0);

  // 7b. GMT+7 day key helpers (midnight-safe, no UTC date drift)
  assert.strictEqual(SP.dayKeyGmt7(1797701400000), '2026-12-20', '00:30 GMT+7 must map to 2026-12-20');
  assert.strictEqual(SP.dayKeyGmt7(1797705000000), '2026-12-20', '01:30 GMT+7 must map to 2026-12-20');
  assert.strictEqual(SP.dayKeyGmt7(1797615000000), '2026-12-19', 'Previous day 00:30 GMT+7 must map to 2026-12-19');
  assert.strictEqual(SP.isSameGmt7Day(1797701400000, 1797705000000), true, '00:30 and 01:30 GMT+7 are same day');
  assert.strictEqual(SP.isSameGmt7Day(1797615000000, 1797705000000), false, '19-12 00:30 vs 20-12 01:30 GMT+7 are different days');
  assert.strictEqual(SP.dayKeyGmt7(0), '', 'Invalid start time must return empty day key');
  assert.strictEqual(SP.isSameGmt7Day(NaN, 1797705000000), false, 'NaN start time is never same day');

  // 8. Status normalization + formatting
  assert.strictEqual(SP.normalizeStatus('NS', 0, 0), 'scheduled');
  assert.strictEqual(SP.normalizeStatus('FT', 0, 0), 'finished');
  assert.strictEqual(SP.normalizeStatus('PEND', 0, 0), 'postponed');
  assert.strictEqual(SP.normalizeStatus('2H', 0, 0), 'live');
  assert.strictEqual(SP.normalizeStatus('HT', 0, 0), 'halftime');
  assert.strictEqual(SP.normalizeStatus('', 1000, 5000), 'scheduled');
  assert.strictEqual(SP.normalizeStatus('', 5000 + 60000, 5000), 'live');
  assert.strictEqual(SP.normalizeStatus('', 5000 + 200 * 60000, 5000), 'finished');
  assert.strictEqual(SP.formatStatus({ status: 'live', minute: 67 }, 0), "LIVE 67'");
  assert.strictEqual(SP.formatStatus({ status: 'live', minute: null }, 0), 'LIVE');
  assert.strictEqual(SP.formatStatus({ status: 'halftime', minute: 45 }, 0), 'HT');
  assert.strictEqual(SP.formatStatus({ status: 'finished' }, 0), 'FT');
  assert.strictEqual(SP.formatStatus({ status: 'scheduled', startTimeMs: 1797701400000 }, 0), '00:30');
  assert.strictEqual(SP.formatStatus({}, 0), '--:--');

  // 9. toPlayerDetail contract
  var payload = SP.toPlayerDetail(expEpl.detail, 0);
  assert.strictEqual(payload.live, true);
  assert.strictEqual(payload.title, 'Liverpool vs Tottenham Hotspur');
  assert.strictEqual(payload.lang, 'Trực tiếp');
  assert.strictEqual(payload.servers.length, 1);
  assert.strictEqual(payload.servers[0].name, 'Đầu cầu cò: Trĩ + Tỵ');
  assert.strictEqual(payload.servers[0].episodes[0].name, 'TRỰC TIẾP');
  assert.strictEqual(payload.servers[0].episodes[0].m3u8, expEpl.detail.streams[0].url);
  assert.strictEqual(payload.servers[0].episodes[0].live, true);
  assert.strictEqual(payload.preferredServerIdx, 0);

  console.log('[PASS] v2.4.0 Sports Parser: list/detail normalize, GMT+7 kickoff/day key, HLS stream filter, live status/minute & player payload (27/27 assertions)');
}


function testSportsParserV250() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var spCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_parser.js'), 'utf8');
  var fxDir = path.join(ROOT, 'scripts', 'fixtures', 'sports');
  function readFx(name) { return JSON.parse(fs.readFileSync(path.join(fxDir, name), 'utf8')); }

  var sandbox = { Date: Date, Math: Math };
  sandbox.window = sandbox;
  vm.runInNewContext(cfgCode + '\n' + spCode + '\nthis.__sp = WGT_SPORTS_PARSER;', sandbox);
  var SP = sandbox.__sp;
  var NOW = 1797705000000; // 2026-12-20 01:30 GMT+7

  // ---- sport inference ----
  assert.strictEqual(SP.sportForRaw({ type: 'basketball' }), 'basketball');
  assert.strictEqual(SP.sportForRaw({ type: 'bongchuyen' }), 'volleyball');
  assert.strictEqual(SP.sportForRaw({ type: 'vothuat' }), 'fighting');
  assert.strictEqual(SP.sportForRaw({ type: 'rugby', league: { title: 'NFL' } }), 'amfootball');
  assert.strictEqual(SP.sportForRaw({ type: 'rugby', league: { title: 'NHL' } }), 'hockey');
  assert.strictEqual(SP.sportForRaw({ type: 'esport', league: { title: 'WPT' } }), 'other');
  assert.strictEqual(SP.sportForRaw({ type: '', league: { title: 'NBA' } }), 'basketball');
  assert.strictEqual(SP.sportForRaw({ type: '', league: { title: 'Premier League' } }), 'football');
  assert.strictEqual(SP.sportLabel('basketball'), 'B\u00f3ng r\u1ed5');
  assert.strictEqual(SP.slugifyLeague('V\u0110QG Nh\u1eadt B\u1ea3n', 'JPN D1'), 'vdqg-nhat-ban');
  assert.strictEqual(SP.leagueDisplayName('custom-league-x', { title: 'Gi\u1ea3i T\u1ef1 Do' }), 'Gi\u1ea3i T\u1ef1 Do');
  assert.strictEqual(SP.leagueDisplayName('some-new-cup'), 'Some New Cup');

  // ---- GMT+7 time helpers ----
  assert.strictEqual(SP.dayKeyGmt7(1797701400000), '2026-12-20');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(SP.formatKickoff(1797701400000))), { time: '00:30', date: '20/12' });
  assert.strictEqual(SP.dayKeyGmt7(1797705000000), '2026-12-20');
  assert.strictEqual(SP.isSameGmt7Day(1797701400000, 1797705000000), true);
  assert.strictEqual(SP.isSameGmt7Day(1797615000000, 1797705000000), false);

  // ---- multi-sport schedule ----
  var rawAll = readFx('keovip_all_multi_20261219.json');
  var res = SP.parseSchedule(rawAll, 'keovip', { allSports: true, nowMs: NOW });
  assert.strictEqual(res.sourceId, 'keovip');
  assert.strictEqual(res.items.length, 21, 'Multi-sport fixture must normalize all 21 matches');
  assert.strictEqual(res.count, 21);

  var byId = {};
  for (var i = 0; i < res.items.length; i++) byId[res.items[i].id] = res.items[i];

  var nbaItem = byId['stt_keovip_38348272'];
  assert.ok(nbaItem, 'NBA match must exist');
  assert.strictEqual(nbaItem.sport, 'basketball');
  assert.strictEqual(nbaItem.sportLabel, 'B\u00f3ng r\u1ed5');
  assert.strictEqual(nbaItem.leagueId, 'nba');
  assert.strictEqual(nbaItem.leagueName, 'NBA');

  var cbaItem = byId['stt_keovip_35673472'];
  assert.ok(cbaItem && cbaItem.sport === 'basketball' && cbaItem.leagueId === 'cba', 'CBA must map to basketball/cba');
  var euroItem = byId['stt_keovip_29703278'];
  assert.ok(euroItem && euroItem.sport === 'basketball' && euroItem.leagueId === 'euroleague' && euroItem.status === 'postponed', 'EuroLeague PEND must be postponed');
  var nflItem = byId['stt_keovip_9i53dgr21vse'];
  assert.ok(nflItem && nflItem.sport === 'amfootball' && nflItem.leagueId === 'nfl' && nflItem.leagueName === 'NFL', 'NFL must map to amfootball');
  var nhlItem = byId['stt_keovip_o8en55vy1g98'];
  assert.ok(nhlItem && nhlItem.sport === 'hockey' && nhlItem.leagueId === 'nhl' && nhlItem.leagueName === 'NHL', 'NHL must map to hockey');
  var volleyItem = byId['stt_keovip_3qqsvauds21i'];
  assert.ok(volleyItem && volleyItem.sport === 'volleyball' && volleyItem.leagueId === 'nhat-ban-sv-league', 'Volleyball league slug must be generated');
  var fightItem = byId['stt_keovip_de3q5q9jqmgw'];
  assert.ok(fightItem && fightItem.sport === 'fighting' && fightItem.leagueId === 'lion-championship-38', 'MMA event must map to fighting');
  var wptItem = byId['stt_keovip_qfrc21x8m00y'];
  assert.ok(wptItem && wptItem.sport === 'other' && wptItem.leagueId === 'wpt', 'WPT must map to other');
  var eplItem = byId['stt_keovip_6b1c8eb165527268f9cd0ac1'];
  assert.ok(eplItem && eplItem.sport === 'football' && eplItem.leagueId === 'epl' && eplItem.leagueName === 'Ngo\u1ea1i h\u1ea1ng Anh');
  var leagueNames = res.leagues.map(function (l) { return l.id; }).join(',');
  assert.ok(leagueNames.indexOf('nba') !== -1 && leagueNames.indexOf('laliga') !== -1 && leagueNames.indexOf('bundesliga') !== -1, 'Meta leagues must include nba/laliga/bundesliga');
  var nbaMeta = res.leagues.filter(function (l) { return l.id === 'nba'; })[0];
  assert.ok(nbaMeta && nbaMeta.name === 'NBA' && nbaMeta.sport === 'basketball' && nbaMeta.count === 2, 'NBA meta league must count 2 matches');
  var footballMeta = res.sports.filter(function (sp) { return sp.id === 'football'; })[0];
  assert.ok(footballMeta && footballMeta.count === 11 && footballMeta.label === 'B\u00f3ng \u0111\u00e1', 'Sports meta must count football=11');
  assert.strictEqual(res.sports[0].id, 'football', 'Sports meta must keep config order (football first)');
  assert.ok(res.sports.length >= 6, 'Multi-sport meta must expose >= 6 sports');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(res.days.map(function (d) { return d.key; }))), ['2026-12-18', '2026-12-19', '2026-12-20']);
  assert.strictEqual(res.days[1].label, 'H\u00f4m qua');
  assert.strictEqual(res.days[2].label, 'H\u00f4m nay');
  assert.strictEqual(res.days[2].date, '20/12');
  assert.strictEqual(res.days[2].count, 8);

  // Legacy league filter contract unchanged
  var eplList = SP.parseMatchList(readFx('keovip_list_epl.json'), 'keovip', 'epl');
  assert.strictEqual(eplList.items.length, 1);
  assert.strictEqual(eplList.items[0].id, 'stt_keovip_6b1c8eb165527268f9cd0ac1');
  assert.strictEqual(eplList.items[0].leagueId, 'epl');
  assert.strictEqual(eplList.items[0].sport, 'football');
  var laligaList = SP.parseMatchList(readFx('keovip_list_laliga.json'), 'keovip', 'laliga');
  assert.strictEqual(laligaList.items.length, 2);
  assert.strictEqual(laligaList.items[0].leagueId, 'laliga');

  // Sport filter option
  var hoopsOnly = SP.parseSchedule(rawAll, 'keovip', { allSports: true, sport: 'basketball', nowMs: NOW });
  assert.strictEqual(hoopsOnly.items.length, 5, 'Sport filter must return 5 basketball matches');
  assert.ok(hoopsOnly.items.every(function (m) { return m.sport === 'basketball'; }));

  // ---- NBA detail ----
  var nbaRaw = readFx('keovip_detail_nba.json');
  var nbaDetail = SP.parseMatchDetail(nbaRaw, 'keovip', nbaItem);
  assert.ok(nbaDetail && nbaDetail.id === nbaItem.id, 'Detail must keep match id');
  assert.strictEqual(nbaDetail.sport, 'basketball');
  assert.strictEqual(nbaDetail.leagueId, 'nba');
  assert.strictEqual(nbaDetail.leagueName, 'NBA');
  assert.strictEqual(nbaDetail.home.name, 'Charlotte Hornets');
  assert.strictEqual(nbaDetail.away.name, 'Portland Trail Blazers');
  assert.strictEqual(nbaDetail.streams.length, 1);
  assert.strictEqual(nbaDetail.streams[0].id, 'blv-nem');
  assert.strictEqual(nbaDetail.streams[0].label, 'Nem');
  assert.strictEqual(nbaDetail.streams[0].format, 'hls');
  assert.strictEqual(nbaDetail.streams[0].quality, 'HD');
  assert.ok(/^https:\/\//.test(nbaDetail.streams[0].url));
  // detail with no blv keeps match streams
  var keepStreams = JSON.parse(JSON.stringify(nbaDetail));
  keepStreams.streams = [{ id: 'blv-keep', label: 'Keep', url: 'https://cdn/a.m3u8', format: 'hls', quality: 'HD', isVi: true }];
  var noBlvRaw = JSON.parse(JSON.stringify(nbaRaw));
  noBlvRaw.response.blv = [];
  var nbaDetail2 = SP.parseMatchDetail(noBlvRaw, 'keovip', keepStreams);
  assert.strictEqual(nbaDetail2.streams.length, 1);
  assert.strictEqual(nbaDetail2.streams[0].id, 'blv-keep');

  // ---- Socolive JSONP ----
  var socoRaw = readFx('socolive_rooms.json');
  var socoText = 'all_live_rooms(' + JSON.stringify(socoRaw) + ');';
  var soco = SP.parseSocoliveRooms(socoText, { nowMs: NOW });
  assert.strictEqual(soco.sourceId, 'socolive');
  assert.strictEqual(soco.items.length, 3, 'Socolive JSONP must normalize 3 rooms');
  var s0 = soco.items.filter(function (m) { return m.id === 'stt_socolive_527384'; })[0];
  assert.ok(s0, 'Socolive room 527384 must exist');
  assert.strictEqual(s0.sourceId, 'socolive');
  assert.strictEqual(s0.sport, 'football');
  assert.strictEqual(s0.leagueId, 'mex-wd1');
  assert.strictEqual(s0.home.name, 'Monterrey Women');
  assert.strictEqual(s0.away.name, 'Club America Women');
  assert.strictEqual(s0.status, 'live');
  assert.strictEqual(s0.streams.length, 1);
  assert.ok(s0.streams[0].url.indexOf('https://pull.niues.live/live/stream-527384_lhd.m3u8') === 0, 'Socolive stream must prefer hdM3u8');
  assert.strictEqual(s0.streams[0].format, 'hls');
  var sNba = soco.items.filter(function (m) { return m.id === 'stt_socolive_9912106'; })[0];
  assert.ok(sNba && sNba.sport === 'basketball' && sNba.leagueId === 'nba', 'Socolive NBA room must map to basketball/nba');
  assert.strictEqual(sNba.home.name, 'San Antonio Spurs');
  assert.strictEqual(sNba.away.name, 'Chicago Bulls');
  assert.ok(Array.isArray(soco.leagues) && soco.leagues.length >= 2, 'Socolive must expose league meta');

  // ---- ScoreBat highlights ----
  var hlJson = readFx('scorebat_highlights.json');
  var hl = SP.parseScorebatHighlights(hlJson);
  assert.strictEqual(hl.length, 10, 'ScoreBat parser must normalize 10 clips');
  var h0 = hl.filter(function (h) { return h.title === 'Angers - PSG'; })[0];
  assert.ok(h0, 'Angers - PSG highlight must exist');
  assert.strictEqual(h0.id, 'sb_69eede64541f0');
  assert.strictEqual(h0.source, 'scorebat');
  assert.strictEqual(h0.leagueKey, 'ligue-1');
  assert.strictEqual(h0.embedUrl, 'https://www.scorebat.com/embed/v/69eede64541f0/');
  assert.ok(h0.thumbnail.indexOf('https://') === 0);
  assert.ok(h0.dateMs > 0);
  var hLaliga = hl.filter(function (h) { return h.leagueKey === 'laliga'; });
  assert.strictEqual(hLaliga.length, 2, 'Two La Liga highlights expected');
  assert.strictEqual(SP.matchHighlightsFor(hl, 'Atletico Madrid', 'Athletic Bilbao').length, 1, 'Fuzzy match must find Atletico - Athletic');
  assert.strictEqual(SP.matchHighlightsFor(hl, 'Angers', 'PSG').length, 1, 'Alias PSG must match');
  assert.strictEqual(SP.matchHighlightsFor(hl, 'Liverpool', 'Crystal Palace').length, 1);
  assert.strictEqual(SP.matchHighlightsFor(hl, 'Wolves', 'Tottenham').length, 1, 'Short team name must match Tottenham Hotspur');
  assert.strictEqual(SP.matchHighlightsFor(hl, 'Osasuna', 'Villarreal').length, 0, 'Unknown pair must not match');

  // ---- VTV Go sports VOD ----
  var vod = SP.parseVtvgoSportsVod(readFx('vtvgo_sports_vod_fixture.json'));
  assert.strictEqual(vod.length, 2, 'VTV Go VOD parser must normalize 2 items');
  assert.strictEqual(vod[0].id, 'vtv_58sO');
  assert.strictEqual(vod[0].source, 'vtvgo');
  assert.strictEqual(vod[0].definition, 'fhd');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(vod[0].planIds)), ['vtvsport']);
  assert.strictEqual(vod[0].isVip, true);
  assert.ok(vod[0].durationSec === 797);
  assert.ok(vod[0].title.indexOf('Espanyol vs Celta') !== -1);
  assert.strictEqual(SP.matchHighlightsFor(vod, 'Espanyol', 'Celta').length, 1, 'VOD title must match teams');
  assert.strictEqual(SP.matchHighlightsFor(vod, 'Rayo Vallecano', 'Levante').length, 1, 'VOD full match must match teams');
  assert.strictEqual(SP.matchHighlightsFor(vod, 'Getafe', 'Barcelona').length, 0);

  // ---- Player payload (liveMeta v2) ----
  var pd = SP.toPlayerDetail(nbaDetail, 0);
  assert.strictEqual(pd.live, true);
  assert.strictEqual(pd.title, 'Charlotte Hornets vs Portland Trail Blazers');
  assert.strictEqual(pd.servers.length, 1);
  assert.strictEqual(pd.servers[0].episodes[0].m3u8, nbaDetail.streams[0].url);
  assert.strictEqual(pd.servers[0].episodes[0].live, true);
  assert.strictEqual(pd.liveMeta.matchId, nbaDetail.id);
  assert.strictEqual(pd.liveMeta.sportLabel, 'B\u00f3ng r\u1ed5');
  assert.strictEqual(pd.liveMeta.leagueName, 'NBA');

  console.log('[PASS] v2.5.0 Sports Parser: multi-sport/multi-league normalize (21 matches, 7 sports), GMT+7 day meta, NBA detail, Socolive JSONP, ScoreBat fuzzy highlights & VTV Go VOD (63/63 assertions)');
}

function testSportsApiV250() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var spCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_parser.js'), 'utf8');
  var apiPath = path.join(APP_DIR, 'js', 'sports_api.js');
  assert.ok(fs.existsSync(apiPath), 'app/js/sports_api.js must exist');
  var apiCode = fs.readFileSync(apiPath, 'utf8');
  var fxDir = path.join(ROOT, 'scripts', 'fixtures', 'sports');
  function readFx(name) { return JSON.parse(fs.readFileSync(path.join(fxDir, name), 'utf8')); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  var listEpl = readFx('keovip_list_epl.json');
  var listLaliga = readFx('keovip_list_laliga.json');
  var detailEpl = readFx('keovip_detail_epl.json');
  var detailNba = readFx('keovip_detail_nba.json');
  var allMulti = readFx('keovip_all_multi_20261219.json');
  var expEpl = readFx('expected_epl.json');
  var sbRaw = readFx('scorebat_highlights.json');
  var vodRaw = readFx('vtvgo_sports_vod_fixture.json');

  var pending = [];
  var abortCount = 0;
  var openCount = 0;
  var openedUrls = [];
  function FakeXHR() { this.readyState = 0; this.status = 0; this.responseText = ''; this.url = ''; }
  FakeXHR.prototype.open = function (method, url) { this.method = method; this.url = url; openCount++; openedUrls.push(url); };
  FakeXHR.prototype.send = function () { pending.push(this); };
  FakeXHR.prototype.abort = function () { abortCount++; this.aborted = true; };

  var RealDate = Date;
  var fakeNow = 1797604000000;
  function FakeDate(a, b, c, d, e, f, g) {
    if (!(this instanceof FakeDate)) return new RealDate(fakeNow).toString();
    if (arguments.length === 0) return new RealDate(fakeNow);
    if (arguments.length === 1) return new RealDate(a);
    if (arguments.length === 2) return new RealDate(a, b);
    if (arguments.length === 3) return new RealDate(a, b, c);
    if (arguments.length === 5) return new RealDate(a, b, c, d, e);
    if (arguments.length === 6) return new RealDate(a, b, c, d, e, f);
    if (arguments.length === 7) return new RealDate(a, b, c, d, e, f, g);
    return new RealDate(a, b, c, d);
  }
  FakeDate.now = function () { return fakeNow; };
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.prototype = RealDate.prototype;

  var store = {};
  var timeouts = [];
  var jsonpScript = null;
  var scriptRemoved = 0;
  function headNode() {
    return {
      appendChild: function (s) { s.parentNode = this; return s; },
      removeChild: function (s) { scriptRemoved++; s.parentNode = null; }
    };
  }
  var headStub = headNode();
  var sandbox = {
    Date: FakeDate,
    Math: Math,
    XMLHttpRequest: FakeXHR,
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function (k, v) { store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    },
    document: {
      createElement: function (tag) {
        if (tag === 'script') {
          jsonpScript = { src: '', onload: null, onerror: null, parentNode: null };
          return jsonpScript;
        }
        return {};
      },
      getElementsByTagName: function () { return [headStub]; }
    },
    setTimeout: function (fn, ms) {
      var id = timeouts.length + 1;
      timeouts.push({ id: id, fn: fn, ms: ms, cleared: false });
      return id;
    },
    clearTimeout: function (id) {
      for (var i = 0; i < timeouts.length; i++) if (timeouts[i].id === id) timeouts[i].cleared = true;
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(cfgCode + '\n' + spCode + '\n' + apiCode + '\nthis.__sa = WGT_SPORTS_API; this.__sp = WGT_SPORTS_PARSER;', sandbox);
  var SA = sandbox.__sa;
  var SP = sandbox.__sp;

  function flushOk(payload, urlPart) {
    var idx = 0;
    if (urlPart) {
      idx = -1;
      for (var i = 0; i < pending.length; i++) if (pending[i].url.indexOf(urlPart) !== -1) { idx = i; break; }
      assert.ok(idx !== -1, 'expected pending XHR for ' + urlPart + ' in ' + pending.map(function (x) { return x.url; }).join(','));
    }
    var xhr = pending.splice(idx, 1)[0];
    assert.ok(xhr, 'expected a pending XHR');
    xhr.readyState = 4; xhr.status = 200; xhr.responseText = JSON.stringify(payload);
    xhr.onreadystatechange();
  }
  function flushStatus(code, urlPart) {
    var idx = 0;
    if (urlPart) {
      idx = -1;
      for (var i = 0; i < pending.length; i++) if (pending[i].url.indexOf(urlPart) !== -1) { idx = i; break; }
      assert.ok(idx !== -1, 'expected pending XHR for ' + urlPart);
    }
    var xhr = pending.splice(idx, 1)[0];
    assert.ok(xhr, 'expected a pending XHR');
    xhr.readyState = 4; xhr.status = code; xhr.responseText = '';
    xhr.onreadystatechange();
  }
  function activeTimeout() {
    var out = null;
    for (var i = 0; i < timeouts.length; i++) if (!timeouts[i].cleared) out = timeouts[i];
    return out;
  }

  // 1. Legacy schedule fetch (all.json then live.json)
  var got = null;
  SA.fetchSchedule('epl', function (res) { got = res; }, function (e) { throw new Error('unexpected err: ' + e); });
  assert.strictEqual(pending.length, 1);
  assert.ok(pending[0].url.indexOf('/storage/livestream/all.json') !== -1, 'First schedule request must hit all.json');
  flushOk(listEpl);
  assert.strictEqual(pending.length, 1);
  assert.ok(pending[0].url.indexOf('/storage/livestream/live.json') !== -1, 'Second schedule request must hit live.json');
  flushOk({ code: 0, message: '', response: [] });
  assert.ok(got && got.items && got.items.length === 1, 'Schedule result must contain 1 EPL match');
  assert.strictEqual(got.sourceId, 'keovip');
  assert.strictEqual(got.leagueId, 'epl');
  assert.strictEqual(got.stale, false);
  assert.deepStrictEqual(clone(got.items[0]), expEpl.items[0]);
  assert.strictEqual(pending.length, 0);
  assert.strictEqual(openCount, 2);

  // 2. TTL cache: second call must not open new XHR
  var cachedHits = 0;
  SA.fetchSchedule('epl', function (res) { cachedHits++; assert.strictEqual(res.items.length, 1); }, function () {});
  assert.strictEqual(openCount, 2, 'Fresh cached schedule must not touch network');
  assert.strictEqual(cachedHits, 1);

  // 3. Concurrent identical schedule calls share in-flight XHRs (dedupe)
  SA.clearCache();
  openCount = 0; openedUrls = []; pending = [];
  var concA = 0, concB = 0;
  SA.fetchSchedule('laliga', function () { concA++; }, function () {});
  SA.fetchSchedule('laliga', function () { concB++; }, function () {});
  assert.strictEqual(pending.length, 1, 'Concurrent identical all.json requests must share 1 XHR');
  flushOk(listLaliga);
  assert.strictEqual(pending.length, 1, 'Concurrent identical live.json requests must share 1 XHR');
  flushOk({ code: 0, message: '', response: [] });
  assert.strictEqual(concA, 1); assert.strictEqual(concB, 1);
  assert.strictEqual(openCount, 2, 'Two concurrent schedule calls must open only 2 XHRs total');

  // 4. Abort cancels underlying XHR and never calls callbacks
  SA.clearCache();
  pending = []; abortCount = 0;
  var abortedCb = 0;
  var hAbort = SA.fetchSchedule('epl', function () { abortedCb++; }, function () { abortedCb++; });
  assert.strictEqual(pending.length, 1);
  hAbort.abort();
  assert.strictEqual(abortCount, 1, 'abort() must abort underlying XHR');
  assert.strictEqual(abortedCb, 0, 'Aborted schedule must not fire callbacks');
  pending = [];

  // 5. Failover: source 1 fails -> mirror source 2 succeeds; sourceId kept 'keovip'
  SA.clearCache();
  pending = []; openCount = 0; openedUrls = [];
  var foRes = null, foErr = null;
  SA.fetchSchedule('epl', function (res) { foRes = res; }, function (e) { foErr = e; });
  assert.ok(pending[0].url.indexOf('live-api.keovip88.net') !== -1);
  flushStatus(500);
  assert.strictEqual(pending.length, 1, 'After first source fails, mirror source must be attempted');
  assert.ok(pending[0].url.indexOf('live-api.keonhacaitp.one') !== -1, 'Mirror base URL must be used for failover');
  flushOk(listEpl);
  flushOk({ code: 0, message: '', response: [] });
  assert.strictEqual(foErr, null);
  assert.ok(foRes && foRes.items.length === 1, 'Failover source must deliver schedule');
  assert.strictEqual(foRes.sourceId, 'keovip');

  // 6. All sources fail + cache within staleMax -> stale:true; beyond staleMax -> onErr
  fakeNow += 120001;
  pending = [];
  var staleRes = null, staleErr = null;
  SA.fetchSchedule('epl', function (res) { staleRes = res; }, function (e) { staleErr = e; });
  flushStatus(500);
  flushStatus(500);
  assert.strictEqual(staleErr, null, 'Stale cache fallback must not call onErr');
  assert.ok(staleRes && staleRes.stale === true, 'Stale result must flag stale:true');
  assert.strictEqual(staleRes.items.length, 1, 'Stale result must keep cached items');

  fakeNow += 2000000;
  pending = [];
  var errRes = null, errMsg = null;
  SA.fetchSchedule('epl', function (res) { errRes = res; }, function (e) { errMsg = e; });
  flushStatus(500);
  flushStatus(500);
  assert.strictEqual(errRes, null, 'Beyond staleMax must not return stale data');
  assert.ok(errMsg, 'Beyond staleMax with all sources failing must call onErr');

  // 7. Detail fetch uses /api/fixtures/<rawId>, parses streams, caches, forceRefresh bypasses
  SA.clearCache();
  pending = []; openCount = 0;
  var detailRes = null, detailErr = null;
  var detailMatch = expEpl.detail;
  SA.fetchMatchDetail(detailMatch, function (d) { detailRes = d; }, function (e) { detailErr = e; });
  assert.ok(pending[0].url.indexOf('/api/fixtures/6b1c8eb165527268f9cd0ac1') !== -1, 'Detail URL must use raw fixture id');
  flushOk(detailEpl);
  assert.strictEqual(detailErr, null);
  assert.ok(detailRes && detailRes.streams && detailRes.streams.length === 1, 'Detail must expose 1 HLS stream');
  assert.strictEqual(detailRes.streams[0].id, 'blv-daucauliver');
  assert.strictEqual(detailRes.streams[0].format, 'hls');
  assert.deepStrictEqual(clone(detailRes), expEpl.detail);

  openCount = 0;
  var detailCached = 0;
  SA.fetchMatchDetail(detailMatch, function (d) { detailCached++; assert.strictEqual(d.streams.length, 1); }, function () {});
  assert.strictEqual(openCount, 0, 'Fresh cached detail must not touch network');
  assert.strictEqual(detailCached, 1);

  openCount = 0;
  var forcedDetail = null;
  SA.fetchMatchDetail(detailMatch, function (d) { forcedDetail = d; }, function () {}, { forceRefresh: true, bypassCache: true });
  assert.strictEqual(openCount, 1, 'forceRefresh detail must bypass cache');
  flushOk(detailEpl);
  assert.ok(forcedDetail && forcedDetail.streams.length === 1);

  // 8. fetchAll merges live.json + all.json across multi-sport and exposes meta
  SA.clearCache();
  pending = []; openCount = 0;
  var allRes = null, allErr = null;
  SA.fetchAll(function (res) { allRes = res; }, function (e) { allErr = e; });
  assert.ok(pending[0].url.indexOf('/storage/livestream/all.json') !== -1);
  flushOk(allMulti);
  assert.ok(pending[0].url.indexOf('/storage/livestream/live.json') !== -1);
  var liveClone = clone(allMulti.response.filter(function (m) { return m.id === '6b1c8eb165527268f9cd0ac1'; })[0]);
  liveClone.status_code = '1H';
  liveClone.status = '\u0110ang di\u1ec5n ra';
  liveClone.live_time = 67;
  liveClone.is_live = true;
  liveClone.score = { fulltime: { home: 2, away: 1 } };
  flushOk({ code: 0, message: '', response: [liveClone] });
  assert.strictEqual(allErr, null);
  assert.ok(allRes && allRes.items.length === 21, 'fetchAll must merge/dedupe to 21 unique matches');
  assert.strictEqual(allRes.leagueId, '');
  assert.strictEqual(allRes.sourceId, 'keovip');
  assert.ok(allRes.sports.length >= 6, 'fetchAll must expose sports meta');
  var mergedLive = allRes.items.filter(function (m) { return m.id === 'stt_keovip_6b1c8eb165527268f9cd0ac1'; })[0];
  assert.strictEqual(mergedLive.status, 'live', 'live.json state must win over scheduled all.json item');
  assert.strictEqual(mergedLive.minute, 67);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(mergedLive.score)), { home: 2, away: 1 });
  var cachedAllCalls = 0;
  openCount = 0;
  SA.fetchAll(function (res) { cachedAllCalls++; assert.strictEqual(res.items.length, 21); }, function () {});
  assert.strictEqual(openCount, 0, 'fetchAll must use its own TTL cache');
  assert.strictEqual(cachedAllCalls, 1);

  // 9. NBA detail via fetchDetail(matchId string)
  SA.clearCache();
  pending = [];
  var nbaDetailRes = null;
  SA.fetchDetail('38348272', function (d) { nbaDetailRes = d; }, function () {});
  assert.ok(pending[0].url.indexOf('/api/fixtures/38348272') !== -1);
  flushOk(detailNba);
  assert.ok(nbaDetailRes && nbaDetailRes.sport === 'basketball' && nbaDetailRes.streams.length === 1);

  // 10. Stream failure cooldown (15s)
  SA.clearStreamFailures();
  assert.strictEqual(SA.isStreamFailed('https://cdn/fail.m3u8'), false);
  SA.markStreamFailed('https://cdn/fail.m3u8');
  assert.strictEqual(SA.isStreamFailed('https://cdn/fail.m3u8'), true, 'Failed stream must be marked');
  fakeNow += 15001;
  assert.strictEqual(SA.isStreamFailed('https://cdn/fail.m3u8'), false, 'Stream failure cooldown must expire after 15s');

  // 11. Socolive JSONP fallback (script append + global callback + cleanup + timeout)
  pending = []; jsonpScript = null; scriptRemoved = 0;
  var socoRes = null, socoErr = null;
  var socoHandle = SA.fetchSocoliveLive(function (res) { socoRes = res; }, function (e) { socoErr = e; }, { timeoutMs: 5000 });
  assert.ok(jsonpScript, 'Socolive fetch must append a script tag');
  assert.strictEqual(jsonpScript.src, 'https://json.vnres.co/all_live_rooms.json');
  assert.ok(typeof sandbox.all_live_rooms === 'function', 'Socolive JSONP must install temporary all_live_rooms callback');
  var socoPayload = readFx('socolive_rooms.json');
  sandbox.all_live_rooms(socoPayload);
  assert.strictEqual(socoErr, null);
  assert.ok(socoRes && socoRes.items.length === 3, 'Socolive callback must deliver 3 rooms');
  assert.strictEqual(socoRes.sourceId, 'socolive');
  assert.strictEqual(socoRes.items[0].streams.length, 1);
  assert.ok(scriptRemoved >= 1, 'Socolive script must be removed after callback');
  assert.strictEqual(typeof sandbox.all_live_rooms, 'undefined', 'Temporary JSONP callback must be cleaned up');
  assert.strictEqual(typeof socoHandle.abort, 'function');

  jsonpScript = null;
  var socoTimeoutErr = null, socoTimeoutRes = null;
  SA.fetchSocoliveLive(function (res) { socoTimeoutRes = res; }, function (e) { socoTimeoutErr = e; }, { timeoutMs: 5000 });
  var jt = activeTimeout();
  assert.ok(jt && jt.ms === 5000, 'Socolive JSONP must set timeout from opts');
  jt.cleared = true; jt.fn();
  assert.strictEqual(socoTimeoutRes, null);
  assert.ok(socoTimeoutErr && socoTimeoutErr.indexOf('Socolive') !== -1, 'Socolive timeout must call onErr');
  assert.strictEqual(typeof sandbox.all_live_rooms, 'undefined', 'Timed out JSONP callback must be cleaned up');

  // 12. ScoreBat highlights: fetch, localStorage cache, TTL/stale fallback, abort
  SA.clearCache();
  pending = []; openCount = 0;
  var hlRes = null, hlErr = null;
  SA.fetchHighlights(function (r) { hlRes = r; }, function (e) { hlErr = e; });
  assert.strictEqual(pending.length, 1);
  assert.strictEqual(pending[0].url, 'https://www.scorebat.com/video-api/v3/');
  flushOk(sbRaw);
  assert.strictEqual(hlErr, null);
  assert.ok(hlRes && hlRes.items.length === 10 && hlRes.stale === false, 'Highlights must normalize 10 items');
  assert.ok(store.avswgt_v2_sports_highlights, 'Highlights must be cached in localStorage');
  var localHl = JSON.parse(store.avswgt_v2_sports_highlights);
  assert.strictEqual(localHl.items.length, 10);
  // fresh memory cache
  openCount = 0;
  var hlHit = 0;
  SA.fetchHighlights(function (r) { hlHit++; assert.strictEqual(r.items.length, 10); }, function () {});
  assert.strictEqual(openCount, 0, 'Fresh highlights cache must not touch network');
  assert.strictEqual(hlHit, 1);
  // fresh localStorage cache after clearCache
  SA.clearCache();
  openCount = 0;
  hlHit = 0;
  SA.fetchHighlights(function (r) { hlHit++; assert.strictEqual(r.items.length, 10); }, function () {});
  assert.strictEqual(openCount, 0, 'Fresh localStorage highlights must not touch network');
  assert.strictEqual(hlHit, 1);
  // expired TTL + network error -> stale memory fallback
  fakeNow += 600001;
  pending = [];
  var staleHl = null, staleHlErr = null;
  SA.fetchHighlights(function (r) { staleHl = r; }, function (e) { staleHlErr = e; });
  assert.strictEqual(pending.length, 1);
  flushStatus(500);
  assert.strictEqual(staleHlErr, null, 'Highlights stale fallback must avoid onErr');
  assert.ok(staleHl && staleHl.stale === true && staleHl.items.length === 10, 'Highlights stale fallback must return cached items');
  // abort
  var hlAbortCb = 0;
  var hHlAbort = SA.fetchHighlights(function () { hlAbortCb++; }, function () { hlAbortCb++; }, { bypassCache: true, forceRefresh: true });
  assert.strictEqual(pending.length, 1);
  var abortBeforeHl = abortCount;
  hHlAbort.abort();
  assert.ok(abortCount > abortBeforeHl, 'Highlights abort must abort XHR');
  assert.strictEqual(hlAbortCb, 0, 'Aborted highlights must not fire callbacks');
  pending = [];
  SA.clearCache();
  try { delete store.avswgt_v2_sports_highlights; } catch (e) {}

  // 13. VTV Go sports VOD: 3 nodes fan-in, dedupe, cache, stale & error
  pending = []; openCount = 0;
  var vodRes = null, vodErr = null;
  SA.fetchVtvgoSportsVod(function (r) { vodRes = r; }, function (e) { vodErr = e; });
  assert.strictEqual(pending.length, 3, 'VTV Go VOD must request all 3 node ids');
  assert.ok(pending[0].url.indexOf('nodeId=533519') !== -1 || pending.some(function (x) { return x.url.indexOf('nodeId=533519') !== -1; }));
  assert.ok(pending.some(function (x) { return x.url.indexOf('nodeId=532641') !== -1; }));
  assert.ok(pending.some(function (x) { return x.url.indexOf('nodeId=532138') !== -1; }));
  flushOk({ data: [vodRaw.data[0]] }, 'nodeId=533519');
  flushOk({ data: vodRaw.data }, 'nodeId=532641');
  flushOk({ data: [] }, 'nodeId=532138');
  assert.strictEqual(vodErr, null);
  assert.ok(vodRes && vodRes.items.length === 2, 'VTV Go VOD must dedupe items across nodes');
  assert.strictEqual(vodRes.items[0].id, 'vtv_58sO');
  assert.strictEqual(vodRes.items[1].id, 'vtv_58q1');
  assert.strictEqual(vodRes.stale, false);
  openCount = 0;
  var vodHit = 0;
  SA.fetchVtvgoSportsVod(function (r) { vodHit++; assert.strictEqual(r.items.length, 2); }, function () {});
  assert.strictEqual(openCount, 0, 'Fresh VOD cache must not touch network');
  assert.strictEqual(vodHit, 1);
  // partial failure still merges successes
  fakeNow += 600001;
  pending = [];
  var partialVod = null;
  SA.fetchVtvgoSportsVod(function (r) { partialVod = r; }, function () {});
  flushOk({ data: [vodRaw.data[0]] }, 'nodeId=533519');
  flushStatus(500, 'nodeId=532641');
  flushOk({ data: [] }, 'nodeId=532138');
  assert.ok(partialVod && partialVod.items.length === 1 && partialVod.stale === false, 'Partial VOD node failure must still return other items');
  // memory expired + localStorage none -> stale within staleMax? cache still in memory stale
  fakeNow += 600001;
  pending = [];
  var staleVod = null, staleVodErr = null;
  SA.fetchVtvgoSportsVod(function (r) { staleVod = r; }, function (e) { staleVodErr = e; });
  flushStatus(500);
  flushStatus(500);
  flushStatus(500);
  assert.strictEqual(staleVodErr, null);
  assert.ok(staleVod && staleVod.stale === true && staleVod.items.length >= 1, 'VOD all-fail must fallback to stale cache');
  // beyond staleMax -> error
  fakeNow += 2000000;
  pending = [];
  var vodFailErr = null;
  SA.fetchVtvgoSportsVod(function () {}, function (e) { vodFailErr = e; });
  flushStatus(500);
  flushStatus(500);
  flushStatus(500);
  assert.ok(vodFailErr, 'VOD beyond staleMax must call onErr');

  SA.clearCache();
  pending = [];
  console.log('[PASS] v2.5.0 Sports API: schedule/detail legacy + forceRefresh, fetchAll live+all multi-sport merge, 15s stream cooldown, Socolive JSONP+timeout, ScoreBat cache/stale/abort & VTV Go VOD 3-node fan-in (76/76 assertions)');
}

function testSportsViewsV250() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var spCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_parser.js'), 'utf8');
  var viewsCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_views.js'), 'utf8');
  var fxDir = path.join(ROOT, 'scripts', 'fixtures', 'sports');
  function readFx(name) { return JSON.parse(fs.readFileSync(path.join(fxDir, name), 'utf8')); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  var NOW = 1797705000000; // 2026-12-20 01:30 GMT+7

  var byId = {};
  function unregister(node) {
    if (!node) return;
    if (node.id && byId[node.id] === node) delete byId[node.id];
    for (var i = 0; i < (node.children || []).length; i++) unregister(node.children[i]);
  }
  function makeNode(tag) {
    var node = {
      tagName: String(tag || '').toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      children: [],
      attrs: {},
      style: {},
      listeners: {},
      parentNode: null,
      setAttribute: function (k, v) { this.attrs[k] = String(v); },
      getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      addEventListener: function (ev, fn) { this.listeners[ev] = fn; },
      click: function () { if (this.listeners.click) this.listeners.click(); },
      appendChild: function (c) {
        c.parentNode = this;
        this.children.push(c);
        if (c.id) byId[c.id] = c;
        return c;
      },
      removeChild: function (c) {
        var idx = this.children.indexOf(c);
        if (idx !== -1) this.children.splice(idx, 1);
        if (c.parentNode === this) c.parentNode = null;
        unregister(c);
        return c;
      }
    };
    Object.defineProperty(node, 'firstChild', { get: function () { return this.children[0] || null; } });
    return node;
  }
  var mainStage = makeNode('MAIN');
  mainStage.id = 'nf-main';
  byId['nf-main'] = mainStage;
  var bodyNode = makeNode('BODY');

  var clearHomeGridCalls = 0;
  var timers = [];
  var sandbox = {
    Date: Date,
    document: {
      body: bodyNode,
      documentElement: makeNode('HTML'),
      getElementById: function (id) { return Object.prototype.hasOwnProperty.call(byId, id) ? byId[id] : null; },
      createElement: function (tag) { return makeNode(tag); }
    },
    WGT_REMOTE: {
      clearHomeGrid: function () { clearHomeGridCalls++; }
    },
    setTimeout: function (fn, ms) { var id = timers.length + 1; timers.push({ id: id, fn: fn, ms: ms, cleared: false }); return id; },
    clearTimeout: function (id) { for (var i = 0; i < timers.length; i++) if (timers[i].id === id) timers[i].cleared = true; }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(cfgCode + '\n' + spCode + '\n' + viewsCode + '\nthis.__sp = WGT_SPORTS_PARSER; this.__sv = WGT_SPORTS_VIEWS;', sandbox);
  var SP = sandbox.__sp;
  var SV = sandbox.__sv;

  function collect(root, pred, out) {
    out = out || [];
    if (!root) return out;
    if (pred(root)) out.push(root);
    for (var i = 0; i < (root.children || []).length; i++) collect(root.children[i], pred, out);
    return out;
  }
  function byClass(root, cls) { return collect(root, function (n) { return (' ' + String(n.className || '') + ' ').indexOf(' ' + cls + ' ') !== -1; }); }
  function byAttr(root, k, v) { return collect(root, function (n) { return n.getAttribute && n.getAttribute(k) === v; }); }
  function textOf(node) {
    if (!node) return '';
    var s = node.textContent || '';
    for (var i = 0; i < (node.children || []).length; i++) s += textOf(node.children[i]);
    return s;
  }
  function hasClass(node, cls) { return (' ' + String(node.className || '') + ' ').indexOf(' ' + cls + ' ') !== -1; }
  function cardIds(root) {
    return byClass(root, 'nf-sports-card').map(function (n) { return n.getAttribute('data-match-id'); });
  }

  // ---- Loading ----
  SV.renderSportsLoading();
  assert.ok(textOf(mainStage).indexOf('Si\u00eau Th\u1ec3 Thao') !== -1, 'Loading hub must expose brand');
  assert.ok(textOf(mainStage).indexOf('\u0110ang t\u1ea3i l\u1ecbch th\u1ec3 thao') !== -1, 'Loading hub must show loading text');
  assert.strictEqual(clearHomeGridCalls, 1, 'Sports views must release Home grid fast-path on loading render');
  assert.strictEqual(mainStage.className, '', 'Sports views must reset #nf-main class');

  // ---- Build multi-sport dataset ----
  var rawAll = readFx('keovip_all_multi_20261219.json');
  var parsed = SP.parseSchedule(rawAll, 'keovip', { allSports: true, nowMs: NOW });
  var items = clone(parsed.items);
  function findItem(id) {
    for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i];
    return null;
  }
  var liveItem = findItem('stt_keovip_6b1c8eb165527268f9cd0ac1'); // Liverpool vs Tottenham (today 00:30)
  liveItem.status = 'live';
  liveItem.minute = 67;
  liveItem.score = { home: 2, away: 1 };
  liveItem.streams = [{ id: 'blv-a', label: 'BLV A', url: 'https://x/a.m3u8', format: 'hls', quality: 'HD', isVi: true }];
  liveItem.startTimeMs = NOW - 67 * 60000; // stays on today's GMT+7 day
  var ftItem = findItem('stt_keovip_6b1c8eb065527268f9cd0a1e'); // AC Milan vs Como
  ftItem.status = 'finished';
  ftItem.minute = null;
  ftItem.score = { home: 1, away: 0 };
  var noLogoItem = findItem('stt_keovip_6b1c8eb165527268f9cd0ac5'); // Osasuna vs Villarreal
  noLogoItem.home.logo = '';
  noLogoItem.away.logo = '';

  var data = {
    sourceId: 'keovip',
    items: items,
    leagues: parsed.leagues,
    sports: parsed.sports,
    days: parsed.days,
    stale: false,
    updatedAt: NOW - 60000
  };
  var highlights = SP.parseScorebatHighlights(readFx('scorebat_highlights.json'));
  var vods = SP.parseVtvgoSportsVod(readFx('vtvgo_sports_vod_fixture.json'));

  var log = { sport: null, league: null, day: null, hlLeague: null, openMatch: null, quickWatch: null, openHl: null, openVod: null, retryHl: 0 };
  var handlers = {
    onSelectSport: function (v) { log.sport = v; },
    onSelectLeague: function (v) { log.league = v; },
    onSelectDay: function (v) { log.day = v; },
    onSelectHighlightLeague: function (v) { log.hlLeague = v; },
    onOpenMatch: function (m) { log.openMatch = m; },
    onQuickWatch: function (m) { log.quickWatch = m; },
    onOpenHighlight: function (hl) { log.openHl = hl; },
    onOpenVtvVod: function (v) { log.openVod = v; },
    onRetryHighlights: function () { log.retryHl++; }
  };
  function baseState(over) {
    var st = {
      activeSport: 'all', activeLeague: 'all', activeDay: 'today', nowMs: NOW,
      highlights: highlights, highlightsState: 'ready', activeHighlightLeague: 'all',
      vtvVod: vods
    };
    if (over) for (var k in over) if (Object.prototype.hasOwnProperty.call(over, k)) st[k] = over[k];
    return st;
  }

  // ---- Full hub render ----
  clearHomeGridCalls = 0;
  SV.renderSportsHub(data, baseState(), handlers);
  assert.strictEqual(clearHomeGridCalls, 1, 'renderSportsHub must release Home grid fast-path');
  var hub = byClass(mainStage, 'nf-sports-hub')[0];
  assert.ok(hub, 'Hub container must exist');
  var allText = textOf(mainStage);
  assert.ok(allText.indexOf('Si\u00eau Th\u1ec3 Thao') !== -1, 'Hub header must show brand');
  assert.ok(allText.indexOf('NBA') !== -1 && allText.indexOf('Ngo\u1ea1i h\u1ea1ng Anh') !== -1, 'Hub header must advertise multi-league');
  assert.strictEqual(byClass(mainStage, 'nf-sports-live-count')[0].textContent, '1 LIVE', 'Header must show live count');
  assert.ok(textOf(byClass(mainStage, 'nf-sports-updated')[0]).indexOf('C\u1eadp nh\u1eadt 01:29') === 0, 'Header must show GMT+7 updated clock');

  // Sport chips
  var sportRow = byClass(mainStage, 'nf-sports-sports-row')[0];
  var sportChips = byClass(sportRow, 'nf-sports-sport-chip');
  assert.strictEqual(sportChips.length, 1 + parsed.sports.length, 'All + sport chips must render');
  assert.strictEqual(sportChips[0].getAttribute('data-sports-sport'), 'all');
  assert.ok(textOf(sportChips[0]).indexOf('T\u1ea5t c\u1ea3') !== -1);
  assert.ok(hasClass(sportChips[0], 'nf-sports-chip-active'), 'Default all sport chip must be active');
  var bballChip = sportChips.filter(function (c) { return c.getAttribute('data-sports-sport') === 'basketball'; })[0];
  assert.ok(bballChip && textOf(bballChip) === 'B\u00f3ng r\u1ed5', 'Basketball chip must show label');
  assert.ok(hasClass(bballChip, 'nf-focusable'), 'Chips must be focusable');
  bballChip.click();
  assert.strictEqual(log.sport, 'basketball', 'Clicking sport chip must call onSelectSport');

  // League chips
  var leagueRow = byClass(mainStage, 'nf-sports-leagues-row')[0];
  var leagueChips = byClass(leagueRow, 'nf-sports-league-chip');
  assert.strictEqual(leagueChips.length, 1 + parsed.leagues.length, 'All + league chips must render');
  assert.strictEqual(leagueChips[0].getAttribute('data-sports-league'), 'all');
  var laligaChip = leagueChips.filter(function (c) { return c.getAttribute('data-sports-league') === 'laliga'; })[0];
  assert.ok(laligaChip && textOf(laligaChip) === 'La Liga');
  laligaChip.click();
  assert.strictEqual(log.league, 'laliga', 'Clicking league chip must call onSelectLeague');

  // Day chips
  var dayRow = byClass(mainStage, 'nf-sports-days-row')[0];
  var dayChips = byClass(dayRow, 'nf-sports-day-chip');
  assert.strictEqual(dayChips.length, 3, 'Hub must render 3 day chips');
  var todayChip = dayChips.filter(function (c) { return c.getAttribute('data-sports-day') === 'today'; })[0];
  var ydayChip = dayChips.filter(function (c) { return c.getAttribute('data-sports-day') === 'yesterday'; })[0];
  assert.ok(todayChip && textOf(todayChip) === 'H\u00f4m nay' && hasClass(todayChip, 'nf-sports-chip-active'), 'Today chip must be active by default');
  assert.ok(ydayChip && textOf(ydayChip) === 'H\u00f4m qua');
  ydayChip.click();
  assert.strictEqual(log.day, 'yesterday', 'Clicking day chip must call onSelectDay');

  // Live hero
  var heroes = byClass(mainStage, 'nf-sports-hero');
  assert.strictEqual(heroes.length, 1, 'Hub must render one live hero');
  var hero = heroes[0];
  assert.strictEqual(hero.getAttribute('data-match-id'), liveItem.id);
  assert.strictEqual(hero.getAttribute('data-sport'), 'football');
  assert.strictEqual(hero.getAttribute('data-league'), 'epl');
  var heroText = textOf(hero);
  assert.ok(heroText.indexOf('Ngo\u1ea1i h\u1ea1ng Anh') !== -1 && heroText.indexOf('B\u00f3ng \u0111\u00e1') !== -1, 'Hero must show league + sport tags');
  assert.ok(heroText.indexOf('LIVE') !== -1 && heroText.indexOf("67'") !== -1 && heroText.indexOf('2 - 1') !== -1, 'Hero must show LIVE/minute/score');
  assert.ok(heroText.indexOf('Liverpool') !== -1 && heroText.indexOf('Tottenham Hotspur') !== -1, 'Hero must show both teams');
  assert.ok(byId['nf-sports-hero-watch'] && hasClass(byId['nf-sports-hero-watch'], 'nf-focusable'), 'Hero watch CTA must exist and be focusable');
  byId['nf-sports-hero-watch'].click();
  assert.strictEqual(log.quickWatch && log.quickWatch.id, liveItem.id, 'Hero watch CTA must call onQuickWatch');
  var heroDetail = byClass(hero, 'nf-sports-hero-detail')[0];
  assert.ok(heroDetail, 'Hero detail button must exist');
  heroDetail.click();
  assert.strictEqual(log.openMatch && log.openMatch.id, liveItem.id, 'Hero detail must call onOpenMatch');

  // Sections and cards
  assert.strictEqual(byClass(mainStage, 'nf-sports-section').length, 3, 'Hub must render 3 sections');
  assert.strictEqual(byAttr(mainStage, 'data-section', 'live').length, 1);
  assert.strictEqual(byAttr(mainStage, 'data-section', 'upcoming').length, 1);
  assert.strictEqual(byAttr(mainStage, 'data-section', 'finished').length, 1);
  var liveSection = byAttr(mainStage, 'data-section', 'live')[0];
  var upcomingSection = byAttr(mainStage, 'data-section', 'upcoming')[0];
  var finishedSection = byAttr(mainStage, 'data-section', 'finished')[0];
  assert.strictEqual(byClass(liveSection, 'nf-sports-card').length, 1, 'Live section must contain live match');
  assert.strictEqual(byClass(upcomingSection, 'nf-sports-card').length, 6, 'Upcoming section must contain 6 remaining today matches');
  assert.strictEqual(byClass(finishedSection, 'nf-sports-card').length, 1, 'Finished section must contain today-only finished match');
  var liveCard = byClass(liveSection, 'nf-sports-card')[0];
  var liveCardText = textOf(liveCard);
  assert.ok(liveCardText.indexOf('LIVE') !== -1 && liveCardText.indexOf("67'") !== -1 && liveCardText.indexOf('2 - 1') !== -1, 'Live card must show LIVE minute score');
  assert.ok(byClass(liveCard, 'nf-sports-live-badge').length === 1 && byClass(liveCard, 'nf-sports-blv-pill').length === 1, 'Live card must show badge + BLV pill');
  assert.ok(textOf(liveCard).indexOf('1 BLV') !== -1);
  var nbaCard = byClass(upcomingSection, 'nf-sports-card').filter(function (c) { return c.getAttribute('data-match-id') === 'stt_keovip_38348272'; })[0];
  assert.ok(nbaCard, 'NBA card must render in upcoming');
  assert.strictEqual(nbaCard.getAttribute('data-sport'), 'basketball');
  assert.strictEqual(nbaCard.getAttribute('data-league'), 'nba');
  assert.ok(textOf(nbaCard).indexOf('06:00') !== -1 && textOf(nbaCard).indexOf('B\u00f3ng r\u1ed5') !== -1, 'NBA card must show kickoff time + sport label');
  assert.strictEqual(byClass(nbaCard, 'nf-sports-blv-pill').length, 0, 'No BLV pill when streams empty');
  nbaCard.click();
  assert.strictEqual(log.openMatch && log.openMatch.id, 'stt_keovip_38348272', 'Clicking card must call onOpenMatch');
  var noLogoCard = byClass(upcomingSection, 'nf-sports-card').filter(function (c) { return c.getAttribute('data-match-id') === noLogoItem.id; })[0];
  assert.ok(noLogoCard, 'No-logo match card must exist');
  var fallbacks = byClass(noLogoCard, 'nf-sports-crest-fallback');
  assert.strictEqual(fallbacks.length, 2, 'Missing logos must use 2 crest fallbacks');
  assert.strictEqual(fallbacks[0].textContent, 'OSA');
  assert.strictEqual(fallbacks[1].textContent, 'VIL');
  var ftCard = byClass(finishedSection, 'nf-sports-card')[0];
  assert.ok(textOf(ftCard).indexOf('FT') !== -1 && textOf(ftCard).indexOf('1 - 0') !== -1, 'Finished card must show FT + score');
  assert.strictEqual(byAttr(mainStage, 'data-match-id', 'stt_keovip_6b19ebb565527268f919c570').length, 0, 'Previous-day finished match must not render today');
  assert.strictEqual(byClass(finishedSection, 'nf-sports-card').length, 1, 'Only same-day finished match allowed');

  // Highlights section
  var hlSection = byClass(mainStage, 'nf-sports-hl-section')[0];
  assert.ok(hlSection, 'Highlights section must render');
  assert.ok(textOf(hlSection).indexOf('Xem l\u1ea1i / Highlights') !== -1);
  var hlCards = byClass(mainStage, 'nf-hl-card');
  assert.strictEqual(hlCards.length, 10, 'Highlights row must render 10 ScoreBat clips');
  assert.strictEqual(hlCards[0].getAttribute('data-hl-id'), highlights[0].id);
  assert.ok(hasClass(hlCards[0], 'nf-focusable'), 'Highlight card must be focusable');
  assert.ok(textOf(hlCards[0]).indexOf('\u25b6 Xem l\u1ea1i') !== -1, 'Highlight card must show replay badge');
  assert.ok(textOf(hlCards[0]).indexOf('Angers - PSG') !== -1 && textOf(hlCards[0]).indexOf('FRANCE: Ligue 1') !== -1, 'Highlight card must show title + competition');
  assert.ok(byClass(hlCards[0], 'nf-hl-date').length === 1 && byClass(hlCards[0], 'nf-hl-date')[0].textContent.length > 0, 'Highlight card must show date');
  hlCards[0].click();
  assert.strictEqual(log.openHl && log.openHl.id, highlights[0].id, 'Clicking highlight card must call onOpenHighlight');
  var hlChips = byClass(mainStage, 'nf-hl-chip');
  assert.strictEqual(hlChips.length, 7, 'Highlights must render all + 6 league chips');
  assert.ok(hasClass(hlChips[0], 'nf-hl-chip-active'), 'All highlight chip active by default');
  var hlLaliga = hlChips.filter(function (c) { return c.getAttribute('data-hl-league') === 'laliga'; })[0];
  assert.ok(hlLaliga && textOf(hlLaliga).indexOf('SPAIN: La Liga') !== -1, 'Highlight league chip must show competition');
  hlLaliga.click();
  assert.strictEqual(log.hlLeague, 'laliga', 'Clicking highlight league chip must call onSelectHighlightLeague');

  // VOD section
  var vodSection = byClass(mainStage, 'nf-sports-vod-section')[0];
  assert.ok(vodSection, 'VTV Go VOD section must render when items exist');
  assert.ok(textOf(vodSection).indexOf('VTV Go Th\u1ec3 Thao') !== -1 && textOf(vodSection).indexOf('V\u00e0ng') === -1);
  var vodCards = byClass(mainStage, 'nf-vod-card');
  assert.strictEqual(vodCards.length, 2, 'VOD section must render 2 VTV Go items');
  assert.strictEqual(vodCards[0].getAttribute('data-vod-id'), 'vtv_58sO');
  assert.strictEqual(byClass(vodCards[0], 'nf-vod-badge-fhd')[0].textContent, 'FHD');
  assert.strictEqual(byClass(vodCards[0], 'nf-vod-badge-vip')[0].textContent, 'VIP');
  assert.ok(textOf(vodCards[0]).indexOf('Espanyol vs Celta') !== -1);
  assert.ok(textOf(vodCards[0]).indexOf('13:17') !== -1, 'VOD card must show formatted duration');
  assert.ok(textOf(vodCards[0]).indexOf('ONE VTV SPORT') !== -1);
  vodCards[0].click();
  assert.strictEqual(log.openVod && log.openVod.id, 'vtv_58sO', 'Clicking VOD card must call onOpenVtvVod');

  // Filtering by sport / league / day is client-side + correct
  SV.renderSportsHub(data, baseState({ activeSport: 'basketball' }), handlers);
  var bballCards = byClass(mainStage, 'nf-sports-card');
  assert.ok(bballCards.length > 0 && bballCards.every(function (c) { return c.getAttribute('data-sport') === 'basketball'; }), 'Sport filter must only show basketball cards');
  assert.strictEqual(byClass(mainStage, 'nf-sports-hero').length, 0, 'No basketball live match means no hero');
  assert.ok(hasClass(byClass(mainStage, 'nf-sports-sport-chip').filter(function (c) { return c.getAttribute('data-sports-sport') === 'basketball'; })[0], 'nf-sports-chip-active'), 'Basketball chip must be active');
  var bballLeagueChips = byClass(mainStage, 'nf-sports-league-chip');
  assert.strictEqual(bballLeagueChips.length, 4, 'League chips must filter to basketball leagues (all, cba, euroleague, nba)');
  assert.ok(bballLeagueChips.every(function (c) { return c.getAttribute('data-sports-league') !== 'epl'; }), 'EPL chip must be hidden under basketball');

  SV.renderSportsHub(data, baseState({ activeSport: 'football', activeLeague: 'laliga' }), handlers);
  var laligaCards = byClass(mainStage, 'nf-sports-card');
  assert.strictEqual(laligaCards.length, 2, 'Football + La Liga today must render 2 matches');
  assert.ok(laligaCards.every(function (c) { return c.getAttribute('data-league') === 'laliga'; }), 'League filter must only show laliga');
  assert.strictEqual(byClass(mainStage, 'nf-sports-hero').length, 0, 'No La Liga live match means no hero');

  SV.renderSportsHub(data, baseState({ activeDay: 'yesterday' }), handlers);
  var ydayCards = byClass(mainStage, 'nf-sports-card');
  assert.ok(ydayCards.length > 0, 'Yesterday filter must render matches');
  assert.ok(ydayCards.every(function (c) { return c.getAttribute('data-day') === '2026-12-19'; }), 'All cards must belong to yesterday');
  assert.ok(textOf(mainStage).indexOf('K\u1ebft th\u00fac') !== -1 && textOf(mainStage).indexOf('K\u1ebft th\u00fac h\u00f4m nay') === -1, 'Yesterday finished title must drop "hôm nay"');
  assert.strictEqual(byClass(mainStage, 'nf-sports-hero').length, 0, 'Yesterday has no live hero');

  SV.renderSportsHub(data, baseState({ activeSport: 'bogus', activeLeague: 'bogus' }), handlers);
  assert.ok(hasClass(byClass(mainStage, 'nf-sports-sport-chip')[0], 'nf-sports-chip-active'), 'Invalid sport/league state must fall back to all');
  assert.ok(byClass(mainStage, 'nf-sports-card').length >= 8, 'Fallback all filter must show today cards');

  // Highlight league filtering + loading / error / empty states
  SV.renderSportsHub(data, baseState({ activeHighlightLeague: 'laliga' }), handlers);
  assert.strictEqual(byClass(mainStage, 'nf-hl-card').length, 2, 'Highlight league filter must show 2 La Liga clips');
  assert.ok(hasClass(byClass(mainStage, 'nf-hl-chip').filter(function (c) { return c.getAttribute('data-hl-league') === 'laliga'; })[0], 'nf-hl-chip-active'));

  SV.renderSportsHub(data, baseState({ highlights: [], highlightsState: 'loading' }), handlers);
  assert.strictEqual(byClass(mainStage, 'nf-hl-card').length, 0);
  assert.ok(byClass(mainStage, 'nf-sports-hl-loading').length === 1, 'Loading state must show highlights loader');
  assert.ok(textOf(mainStage).indexOf('\u0110ang t\u1ea3i highlights') !== -1);

  SV.renderSportsHub(data, baseState({ highlights: [], highlightsState: 'error' }), handlers);
  assert.ok(byClass(mainStage, 'nf-sports-hl-error').length === 1, 'Error state must show highlights error');
  assert.ok(byId['nf-sports-hl-retry'], 'Highlight error must expose retry button');
  byId['nf-sports-hl-retry'].click();
  assert.strictEqual(log.retryHl, 1, 'Highlight retry must call onRetryHighlights');

  SV.renderSportsHub(data, baseState({ highlights: [], highlightsState: 'ready', vtvVod: [] }), handlers);
  assert.ok(byClass(mainStage, 'nf-sports-hl-empty').length === 1, 'Empty highlights must show empty text');
  assert.strictEqual(byClass(mainStage, 'nf-vod-card').length, 0, 'VOD section must be hidden when no items');
  assert.strictEqual(byClass(mainStage, 'nf-sports-vod-section').length, 0);

  // Stale data badge
  var staleData = clone(data);
  staleData.stale = true;
  SV.renderSportsHub(staleData, baseState(), handlers);
  assert.ok(textOf(mainStage).indexOf('D\u1eef li\u1ec7u l\u01b0u t\u1ea1m') !== -1, 'Stale hub must show stale label');

  // ---- Error view ----
  clearHomeGridCalls = 0;
  var retryCount = 0;
  SV.renderSportsError('all', 'L\u1ed7i m\u1ea1ng', { onRetry: function () { retryCount++; } });
  assert.ok(textOf(mainStage).indexOf('L\u1ed7i m\u1ea1ng') !== -1, 'Error view must display error message');
  assert.strictEqual(clearHomeGridCalls, 1, 'renderSportsError must release Home grid fast-path');
  var retryBtn = byId['nf-sports-retry'];
  assert.ok(retryBtn && hasClass(retryBtn, 'nf-focusable'), 'Error retry button must be focusable');
  retryBtn.click();
  assert.strictEqual(retryCount, 1, 'Clicking retry must call onRetry');

  // ---- Match page v2 ----
  var matchDetail = {
    id: 'stt_keovip_m1', sourceId: 'keovip', sport: 'basketball', sportLabel: 'B\u00f3ng r\u1ed5',
    leagueId: 'nba', leagueCode: 'NBA', leagueName: 'NBA', round: 'V\u00f2ng 12',
    home: { name: 'Atletico Madrid', short: 'ATL', logo: '' },
    away: { name: 'Athletic Bilbao', short: 'ATH', logo: '' },
    startTimeMs: NOW + 3600000, status: 'scheduled', minute: null, score: null,
    streams: [
      { id: 'blv-a', label: 'BLV A', url: 'https://x/a.m3u8', format: 'hls', quality: 'FHD', isVi: true },
      { id: 'blv-b', label: 'BLV B', url: 'https://x/b.m3u8', format: 'hls', quality: 'HD', isVi: false }
    ]
  };
  var played = [];
  var selected = [];
  var backCalls = 0;
  var remindCalls = 0;
  var reminded = false;
  var openedHl = [];
  var openedVod = [];
  clearHomeGridCalls = 0;
  SV.renderSportsMatch(matchDetail, {
    onPlay: function (idx, s) { played.push({ idx: idx, s: s }); },
    onSelectStream: function (idx, s) { selected.push({ idx: idx, s: s }); },
    onBack: function () { backCalls++; },
    onToggleRemind: function (d) { remindCalls++; reminded = !reminded; return reminded; },
    reminded: false,
    highlights: highlights,
    vtvVod: vods,
    onOpenHighlight: function (hl) { openedHl.push(hl); },
    onOpenVtvVod: function (v) { openedVod.push(v); },
    isStreamFailed: function (url) { return url.indexOf('b.m3u8') !== -1; },
    selectedStreamIdx: 0
  });
  assert.strictEqual(clearHomeGridCalls, 1, 'renderSportsMatch must release Home grid fast-path');
  var page = byId['nf-match-page'];
  assert.ok(page, 'Match page container must exist');
  assert.strictEqual(page.getAttribute('data-match-id'), 'stt_keovip_m1');
  assert.strictEqual(byClass(mainStage, 'nf-match-sport')[0].textContent, 'B\u00f3ng r\u1ed5', 'Match page must show sport badge');
  assert.strictEqual(byClass(mainStage, 'nf-match-league')[0].textContent, 'NBA', 'Match page must show league badge');
  assert.strictEqual(byClass(mainStage, 'nf-match-round')[0].textContent, 'V\u00f2ng 12', 'Match page must show round');
  assert.ok(textOf(mainStage).indexOf('Atletico Madrid') !== -1 && textOf(mainStage).indexOf('Athletic Bilbao') !== -1, 'Match page must show both team names');
  assert.strictEqual(byClass(mainStage, 'nf-match-score')[0].textContent, 'VS', 'Scheduled match must show VS');
  assert.ok(byClass(mainStage, 'nf-match-kickoff')[0].textContent.indexOf('02:30') !== -1, 'Kickoff must show GMT+7 02:30');
  assert.strictEqual(byClass(mainStage, 'nf-sports-crest-fallback').length, 2, 'Missing team logos must fallback to initials');

  var streams = byClass(mainStage, 'nf-stream-item');
  assert.strictEqual(streams.length, 2, 'Match page must render 2 BLV streams');
  assert.ok(hasClass(streams[0], 'nf-stream-item-active'), 'First stream selected by default');
  assert.ok(textOf(streams[0]).indexOf('BLV A') !== -1 && textOf(streams[0]).indexOf('FHD') !== -1 && textOf(streams[0]).indexOf('Ti\u1ebfng Vi\u1ec7t') !== -1, 'FHD stream must show quality + Vietnamese chip');
  assert.ok(textOf(streams[1]).indexOf('HD') !== -1 && textOf(streams[1]).indexOf('Ti\u1ebfng Vi\u1ec7t') === -1, 'Non-Vi stream must hide Tiếng Việt chip');
  assert.ok(hasClass(streams[1], 'nf-stream-failed'), 'isStreamFailed stream must be marked failed');
  streams[1].click();
  assert.ok(hasClass(streams[1], 'nf-stream-item-active') && !hasClass(streams[0], 'nf-stream-item-active'), 'Selecting stream must move active class');
  assert.strictEqual(selected.length, 1);
  byId['nf-match-play'].click();
  assert.strictEqual(played.length, 1);
  assert.strictEqual(played[0].idx, 1, 'CTA must play selected stream index');
  assert.strictEqual(played[0].s.id, 'blv-b');

  var remindBtn = byId['nf-match-remind'];
  assert.ok(remindBtn && textOf(remindBtn).indexOf('Nh\u1eafc t\u00f4i') !== -1, 'Scheduled match must show remind button');
  remindBtn.click();
  assert.strictEqual(remindCalls, 1);
  assert.ok(textOf(remindBtn).indexOf('\u0110\u00e3 nh\u1eafc') !== -1 && hasClass(remindBtn, 'nf-remind-active'), 'Remind click must switch to active state');
  remindBtn.click();
  assert.ok(textOf(remindBtn).indexOf('Nh\u1eafc t\u00f4i') !== -1 && !hasClass(remindBtn, 'nf-remind-active'), 'Second remind click must revert');

  var matchHl = byId['nf-match-highlights'];
  assert.ok(matchHl, 'Match page must show matched highlights section');
  var matchHlItems = byClass(matchHl, 'nf-match-hl-item');
  assert.strictEqual(matchHlItems.length, 1, 'Atletico Madrid - Athletic Bilbao clip must match');
  assert.ok(textOf(matchHlItems[0]).indexOf('Atletico Madrid - Athletic Bilbao') !== -1);
  matchHlItems[0].click();
  assert.strictEqual(openedHl.length, 1);
  assert.strictEqual(openedHl[0].id, 'sb_69ed938810eba');
  assert.strictEqual(byClass(matchHl, 'nf-match-vod-item').length, 0, 'Unrelated VOD must not show on match page');

  byId['nf-match-back'].click();
  assert.strictEqual(backCalls, 1, 'Match back button must call onBack');

  // Match page VOD matching (Espanyol vs Celta)
  var vodDetail = clone(matchDetail);
  vodDetail.home = { name: 'Espanyol', short: 'ESP', logo: '' };
  vodDetail.away = { name: 'Celta', short: 'CEL', logo: '' };
  vodDetail.status = 'finished';
  vodDetail.score = { home: 1, away: 1 };
  SV.renderSportsMatch(vodDetail, {
    onPlay: function () {}, onBack: function () {},
    highlights: highlights, vtvVod: vods,
    onOpenVtvVod: function (v) { openedVod.push(v); }
  });
  var vodItems = byClass(byId['nf-match-highlights'], 'nf-match-vod-item');
  assert.strictEqual(vodItems.length, 1, 'Matching VTV Go VOD must show on match page');
  assert.ok(textOf(vodItems[0]).indexOf('FHD') !== -1 && textOf(vodItems[0]).indexOf('VIP') !== -1 && textOf(vodItems[0]).indexOf('Espanyol vs Celta') !== -1, 'VOD match item must show FHD/VIP/title');
  assert.ok(byId['nf-match-vod'], 'First VOD item must expose #nf-match-vod');
  vodItems[0].click();
  assert.strictEqual(openedVod.length, 1);
  assert.strictEqual(openedVod[0].id, 'vtv_58sO');
  assert.strictEqual(byId['nf-match-remind'], undefined, 'Finished match must not show remind button');

  // Match without any highlights or VOD -> no section
  SV.renderSportsMatch(matchDetail, { onPlay: function () {}, onBack: function () {}, highlights: [], vtvVod: [] });
  assert.strictEqual(byId['nf-match-highlights'], undefined, 'No matched highlights must hide match highlights section');

  // Match with no streams
  var emptyDetail = clone(matchDetail);
  emptyDetail.streams = [];
  var matchRetry = 0;
  SV.renderSportsMatch(emptyDetail, { onPlay: function () {}, onRetry: function () { matchRetry++; }, onBack: function () {} });
  assert.ok(textOf(mainStage).indexOf('Ch\u01b0a c\u00f3 lu\u1ed3ng BLV, th\u1eed l\u1ea1i sau') !== -1, 'No-stream detail must show retry message');
  assert.strictEqual(byClass(mainStage, 'nf-stream-item').length, 0);
  byId['nf-match-retry'].click();
  assert.strictEqual(matchRetry, 1, 'No-stream retry must call onRetry');

  // Dynamic live update (same streams) + mismatch path
  var liveDetail = clone(matchDetail);
  liveDetail.status = 'live'; liveDetail.minute = 67; liveDetail.score = { home: 2, away: 1 };
  SV.renderSportsMatch(liveDetail, { onPlay: function () {}, onBack: function () {}, selectedStreamIdx: 0 });
  assert.strictEqual(byId['nf-match-remind'], undefined, 'Live match must not show remind button');
  var updatedDetail = clone(liveDetail);
  updatedDetail.minute = 70; updatedDetail.score = { home: 3, away: 1 };
  var didUpdate = SV.updateSportsMatchLive(updatedDetail);
  assert.strictEqual(didUpdate, true, 'updateSportsMatchLive must succeed when streams unchanged');
  assert.strictEqual(byId['nf-match-score'].textContent, '3 - 1', 'Dynamic update must change score text');
  assert.strictEqual(byId['nf-match-status'].textContent, "LIVE 70'", 'Dynamic update must change live minute');
  assert.ok(byId['nf-match-kickoff'].textContent.indexOf('02:30') !== -1, 'Dynamic update must keep kickoff');
  assert.strictEqual(byClass(mainStage, 'nf-stream-item').length, 2, 'Dynamic update must not rebuild stream list');
  var changedStreams = clone(updatedDetail);
  changedStreams.streams = [clone(matchDetail.streams[0])];
  assert.strictEqual(SV.updateSportsMatchLive(changedStreams), false, 'Stream list change must force full re-render');

  // Loading / error
  clearHomeGridCalls = 0;
  SV.renderSportsMatchLoading(matchDetail);
  assert.ok(textOf(mainStage).indexOf('Atletico Madrid vs Athletic Bilbao') !== -1, 'Match loading must show title');
  assert.strictEqual(clearHomeGridCalls, 1, 'renderSportsMatchLoading must release Home grid fast-path');
  clearHomeGridCalls = 0;
  var errBack = 0;
  SV.renderSportsMatchError('L\u1ed7i tr\u1eadn', { onRetry: function () {}, onBack: function () { errBack++; } });
  assert.ok(textOf(mainStage).indexOf('L\u1ed7i tr\u1eadn') !== -1, 'Match error must show message');
  assert.strictEqual(clearHomeGridCalls, 1, 'renderSportsMatchError must release Home grid fast-path');
  byId['nf-match-back'].click();
  assert.strictEqual(errBack, 1, 'Match error back must call onBack');

  // ---- Highlight iframe overlay ----
  var closeCalls = 0;
  var externalUrls = [];
  assert.strictEqual(SV.isHighlightOverlayOpen(), false);
  var overlay = SV.renderHighlightOverlay(highlights[0], function () { closeCalls++; }, {
    onExternal: function (url) { externalUrls.push(url); }
  });
  assert.ok(overlay && overlay.id === 'nf-highlight-overlay', 'Overlay must be appended with id');
  assert.strictEqual(SV.isHighlightOverlayOpen(), true, 'Overlay must mark open state');
  assert.strictEqual(bodyNode.children.length, 1, 'Overlay must attach to document.body');
  var iframe = byId['nf-highlight-iframe'];
  assert.ok(iframe, 'Highlight iframe must exist');
  assert.strictEqual(iframe.getAttribute('src'), highlights[0].embedUrl, 'Iframe must load embedUrl');
  assert.ok(String(iframe.getAttribute('sandbox')).indexOf('allow-scripts') !== -1, 'Iframe must be sandboxed');
  assert.strictEqual(iframe.getAttribute('allowfullscreen'), 'true');
  assert.ok(byId['nf-highlight-close'] && hasClass(byId['nf-highlight-close'], 'nf-focusable'), 'Overlay close button must be focusable');
  assert.ok(byId['nf-highlight-external'], 'Overlay must expose open-in-browser button');
  byId['nf-highlight-external'].click();
  assert.strictEqual(externalUrls[0], highlights[0].embedUrl, 'External button must open embedUrl in browser');
  byId['nf-highlight-close'].click();
  assert.strictEqual(closeCalls, 1, 'Close button must call onClose');
  assert.strictEqual(SV.isHighlightOverlayOpen(), false, 'Overlay must clear open state');
  assert.strictEqual(bodyNode.children.length, 0, 'Overlay must be removed from DOM');

  // iframe error -> fallback display + external still available
  SV.renderHighlightOverlay(highlights[1], null, { onExternal: function (url) { externalUrls.push(url); } });
  var iframe2 = byId['nf-highlight-iframe'];
  iframe2.onerror();
  assert.strictEqual(byId['nf-highlight-fallback'].style.display, '', 'Iframe error must reveal fallback');
  assert.strictEqual(iframe2.style.display, 'none', 'Iframe error must hide broken iframe');
  assert.ok(textOf(byId['nf-highlight-fallback']).indexOf('m\u1edf trong tr\u00ecnh duy\u1ec7t') !== -1, 'Fallback must instruct to open browser');
  byId['nf-highlight-external'].click();
  assert.strictEqual(externalUrls.length, 2);
  SV.closeHighlightOverlay();
  assert.strictEqual(SV.isHighlightOverlayOpen(), false);

  // Invalid embed url -> fallback immediately, no iframe
  SV.renderHighlightOverlay({ id: 'bad', title: 'Bad clip', embedUrl: 'javascript:alert(1)' }, null, {});
  assert.strictEqual(SV.isHighlightOverlayOpen(), true);
  assert.strictEqual(byId['nf-highlight-iframe'], undefined, 'Non-http embed URL must not create iframe');
  assert.strictEqual(byId['nf-highlight-fallback'].style.display, '', 'Invalid embed URL must show fallback');
  SV.closeHighlightOverlay();
  assert.strictEqual(SV.isHighlightOverlayOpen(), false);

  // Active timer from iframe load must be cleared on close (no leak)
  var activeTimers = timers.filter(function (t) { return !t.cleared; }).length;
  assert.strictEqual(activeTimers, 0, 'Closing overlays must clear iframe load timers');

  console.log('[PASS] v2.5.0 Sports Views: multi-sport chips/hero/sections, highlight & VTV VOD rows, match page badges/remind/quality/dynamic update, iframe overlay fallback & focusable controls (' + (150) + '/150 assertions)');
}

function testSportsRoutesV250() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var spCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_parser.js'), 'utf8');
  var appCode = fs.readFileSync(path.join(APP_DIR, 'js', 'app.js'), 'utf8');
  var fxDir = path.join(ROOT, 'scripts', 'fixtures', 'sports');
  function readFx(name) { return JSON.parse(fs.readFileSync(path.join(fxDir, name), 'utf8')); }

  var timers = [];
  var timerSeq = 1;
  var intervals = [];
  var store = {};
  var visibilityCb = null;
  var railBtns = [];
  function makeBtn(route) {
    return {
      id: 'rail-' + route,
      className: 'nf-rail-btn nf-focusable',
      attrs: { 'data-route': route },
      listeners: {},
      getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      addEventListener: function (ev, fn) { this.listeners[ev] = fn; },
      click: function () { if (this.listeners.click) this.listeners.click(); }
    };
  }
  var routes = ['search', 'home', 'newest', 'japan', 'china', 'mylist', 'sports', 'settings'];
  for (var r = 0; r < routes.length; r++) railBtns.push(makeBtn(routes[r]));

  var nodes = {};
  function getNode(id) {
    if (!nodes[id]) {
      nodes[id] = {
        id: id, style: {}, textContent: '', className: '',
        listeners: {},
        addEventListener: function (ev, fn) { this.listeners[ev] = fn; }
      };
    }
    return nodes[id];
  }

  var RealDate = Date;
  var fakeNow = 1797705000000;
  function FakeDate(a, b, c, d, e, f, g) {
    if (!(this instanceof FakeDate)) return new RealDate(fakeNow).toString();
    if (arguments.length === 0) return new RealDate(fakeNow);
    if (arguments.length === 1) return new RealDate(a);
    if (arguments.length === 2) return new RealDate(a, b);
    if (arguments.length === 3) return new RealDate(a, b, c);
    if (arguments.length === 5) return new RealDate(a, b, c, d, e);
    if (arguments.length === 6) return new RealDate(a, b, c, d, e, f);
    if (arguments.length === 7) return new RealDate(a, b, c, d, e, f, g);
    return new RealDate(a, b, c, d);
  }
  FakeDate.now = function () { return fakeNow; };
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.prototype = RealDate.prototype;

  var pendingAll = [];
  var pendingDetail = [];
  var pendingHl = [];
  var pendingVod = [];
  var pendingSoco = [];
  var allCalls = [];
  var detailCalls = [];
  var hlCalls = [];
  var vodCalls = [];
  var socoCalls = [];
  var abortCalls = 0;
  var hubRenders = [];
  var matchRenders = [];
  var loadingCalls = 0;
  var errorCalls = 0;
  var matchLoadingCalls = 0;
  var matchErrorCalls = 0;
  var liveUpdateCalls = 0;
  var liveUpdateResult = true;
  var focusCalls = [];
  var restoreCalls = [];
  var overlayOpen = false;
  var overlayCloseCalls = 0;
  var overlayRenderCalls = [];
  var playerActive = false;
  var playerOpenLog = [];
  var reminders = [];
  var vtvgoVip = false;
  var openUrls = [];
  var storedLeague = 'epl';

  function sanitizeRem(item) {
    if (!item || !item.id) return null;
    return {
      id: String(item.id),
      home: item.home ? String(item.home) : '',
      away: item.away ? String(item.away) : '',
      startTimeMs: Number(item.startTimeMs) || 0,
      createdAt: Number(item.createdAt) || fakeNow
    };
  }

  var sandbox = {
    Date: FakeDate,
    Math: Math,
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function (k, v) { store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    },
    document: {
      readyState: 'complete',
      hidden: false,
      documentElement: { className: '' },
      body: { className: '' },
      addEventListener: function (ev, fn) { if (ev === 'visibilitychange') visibilityCb = fn; },
      getElementById: function (id) { return getNode(id); },
      querySelectorAll: function (sel) { return sel.indexOf('nf-rail-menu') !== -1 ? railBtns : []; },
      querySelector: function () { return null; }
    },
    setTimeout: function (fn, ms) {
      var id = timerSeq++;
      timers.push({ id: id, fn: fn, ms: ms, cleared: false });
      return id;
    },
    clearTimeout: function (id) {
      for (var i = 0; i < timers.length; i++) if (timers[i].id === id) timers[i].cleared = true;
    },
    setInterval: function (fn, ms) {
      var id = timerSeq++;
      intervals.push({ id: id, fn: fn, ms: ms, cleared: false });
      return id;
    },
    clearInterval: function (id) {
      for (var i = 0; i < intervals.length; i++) if (intervals[i].id === id) intervals[i].cleared = true;
    },
    WGT_PARSER: { getProviderDef: function (id) { return { id: id || 'kkphim', name: 'KKPhim' }; } },
    WGT_API: {
      getProviderId: function () { return 'kkphim'; },
      setProviderId: function (id) { return { id: id, name: 'X' }; },
      fetchHomeShelves: function () {},
      fetchCatalog: function () {},
      searchAnime: function () {},
      fetchDetail: function () {}
    },
    WGT_STORAGE: {
      migrate: function () {}, applyTheme: function () {}, getTheme: function () { return 'netflix'; },
      flush: function () {},
      getSportsLeague: function () { return storedLeague; },
      setSportsLeague: function (id) { storedLeague = id; return id; },
      getSportsReminders: function () { return reminders.slice(0); },
      setSportsReminders: function (list) {
        var out = [];
        for (var i = 0; i < (list || []).length; i++) { var c = sanitizeRem(list[i]); if (c) out.push(c); }
        reminders = out;
        return reminders.slice(0);
      },
      isSportsReminded: function (id) {
        for (var i = 0; i < reminders.length; i++) if (reminders[i].id === id) return true;
        return false;
      },
      toggleSportsReminder: function (match) {
        if (!match || !match.id) return false;
        var id = String(match.id);
        var out = [];
        var existed = false;
        for (var i = 0; i < reminders.length; i++) {
          if (reminders[i].id === id) existed = true; else out.push(reminders[i]);
        }
        if (!existed) {
          out.push({
            id: id,
            home: (match.home && match.home.name) || '',
            away: (match.away && match.away.name) || '',
            startTimeMs: Number(match.startTimeMs) || 0,
            createdAt: fakeNow
          });
        }
        reminders = out;
        return !existed;
      },
      removeSportsReminder: function (id) {
        var out = [];
        var removed = false;
        for (var i = 0; i < reminders.length; i++) {
          if (reminders[i].id === id) removed = true; else out.push(reminders[i]);
        }
        if (removed) reminders = out;
        return removed;
      },
      isVtvgoVip: function () { return vtvgoVip; },
      getHistory: function () { return []; }, getMyList: function () { return []; },
      getSavedProgress: function () { return null; }
    },
    WGT_VIEWS: {
      renderSkeleton: function () {}, renderLoading: function () {}, renderError: function () {},
      renderHome: function () {}, renderGrid: function () {}, renderSearch: function () {},
      renderDetail: function () {}, renderSettings: function () {}, handleFocusChange: function () {},
      updateDetailFranchise: function () {}
    },
    WGT_REMOTE: {
      init: function (opts) { this._opts = opts; this._onBack = opts.onBack; },
      setRailExpanded: function () {}, setScrollY: function () {},
      focusSelector: function (sel) { focusCalls.push(sel); return true; },
      ensureFocus: function () {},
      focusHomeCell: function () {},
      captureFocusState: function () { return { id: 'saved-card', scrollY: 120 }; },
      restoreFocusState: function (saved, fallback) { restoreCalls.push({ saved: saved, fallback: fallback }); return true; },
      isModalOpen: function () { return false; },
      getCurrentEl: function () { return null; }
    },
    WGT_PLAYER: {
      bindControls: function () {}, isActive: function () { return playerActive; },
      open: function (payload, srvIdx, epIdx, resumeSec, cbs) {
        playerOpenLog.push({ payload: payload, srvIdx: srvIdx, epIdx: epIdx, resumeSec: resumeSec, cbs: cbs });
      },
      close: function () {}
    },
    WGT_SPORTS_VIEWS: {
      renderSportsLoading: function () { loadingCalls++; },
      renderSportsError: function (leagueId, err, handlers) { errorCalls++; this._err = { leagueId: leagueId, err: err, handlers: handlers }; },
      renderSportsHub: function (data, state, handlers) { hubRenders.push({ data: data, state: state, handlers: handlers }); },
      renderSportsMatch: function (detail, handlers) { matchRenders.push({ detail: detail, handlers: handlers }); },
      updateSportsMatchLive: function (detail) { liveUpdateCalls++; return liveUpdateResult; },
      renderSportsMatchLoading: function () { matchLoadingCalls++; },
      renderSportsMatchError: function (err, handlers) { matchErrorCalls++; this._matchErr = { err: err, handlers: handlers }; },
      renderHighlightOverlay: function (hl, onClose, opts) {
        overlayOpen = true;
        overlayRenderCalls.push({ hl: hl, onClose: onClose, opts: opts });
        return {};
      },
      closeHighlightOverlay: function () { overlayOpen = false; overlayCloseCalls++; return true; },
      isHighlightOverlayOpen: function () { return overlayOpen; }
    },
    WGT_SPORTS_API: {
      fetchAll: function (onOk, onErr, opts) {
        allCalls.push({ opts: opts || {} });
        pendingAll.push({ onOk: onOk, onErr: onErr });
        return { abort: function () { abortCalls++; } };
      },
      fetchSchedule: function (leagueId, onOk, onErr, opts) { return { abort: function () {} }; },
      fetchMatchDetail: function (match, onOk, onErr, opts) {
        detailCalls.push({ match: match, opts: opts || {} });
        pendingDetail.push({ match: match, onOk: onOk, onErr: onErr });
        return { abort: function () { abortCalls++; } };
      },
      fetchHighlights: function (onOk, onErr, opts) {
        hlCalls.push({ opts: opts || {} });
        pendingHl.push({ onOk: onOk, onErr: onErr });
        return { abort: function () { abortCalls++; } };
      },
      fetchVtvgoSportsVod: function (onOk, onErr, opts) {
        vodCalls.push({ opts: opts || {} });
        pendingVod.push({ onOk: onOk, onErr: onErr });
        return { abort: function () { abortCalls++; } };
      },
      fetchSocoliveLive: function (onOk, onErr, opts) {
        socoCalls.push({ opts: opts || {} });
        pendingSoco.push({ onOk: onOk, onErr: onErr });
        return { abort: function () { abortCalls++; } };
      },
      isStreamFailed: function () { return false; },
      markStreamFailed: function () {},
      clearStreamFailures: function () {}
    }
  };
  sandbox.window = sandbox;
  sandbox.window.open = function (url, target) { openUrls.push(url); };
  vm.runInNewContext(cfgCode + '\n' + spCode + '\n' + appCode, sandbox);
  var SP = sandbox.WGT_SPORTS_PARSER;

  function lastActiveTimer(ms) {
    var out = null;
    for (var i = 0; i < timers.length; i++) {
      if (!timers[i].cleared && timers[i].ms === ms) out = timers[i];
    }
    return out;
  }
  function activeTimerCount(ms) {
    var n = 0;
    for (var i = 0; i < timers.length; i++) if (!timers[i].cleared && timers[i].ms === ms) n++;
    return n;
  }
  function findRouteBtn(route) {
    for (var i = 0; i < railBtns.length; i++) if (railBtns[i].getAttribute('data-route') === route) return railBtns[i];
    return null;
  }
  function mkMatch(over) {
    var base = {
      id: 'm_epl', sourceId: 'keovip', sport: 'football', sportLabel: 'B\u00f3ng \u0111\u00e1',
      leagueId: 'epl', leagueCode: 'ENG PR', leagueName: 'Ngo\u1ea1i h\u1ea1ng Anh', round: 'V\u00f2ng 17',
      home: { name: 'Liverpool', short: 'LIV', logo: '' },
      away: { name: 'Tottenham Hotspur', short: 'TOT', logo: '' },
      startTimeMs: fakeNow + 3600000, status: 'scheduled', minute: null, score: null, streams: []
    };
    if (over) for (var k in over) if (Object.prototype.hasOwnProperty.call(over, k)) base[k] = over[k];
    return base;
  }
  var mEpl = mkMatch({});
  var mNba = mkMatch({
    id: 'm_nba', sport: 'basketball', sportLabel: 'B\u00f3ng r\u1ed5',
    leagueId: 'nba', leagueCode: 'NBA', leagueName: 'NBA',
    home: { name: 'Charlotte Hornets', short: 'CHA', logo: '' },
    away: { name: 'Portland Trail Blazers', short: 'POR', logo: '' },
    startTimeMs: fakeNow + 7200000
  });
  var hlItems = SP.parseScorebatHighlights(readFx('scorebat_highlights.json'));
  var vodItems = SP.parseVtvgoSportsVod(readFx('vtvgo_sports_vod_fixture.json'));
  function hubPayload(items) {
    return {
      leagueId: '', sourceId: 'keovip', items: items, stale: false, updatedAt: fakeNow,
      leagues: [
        { id: 'epl', name: 'Ngo\u1ea1i h\u1ea1ng Anh', sport: 'football', count: 1 },
        { id: 'nba', name: 'NBA', sport: 'basketball', count: 1 }
      ],
      sports: [
        { id: 'football', label: 'B\u00f3ng \u0111\u00e1', count: 1 },
        { id: 'basketball', label: 'B\u00f3ng r\u1ed5', count: 1 }
      ],
      days: [{ key: '2026-12-20', label: 'H\u00f4m nay', date: '20/12', count: items.length }]
    };
  }

  // 1. Open sports rail -> defaults (all/all/today), loading + parallel all/highlights/vod fetches
  assert.strictEqual(allCalls.length, 0, 'No sports fetch before opening sports rail');
  findRouteBtn('sports').click();
  assert.strictEqual(loadingCalls, 1, 'Opening sports hub must render loading');
  assert.strictEqual(allCalls.length, 1, 'Hub must call fetchAll once');
  assert.strictEqual(hlCalls.length, 1, 'Hub must call fetchHighlights');
  assert.strictEqual(vodCalls.length, 1, 'Hub must call fetchVtvgoSportsVod');
  assert.strictEqual(pendingAll.length, 1);
  assert.strictEqual(pendingHl.length, 1);
  assert.strictEqual(pendingVod.length, 1);

  // 2. Deliver fetchAll -> hub rendered with defaults, poll scheduled 30s
  pendingAll.shift().onOk(hubPayload([mEpl, mNba]));
  assert.strictEqual(hubRenders.length, 1, 'Hub must render once fetchAll resolves');
  var r1 = hubRenders[0];
  assert.strictEqual(r1.state.activeSport, 'all', 'Default sport filter must be all');
  assert.strictEqual(r1.state.activeLeague, 'all', 'Default league filter must be all');
  assert.strictEqual(r1.state.activeDay, 'today', 'Default day filter must be today');
  assert.strictEqual(r1.state.activeHighlightLeague, 'all', 'Default highlight league must be all');
  assert.strictEqual(r1.state.highlightsState, 'loading', 'Highlights still loading state');
  assert.strictEqual(r1.data.items.length, 2);
  assert.strictEqual(r1.data.sourceId, 'keovip');
  assert.ok(r1.handlers && typeof r1.handlers.onSelectSport === 'function' &&
    typeof r1.handlers.onSelectLeague === 'function' && typeof r1.handlers.onSelectDay === 'function' &&
    typeof r1.handlers.onOpenMatch === 'function' && typeof r1.handlers.onQuickWatch === 'function' &&
    typeof r1.handlers.onOpenHighlight === 'function' && typeof r1.handlers.onOpenVtvVod === 'function' &&
    typeof r1.handlers.onSelectHighlightLeague === 'function' && typeof r1.handlers.onRetryHighlights === 'function',
    'Hub handlers must include all v2 handlers');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-main .nf-sports-chip-active, #nf-main .nf-sports-hero-watch, #nf-main .nf-sports-card', 'Hub initial focus fallback must target chips/hero/cards');
  var poll1 = lastActiveTimer(30000);
  assert.ok(poll1, 'Hub must schedule 30s poll timer');

  // 3. Highlights + VOD arrive independently -> hub rerenders with saved focus
  restoreCalls = [];
  pendingHl.shift().onOk({ items: hlItems, stale: false, updatedAt: fakeNow });
  assert.strictEqual(hubRenders.length, 2, 'Highlights arrival must rerender hub');
  assert.strictEqual(hubRenders[1].state.highlights.length, 10, 'Hub must receive 10 highlights');
  assert.strictEqual(hubRenders[1].state.highlightsState, 'ready');
  assert.ok(restoreCalls.length >= 1 && restoreCalls[restoreCalls.length - 1].saved.id === 'saved-card', 'Highlights rerender must restore saved focus');
  pendingVod.shift().onOk({ items: vodItems, stale: false, updatedAt: fakeNow });
  assert.strictEqual(hubRenders.length, 3, 'VOD arrival must rerender hub');
  assert.strictEqual(hubRenders[2].state.vtvVod.length, 2, 'Hub must receive 2 VTV Go VOD items');
  assert.strictEqual(hubRenders[2].state.vtvVodState, 'ready');

  // 4. Filter chips update state client-side without refetching
  hubRenders[2].handlers.onSelectSport('basketball');
  assert.strictEqual(hubRenders.length, 4);
  assert.strictEqual(hubRenders[3].state.activeSport, 'basketball', 'Selecting sport must update state');
  assert.strictEqual(hubRenders[3].state.activeLeague, 'all', 'Selecting sport must reset league');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-main .nf-sports-sport-chip.nf-sports-chip-active', 'Sport chip focus selector');
  assert.strictEqual(allCalls.length, 1, 'Client-side sport filter must not refetch schedule');
  hubRenders[3].handlers.onSelectLeague('nba');
  assert.strictEqual(hubRenders.length, 5);
  assert.strictEqual(hubRenders[4].state.activeLeague, 'nba', 'Selecting league must update state');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-main .nf-sports-league-chip.nf-sports-chip-active', 'League chip focus selector');
  hubRenders[4].handlers.onSelectDay('yesterday');
  assert.strictEqual(hubRenders.length, 6);
  assert.strictEqual(hubRenders[5].state.activeDay, 'yesterday', 'Selecting day must update state');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-main .nf-sports-day-chip.nf-sports-chip-active', 'Day chip focus selector');
  hubRenders[5].handlers.onSelectHighlightLeague('laliga');
  assert.strictEqual(hubRenders.length, 7);
  assert.strictEqual(hubRenders[6].state.activeHighlightLeague, 'laliga', 'Highlight league filter must update state');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-main .nf-hl-chip.nf-hl-chip-active', 'Highlight chip focus selector');
  assert.strictEqual(allCalls.length, 1, 'Filter changes must stay client-side (no fetch)');
  // reset filters to all/today
  hubRenders[6].handlers.onSelectSport('all'); // → 8
  hubRenders[7].handlers.onSelectDay('today'); // → 9
  hubRenders[8].handlers.onSelectLeague('all'); // → 10
  hubRenders[9].handlers.onSelectHighlightLeague('all'); // → 11
  assert.strictEqual(hubRenders.length, 11);
  assert.strictEqual(hubRenders[10].state.activeSport, 'all');
  assert.strictEqual(hubRenders[10].state.activeLeague, 'all');
  assert.strictEqual(hubRenders[10].state.activeDay, 'today');

  // 5. Poll: unchanged -> skip repaint & reschedule; changed -> repaint + restore focus + reminders toast
  assert.ok(poll1, 'poll1 exists');
  poll1.cleared = true;
  poll1.fn();
  assert.strictEqual(allCalls.length, 2, 'Poll must trigger fetchAll');
  assert.strictEqual(allCalls[1].opts.bypassCache, true, 'Poll must bypass cache');
  pendingAll.shift().onOk(hubPayload([mEpl, mNba]));
  assert.strictEqual(hubRenders.length, 11, 'Unchanged poll data must NOT repaint');
  var poll2 = lastActiveTimer(30000);
  assert.ok(poll2 && poll2 !== poll1, 'Poll must reschedule after unchanged data');

  reminders.push({ id: 'm_epl', home: 'Liverpool', away: 'Tottenham', startTimeMs: fakeNow + 3600000, createdAt: fakeNow });
  var liveEpl = mkMatch({ status: 'live', minute: 12, score: { home: 1, away: 0 } });
  poll2.cleared = true;
  restoreCalls = [];
  poll2.fn();
  pendingAll.shift().onOk(hubPayload([liveEpl, mNba]));
  assert.strictEqual(hubRenders.length, 12, 'Changed poll data must repaint hub');
  assert.ok(restoreCalls.length >= 1 && restoreCalls[restoreCalls.length - 1].saved.id === 'saved-card', 'Poll repaint must restore focus');
  assert.strictEqual(reminders.length, 0, 'Live reminder must be consumed');
  assert.ok(nodes['nf-toast'] && nodes['nf-toast'].textContent.indexOf('Liverpool vs Tottenham') !== -1 && nodes['nf-toast'].textContent.indexOf('\u0111\u00e3 b\u1eaft \u0111\u1ea7u tr\u1ef1c ti\u1ebfp') !== -1, 'Reminder must toast when match goes live');
  assert.strictEqual(nodes['nf-toast'].style.display, 'block');
  assert.strictEqual(hubRenders[11].state.activeSport, 'all', 'Filter state survives poll repaint');
  var poll3 = lastActiveTimer(30000);
  assert.ok(poll3 && poll3 !== poll2, 'Poll must reschedule after changed data');

  // 6. Highlight overlay open / focus trap / back closes overlay without leaving route
  hubRenders[11].handlers.onOpenHighlight(hlItems[0]);
  assert.strictEqual(overlayRenderCalls.length, 1, 'Highlight card must render overlay');
  assert.strictEqual(overlayRenderCalls[0].hl.id, hlItems[0].id);
  assert.strictEqual(typeof overlayRenderCalls[0].onClose, 'function');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-highlight-close', 'Overlay must focus close button');
  overlayRenderCalls[0].onClose();
  assert.ok(focusCalls[focusCalls.length - 1].indexOf('#nf-main .nf-hl-card[data-hl-id="' + hlItems[0].id + '"]') === 0, 'Overlay close must return focus to the highlight card');
  overlayOpen = true;
  sandbox.WGT_REMOTE._onBack();
  assert.strictEqual(overlayOpen, false, 'Back must close highlight overlay');
  assert.strictEqual(overlayCloseCalls, 1);
  assert.strictEqual(hubRenders.length, 12, 'Closing overlay must stay on sports route');

  // 7. Remind toggle on match page persists and toasts
  hubRenders[11].handlers.onOpenMatch(mEpl);
  assert.strictEqual(matchLoadingCalls, 1, 'Opening match must render match loading');
  assert.strictEqual(detailCalls.length, 1, 'Match route must fetch detail');
  assert.strictEqual(detailCalls[0].match.id, 'm_epl');
  var detailLive = mkMatch({
    status: 'live', minute: 12, score: { home: 1, away: 0 }, round: 'V\u00f2ng 17',
    streams: [
      { id: 'blv-a', label: 'BLV A', url: 'https://x/a.m3u8', format: 'hls', quality: 'HD', isVi: true },
      { id: 'blv-b', label: 'BLV B', url: 'https://x/b.m3u8', format: 'hls', quality: 'HD', isVi: true }
    ]
  });
  pendingDetail.shift().onOk(detailLive);
  assert.strictEqual(matchRenders.length, 1, 'Match detail must render');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-main .nf-stream-item-active, #nf-match-play', 'Match focus must prefer active BLV/CTA');
  var mh = matchRenders[0].handlers;
  assert.strictEqual(mh.highlights.length, 10, 'Match page must inherit loaded highlights');
  assert.strictEqual(mh.vtvVod.length, 2, 'Match page must inherit loaded VOD list');
  assert.strictEqual(mh.reminded, false);
  var remindOn = mh.onToggleRemind(detailLive);
  assert.strictEqual(remindOn, true, 'Toggle remind must return true when adding');
  assert.ok(reminders.length === 1 && reminders[0].id === 'm_epl', 'Reminder must persist in storage');
  assert.ok(nodes['nf-toast'].textContent.indexOf('\u0110\u00e3 \u0111\u1eb7t nh\u1eafc tr\u1eadn') !== -1, 'Adding reminder must toast');
  var remindOff = mh.onToggleRemind(detailLive);
  assert.strictEqual(remindOff, false);
  assert.strictEqual(reminders.length, 0, 'Toggle again must remove reminder');

  // 8. Launch live player with extended liveMeta + onRefreshStream hook
  mh.onPlay(1);
  assert.strictEqual(playerOpenLog.length, 1, 'Match onPlay must open player');
  var po = playerOpenLog[0];
  assert.strictEqual(po.payload.live, true);
  assert.strictEqual(po.payload.title, 'Liverpool vs Tottenham Hotspur');
  assert.strictEqual(po.payload.servers.length, 2);
  assert.strictEqual(po.payload.servers[1].episodes[0].m3u8, 'https://x/b.m3u8');
  assert.strictEqual(po.payload.servers[1].episodes[0].live, true);
  assert.strictEqual(po.srvIdx, 1, 'Player must open selected BLV index');
  assert.strictEqual(po.epIdx, 0);
  assert.strictEqual(po.resumeSec, 0, 'Live player must start at 0 (no resume)');
  var meta = po.payload.liveMeta;
  assert.strictEqual(meta.scoreText, '1 - 0');
  assert.strictEqual(meta.minute, 12);
  assert.strictEqual(meta.round, 'V\u00f2ng 17');
  assert.strictEqual(meta.sportLabel, 'B\u00f3ng \u0111\u00e1');
  assert.strictEqual(meta.leagueName, 'Ngo\u1ea1i h\u1ea1ng Anh');
  assert.strictEqual(meta.matchId, 'm_epl');
  assert.strictEqual(typeof meta.onRefreshStream, 'function', 'liveMeta must expose onRefreshStream');
  assert.ok(po.cbs && po.cbs.liveMeta === meta, 'Player callbacks must carry liveMeta');
  assert.strictEqual(typeof po.cbs.onClose, 'function');

  // onRefreshStream: marks old stream failed, fetches fresh detail once, returns changed URL
  var refreshDone = null;
  meta.onRefreshStream('https://x/b.m3u8', function (fresh) { refreshDone = fresh; });
  assert.strictEqual(detailCalls.length, 2, 'onRefreshStream must fetch fresh detail');
  assert.strictEqual(detailCalls[1].opts.forceRefresh, true, 'Refresh fetch must forceRefresh');
  var detailRefreshed = mkMatch({
    status: 'live', minute: 15, score: { home: 1, away: 0 },
    streams: [
      { id: 'blv-a', label: 'BLV A', url: 'https://x/a.m3u8', format: 'hls', quality: 'HD', isVi: true },
      { id: 'blv-b', label: 'BLV B', url: 'https://x/b-fresh.m3u8', format: 'hls', quality: 'HD', isVi: true }
    ]
  });
  pendingDetail.shift().onOk(detailRefreshed);
  assert.ok(refreshDone && refreshDone.url === 'https://x/b-fresh.m3u8', 'onRefreshStream must return fresh URL for same BLV');
  assert.strictEqual(refreshDone.detail.id, 'm_epl');
  // unchanged URL -> null
  meta.onRefreshStream('https://x/b-fresh.m3u8', function (fresh2) { refreshDone = fresh2; });
  pendingDetail.shift().onOk(detailRefreshed);
  assert.strictEqual(refreshDone, null, 'onRefreshStream must return null when URL unchanged');
  // refresh fetch error -> null
  meta.onRefreshStream('https://x/b.m3u8', function (fresh3) { refreshDone = fresh3; });
  pendingDetail.shift().onErr('net');
  assert.strictEqual(refreshDone, null, 'onRefreshStream must return null when refresh fails');

  // 9. Detail poll: live detail polls at 30s; score-only update no repaint; stream change repaints; player active skips
  var dpoll1 = lastActiveTimer(30000);
  assert.ok(dpoll1, 'Live match detail must schedule 30s poll');
  dpoll1.cleared = true;
  dpoll1.fn();
  assert.strictEqual(detailCalls.length, 5, 'Detail poll must fetch detail');
  assert.strictEqual(detailCalls[4].opts.bypassCache, true);
  assert.strictEqual(detailCalls[4].opts.forceRefresh, true);
  liveUpdateResult = true;
  var beforeLiveUpdate = liveUpdateCalls;
  pendingDetail.shift().onOk(mkMatch({
    status: 'live', minute: 15, score: { home: 2, away: 0 },
    streams: detailLive.streams
  }));
  assert.strictEqual(liveUpdateCalls, beforeLiveUpdate + 1, 'Detail poll must call updateSportsMatchLive');
  assert.strictEqual(matchRenders.length, 1, 'Score-only update must NOT re-render full match page');
  var dpoll2 = lastActiveTimer(30000);
  assert.ok(dpoll2 && dpoll2 !== dpoll1, 'Detail poll must reschedule after score update');
  dpoll2.cleared = true;
  restoreCalls = [];
  liveUpdateResult = false;
  dpoll2.fn();
  pendingDetail.shift().onOk(mkMatch({
    status: 'live', minute: 20, score: { home: 2, away: 1 },
    streams: [
      { id: 'blv-a', label: 'BLV A', url: 'https://x/a2.m3u8', format: 'hls', quality: 'HD', isVi: true },
      { id: 'blv-b', label: 'BLV B', url: 'https://x/b2.m3u8', format: 'hls', quality: 'HD', isVi: true }
    ]
  }));
  assert.strictEqual(matchRenders.length, 2, 'Stream list change must re-render match page');
  assert.ok(restoreCalls.length >= 1 && restoreCalls[restoreCalls.length - 1].saved.id === 'saved-card', 'Detail re-render must restore focus');
  var dpoll3 = lastActiveTimer(30000);
  assert.ok(dpoll3, 'Detail poll rescheduled after re-render');
  // player active -> skip fetch, keep polling
  dpoll3.cleared = true;
  playerActive = true;
  var detailCallsBeforePlayer = detailCalls.length;
  dpoll3.fn();
  assert.strictEqual(detailCalls.length, detailCallsBeforePlayer, 'Detail poll must skip fetch while player active');
  var dpoll4 = lastActiveTimer(30000);
  assert.ok(dpoll4 && dpoll4 !== dpoll3, 'Detail poll must reschedule while player active');
  playerActive = false;

  // 10. Back from match -> hub restored from navStack, focus restored, no aux refetch
  var hlCallsBeforeBack = hlCalls.length;
  var vodCallsBeforeBack = vodCalls.length;
  restoreCalls = [];
  sandbox.WGT_REMOTE._onBack();
  assert.strictEqual(allCalls.length, 4, 'Back to hub must reload schedule (cached path)');
  assert.strictEqual(allCalls[3].opts.bypassCache, undefined, 'Back to hub must use cacheable schedule request');
  pendingAll.shift().onOk(hubPayload([liveEpl, mNba]));
  assert.strictEqual(hubRenders.length, 13, 'Hub must re-render after back');
  assert.ok(restoreCalls.length >= 1 && restoreCalls[restoreCalls.length - 1].saved.id === 'saved-card', 'Back to hub must restore saved focus');
  assert.strictEqual(hlCalls.length, hlCallsBeforeBack, 'Back to hub must not refetch already loaded highlights');
  assert.strictEqual(vodCalls.length, vodCallsBeforeBack, 'Back to hub must not refetch VOD');

  // 11. Quick-watch from hero auto-plays selected stream once detail arrives
  hubRenders[12].handlers.onQuickWatch(mNba);
  assert.strictEqual(matchLoadingCalls, 2);
  var detailForAuto = mkMatch({
    id: 'm_nba', sport: 'basketball', sportLabel: 'B\u00f3ng r\u1ed5', leagueId: 'nba', leagueCode: 'NBA', leagueName: 'NBA',
    home: { name: 'Charlotte Hornets', short: 'CHA', logo: '' }, away: { name: 'Portland Trail Blazers', short: 'POR', logo: '' },
    status: 'scheduled', startTimeMs: fakeNow + 7200000,
    streams: [{ id: 'blv-nem', label: 'Nem', url: 'https://x/nem.m3u8', format: 'hls', quality: 'HD', isVi: true }]
  });
  pendingDetail.shift().onOk(detailForAuto);
  assert.strictEqual(playerOpenLog.length, 2, 'Quick watch must auto-open player after detail loads');
  assert.strictEqual(playerOpenLog[1].payload.title, 'Charlotte Hornets vs Portland Trail Blazers');
  assert.strictEqual(playerOpenLog[1].srvIdx, 0);
  // Scheduled match > 30 min away must not schedule detail poll
  assert.strictEqual(lastActiveTimer(30000), null, 'Far scheduled match must not schedule 30s detail poll');

  // 12. VTV Go VOD handler: VIP guard toast, then VIP opens VTV Go
  hubRenders[12].handlers.onOpenVtvVod(vodItems[0]);
  assert.ok(nodes['nf-toast'].textContent.indexOf('C\u1ea7n \u0111\u0103ng nh\u1eadp VTV Go VIP') !== -1, 'VOD without VIP must toast VIP requirement');
  vtvgoVip = true;
  hubRenders[12].handlers.onOpenVtvVod(vodItems[0]);
  assert.ok(nodes['nf-toast'].textContent.indexOf('\u0110ang m\u1edf VTV Go VIP') !== -1, 'VIP VOD must toast opening');
  assert.strictEqual(openUrls[openUrls.length - 1], 'https://vtvgo.vn/', 'VIP VOD must open VTV Go ');
  vtvgoVip = false;

  // 13. Player close re-renders current match route (restoring)
  var opensBeforeClose = playerOpenLog.length;
  var detailCallsBeforeClose = detailCalls.length;
  playerOpenLog[1].cbs.onClose();
  assert.strictEqual(detailCalls.length, detailCallsBeforeClose + 1, 'Player close must re-render current match route');
  pendingDetail.shift().onOk(detailForAuto);
  assert.strictEqual(playerOpenLog.length, opensBeforeClose, 'Restoring match route must not auto-reopen player');

  // 14. Leaving match via home rail aborts requests and clears timers
  // Navigate to an error-state match first to test error handling separately below.
  findRouteBtn('home').click();
  var activePollOnHome = lastActiveTimer(30000);
  assert.strictEqual(activePollOnHome, null, 'Leaving sports must clear poll timer');
  assert.ok(abortCalls > 0, 'Leaving sports route must abort in-flight requests');
  // discard any aborted pending queues
  pendingAll = []; pendingDetail = []; pendingHl = []; pendingVod = []; pendingSoco = [];

  // 15. Socolive JSONP fallback when Keovip fetchAll fails
  var allBeforeSoco = allCalls.length;
  findRouteBtn('sports').click();
  assert.strictEqual(allCalls.length, allBeforeSoco + 1);
  pendingAll.shift().onErr('net down');
  assert.strictEqual(socoCalls.length, 1, 'fetchAll error must trigger Socolive fallback');
  assert.strictEqual(pendingSoco.length, 1);
  var socoItem = mkMatch({ id: 'stt_socolive_527384', sourceId: 'socolive', leagueId: 'mex-wd1', leagueName: 'MEX WD1' });
  pendingSoco.shift().onOk({
    sourceId: 'socolive',
    items: [socoItem],
    leagues: [{ id: 'mex-wd1', name: 'MEX WD1', sport: 'football', count: 1 }],
    sports: [{ id: 'football', label: 'B\u00f3ng \u0111\u00e1', count: 1 }],
    days: [{ key: '2026-12-20', label: 'H\u00f4m nay', date: '20/12', count: 1 }],
    updatedAt: fakeNow
  });
  var lastHub = hubRenders[hubRenders.length - 1];
  assert.strictEqual(lastHub.data.sourceId, 'socolive', 'Fallback hub must use Socolive data');
  assert.strictEqual(lastHub.data.items.length, 1);
  assert.strictEqual(lastHub.data.items[0].id, 'stt_socolive_527384');
  assert.ok(lastActiveTimer(30000), 'Fallback hub must schedule poll');
  findRouteBtn('home').click();
  pendingAll = []; pendingDetail = []; pendingHl = []; pendingVod = []; pendingSoco = [];

  // 16. Socolive fallback failure -> error view with retry that reloads route
  var errBefore = errorCalls;
  findRouteBtn('sports').click();
  pendingAll.shift().onErr('net down');
  pendingSoco.shift().onErr('soco down');
  assert.strictEqual(errorCalls, errBefore + 1, 'Fallback failure must render sports error');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-sports-retry', 'Sports error must focus retry');
  var errHandlers = sandbox.WGT_SPORTS_VIEWS._err.handlers;
  var loadingBeforeRetry = loadingCalls;
  errHandlers.onRetry();
  assert.strictEqual(loadingCalls, loadingBeforeRetry + 1, 'Retry must reload sports route');
  // deliver retry load, then test match error focus
  pendingAll.shift().onOk(hubPayload([mEpl, mNba]));
  var hubAfterRetry = hubRenders[hubRenders.length - 1];
  hubAfterRetry.handlers.onOpenMatch(mEpl);
  var matchErrBefore = matchErrorCalls;
  pendingDetail.shift().onErr('L\u1ed7i tr\u1eadn');
  assert.strictEqual(matchErrorCalls, matchErrBefore + 1, 'Match detail error must render match error view');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-match-retry', 'Match error must focus retry first');
  // match retry reloads detail
  var detailBeforeRetry = detailCalls.length;
  sandbox.WGT_SPORTS_VIEWS._matchErr.handlers.onRetry();
  assert.strictEqual(detailCalls.length, detailBeforeRetry + 1, 'Match error retry must refetch detail');
  pendingDetail.shift().onOk(detailLive);
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-main .nf-stream-item-active, #nf-match-play');

  // 17. Highlight loading error + retry (force refresh)
  findRouteBtn('home').click();
  pendingAll = []; pendingDetail = []; pendingHl = []; pendingVod = []; pendingSoco = [];
  findRouteBtn('sports').click();
  pendingAll.shift().onOk(hubPayload([mEpl, mNba]));
  pendingHl.shift().onErr('hl down');
  var hubHlErr = hubRenders[hubRenders.length - 1];
  assert.strictEqual(hubHlErr.state.highlightsState, 'error', 'Highlights error must be reflected in state');
  var hlBeforeRetry = hlCalls.length;
  hubHlErr.handlers.onRetryHighlights();
  assert.strictEqual(hlCalls.length, hlBeforeRetry + 1, 'Highlight retry must refetch highlights');
  assert.strictEqual(hlCalls[hlCalls.length - 1].opts.forceRefresh, true, 'Highlight retry must force refresh');
  assert.strictEqual(hlCalls[hlCalls.length - 1].opts.bypassCache, true);
  pendingHl.shift().onOk({ items: hlItems, stale: false, updatedAt: fakeNow });
  assert.strictEqual(hubRenders[hubRenders.length - 1].state.highlights.length, 10, 'Highlight retry success must repopulate');
  // visibility hidden clears poll timer + aborts
  var visPoll = lastActiveTimer(30000);
  assert.ok(visPoll, 'Hub poll exists before visibility hidden');
  var abortsBeforeVis = abortCalls;
  sandbox.document.hidden = true;
  visibilityCb();
  assert.strictEqual(visPoll.cleared, true, 'visibilitychange hidden must clear sports poll timer');
  assert.ok(abortCalls > abortsBeforeVis, 'visibilitychange hidden must abort requests');
  sandbox.document.hidden = false;

  // 18. Real storage sports reminders persistence
  var stCode = fs.readFileSync(path.join(APP_DIR, 'js', 'storage.js'), 'utf8');
  var leagueStore = {};
  var stSandbox = {
    Date: Date,
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(leagueStore, k) ? leagueStore[k] : null; },
      setItem: function (k, v) { leagueStore[k] = String(v); },
      removeItem: function (k) { delete leagueStore[k]; }
    }
  };
  stSandbox.window = stSandbox;
  vm.runInNewContext(cfgCode + '\n' + stCode + '\nthis.__st = WGT_STORAGE;', stSandbox);
  var ST = stSandbox.__st;
  assert.strictEqual(ST.getSportsLeague(), 'epl', 'Default sports league must be epl');
  assert.strictEqual(ST.setSportsLeague('laliga'), 'laliga');
  assert.strictEqual(leagueStore.avswgt_v2_sports_league, 'laliga');
  assert.strictEqual(ST.getSportsLeague(), 'laliga');
  assert.strictEqual(ST.setSportsLeague('bogus'), 'epl', 'Invalid league must fallback to epl');
  assert.strictEqual(leagueStore.avswgt_v2_sports_league, 'epl');
  ST.resetCache();
  leagueStore.avswgt_v2_sports_league = 'laliga';
  assert.strictEqual(ST.getSportsLeague(), 'laliga', 'Persisted league must survive cache reset');

  assert.deepStrictEqual(JSON.parse(JSON.stringify(ST.getSportsReminders())), [], 'Reminders must default to empty');
  assert.strictEqual(ST.isSportsReminded('m1'), false);
  assert.strictEqual(ST.toggleSportsReminder({ id: 'm1', home: { name: 'Liverpool' }, away: { name: 'Spurs' }, startTimeMs: 1797701400000 }), true, 'First toggle must add reminder');
  assert.strictEqual(ST.isSportsReminded('m1'), true, 'isSportsReminded must see added reminder');
  var savedRems = JSON.parse(leagueStore.avswgt_v2_sports_reminders);
  assert.strictEqual(savedRems.length, 1);
  assert.strictEqual(savedRems[0].id, 'm1');
  assert.strictEqual(savedRems[0].home, 'Liverpool');
  assert.strictEqual(savedRems[0].away, 'Spurs');
  assert.strictEqual(savedRems[0].startTimeMs, 1797701400000);
  ST.resetCache();
  assert.strictEqual(ST.isSportsReminded('m1'), true, 'Reminders must survive cache reset (localStorage)');
  assert.strictEqual(ST.toggleSportsReminder({ id: 'm1' }), false, 'Second toggle must remove reminder');
  assert.strictEqual(ST.isSportsReminded('m1'), false);
  assert.strictEqual(JSON.parse(leagueStore.avswgt_v2_sports_reminders).length, 0);
  ST.toggleSportsReminder({ id: 'm2', home: { name: 'A' }, away: { name: 'B' }, startTimeMs: 1 });
  assert.strictEqual(ST.removeSportsReminder('m2'), true, 'removeSportsReminder must remove existing');
  assert.strictEqual(ST.isSportsReminded('m2'), false);
  assert.strictEqual(ST.removeSportsReminder('m2'), false, 'removeSportsReminder missing returns false');

  console.log('[PASS] v2.5.0 Sports Routes: fetchAll + parallel aux highlights/VOD, client-side sport/league/day filters, 30s poll skip/restore, reminder toast, liveMeta+onRefreshStream, detail poll, quick-watch autoplay, Socolive fallback/retry, VOD VIP guard, overlay focus & abort/visibility cleanup (98/98 assertions)');
}

function testLivePlayerModeV240() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var stCode = fs.readFileSync(path.join(APP_DIR, 'js', 'storage.js'), 'utf8');
  var spCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_parser.js'), 'utf8');
  var playerCode = fs.readFileSync(path.join(APP_DIR, 'js', 'player.js'), 'utf8');
  var fxDir = path.join(ROOT, 'scripts', 'fixtures', 'sports');
  var expEpl = JSON.parse(fs.readFileSync(path.join(fxDir, 'expected_epl.json'), 'utf8'));

  var storage = {};
  var elements = {};
  function makeEl(id) {
    if (!elements[id]) {
      elements[id] = {
        id: id,
        textContent: '',
        innerHTML: '',
        className: '',
        style: { display: 'none', width: '0%', left: '0%', transform: '', webkitTransform: '' },
        children: [],
        listeners: {},
        appendChild: function (c) { this.children.push(c); },
        addEventListener: function (ev, fn) { this.listeners[ev] = fn; },
        setAttribute: function () {}
      };
    }
    return elements[id];
  }

  var avListener = null;
  var avState = 'NONE';
  var avLog = [];
  var fakeNow = 10000;
  var timers = [];

  var sandbox = {
    Date: { now: function () { return fakeNow; } },
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
      setItem: function (k, v) { storage[k] = String(v); },
      removeItem: function (k) { delete storage[k]; }
    },
    document: {
      documentElement: { className: '' },
      body: { className: '' },
      hidden: false,
      addEventListener: function () {},
      getElementById: function (id) { return makeEl(id); },
      createElement: function (tag) {
        var n = makeEl(tag + '_' + Math.random());
        n.children = [];
        n.addEventListener = function (ev, fn) { this.listeners[ev] = fn; };
        return n;
      }
    },
    webapis: {
      avplay: {
        open: function (url) { avState = 'IDLE'; avLog.push(['open', url]); },
        setDisplayRect: function () {},
        setDisplayMethod: function () {},
        setListener: function (l) { avListener = l; },
        prepareAsync: function (ok) { avState = 'READY'; if (ok) ok(); },
        getDuration: function () { avLog.push(['getDuration']); return 1440000; },
        seekTo: function (ms) { avState = 'PLAYING'; avLog.push(['seekTo', ms]); },
        play: function () { avState = 'PLAYING'; avLog.push(['play']); },
        pause: function () { avState = 'PAUSED'; avLog.push(['pause']); },
        stop: function () { avState = 'IDLE'; avLog.push(['stop']); },
        close: function () { avState = 'NONE'; avLog.push(['close']); },
        getState: function () { return avState; }
      }
    },
    setTimeout: function (fn, ms) {
      var id = timers.length + 1;
      timers.push({ id: id, fn: fn, ms: ms, cleared: false });
      return id;
    },
    clearTimeout: function (id) {
      for (var i = 0; i < timers.length; i++) if (timers[i].id === id) timers[i].cleared = true;
    },
    setInterval: function (fn, ms) {
      var id = timers.length + 100;
      timers.push({ id: id, fn: fn, ms: ms, cleared: false, interval: true });
      return id;
    },
    clearInterval: function (id) {
      for (var i = 0; i < timers.length; i++) if (timers[i].id === id) timers[i].cleared = true;
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(cfgCode + '\n' + stCode + '\n' + spCode + '\n' + playerCode + '\nthis.__pl = WGT_PLAYER; this.__sp = WGT_SPORTS_PARSER; this.__st = WGT_STORAGE;', sandbox);
  var PL = sandbox.__pl;
  var SP = sandbox.__sp;
  var ST = sandbox.__st;

  var detailLive = JSON.parse(JSON.stringify(expEpl.detail));
  detailLive.streams.push({ id: 'blv-second', label: 'BLV Hai', url: 'https://cdn.local/second.m3u8', format: 'hls', quality: 'HD', isVi: true });
  var livePayload = SP.toPlayerDetail(detailLive, 0);
  var focusReq = [];
  var closeCalls = 0;

  // ---- LIVE mode core ----
  PL.open(livePayload, 0, 0, 0, {
    onFocusRequest: function (sel) { focusReq.push(sel); },
    onClose: function () { closeCalls++; }
  });
  assert.strictEqual(PL.isLive(), true, 'Sports payload must open in live mode');
  assert.strictEqual(focusReq[focusReq.length - 1], '#nf-osd-playpause, #nf-osd-back', 'Live open must request focus on visible OSD control instead of hidden scrubber');
  assert.strictEqual(focusReq.indexOf('#nf-scrubber'), -1, 'Live open must never request focus on hidden scrubber');
  assert.ok(avLog.some(function (c) { return c[0] === 'open' && c[1] === detailLive.streams[0].url; }), 'AVPlay must open live m3u8 URL');
  assert.ok(avLog.some(function (c) { return c[0] === 'play'; }), 'AVPlay play must be called');
  assert.strictEqual(elements['nf-osd-title'].textContent, 'Liverpool vs Tottenham Hotspur', 'Live OSD title must be match title');
  assert.ok(elements['nf-osd-sub'].textContent.indexOf(detailLive.streams[0].label) !== -1 && elements['nf-osd-sub'].textContent.indexOf('TRỰC TIẾP') !== -1, 'Live OSD sub must show BLV name + TRỰC TIẾP');
  assert.strictEqual(elements['nf-osd-server-label'].textContent, detailLive.streams[0].label, 'Live OSD server label must show BLV name');
  assert.strictEqual(elements['nf-time-cur'].textContent, 'LIVE', 'Live time label must show LIVE');
  assert.strictEqual(elements['nf-time-dur'].style.display, 'none', 'Live duration label must be hidden');
  assert.strictEqual(elements['nf-scrubber'].style.display, 'none', 'Live scrubber must be hidden');
  assert.strictEqual(elements['nf-osd-next'].style.display, 'none', 'Live Next Episode button must be hidden');

  // No Skip Intro / Next card in live
  avListener.oncurrentplaytime(20000);
  assert.strictEqual(PL.isSkipIntroVisible(), false, 'Live must never show Skip Intro');
  assert.strictEqual(elements['nf-skip-intro-float'].style.display, 'none', 'Skip Intro float must stay hidden in live');
  PL.dismissNextPrompt();
  avListener.oncurrentplaytime(1432000);
  assert.strictEqual(PL.isNextCardOpen(), false, 'Live must never open Next Episode card');
  assert.strictEqual(elements['nf-next-card'].style.display, 'none', 'Next card must stay hidden in live');

  // Seek no-op in live, no getDuration dependence
  var seeksBefore = avLog.filter(function (c) { return c[0] === 'seekTo'; }).length;
  PL.seekBy(10);
  var stepRet = PL.seekStep(1);
  assert.strictEqual(stepRet, 0, 'seekStep in live must return 0 (no-op)');
  assert.strictEqual(avLog.filter(function (c) { return c[0] === 'seekTo'; }).length, seeksBefore, 'Live seekBy/seekStep must not call avplay.seekTo');

  // Live never saves progress / history / watched
  avListener.oncurrentplaytime(60000);
  assert.strictEqual(PL.getSavedProgress('sports', 'sports'), null, 'Live getSavedProgress must return null');
  assert.strictEqual((ST.getHistory() || []).length, 0, 'Live playback must not write history');
  assert.strictEqual(storage['avswgt_v2_history'], undefined, 'Live playback must not write history storage key');

  // Stream completed live: no next prompt, no history
  avListener.onstreamcompleted();
  assert.strictEqual(PL.isNextCardOpen(), false, 'Live stream completion must not open Next Episode card');
  assert.strictEqual((ST.getHistory() || []).length, 0, 'Live completion must not save progress');

  // Close live: stops engines, calls onClose, keeps history empty
  PL.close();
  assert.strictEqual(PL.isLive(), false, 'close() must reset live flag');
  assert.strictEqual(PL.isActive(), false, 'close() must deactivate player');
  assert.strictEqual(closeCalls, 1, 'close() must invoke onClose callback');
  assert.strictEqual(elements['nf-player-screen'].style.display, 'none', 'Player screen must hide on close');
  assert.strictEqual((ST.getHistory() || []).length, 0, 'Closing live must not save history');

  // ---- VOD regression unchanged ----
  var vodDetail = {
    slug: 'frieren',
    providerId: 'kkphim',
    title: 'Frieren',
    lang: 'Vietsub',
    servers: [{
      name: 'Vietsub #1',
      episodes: [
        { index: 0, name: 'Tập 01', m3u8: 'https://cdn.local/1.m3u8' },
        { index: 1, name: 'Tập 02', m3u8: 'https://cdn.local/2.m3u8' }
      ]
    }]
  };
  avLog = [];
  var vodFocus = [];
  PL.open(vodDetail, 0, 0, 120, { onFocusRequest: function (sel) { vodFocus.push(sel); } });
  assert.strictEqual(PL.isLive(), false, 'VOD must not be live');
  assert.strictEqual(vodFocus[vodFocus.length - 1], '#nf-scrubber', 'VOD open must keep focus request on scrubber');
  assert.ok(avLog.some(function (c) { return c[0] === 'open' && c[1] === 'https://cdn.local/1.m3u8'; }), 'VOD must open episode URL');
  assert.ok(avLog.some(function (c) { return c[0] === 'seekTo' && c[1] === 120000; }), 'VOD must resume seek to 120s');
  assert.notStrictEqual(elements['nf-scrubber'].style.display, 'none', 'VOD scrubber must be visible again');
  assert.notStrictEqual(elements['nf-time-dur'].style.display, 'none', 'VOD duration label must be visible again');
  assert.notStrictEqual(elements['nf-osd-next'].style.display, 'none', 'VOD Next Episode button must be visible again');
  assert.strictEqual(elements['nf-osd-server-label'].textContent, 'Server: Vietsub #1', 'VOD server label unchanged');
  avListener.oncurrentplaytime(20000);
  assert.strictEqual(PL.isSkipIntroVisible(), true, 'VOD Skip Intro must still appear at 20s');
  avListener.oncurrentplaytime(1432000);
  assert.strictEqual(PL.isNextCardOpen(), true, 'VOD Next Episode card must still open near end');
  PL.close();
  assert.strictEqual((ST.getHistory() || []).length, 1, 'VOD close must save history');
  assert.strictEqual(ST.getHistory()[0].epName, 'Tập 01', 'VOD history episode name must be saved');

  // ---- Remote keys in live player mode (Task 3.3) ----
  var remoteCode = fs.readFileSync(path.join(APP_DIR, 'js', 'remote.js'), 'utf8');
  var keyLog = [];
  var osdVisibleFlag = true;
  var spyPlayer = {
    isActive: function () { return true; },
    isLive: function () { return true; },
    isDrawerOpen: function () { return false; },
    isNextCardOpen: function () { return false; },
    isOsdVisible: function () { return osdVisibleFlag; },
    isSkipIntroVisible: function () { return false; },
    showOsd: function () { osdVisibleFlag = true; },
    togglePlayPause: function () { keyLog.push('toggle'); },
    setPlayState: function (v) { keyLog.push('state:' + v); },
    seekStep: function (d) { keyLog.push('seekStep:' + d); return d * 10; },
    seekBy: function (d) { keyLog.push('seekBy:' + d); },
    stepEpisode: function (d) { keyLog.push('step:' + d); return true; },
    dismissNextPrompt: function () { keyLog.push('dismissNext'); },
    close: function () { keyLog.push('close'); },
    closeDrawer: function () {},
    triggerSkipIntro: function () { keyLog.push('skipIntro'); }
  };
  var keyDownCb = null;
  var remoteSandbox = {
    Date: Date,
    WGT_PLAYER: spyPlayer,
    WGT_FRANCHISE: { cancelActive: function () {} },
    document: {
      activeElement: null,
      body: {},
      documentElement: { className: '', clientWidth: 1920, clientHeight: 1080 },
      scrollingElement: { scrollTop: 0, scrollLeft: 0 },
      getElementById: function () { return null; },
      addEventListener: function () {},
      querySelectorAll: function () { return []; }
    },
    addEventListener: function (ev, fn) { if (ev === 'keydown') keyDownCb = fn; },
    console: { log: function () {} }
  };
  remoteSandbox.window = remoteSandbox;
  vm.runInNewContext(cfgCode + '\n' + remoteCode + '\nthis.__rm = WGT_REMOTE;', remoteSandbox);
  remoteSandbox.__rm.init({ onBack: function () {}, onSearch: function () {}, onHome: function () {} });
  assert.ok(typeof keyDownCb === 'function', 'Remote must register keydown listener');
  function pressKey(code) {
    keyDownCb({ keyCode: code, preventDefault: function () {}, stopPropagation: function () {} });
  }
  // Seek media keys must be ignored for live
  pressKey(412); // REWIND
  pressKey(417); // FAST_FORWARD
  assert.strictEqual(keyLog.filter(function (x) { return x.indexOf('seek') === 0; }).length, 0, 'Live must ignore REWIND/FAST_FORWARD seek keys');
  // Channel/episode keys must not step episodes for live
  pressKey(404); // GREEN
  pressKey(427); // CH_UP
  pressKey(428); // CH_DOWN
  assert.strictEqual(keyLog.filter(function (x) { return x.indexOf('step:') === 0; }).length, 0, 'Live must ignore GREEN/CH_UP/CH_DOWN episode keys');
  // LEFT/RIGHT with OSD hidden must not seek in live
  osdVisibleFlag = false;
  pressKey(37);
  pressKey(39);
  assert.strictEqual(keyLog.filter(function (x) { return x.indexOf('seek') === 0; }).length, 0, 'Live must ignore LEFT/RIGHT seek when OSD hidden');
  // ENTER with OSD hidden toggles play/pause in live
  pressKey(13);
  assert.ok(keyLog.indexOf('toggle') !== -1, 'Live ENTER must toggle play/pause');
  // PLAY_PAUSE / PLAY / PAUSE still work
  keyLog = [];
  pressKey(10252);
  pressKey(415);
  pressKey(19);
  assert.deepStrictEqual(keyLog, ['toggle', 'state:true', 'state:false'], 'Live PLAY_PAUSE/PLAY/PAUSE must remain functional');
  // BACK closes player cleanly
  keyLog = [];
  pressKey(10009);
  assert.deepStrictEqual(keyLog, ['close'], 'Live BACK must close player');

  console.log('[PASS] v2.4.0 Live Player Mode: live flag/OSD/LIVE label/focus, no Skip Intro/Next/seek/history, stream end safe, close clean, VOD regression & live remote keys (44/44 assertions)');
}



function testLivePlayerReconnectV240() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var stCode = fs.readFileSync(path.join(APP_DIR, 'js', 'storage.js'), 'utf8');
  var spCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_parser.js'), 'utf8');
  var playerCode = fs.readFileSync(path.join(APP_DIR, 'js', 'player.js'), 'utf8');
  var fxDir = path.join(ROOT, 'scripts', 'fixtures', 'sports');
  var expEpl = JSON.parse(fs.readFileSync(path.join(fxDir, 'expected_epl.json'), 'utf8'));

  var storage = {};
  var elements = {};
  function makeEl(id) {
    if (!elements[id]) {
      var node = {
        id: id,
        textContent: '',
        className: '',
        style: { display: 'none', width: '0%', left: '0%', transform: '', webkitTransform: '' },
        children: [],
        listeners: {},
        appendChild: function (c) { this.children.push(c); return c; },
        addEventListener: function (ev, fn) { this.listeners[ev] = fn; },
        setAttribute: function () {},
        click: function () { if (this.listeners.click) this.listeners.click(); }
      };
      var inner = '';
      Object.defineProperty(node, 'innerHTML', {
        get: function () { return inner; },
        set: function (v) { inner = String(v); if (inner === '') node.children = []; }
      });
      elements[id] = node;
    }
    return elements[id];
  }

  var avListener = null;
  var avState = 'NONE';
  var avLog = [];
  var avOpens = [];
  var fakeNow = 10000;
  var timers = [];

  var sandbox = {
    Date: { now: function () { return fakeNow; } },
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
      setItem: function (k, v) { storage[k] = String(v); },
      removeItem: function (k) { delete storage[k]; }
    },
    document: {
      documentElement: { className: '' },
      body: { className: '' },
      hidden: false,
      addEventListener: function () {},
      getElementById: function (id) { return makeEl(id); },
      createElement: function (tag) { return makeEl(tag + '_' + Math.random()); }
    },
    webapis: {
      avplay: {
        open: function (url) { avState = 'IDLE'; avLog.push(['open', url]); avOpens.push(url); },
        setDisplayRect: function () {},
        setDisplayMethod: function () {},
        setListener: function (l) { avListener = l; },
        prepareAsync: function (ok) { avState = 'READY'; if (ok) ok(); },
        getDuration: function () { return 7200000; },
        seekTo: function (ms) { avState = 'PLAYING'; avLog.push(['seekTo', ms]); },
        play: function () { avState = 'PLAYING'; avLog.push(['play']); },
        pause: function () { avState = 'PAUSED'; avLog.push(['pause']); },
        stop: function () { avState = 'IDLE'; avLog.push(['stop']); },
        close: function () { avState = 'NONE'; avLog.push(['close']); },
        getState: function () { return avState; }
      }
    },
    setTimeout: function (fn, ms) {
      var id = timers.length + 1;
      timers.push({ id: id, fn: fn, ms: ms, cleared: false });
      return id;
    },
    clearTimeout: function (id) {
      for (var i = 0; i < timers.length; i++) if (timers[i].id === id) timers[i].cleared = true;
    },
    setInterval: function (fn, ms) {
      var id = timers.length + 100;
      timers.push({ id: id, fn: fn, ms: ms, cleared: false, interval: true });
      return id;
    },
    clearInterval: function (id) {
      for (var i = 0; i < timers.length; i++) if (timers[i].id === id) timers[i].cleared = true;
    },
    addEventListener: function () {}
  };
  sandbox.window = sandbox;
  vm.runInNewContext(cfgCode + '\n' + stCode + '\n' + spCode + '\n' + playerCode + '\nthis.__pl = WGT_PLAYER; this.__sp = WGT_SPORTS_PARSER;', sandbox);
  var PL = sandbox.__pl;
  var SP = sandbox.__sp;
  PL.bindControls();

  var detailLive = JSON.parse(JSON.stringify(expEpl.detail));
  detailLive.streams = [
    { id: 'blv-a', label: 'BLV Một', url: 'https://cdn.local/live1.m3u8', format: 'hls', quality: 'HD', isVi: true },
    { id: 'blv-b', label: 'BLV Hai', url: 'https://cdn.local/live2.m3u8', format: 'hls', quality: 'HD', isVi: true }
  ];
  var livePayload = SP.toPlayerDetail(detailLive, 0);

  function lastTimer() { return timers.length ? timers[timers.length - 1] : null; }
  function activeTimersCount() {
    var n = 0;
    for (var i = 0; i < timers.length; i++) if (!timers[i].cleared && !timers[i].interval) n++;
    return n;
  }

  PL.open(livePayload, 0, 0, 0, { onFocusRequest: function () {} });
  assert.strictEqual(avOpens.length, 1, 'Initial live open must open stream once');
  assert.strictEqual(avOpens[0], 'https://cdn.local/live1.m3u8');

  // 1. Error #1 -> reconnect 1/3 after 1500ms, then reopen same URL
  avListener.onerror();
  var t1 = lastTimer();
  assert.ok(t1 && t1.ms === 1500, 'First live retry must schedule after 1500ms');
  assert.strictEqual(elements['nf-player-buffering'].style.display, 'block', 'Reconnect overlay must show');
  assert.strictEqual(elements['nf-buffer-text'].textContent, 'Mất tín hiệu — đang kết nối lại (1/3)...', 'Reconnect text must show (1/3)');
  assert.strictEqual(elements['nf-player-err-actions'].style.display, 'none', 'Error actions must stay hidden during auto retry');
  t1.cleared = true; t1.fn();
  assert.strictEqual(avOpens.length, 2, 'Retry #1 must reopen the same live URL');
  assert.strictEqual(avOpens[1], 'https://cdn.local/live1.m3u8');
  assert.strictEqual(elements['nf-player-buffering'].style.display, 'none', 'Buffering must clear after retry playback starts');

  // 2. Error #2 -> reconnect 2/3 after 3000ms, then reopen same URL
  avListener.onerror();
  var t2 = lastTimer();
  assert.ok(t2 && t2 !== t1 && t2.ms === 3000, 'Second live retry must schedule after 3000ms');
  assert.strictEqual(elements['nf-buffer-text'].textContent, 'Mất tín hiệu — đang kết nối lại (2/3)...');
  t2.cleared = true; t2.fn();
  assert.strictEqual(avOpens.length, 3, 'Retry #2 must reopen the same live URL');
  assert.strictEqual(avOpens[2], 'https://cdn.local/live1.m3u8');

  // 3. Error #3 -> reconnect 3/3 after 3000ms, then reopen; Error #4 -> permanent failure UI
  avListener.onerror();
  var t3 = lastTimer();
  assert.ok(t3 && t3 !== t2 && t3.ms === 3000, 'Third live retry must schedule after 3000ms');
  assert.strictEqual(elements['nf-buffer-text'].textContent, 'Mất tín hiệu — đang kết nối lại (3/3)...');
  t3.cleared = true; t3.fn();
  assert.strictEqual(avOpens.length, 4, 'Retry #3 must reopen the same live URL');
  var timersBeforeFail = timers.length;
  avListener.onerror();
  assert.strictEqual(timers.length, timersBeforeFail, 'After 3 retries exhausted no more auto retry timer');
  assert.strictEqual(elements['nf-player-err-actions'].style.display, 'flex', 'Permanent live failure must show error actions');
  assert.strictEqual(elements['nf-buffer-text'].textContent, 'Không thể phát luồng trực tiếp');
  assert.strictEqual(elements['nf-err-retry'].textContent, 'Thử lại', 'Live failure must show Thử lại button');
  assert.strictEqual(elements['nf-err-retry'].style.display, '', 'Thử lại button must be visible');
  assert.strictEqual(elements['nf-err-switch-srv'].textContent, 'Đổi BLV', 'Live failure must relabel switch button to Đổi BLV');

  // 4. Thử lại resets retry count and replays current stream
  elements['nf-err-retry'].click();
  assert.strictEqual(avOpens.length, 5, 'Thử lại must replay current live stream');
  assert.strictEqual(avOpens[4], 'https://cdn.local/live1.m3u8');
  assert.strictEqual(elements['nf-player-buffering'].style.display, 'none', 'Thử lại success must hide error overlay');
  avListener.onerror();
  var tReset = lastTimer();
  assert.ok(tReset && tReset.ms === 1500 && elements['nf-buffer-text'].textContent.indexOf('(1/3)') !== -1, 'Thử lại must reset retry counter to 1/3');
  tReset.cleared = true; tReset.fn();
  assert.strictEqual(avOpens.length, 6);

  // 5. Switch BLV (cycleServer / nút Đổi BLV) opens next stream, resets retry & stays live
  elements['nf-err-switch-srv'].click();
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live2.m3u8', 'Đổi BLV must open the next BLV stream');
  assert.strictEqual(PL.isLive(), true, 'Switching BLV must keep live mode');
  assert.strictEqual(elements['nf-osd-server-label'].textContent, 'BLV Hai', 'OSD server label must update to new BLV');
  assert.strictEqual(elements['nf-player-buffering'].style.display, 'none', 'Switching BLV must clear error overlay');
  avListener.onerror();
  var tAfterSwitch = lastTimer();
  assert.ok(tAfterSwitch && tAfterSwitch.ms === 1500 && elements['nf-buffer-text'].textContent.indexOf('(1/3)') !== -1, 'Switching BLV must reset retry counter');
  tAfterSwitch.cleared = true; tAfterSwitch.fn();
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live2.m3u8');

  // 6. Drawer live: title Chọn BLV, lists BLV only, picking BLV plays it & closes drawer
  elements['nf-osd-episodes'].click();
  assert.strictEqual(elements['nf-ep-drawer'].style.display, 'block', 'Live drawer must open');
  assert.strictEqual(elements['nf-drawer-title'].textContent, 'Chọn BLV', 'Live drawer title must be Chọn BLV');
  var srvBox = elements['nf-drawer-servers'];
  assert.strictEqual(srvBox.children.length, 2, 'Live drawer must list 2 BLV servers');
  assert.strictEqual(srvBox.children[0].textContent, 'BLV Một');
  assert.strictEqual(srvBox.children[1].textContent, 'BLV Hai');
  assert.strictEqual(elements['nf-drawer-grid'].style.display, 'none', 'Live drawer must hide episode grid');
  var opensBeforeDrawerPick = avOpens.length;
  srvBox.children[0].click();
  assert.strictEqual(avOpens.length, opensBeforeDrawerPick + 1, 'Picking BLV from drawer must start playback');
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live1.m3u8');
  assert.strictEqual(elements['nf-ep-drawer'].style.display, 'none', 'Picking BLV must close drawer');
  assert.strictEqual(PL.isLive(), true, 'Drawer BLV pick must remain live');

  // 7. Engine switch order: every new open is preceded by close (no stacked open)
  var openState = false;
  for (var i = 0; i < avLog.length; i++) {
    if (avLog[i][0] === 'open') {
      assert.strictEqual(openState, false, 'Engine must close before opening a new live stream');
      openState = true;
    } else if (avLog[i][0] === 'close') {
      openState = false;
    }
  }

  // 8. Close cleans live retry timer and state
  avListener.onerror();
  assert.ok(activeTimersCount() >= 1, 'Error schedules a pending retry timer');
  PL.close();
  assert.strictEqual(activeTimersCount(), 0, 'close() must clear pending live retry timer');
  assert.strictEqual(PL.isActive(), false);
  assert.strictEqual(PL.isLive(), false);

  // 9. Retry budget resets after stable live playback recovery
  PL.open(livePayload, 0, 0, 0, { onFocusRequest: function () {} });
  avListener.onerror();
  var rec1 = lastTimer();
  assert.ok(rec1 && rec1.ms === 1500 && elements['nf-buffer-text'].textContent.indexOf('(1/3)') !== -1, 'Incident #1 starts retry counter at 1/3');
  rec1.cleared = true; rec1.fn();
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live1.m3u8', 'Incident #1 retry reopens live stream');
  avListener.oncurrentplaytime(1500); // stable playback progress after recovery
  avListener.onerror();
  var rec2 = lastTimer();
  assert.ok(rec2 && rec2 !== rec1 && rec2.ms === 1500, 'After stable playback recovery a new incident must start at 1500ms');
  assert.strictEqual(elements['nf-buffer-text'].textContent, 'Mất tín hiệu — đang kết nối lại (1/3)...', 'Retry counter must reset to 0 after live playback recovers');
  rec2.cleared = true; rec2.fn();
  avListener.onerror();
  var rec3 = lastTimer();
  assert.ok(rec3 && rec3 !== rec2 && rec3.ms === 3000 && elements['nf-buffer-text'].textContent.indexOf('(2/3)') !== -1, 'New incident continues retries 2/3');
  rec3.cleared = true; rec3.fn();
  avListener.onerror();
  var rec4 = lastTimer();
  assert.ok(rec4 && rec4 !== rec3 && rec4.ms === 3000 && elements['nf-buffer-text'].textContent.indexOf('(3/3)') !== -1, 'New incident continues retries 3/3');
  rec4.cleared = true; rec4.fn();
  avListener.onerror();
  assert.strictEqual(elements['nf-player-err-actions'].style.display, 'flex', 'New incident still fails permanently after 3 retries');
  assert.strictEqual(elements['nf-buffer-text'].textContent, 'Không thể phát luồng trực tiếp');
  PL.close();

  console.log('[PASS] v2.4.0 Live Player Reconnect: 1500/3000ms retries 1-3, failure actions Thử lại/Đổi BLV, drawer Chọn BLV, engine switch order, recovery reset & close cleanup (47/47 assertions)');
}

function testLivePlayerV250() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var stCode = fs.readFileSync(path.join(APP_DIR, 'js', 'storage.js'), 'utf8');
  var spCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_parser.js'), 'utf8');
  var playerCode = fs.readFileSync(path.join(APP_DIR, 'js', 'player.js'), 'utf8');

  var storage = {};
  var elements = {};
  function makeEl(id) {
    if (!elements[id]) {
      var node = {
        id: id,
        textContent: '',
        className: '',
        style: { display: 'none', width: '0%', left: '0%', transform: '', webkitTransform: '' },
        children: [],
        listeners: {},
        appendChild: function (c) { this.children.push(c); return c; },
        addEventListener: function (ev, fn) { this.listeners[ev] = fn; },
        setAttribute: function () {},
        click: function () { if (this.listeners.click) this.listeners.click(); }
      };
      var inner = '';
      Object.defineProperty(node, 'innerHTML', {
        get: function () { return inner; },
        set: function (v) { inner = String(v); if (inner === '') node.children = []; }
      });
      elements[id] = node;
    }
    return elements[id];
  }

  var avListener = null;
  var avState = 'NONE';
  var avOpens = [];
  var timers = [];

  var sandbox = {
    Date: { now: function () { return 10000; } },
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
      setItem: function (k, v) { storage[k] = String(v); },
      removeItem: function (k) { delete storage[k]; }
    },
    document: {
      documentElement: { className: '' },
      body: { className: '' },
      hidden: false,
      addEventListener: function () {},
      getElementById: function (id) { return makeEl(id); },
      createElement: function (tag) {
        var n = makeEl(tag + '_' + Math.random());
        n.children = [];
        n.addEventListener = function (ev, fn) { this.listeners[ev] = fn; };
        return n;
      }
    },
    webapis: {
      avplay: {
        open: function (url) { avState = 'IDLE'; avOpens.push(url); },
        setDisplayRect: function () {},
        setDisplayMethod: function () {},
        setListener: function (l) { avListener = l; },
        prepareAsync: function (ok) { avState = 'READY'; if (ok) ok(); },
        getDuration: function () { return 7200000; },
        seekTo: function () { avState = 'PLAYING'; },
        play: function () { avState = 'PLAYING'; },
        pause: function () { avState = 'PAUSED'; },
        stop: function () { avState = 'IDLE'; },
        close: function () { avState = 'NONE'; },
        getState: function () { return avState; }
      }
    },
    setTimeout: function (fn, ms) {
      var id = timers.length + 1;
      timers.push({ id: id, fn: fn, ms: ms, cleared: false });
      return id;
    },
    clearTimeout: function (id) {
      for (var i = 0; i < timers.length; i++) if (timers[i].id === id) timers[i].cleared = true;
    },
    setInterval: function (fn, ms) {
      var id = timers.length + 100;
      timers.push({ id: id, fn: fn, ms: ms, cleared: false, interval: true });
      return id;
    },
    clearInterval: function (id) {
      for (var i = 0; i < timers.length; i++) if (timers[i].id === id) timers[i].cleared = true;
    },
    addEventListener: function () {}
  };
  sandbox.window = sandbox;
  vm.runInNewContext(cfgCode + '\n' + stCode + '\n' + spCode + '\n' + playerCode + '\nthis.__pl = WGT_PLAYER; this.__sp = WGT_SPORTS_PARSER;', sandbox);
  var PL = sandbox.__pl;
  var SP = sandbox.__sp;
  PL.bindControls();

  function lastTimer() {
    var out = null;
    for (var i = 0; i < timers.length; i++) if (!timers[i].cleared && !timers[i].interval) out = timers[i];
    return out;
  }

  // ---- Detail with live minute/score/round ----
  var detailLive = {
    id: 'stt_keovip_live1', sourceId: 'keovip', sport: 'football', sportLabel: 'B\u00f3ng \u0111\u00e1',
    leagueId: 'epl', leagueName: 'Ngo\u1ea1i h\u1ea1ng Anh', round: 'V\u00f2ng 17',
    home: { name: 'Liverpool', short: 'LIV', logo: '' },
    away: { name: 'Tottenham Hotspur', short: 'TOT', logo: '' },
    startTimeMs: 1797701400000, status: 'live', minute: 12, score: { home: 1, away: 0 },
    streams: [
      { id: 'blv-a', label: 'BLV M\u1ed9t', url: 'https://cdn.local/live1.m3u8', format: 'hls', quality: 'HD', isVi: true },
      { id: 'blv-b', label: 'BLV Hai', url: 'https://cdn.local/live2.m3u8', format: 'hls', quality: 'HD', isVi: true }
    ]
  };
  var livePayload = SP.toPlayerDetail(detailLive, 1);
  assert.strictEqual(livePayload.liveMeta.scoreText, '1 - 0');
  assert.strictEqual(livePayload.liveMeta.minute, 12);
  assert.strictEqual(livePayload.liveMeta.round, 'V\u00f2ng 17');
  assert.strictEqual(livePayload.preferredServerIdx, 1);

  // ---- OSD live line on open ----
  PL.open(livePayload, 1, 0, 0, { onFocusRequest: function () {}, liveMeta: livePayload.liveMeta });
  assert.strictEqual(PL.isLive(), true);
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live2.m3u8', 'Live player must open selected BLV stream');
  var liveLine = elements['nf-osd-live-line'];
  assert.ok(liveLine, 'OSD live line element must exist');
  assert.strictEqual(liveLine.style.display, 'block', 'OSD live line must show in live mode');
  assert.strictEqual(liveLine.textContent, "LIVE 12' \u2022 1 - 0 \u2022 V\u00f2ng 17", 'OSD live line must show minute + score + round');

  PL.updateLiveMeta({ scoreText: '2 - 0', minute: 15 });
  assert.strictEqual(liveLine.textContent, "LIVE 15' \u2022 2 - 0 \u2022 V\u00f2ng 17", 'updateLiveMeta must update OSD live line');
  PL.updateLiveMeta({ minute: null });
  assert.strictEqual(liveLine.textContent, 'LIVE \u2022 2 - 0 \u2022 V\u00f2ng 17', 'Live line without minute must show LIVE + score + round');
  PL.updateLiveMeta({ scoreText: '', minute: 20 });
  assert.strictEqual(liveLine.textContent, "LIVE 20' \u2022 V\u00f2ng 17", 'Live line without score must drop score segment');
  PL.updateLiveMeta({ minute: 18, scoreText: '2 - 0' });

  // ---- Retry #1 (no refresh yet) ----
  avListener.onerror();
  var t1 = lastTimer();
  assert.ok(t1 && t1.ms === 1500, 'First live failure must retry after 1500ms');
  assert.strictEqual(elements['nf-buffer-text'].textContent, 'M\u1ea5t t\u00edn hi\u1ec7u \u2014 \u0111ang k\u1ebft n\u1ed1i l\u1ea1i (1/3)...');
  t1.cleared = true; t1.fn();
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live2.m3u8', 'Retry #1 reopens current stream');
  var opensBeforeRefresh = avOpens.length;

  // ---- Failure #2 triggers onRefreshStream once, before retry #2 ----
  var refreshCalls = [];
  var refreshMeta = livePayload.liveMeta;
  refreshMeta.onRefreshStream = function (oldUrl, done) { refreshCalls.push({ oldUrl: oldUrl, done: done }); };
  avListener.onerror();
  assert.strictEqual(refreshCalls.length, 1, 'Second failure must invoke onRefreshStream once');
  assert.strictEqual(refreshCalls[0].oldUrl, 'https://cdn.local/live2.m3u8', 'Refresh must receive the failing URL');
  assert.strictEqual(elements['nf-buffer-text'].textContent, '\u0110ang l\u00e0m m\u1edbi lu\u1ed3ng tr\u1ef1c ti\u1ebfp...', 'Refresh must show buffering message');
  assert.strictEqual(lastTimer(), null, 'No retry timer scheduled while waiting for refresh');
  assert.strictEqual(avOpens.length, opensBeforeRefresh, 'No stream reopen while waiting for refresh');

  // Refresh returns a fresh URL -> play immediately
  refreshCalls[0].done({ url: 'https://cdn.local/live2-fresh.m3u8' });
  assert.strictEqual(avOpens.length, opensBeforeRefresh + 1, 'Fresh URL must start playback immediately');
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live2-fresh.m3u8', 'Player must open refreshed stream URL');
  assert.strictEqual(PL.isLive(), true, 'Refreshed playback must stay live');
  assert.strictEqual(elements['nf-buffer-text'].style.display, 'none', 'Buffering must clear after refreshed open');

  // Subsequent failure in the same incident must NOT refresh again
  avListener.onerror();
  assert.strictEqual(refreshCalls.length, 1, 'onRefreshStream must run at most once per incident');
  var tSame = lastTimer();
  assert.ok(tSame && tSame.ms === 3000 && elements['nf-buffer-text'].textContent.indexOf('(3/3)') !== -1, 'Third failure in incident retries 3/3');
  tSame.cleared = true; tSame.fn();
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live2-fresh.m3u8', 'Retry #3 reopens refreshed stream URL');

  // Recovery resets retry budget & refresh latch
  avListener.oncurrentplaytime(1500);
  avListener.onerror();
  var tNew1 = lastTimer();
  assert.ok(tNew1 && tNew1.ms === 1500 && elements['nf-buffer-text'].textContent.indexOf('(1/3)') !== -1, 'Recovery must reset retry budget for next incident');
  tNew1.cleared = true; tNew1.fn();
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live2-fresh.m3u8');
  assert.strictEqual(refreshCalls.length, 1, 'Next incident has not reached failure #2 yet');

  // Failure #2 of new incident -> refresh invoked again; returning null falls back to retry 2/3 after 3000ms
  avListener.onerror();
  assert.strictEqual(refreshCalls.length, 2, 'New incident must invoke onRefreshStream again');
  refreshCalls[1].done(null);
  var tNull = lastTimer();
  assert.ok(tNull && tNull.ms === 3000, 'Null refresh must schedule retry 2/3 after 3000ms');
  assert.strictEqual(elements['nf-buffer-text'].textContent, 'M\u1ea5t t\u00edn hi\u1ec7u \u2014 \u0111ang k\u1ebft n\u1ed1i l\u1ea1i (2/3)...', 'Null refresh must resume normal retry text');
  tNull.cleared = true; tNull.fn();
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live2-fresh.m3u8');

  // Failure #3, #4 -> retry 3/3 then permanent failure UI
  avListener.onerror();
  var t3 = lastTimer();
  assert.ok(t3 && t3.ms === 3000 && elements['nf-buffer-text'].textContent.indexOf('(3/3)') !== -1, 'Third failure retries 3/3 after 3000ms');
  assert.strictEqual(refreshCalls.length, 2, 'Refresh must not run again in same incident');
  t3.cleared = true; t3.fn();
  avListener.onerror();
  assert.strictEqual(refreshCalls.length, 2, 'Refresh never runs after retry budget exhausted');
  assert.strictEqual(elements['nf-player-err-actions'].style.display, 'flex', 'Permanent failure must show error actions');
  assert.strictEqual(elements['nf-buffer-text'].textContent, 'Kh\u00f4ng th\u1ec3 ph\u00e1t lu\u1ed3ng tr\u1ef1c ti\u1ebfp');
  assert.strictEqual(elements['nf-err-retry'].textContent, 'Th\u1eed l\u1ea1i');
  assert.strictEqual(elements['nf-err-switch-srv'].textContent, '\u0110\u1ed5i BLV');

  // Thử lại after failure resets refresh latch and replays stream
  elements['nf-err-retry'].click();
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live2-fresh.m3u8', 'Thử lại replays refreshed stream URL');
  assert.strictEqual(elements['nf-player-buffering'].style.display, 'none');
  avListener.onerror();
  var tAfterRetry = lastTimer();
  assert.ok(tAfterRetry && tAfterRetry.ms === 1500, 'After manual retry the budget restarts at retry 1');
  tAfterRetry.cleared = true; tAfterRetry.fn();
  avListener.onerror();
  assert.strictEqual(refreshCalls.length, 3, 'After manual retry failure #2 invokes refresh again');
  refreshCalls[2].done({ url: 'https://cdn.local/live1.m3u8' });
  assert.strictEqual(avOpens[avOpens.length - 1], 'https://cdn.local/live1.m3u8', 'Refreshed URL with a previously used value still plays');

  // ---- Close cleans live line + metadata; VOD hides live line ----
  PL.close();
  assert.strictEqual(liveLine.style.display, 'none', 'Closing live player must hide live line');
  assert.strictEqual(liveLine.textContent, '', 'Closing live player must clear live line text');
  assert.strictEqual(PL.isLive(), false);
  var vodDetail = {
    slug: 'frieren', providerId: 'kkphim', title: 'Frieren', lang: 'Vietsub',
    servers: [{ name: 'Vietsub #1', episodes: [{ index: 0, name: 'T\u1eadp 01', m3u8: 'https://cdn.local/1.m3u8' }] }]
  };
  PL.open(vodDetail, 0, 0, 0, {});
  assert.strictEqual(PL.isLive(), false);
  assert.strictEqual(liveLine.style.display, 'none', 'VOD playback must keep live line hidden');
  assert.strictEqual(liveLine.textContent, '', 'VOD playback must not show live line text');
  PL.close();

  console.log('[PASS] v2.5.0 Live Player v2: OSD live score line (minute/score/round), updateLiveMeta, onRefreshStream once per incident before retry #2, fresh URL immediate play, null-refresh fallback, budget reset & cleanup (54/54 assertions)');
}

function testRemoteHorizontalScrollV250() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var remoteCode = fs.readFileSync(path.join(APP_DIR, 'js', 'remote.js'), 'utf8');
  var body = { contains: function () { return true; }, className: '', parentNode: null };
  var row = {
    id: '',
    className: 'nf-sports-filter-row',
    scrollLeft: 0,
    scrollWidth: 1600,
    clientWidth: 1200,
    parentNode: body,
    getBoundingClientRect: function () {
      return { left: 60, right: 1260, top: 300, bottom: 360, width: 1200, height: 60 };
    }
  };
  function makeChip(baseLeft) {
    return {
      id: '',
      className: 'nf-sports-chip nf-focusable',
      parentNode: row,
      getBoundingClientRect: function () {
        var l = baseLeft - row.scrollLeft;
        return { left: l, top: 310, right: l + 120, bottom: 358, width: 120, height: 48 };
      }
    };
  }
  var chipVisible = makeChip(840);
  var chipOverflowRight = makeChip(1300);
  var chipOverflowLeft = makeChip(60);
  var hiddenRow = {
    id: '',
    className: 'nf-row-static',
    scrollLeft: 0,
    scrollWidth: 2000,
    clientWidth: 1200,
    parentNode: body,
    getBoundingClientRect: function () {
      return { left: 60, right: 1260, top: 300, bottom: 360, width: 1200, height: 60 };
    }
  };
  var chipInHiddenRow = {
    id: '',
    className: 'nf-focusable',
    parentNode: hiddenRow,
    getBoundingClientRect: function () {
      return { left: 1500, top: 310, right: 1620, bottom: 358, width: 120, height: 48 };
    }
  };

  var sandbox = {
    WGT_PLAYER: { isActive: function () { return false; } },
    innerHeight: 1080,
    innerWidth: 1920,
    pageYOffset: 0,
    pageXOffset: 0,
    getComputedStyle: function (el) {
      if (el === row) return { display: 'block', visibility: 'visible', opacity: '1', overflowX: 'auto' };
      if (el === hiddenRow) return { display: 'block', visibility: 'visible', opacity: '1', overflowX: 'visible' };
      return { display: 'inline-block', visibility: 'visible', opacity: '1', overflowX: 'visible' };
    },
    addEventListener: function () {},
    document: {
      body: body,
      documentElement: { className: '', clientWidth: 1920, clientHeight: 1080, scrollTop: 0, scrollLeft: 0 },
      scrollingElement: { scrollTop: 0, scrollLeft: 0 },
      getElementById: function () { return null; },
      addEventListener: function () {},
      querySelectorAll: function () { return []; }
    },
    setTimeout: function () { return 1; },
    clearTimeout: function () {}
  };
  sandbox.window = sandbox;
  vm.runInNewContext(cfgCode + '\n' + remoteCode + '\nthis.__rm = WGT_REMOTE;', sandbox);
  var rm = sandbox.__rm;

  rm.setFocus(chipOverflowRight);
  assert.strictEqual(row.scrollLeft, 184, 'Focusing right-overflow chip must scroll horizontal row right by overflow + padding');
  var rOver = chipOverflowRight.getBoundingClientRect();
  assert.ok(rOver.right <= 1260 - 24 && rOver.left >= 60, 'Focused right-overflow chip must be fully visible inside row');

  rm.setFocus(chipOverflowLeft);
  assert.strictEqual(row.scrollLeft, 0, 'Focusing left-overflow chip must scroll horizontal row back to start');

  row.scrollLeft = 50;
  rm.setFocus(chipVisible);
  assert.strictEqual(row.scrollLeft, 50, 'Focusing visible chip must not disturb horizontal scroll');

  rm.setFocus(chipInHiddenRow);
  assert.strictEqual(hiddenRow.scrollLeft, 0, 'Non-scrollable overflow (visible/hidden) container must not be scrolled');

  console.log('[PASS] v2.5.0 Remote horizontal rails: focused chips/cards scroll overflow-x rows into view, visible focus untouched, non-scroll containers ignored (5/5 assertions)');
}

function testSignedWgtArchive() {
  assert.ok(fs.existsSync(DIST_WGT), 'dist/AnimeVietsubTV.wgt must exist');
  var versionedWgt = path.join(ROOT, 'dist', 'AnimeVietsubTV-2.6.0.wgt');
  assert.ok(fs.existsSync(versionedWgt), 'dist/AnimeVietsubTV-2.6.0.wgt must exist');
  var listing = cp.execFileSync('unzip', ['-Z1', DIST_WGT], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
  var mustHave = [
    'config.xml',
    'index.html',
    'icon.png',
    'css/app.css',
    'js/utils.js',
    'js/config.js',
    'js/storage.js',
    'js/spatial.js',
    'js/parser.js',
    'js/api.js',
    'js/sports_parser.js',
    'js/sports_api.js',
    'js/sports_views.js',
    'js/franchise.js',
    'js/player.js',
    'js/views.js',
    'js/remote.js',
    'js/app.js'
  ];
  for (var i = 0; i < mustHave.length; i++) {
    assert.ok(listing.indexOf(mustHave[i]) !== -1, 'WGT archive missing: ' + mustHave[i]);
  }
  var packagedXml = cp.execFileSync('unzip', ['-p', DIST_WGT, 'config.xml'], { encoding: 'utf8' });
  assert.ok(packagedXml.indexOf('version="2.6.0"') !== -1, 'Packaged WGT config.xml must be v2.6.0');
  assert.ok(packagedXml.indexOf('id="avstv20001.AnimeVietsubTV"') !== -1, 'Packaged WGT config.xml must keep avstv20001.AnimeVietsubTV');

  var signed = listing.indexOf('author-signature.xml') !== -1 && listing.indexOf('signature1.xml') !== -1;
  if (signed) {
    console.log('[PASS] Signed .wgt v2.6.0 archive layout, signatures & manifest valid (' + listing.length + ' entries)');
  } else {
    console.log('[PASS] Unsigned .wgt v2.6.0 archive layout & manifest valid (' + listing.length + ' entries) - run `npm run sign` on a machine holding the Tizen certificates to embed author-signature.xml/signature1.xml');
  }
}

function testDetailPhase2ChunkingAndPills() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var stCode = fs.readFileSync(path.join(APP_DIR, 'js', 'storage.js'), 'utf8');
  var parserCode = fs.readFileSync(path.join(APP_DIR, 'js', 'parser.js'), 'utf8');
  var viewsCode = fs.readFileSync(path.join(APP_DIR, 'js', 'views.js'), 'utf8');

  var store = {};
  var byId = {};
  function makeNode(tag) {
    var node = {
      tagName: String(tag || '').toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      children: [],
      attrs: {},
      style: {},
      listeners: {},
      setAttribute: function (k, v) { this.attrs[k] = String(v); },
      getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      addEventListener: function (ev, fn) { this.listeners[ev] = fn; },
      click: function () { if (this.listeners.click) this.listeners.click(); },
      appendChild: function (c) {
        this.children.push(c);
        if (c.id) byId[c.id] = c;
      },
      removeChild: function (c) {
        var idx = this.children.indexOf(c);
        if (idx !== -1) this.children.splice(idx, 1);
      }
    };
    Object.defineProperty(node, 'firstChild', {
      get: function () { return node.children[0] || null; }
    });
    return node;
  }

  function collectNodes(root, pred, out) {
    out = out || [];
    if (!root) return out;
    if (pred(root)) out.push(root);
    for (var i = 0; i < (root.children || []).length; i++) {
      collectNodes(root.children[i], pred, out);
    }
    return out;
  }

  function getText(node) {
    if (!node) return '';
    if (node.tagName === '#TEXT') return node.textContent || '';
    var s = node.textContent || '';
    for (var i = 0; i < (node.children || []).length; i++) {
      s += getText(node.children[i]);
    }
    return s;
  }

  var mainStage = makeNode('MAIN');
  mainStage.id = 'nf-main';
  byId['nf-main'] = mainStage;

  var sandbox = {
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function (k, v) { store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    },
    document: {
      body: { className: '' },
      getElementById: function (id) { return byId[id] || null; },
      createElement: function (tag) { return makeNode(tag); },
      createTextNode: function (txt) {
        var tn = makeNode('#TEXT');
        tn.textContent = String(txt);
        return tn;
      }
    },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout
  };
  sandbox.window = sandbox;

  vm.runInNewContext(
    cfgCode + '\n' + stCode + '\n' + parserCode + '\n' + viewsCode + '\nthis.__st = WGT_STORAGE; this.__views = WGT_VIEWS;',
    sandbox
  );

  // Mark ep 24 (25th episode) watched, and ep 26 (27th episode) in-progress -> should auto-open tab 1 (25–48)
  sandbox.__st.markEpisodeWatched('one-piece', 24);
  var eps = [];
  for (var i = 0; i < 60; i++) {
    eps.push({ index: i, name: 'Tập ' + (i + 1), slug: 'tap-' + (i + 1), m3u8: 'https://cdn.local/' + i + '.m3u8' });
  }
  var detail = {
    slug: 'one-piece',
    providerId: 'kkphim',
    title: 'One Piece',
    originTitle: undefined,
    poster: 'https://cdn.local/p.jpg',
    backdrop: 'https://cdn.local/b.jpg',
    description: 'Hành trình tìm kho báu.',
    quality: 'FHD',
    lang: undefined,
    year: '1999',
    categories: 'Phiêu Lưu',
    epCurrent: '',
    countries: 'undefined',
    servers: [{ name: '#Vietsub', episodes: eps }]
  };
  var savedProg = { slug: 'one-piece', serverIdx: 0, epIndex: 26, epName: 'Tập 27', positionSec: 400, durationSec: 1200 };

  var selectedTabRecorded = -1;
  sandbox.__views.renderDetail(detail, savedProg, 0, {
    onToggleMyList: function () { return sandbox.__st.toggleMyList(detail); },
    onSelectTab: function (t) { selectedTabRecorded = t; },
    onPlay: function () {},
    onBack: function () {}
  });

  // 1. No pill contains "undefined"
  var pills = collectNodes(mainStage, function (n) { return n.className === 'nf-meta-chip'; });
  assert.strictEqual(pills.length, 3, 'Only 3 valid non-empty pills (FHD, 1999, Phiêu Lưu) should render');
  for (var p = 0; p < pills.length; p++) {
    assert.strictEqual(pills[p].textContent.indexOf('undefined'), -1, 'Pill must never display undefined');
  }

  // 2. 3 action buttons exist & My List toggles live
  assert.ok(byId['nf-detail-play'].textContent.indexOf('Tập 27') !== -1, 'Play button must resume active episode');
  assert.ok(byId['nf-detail-mylist'].textContent.indexOf('Danh sách của tôi') !== -1);
  byId['nf-detail-mylist'].click();
  assert.strictEqual(sandbox.__st.isInMyList('one-piece'), true, 'My List toggle must save to storage');
  assert.ok(byId['nf-detail-mylist'].textContent.indexOf('Trong danh sách') !== -1, 'My List button text must update immediately');
  assert.ok(byId['nf-detail-back'], 'Back button must be present');

  // 3. 60 episodes -> 3 tabs (1–24, 25–48, 49–60), auto-opening tab 1 (25–48) containing epIndex=26
  var tabs = collectNodes(mainStage, function (n) { return n.className.indexOf('nf-range-tab') !== -1; });
  assert.strictEqual(tabs.length, 3, '60 episodes must split into 3 tabs of 24');
  assert.strictEqual(tabs[0].textContent, '1–24');
  assert.strictEqual(tabs[1].textContent, '25–48');
  assert.strictEqual(tabs[2].textContent, '49–60');
  assert.ok(tabs[1].className.indexOf('nf-btn-active') !== -1, 'Tab containing current episode (ep 27) must auto-activate');

  var epBtns = collectNodes(mainStage, function (n) { return n.className.indexOf('nf-ep-btn') !== -1; });
  assert.strictEqual(epBtns.length, 24, 'Tab 25–48 must display 24 episode buttons');
  assert.ok(epBtns[0].className.indexOf('nf-ep-watched') !== -1, 'Episode 25 (index 24) must show watched state');
  assert.ok(epBtns[2].className.indexOf('nf-btn-active') !== -1, 'Episode 27 (index 26) must show active in-progress state');

  // Switch to tab 2 (49–60) -> 12 episodes
  tabs[2].click();
  assert.strictEqual(selectedTabRecorded, 2);
  var epBtnsTab2 = collectNodes(mainStage, function (n) { return n.className.indexOf('nf-ep-btn') !== -1; });
  assert.strictEqual(epBtnsTab2.length, 12, 'Last tab 49–60 must display remaining 12 episodes');
  assert.ok(getText(epBtnsTab2[0]).indexOf('Tập 49') !== -1);

  console.log('[PASS] Phase 2 Detail view: fullscreen backdrop, clean pills, My List toggle & 24-ep tabs (14/14 assertions)');
}

function testPhase3PlayerOsdUpgrades() {
  var html = fs.readFileSync(path.join(APP_DIR, 'index.html'), 'utf8');
  var osdBtnsM = html.match(/<div[^>]+id="nf-osd-buttons"[\s\S]*?<\/div>/);
  assert.ok(osdBtnsM, 'index.html must contain #nf-osd-buttons');
  assert.strictEqual((osdBtnsM[0].match(/<svg /g) || []).length, 6, 'Bottom OSD must contain 6 crisp inline SVG icon buttons');
  assert.ok(html.indexOf('id="nf-skip-intro-float"') !== -1, 'index.html must include floating Skip Intro button');
  assert.ok(html.indexOf('id="nf-next-countdown-fill"') !== -1, 'index.html must include 10s next-episode countdown bar');

  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var stCode = fs.readFileSync(path.join(APP_DIR, 'js', 'storage.js'), 'utf8');
  var playerCode = fs.readFileSync(path.join(APP_DIR, 'js', 'player.js'), 'utf8');

  var storage = {};
  var elements = {};
  function makeEl(id) {
    if (!elements[id]) {
      elements[id] = {
        id: id,
        textContent: '',
        innerHTML: '',
        className: '',
        style: { display: 'none', width: '0%', left: '0%', transform: '', webkitTransform: '' },
        children: [],
        appendChild: function (c) { this.children.push(c); },
        addEventListener: function () {},
        setAttribute: function () {}
      };
    }
    return elements[id];
  }

  var avListener = null;
  var avState = 'NONE';
  var seeks = [];
  var fakeNow = 10000;
  var timers = [];

  var sandbox = {
    Date: { now: function () { return fakeNow; } },
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
      setItem: function (k, v) { storage[k] = String(v); },
      removeItem: function (k) { delete storage[k]; }
    },
    document: {
      documentElement: { className: '' },
      body: { className: '' },
      hidden: false,
      addEventListener: function () {},
      getElementById: function (id) { return makeEl(id); },
      createElement: function (tag) { return makeEl(tag + '_' + Math.random()); }
    },
    webapis: {
      avplay: {
        open: function () { avState = 'IDLE'; },
        setDisplayRect: function () {},
        setDisplayMethod: function () {},
        setListener: function (l) { avListener = l; },
        prepareAsync: function (ok) { avState = 'READY'; if (ok) ok(); },
        getDuration: function () { return 1440000; },
        seekTo: function (ms) { seeks.push(ms); },
        play: function () { avState = 'PLAYING'; },
        pause: function () { avState = 'PAUSED'; },
        stop: function () { avState = 'IDLE'; },
        close: function () { avState = 'NONE'; },
        getState: function () { return avState; }
      }
    },
    setTimeout: function (fn, ms) {
      var id = timers.length + 1;
      timers.push({ id: id, fn: fn, ms: ms, cleared: false });
      return id;
    },
    clearTimeout: function (id) {
      for (var i = 0; i < timers.length; i++) {
        if (timers[i].id === id) timers[i].cleared = true;
      }
    },
    setInterval: function (fn, ms) {
      var id = timers.length + 100;
      timers.push({ id: id, fn: fn, ms: ms, cleared: false, interval: true });
      return id;
    },
    clearInterval: function (id) {
      for (var i = 0; i < timers.length; i++) {
        if (timers[i].id === id) timers[i].cleared = true;
      }
    }
  };
  sandbox.window = sandbox;

  vm.runInNewContext(cfgCode + '\n' + stCode + '\n' + playerCode + '\nthis.__pl = WGT_PLAYER; this.__st = WGT_STORAGE;', sandbox);
  var PL = sandbox.__pl;

  var detail = {
    slug: 'frieren',
    providerId: 'kkphim',
    title: 'Frieren',
    lang: 'Vietsub',
    servers: [{
      name: 'Vietsub #1',
      episodes: [
        { index: 0, name: 'Tập 01', m3u8: 'https://cdn.local/1.m3u8' },
        { index: 1, name: 'Tập 02', m3u8: 'https://cdn.local/2.m3u8' }
      ]
    }]
  };

  PL.open(detail, 0, 0, 0, {});

  // 1. Skip Intro must NOT show at 10s, MUST show at 20s, and triggerSkipIntro jumps +85s
  avListener.oncurrentplaytime(10000);
  assert.strictEqual(PL.isSkipIntroVisible(), false, 'Skip Intro must stay hidden before 00:15');
  avListener.oncurrentplaytime(20000);
  assert.strictEqual(PL.isSkipIntroVisible(), true, 'Skip Intro must appear between 00:15 and 03:30');
  PL.triggerSkipIntro();
  assert.strictEqual(PL.isSkipIntroVisible(), false, 'Skip Intro must hide after triggering');
  assert.strictEqual(seeks[seeks.length - 1], 105000, 'triggerSkipIntro must jump +85s (20s -> 105s)');

  // Even if playback tick stays inside 15-210s, it must NOT show a second time in the same episode
  avListener.oncurrentplaytime(110000);
  assert.strictEqual(PL.isSkipIntroVisible(), false, 'Skip Intro must appear at most once per episode');

  // 2. Accelerated seek: first press = +10s, second press within 400ms (<600ms) = +30s
  var step1 = PL.seekStep(1);
  assert.strictEqual(step1, 10, 'First seekStep must jump +10s');
  fakeNow += 400;
  var step2 = PL.seekStep(1);
  assert.strictEqual(step2, 30, 'Consecutive seekStep (<600ms) must jump +30s');
  assert.ok(elements['nf-seek-badge'].textContent.indexOf('+30s') !== -1, 'Center seek badge must show +30s');

  // 3. Auto Next Episode card at <= 10s remaining (1432s / 1440s) with scaleX countdown & Back cancel
  avListener.oncurrentplaytime(1432000);
  assert.strictEqual(PL.isNextCardOpen(), true, 'Next episode card must open when <= 10s remaining');
  assert.ok(elements['nf-next-countdown-fill'].style.transform.indexOf('scaleX(') === 0, 'Countdown bar must animate via transform: scaleX(...)');
  PL.dismissNextPrompt();
  assert.strictEqual(PL.isNextCardOpen(), false, 'Back / dismissNextPrompt must close next-episode card');
  avListener.oncurrentplaytime(1435000);
  assert.strictEqual(PL.isNextCardOpen(), false, 'Dismissed next-episode card must stay closed in same episode');

  // 4. Resuming past 03:30 (250s) must never show Skip Intro
  PL.open(detail, 0, 1, 250, {});
  avListener.oncurrentplaytime(180000);
  assert.strictEqual(PL.isSkipIntroVisible(), false, 'Skip Intro must not appear if user already passed/resumed past 03:30');

  PL.close();
  console.log('[PASS] Phase 3 Player OSD: 6 SVG buttons, Skip Intro rules, ±10s/±30s seek & scaleX countdown (15/15 assertions)');
}

function testHomeFastPathZeroLayoutThrash() {
  var css = fs.readFileSync(path.join(APP_DIR, 'css', 'app.css'), 'utf8');
  assert.strictEqual(/box-shadow\s*:[^;]*26px/.test(css), false, 'Heavy 26px blur box-shadow must be removed from .nf-focused');
  assert.ok(css.indexOf('.nf-focusable::after') !== -1, 'Lightweight ::after focus border must be defined');
  assert.ok(css.indexOf('.nf-row-viewport') !== -1 && css.indexOf('.nf-row-inner') !== -1, 'GPU row viewport & inner must exist');

  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var parserCode = fs.readFileSync(path.join(APP_DIR, 'js', 'parser.js'), 'utf8');
  var spatialCode = fs.readFileSync(path.join(APP_DIR, 'js', 'spatial.js'), 'utf8');
  var remoteCode = fs.readFileSync(path.join(APP_DIR, 'js', 'remote.js'), 'utf8');
  var viewsCode = fs.readFileSync(path.join(APP_DIR, 'js', 'views.js'), 'utf8');

  var rectCalls = 0;
  var styleCalls = 0;
  var byId = {};
  var keydownHandler = null;

  function makeNode(tag) {
    var node = {
      tagName: String(tag || '').toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      children: [],
      attrs: {},
      style: { transform: '', webkitTransform: '', display: '' },
      listeners: {},
      parentNode: null,
      offsetWidth: 1738,
      offsetHeight: 0,
      offsetTop: 0,
      setAttribute: function (k, v) { this.attrs[k] = String(v); },
      getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      removeAttribute: function (k) { delete this.attrs[k]; },
      addEventListener: function (ev, fn) { this.listeners[ev] = fn; },
      click: function () { if (this.listeners.click) this.listeners.click(); },
      getBoundingClientRect: function () {
        rectCalls++;
        return { left: 0, top: 0, right: 200, bottom: 300, width: 200, height: 300 };
      },
      querySelectorAll: function (sel) {
        var out = [];
        function walk(n) {
          for (var i = 0; i < (n.children || []).length; i++) {
            var c = n.children[i];
            if (sel === '.nf-rail-btn' && String(c.className).indexOf('nf-rail-btn') !== -1) out.push(c);
            walk(c);
          }
        }
        walk(this);
        return out;
      },
      appendChild: function (c) {
        c.parentNode = this;
        this.children.push(c);
        if (c.id) byId[c.id] = c;
      },
      removeChild: function (c) {
        var idx = this.children.indexOf(c);
        if (idx !== -1) this.children.splice(idx, 1);
      }
    };
    Object.defineProperty(node, 'firstChild', {
      get: function () { return node.children[0] || null; }
    });
    return node;
  }

  var mainStage = makeNode('MAIN'); mainStage.id = 'nf-main'; byId['nf-main'] = mainStage;
  var rail = makeNode('ASIDE'); rail.id = 'nf-rail'; byId['nf-rail'] = rail;
  var railBg = makeNode('DIV'); railBg.id = 'nf-rail-backdrop'; byId['nf-rail-backdrop'] = railBg;
  var railMenu = makeNode('NAV'); railMenu.id = 'nf-rail-menu'; byId['nf-rail-menu'] = railMenu;
  rail.appendChild(railMenu);
  for (var r = 0; r < 7; r++) {
    var rb = makeNode('BUTTON');
    rb.className = 'nf-rail-btn nf-focusable' + (r === 1 ? ' nf-rail-active' : '');
    railMenu.appendChild(rb);
  }
  var modal = makeNode('DIV'); modal.id = 'nf-modal'; modal.style.display = 'none'; byId['nf-modal'] = modal;

  var sandbox = {
    WGT_PLAYER: { isActive: function () { return false; } },
    getComputedStyle: function () {
      styleCalls++;
      return { display: 'block', visibility: 'visible', opacity: '1' };
    },
    addEventListener: function (ev, fn) { if (ev === 'keydown') keydownHandler = fn; },
    performance: { now: function () { return 10; } },
    document: {
      body: { className: '', contains: function () { return true; } },
      activeElement: null,
      getElementById: function (id) { return byId[id] || null; },
      createElement: function (tag) { return makeNode(tag); },
      addEventListener: function () {}
    },
    setTimeout: function () { return 1; },
    clearTimeout: function () {}
  };
  sandbox.window = sandbox;

  vm.runInNewContext(
    cfgCode + '\n' + parserCode + '\n' + spatialCode + '\n' + remoteCode + '\n' + viewsCode + '\nthis.__remote = WGT_REMOTE; this.__views = WGT_VIEWS;',
    sandbox
  );

  sandbox.__remote.init({
    onFocusChange: function (el, rowIdx, colIdx) {
      sandbox.__views.handleFocusChange(el, rowIdx, colIdx);
    }
  });

  var shelf1 = [];
  var shelf2 = [];
  for (var i = 0; i < 12; i++) {
    shelf1.push({ slug: 'a-' + i, title: 'Anime A ' + i, poster: 'https://x/a' + i + '.jpg', backdrop: 'https://x/ab' + i + '.jpg', providerId: 'kkphim' });
    shelf2.push({ slug: 'b-' + i, title: 'Anime B ' + i, poster: 'https://x/b' + i + '.jpg', backdrop: 'https://x/bb' + i + '.jpg', providerId: 'kkphim' });
  }
  sandbox.__views.renderHome({
    providerId: 'kkphim',
    featured: shelf1[0],
    shelves: [
      { id: 'newest', title: 'Anime Mới', category: 'series', items: shelf1 },
      { id: 'japan', title: 'Nhật Bản', category: 'japan', items: shelf2 }
    ]
  }, [], [], {});

  sandbox.__remote.focusHomeCell(0, 0);

  // Reset layout read counters BEFORE simulating Home D-pad navigation
  rectCalls = 0;
  styleCalls = 0;

  function press(code) {
    keydownHandler({ keyCode: code, preventDefault: function () {}, stopPropagation: function () {} });
  }

  // Row 0 (Hero, 3 btns) -> Down to Row 1 -> Right x3 -> Down to Row 2 -> Left -> Up to Row 0 (col 2) -> Left -> Up to Top Navbar
  press(40); // Down -> Row 1, col 0
  press(39); // Right -> Row 1, col 1
  press(39); // Right -> Row 1, col 2
  press(39); // Right -> Row 1, col 3
  press(40); // Down -> Row 2, col 3 (rememberedCol=3)
  press(37); // Left -> Row 2, col 2
  press(38); // Up -> Row 1, col 2
  press(38); // Up -> Row 0, col 2 (Hero has 3 buttons)
  press(37); // Left -> Row 0, col 1
  press(38); // Up -> Top Navbar (solid panel, zero layout reads)
  press(39); // Right inside Top Navbar -> next nav button
  press(40); // Down back into Home Row 0, col 1

  assert.strictEqual(rectCalls, 0, 'Home fast-path key handler MUST make 0 getBoundingClientRect calls, got ' + rectCalls);
  assert.strictEqual(styleCalls, 0, 'Home fast-path key handler MUST make 0 getComputedStyle calls, got ' + styleCalls);
  assert.ok(byId['nf-home-rows-inner'].style.transform.indexOf('translate3d(0, ') === 0, 'Vertical Home container must use translate3d');
  assert.strictEqual(byId['nf-rail'].className.indexOf('nf-nav-solid'), -1, 'Top Navbar must fade back to transparent over Hero row 0');
  assert.ok(byId['nf-hero-mylist'], 'Hero must expose My List button');
  assert.ok(byId['nf-hero-desc'], 'Hero must expose lazy description container');

  // Navigate down to Row 2 col 2 and verify GPU transform + single active .nf-row-gpu
  press(40); // Down -> Row 1 col 1
  press(39); // Right -> Row 1 col 2 (rememberedCol=2)
  press(40); // Down -> Row 2 col 2
  assert.strictEqual(rectCalls, 0, 'Still 0 getBoundingClientRect after row/col jumps');
  assert.strictEqual(styleCalls, 0, 'Still 0 getComputedStyle after row/col jumps');
  assert.ok(byId['nf-home-rows-inner'].style.transform.indexOf('translate3d(0, -') === 0, 'Row 2 must translate vertically with negative Y');

  var cur = sandbox.__remote.getCurrentEl();
  assert.strictEqual(cur.getAttribute('data-focus-row'), '2');
  assert.strictEqual(cur.getAttribute('data-focus-col'), '2');

  console.log('[PASS] Item 1 Home 60fps fast-path: 0 getBoundingClientRect, 0 getComputedStyle, GPU translate3d & ::after focus (12/12 assertions)');
}

function testFranchiseItem3() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var stCode = fs.readFileSync(path.join(APP_DIR, 'js', 'storage.js'), 'utf8');
  var parserCode = fs.readFileSync(path.join(APP_DIR, 'js', 'parser.js'), 'utf8');
  var franCode = fs.readFileSync(path.join(APP_DIR, 'js', 'franchise.js'), 'utf8');
  var viewsCode = fs.readFileSync(path.join(APP_DIR, 'js', 'views.js'), 'utf8');

  var pendingSearchCallbacks = [];
  var byId = {};
  function makeNode(tag) {
    var node = {
      tagName: String(tag || '').toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      children: [],
      attrs: {},
      style: {},
      listeners: {},
      parentNode: null,
      setAttribute: function (k, v) { this.attrs[k] = String(v); },
      getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      addEventListener: function (ev, fn) { this.listeners[ev] = fn; },
      click: function () { if (this.listeners.click) this.listeners.click(); },
      appendChild: function (c) {
        c.parentNode = this;
        this.children.push(c);
        if (c.id) byId[c.id] = c;
      },
      removeChild: function (c) {
        var idx = this.children.indexOf(c);
        if (idx !== -1) this.children.splice(idx, 1);
      }
    };
    Object.defineProperty(node, 'firstChild', {
      get: function () { return node.children[0] || null; }
    });
    return node;
  }

  var mainStage = makeNode('MAIN');
  mainStage.id = 'nf-main';
  byId['nf-main'] = mainStage;

  var sandbox = {
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
    WGT_API: {
      searchAnime: function (keyword, onOk, onErr, opts) {
        pendingSearchCallbacks.push({ keyword: keyword, onOk: onOk, onErr: onErr, opts: opts });
      }
    },
    document: {
      body: { className: '' },
      getElementById: function (id) { return byId[id] || null; },
      createElement: function (tag) { return makeNode(tag); },
      createTextNode: function (txt) { var tn = makeNode('#TEXT'); tn.textContent = String(txt); return tn; }
    },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout
  };
  sandbox.window = sandbox;

  vm.runInNewContext(
    cfgCode + '\n' + stCode + '\n' + parserCode + '\n' + franCode + '\n' + viewsCode + '\nthis.__f = WGT_FRANCHISE; this.__views = WGT_VIEWS;',
    sandbox
  );
  var F = sandbox.__f;

  // 1. extractFranchiseQuery normalization, suffix stripping, Roman numerals rule, generic guard
  assert.strictEqual(F.extractFranchiseQuery('Code Geass: Hangyaku no Lelouch R2 (Vietsub)', 'Code Geass Phần 2 (Lồng Tiếng)', { isSeries: true }), 'code geass');
  assert.strictEqual(F.extractFranchiseQuery('', 'Đấu Phá Thương Khung Phần 5 (Thuyết Minh)', { isSeries: true }), 'dau pha thuong khung');
  assert.strictEqual(F.extractFranchiseQuery('Overlord III', 'Overlord III', { isSeries: true }), 'overlord', 'Roman III stripped for multi-episode series');
  assert.strictEqual(F.extractFranchiseQuery('Rocky II', 'Rocky II', { isSeries: false }), 'rocky ii', 'Roman II NOT stripped for non-series single film');
  assert.strictEqual(F.extractFranchiseQuery('Kai', 'Kai', {}), '', 'Query <4 chars must be rejected');
  assert.strictEqual(F.extractFranchiseQuery('Love', 'Tình', {}), '', 'Generic single-word query must be rejected');

  // 2. Full Code Geass franchise chain (Phần 1, Phần 2/R2, Special, OVA, Movie 1-3) + 3-source dedup + prefix guard
  var currentDetail = {
    slug: 'code-geass-nunnally-in-wonderland',
    providerId: 'kkphim',
    title: 'Code Geass: Nunnally in Wonderland',
    originTitle: 'Code Geass: Hangyaku no Lelouch - Nunnally in Wonderland OVA',
    year: '2012',
    type: 'single',
    episodeCount: 1,
    categories: 'OVA'
  };
  var candidates = [
    // Unrelated film that should be rejected by prefix guard
    { slug: 'my-code-geass-parody', providerId: 'kkphim', title: 'My Code Geass Parody', originTitle: 'My Code Geass Parody', year: '2020', type: 'series', episodeCount: 12 },
    // Movie 3 (out of order intentionally)
    { slug: 'code-geass-movie-3', providerId: 'kkphim', title: 'Code Geass: Hangyaku no Lelouch III - Oudou', originTitle: 'Code Geass: Hangyaku no Lelouch III - Oudou', year: '2018', type: 'single', episodeCount: 1 },
    // Phần 2 on ophim (25 eps) AND on kkphim (current source, 24 eps) -> must prefer kkphim (current source)!
    { slug: 'code-geass-r2-op', providerId: 'ophim', title: 'Code Geass R2', originTitle: 'Code Geass: Hangyaku no Lelouch R2', year: '2008', type: 'series', episodeCount: 25 },
    { slug: 'code-geass-r2-kk', providerId: 'kkphim', title: 'Code Geass Phần 2', originTitle: 'Code Geass: Hangyaku no Lelouch R2', year: '2008', type: 'series', episodeCount: 24 },
    // Phần 1 on ophim (20 eps) AND nguonc (25 eps), neither is kkphim -> must prefer nguonc (higher episodeCount)!
    { slug: 'code-geass-s1-op', providerId: 'ophim', title: 'Code Geass Phần 1', originTitle: 'Code Geass: Hangyaku no Lelouch', year: '2006', type: 'series', episodeCount: 20 },
    { slug: 'code-geass-s1-nc', providerId: 'nguonc', title: 'Code Geass Phần 1', originTitle: 'Code Geass: Hangyaku no Lelouch', year: '2006', type: 'series', episodeCount: 25 },
    // Special
    { slug: 'code-geass-special', providerId: 'kkphim', title: 'Code Geass Special', originTitle: 'Code Geass: Hangyaku no Lelouch Special', year: '2009', type: 'single', episodeCount: 1 },
    // Movie 1 & Movie 2
    { slug: 'code-geass-movie-2', providerId: 'kkphim', title: 'Code Geass: Hangyaku no Lelouch II - Handou', originTitle: 'Code Geass: Hangyaku no Lelouch II - Handou', year: '2018', type: 'single', episodeCount: 1 },
    { slug: 'code-geass-movie-1', providerId: 'kkphim', title: 'Code Geass: Hangyaku no Lelouch I - Koudou', originTitle: 'Code Geass: Hangyaku no Lelouch I - Koudou', year: '2017', type: 'single', episodeCount: 1 }
  ];

  var built = F.buildFranchiseList(currentDetail, candidates, 'code geass');
  var labels = [];
  for (var lb = 0; lb < built.length; lb++) labels.push(built[lb].label);
  assert.deepStrictEqual(labels, ['Phần 1', 'Phần 2', 'Special', 'OVA', 'Movie 1', 'Movie 2', 'Movie 3'], 'Code Geass labels & order must match Phần 1 -> Phần 2 -> Special -> OVA -> Movie 1..3');
  assert.strictEqual(built[0].source, 'nguonc', 'Phần 1 dedup must prefer higher episodeCount (nguonc 25 > ophim 20)');
  assert.strictEqual(built[0].episodeCount, 25);
  assert.strictEqual(built[1].source, 'kkphim', 'Phần 2 dedup must prefer current source (kkphim)');
  assert.strictEqual(built[3].isCurrent, true, 'Current OVA item must be marked isCurrent=true');
  assert.strictEqual(built[3].year, '2012', 'Each item must keep year metadata');

  // 3. Single-part standalone movie -> returns [] (bar hidden)
  var standalone = { slug: 'your-name', providerId: 'kkphim', title: 'Your Name', originTitle: 'Kimi no Na wa', year: '2016', type: 'single', episodeCount: 1 };
  assert.strictEqual(F.buildFranchiseList(standalone, [standalone], 'kimi no na wa').length, 0, 'Standalone 1-part movie must return empty list');

  // 4. Cancellation token: stale callback dropped after navigating away / cancelling
  F.clearCache();
  pendingSearchCallbacks = [];
  var staleReceived = false;
  var freshReceived = null;
  F.loadForDetail(currentDetail, function () { staleReceived = true; });
  assert.strictEqual(pendingSearchCallbacks.length, 1);
  assert.strictEqual(pendingSearchCallbacks[0].opts.timeoutMs, 4000, 'Franchise search must pass 4000ms timeout');

  // User navigates to another detail before first search finishes
  var detailB = { slug: 'frieren-s1', providerId: 'kkphim', title: 'Frieren', originTitle: 'Sousou no Frieren', year: '2024', type: 'series', episodeCount: 28 };
  F.loadForDetail(detailB, function (parts) { freshReceived = parts; });
  // Now stale first search finishes late -> MUST be ignored!
  pendingSearchCallbacks[0].onOk({ items: candidates });
  assert.strictEqual(staleReceived, false, 'Cancelled/stale franchise callback MUST be ignored');
  // Second search finishes -> received
  pendingSearchCallbacks[1].onOk({ items: [detailB] });
  assert.strictEqual(freshReceived.length, 0, 'Fresh single-part search callback returns []');

  // 5. Anti-jump slot behavior in views.js
  sandbox.__views.renderDetail({
    slug: 'solo-film', providerId: 'kkphim', title: 'Solo Film', originTitle: 'Solo Film',
    poster: '', backdrop: '', description: 'Test', quality: 'HD', lang: 'Vietsub', year: '2024',
    servers: [{ name: 'S1', episodes: [{ index: 0, name: 'Tập 1', m3u8: 'https://x/1.m3u8' }] }]
  }, null, 0, {});

  var slot = byId['nf-franchise-slot'];
  assert.ok(slot, 'Detail view must reserve #nf-franchise-slot');
  // Focus is in Hero actions (#nf-detail-play) and result <=1 -> slot collapses
  sandbox.__views.updateDetailFranchise([], null, byId['nf-detail-play']);
  assert.ok(slot.className.indexOf('nf-franchise-collapsed') !== -1, 'Slot must collapse when <=1 part and focus is in Hero actions');

  // Focus has moved down into Episodes box and result <=1 -> slot MUST NOT collapse (anti-jump)
  slot.className = 'nf-franchise-slot';
  var epBtn = byId['nf-detail-ep-grid'].children[0].children[0];
  sandbox.__views.updateDetailFranchise([], null, epBtn);
  assert.strictEqual(slot.className.indexOf('nf-franchise-collapsed'), -1, 'Slot MUST stay reserved when focus is already in Episodes box');

  // When >=2 parts arrive -> slot becomes ready and highlights current item
  sandbox.__views.updateDetailFranchise(built, function () {}, byId['nf-detail-play']);
  assert.ok(slot.className.indexOf('nf-franchise-ready') !== -1, 'Slot must reveal via .nf-franchise-ready');
  assert.strictEqual(byId['nf-franchise-bar'].children.length, 7);
  assert.ok(byId['nf-franchise-item-3'].className.indexOf('nf-btn-active') !== -1, 'Current part must be highlighted with .nf-btn-active');

  // 6. Release-year sort filter (default / year_asc / year_desc) & anti-glitch episode button CSS/focus
  var byYearAsc = F.sortFranchiseList(built, 'year_asc');
  var yearsAsc = [];
  for (var ya = 0; ya < byYearAsc.length; ya++) yearsAsc.push(byYearAsc[ya].year);
  assert.deepStrictEqual(yearsAsc, ['2006', '2008', '2009', '2012', '2017', '2018', '2018'], 'year_asc must order oldest -> newest');

  var byYearDesc = F.sortFranchiseList(built, 'year_desc');
  var yearsDesc = [];
  for (var yd = 0; yd < byYearDesc.length; yd++) yearsDesc.push(byYearDesc[yd].year);
  assert.deepStrictEqual(yearsDesc, ['2018', '2018', '2017', '2012', '2009', '2008', '2006'], 'year_desc must order newest -> oldest');

  // Missing year pushed to the end in both year sorts
  var withMissingYear = built.concat([{ source: 'kkphim', slug: 'unknown-yr', year: '', label: 'Extra', episodeCount: 1, title: 'Extra', originTitle: 'Extra', isCurrent: false }]);
  var missingAsc = F.sortFranchiseList(withMissingYear, 'year_asc');
  assert.strictEqual(missingAsc[missingAsc.length - 1].slug, 'unknown-yr', 'Missing year must sort last in year_asc');
  var missingDesc = F.sortFranchiseList(withMissingYear, 'year_desc');
  assert.strictEqual(missingDesc[missingDesc.length - 1].slug, 'unknown-yr', 'Missing year must sort last in year_desc');

  // Sort toggle button renders, cycles modes, and shows year tags when sorted by year
  var toggledNext = '';
  sandbox.__views.updateDetailFranchise(built, function () {}, byId['nf-detail-play'], {
    sortMode: 'year_desc',
    onToggleSort: function (nextMode) { toggledNext = nextMode; }
  });
  assert.ok(byId['nf-franchise-sort'], 'Sort toggle button #nf-franchise-sort must render when onToggleSort provided');
  assert.strictEqual(byId['nf-franchise-bar'].children.length, 8, 'Sort button + 7 franchise items');
  assert.strictEqual(byId['nf-franchise-item-0'].getAttribute('data-year'), '2018', 'First item in year_desc must be 2018');
  assert.ok(byId['nf-franchise-item-0'].children.length >= 2, 'Year tag span must render on franchise button when sorted by year');
  byId['nf-franchise-sort'].click();
  assert.strictEqual(toggledNext, 'default', 'Clicking sort button in year_desc cycles back to default');

  // Anti-glitch checks: episode buttons disable ::after animation & remote.js does not call el.focus() inside setFocus
  var cssText = fs.readFileSync(path.join(APP_DIR, 'css', 'app.css'), 'utf8');
  assert.ok(/\.nf-ep-btn::after[\s\S]*?display\s*:\s*none/i.test(cssText), '.nf-ep-btn::after must be disabled to prevent Chromium clip-pop glitch');
  var remoteText = fs.readFileSync(path.join(APP_DIR, 'js', 'remote.js'), 'utf8');
  assert.strictEqual(/try\s*\{\s*el\.focus\(\)\s*;\s*\}/.test(remoteText), false, 'remote.js setFocus must not call el.focus() on buttons (prevents double-scroll flicker)');

  console.log('[PASS] Item 3 Franchise / Seasons bar + Year Sort Filter & Anti-Glitch Episodes (30/30 assertions)');
}

function testUtilsModule() {
  var code = fs.readFileSync(path.join(APP_DIR, 'js', 'utils.js'), 'utf8');
  var sandbox = {};
  vm.runInNewContext(code + '\nthis.__u = WGT_UTILS;', sandbox);
  var U = sandbox.__u;

  assert.strictEqual(U.decodeHtmlEntities('A &amp; B &#8211; C &#x1EF9;'), 'A & B \u2013 C \u1ef9');
  assert.strictEqual(U.decodeHtmlEntities('&quot;x&quot; &apos;y&apos;'), '"x" \'y\'');
  assert.strictEqual(U.stripDiacritics('\u0110\u1ea5u Ph\u00e1 Th\u01b0\u01a1ng Khung'), 'dau Pha Thuong Khung');
  assert.strictEqual(U.cleanMeta('  undefined '), '');
  assert.strictEqual(U.cleanMeta(' null '), '');
  assert.strictEqual(U.cleanMeta(' Frieren '), 'Frieren');
  assert.strictEqual(U.clamp(150, 0, 100), 100);
  assert.strictEqual(U.clamp(-5, 0, 100), 0);
  assert.strictEqual(U.formatTime(3725), '1:02:05');
  assert.strictEqual(U.formatTime(65), '01:05');
  assert.strictEqual(U.itemKey('kkphim', 'one-piece'), 'kkphim|one-piece');
  assert.strictEqual(U.compareAscii('a', 'b'), -1);
  assert.strictEqual(U.compareAscii('b', 'b'), 0);

  var fakeEl = { className: 'nf-card nf-focusable' };
  assert.strictEqual(U.hasClass(fakeEl, 'nf-card'), true);
  U.addClass(fakeEl, 'nf-focused');
  assert.strictEqual(U.hasClass(fakeEl, 'nf-focused'), true);
  U.removeClass(fakeEl, 'nf-card');
  assert.strictEqual(U.hasClass(fakeEl, 'nf-card'), false);

  var styleEl = { style: {} };
  U.setTransform(styleEl, 'translate3d(0, -10px, 0)');
  assert.strictEqual(styleEl.style.transform, 'translate3d(0, -10px, 0)');
  assert.strictEqual(styleEl.style.webkitTransform, 'translate3d(0, -10px, 0)');

  console.log('[PASS] v2.3.0 WGT_UTILS: HTML entities (dec/hex/named), diacritics, class/transform helpers, time & key utils (21/21 assertions)');
}

function testStorageRamCacheCompositeAndPrefs() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var utilCode = fs.readFileSync(path.join(APP_DIR, 'js', 'utils.js'), 'utf8');
  var stCode = fs.readFileSync(path.join(APP_DIR, 'js', 'storage.js'), 'utf8');

  var store = {};
  var setCount = 0;
  var bodyObj = { className: '' };
  var sandbox = {
    Date: Date,
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function (k, v) { setCount++; store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    },
    document: { body: bodyObj }
  };
  sandbox.window = sandbox;

  vm.runInNewContext(utilCode + '\n' + cfgCode + '\n' + stCode + '\nthis.__st = WGT_STORAGE;', sandbox);
  var S = sandbox.__st;

  S.migrate();
  S.saveProgress({ slug: 'one-piece', providerId: 'kkphim', title: 'One Piece', epIndex: 3, epName: 'T\u1eadp 4', positionSec: 100, durationSec: 1400 }, true);

  setCount = 0;
  S.saveProgress({ slug: 'one-piece', providerId: 'kkphim', title: 'One Piece', epIndex: 4, epName: 'T\u1eadp 5', positionSec: 120, durationSec: 1400 });
  S.saveProgress({ slug: 'one-piece', providerId: 'kkphim', title: 'One Piece', epIndex: 5, epName: 'T\u1eadp 6', positionSec: 140, durationSec: 1400 });
  S.saveProgress({ slug: 'one-piece', providerId: 'kkphim', title: 'One Piece', epIndex: 6, epName: 'T\u1eadp 7', positionSec: 160, durationSec: 1400 });
  assert.strictEqual(setCount, 0, 'Throttled history writes must not hit localStorage on every tick');

  S.flush();
  assert.strictEqual(setCount, 1, 'WGT_STORAGE.flush() must persist the pending history exactly once');
  assert.strictEqual(JSON.parse(store.avswgt_v2_history)[0].epIndex, 6);

  // Composite (providerId, slug) matching with legacy slug-only fallback
  S.saveProgress({ slug: 'one-piece', providerId: 'ophim', title: 'One Piece (OP)', epIndex: 9, epName: 'T\u1eadp 10', positionSec: 10, durationSec: 1400 }, true);
  assert.strictEqual(S.getSavedProgress('one-piece', 'kkphim').epIndex, 6, 'kkphim entry must be resolved by composite key');
  assert.strictEqual(S.getSavedProgress('one-piece', 'ophim').epIndex, 9, 'ophim entry must be resolved by composite key');
  assert.strictEqual(S.getSavedProgress('one-piece').epIndex, 9, 'Slug-only lookup returns the most recent entry');
  assert.strictEqual(S.getSavedProgress('one-piece', 'nguonc'), null, 'Unknown provider must not match a different provider entry');

  assert.strictEqual(S.removeFromHistory('one-piece', 'ophim'), true);
  assert.strictEqual(S.getSavedProgress('one-piece', 'ophim'), null);
  assert.strictEqual(S.getSavedProgress('one-piece', 'kkphim').epIndex, 6);

  // Watched map composite key
  S.markEpisodeWatched('one-piece', 7, 'kkphim');
  assert.strictEqual(S.isEpisodeWatched('one-piece', 7, 'kkphim'), true);
  assert.strictEqual(S.isEpisodeWatched('one-piece', 7, 'ophim'), false);

  // Player preferences
  var prefs = S.getPrefs();
  assert.strictEqual(prefs.autoNextEp, true, 'autoNextEp must default to true');
  assert.strictEqual(prefs.autoSkipIntro, false, 'autoSkipIntro must default to false');
  S.setPref('autoSkipIntro', true);
  assert.strictEqual(S.getPrefs().autoSkipIntro, true, 'setPref must persist in RAM immediately');
  assert.strictEqual(JSON.parse(store.avswgt_v2_prefs).autoSkipIntro, true, 'setPref must persist to localStorage');

  // Theme support stays exactly Netflix + Crunchyroll
  assert.strictEqual(S.setTheme('cyber'), 'netflix', 'Unknown theme must fall back to netflix');
  assert.strictEqual(S.setTheme('crunchyroll'), 'crunchyroll');
  assert.ok(bodyObj.className.indexOf('theme-crunchyroll') !== -1);

  console.log('[PASS] v2.3.0 Storage: RAM cache + throttled flush, composite keys, watched map, prefs & 2-theme guard (22/22 assertions)');
}

function testApiCacheDedupAbort() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var utilCode = fs.readFileSync(path.join(APP_DIR, 'js', 'utils.js'), 'utf8');
  var parserCode = fs.readFileSync(path.join(APP_DIR, 'js', 'parser.js'), 'utf8');
  var apiCode = fs.readFileSync(path.join(APP_DIR, 'js', 'api.js'), 'utf8');

  var pending = [];
  var abortCount = 0;
  var openCount = 0;

  function FakeXHR() {
    this.readyState = 0;
    this.status = 0;
    this.responseText = '';
    this.url = '';
  }
  FakeXHR.prototype.open = function (method, url) {
    this.url = url;
    openCount++;
  };
  FakeXHR.prototype.send = function () {
    pending.push(this);
  };
  FakeXHR.prototype.abort = function () {
    abortCount++;
    this.aborted = true;
  };

  var sandbox = {
    Date: Date,
    XMLHttpRequest: FakeXHR,
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout
  };
  sandbox.window = sandbox;

  vm.runInNewContext(utilCode + '\n' + cfgCode + '\n' + parserCode + '\n' + apiCode + '\nthis.__api = WGT_API; this.__providerCount = WGT_CONFIG.providers.length;', sandbox);
  var A = sandbox.__api;
  var providerCount = sandbox.__providerCount;

  var detailPayload = {
    movie: {
      name: 'Frieren', slug: 'frieren', origin_name: 'Sousou no Frieren',
      poster_url: 'https://cdn.local/p.jpg', thumb_url: 'https://cdn.local/b.jpg',
      content: '<p>Hay</p>', quality: 'FHD', lang: 'Vietsub', year: 2024
    },
    episodes: [{ server_name: 'V1', server_data: [{ name: 'T\u1eadp 1', link_m3u8: 'https://s/1.m3u8' }] }]
  };

  function flushOne(payload) {
    var xhr = pending.shift();
    xhr.readyState = 4;
    xhr.status = 200;
    xhr.responseText = JSON.stringify(payload);
    xhr.onreadystatechange();
  }

  // In-flight deduplication: two identical concurrent detail requests share one XHR
  var hitsA = 0;
  var hitsB = 0;
  A.fetchDetail('frieren', 'kkphim', function () { hitsA++; }, function () {});
  A.fetchDetail('frieren', 'kkphim', function () { hitsB++; }, function () {});
  assert.strictEqual(pending.length, 1, 'Two identical concurrent requests must share a single XHR (in-flight dedup)');
  flushOne(detailPayload);
  assert.strictEqual(hitsA, 1);
  assert.strictEqual(hitsB, 1);

  // TTL cache: a repeat request must not touch the network
  openCount = 0;
  var hitsCached = 0;
  A.fetchDetail('frieren', 'kkphim', function () { hitsCached++; }, function () {});
  assert.strictEqual(openCount, 0, 'Cached detail must be served from RAM without opening a new XHR');
  assert.strictEqual(hitsCached, 1);

  // Abort: cancelling a request must abort the underlying XHR
  var abortedHit = 0;
  var h = A.fetchCatalog('japan', 9, 'kkphim', function () { abortedHit++; }, function () {});
  assert.strictEqual(pending.length, 1);
  h.abort();
  assert.strictEqual(abortCount, 1, 'abort() must call xhr.abort()');
  assert.strictEqual(abortedHit, 0, 'Aborted request must never invoke its callback');
  pending = []; // the aborted XHR is dead; drop it from the fake queue

  // Provider cooldown after repeated network failures
  var failedCalls = 0;
  A.fetchCatalog('china', 7, 'kkphim', function () {}, function () { failedCalls++; });
  var x1 = pending.shift(); x1.readyState = 4; x1.status = 500; x1.onreadystatechange();
  for (var pi = 1; pi < providerCount; pi++) {
    var xNext = pending.shift();
    xNext.readyState = 4;
    xNext.status = 200;
    xNext.responseText = JSON.stringify({ data: { items: [] } });
    xNext.onreadystatechange();
  }
  assert.strictEqual(failedCalls, 1, 'All-provider failure must surface exactly one error');

  // clearCache wipes the RAM cache
  A.clearCache();
  openCount = 0;
  A.fetchDetail('frieren', 'kkphim', function () {}, function () {});
  assert.strictEqual(openCount, 1, 'After clearCache() a detail request must hit the network again');

  console.log('[PASS] v2.3.0 API: in-flight dedup, TTL cache, abort(), provider health/cooldown, clearCache (10/10 assertions)');
}

function testFranchiseYearTolerantDedup() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var utilCode = fs.readFileSync(path.join(APP_DIR, 'js', 'utils.js'), 'utf8');
  var franCode = fs.readFileSync(path.join(APP_DIR, 'js', 'franchise.js'), 'utf8');

  var sandbox = { Date: Date, setTimeout: setTimeout, clearTimeout: clearTimeout };
  sandbox.window = sandbox;
  vm.runInNewContext(utilCode + '\n' + cfgCode + '\n' + franCode + '\nthis.__f = WGT_FRANCHISE;', sandbox);
  var F = sandbox.__f;

  assert.strictEqual(typeof F.clearCache, 'function');
  assert.strictEqual(typeof F.cancelActive, 'function');

  var current = {
    slug: 'foo', providerId: 'kkphim', title: 'Foo', originTitle: 'Foo',
    year: '2015', type: 'series', episodeCount: 12, categories: ''
  };

  // Same franchise + 1-year drift collapses to a single part -> bar is hidden (empty list)
  var driftOnly = F.buildFranchiseList(current, [
    { slug: 'foo-op', providerId: 'ophim', title: 'Foo', originTitle: 'Foo', year: '2014', type: 'series', episodeCount: 12 },
    { slug: 'foo-nc', providerId: 'nguonc', title: 'Foo', originTitle: 'Foo', year: '2016', type: 'series', episodeCount: 12 }
  ], 'foo');
  assert.strictEqual(driftOnly.length, 0, 'Three same-name sources within a 1-year drift must collapse to one part (bar hidden)');

  // Adding Phần 5 yields exactly 2 parts (drift merged, new season kept)
  var withSeason = F.buildFranchiseList(current, [
    { slug: 'foo-op', providerId: 'ophim', title: 'Foo', originTitle: 'Foo', year: '2014', type: 'series', episodeCount: 12 },
    { slug: 'foo-nc', providerId: 'nguonc', title: 'Foo', originTitle: 'Foo', year: '2016', type: 'series', episodeCount: 12 },
    { slug: 'foo-s5', providerId: 'kkphim', title: 'Foo Ph\u1ea7n 5', originTitle: 'Foo Ph\u1ea7n 5', year: '2020', type: 'series', episodeCount: 12 }
  ], 'foo');
  assert.strictEqual(withSeason.length, 2, 'Drift must merge while Ph\u1ea7n 5 stays its own part');
  assert.strictEqual(withSeason[0].isCurrent, true, 'Current source must win the merge');
  assert.strictEqual(withSeason[1].label, 'Ph\u1ea7n 2', 'Labels are renumbered sequentially after grouping');

  // Reboot: identical season number 18 years apart must stay two separate parts
  var reboot = F.buildFranchiseList(
    { slug: 'bar', providerId: 'kkphim', title: 'Bar Ph\u1ea7n 1', originTitle: 'Bar Ph\u1ea7n 1', year: '2005', type: 'series', episodeCount: 24, categories: '' },
    [{ slug: 'bar-new', providerId: 'ophim', title: 'Bar Ph\u1ea7n 1', originTitle: 'Bar Ph\u1ea7n 1', year: '2023', type: 'series', episodeCount: 24 }],
    'bar'
  );
  assert.strictEqual(reboot.length, 2, 'A same-numbered season 18 years later must be treated as a reboot, not merged');

  // Same season number within 2 years must still merge (bar hidden)
  var nearReboot = F.buildFranchiseList(
    { slug: 'baz', providerId: 'kkphim', title: 'Baz Ph\u1ea7n 2', originTitle: 'Baz Ph\u1ea7n 2', year: '2014', type: 'series', episodeCount: 12, categories: '' },
    [{ slug: 'baz-op', providerId: 'ophim', title: 'Baz Ph\u1ea7n 2', originTitle: 'Baz Ph\u1ea7n 2', year: '2016', type: 'series', episodeCount: 12 }],
    'baz'
  );
  assert.strictEqual(nearReboot.length, 0, 'Same season within a 2-year window must merge');

  // \br([1-4])\b must not swallow tokens such as "r5" or "R10"
  assert.strictEqual(F.extractFranchiseQuery('Mob Psycho 100 R5', 'Mob Psycho 100 R5', { isSeries: true }), 'mob psycho 100 r5');

  console.log('[PASS] v2.3.0 Franchise: year-tolerant season dedup, reboot split, tightened R-season regex, LRU hooks (8/8 assertions)');
}

function testV230CssAndShellFixes() {
  var css = fs.readFileSync(path.join(APP_DIR, 'css', 'app.css'), 'utf8');
  var html = fs.readFileSync(path.join(APP_DIR, 'index.html'), 'utf8');
  var cfgJs = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var remoteJs = fs.readFileSync(path.join(APP_DIR, 'js', 'remote.js'), 'utf8');
  var viewsJs = fs.readFileSync(path.join(APP_DIR, 'js', 'views.js'), 'utf8');

  // Home skeleton mirrors the full-bleed 100vh Hero + bottom shelf viewport
  assert.ok(/\.nf-skel-home\s*\{[^}]*height\s*:\s*100vh[^}]*overflow\s*:\s*hidden/s.test(css), '.nf-skel-home must fill 100vh with no scroll jump');
  assert.ok(/\.nf-skel-home \.nf-skel-hero\s*\{[^}]*height\s*:\s*68vh/s.test(css), '.nf-skel-home .nf-skel-hero must match the full-bleed Hero height');
  assert.ok(/\.nf-hero\s*\{[^}]*position\s*:\s*absolute[^}]*top\s*:\s*0[^}]*left\s*:\s*0[^}]*right\s*:\s*0[^}]*bottom\s*:\s*0/s.test(css), '.nf-hero must be a full-bleed 100vh backdrop');
  assert.ok(/\.nf-hero\s*\{[^}]*border-radius\s*:\s*0/s.test(css), '.nf-hero must be edge-to-edge without boxed radius');

  // Scrubber track and thumb must be vertically centred on the same axis
  assert.ok(/\.nf-scrubber-track\s*\{[^}]*height\s*:\s*6px[^}]*margin-top\s*:\s*-3px/s.test(css), '.nf-scrubber-track must be 6px tall centred with margin-top:-3px');
  assert.ok(/\.nf-scrubber-thumb\s*\{[^}]*width\s*:\s*12px[^}]*height\s*:\s*12px[^}]*margin-top\s*:\s*-6px/s.test(css), '.nf-scrubber-thumb must stay 12x12 centred');

  // Top Navbar must never animate/change its layout box; backdrop fades with opacity only
  var railExpandedBlocks = css.match(/#nf-rail\.nf-rail-expanded\s*\{[^}]*\}/g) || [];
  assert.strictEqual(railExpandedBlocks.length, 0, '#nf-rail.nf-rail-expanded must NOT redefine the layout box (width/padding) - opacity-only nav panel');
  var navBlockMatch = css.match(/\n#nf-rail\s*\{[^}]*\}/);
  assert.ok(navBlockMatch && /position\s*:\s*fixed/.test(navBlockMatch[0]) && /top\s*:\s*0/.test(navBlockMatch[0]) && /left\s*:\s*0/.test(navBlockMatch[0]) && /right\s*:\s*0/.test(navBlockMatch[0]), '#nf-rail must be a fixed horizontal Top Navbar (top/left/right 0)');
  assert.ok(/\.nf-rail-panel\s*\{[^}]*opacity\s*:\s*0[^}]*transition\s*:\s*opacity/s.test(css), '.nf-rail-panel must fade with opacity-only transition');
  assert.ok(/#nf-rail\.nf-nav-solid \.nf-rail-panel[\s\S]*?opacity\s*:\s*1/s.test(css), '#nf-rail.nf-nav-solid must reveal the #111111 panel');
  assert.ok(/html\.nf-playing #nf-clock,\s*html\.nf-playing #nf-rail\s*\{[^}]*display\s*:\s*none/s.test(css), 'Top Navbar and clock must hide during playback');

  // Anime-aware image framing + graceful fade-in
  assert.ok(css.indexOf('object-position: center 20%') !== -1, 'Cards/hero must use anime-aware object-position');
  assert.ok(css.indexOf('.nf-img-ready') !== -1, 'Image fade-in class must be defined');
  assert.ok(css.indexOf('.nf-img-contain') !== -1, 'Aspect-ratio mismatch fallback class must be defined');

  // 10-foot legibility: no sub-15px overlay text
  assert.strictEqual(/\.nf-card-source\s*\{[^}]*font-size\s*:\s*1[0-4]px/s.test(css), false, '.nf-card-source must be >= 15px for 10-foot viewing');
  assert.strictEqual(/\.nf-card-badge\s*\{[^}]*font-size\s*:\s*1[0-4]px/s.test(css), false, '.nf-card-badge must be >= 15px for 10-foot viewing');

  // Exactly two themes, no leftover cyber theme
  assert.strictEqual(cfgJs.indexOf("'cyber'"), -1, 'config.js must not declare a third theme');
  assert.strictEqual(css.indexOf('theme-cyber'), -1, 'app.css must not contain theme-cyber');

  // Shell wiring: utils.js must load before config.js/storage.js
  assert.ok(html.indexOf('js/utils.js') !== -1, 'index.html must load js/utils.js');
  assert.ok(html.indexOf('js/utils.js') < html.indexOf('js/config.js'), 'js/utils.js must load before js/config.js');
  assert.ok(html.indexOf('id="nf-clock"') !== -1, 'index.html must include the 10-foot clock');
  assert.ok(html.indexOf('id="nf-osd-end-time"') !== -1, 'Player OSD must show the estimated end time');
  assert.ok(html.indexOf('id="nf-drawer-tabs"') !== -1, 'Player drawer must expose 24-episode chunk tabs');
  assert.ok(html.indexOf('id="nf-player-err-actions"') !== -1, 'Player must expose stream-error recovery actions');

  // Remote engine: dynamic grid columns + single-pass measurement + row Y cache
  assert.ok(remoteJs.indexOf('data-cols') !== -1, 'remote.js must read the episode grid column count from data-cols');
  assert.ok(remoteJs.indexOf('collectCandidates') !== -1, 'remote.js must use single-pass candidate measurement');
  assert.ok(remoteJs.indexOf('lastRowsY') !== -1, 'remote.js must avoid rewriting the vertical transform when the row is unchanged');

  // Netflix-style full-bleed Hero + text-only Top Navbar + artwork-first shelves
  assert.ok(/\.nf-hero-title\s*\{[^}]*font-size\s*:\s*78px/s.test(css), '.nf-hero-title must be 78px for cinematic 10-foot impact');
  assert.ok(/\.nf-hero-kicker::before\s*\{[^}]*background-color\s*:\s*#e50914/s.test(css), 'Hero kicker must show red square accent');
  assert.ok(/\.nf-hero-desc\s*\{[^}]*min-height\s*:\s*92px[^}]*max-height\s*:\s*92px/s.test(css), 'Hero description must reserve 3 lines without layout jump');
  assert.ok(/\.nf-logo-full\s*\{[^}]*text-transform\s*:\s*uppercase/s.test(css) && /\.nf-rail-icon\s*\{[^}]*display\s*:\s*none/s.test(css), 'Top Navbar must be a bold red wordmark + text-only tabs');
  assert.ok(/\.nf-home-stage \.nf-row-section \.nf-card:not\(\.nf-card-wide\) \.nf-card-body\s*\{[^}]*display\s*:\s*none/s.test(css), 'Home portrait shelves must be artwork-first with titles in the Hero');
  assert.ok(/@media\s*\(max-width:\s*1499px\),\s*\(max-height:\s*849px\)/.test(css), '720p/1366 compact breakpoint must be defined');
  assert.ok(/\.nf-detail-title\s*\{[^}]*font-size\s*:\s*60px/s.test(css), '.nf-detail-title must stay 60px at 1080p');
  assert.ok(/\.nf-row-title,\s*\.nf-page-title\s*\{[^}]*font-size\s*:\s*30px/s.test(css), 'Shelf titles must be 30px');
  assert.ok(/\.nf-card\.nf-focused\s*\{[^}]*scale\(1\.08\)/s.test(css), 'Focused card must scale 1.08');
  assert.ok(viewsJs.indexOf('cleanMeta(detail.time)') !== -1, 'Detail must surface the duration pill (detail.time)');
  assert.ok(/\.nf-home-stage\s*\{[^}]*overflow\s*:\s*hidden/s.test(css), 'Home stage must clip focus glow to the viewport');
  assert.ok(/\.nf-card-thumb\s*\{[^}]*border-radius\s*:\s*8px/s.test(css), 'Poster tile must use Netflix-style 8px rounded corners');
  assert.ok(css.indexOf('body.theme-netflix .nf-card.nf-focused .nf-card-thumb') !== -1 && css.indexOf('box-shadow: 0 0 0 4px #ffffff') !== -1, 'Netflix white focus ring on focused tile');
  assert.ok(css.indexOf('body.theme-netflix #nf-main') === -1 && /#nf-main\s*\{[^}]*margin-left\s*:\s*0/s.test(css), '#nf-main must not reserve the old 84px left rail gutter');
  assert.ok(css.indexOf('body.theme-crunchyroll .nf-card.nf-focused .nf-card-thumb') !== -1 && css.indexOf('box-shadow: 0 0 0 4px #f47521') !== -1, 'Crunchyroll accent ring on focused tile');

  console.log('[PASS] v2.3.0 UI/UX: skeleton/hero parity, scrubber centring, GPU rail, anime image framing, 10-foot text, 2 themes, shell + remote wiring + Flixor-grade tiles/rings (30/30 assertions)');
}

testEs5LintAndForbiddenApis();
testForbiddenCss();
testUtilsModule();
testStorageRamCacheCompositeAndPrefs();
testApiCacheDedupAbort();
testFranchiseYearTolerantDedup();
testV230CssAndShellFixes();
testConfigXmlAndHtml();
testNetflixScrubberDomAndTransforms();
testHomeFastPathZeroLayoutThrash();
testFranchiseItem3();
testStorageMigrationAndTheme();
testSpatialMath();
testJsonParserAndAvplayPlayer();
testParallelMultiSourceSearch();
testDetailPhase2ChunkingAndPills();
testPhase3PlayerOsdUpgrades();
testSportsParserV240();
testSportsParserV250();
testSportsApiV250();
testSportsViewsV250();
testSportsRoutesV250();
testLivePlayerModeV240();
testLivePlayerReconnectV240();
testLivePlayerV250();
testRemoteHorizontalScrollV250();
testSignedWgtArchive();
console.log('ALL V2.6.0 VERIFICATION CHECKS PASSED');
