import { test } from '@japa/runner'
import { tagNameTakenErrors, uniqueViolationErrors } from '#services/unique_violation'

test.group('uniqueViolationErrors', () => {
  test('traduit 23505 en erreur Vine sur le champ de la contrainte', ({ assert }) => {
    assert.deepEqual(
      uniqueViolationErrors({ code: '23505', constraint: 'webtoons_title_active_unique' }),
      {
        errors: [
          {
            message: 'Ce titre est déjà dans le catalogue.',
            rule: 'database.unique',
            field: 'title',
          },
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

test.group('tagNameTakenErrors', () => {
  test('traduit la violation de l index des tags en 422 sur name', ({ assert }) => {
    assert.deepEqual(
      tagNameTakenErrors({ code: '23505', constraint: 'tags_user_id_lower_name_unique' }),
      {
        errors: [
          { message: 'Tu as déjà un tag avec ce nom.', rule: 'database.unique', field: 'name' },
        ],
      }
    )
  })

  test('renvoie null pour une autre contrainte ou une autre erreur', ({ assert }) => {
    assert.isNull(tagNameTakenErrors({ code: '23505', constraint: 'webtoons_title_active_unique' }))
    assert.isNull(tagNameTakenErrors({ code: '23503' }))
    assert.isNull(tagNameTakenErrors(new Error('boom')))
    assert.isNull(tagNameTakenErrors(undefined))
  })
})
