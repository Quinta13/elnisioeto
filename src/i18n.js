import it from './locales/it.json';
import en from './locales/en.json';

const languages = { it, en };
const requested = new URLSearchParams(location.search).get('lang');
let saved;
try { saved = localStorage.getItem('language'); } catch { /* Storage can be unavailable. */ }
const englishPage = location.pathname === `${import.meta.env.BASE_URL}en/`;
export const lang = Object.hasOwn(languages, requested) ? requested : (englishPage ? 'en' : (Object.hasOwn(languages, saved) ? saved : 'it'));
export const t = (key) => languages[lang][key] || it[key] || key;
