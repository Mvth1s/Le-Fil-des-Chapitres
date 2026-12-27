import { describe, expect, it } from 'vitest'
import { splitAlternativeTitles } from '~/utils/webtoon-details'
import type { AlternativeTitle, TitleLanguage } from '~/types/webtoon'

const title = (text: string, language: TitleLanguage): AlternativeTitle => ({
  id: text,
  webtoonId: 'w',
  title: text,
  language,
  createdAt: '',
  updatedAt: '',
})
const names = (titles: AlternativeTitle[]) => titles.map((entry) => entry.title)

describe('splitAlternativeTitles', () => {
  it('montre le français, l\'anglais et la langue d\'origine', () => {
    const { main, more } = splitAlternativeTitles({
      originCountry: 'KR',
      alternativeTitles: [
        title('Lecteur omniscient', 'fr'),
        title('ORV', 'en'),
        title('전지적 독자 시점', 'ko'),
        title('全知的な読者', 'ja'),
        title('Lector omnisciente', 'other'),
      ],
    })
    expect(names(main)).toEqual(['Lecteur omniscient', 'ORV', '전지적 독자 시점'])
    expect(names(more)).toEqual(['全知的な読者', 'Lector omnisciente'])
  })

  it('reconnaît un titre chinois à son écriture', () => {
    const { main, more } = splitAlternativeTitles({
      originCountry: 'CN',
      alternativeTitles: [title('元尊', 'other'), title('Yuan Zun', 'other')],
    })
    expect(names(main)).toEqual(['元尊'])
    expect(names(more)).toEqual(['Yuan Zun'])
  })

  it('montre les trois premiers quand aucun ne convient', () => {
    const { main, more } = splitAlternativeTitles({
      originCountry: null,
      alternativeTitles: ['a', 'b', 'c', 'd'].map((text) => title(text, 'other')),
    })
    expect(names(main)).toEqual(['a', 'b', 'c'])
    expect(names(more)).toEqual(['d'])
  })
})
