import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import './styles.css';
import { social } from './social.js';
import { lang, t } from './i18n.js';
import { loadEpisodes, buildEpisodeGroupIndex, groupEpisodesByLocation } from './episodes.js';
import { loadKinds } from './kinds.js';
import { createSearch } from './search.js';
import { createEpisodePanel } from './components/episode-panel.js';
import { createMapHeader } from './components/header.js';
import { createKindsView } from './components/kinds-view.js';

const viewLanding = document.getElementById('view-landing');
const viewMap = document.getElementById('view-map');
const viewKinds = document.getElementById('view-kinds');
const btnExplore = document.getElementById('btn-explore');
const btnKinds = document.getElementById('btn-kinds');
const mapErrorBox = document.getElementById('map-error');
const btnRetry = document.getElementById('btn-retry');

document.documentElement.lang = lang;
const currentUrl = new URL(location.href);
currentUrl.pathname = `${import.meta.env.BASE_URL}${lang === 'en' ? 'en/' : ''}`;
currentUrl.searchParams.delete('lang');
history.replaceState({}, '', currentUrl);
document.title = t('siteTitle');
document.querySelector('meta[name="description"]').content = t('siteDescription');
document.querySelector('meta[property="og:title"]').content = t('siteTitle');
document.querySelector('meta[property="og:description"]').content = t('siteDescription');
document.querySelector('link[rel="canonical"]').href = `https://www.elnisioeto.it${currentUrl.pathname}`;
document.querySelector('meta[property="og:url"]').content = `https://www.elnisioeto.it${currentUrl.pathname}`;
document.querySelector('meta[property="og:locale"]').content = lang === 'en' ? 'en_GB' : 'it_IT';
const languagePicker = document.getElementById('language-picker');
const flags = {
  it: 'https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20Italy.svg',
  en: 'https://commons.wikimedia.org/wiki/Special:FilePath/Flag%20of%20the%20United%20Kingdom.svg',
};
document.getElementById('language-flag').src = flags[lang];
languagePicker.querySelectorAll('[data-language]').forEach((button) => {
  button.querySelector('img').src = flags[button.dataset.language];
  if (button.dataset.language === lang) button.setAttribute('aria-current', 'true');
  button.addEventListener('click', () => {
    try { localStorage.setItem('language', button.dataset.language); } catch { /* Storage can be unavailable. */ }
    const url = new URL(location.href);
    url.pathname = `${import.meta.env.BASE_URL}${button.dataset.language === 'en' ? 'en/' : ''}`;
    url.searchParams.delete('lang');
    location.href = url;
  });
});
document.addEventListener('click', (event) => {
  if (!languagePicker.contains(event.target)) languagePicker.open = false;
});
languagePicker.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && languagePicker.open) {
    languagePicker.open = false;
    languagePicker.querySelector('summary').focus();
  }
});
if (lang !== 'it') {
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
}
const textTargets = {
  '#sestiere-select option': 'allSestieri', '.map-title': 'episodes', '.kinds-title': 'kinds',
  '#kinds-empty': 'noKinds', '#map-error p': 'loadError', '#kinds-error p': 'kindError',
  '#btn-retry': 'retry', '#btn-retry-kinds': 'retry', 'label[for="search-input"]': 'searchLabel',
  'label[for="kinds-search-input"]': 'kindSearchLabel', '.sestiere-filter .visually-hidden': 'filter',
};
Object.entries(textTargets).forEach(([selector, key]) => { document.querySelector(selector).textContent = t(key); });
const attributes = [
  ['#search-input', 'placeholder', 'search'], ['#kinds-search-input', 'placeholder', 'kindSearch'],
  ['#btn-back', 'aria-label', 'back'], ['#btn-back-kinds', 'aria-label', 'back'],
  ['#view-landing', 'aria-label', 'viewLanding'], ['#view-map', 'aria-label', 'viewMap'],
  ['#view-kinds', 'aria-label', 'viewKinds'], ['#social-links', 'aria-label', 'socialLabel'],
  ['#map', 'aria-label', 'mapLabel'], ['#episode-panel', 'aria-label', 'episodePanel'],
  ['#panel-close', 'aria-label', 'closeEpisode'], ['#kinds-modal', 'aria-label', 'kindPanel'],
  ['#kinds-modal-close', 'aria-label', 'closeKind'],
];
attributes.forEach(([selector, attr, key]) => document.querySelector(selector).setAttribute(attr, t(key)));
const socialLinks = document.getElementById('social-links');
Object.entries(social).forEach(([name, url]) => {
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('aria-label', name);
  link.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><use href="#icon-${name.toLowerCase()}" /></svg>`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  socialLinks.appendChild(link);
});

let allEpisodes = [];
let allKinds = [];
let episodeGroupIndex = new Map();
let mapController = null;

const panel = createEpisodePanel({
  onClose: () => setEpisodeInUrl(null),
  onNavigate: (episode) => setEpisodeInUrl(episode),
  onOpenKind: (kind) => openKindDetail(kind),
});

const search = createSearch({
  onSelect: (episode) => selectEpisode(episode, { zoom: true }),
});

const header = createMapHeader({
  onSestiereChange: (sestiere) => applyFilter(sestiere),
  onBack: () => showView('landing'),
});

const kindsView = createKindsView({
  onBack: () => showView('landing'),
  onRetry: () => loadKindsData(),
  onChange: (kind) => {
    const url = new URL(location.href);
    if (kind) url.searchParams.set('kind', kind.id);
    else url.searchParams.delete('kind');
    history.replaceState({}, '', url);
  },
});

btnExplore.addEventListener('click', () => showView('map'));
btnKinds.addEventListener('click', () => showView('kinds'));

btnRetry.addEventListener('click', () => init());

async function showView(name) {
  const title = name === 'landing' ? t('siteTitle') : `${t(name === 'map' ? 'episodes' : 'kinds')} | El Nisioeto`;
  document.title = title;
  document.querySelector('meta[property="og:title"]').content = title;
  languagePicker.open = false;
  const target = name === 'landing' ? document.getElementById('app') : document.querySelector(`#view-${name} .map-header-side`);
  target.appendChild(languagePicker);
  viewLanding.hidden = name !== 'landing';
  viewMap.hidden = name !== 'map';
  viewKinds.hidden = name !== 'kinds';
  viewLanding.classList.toggle('is-active', name === 'landing');
  viewMap.classList.toggle('is-active', name === 'map');
  viewKinds.classList.toggle('is-active', name === 'kinds');

  if (name !== 'kinds') kindsView.close();

  if (name === 'map') {
    updateUrlView('map');
    // Il container deve essere visibile PRIMA di creare la mappa: Leaflet inizializzato
    // su un elemento display:none calcola una size 0x0 e ogni flyTo successivo genera
    // coordinate NaN. ensureMap() va quindi chiamato solo dopo aver tolto "hidden".
    try {
      const { createMap } = await import('./map.js');
      if (viewMap.hidden) return;
      ensureMap(createMap);
      requestAnimationFrame(() => mapController.map.invalidateSize());
    } catch (error) {
      console.error(error);
      mapErrorBox.hidden = false;
    }
  } else if (name === 'kinds') {
    updateUrlView('kinds');
  } else {
    updateUrlView(null);
  }
}

function ensureMap(createMap) {
  if (mapController) return;
  mapController = createMap({
    container: document.getElementById('map'),
    onMarkerClick: (group) => openGroup(group, 0),
    onResetView: () => header.resetFilter(),
  });
  mapController.setEpisodes(allEpisodes);
}

async function loadKindsData() {
  try {
    allKinds = await loadKinds(lang);
    kindsView.render(allKinds);
    panel.setKinds(allKinds);
  } catch (err) {
    console.error(err);
    kindsView.showError();
  }
}

function openKindDetail(kind) {
  panel.close({ restoreFocus: false });
  showView('kinds');
  kindsView.openKindById(kind.id);
}

function updateUrlView(view) {
  const url = new URL(window.location.href);
  if (view) url.searchParams.set('view', view);
  else url.searchParams.delete('view');
  window.history.replaceState({}, '', url);
}

function applyFilter(sestiere) {
  const filtered = sestiere ? allEpisodes.filter((e) => e.sestiere === sestiere) : allEpisodes;
  mapController.setEpisodes(filtered);
  search.setEpisodes(filtered);
  header.setFilteredCount(groupEpisodesByLocation(filtered).length);
}

function openGroup(group, startIndex = 0) {
  panel.open(group, startIndex);
  setEpisodeInUrl(group[startIndex]);
}

function selectEpisode(episode, { zoom = false } = {}) {
  if (zoom) mapController.focusEpisode(episode);
  const group = episodeGroupIndex.get(episode.id) || [episode];
  openGroup(group, group.indexOf(episode));
}

function setEpisodeInUrl(episode) {
  document.title = episode ? `${episode.nisioletoName} | El Nisioeto` : `${t('episodes')} | El Nisioeto`;
  document.querySelector('meta[property="og:title"]').content = document.title;
  const url = new URL(window.location.href);
  if (episode) url.searchParams.set('episode', episode.id);
  else url.searchParams.delete('episode');
  window.history.replaceState({}, '', url);
}

function openEpisodeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const episodeId = params.get('episode');
  if (!episodeId) return;
  const episode = allEpisodes.find((e) => String(e.id) === episodeId);
  if (episode) selectEpisode(episode, { zoom: true });
}

async function init() {
  mapErrorBox.hidden = true;

  try {
    allEpisodes = await loadEpisodes(lang);
  } catch (err) {
    console.error(err);
    mapErrorBox.hidden = false;
    return;
  }

  // "Nisioeti raccontati": luoghi distinti, non episodi — se due video raccontano lo
  // stesso luogo (stesse coordinate) contano come un solo nisioeto.
  if (mapController) mapController.setEpisodes(allEpisodes);
  header.setCount(groupEpisodesByLocation(allEpisodes).length);
  header.setSestieri(allEpisodes);
  search.setEpisodes(allEpisodes);
  episodeGroupIndex = buildEpisodeGroupIndex(allEpisodes);

  await loadKindsData();

  const params = new URLSearchParams(window.location.search);
  if (params.get('view') === 'map' || params.get('episode')) {
    await showView('map');
  } else if (params.get('view') === 'kinds' || params.get('kind')) {
    showView('kinds');
    if (params.get('kind')) kindsView.openKindById(params.get('kind'));
  }
  if (mapController && !viewMap.hidden) openEpisodeFromUrl();
}

init();
