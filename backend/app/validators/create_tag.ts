import vine from '@vinejs/vine'
import {
  tagColorSchema,
  tagMessages,
  tagNameSchema,
  type TagValidatorMeta,
} from '#validators/tag_rules'

/**
 * POST /api/user/tags : nom (1 a 40 caracteres, unique sans casse pour
 * l'utilisateur) et couleur de la charte obligatoires.
 */
export const createTagValidator = vine.withMetaData<TagValidatorMeta>().compile(
  vine.object({
    name: tagNameSchema(),
    color: tagColorSchema(),
  })
)
createTagValidator.messagesProvider = tagMessages
