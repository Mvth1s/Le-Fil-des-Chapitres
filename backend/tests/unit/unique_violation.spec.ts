import { test } from '@japa/runner'
import { uniqueViolationErrors } from '#services/unique_violation'

test.group('uniqueViolationErrors', () => {
  test('traduit 23505 en erreur Vine sur le champ de la contrainte', ({ assert }) => {
    assert.deepEqual(
      uniqueViolationErrors({ code: '23505', constraint: 'webtoons_title_unique' }),
      {
        errors: [
          { message: 'The title has already been taken', rule: 'database.unique', field: 'title' },
        ],
      }
    )
    assert.equal(
      uniqueViolationErrors({
        code: '23505',
        constraint: 'webtoon_titles_webtoon_id_normalized_title_unique',
      })?.errors[0].field,
      'alternativeTitles'
    )
  })

  test('renvoie null pour une autre erreur', ({ assert }) => {
    assert.isNull(uniqueViolationErrors({ code: '23503' }))
    assert.isNull(uniqueViolationErrors(new Error('boom')))
    assert.isNull(uniqueViolationErrors(undefined))
  })
})
