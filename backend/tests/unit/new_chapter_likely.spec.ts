import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { isNewChapterLikely, type NewChapterLikelyInput } from '#services/new_chapter_likely'

// Reperes : decembre 2026. Le 1er est un mardi, le lundi 7 est le premier
// lundi du mois, le mercredi 16 sert de "maintenant" par defaut.
const paris = (iso: string) => DateTime.fromISO(iso, { zone: 'Europe/Paris' })
const NOW = paris('2026-12-16T12:00')

// Lecteur a jour d'une serie hebdomadaire parue le mardi (1).
function input(overrides: Partial<NewChapterLikelyInput> = {}): NewChapterLikelyInput {
  return {
    status: 'reading',
    chaptersRead: 10,
    chaptersTotal: 10,
    publicationStatus: 'ongoing',
    releaseDay: 1,
    releaseFrequency: 'weekly',
    lastProgressAt: paris('2026-12-14T20:00'),
    ...overrides,
  }
}

test.group('isNewChapterLikely - hebdomadaire', () => {
  test('vrai si le jour de parution est passe depuis la derniere progression', ({ assert }) => {
    assert.isTrue(isNewChapterLikely(input(), NOW))
  })

  test('faux si la progression date du jour de parution lui-meme', ({ assert }) => {
    assert.isFalse(isNewChapterLikely(input({ lastProgressAt: paris('2026-12-15T09:00') }), NOW))
  })

  test('vrai le jour de parution (aujourd hui compris)', ({ assert }) => {
    assert.isTrue(isNewChapterLikely(input({ releaseDay: 2 }), NOW))
  })

  test('faux si la progression date d aujourd hui', ({ assert }) => {
    assert.isFalse(
      isNewChapterLikely(input({ releaseDay: 2, lastProgressAt: paris('2026-12-16T08:00') }), NOW)
    )
  })

  test('vrai apres plusieurs semaines sans progression', ({ assert }) => {
    assert.isTrue(isNewChapterLikely(input({ lastProgressAt: paris('2026-11-01T10:00') }), NOW))
  })
})

test.group('isNewChapterLikely - bimensuel', () => {
  test('faux avant 14 jours, meme si un jour de parution est passe', ({ assert }) => {
    assert.isFalse(
      isNewChapterLikely(
        input({ releaseFrequency: 'biweekly', lastProgressAt: paris('2026-12-06T10:00') }),
        NOW
      )
    )
  })

  test('vrai a partir de 14 jours', ({ assert }) => {
    assert.isTrue(
      isNewChapterLikely(
        input({ releaseFrequency: 'biweekly', lastProgressAt: paris('2026-12-02T10:00') }),
        NOW
      )
    )
  })
})

test.group('isNewChapterLikely - mensuel', () => {
  // Parution le premier lundi du mois (0) : le 7 decembre 2026.
  const monthly = (lastProgressAt: DateTime) =>
    input({ releaseFrequency: 'monthly', releaseDay: 0, lastProgressAt })

  test('vrai si le premier lundi du mois est passe depuis la progression', ({ assert }) => {
    assert.isTrue(isNewChapterLikely(monthly(paris('2026-12-05T10:00')), NOW))
  })

  test('faux si la progression suit le premier lundi du mois', ({ assert }) => {
    assert.isFalse(isNewChapterLikely(monthly(paris('2026-12-08T10:00')), NOW))
  })

  test('faux en debut de mois, avant le premier lundi', ({ assert }) => {
    assert.isFalse(
      isNewChapterLikely(monthly(paris('2026-11-30T10:00')), paris('2026-12-03T12:00'))
    )
  })

  test('vrai sur plusieurs mois', ({ assert }) => {
    assert.isTrue(isNewChapterLikely(monthly(paris('2026-11-10T10:00')), NOW))
  })
})

test.group('isNewChapterLikely - conditions bloquantes', () => {
  const old = paris('2026-10-01T10:00')

  test('rythme irregulier ou inconnu : jamais', ({ assert }) => {
    assert.isFalse(
      isNewChapterLikely(input({ releaseFrequency: 'irregular', lastProgressAt: old }), NOW)
    )
    assert.isFalse(isNewChapterLikely(input({ releaseFrequency: null, lastProgressAt: old }), NOW))
    assert.isFalse(isNewChapterLikely(input({ releaseDay: null, lastProgressAt: old }), NOW))
  })

  test('serie en pause, terminee ou annulee : jamais', ({ assert }) => {
    for (const publicationStatus of ['hiatus', 'finished', 'cancelled'] as const) {
      assert.isFalse(isNewChapterLikely(input({ publicationStatus, lastProgressAt: old }), NOW))
    }
  })

  test('entree hors "reading" : jamais', ({ assert }) => {
    for (const status of ['plan_to_read', 'on_hold', 'dropped', 'completed'] as const) {
      assert.isFalse(isNewChapterLikely(input({ status, lastProgressAt: old }), NOW))
    }
  })

  test('lecteur pas a jour ou total inconnu : jamais', ({ assert }) => {
    assert.isFalse(isNewChapterLikely(input({ chaptersRead: 9, lastProgressAt: old }), NOW))
    assert.isFalse(isNewChapterLikely(input({ chaptersTotal: null, lastProgressAt: old }), NOW))
  })

  test('total de 0 : jamais, meme avec 0 chapitre lu', ({ assert }) => {
    assert.isFalse(
      isNewChapterLikely(input({ chaptersTotal: 0, chaptersRead: 0, lastProgressAt: old }), NOW)
    )
  })
})

test.group('isNewChapterLikely - fuseau de Paris', () => {
  // Parution le lundi (0).
  test('une progression lundi 0 h 30 a Paris (dimanche en UTC) compte pour lundi', ({ assert }) => {
    const lastProgressAt = DateTime.fromISO('2026-12-13T23:30Z')
    assert.isFalse(
      isNewChapterLikely(input({ releaseDay: 0, lastProgressAt }), paris('2026-12-15T12:00'))
    )
  })

  test('lundi 0 h 30 a Paris (dimanche en UTC) est deja le jour de parution', ({ assert }) => {
    const now = DateTime.fromISO('2026-12-13T23:30Z')
    assert.isTrue(
      isNewChapterLikely(input({ releaseDay: 0, lastProgressAt: paris('2026-12-12T12:00') }), now)
    )
  })
})
