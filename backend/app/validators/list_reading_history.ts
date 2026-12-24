import vine from '@vinejs/vine'

export const READING_HISTORY_DEFAULT_LIMIT = 10
export const READING_HISTORY_MAX_LIMIT = 50

/**
 * Parametres de query de GET /api/user/list/:id/history.
 * Les valeurs de query arrivent en string : vine.number() les convertit.
 * limit est plafonne pour qu'un client ne puisse pas demander tout le
 * journal d'un coup.
 */
export const listReadingHistoryValidator = vine.compile(
  vine.object({
    page: vine.number().withoutDecimals().min(1).optional(),
    limit: vine.number().withoutDecimals().min(1).max(READING_HISTORY_MAX_LIMIT).optional(),
  })
)
