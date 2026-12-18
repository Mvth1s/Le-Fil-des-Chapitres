import vine from '@vinejs/vine'

/**
 * Parametres de query de GET /api/webtoons/check-duplicate (roadmap
 * etape 16). excludeId : webtoon en cours de modification, a ne pas
 * signaler comme son propre doublon.
 */
export const checkDuplicateWebtoonValidator = vine.compile(
  vine.object({
    title: vine.string().trim().minLength(1).maxLength(255),
    excludeId: vine.string().uuid().optional(),
  })
)
