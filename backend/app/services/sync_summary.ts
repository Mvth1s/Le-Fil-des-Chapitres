import type { ChapterChange, SyncReport } from '#services/catalogue_sync'

/*
| Bilan d'un releve du catalogue, envoye sur Discord par
| .github/workflows/update-catalogue.yml. Markdown de Discord : les chiffres
| dans un bloc a chasse fixe, puis les fiches modifiees et les erreurs.
*/

/** Limite de Discord : 4096 caracteres par message. Marge pour l'envoi. */
const MAX_LENGTH = 3900
const MAX_ERRORS = 10

/** Un titre ne doit pas etre lu comme du Markdown. */
export const escapeMarkdown = (text: string) =>
  text.slice(0, 90).replace(/[\\*_~`|>#[\]()]/g, '\\$&')

function duration(ms: number) {
  const seconds = Math.round(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  return minutes === 0 ? `${seconds} s` : `${minutes} min ${seconds % 60} s`
}

function chapters(language: string, change: ChapterChange) {
  if (!change) return []
  return [
    change.from === null
      ? `${language} ${change.to}`
      : `${language} ${change.from} -> ${change.to}`,
  ]
}

function changeLine({ title, completed, fr, en }: SyncReport['changes'][number]) {
  const details = [
    ...chapters('FR', fr),
    ...chapters('EN', en),
    ...(completed ? ['fiche complétée'] : []),
  ]
  return `- ${escapeMarkdown(title)} : ${details.join(', ')}`
}

export function syncSummary(report: SyncReport, elapsedMs: number): string {
  const numbers: [string, number | string][] = [
    ['Catalogue', `${report.total} fiches`],
    ['Lues', report.checked],
    ['Modifiées', report.changes.length],
    ['Sans changement', report.checked - report.changes.length],
    // Terminees relues il y a moins de 30 jours, ou sans source connue.
    ['Non relues', report.total - report.checked - report.failed],
    ['En erreur', report.errors.length],
    ['Durée', duration(elapsedMs)],
  ]
  const table = numbers.map(([label, value]) => `${label.padEnd(17)}${value}`).join('\n')

  // Les erreurs d'abord dans le budget : elles demandent une action.
  const errors = report.errors
    .slice(0, MAX_ERRORS)
    .map(({ title, message }) => `- ${escapeMarkdown(title)} : ${escapeMarkdown(message)}`)
  const hiddenErrors = report.errors.length - errors.length
  if (hiddenErrors > 0) errors.push(`- et ${hiddenErrors} de plus, dans le journal`)

  const head = `\`\`\`\n${table}\n\`\`\``
  const tail = `**Erreurs (${report.errors.length})**\n${errors.join('\n') || 'Aucune'}`
  const title = `**Fiches modifiées (${report.changes.length})**`

  const lines: string[] = []
  let left = MAX_LENGTH - head.length - tail.length - title.length - 40
  for (const line of report.changes.map(changeLine)) {
    if (line.length + 1 > left) break
    left -= line.length + 1
    lines.push(line)
  }
  const hidden = report.changes.length - lines.length
  if (hidden > 0) lines.push(`- et ${hidden} de plus, dans le journal`)

  return [head, `${title}\n${lines.join('\n') || 'Aucune'}`, tail].join('\n')
}
