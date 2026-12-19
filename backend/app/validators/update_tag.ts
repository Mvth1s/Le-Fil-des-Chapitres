import vine from '@vinejs/vine'
import {
  tagColorSchema,
  tagMessages,
  tagNameSchema,
  type TagValidatorMeta,
} from '#validators/tag_rules'

/**
 * PUT /api/user/tags/:id : renommage et/ou changement de couleur. Champ
 * absent = inchange. meta.tagId exclut le tag lui-meme du controle
 * d'unicite (changer seulement la casse de son nom reste possible).
 */
export const updateTagValidator = vine.withMetaData<TagValidatorMeta>().compile(
  vine.object({
    name: tagNameSchema().optional(),
    color: tagColorSchema().optional(),
  })
)
updateTagValidator.messagesProvider = tagMessages
