import { describe, expect, it } from 'vitest'
import { TAG_COLORS } from '~/types/tag'
import { TAG_COLOR_OPTIONS, sortTagsByName, validateTag } from '~/utils/tags'

describe('TAG_COLOR_OPTIONS', () => {
  it('propose les cinq couleurs de la charte, chacune avec un libelle', () => {
    expect(TAG_COLOR_OPTIONS.map((option) => option.value)).toEqual([...TAG_COLORS])
    for (const option of TAG_COLOR_OPTIONS) expect(option.label).not.toBe('')
  })
})

describe('sortTagsByName', () => {
  it('trie sans tenir compte de la casse ni des accents, sans modifier l entree', () => {
    const tags = [{ name: 'zen' }, { name: 'Élan' }, { name: 'abc' }]
    expect(sortTagsByName(tags).map((tag) => tag.name)).toEqual(['abc', 'Élan', 'zen'])
    expect(tags.map((tag) => tag.name)).toEqual(['zen', 'Élan', 'abc'])
  })
})

describe('validateTag', () => {
  it('accepte un nom et une couleur valides', () => {
    expect(validateTag({ name: 'Relecture', color: 'rose' })).toEqual({})
  })

  it('refuse un nom vide ou blanc', () => {
    expect(Object.keys(validateTag({ name: '   ', color: 'rose' }))).toEqual(['name'])
  })

  it('refuse plus de 40 caracteres apres trim, accepte 40', () => {
    expect(validateTag({ name: `  ${'a'.repeat(40)}  `, color: 'blue' })).toEqual({})
    expect(Object.keys(validateTag({ name: 'a'.repeat(41), color: 'blue' }))).toEqual(['name'])
  })

  it('refuse un doublon sans tenir compte de la casse', () => {
    const errors = validateTag({ name: ' relecture ', color: 'blue' }, ['Relecture'])
    expect(errors.name).toBe('Tu as déjà un tag avec ce nom.')
  })

  it('refuse une couleur hors charte', () => {
    const errors = validateTag({ name: 'X', color: '#ff0000' as never })
    expect(Object.keys(errors)).toEqual(['color'])
  })
})
