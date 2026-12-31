// Draws the icons and the picture that shows up when somebody shares the link, from the same shapes as the logo in the game.
// CHROME=/path/to/chrome node art/brand.mjs
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
import { mark } from '../site/js/ui/brand.js';

const at = (p) => new URL('../' + p, import.meta.url), b64 = (p) => readFileSync(at(p)).toString('base64'), font = (w, f) => `@font-face{font-family:B;font-weight:${w};src:url(data:font/woff2;base64,${b64('site/fonts/' + f)})}`;
const FONTS = font(700, 'barlow-condensed-700.woff2') + font(600, 'barlow-condensed-600.woff2'), b = await chromium.launch({ executablePath: process.env.CHROME }), shot = async (html, w, h, path, o = {}) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(`<!doctype html><style>${FONTS}*{margin:0;box-sizing:border-box}body{width:${w}px;height:${h}px;overflow:hidden;font-family:B;color:#fff}</style>${html}`); await p.evaluate(() => document.fonts.ready); writeFileSync(at(path), await p.screenshot({ ...o })); await p.close(); };
for (const z of [180, 512]) await shot(mark(z).replace('<svg', '<svg style="display:block;background:#0b5963"'), z, z, `site/assets/icon-${z}.png`);
await shot(`<div style="position:absolute;inset:0;background:url(data:image/jpeg;base64,${b64('art/cover.jpg')}) center/cover"></div><div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(7,58,66,.97),rgba(9,74,83,.9) 34%,rgba(11,89,99,.35) 52%,transparent 66%)"></div><div style="position:absolute;left:56px;top:60px;display:grid;gap:26px">${mark(170, { bg: null })}<div><b style="font:700 104px/.88 B;display:block">Quay<br>to Shelf</b><p style="font:600 34px/1.25 B;margin-top:22px;color:#cfe6e4;max-width:440px">A retail and logistics simulator on the real streets of North Jakarta</p></div></div>`, 1200, 630, 'site/og.jpg', { type: 'jpeg', quality: 86 });
writeFileSync(at('docs/cover.jpg'), readFileSync(at('site/og.jpg')));
await b.close();
