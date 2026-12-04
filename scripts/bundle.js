#!/usr/bin/env node
/*
 * Inline the stylesheet and local scripts into a single HTML file.
 *
 *   node scripts/bundle.js [--lang ru] [--fragment] [--out dist/chess-openings-trainer.html]
 *
 * --lang      default language baked into the bundle (the toggle still works)
 * --fragment  emit only <title>, <style>, markup and scripts, without the <html>/<body> wrapper
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const lang = option('--lang', null);
const fragment = args.includes('--fragment');
const out = path.resolve(root, option('--out', 'dist/chess-openings-trainer.html'));

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
let html = read('index.html');

html = html.replace(/<link rel="stylesheet" href="([^"]+)">/, (_, href) => `<style>\n${read(href)}</style>`);
html = html.replace(/<!-- Optional, git-ignored[^>]*-->\n<script src="config\.local\.js"><\/script>\n/, () =>
  lang ? `<script>window.TRAINER_CONFIG = { defaultLang: '${lang}' };</script>\n` : '',
);
html = html.replace(/<script src="(src\/[^"]+)"><\/script>/g, (_, src) => `<script>\n${read(src)}</script>`);

if (fragment) {
  const title = html.match(/<title>[\s\S]*?<\/title>/)[0];
  const style = html.match(/<style>[\s\S]*?<\/style>/)[0];
  const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
  html = `${title}\n${style}\n${body.trim()}\n`;
}

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`Wrote ${path.relative(root, out)} (${Math.round(html.length / 1024)} KB)`);
