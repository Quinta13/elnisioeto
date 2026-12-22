import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8');
const episodes = JSON.parse(read('public/data/episodes.json'));
const kinds = JSON.parse(read('public/data/kinds.json'));
const districts = [...new Set(episodes.map(e => e.sestiere).filter(Boolean))];
const sitemap = read('dist/sitemap.xml');
assert.equal((sitemap.match(/<loc>/g) || []).length, 2 * (1 + episodes.length + kinds.length + districts.length + 3));
for (const lang of ['it', 'en']) {
  const prefix = lang === 'en' ? 'en/' : '';
  const root = `dist/${prefix}`;
  const home = read(`${root}index.html`);
  assert(home.includes(`hreflang="${lang}"`));
  assert(!home.includes(`href="/${prefix}episodi/"`));
  for (const [type, items] of [['episodi', episodes], ['tipologie', kinds]]) {
    for (const item of items) {
      const file = `${root}${type}/${item.id}/index.html`;
      assert(existsSync(file), file);
      const html = read(file);
      const path = `${prefix}${type}/${encodeURIComponent(item.id)}/`;
      assert(html.includes(`<html lang="${lang}">`));
      assert(html.includes(`rel="canonical" href="https://www.elnisioeto.it/${path}"`));
      assert(html.includes('hreflang="it"') && html.includes('hreflang="en"'));
      assert(sitemap.includes(`https://www.elnisioeto.it/${path}`));
    }
  }
  for (const name of districts) assert(existsSync(`${root}sestieri/${name.toLowerCase().replace(/\s+/g, '-')}/index.html`));
}
assert(read('dist/episodi/120/index.html').includes('SOTOPORTEGO MORO'));
assert(read('dist/en/episodi/1/index.html').includes('In fact, Calle del Forno'));
assert(read('dist/en/index.html').includes('Discover Venetian place names'));
console.log('Pagine bilingui, canonical, hreflang, sitemap e collegamenti verificati.');
