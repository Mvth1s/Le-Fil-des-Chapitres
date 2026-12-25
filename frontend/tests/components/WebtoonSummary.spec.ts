import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import WebtoonSummary from '~/components/WebtoonSummary.vue'
import { siteHost, sourceIdFrom } from '~/utils/webtoon-details'
import { isPublicPage } from '~/utils/auth'

const mountSummary = (webtoon: Record<string, string | boolean | null>) =>
  mount(WebtoonSummary, { props: { webtoon: { coverUrl: null, ...webtoon } } })

describe('WebtoonSummary', () => {
  it('francais par defaut, anglais au choix', async () => {
    const wrapper = mountSummary({ descriptionFr: 'Bonjour', descriptionEn: 'Hello' })
    expect(wrapper.get('.summary__text').text()).toBe('Bonjour')
    expect(wrapper.get('.summary__text').attributes('lang')).toBe('fr')
    await wrapper.findAll('button')[1]!.trigger('click')
    expect(wrapper.get('.summary__text').text()).toBe('Hello')
    expect(wrapper.findAll('button')[1]!.attributes('aria-pressed')).toBe('true')
  })

  it("anglais seul : pas de choix, mention claire", () => {
    const wrapper = mountSummary({ descriptionEn: 'Hello', mangaupdatesId: 'abc1234' })
    expect(wrapper.findAll('button')).toHaveLength(0)
    expect(wrapper.text()).toContain('En anglais seulement')
    expect(wrapper.get('a').attributes('href')).toBe(
      'https://www.mangaupdates.com/series/abc1234'
    )
  })

  it('resume redige pour le site : signale, en francais seulement', async () => {
    const wrapper = mountSummary({
      descriptionFr: 'Bonjour',
      descriptionFrBySite: true,
      descriptionEn: 'Hello',
    })
    expect(wrapper.text()).toContain('Résumé rédigé pour ce site')
    await wrapper.findAll('button')[1]!.trigger('click')
    expect(wrapper.text()).not.toContain('Résumé rédigé pour ce site')
  })

  it('rien a afficher sans resume ni source', () => {
    expect(mountSummary({}).find('section').exists()).toBe(false)
  })
})

describe('sources et sites', () => {
  it("identifiant tire d'une adresse", () => {
    const id = '11111111-2222-4333-8444-555555555555'
    expect(sourceIdFrom('mangaupdates', ' https://www.mangaupdates.com/series/ABC1234/x ')).toBe(
      'abc1234'
    )
    expect(sourceIdFrom('mangadex', `https://mangadex.org/title/${id}/titre`)).toBe(id)
    expect(sourceIdFrom('mangadex', 'https://www.mangaupdates.com/series/abc1234')).toBeNull()
  })

  it('domaine seul, meme avec une adresse complete', () => {
    expect(siteHost('https://Exemple.com/manga/')).toBe('exemple.com')
    expect(siteHost(' Exemple.com ')).toBe('exemple.com')
  })

  it('credite le site de la couverture', () => {
    expect(coverSource('https://cdn.mangaupdates.com/image/i1.jpg')).toBe('MangaUpdates')
    expect(coverSource('https://uploads.mangadex.org/covers/a.jpg')).toBe('MangaDex')
    expect(coverSource('https://images.example.com/a.jpg')).toBe('images.example.com')
    expect(coverSource('/api/covers/a.webp')).toBeNull()
    expect(coverSource(null)).toBeNull()
  })

  it('bouton Lire : le lien personnel passe avant les liens officiels', () => {
    const webtoon = { links: [{ url: 'https://tapas.io/a', language: 'en' as const }] }
    expect(readingLink(webtoon, 'https://moi.test/a')?.url).toBe('https://moi.test/a')
    expect(readingLink(webtoon, null)?.url).toBe('https://tapas.io/a')
    expect(readingLink({ links: [] })).toBeNull()
  })

  it('la page des sites demande une session', () => {
    expect(isPublicPage('/liste/sites')).toBe(false)
    expect(isPublicPage('/catalogue/webtoon-1')).toBe(true)
  })
})
