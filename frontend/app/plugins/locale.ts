import { appendResponseHeader } from 'h3'

/**
 * Langue de la page (utils/i18n.ts), avant tout rendu : cookie, sinon
 * Accept-Language. Transmise au navigateur dans le payload, donc identique a
 * l'hydratation. Les traductions ne sont chargees qu'en anglais.
 */
export default defineNuxtPlugin({
  name: 'locale',
  enforce: 'pre',
  async setup() {
    const chosen = useCookie(LOCALE_COOKIE, { readonly: true })
    const locale = useState<Locale>('locale', () =>
      resolveLocale(chosen.value, useRequestHeaders(['accept-language'])['accept-language'])
    ).value
    if (import.meta.client) setClientLocale(locale)
    if (import.meta.server) {
      const event = useRequestEvent()
      if (event) appendResponseHeader(event, 'Vary', 'Accept-Language, Cookie')
    }
    if (locale === 'en') setDictionary((await import('~/locales/en')).default)
    return { provide: { locale } }
  },
})
