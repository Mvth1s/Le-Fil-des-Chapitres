import vine from '@vinejs/vine'
import { HTTPS_URL } from '#validators/url_options'
import { LOCAL_COVER_URL_PATTERN } from '#services/cover_storage'

/**
 * coverUrl (roadmap etape 21) : URL https externe (500 caracteres au plus),
 * ou chemin EXACT d'une couverture envoyee, /api/covers/<uuid>.webp.
 * Rien d'autre : ni chemin relatif quelconque, ni traversee, ni autre
 * extension.
 *
 * Accepter le chemin local ne permet pas de choisir une image : le
 * controleur (WebtoonsController#update) refuse un chemin local different
 * de la couverture actuelle du webtoon, et l'import l'ignore. Il sert
 * seulement a renvoyer tel quel ce que l'API a renvoye (formulaire de
 * modification, fichier d'export).
 */
export const coverUrlSchema = () =>
  vine.union([
    vine.union.if(
      (value: unknown) => typeof value === 'string' && LOCAL_COVER_URL_PATTERN.test(value.trim()),
      vine.string().trim().regex(LOCAL_COVER_URL_PATTERN)
    ),
    vine.union.else(vine.string().trim().maxLength(500).url(HTTPS_URL)),
  ])
