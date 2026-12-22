// Genera pagine HTML autonome dai dati già validati, dopo la build Vite.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { matchKindsInName } from '../src/kinds.js';

const data = Object.fromEntries(['it', 'en'].map(lang => [lang, {
  episodes: JSON.parse(readFileSync(`public/data/episodes${lang === 'en' ? '.en' : ''}.json`, 'utf8')),
  kinds: JSON.parse(readFileSync(`public/data/kinds${lang === 'en' ? '.en' : ''}.json`, 'utf8')),
}]));
const base = process.env.BASE_PATH || '/';
const origin = 'https://www.elnisioeto.it';
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const route = (lang, type = '', id = '') => `${base}${lang === 'en' ? 'en/' : ''}${type ? `${type}/` : ''}${id ? `${encodeURIComponent(id)}/` : ''}`;
const absolute = url => new URL(url, origin).href;
const link = (url, label) => `<a href="${esc(url)}">${esc(label)}</a>`;
const urls = [];
const labels = {
  it: { home:'Il progetto', map:'Esplora la mappa', kinds:'Tipologie', episodes:'Nisioeti', district:'Sestiere', districts:'Sestieri', related:'Nisioeti di questa tipologia', watch:'Guarda su Instagram', onMap:'Apri sulla mappa', language:'English', siteDescription:'Scopri Venezia attraverso i suoi nisioeti: una mappa interattiva delle storie e dei nomi raccontati da El Nisioeto.' },
  en: { home:'The project', map:'Explore the map', kinds:'Types', episodes:'Nisioeti', district:'District', districts:'Districts', related:'Nisioeti of this type', watch:'View on Instagram', onMap:'Open on the map', language:'Italiano', siteDescription:'Discover Venice through its nisioeti: an interactive map of the stories and names shared by El Nisioeto.' },
};
const altTags = (type = '', id = '') => ['it', 'en'].map(l => `<link rel="alternate" hreflang="${l}" href="${esc(absolute(route(l, type, id)))}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${esc(absolute(route('it', type, id)))}">`;
const list = (items) => `<ul>${items.map(([url, name]) => `<li>${link(url, name)}</li>`).join('')}</ul>`;

function page(lang, type, id, title, description, body, structuredType = 'CollectionPage') {
  const url = route(lang, type, id);
  const canonical = absolute(url);
  const l = labels[lang];
  urls.push(url);
  const structured = { '@context':'https://schema.org', '@type':structuredType, headline:title, name:title, description, url:canonical, inLanguage:lang };
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} | El Nisioeto</title><meta name="description" content="${esc(description.slice(0, 155))}"><link rel="canonical" href="${esc(canonical)}">${altTags(type, id)}<meta property="og:type" content="${structuredType === 'Article' ? 'article' : 'website'}"><meta property="og:title" content="${esc(title)} | El Nisioeto"><meta property="og:description" content="${esc(description.slice(0, 155))}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:locale" content="${lang === 'it' ? 'it_IT' : 'en_GB'}"><meta property="og:image" content="${origin}/og-image.png"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="${base}favicon.svg"><script type="application/ld+json">${JSON.stringify(structured).replace(/</g, '\\u003c')}</script><style>body{margin:0;background:#f4f0e5;color:#233b32;font:18px/1.65 Georgia,serif}main{max-width:48rem;margin:auto;padding:2rem 1.5rem 5rem}a{color:#70402d;text-underline-offset:.2em}a:focus-visible{outline:2px solid currentColor;outline-offset:3px}h1{font-size:clamp(2rem,7vw,4rem);line-height:1.05}img{max-width:100%;height:auto}nav{display:flex;flex-wrap:wrap;gap:1rem}li{margin:.5rem 0}</style></head><body><main><nav aria-label="${esc(l.home)}">${link(route(lang), 'El Nisioeto')} ${link(`${route(lang)}?view=map`, l.map)} ${link(route(lang, 'tipologie'), l.kinds)} ${link(route(lang, 'sestieri'), l.districts)} ${link(route(lang === 'it' ? 'en' : 'it', type, id), l.language)}</nav>${body}</main></body></html>`;
  const dir = `dist/${decodeURIComponent(url.slice(base.length))}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}index.html`, html);
}
for (const lang of ['it', 'en']) {
  const { episodes, kinds } = data[lang];
  const l = labels[lang];
  const districts = [...new Set(episodes.map(e => e.sestiere).filter(Boolean))].sort();
  const districtSlug = name => name.toLowerCase().replace(/\s+/g, '-');
  urls.push(route(lang));
  for (const e of episodes) {
    const related = matchKindsInName(e.nisioletoName, kinds);
    page(lang, 'episodi', e.id, e.nisioletoName, e.description || e.nisioletoName, `<article><h1>${esc(e.nisioletoName)}</h1><p>${esc(e.episodeTitle)}</p><p>${esc(e.description)}</p>${e.sestiere ? `<p>${esc(l.district)}: ${link(route(lang, 'sestieri', districtSlug(e.sestiere)), e.sestiere)}</p>` : ''}<p>${link(`${route(lang)}?view=map&episode=${encodeURIComponent(e.id)}`, l.onMap)} · ${link(e.instagramUrl, l.watch)}</p>${related.length ? `<h2>${esc(l.kinds)}</h2>${list(related.map(k => [route(lang, 'tipologie', k.id), k.name]))}` : ''}</article>`, 'Article');
  }
  for (const k of kinds) {
    const related = episodes.filter(e => matchKindsInName(e.nisioletoName, [k]).length);
    page(lang, 'tipologie', k.id, k.name, k.description, `<article><h1>${esc(k.name)}</h1><img src="${esc(`${base}images/kinds/${k.image}`)}" alt="${esc(k.name)}"><p>${esc(k.description)}</p><p>${link(k.link, l.watch)}</p><h2>${esc(l.related)}</h2>${list(related.map(e => [route(lang, 'episodi', e.id), e.nisioletoName]))}</article>`, 'Article');
  }
  for (const district of districts) {
    const related = episodes.filter(e => e.sestiere === district);
    page(lang, 'sestieri', districtSlug(district), district, `${l.episodes}: ${district}, Venezia.`, `<h1>${esc(district)}</h1><h2>${esc(l.episodes)}</h2>${list(related.map(e => [route(lang, 'episodi', e.id), e.nisioletoName]))}`);
  }
  page(lang, 'episodi', '', l.episodes, l.siteDescription, `<h1>${esc(l.episodes)}</h1>${list(episodes.map(e => [route(lang, 'episodi', e.id), e.nisioletoName]))}`);
  page(lang, 'tipologie', '', l.kinds, l.siteDescription, `<h1>${esc(l.kinds)}</h1>${list(kinds.map(k => [route(lang, 'tipologie', k.id), k.name]))}`);
  page(lang, 'sestieri', '', l.districts, l.siteDescription, `<h1>${esc(l.districts)}</h1>${list(districts.map(d => [route(lang, 'sestieri', districtSlug(d)), d]))}`);
}
const homePath = 'dist/index.html';
let home = readFileSync(homePath, 'utf8');
home = home.replace('</head>', `${altTags()}<script type="application/ld+json">${JSON.stringify({ '@context':'https://schema.org', '@type':'WebSite', name:'El Nisioeto', url:origin, inLanguage:['it','en'] })}</script></head>`);
const en = JSON.parse(readFileSync('src/locales/en.json', 'utf8'));
let englishHome = home.replace('<html lang="it">', '<html lang="en">')
  .replace('<title>El Nisioeto — La toponomastica di Venezia</title>', '<title>El Nisioeto — Discover Venetian place names</title>')
  .replace('content="El Nisioeto — La toponomastica di Venezia"', 'content="El Nisioeto — Discover Venetian place names"')
  .replaceAll('https://www.elnisioeto.it/', 'https://www.elnisioeto.it/en/')
  .replace('https://www.elnisioeto.it/en/og-image.png', 'https://www.elnisioeto.it/og-image.png')
  .replace('content="it_IT"', 'content="en_GB"')
  .replaceAll('Scopri Venezia attraverso i suoi nisioeti: una mappa interattiva delle storie e dei nomi raccontati da @elnisioeto.', labels.en.siteDescription);
// Alternates must point to the same pair on both homepages.
englishHome = englishHome.replace(altTags().replaceAll('https://www.elnisioeto.it/', 'https://www.elnisioeto.it/en/'), altTags());
for (const [key, value] of Object.entries(en)) {
  const safe = esc(value);
  englishHome = englishHome.replace(new RegExp(`(<[^>]+data-i18n="${key}"[^>]*>)[^<]*(</[^>]+>)`), `$1${safe}$2`);
  if (key.startsWith('intro')) englishHome = englishHome.replace(new RegExp(`(<span data-i18n-html="${key}">)[\\s\\S]*?(</span>)`), () => `<span data-i18n-html="${key}">${value}</span>`);
}
const fallbackNav = lang => `<noscript><nav>${link(route(lang, 'episodi'), labels[lang].episodes)} · ${link(route(lang, 'tipologie'), labels[lang].kinds)} · ${link(route(lang, 'sestieri'), labels[lang].districts)}</nav></noscript>`;
home = home.replace('</body>', `${fallbackNav('it')}</body>`);
englishHome = englishHome.replace('</body>', `${fallbackNav('en')}</body>`);
writeFileSync(homePath, home);
mkdirSync('dist/en', { recursive:true });
writeFileSync('dist/en/index.html', englishHome);
writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url => `<url><loc>${esc(absolute(url))}</loc></url>`).join('')}</urlset>\n`);
writeFileSync('dist/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${origin}${base}sitemap.xml\n`);
console.log(`Generate pagine in italiano e inglese per ${data.it.episodes.length} episodi e ${data.it.kinds.length} tipologie.`);
