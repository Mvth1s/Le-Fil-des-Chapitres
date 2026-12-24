import type { ImportConflict, ImportReport, ProgressSnapshot } from '~/types/user-data'
import { STATUS_LABELS } from '~/utils/status-labels'

// Import / export des donnees (roadmap etape 20). Fonctions pures, testees
// dans tests/utils/user-data.spec.ts ; la page est pages/liste/donnees.vue.

// Memes limites que le backend (bodyparser a 2 Mo, 2 000 entrees) : le
// fichier trop gros est refuse avant tout envoi.
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024
export const IMPORT_MAX_ENTRIES = 2000

export type ExportFormat = 'json' | 'csv'

export function exportUrl(apiBase: string, format: ExportFormat) {
  return `${apiBase}/user/export?format=${format}`
}

export type ParsedImportFile = { ok: true; data: unknown } | { ok: false; message: string }

/**
 * Lecture locale du fichier choisi : taille, JSON valide, objet. La
 * validation detaillee (version, champs) reste celle du backend.
 */
export async function readImportFile(file: File): Promise<ParsedImportFile> {
  if (file.size > IMPORT_MAX_BYTES) {
    return { ok: false, message: 'Ce fichier dépasse 2 Mo : il ne peut pas être importé.' }
  }
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    return {
      ok: false,
      message: "Ce fichier n'est pas un JSON valide. Choisis un export JSON du Fil des Chapitres.",
    }
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { ok: false, message: "Ce fichier n'est pas un export du Fil des Chapitres." }
  }
  return { ok: true, data }
}

/** Le bouton Appliquer n'est actif que si l'apercu ne contient aucune erreur. */
export function canApplyImport(report: ImportReport | null) {
  return !!report && report.errors.length === 0
}

function plural(count: number, singular: string, pluralForm: string) {
  return `${String(count)} ${count > 1 ? pluralForm : singular}`
}

/** Resume d'une ligne du rapport (apercu ou resultat). */
export function importSummary(report: ImportReport) {
  const { summary } = report
  const parts = [
    plural(summary.toCreate, 'titre ajouté', 'titres ajoutés'),
    plural(summary.toUpdate, 'titre mis à jour', 'titres mis à jour'),
    plural(summary.unchanged, 'titre inchangé', 'titres inchangés'),
  ]
  if (summary.tagsToCreate > 0) parts.push(plural(summary.tagsToCreate, 'tag créé', 'tags créés'))
  if (summary.webtoonsToRestore > 0) {
    parts.push(plural(summary.webtoonsToRestore, 'webtoon restauré', 'webtoons restaurés'))
  }
  return parts.join(', ')
}

function describeProgress(progress: ProgressSnapshot) {
  const status = STATUS_LABELS[progress.status]
  const rating = progress.rating === null ? '' : `, note ${String(progress.rating)}`
  return `${status}, ch. ${String(progress.chaptersRead)}${rating}`
}

/** Phrase expliquant la resolution d'un conflit. */
export function describeConflict(conflict: ImportConflict) {
  const kept = conflict.kept === 'imported' ? conflict.imported : conflict.existing
  const other = conflict.kept === 'imported' ? conflict.existing : conflict.imported
  const source = conflict.kept === 'imported' ? 'celle du fichier' : 'ta liste actuelle'
  return `Progression gardée : ${source} (${describeProgress(kept)}) plutôt que ${describeProgress(other)}.`
}

/** Libelle du devenir du webtoon dans le catalogue. */
export function webtoonResolutionLabel(item: { webtoon: string }) {
  if (item.webtoon === 'create') return 'ajouté au catalogue'
  if (item.webtoon === 'restore') return 'restauré depuis la corbeille'
  return ''
}

/**
 * Message d'echec lisible : fichier refuse par la validation (422 VineJS,
 * champ "entries.3.status"...), trop gros (413), donnees modifiees
 * pendant l'import (409) ou erreur generique.
 */
export function importFailureMessages(error: unknown): string[] {
  const { statusCode, data } = (error ?? {}) as {
    statusCode?: number
    data?: { errors?: Array<{ field?: string; message?: string }> }
  }
  if (statusCode === 413) return ['Ce fichier dépasse 2 Mo : il ne peut pas être importé.']
  const errors = data?.errors
  if (statusCode === 409 && errors?.[0]?.message) return [errors[0].message]
  if (statusCode === 422 && errors?.length && errors.every((item) => item.field)) {
    const lines = errors.slice(0, 10).map((item) => `${String(item.field)} : ${String(item.message)}`)
    if (errors.length > 10) lines.push(`... et ${String(errors.length - 10)} autres erreurs.`)
    return ["Ce fichier n'est pas un export valide (format JSON version 1) :", ...lines]
  }
  return ["L'import a échoué. Réessaie dans un instant."]
}
