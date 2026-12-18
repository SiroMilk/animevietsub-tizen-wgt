/*
 * Build & Package Script for AnimeVietsub TV Standalone Tizen .wgt
 * - Validates strict ES5 compliance across all app/js/*.js (Chromium 47/56 safe)
 * - Validates Chromium 47/56 CSS compatibility across app/css/*.css
 * - Verifies config.xml & icon.png presence
 * - Packages app/ into dist/AnimeVietsubTV-<version>.wgt (W3C Widget ZIP)
 */

var fs = require('fs');
var path = require('path');
var cp = require('child_process');

var ROOT = path.resolve(__dirname, '..');
var APP_DIR = path.join(ROOT, 'app');
var DIST_DIR = path.join(ROOT, 'dist');
var pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

function checkStrictEs5(code, relPath) {
  var errors = [];
  // Strip single-line and block comments and string literals roughly for syntax checks
  var stripped = code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1')
    .replace(/'(?:\\.|[^'\\])*'/g, "''")
    .replace(/"(?:\\.|[^"\\])*"/g, '""');

  if (/\b(?:const|let)\s+[A-Za-z_$]/.test(stripped)) {
    errors.push(relPath + ': uses const/let (must be var for ES5)');
  }
  if (/=>/.test(stripped)) {
    errors.push(relPath + ': uses arrow function =>');
  }
  if (/`/.test(stripped)) {
    errors.push(relPath + ': uses template literal backtick');
  }
  if (/\?\./.test(stripped)) {
    errors.push(relPath + ': uses optional chaining ?.');
  }
  if (/\?\?/.test(stripped)) {
    errors.push(relPath + ': uses nullish coalescing ??');
  }
  if (/\bclass\s+[A-Z]/.test(stripped)) {
    errors.push(relPath + ': uses ES6 class syntax');
  }
  if (/\basync\s+function\b|\bawait\s+/.test(stripped)) {
    errors.push(relPath + ': uses async/await');
  }
  if (/\bfor\s*\([^;)]*\bof\b/.test(stripped)) {
    errors.push(relPath + ': uses for...of loop (forbidden in ES5)');
  }
  if (/\.includes\s*\(/.test(stripped)) {
    errors.push(relPath + ': uses .includes() (forbidden in ES5/Chromium 47)');
  }
  if (/\bArray\.from\s*\(/.test(stripped)) {
    errors.push(relPath + ': uses Array.from() (forbidden in ES5)');
  }
  if (/\bObject\.assign\s*\(/.test(stripped)) {
    errors.push(relPath + ': uses Object.assign() (forbidden in ES5)');
  }
  try {
    new Function(code);
  } catch (e) {
    errors.push(relPath + ': JS syntax error - ' + e.message);
  }
  return errors;
}

function checkChromium47Css(css, relPath) {
  var stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  var errors = [];
  if (/display\s*:\s*grid\b/i.test(stripped)) errors.push(relPath + ': uses display:grid');
  if (/var\(\s*--/i.test(stripped)) errors.push(relPath + ': uses CSS custom properties var(--*)');
  if (/backdrop-filter\s*:/i.test(stripped)) errors.push(relPath + ': uses backdrop-filter');
  if (/(?:^|[{;\s])gap\s*:/i.test(stripped)) errors.push(relPath + ': uses flex/grid gap');
  if (/aspect-ratio\s*:/i.test(stripped)) errors.push(relPath + ': uses aspect-ratio');
  return errors;
}

function main() {
  var allErrors = [];

  var required = ['config.xml', 'index.html', 'icon.png', 'css/app.css'];
  for (var i = 0; i < required.length; i++) {
    var full = path.join(APP_DIR, required[i]);
    if (!fs.existsSync(full)) {
      allErrors.push('Missing required widget file: app/' + required[i]);
    }
  }

  var jsDir = path.join(APP_DIR, 'js');
  var jsFiles = fs.readdirSync(jsDir).filter(function (f) { return /\.js$/.test(f); }).sort();
  for (var j = 0; j < jsFiles.length; j++) {
    var jf = jsFiles[j];
    var code = fs.readFileSync(path.join(jsDir, jf), 'utf8');
    allErrors = allErrors.concat(checkStrictEs5(code, 'app/js/' + jf));
  }

  var cssDir = path.join(APP_DIR, 'css');
  var cssFiles = fs.readdirSync(cssDir).filter(function (f) { return /\.css$/.test(f); }).sort();
  for (var c = 0; c < cssFiles.length; c++) {
    var cf = cssFiles[c];
    var css = fs.readFileSync(path.join(cssDir, cf), 'utf8');
    allErrors = allErrors.concat(checkChromium47Css(css, 'app/css/' + cf));
  }

  if (allErrors.length) {
    console.error('BUILD COMPATIBILITY ERRORS:');
    for (var e = 0; e < allErrors.length; e++) {
      console.error('  - ' + allErrors[e]);
    }
    process.exit(1);
  }

  if (!fs.existsSync(DIST_DIR)) {
    fs.mkdirSync(DIST_DIR, { recursive: true });
  }

  var outName = 'AnimeVietsubTV-' + pkg.version + '.wgt';
  var outPath = path.join(DIST_DIR, outName);
  var latestPath = path.join(DIST_DIR, 'AnimeVietsubTV.wgt');

  if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  if (fs.existsSync(latestPath)) fs.unlinkSync(latestPath);

  // Create W3C Widget archive with config.xml at archive root (cross-platform)
  var entries = ['config.xml', 'index.html', 'icon.png'];
  var topLevel = fs.readdirSync(APP_DIR).sort();
  for (var t = 0; t < topLevel.length; t++) {
    if (entries.indexOf(topLevel[t]) === -1) entries.push(topLevel[t]);
  }

  var built = false;
  var attempts = [
    ['tar', ['--format', 'zip', '-c', '-f', outPath, '-C', APP_DIR].concat(entries)],
    ['tar', ['-a', '-c', '-f', outPath, '-C', APP_DIR].concat(entries)],
    ['zip', ['-r', '-9', outPath].concat(entries), APP_DIR]
  ];
  var lastErr = null;
  for (var a = 0; a < attempts.length && !built; a++) {
    var cmd = attempts[a][0];
    var cmdArgs = attempts[a][1];
    var cwd = attempts[a][2] || ROOT;
    try {
      cp.execFileSync(cmd, cmdArgs, { cwd: cwd, stdio: 'pipe' });
      var magic = fs.existsSync(outPath) ? fs.readFileSync(outPath).slice(0, 2).toString('latin1') : '';
      if (magic === 'PK') {
        built = true;
      } else {
        lastErr = new Error(cmd + ' output is not a ZIP (magic=' + JSON.stringify(magic) + ')');
        try { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); } catch (eDel) {}
      }
    } catch (eCmd) {
      lastErr = eCmd;
      try { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); } catch (eDel) {}
    }
  }
  if (!built) {
    throw new Error('No ZIP writer available (tar --format zip / tar -a / zip all failed): ' + (lastErr && lastErr.message));
  }

  // Sanity check: must be a real ZIP (PK magic) with config.xml at the archive root
  var head = fs.readFileSync(outPath).slice(0, 2).toString('latin1');
  if (head !== 'PK') {
    throw new Error('WGT archive is not a ZIP file (magic=' + JSON.stringify(head) + ')');
  }
  var listing = cp.execFileSync('unzip', ['-Z1', outPath], { encoding: 'utf8' });
  if (listing.indexOf('config.xml') === -1) {
    throw new Error('WGT archive is missing config.xml at root');
  }

  fs.copyFileSync(outPath, latestPath);

  var stat = fs.statSync(outPath);
  console.log('WGT BUILD OK');
  console.log('  -> ' + outPath + ' (' + stat.size + ' bytes)');
  console.log('  -> ' + latestPath + ' (' + stat.size + ' bytes)');
}

main();
