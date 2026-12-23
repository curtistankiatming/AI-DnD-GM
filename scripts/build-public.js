"use strict";
// Dependency-free static build. Exact source allowlist; no .env, saves or server.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const SOURCES = ['roster', 'content', 'rules', 'expansion', 'progression', 'xp', 'book', 'power', 'gear', 'equipment', 'away', 'bounty', 'special', 'tavern', 'recap', 'world', 'road-state', 'improvise', 'chronicle', 'decisions', 'telling', 'companion-voice', 'director', 'engine-core', 'combat', 'engine-view', 'chat-memory', 'courier-scene', 'road-story', 'journal', 'glossary', 'model-profiles', 'engine', 'chat-runtime', 'narrator', 'save-slots', 'public-preview'];
// The page names its own styles and scripts, in the order they run. testing-tools.js is only in this edition.
const page = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const named = (re) => [...page.matchAll(re)].map(m => `public/${m[1]}`);
const STYLES = named(/<link rel="stylesheet" href="\/([\w.-]+)" \/>/g);
const SCRIPTS = named(/<script src="\/([\w.-]+)"><\/script>/g);
SCRIPTS.splice(SCRIPTS.indexOf('public/start.js'), 0, 'public/testing-tools.js');
const FONTS = fs.readdirSync(path.join(root, 'public/fonts')).filter(f => f.endsWith('.woff2')).sort();
const ASSETS = ['public/index.html', ...STYLES, ...SCRIPTS];
// Authored content tables, bundled as modules so require('./data/x.json') works offline.
// Book Three, Part Two keeps its tables in a folder of their own (src/data/book-three-part-two).
const DATA = fs.readdirSync(path.join(root, 'src/data'), { recursive: true }).map(f => String(f).split(path.sep).join('/')).filter(f => f.endsWith('.json')).sort();
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
function buildPublic(out = path.join(root, 'dist-public')) {
  fs.mkdirSync(out, { recursive: true });
  const sourceFiles = [...SOURCES.map(id => `src/${id}.js`), ...DATA.map(f => `src/data/${f}`), ...ASSETS, 'scripts/build-public.js', 'package.json'];
  const digest = crypto.createHash('sha256');
  for (const file of sourceFiles) digest.update(file + '\0' + read(file) + '\0');
  for (const file of FONTS) digest.update(file + '\0').update(fs.readFileSync(path.join(root, 'public/fonts', file)));
  const build = { version: JSON.parse(read('package.json')).version, channel: 'public-playtest', sourceSha256: digest.digest('hex'), sourceCommit: process.env.GITHUB_SHA || null };
  const modules = [
    ...DATA.map(f => `${JSON.stringify('./data/' + f)}: function(module) {\nmodule.exports = ${JSON.stringify(JSON.parse(read(`src/data/${f}`)))};\n}`),
    ...SOURCES.map(id => `${JSON.stringify('./' + id)}: function(module, exports, require) {\n${read(`src/${id}.js`)}\n}`)
  ].join(',\n');
  const bootstrap = `(function () {\n'use strict';\nconst process = Object.freeze({env: Object.freeze({AI_NARRATOR: 'off'})});\nconst factories = {\n${modules}\n};\nconst cache = Object.create(null);\nfunction require(id) {\n if (!Object.prototype.hasOwnProperty.call(factories, id)) throw new Error('Unavailable browser module: ' + id);\n if (!cache[id]) { const module = {exports: {}}; cache[id] = module; factories[id](module, module.exports, require); }\n return cache[id].exports;\n}\nlet storage;\ntry {storage = window.localStorage;} catch {}\nif (!storage) storage = {get length(){return 0;},key(){return null;},getItem(){return null;},setItem(){throw new Error('Storage unavailable');},removeItem(){}};\nwindow.BriarwatchOffline = require('./public-preview').createClient(storage, ${JSON.stringify(build)});\n})();`;
  // In this edition the rules run in the page: the one request goes to them, and preferences to their storage.
  const script = file => {
    let text = read(file);
    if (file === 'public/app.js') {
      if (text.split('await fetch(path,').length !== 2) throw new Error('Review API seam: expected exactly one fetch entry.');
      text = text.replace('await fetch(path,', 'await window.BriarwatchOffline.request(path,').replace(/\blocalStorage\b/g, 'window.BriarwatchOffline.storage');
    } else if (/\bfetch\(/.test(text)) throw new Error(`Review API seam: ${file} must send its requests through app.js.`);
    if (file === 'public/start.js') text = text.replace('The local server could not be reached:', 'The game could not start:');
    return text;
  };
  const js = [bootstrap, ...SCRIPTS.map(script)].join('\n;\n').replace(/<\/script/gi, '<\\/script');
  // The typefaces travel inside the file, so it looks the same with no internet.
  const css = STYLES.map(read).join('\n').replace(/url\("\/fonts\/([\w.-]+)"\)/g, (_, file) => {
    if (!FONTS.includes(file)) throw new Error(`Missing typeface: ${file}`);
    return `url("data:font/woff2;base64,${fs.readFileSync(path.join(root, 'public/fonts', file)).toString('base64')}")`;
  }).replace(/<\/style/gi, '<\\/style');
  const TITLE = '<title>Briarwatch: Roads Beyond the Bell</title>';
  let html = read('public/index.html');
  if (!html.includes(TITLE) || !STYLES.length || SCRIPTS.length < 3) throw new Error('Public asset template changed: review the builder.');
  html = html.replace(TITLE, `<title>Briarwatch ${build.version}, public playtest</title>`)
    .replace(/ *<link rel="(?:stylesheet|preload)" href="\/[\w./-]+"[^>]*>\n/g, '').replace(/ *<script src="\/[\w.-]+"><\/script>\n/g, '')
    .replace('</head>', () => `<style>${css}</style></head>`).replace('</body>', () => `<script>${js}</script></body>`);
  html = html.replace('</head>', '<meta name="referrer" content="no-referrer" /><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; font-src data:; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'" /></head>');
  fs.writeFileSync(path.join(out, 'index.html'), html);
  fs.writeFileSync(path.join(out, 'briarwatch-playtest.html'), html);
  fs.writeFileSync(path.join(out, '.nojekyll'), '');
  fs.writeFileSync(path.join(out, 'BUILD.json'), JSON.stringify(build, null, 2) + '\n');
  fs.writeFileSync(path.join(out, 'START-HERE.txt'), 'BRIARWATCH, PUBLIC PLAYTEST\n\nOpen briarwatch-playtest.html in a modern desktop browser. No installation, Node.js, account, internet connection or API key is required after download.\n\nThis is unfinished software, not a stable release. Settings has a backup file (save and open) and practice heroes for later parts of the story. Save a backup before updating. Browser data can be cleared; a backup file is yours to keep.\n\nThe browser edition uses deterministic story narration, not an AI model. Gameplay runs entirely in your browser. No telemetry or shared server saves.\n\nReport bugs with the build ID and reproduction steps. Do not post private information or credentials.\nhttps://github.com/curtistankiatming/AI-DnD-GM/issues\n');
  const files = ['index.html', 'briarwatch-playtest.html', 'BUILD.json', 'START-HERE.txt'];
  fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), files.map(f => `${crypto.createHash('sha256').update(fs.readFileSync(path.join(out, f))).digest('hex')}  ${f}`).join('\n') + '\n');
  return { build, html, files };
}
if (require.main === module) console.log(JSON.stringify(buildPublic(process.argv[2]).build, null, 2));
module.exports = { buildPublic, SOURCES, STYLES, SCRIPTS };
