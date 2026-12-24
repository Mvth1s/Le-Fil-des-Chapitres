import { describe, expect, it } from 'vitest'
import type { ImportReport } from '~/types/user-data'
import {
  canApplyImport,
  describeConflict,
  exportUrl,
  IMPORT_MAX_BYTES,
  importFailureMessages,
  importSummary,
  readImportFile,
  webtoonResolutionLabel,
} from '~/utils/user-data'

function makeReport(overrides: Partial<ImportReport> = {}): ImportReport {
  return {
    mode: 'preview',
    applied: false,
    summary: {
      toCreate: 2,
      toUpdate: 1,
      unchanged: 0,
      conflicts: 0,
      errors: 0,
      webtoonsToCreate: 2,
      webtoonsToRestore: 0,
      tagsToCreate: 0,
    },
    toCreate: [],
    toUpdate: [],
    unchanged: [],
    conflicts: [],
    errors: [],
    tagsToCreate: [],
    ...overrides,
  }
}

function jsonFile(content: string, name = 'export.json') {
  return new File([content], name, { type: 'application/json' })
}

describe('user-data', () => {
  it('exportUrl construit le lien de telechargement', () => {
    expect(exportUrl('/api', 'csv')).toBe('/api/user/export?format=csv')
    expect(exportUrl('/api', 'json')).toBe('/api/user/export?format=json')
  })

  it('readImportFile accepte un objet JSON', async () => {
    const parsed = await readImportFile(jsonFile('{"version":1,"entries":[]}'))
    expect(parsed).toEqual({ ok: true, data: { version: 1, entries: [] } })
  })

  it('readImportFile refuse un JSON invalide, un tableau et un fichier trop gros', async () => {
    expect((await readImportFile(jsonFile('pas du json'))).ok).toBe(false)
    expect(await readImportFile(jsonFile('[]'))).toEqual({
      ok: false,
      message: "Ce fichier n'est pas un export du Fil des Chapitres.",
    })
    const big = jsonFile('{}')
    Object.defineProperty(big, 'size', { value: IMPORT_MAX_BYTES + 1 })
    expect(await readImportFile(big)).toEqual({
      ok: false,
      message: 'Ce fichier dépasse 2 Mo : il ne peut pas être importé.',
    })
  })

  it('canApplyImport : seulement un apercu sans erreur', () => {
    expect(canApplyImport(null)).toBe(false)
    expect(canApplyImport(makeReport())).toBe(true)
    expect(
      canApplyImport(makeReport({ errors: [{ index: 0, title: 'X', message: 'Erreur' }] }))
    ).toBe(false)
  })

  it('importSummary accorde les nombres et ajoute tags et restaurations', () => {
    expect(importSummary(makeReport())).toBe(
      '2 titres ajoutés, 1 titre mis à jour, 0 titre inchangé'
    )
    const report = makeReport()
    report.summary.tagsToCreate = 1
    report.summary.webtoonsToRestore = 2
    expect(importSummary(report)).toBe(
      '2 titres ajoutés, 1 titre mis à jour, 0 titre inchangé, 1 tag créé, 2 webtoons restaurés'
    )
  })

  it('describeConflict explique quelle progression est gardee', () => {
    expect(
      describeConflict({
        index: 0,
        title: 'Solo',
        kept: 'imported',
        existing: { status: 'reading', chaptersRead: 10, rating: null },
        imported: { status: 'completed', chaptersRead: 20, rating: 9 },
      })
    ).toBe(
      'Progression gardée : celle du fichier (Terminé, ch. 20, note 9) plutôt que En cours, ch. 10.'
    )
  })

  it('webtoonResolutionLabel', () => {
    expect(webtoonResolutionLabel({ webtoon: 'create' })).toBe('ajouté au catalogue')
    expect(webtoonResolutionLabel({ webtoon: 'restore' })).toBe('restauré depuis la corbeille')
    expect(webtoonResolutionLabel({ webtoon: 'existing' })).toBe('')
  })

  it('importFailureMessages : 413, 422 de validation, 409 et erreur generique', () => {
    expect(importFailureMessages({ statusCode: 413 })).toEqual([
      'Ce fichier dépasse 2 Mo : il ne peut pas être importé.',
    ])
    expect(
      importFailureMessages({
        statusCode: 422,
        data: { errors: [{ field: 'version', message: 'The version field must be 1' }] },
      })
    ).toEqual([
      "Ce fichier n'est pas un export valide (format JSON version 1) :",
      'version : The version field must be 1',
    ])
    expect(
      importFailureMessages({ statusCode: 409, data: { errors: [{ message: 'Relance.' }] } })
    ).toEqual(['Relance.'])
    expect(importFailureMessages(new Error('reseau'))).toEqual([
      "L'import a échoué. Réessaie dans un instant.",
    ])
  })

  it('importFailureMessages tronque au-dela de 10 erreurs', () => {
    const errors = Array.from({ length: 12 }, (_, i) => ({ field: `entries.${String(i)}`, message: 'x' }))
    const lines = importFailureMessages({ statusCode: 422, data: { errors } })
    expect(lines).toHaveLength(12)
    expect(lines.at(-1)).toBe('... et 2 autres erreurs.')
  })
})
