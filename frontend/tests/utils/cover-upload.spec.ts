import { describe, expect, it } from 'vitest'
import { ADMIN_ONLY_MESSAGE } from '~/utils/auth'
import {
  COVER_MAX_BYTES,
  coverFileError,
  coverUploadErrorMessage,
  isLocalCoverUrl,
} from '~/utils/cover-upload'

describe('isLocalCoverUrl', () => {
  it('reconnait exactement /api/covers/<uuid>.webp', () => {
    expect(isLocalCoverUrl('/api/covers/0b6f2a52-1c1e-4f53-9d55-5b1c7a8e2f10.webp')).toBe(true)
  })

  it.each([
    null,
    undefined,
    '',
    'https://exemple.test/c.webp',
    '/api/covers/abc.webp',
    '/api/covers/0b6f2a52-1c1e-4f53-9d55-5b1c7a8e2f10.png',
    '/api/covers/../0b6f2a52-1c1e-4f53-9d55-5b1c7a8e2f10.webp',
  ])('refuse %s', (value) => {
    expect(isLocalCoverUrl(value)).toBe(false)
  })
})

describe('coverFileError', () => {
  it('accepte une image de 4 Mo pile', () => {
    expect(coverFileError({ size: COVER_MAX_BYTES, type: 'image/jpeg' })).toBeNull()
  })

  it('accepte un type vide (le serveur tranche)', () => {
    expect(coverFileError({ size: 100, type: '' })).toBeNull()
  })

  it('refuse au-dela de 4 Mo', () => {
    expect(coverFileError({ size: COVER_MAX_BYTES + 1, type: 'image/png' })).toContain('4 Mo')
  })

  it('refuse un type non image et un fichier vide', () => {
    expect(coverFileError({ size: 10, type: 'application/pdf' })).toContain("n'est pas une image")
    expect(coverFileError({ size: 0, type: 'image/png' })).toContain('vide')
  })
})

describe('coverUploadErrorMessage', () => {
  it.each([
    [413, '4 Mo'],
    [422, "n'est pas une image valide"],
    [404, "n'existe plus"],
    [500, 'Réessaie plus tard'],
    [undefined, 'Réessaie plus tard'],
  ])('statut %s', (statusCode, expected) => {
    expect(coverUploadErrorMessage({ statusCode })).toContain(expected)
  })
})

describe('coverUploadErrorMessage : refus de l administrateur (roadmap etape 25)', () => {
  it('403 : action reservee', () => {
    expect(coverUploadErrorMessage({ statusCode: 403 })).toBe(ADMIN_ONLY_MESSAGE)
  })
})
