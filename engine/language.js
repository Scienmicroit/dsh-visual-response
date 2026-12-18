// Set before initializing renderer modules, including in offline exports.
// Older cards without an explicit content language retain the UI fallback.
import { setLanguage } from '../locale/language.js'
setLanguage(document.documentElement.lang, document.documentElement.dataset.contentLanguage)
