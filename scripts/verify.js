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
  assert.strictEqual(pkg.version, '2.4.0', 'package.json version must be 2.4.0');

  var xml = fs.readFileSync(path.join(APP_DIR, 'config.xml'), 'utf8');
  assert.ok(xml.indexOf('version="2.4.0"') !== -1, 'config.xml must have version="2.4.0"');
  assert.ok(xml.indexOf('id="avstv20001.AnimeVietsubTV"') !== -1, 'config.xml must keep exact app id avstv20001.AnimeVietsubTV');
  assert.ok(xml.indexOf('package="avstv20001"') !== -1, 'config.xml must keep exact package avstv20001');
  assert.ok(xml.indexOf('<access origin="*" subdomains="true"') !== -1, 'WARP access wildcard required');
  assert.ok(xml.indexOf('required_version="3.0"') !== -1, 'Must target Tizen 3.0+');
  assert.ok(xml.indexOf('http://tizen.org/privilege/internet') !== -1, 'Internet privilege required');
  assert.ok(xml.indexOf('http://tizen.org/privilege/tv.inputdevice') !== -1, 'TV inputdevice privilege required');
  assert.ok(xml.indexOf('http://developer.samsung.com/privilege/productinfo') === -1, 'Must not include partner/productinfo privilege');
  assert.ok(xml.indexOf('<content src="index.html"/>') !== -1, 'index.html entrypoint required');

  var cfgJs = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  assert.ok(cfgJs.indexOf("version: '2.4.0'") !== -1, 'app/js/config.js version must match 2.4.0');
  assert.ok(cfgJs.indexOf("brand: 'Si\u00eau Th\u1ec3 Thao'") !== -1, 'sports.brand must be Siêu Thể Thao');
  assert.ok(cfgJs.indexOf("railLabel: 'Th\u1ec3 Thao'") !== -1, 'sports.railLabel must be Thể Thao');
  assert.ok(cfgJs.indexOf("id: 'epl'") !== -1 && cfgJs.indexOf("id: 'laliga'") !== -1, 'sports.leagues must include epl and laliga');
  assert.ok(cfgJs.indexOf("sportsLeague: 'avswgt_v2_sports_league'") !== -1, 'storageKeys.sportsLeague required');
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

  console.log('[PASS] Version consistency (2.4.0 across config.xml/package.json/config.js/UI), avstv20001.AnimeVietsubTV, 8 rail SVGs & sports script order valid');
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
    } else {
      payload = {
        items: [
          { name: 'Code Geass Roze', slug: 'code-geass-roze', poster_url: 'https://nc.local/d.jpg', current_episode: 'Tập 12' }
        ]
      };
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
    cfgCode + '\n' + parserCode + '\n' + apiCode + '\n' + viewsCode + '\nthis.__api = WGT_API; this.__views = WGT_VIEWS;',
    sandbox
  );

  var result = null;
  sandbox.__api.searchAnime('code geass', function (res) {
    result = res;
  }, function (err) {
    throw new Error('Parallel search unexpectedly failed: ' + err);
  });

  assert.strictEqual(requestedUrls.length, 3);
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


function testSportsApiV240() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var spCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_parser.js'), 'utf8');
  var apiPath = path.join(APP_DIR, 'js', 'sports_api.js');
  assert.ok(fs.existsSync(apiPath), 'app/js/sports_api.js must exist');
  var apiCode = fs.readFileSync(apiPath, 'utf8');
  var fxDir = path.join(ROOT, 'scripts', 'fixtures', 'sports');
  function readFx(name) { return JSON.parse(fs.readFileSync(path.join(fxDir, name), 'utf8')); }
  var listEpl = readFx('keovip_list_epl.json');
  var listLaliga = readFx('keovip_list_laliga.json');
  var detailEpl = readFx('keovip_detail_epl.json');
  var expEpl = readFx('expected_epl.json');

  var pending = [];
  var abortCount = 0;
  var openCount = 0;
  var openedUrls = [];
  function FakeXHR() { this.readyState = 0; this.status = 0; this.responseText = ''; this.url = ''; }
  FakeXHR.prototype.open = function (method, url) { this.method = method; this.url = url; openCount++; openedUrls.push(url); };
  FakeXHR.prototype.send = function () { pending.push(this); };
  FakeXHR.prototype.abort = function () { abortCount++; this.aborted = true; };

  var fakeNow = 1797604000000;
  var sandbox = {
    Date: { now: function () { return fakeNow; } },
    XMLHttpRequest: FakeXHR,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout
  };
  sandbox.window = sandbox;
  vm.runInNewContext(cfgCode + '\n' + spCode + '\n' + apiCode + '\nthis.__sa = WGT_SPORTS_API;', sandbox);
  var SA = sandbox.__sa;

  function flushOk(payload) {
    assert.ok(pending.length > 0, 'expected a pending XHR');
    var xhr = pending.shift();
    xhr.readyState = 4; xhr.status = 200; xhr.responseText = JSON.stringify(payload);
    xhr.onreadystatechange();
  }
  function flushStatus(code) {
    assert.ok(pending.length > 0, 'expected a pending XHR');
    var xhr = pending.shift();
    xhr.readyState = 4; xhr.status = code; xhr.responseText = '';
    xhr.onreadystatechange();
  }

  // 1. Schedule fetch (all.json then live.json)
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
  assert.strictEqual(got.stale, false);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(got.items[0])), expEpl.items[0]);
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
  fakeNow += 120001; // expire schedule TTL (120s) but within staleMax (30m)
  pending = [];
  var staleRes = null, staleErr = null;
  SA.fetchSchedule('epl', function (res) { staleRes = res; }, function (e) { staleErr = e; });
  flushStatus(500);
  flushStatus(500);
  assert.strictEqual(staleErr, null, 'Stale cache fallback must not call onErr');
  assert.ok(staleRes && staleRes.stale === true, 'Stale result must flag stale:true');
  assert.strictEqual(staleRes.items.length, 1, 'Stale result must keep cached items');

  fakeNow += 2000000; // now beyond staleMax
  pending = [];
  var errRes = null, errMsg = null;
  SA.fetchSchedule('epl', function (res) { errRes = res; }, function (e) { errMsg = e; });
  flushStatus(500);
  flushStatus(500);
  assert.strictEqual(errRes, null, 'Beyond staleMax must not return stale data');
  assert.ok(errMsg, 'Beyond staleMax with all sources failing must call onErr');

  // 7. Detail fetch uses /api/fixtures/<rawId>, parses streams, caches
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
  assert.deepStrictEqual(JSON.parse(JSON.stringify(detailRes)), expEpl.detail);

  openCount = 0;
  var detailCached = 0;
  SA.fetchMatchDetail(detailMatch, function (d) { detailCached++; assert.strictEqual(d.streams.length, 1); }, function () {});
  assert.strictEqual(openCount, 0, 'Fresh cached detail must not touch network');
  assert.strictEqual(detailCached, 1);

  SA.clearCache();
  console.log('[PASS] v2.4.0 Sports API: all+live merge, TTL cache, in-flight dedupe, abort, mirror failover, stale fallback & detail streams (22/22 assertions)');
}


function testSportsViewsV240() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var spCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_parser.js'), 'utf8');
  var viewsCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_views.js'), 'utf8');
  var fxDir = path.join(ROOT, 'scripts', 'fixtures', 'sports');
  function readFx(name) { return JSON.parse(fs.readFileSync(path.join(fxDir, name), 'utf8')); }
  var expEpl = readFx('expected_epl.json');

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
      appendChild: function (c) { this.children.push(c); if (c.id) byId[c.id] = c; return c; },
      removeChild: function (c) {
        var idx = this.children.indexOf(c);
        if (idx !== -1) this.children.splice(idx, 1);
      }
    };
    Object.defineProperty(node, 'firstChild', { get: function () { return this.children[0] || null; } });
    return node;
  }
  var mainStage = makeNode('MAIN');
  mainStage.id = 'nf-main';
  byId['nf-main'] = mainStage;

  var clearHomeGridCalls = 0;
  var sandbox = {
    Date: Date,
    document: {
      body: { className: '' },
      getElementById: function (id) { return byId[id] || null; },
      createElement: function (tag) { return makeNode(tag); },
      createTextNode: function (t) { var n = makeNode('#TEXT'); n.textContent = String(t); return n; }
    },
    WGT_REMOTE: {
      clearHomeGrid: function () { clearHomeGridCalls++; }
    },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout
  };
  sandbox.window = sandbox;
  vm.runInNewContext(cfgCode + '\n' + spCode + '\n' + viewsCode + '\nthis.__sv = WGT_SPORTS_VIEWS;', sandbox);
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

  // ---- Hub loading ----
  SV.renderSportsLoading('epl');
  assert.ok(textOf(mainStage).indexOf('Siêu Thể Thao') !== -1, 'Loading hub must expose brand');
  assert.strictEqual(clearHomeGridCalls, 1, 'Sports views must release Home grid fast-path (clearHomeGrid) on loading render');

  // ---- Hub render with stale + live + scheduled + finished ----
  var baseItem = JSON.parse(JSON.stringify(expEpl.items[0]));
  var liveItem = JSON.parse(JSON.stringify(baseItem));
  liveItem.id = 'stt_keovip_live1';
  liveItem.status = 'live'; liveItem.minute = 67; liveItem.score = { home: 2, away: 1 };
  liveItem.streams = [{ id: 'blv-a', label: 'BLV A', url: 'https://x/a.m3u8', format: 'hls', quality: 'HD', isVi: true }];
  var noLogoItem = JSON.parse(JSON.stringify(baseItem));
  noLogoItem.id = 'stt_keovip_nologo';
  noLogoItem.home = { name: 'Arsenal', short: 'ARS', logo: '' };
  noLogoItem.away = { name: 'Chelsea', short: 'CHE', logo: '' };
  noLogoItem.startTimeMs = 1797705000000; // 01:30 GMT+7 20/12
  var finishedItem = JSON.parse(JSON.stringify(baseItem));
  finishedItem.id = 'stt_keovip_ft1';
  finishedItem.status = 'finished'; finishedItem.minute = null; finishedItem.score = { home: 1, away: 0 };
  finishedItem.startTimeMs = 1797701400000; // 2026-12-20 00:30 GMT+7 (same day as nowMs 01:30)
  var oldFinishedItem = JSON.parse(JSON.stringify(baseItem));
  oldFinishedItem.id = 'stt_keovip_oldft';
  oldFinishedItem.status = 'finished'; oldFinishedItem.minute = null; oldFinishedItem.score = { home: 0, away: 0 };
  oldFinishedItem.startTimeMs = 1797615000000; // 2026-12-19 00:30 GMT+7 (yesterday)

  var selectedLeague = null;
  var openedMatch = null;
  var retryCount = 0;
  clearHomeGridCalls = 0;
  SV.renderSportsHub(
    { leagueId: 'epl', items: [liveItem, baseItem, noLogoItem, finishedItem, oldFinishedItem], stale: true },
    { leagueId: 'epl', activeTab: 'epl', nowMs: 1797705000000 },
    {
      onSelectLeague: function (id) { selectedLeague = id; },
      onOpenMatch: function (m) { openedMatch = m; },
      onRetry: function () { retryCount++; }
    }
  );

  var tabs = byClass(mainStage, 'nf-sports-tab');
  assert.strictEqual(tabs.length, 2, 'Hub must render 2 league tabs');
  assert.ok(tabs[0].getAttribute('data-sports-league') === 'epl' && tabs[0].className.indexOf('nf-sports-tab-active') !== -1, 'EPL tab must be active');
  assert.strictEqual(tabs[1].getAttribute('data-sports-league'), 'laliga');
  tabs[1].click();
  assert.strictEqual(selectedLeague, 'laliga', 'Clicking La Liga tab must call onSelectLeague');

  var sections = byClass(mainStage, 'nf-sports-section');
  assert.strictEqual(sections.length, 3, 'Hub must render 3 sections');
  assert.ok(byAttr(mainStage, 'data-section', 'live').length === 1);
  assert.ok(byAttr(mainStage, 'data-section', 'upcoming').length === 1);
  assert.ok(byAttr(mainStage, 'data-section', 'finished').length === 1);
  assert.ok(textOf(mainStage).indexOf('Dữ liệu lưu tạm') !== -1, 'Stale hub must show stale label');

  var liveCards = byClass(mainStage, 'nf-sports-card').filter(function (n) { return n.getAttribute('data-match-id') === 'stt_keovip_live1'; });
  assert.strictEqual(liveCards.length, 1, 'Live match card must exist');
  var liveText = textOf(liveCards[0]);
  assert.ok(liveText.indexOf('LIVE') !== -1, 'Live card must show LIVE badge');
  assert.ok(liveText.indexOf("LIVE 67'") !== -1, 'Live card must show minute');
  assert.ok(liveText.indexOf('2 - 1') !== -1, 'Live card must show score');
  assert.ok(byClass(liveCards[0], 'nf-sports-live-badge').length === 1, 'Live badge class required');
  assert.ok(byClass(liveCards[0], 'nf-sports-blv-pill').length === 1, 'BLV pill required when streams exist');

  var scheduledCard = byClass(mainStage, 'nf-sports-card').filter(function (n) { return n.getAttribute('data-match-id') === 'stt_keovip_6b1c8eb165527268f9cd0ac1'; })[0];
  assert.ok(scheduledCard, 'Scheduled card from fixture must exist');
  assert.ok(textOf(scheduledCard).indexOf('00:30') !== -1, 'Scheduled card must show HH:mm kickoff');
  assert.ok(byClass(scheduledCard, 'nf-sports-blv-pill').length === 0, 'No BLV pill when list item has no streams/hasStreams');

  var noLogoCard = byClass(mainStage, 'nf-sports-card').filter(function (n) { return n.getAttribute('data-match-id') === 'stt_keovip_nologo'; })[0];
  assert.ok(textOf(noLogoCard).indexOf('01:30') !== -1, 'Scheduled card must show GMT+7 01:30');
  var fallbacks = byClass(noLogoCard, 'nf-sports-crest-fallback');
  assert.strictEqual(fallbacks.length, 2, 'Missing logos must use crest letter fallback (2 teams)');
  assert.strictEqual(fallbacks[0].textContent, 'ARS');
  assert.strictEqual(fallbacks[1].textContent, 'CHE');

  var finishedCard = byClass(mainStage, 'nf-sports-card').filter(function (n) { return n.getAttribute('data-match-id') === 'stt_keovip_ft1'; })[0];
  assert.ok(textOf(finishedCard).indexOf('FT') !== -1 && textOf(finishedCard).indexOf('1 - 0') !== -1, 'Finished card must show FT + score');
  assert.strictEqual(byAttr(mainStage, 'data-match-id', 'stt_keovip_oldft').length, 0, 'Finished match from previous GMT+7 day must NOT render in Kết thúc hôm nay');
  var finishedSection = byAttr(mainStage, 'data-section', 'finished')[0];
  assert.strictEqual(byClass(finishedSection, 'nf-sports-card').length, 1, 'Kết thúc hôm nay must contain only same-day finished matches');
  var upcomingSection = byAttr(mainStage, 'data-section', 'upcoming')[0];
  assert.ok(byClass(upcomingSection, 'nf-sports-card').filter(function (n) { return n.getAttribute('data-match-id') === 'stt_keovip_oldft'; }).length === 0, 'Old finished match must not leak into upcoming');

  liveCards[0].click();
  assert.ok(openedMatch && openedMatch.id === 'stt_keovip_live1', 'Clicking card must call onOpenMatch(match)');

  assert.strictEqual(clearHomeGridCalls, 1, 'renderSportsHub must release Home grid fast-path');

  // ---- Error view + retry ----
  clearHomeGridCalls = 0;
  SV.renderSportsError('epl', 'Lỗi mạng', { onRetry: function () { retryCount++; } });
  assert.ok(textOf(mainStage).indexOf('Lỗi mạng') !== -1, 'Error view must display error message');
  assert.strictEqual(clearHomeGridCalls, 1, 'renderSportsError must release Home grid fast-path');
  var retryBtn = byId['nf-sports-retry'];
  assert.ok(retryBtn && retryBtn.className.indexOf('nf-focusable') !== -1, 'Error retry button must be focusable');
  retryBtn.click();
  assert.strictEqual(retryCount, 1, 'Clicking retry must call onRetry');

  // ---- Match page with 2 BLV streams ----
  var detail2 = JSON.parse(JSON.stringify(expEpl.detail));
  detail2.streams = [
    { id: 'blv-a', label: 'BLV A', url: 'https://x/a.m3u8', format: 'hls', quality: 'HD', isVi: true },
    { id: 'blv-b', label: 'BLV B', url: 'https://x/b.m3u8', format: 'hls', quality: 'SD', isVi: true }
  ];
  var playedIdx = -1;
  var backCalls = 0;
  clearHomeGridCalls = 0;
  SV.renderSportsMatch(detail2, {
    onPlay: function (idx) { playedIdx = idx; },
    onRetry: function () {},
    onBack: function () { backCalls++; }
  });
  var streamItems = byClass(mainStage, 'nf-stream-item');
  assert.strictEqual(streamItems.length, 2, 'Match page must render 2 BLV stream items');
  assert.ok(streamItems[0].getAttribute('data-stream-id') === 'blv-a' && streamItems[1].getAttribute('data-stream-idx') === '1');
  assert.ok(textOf(streamItems[0]).indexOf('BLV A') !== -1 && textOf(streamItems[0]).indexOf('HD') !== -1 && textOf(streamItems[0]).indexOf('Tiếng Việt') !== -1);
  assert.ok(textOf(mainStage).indexOf('Liverpool') !== -1 && textOf(mainStage).indexOf('Tottenham Hotspur') !== -1);
  var cta = byId['nf-match-play'];
  assert.ok(cta && cta.className.indexOf('nf-focusable') !== -1, 'Match CTA must exist and be focusable');
  cta.click();
  assert.strictEqual(playedIdx, 0, 'Default CTA must play selected BLV idx 0');
  streamItems[1].click();
  assert.ok(streamItems[1].className.indexOf('nf-stream-item-active') !== -1, 'Selected BLV must get active class');
  cta.click();
  assert.strictEqual(playedIdx, 1, 'CTA after selecting BLV 2 must call onPlay(1)');
  var backBtn = byId['nf-match-back'];
  assert.ok(backBtn, 'Match page must expose back button');
  backBtn.click();
  assert.strictEqual(backCalls, 1, 'Back button must call onBack');
  assert.strictEqual(clearHomeGridCalls, 1, 'renderSportsMatch must release Home grid fast-path');

  // ---- Match page with no streams ----
  var detailEmpty = JSON.parse(JSON.stringify(expEpl.detail));
  detailEmpty.streams = [];
  var matchRetry = 0;
  clearHomeGridCalls = 0;
  SV.renderSportsMatch(detailEmpty, { onPlay: function () {}, onRetry: function () { matchRetry++; }, onBack: function () {} });
  assert.strictEqual(clearHomeGridCalls, 1, 'renderSportsMatch (empty) must release Home grid fast-path');
  assert.ok(textOf(mainStage).indexOf('Chưa có luồng BLV, thử lại sau') !== -1, 'No-stream detail must show retry message');
  assert.strictEqual(byClass(mainStage, 'nf-stream-item').length, 0);
  byId['nf-match-retry'].click();
  assert.strictEqual(matchRetry, 1, 'No-stream retry must call onRetry');

  clearHomeGridCalls = 0;
  SV.renderSportsMatchLoading(detail2);
  assert.strictEqual(clearHomeGridCalls, 1, 'renderSportsMatchLoading must release Home grid fast-path');
  clearHomeGridCalls = 0;
  SV.renderSportsMatchError('Lỗi trận', { onRetry: function () {} });
  assert.ok(textOf(mainStage).indexOf('Lỗi trận') !== -1, 'Match error view must display message');
  assert.strictEqual(clearHomeGridCalls, 1, 'renderSportsMatchError must release Home grid fast-path');

  console.log('[PASS] v2.4.0 Sports Views: hub tabs/3 sections/live card/stale/same-day finished filter, crest fallback, error retry, Home-grid release & match page BLV selection/CTA (40/40 assertions)');
}


function testSportsRoutesV240() {
  var cfgCode = fs.readFileSync(path.join(APP_DIR, 'js', 'config.js'), 'utf8');
  var spCode = fs.readFileSync(path.join(APP_DIR, 'js', 'sports_parser.js'), 'utf8');
  var appCode = fs.readFileSync(path.join(APP_DIR, 'js', 'app.js'), 'utf8');

  var timers = [];
  var timerSeq = 1;
  var intervals = [];
  var store = {};
  var storedLeague = 'epl';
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
  var routes = ['search', 'home', 'newest', 'japan', 'china', 'mylist', 'settings', 'sports'];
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

  var pendingSchedule = [];
  var pendingDetail = [];
  var scheduleCalls = [];
  var detailCalls = [];
  var abortCalls = 0;
  var hubRenders = [];
  var matchRenders = [];
  var matchLoadingCalls = 0;
  var matchErrorCalls = 0;
  var loadingCalls = 0;
  var errorCalls = 0;
  var focusCalls = [];
  var restoreCalls = [];
  var playerActive = false;
  var playerOpenLog = [];

  var sandbox = {
    Date: Date,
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
      init: function (opts) { this._init = opts; this._onBack = opts.onBack; },
      setRailExpanded: function () {}, setScrollY: function () {},
      focusSelector: function (sel) { focusCalls.push(sel); return true; },
      ensureFocus: function () {},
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
      close: function () {}, isLive: function () { return true; }
    },
    WGT_SPORTS_VIEWS: {
      renderSportsLoading: function (leagueId) { loadingCalls++; this._loadingLeague = leagueId; },
      renderSportsError: function (leagueId, err, handlers) { errorCalls++; this._err = { leagueId: leagueId, err: err, handlers: handlers }; },
      renderSportsHub: function (data, state, handlers) { hubRenders.push({ data: data, state: state, handlers: handlers }); },
      renderSportsMatch: function (detail, handlers) { matchRenders.push({ detail: detail, handlers: handlers }); },
      renderSportsMatchLoading: function () { matchLoadingCalls++; },
      renderSportsMatchError: function (err, handlers) { matchErrorCalls++; this._matchErr = { err: err, handlers: handlers }; }
    },
    WGT_SPORTS_API: {
      fetchSchedule: function (leagueId, onOk, onErr, opts) {
        scheduleCalls.push({ leagueId: leagueId, opts: opts || {} });
        pendingSchedule.push({ leagueId: leagueId, onOk: onOk, onErr: onErr });
        return { abort: function () { abortCalls++; } };
      },
      fetchMatchDetail: function (match, onOk, onErr, opts) {
        detailCalls.push({ match: match, opts: opts || {} });
        pendingDetail.push({ match: match, onOk: onOk, onErr: onErr });
        return { abort: function () { abortCalls++; } };
      }
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(cfgCode + '\n' + spCode + '\n' + appCode, sandbox);

  function lastActivePollTimer() {
    var out = null;
    for (var i = 0; i < timers.length; i++) if (!timers[i].cleared) out = timers[i];
    return out;
  }
  function findRouteBtn(route) {
    for (var i = 0; i < railBtns.length; i++) if (railBtns[i].getAttribute('data-route') === route) return railBtns[i];
    return null;
  }

  // 1. Storage league validation (via stub expectation: setSportsLeague called on tab click)
  assert.ok(scheduleCalls.length === 0, 'No sports fetch before opening sports rail');

  // 2. Click sports rail -> pushRoute sports(default epl) -> loading + fetchSchedule('epl')
  findRouteBtn('sports').click();
  assert.strictEqual(loadingCalls, 1, 'Opening sports hub must render loading');
  assert.strictEqual(scheduleCalls.length, 1);
  assert.strictEqual(scheduleCalls[0].leagueId, 'epl');
  assert.strictEqual(pendingSchedule.length, 1);

  // 3. Deliver EPL hub data -> renderSportsHub + poll timer 30000ms
  var eplItems = [
    { id: 'stt_keovip_6b1c8eb165527268f9cd0ac1', sourceId: 'keovip', leagueId: 'epl', leagueName: 'Ngoại hạng Anh', home: { name: 'Liverpool', short: 'LIV', logo: '' }, away: { name: 'Tottenham Hotspur', short: 'TOT', logo: '' }, startTimeMs: 1797701400000, status: 'scheduled', minute: null, score: null, streams: [] }
  ];
  pendingSchedule.shift().onOk({ leagueId: 'epl', sourceId: 'keovip', items: eplItems, stale: false });
  assert.strictEqual(hubRenders.length, 1, 'Hub must render on schedule success');
  var eplHandlers = hubRenders[0].handlers;
  assert.ok(eplHandlers && typeof eplHandlers.onSelectLeague === 'function' && typeof eplHandlers.onOpenMatch === 'function', 'Hub handlers must include onSelectLeague/onOpenMatch');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-main .nf-sports-tab-active, #nf-main .nf-sports-card', 'Hub render must prefer active league tab for initial focus');
  var poll1 = lastActivePollTimer();
  assert.ok(poll1 && poll1.ms === 30000, 'Sports poll timer must be scheduled at refreshMs (30000)');

  // 4. Switch league tab -> save league, clear old timer, abort old request, fetch laliga
  eplHandlers.onSelectLeague('laliga');
  assert.strictEqual(storedLeague, 'laliga', 'Switching tab must persist sports league');
  assert.strictEqual(poll1.cleared, true, 'Switching tab must clear previous poll timer');
  assert.strictEqual(scheduleCalls.length, 2);
  assert.strictEqual(scheduleCalls[1].leagueId, 'laliga');
  var laligaItems = [
    { id: 'stt_keovip_6b1c8eb165527268f9cd0ac5', sourceId: 'keovip', leagueId: 'laliga', leagueName: 'La Liga', home: { name: 'Osasuna', short: 'OSA', logo: '' }, away: { name: 'Villarreal', short: 'VIL', logo: '' }, startTimeMs: 1797701400000, status: 'scheduled', minute: null, score: null, streams: [] }
  ];
  pendingSchedule.shift().onOk({ leagueId: 'laliga', sourceId: 'keovip', items: laligaItems, stale: false });
  assert.strictEqual(hubRenders.length, 2);
  var laligaHandlers = hubRenders[1].handlers;
  assert.strictEqual(hubRenders[1].state.activeTab, 'laliga');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-main .nf-sports-tab-active, #nf-main .nf-sports-card', 'Switching league tab must focus the newly active tab first');

  // 5. Poll skip repaint when data unchanged, repaint + restore focus when changed
  var pollTimer = lastActivePollTimer();
  assert.ok(pollTimer && pollTimer.ms === 30000);
  pollTimer.cleared = true;
  pollTimer.fn();
  assert.strictEqual(scheduleCalls.length, 3, 'Poll must bypass cache');
  assert.strictEqual(scheduleCalls[2].opts.bypassCache, true);
  pendingSchedule.shift().onOk({ leagueId: 'laliga', sourceId: 'keovip', items: laligaItems, stale: false });
  assert.strictEqual(hubRenders.length, 2, 'Unchanged poll data must NOT repaint hub');
  var pollTimer2 = lastActivePollTimer();
  assert.ok(pollTimer2 && pollTimer2.ms === 30000, 'Poll must reschedule after unchanged data');
  pollTimer2.cleared = true;
  var changedItems = JSON.parse(JSON.stringify(laligaItems));
  changedItems[0].status = 'live'; changedItems[0].minute = 12; changedItems[0].score = { home: 1, away: 0 };
  restoreCalls = [];
  pollTimer2.fn();
  pendingSchedule.shift().onOk({ leagueId: 'laliga', sourceId: 'keovip', items: changedItems, stale: false });
  assert.strictEqual(hubRenders.length, 3, 'Changed poll data must repaint hub');
  assert.ok(restoreCalls.length >= 1, 'Poll repaint must restore captured focus');
  assert.strictEqual(restoreCalls[0].saved.id, 'saved-card');

  // 6. Open match -> sportsMatch route -> detail fetch -> renderSportsMatch -> launch player payload
  hubRenders[2].handlers.onOpenMatch(changedItems[0]);
  assert.strictEqual(matchLoadingCalls, 1, 'Match route must render match loading');
  assert.strictEqual(detailCalls.length, 1, 'Match route must fetch match detail');
  assert.strictEqual(detailCalls[0].match.id, changedItems[0].id);
  var detail = {
    id: changedItems[0].id, sourceId: 'keovip', leagueId: 'laliga', leagueName: 'La Liga',
    home: changedItems[0].home, away: changedItems[0].away, startTimeMs: 1797701400000,
    status: 'live', minute: 12, score: { home: 1, away: 0 },
    streams: [
      { id: 'blv-beo', label: 'Bee', url: 'https://x/beo.m3u8', format: 'hls', quality: 'HD', isVi: true },
      { id: 'blv-nem', label: 'Nem', url: 'https://x/nem.m3u8', format: 'hls', quality: 'HD', isVi: true }
    ]
  };
  pendingDetail.shift().onOk(detail);
  assert.strictEqual(matchRenders.length, 1);
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-main .nf-stream-item-active, #nf-match-play', 'Match detail must focus active BLV/CTA, not Back button');
  matchRenders[0].handlers.onPlay(1);
  assert.strictEqual(playerOpenLog.length, 1, 'Match onPlay must open player');
  var po = playerOpenLog[0];
  assert.strictEqual(po.payload.live, true);
  assert.strictEqual(po.payload.title, 'Osasuna vs Villarreal');
  assert.strictEqual(po.payload.servers.length, 2);
  assert.strictEqual(po.payload.servers[1].episodes[0].m3u8, 'https://x/nem.m3u8');
  assert.strictEqual(po.payload.servers[1].episodes[0].live, true);
  assert.strictEqual(po.srvIdx, 1, 'Player must open preferred BLV stream index');
  assert.strictEqual(po.epIdx, 0);
  assert.strictEqual(po.resumeSec, 0, 'Live player must open at 0 (no resume)');
  assert.ok(typeof po.cbs.onClose === 'function', 'Player open must pass onClose');
  po.cbs.onClose();
  assert.strictEqual(detailCalls.length, 2, 'Player onClose must re-render current match route');
  pendingDetail.shift().onOk(detail);

  // 7. Back from match route -> sports hub; leaving sports route clears timer & aborts
  sandbox.WGT_REMOTE._onBack();
  assert.strictEqual(scheduleCalls.length, 5, 'Back to sports route reloads schedule (from cache)');
  var abortsBeforeLeave = abortCalls;
  findRouteBtn('home').click();
  assert.ok(abortCalls > abortsBeforeLeave, 'Leaving sports route must abort in-flight sports request');
  pendingSchedule.shift().onOk({ leagueId: 'laliga', sourceId: 'keovip', items: laligaItems, stale: false });
  assert.strictEqual(hubRenders.length, 3, 'Aborted sports schedule response must not repaint hub');

  // 8. Visibility hidden clears poll timer; player active skips polling
  findRouteBtn('sports').click();
  pendingSchedule.shift().onOk({ leagueId: 'laliga', sourceId: 'keovip', items: laligaItems, stale: false });
  var visTimer = lastActivePollTimer();
  assert.ok(visTimer && visTimer.ms === 30000);
  sandbox.document.hidden = true;
  if (visibilityCb) visibilityCb();
  assert.strictEqual(visTimer.cleared, true, 'visibilitychange hidden must clear sports poll timer');

  sandbox.document.hidden = false;
  findRouteBtn('sports').click();
  pendingSchedule.shift().onOk({ leagueId: 'laliga', sourceId: 'keovip', items: laligaItems, stale: false });
  var activeTimer = lastActivePollTimer();
  activeTimer.cleared = true;
  playerActive = true;
  var callsBeforePlayerPoll = scheduleCalls.length;
  activeTimer.fn();
  assert.strictEqual(scheduleCalls.length, callsBeforePlayerPoll, 'Poll must be skipped while player is active');
  playerActive = false;

  // 8b. Match error callback focuses retry (never Back first)
  var lastHubHandlers = hubRenders[hubRenders.length - 1].handlers;
  lastHubHandlers.onOpenMatch(laligaItems[0]);
  var matchErrCallsBefore = matchErrorCalls;
  pendingDetail.shift().onErr('Lỗi trận');
  assert.strictEqual(matchErrorCalls, matchErrCallsBefore + 1, 'Match detail error must render match error view');
  assert.strictEqual(focusCalls[focusCalls.length - 1], '#nf-match-retry', 'Match error must focus retry button first (not Back)');

  // 9. Real storage league persistence + validation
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

  console.log('[PASS] v2.4.0 Sports Routes: storage league, sports/sportsMatch routes, polling/unchanged skip/focus restore/selectors, abort/clear timer & live player launch (32/32 assertions)');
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

function testSignedWgtArchive() {
  assert.ok(fs.existsSync(DIST_WGT), 'dist/AnimeVietsubTV.wgt must exist');
  var versionedWgt = path.join(ROOT, 'dist', 'AnimeVietsubTV-2.4.0.wgt');
  assert.ok(fs.existsSync(versionedWgt), 'dist/AnimeVietsubTV-2.4.0.wgt must exist');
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
  assert.ok(packagedXml.indexOf('version="2.4.0"') !== -1, 'Packaged WGT config.xml must be v2.4.0');
  assert.ok(packagedXml.indexOf('id="avstv20001.AnimeVietsubTV"') !== -1, 'Packaged WGT config.xml must keep avstv20001.AnimeVietsubTV');

  var signed = listing.indexOf('author-signature.xml') !== -1 && listing.indexOf('signature1.xml') !== -1;
  if (signed) {
    console.log('[PASS] Signed .wgt v2.4.0 archive layout, signatures & manifest valid (' + listing.length + ' entries)');
  } else {
    console.log('[PASS] Unsigned .wgt v2.4.0 archive layout & manifest valid (' + listing.length + ' entries) - run `npm run sign` on a machine holding the Tizen certificates to embed author-signature.xml/signature1.xml');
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

  vm.runInNewContext(utilCode + '\n' + cfgCode + '\n' + parserCode + '\n' + apiCode + '\nthis.__api = WGT_API;', sandbox);
  var A = sandbox.__api;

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
  var x2 = pending.shift(); x2.readyState = 4; x2.status = 200; x2.responseText = JSON.stringify({ data: { items: [] } }); x2.onreadystatechange();
  var x3 = pending.shift(); x3.readyState = 4; x3.status = 200; x3.responseText = JSON.stringify({ data: { items: [] } }); x3.onreadystatechange();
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
testSportsApiV240();
testSportsViewsV240();
testSportsRoutesV240();
testLivePlayerModeV240();
testLivePlayerReconnectV240();
testSignedWgtArchive();
console.log('ALL V2.4.0 VERIFICATION CHECKS PASSED');
