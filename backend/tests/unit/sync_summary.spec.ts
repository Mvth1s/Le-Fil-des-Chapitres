import { test } from '@japa/runner'
import type { SyncReport } from '#services/catalogue_sync'
import { syncSummary } from '#services/sync_summary'

const report = (values: Partial<SyncReport> = {}): SyncReport => ({
  total: 284,
  checked: 172,
  completed: 0,
  newChapters: 0,
  failed: 0,
  changes: [],
  unlinked: [],
  errors: [],
  ...values,
})

test.group('Bilan du releve pour Discord', () => {
  test('chiffres, fiches modifiees et erreurs', ({ assert }) => {
    const summary = syncSummary(
      report({
        failed: 1,
        changes: [
          { id: 'a', title: 'Yuanlong', completed: false, fr: { from: 163, to: 165 }, en: null },
          {
            id: 'b',
            title: 'Titre *fort*',
            completed: true,
            fr: { from: null, to: 3 },
            en: { from: 1, to: 2 },
            status: 'finished',
            titles: 4,
            linked: true,
          },
        ],
        unlinked: [{ title: 'Seul', reason: 'aucun titre identique' }],
        errors: [{ title: 'Panne', message: 'echec (HTTP 500)' }],
      }),
      485_000
    )
    assert.equal(
      summary,
      [
        '```',
        'Catalogue        284 fiches',
        'Lues             172',
        'Modifiées        2',
        'Sans changement  170',
        'Sans source      1',
        'En erreur        1',
        'Durée            8 min 5 s',
        '```',
        '**Fiches modifiées (2)**',
        '- Yuanlong : FR 163 -> 165',
        '- Titre \\*fort\\* : FR 3, EN 1 -> 2, série terminée, 4 titres, source trouvée, fiche complétée',
        '**À relier à la main (1)**',
        '- Seul : aucun titre identique',
        '**Erreurs (1)**',
        '- Panne : echec \\(HTTP 500\\)',
      ].join('\n')
    )
  })

  test('sans changement ni erreur', ({ assert }) => {
    const summary = syncSummary(report(), 12_000)
    assert.include(summary, '**Fiches modifiées (0)**\nAucune')
    // Ligne exacte lue par update-catalogue.yml pour choisir la couleur.
    assert.include(summary.split('\n'), '**Erreurs (0)**')
  })

  test('reste sous la limite de Discord et compte ce qui est coupe', ({ assert }) => {
    const changes = Array.from({ length: 200 }, (_, index) => ({
      id: String(index),
      title: `Un titre assez long pour remplir la ligne ${index}`,
      completed: false,
      fr: { from: 1, to: 2 },
      en: null,
    }))
    const errors = Array.from({ length: 50 }, () => ({ title: 'x'.repeat(200), message: 'echec' }))
    const unlinked = Array.from({ length: 50 }, () => ({
      title: 'x'.repeat(200),
      reason: 'aucun titre identique',
    }))
    const summary = syncSummary(report({ checked: 200, changes, errors, unlinked }), 1000)
    assert.isBelow(summary.length, 4000)
    assert.match(summary, /- et \d+ de plus, dans le journal\n\*\*À relier à la main \(50\)\*\*/)
    assert.include(summary, '- et 40 de plus, dans le journal')
  })
})
