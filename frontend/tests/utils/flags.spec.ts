import { existsSync } from 'node:fs'
import { expect, it } from 'vitest'
import { ORIGIN_COUNTRIES } from '~/types/webtoon'

it('chaque pays a son drapeau', () => {
  const missing = ORIGIN_COUNTRIES.filter((c) => !existsSync(`public/flags/${c.toLowerCase()}.svg`))
  expect(missing).toEqual([])
})
