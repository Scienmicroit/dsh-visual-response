import { useSyncExternalStore } from 'react'
import { languageId, setLanguage } from '../locale/language.js'
import { dictionaries, messagesFor, en } from './messages.js'

const namespace = 'dsh-visual-response'
const listeners = new Set()
let translate

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useLanguage() {
  return useSyncExternalStore(subscribe, languageId)
}

export function t(key) {
  return translate ? translate(key) : (messagesFor(languageId())[key] ?? en[key])
}

export function connectLocale(locale) {
  const unregister = locale?.register(namespace, dictionaries)
  translate = locale?.bind(namespace)
  const sync = () => {
    const previous = languageId()
    setLanguage(locale?.getSnapshot().active || document.documentElement.lang || 'zh')
    if (previous !== languageId()) for (const notify of listeners) notify()
  }
  sync()
  const unsubscribe = locale?.subscribe(sync)
  return () => {
    unsubscribe?.()
    unregister?.()
    translate = undefined
  }
}
