import { ADMIN_ONLY_MESSAGE } from './auth'

/*
 * Couvertures envoyees (roadmap etape 21). Le backend fait foi : il
 * controle le vrai type du fichier (contenu, pas extension), la taille et
 * convertit en WebP. Les controles ci-dessous evitent seulement un envoi
 * inutile et donnent un message immediat.
 */

// Meme limite que le backend (COVER_MAX_INPUT_BYTES) et le proxy Nitro :
// 4 Mo, sous le plafond de 4,5 Mo que Vercel impose au corps des requetes.
export const COVER_MAX_BYTES = 4 * 1024 * 1024

// Formats acceptes par le backend, pour le selecteur de fichiers.
export const COVER_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/avif'

// cover_url d'une couverture envoyee : chemin servi par le backend, a
// travers le proxy Nitro (meme origine que la page).
const LOCAL_COVER_URL_PATTERN =
  /^\/api\/covers\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/

export function isLocalCoverUrl(value: string | null | undefined): boolean {
  return typeof value === 'string' && LOCAL_COVER_URL_PATTERN.test(value)
}

/** Message d'erreur pour un fichier choisi, null s'il peut etre envoye. */
export function coverFileError(file: { size: number; type: string }): string | null {
  // Type vide : certains systemes n'en donnent pas (AVIF), le serveur tranche.
  if (file.type !== '' && !file.type.startsWith('image/')) {
    return t("Ce fichier n'est pas une image. Formats acceptés : JPEG, PNG, WebP, GIF ou AVIF.")
  }
  if (file.size > COVER_MAX_BYTES) {
    return t('Ce fichier dépasse 4 Mo. Choisis une image plus légère.')
  }
  if (file.size === 0) return t('Ce fichier est vide.')
  return null
}

/** Message lisible pour un echec de POST /api/webtoons/:id/cover. */
export function coverUploadErrorMessage(error: unknown): string {
  const statusCode = (error as { statusCode?: number } | undefined)?.statusCode
  switch (statusCode) {
    case 413:
      return t('Ce fichier dépasse la taille maximale (4 Mo).')
    case 422:
      return t("Ce fichier n'est pas une image valide (JPEG, PNG, WebP, GIF ou AVIF, 16 mégapixels au plus).")
    case 404:
      return t("Ce webtoon n'existe plus.")
    // Roadmap etape 25 : ni admin, ni createur de la fiche dans les
    // 15 minutes qui suivent sa creation.
    case 403:
      return t(ADMIN_ONLY_MESSAGE)
    default:
      return t("La couverture n'a pas pu être envoyée pour le moment. Réessaie plus tard.")
  }
}
