// One instance per UI bundle or sandboxed figure. Never change global
// language for a server-side request. Use explicit per-turn codes there.
// Add one region entry and a UI dictionary to extend the client. Optional
// figure strings are keyed by their English source and fall back individually.
export const languages = {
  zh: { tag: 'zh-CN', region: 'zh-CN' },
  en: { tag: 'en', region: 'en-US' },
}
export const resolveLanguage = (value) => {
  const primary = String(value).toLowerCase().split(/[-_]/)[0]
  return Object.hasOwn(languages, primary) ? primary : 'en'
}
let language = 'zh'
let content
export function setLanguage(value, chart) {
  language = resolveLanguage(value)
  content = Object.hasOwn(languages, chart) ? chart : undefined
}
export function languageId() {
  return language
}
export function languageTag() {
  return languages[language].tag
}
export function region() {
  return languages[language].region
}
function resolveText(id, zh, en) {
  if (id === 'zh') return zh
  const strings = languages[id]?.strings
  return strings && Object.hasOwn(strings, en) ? strings[en] : en
}
export function local(zh, en) {
  return resolveText(language, zh, en)
}
export function narrative(zh, en) {
  return resolveText(content ?? language, zh, en)
}
