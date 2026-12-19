import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import Tag, { TAGS_PER_USER_LIMIT } from '#models/tag'
import { getCurrentUser } from '#services/current_user'
import { createTagValidator } from '#validators/create_tag'
import { updateTagValidator } from '#validators/update_tag'
import TagLimitReachedException from '#exceptions/tag_limit_reached_exception'
import { tagNameTakenErrors } from '#services/unique_violation'

/**
 * Tags personnels de l'utilisateur courant (roadmap etape 18). Toutes les
 * requetes filtrent sur user_id : le tag d'un autre utilisateur repond 404,
 * comme une entree de liste (findOwnEntryOrFail).
 */
export default class TagsController {
  /** Tags tries par nom (sans casse), avec le nombre d'entrees de chacun. */
  async index(ctx: HttpContext) {
    const { response } = ctx
    const user = await getCurrentUser(ctx)
    const tags = await Tag.query()
      .where('userId', user.id)
      // Entrees visibles seulement : celles d'un webtoon en corbeille ne
      // comptent pas (roadmap etape 19).
      .withCount('userWebtoons', (query) => query.apply((scopes) => scopes.visible()))
      .orderByRaw('lower(name) asc')
    return response.ok(
      tags.map((tag) => withEntriesCount(tag, Number(tag.$extras.userWebtoons_count)))
    )
  }

  async store(ctx: HttpContext) {
    const { request, response } = ctx
    const user = await getCurrentUser(ctx)
    const payload = await request.validateUsing(createTagValidator, { meta: { userId: user.id } })

    try {
      const tag = await db.transaction(async (trx) => {
        // Verrou sur la ligne de l'utilisateur : deux creations simultanees
        // passent l'une apres l'autre, le comptage ci-dessous ne peut donc
        // pas laisser passer un 51e tag.
        await trx.from('users').where('id', user.id).forUpdate().first()
        const [{ total }] = await trx.from('tags').where('user_id', user.id).count('* as total')
        if (Number(total) >= TAGS_PER_USER_LIMIT) {
          throw new TagLimitReachedException()
        }
        return Tag.create(
          { userId: user.id, name: payload.name, color: payload.color },
          { client: trx }
        )
      })
      return response.created(withEntriesCount(tag, 0))
    } catch (error) {
      const body = tagNameTakenErrors(error)
      if (body) return response.unprocessableEntity(body)
      throw error
    }
  }

  async update(ctx: HttpContext) {
    const { params, request, response } = ctx
    const tag = await findOwnTagOrFail(ctx, params.id)
    const payload = await request.validateUsing(updateTagValidator, {
      meta: { userId: tag.userId, tagId: tag.id },
    })

    tag.merge({
      ...(payload.name !== undefined && { name: payload.name }),
      ...(payload.color !== undefined && { color: payload.color }),
    })
    try {
      await tag.save()
    } catch (error) {
      const body = tagNameTakenErrors(error)
      if (body) return response.unprocessableEntity(body)
      throw error
    }

    // Meme comptage que index : entrees d'un webtoon en corbeille exclues.
    const [{ total }] = await db
      .from('user_webtoon_tags')
      .join('user_webtoons', 'user_webtoons.id', 'user_webtoon_tags.user_webtoon_id')
      .join('webtoons', 'webtoons.id', 'user_webtoons.webtoon_id')
      .where('user_webtoon_tags.tag_id', tag.id)
      .whereNull('webtoons.deleted_at')
      .count('* as total')
    return response.ok(withEntriesCount(tag, Number(total)))
  }

  /** Les associations partent en cascade ; les entrees restent intactes. */
  async destroy(ctx: HttpContext) {
    const { params, response } = ctx
    const tag = await findOwnTagOrFail(ctx, params.id)
    await tag.delete()
    return response.noContent()
  }
}

async function findOwnTagOrFail(ctx: HttpContext, id: string) {
  const user = await getCurrentUser(ctx)
  return Tag.query().where('id', id).where('userId', user.id).firstOrFail()
}

function withEntriesCount(tag: Tag, entriesCount: number) {
  return { ...tag.serialize(), entriesCount }
}
