import db from '@adonisjs/lucid/services/db'
import type { SyncReport } from '#services/catalogue_sync'
import { escapeMarkdown } from '#services/sync_summary'

/** Limite de Discord : 4096 caracteres par message. Marge pour l'envoi. */
const MAX_LENGTH = 3800

/**
 * Message Discord des chapitres parus cette nuit pour les series "en cours"
 * d'un administrateur (le salon est le sien), au-dela de ce qu'il a lu.
 * null s'il n'y a rien a annoncer.
 */
export async function readingAlert(changes: SyncReport['changes']): Promise<string | null> {
  // Fiche completee pour la premiere fois : ses chapitres ne datent pas de
  // cette nuit.
  const news = changes.filter((change) => !change.completed && (change.fr ?? change.en))
  if (news.length === 0) return null
  const rows: { webtoon_id: string; chapters_read: number }[] = await db
    .from('user_webtoons')
    .join('users', 'users.id', 'user_webtoons.user_id')
    .where('users.role', 'admin')
    .where('user_webtoons.status', 'reading')
    .whereIn(
      'webtoon_id',
      news.map((change) => change.id)
    )
    .groupBy('webtoon_id')
    .select('webtoon_id')
    .min('chapters_read as chapters_read')
  const readById = new Map(rows.map((row) => [row.webtoon_id, row.chapters_read]))

  const lines = news.flatMap(({ id, title, fr, en }) => {
    const read = readById.get(id)
    if (read === undefined) return []
    const latest = [
      ...(fr && fr.to > read ? [`FR ${fr.to}`] : []),
      ...(en && en.to > read ? [`EN ${en.to}`] : []),
    ]
    return latest.length > 0
      ? [`- **${escapeMarkdown(title)}** : ${latest.join(', ')} (lu : ${read})`]
      : []
  })
  if (lines.length === 0) return null

  const shown: string[] = []
  let left = MAX_LENGTH
  for (const line of lines) {
    left -= line.length + 1
    if (left < 0) break
    shown.push(line)
  }
  if (shown.length < lines.length) shown.push(`- et ${lines.length - shown.length} de plus`)
  return shown.join('\n')
}
