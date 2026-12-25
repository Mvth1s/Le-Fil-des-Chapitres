import vine from '@vinejs/vine'

/**
 * Options communes aux champs URL : ces valeurs sont rendues telles quelles
 * dans des attributs href/src cote frontend (refus de javascript:, data:, ftp:...).
 * - HTTP_URL (links) : http et https.
 * - HTTPS_URL (coverUrl) : https seul, pour eviter le contenu mixte sur le
 *   site servi en https.
 */
export const HTTP_URL = {
  protocols: ['http', 'https'],
  require_protocol: true,
}

/** Lien de lecture personnel d'une entree de liste (tout site, visible de son auteur). */
export const personalLinkSchema = () => vine.string().trim().maxLength(500).url(HTTP_URL)

export const HTTPS_URL = {
  protocols: ['https'],
  require_protocol: true,
}
