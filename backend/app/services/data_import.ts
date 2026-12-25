import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import type { Infer } from '@vinejs/vine/types'
import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract, TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { UserWebtoonStatus } from '#models/user_webtoon'
import type { LinkLanguage } from '#models/webtoon_link'
import { MAX_LINKS } from '#validators/webtoon_details_rules'
import type { PublicationStatus } from '#models/webtoon'
import { TAG_COLORS, TAGS_PER_USER_LIMIT, type TagColor } from '#models/tag'
import { isOfficialLink } from '#services/official_sites'
import { splitDescription } from '#services/webtoon_description'
import { normalizeTitle } from '#services/title_normalizer'
import { isLocalCoverUrl } from '#services/cover_storage'
import type { importDataValidator } from '#validators/import_data'

/*
|--------------------------------------------------------------------------
| Import des donnees (roadmap etape 20)
|--------------------------------------------------------------------------
|
| Deux temps, un seul algorithme : planImport() calcule ce que l'import
| ferait, entree par entree, sans rien ecrire.
| - preview : le plan est renvoye tel quel ;
| - apply : le plan est recalcule DANS une transaction (lignes verrouillees),
|   puis execute. La moindre erreur annule tout : tout ou rien.
|
| Correspondance d'une entree avec le catalogue : forme normalisee du titre
| principal, puis de ses titres alternatifs (title_normalizer.ts, meme regle
| que l'anti-doublon), parmi les webtoons ACTIFS. A defaut :
| - un webtoon en corbeille qui correspond est restaure (en apply
|   seulement ; l'apercu le signale par webtoon = "restore"). Son entree
|   existante, masquee avec lui, compte alors comme une mise a jour.
|   Restaurer est une action d'admin (roadmap etape 25) : pour un autre
|   compte, l'entree est en erreur dans le rapport (l'import entier est
|   donc refuse en apply), sans rien restaurer ni recreer. Recreer la fiche
|   ferait un doublon de celle de la corbeille, que l'admin ne pourrait
|   plus restaurer (409), et masquerait l'entree existante du compte ;
| - sinon le webtoon est cree dans le catalogue (genres connus par slug,
|   inconnus ignores et signales), avec created_by = le compte qui importe.
| Un webtoon existant n'est jamais modifie par l'import (catalogue partage),
| a une exception pres : l'administrateur peut lui AJOUTER des liens
| officiels (links absents de la fiche), a la suite des liens en place.
|
| Lien personnel : celui de l'entree, ou le premier lien non officiel d'un
| ancien export. Il ne va que dans la liste du compte qui importe, et jamais
| a la place d'un lien deja note.
|
| Entree deja dans la liste (conflit) : la progression la plus avancee
| gagne (chaptersRead le plus grand ; statut, note, commentaire et dates
| suivent l'entree gagnante, sauf une valeur vide du fichier, qui n'efface
| rien ; a egalite, l'existant est garde). Les tags
| s'ajoutent (union), jamais retires.
|
| Regles metier :
| - borne : chaptersRead > chaptersTotal d'une serie "finished" = erreur
|   sur l'entree (seulement si l'import ecrit ce chaptersRead) ;
| - passage auto en "completed" (etape 17) quand l'import CHANGE
|   chaptersRead d'une entree existante. Une entree creee est restauree
|   telle qu'exportee : sa creation n'est pas une progression ;
| - historique : les lignes de l'export sont reinserees pour les entrees
|   creees seulement ; une entree existante dont l'import change la
|   progression recoit une seule ligne (avant -> apres), datee de l'import.
|
| Ecritures par le query builder (insertions groupees par paquets) et non
| par les modeles : 2 000 entrees en une requete par paquet plutot que
| plusieurs requetes par ligne (backend a 256 Mo, proxy a 30 s). Les
| hooks des modeles ne s'executent donc pas : UUID, normalized_title et
| horodatages sont remplis ici.
*/

export type ImportPayload = Infer<typeof importDataValidator>
type ImportedEntry = ImportPayload['entries'][number]

export type ImportMode = 'preview' | 'apply'
export type WebtoonResolution = 'existing' | 'create' | 'restore'

export interface ImportItem {
  // Position de l'entree dans le fichier (0 = premiere).
  index: number
  title: string
  // "restore" : le webtoon sort de la corbeille ; une entree existante de
  // ce webtoon redevient visible et compte comme une mise a jour.
  webtoon: WebtoonResolution
  warnings: string[]
}

export interface ProgressSnapshot {
  status: UserWebtoonStatus
  chaptersRead: number
  rating: number | null
}

export interface ImportConflict {
  index: number
  title: string
  kept: 'existing' | 'imported'
  existing: ProgressSnapshot
  imported: ProgressSnapshot
}

export interface ImportError {
  // null : erreur globale (limite de tags).
  index: number | null
  title: string | null
  message: string
}

export interface ImportReport {
  mode: ImportMode
  applied: boolean
  summary: {
    toCreate: number
    toUpdate: number
    unchanged: number
    conflicts: number
    errors: number
    webtoonsToCreate: number
    webtoonsToRestore: number
    tagsToCreate: number
  }
  toCreate: ImportItem[]
  toUpdate: ImportItem[]
  unchanged: ImportItem[]
  // Conflits resolus (informatif) : chaque conflit figure aussi dans
  // toUpdate (import garde) ou unchanged (existant garde).
  conflicts: ImportConflict[]
  errors: ImportError[]
  tagsToCreate: string[]
}

/**
 * Compte qui importe (roadmap etape 25) : ses donnees seules sont lues et
 * ecrites (id), et canRestore dit s'il peut sortir un webtoon de la
 * corbeille (admin).
 */
export interface Importer {
  id: string
  canRestore: boolean
}

export const RESTORE_REQUIRES_ADMIN_MESSAGE =
  "Ce webtoon est dans la corbeille : seul l'administrateur peut le restaurer. Retire cette entrée du fichier ou demande-lui de le restaurer."

/** Levee en apply quand le plan contient des erreurs : annule la transaction. */
export class ImportRejectedError extends Error {
  constructor(public report: ImportReport) {
    super('Import rejected')
  }
}

// Paquets des insertions groupees et des listes IN (...) : loin de la
// limite de 65 535 parametres de PostgreSQL.
const CHUNK_SIZE = 500

interface CatalogWebtoon {
  id: string
  title: string
  chaptersTotal: number | null
  publicationStatus: PublicationStatus
}

interface ExistingEntry {
  id: string
  webtoonId: string
  status: UserWebtoonStatus
  chaptersRead: number
  rating: number | null
  comment: string | null
  personalLink: string | null
  startedAt: string | null
  finishedAt: string | null
  tagIds: Set<string>
}

interface Progress {
  status: UserWebtoonStatus
  chaptersRead: number
  rating: number | null
  comment: string | null
  startedAt: string | null
  finishedAt: string | null
}

interface PlannedTag {
  key: string
  name: string
  color: TagColor
  id: string | null
}

type PlannedEntry =
  | {
      kind: 'create'
      index: number
      entry: ImportedEntry
      // Webtoon a creer (null : webtoon existant ou restaure).
      newWebtoon: { id: string; genreIds: string[] } | null
      webtoonId: string
      tagKeys: string[]
    }
  | {
      kind: 'update'
      index: number
      existing: ExistingEntry
      progress: Progress
      progressChanged: boolean
      // Lien personnel a poser (null : inchange).
      personalLink: string | null
      tagKeysToAdd: string[]
    }

// type et non interface : insertChunked attend un Record<string, unknown>.
type LinkRow = {
  id: string
  webtoon_id: string
  url: string
  language: LinkLanguage
  position: number
}

interface Plan {
  report: ImportReport
  entries: PlannedEntry[]
  tags: PlannedTag[]
  restoreIds: string[]
  linkRows: LinkRow[]
}

/**
 * Calcule le plan d'import. client = connexion simple (preview) ou
 * transaction (apply, avec verrous : lock = true).
 */
export async function planImport(
  client: QueryClientContract,
  importer: Importer,
  payload: ImportPayload,
  mode: ImportMode,
  lock = false
): Promise<Plan> {
  const userId = importer.id
  const report = emptyReport(mode)
  const today = DateTime.now().setZone('Europe/Paris').toISODate()!

  // --- Referentiels : genres et tags de l'utilisateur ---------------------
  const genreRows: { id: string; slug: string }[] = await client.from('genres').select('id', 'slug')
  const genreIdBySlug = new Map(genreRows.map((row) => [row.slug, row.id]))

  const tagRows: { id: string; name: string; color: TagColor }[] = await client
    .from('tags')
    .where('user_id', userId)
    .select('id', 'name', 'color')
  const tags = new Map<string, PlannedTag>()
  for (const row of tagRows) {
    tags.set(tagKey(row.name), {
      key: tagKey(row.name),
      name: row.name,
      color: row.color,
      id: row.id,
    })
  }

  // Liens deja en place, pour n'ajouter que les nouveaux (admin seulement).
  const linkRows: LinkRow[] = []
  const linksByWebtoon = new Map<string, { urls: Set<string>; next: number }>()
  if (importer.canRestore && payload.entries.some((entry) => entry.webtoon.links?.length)) {
    const rows: { webtoon_id: string; url: string; position: number }[] = await client
      .from('webtoon_links')
      .select('webtoon_id', 'url', 'position')
    for (const row of rows) {
      const known = linksByWebtoon.get(row.webtoon_id) ?? { urls: new Set(), next: 0 }
      known.urls.add(row.url)
      known.next = Math.max(known.next, row.position + 1)
      linksByWebtoon.set(row.webtoon_id, known)
    }
  }
  /** Prevoit les liens manquants d'un webtoon existant, renvoie leur nombre. */
  const planLinks = (webtoonId: string, links: { url: string; language: LinkLanguage }[]) => {
    if (!importer.canRestore) return 0
    const known = linksByWebtoon.get(webtoonId) ?? { urls: new Set<string>(), next: 0 }
    const missing = links
      .filter((link) => !known.urls.has(link.url))
      .slice(0, Math.max(0, MAX_LINKS - known.urls.size))
    missing.forEach((link, offset) =>
      linkRows.push({
        id: randomUUID(),
        webtoon_id: webtoonId,
        url: link.url,
        language: link.language,
        position: known.next + offset,
      })
    )
    return missing.length
  }

  const existingTagCount = tags.size
  // Tags du fichier : ceux de premier niveau d'abord (ils portent la
  // couleur), puis ceux des entrees. Le premier nom rencontre gagne.
  const fileTags = [
    ...(payload.tags ?? []).map((tag) => ({ name: tag.name, color: tag.color ?? null })),
    ...payload.entries.flatMap((entry) =>
      (entry.tags ?? []).map((name) => ({ name, color: null }))
    ),
  ]
  for (const { name, color } of fileTags) {
    const key = tagKey(name)
    if (tags.has(key)) continue
    tags.set(key, { key, name, color: toTagColor(color), id: null })
  }
  const newTags = [...tags.values()].filter((tag) => tag.id === null)
  report.tagsToCreate = newTags.map((tag) => tag.name)
  if (existingTagCount + newTags.length > TAGS_PER_USER_LIMIT) {
    report.errors.push({
      index: null,
      title: null,
      message: `L'import créerait ${newTags.length} tags : la limite de ${TAGS_PER_USER_LIMIT} tags par utilisateur serait dépassée (${existingTagCount} existants).`,
    })
  }

  // --- Correspondance avec le catalogue ---------------------------------------
  const formsByEntry = payload.entries.map((entry) => titleForms(entry))
  const allForms = [...new Set(formsByEntry.flat())]
  const emptyFormTitles = payload.entries
    .filter((entry) => normalizeTitle(entry.webtoon.title) === '')
    .map((entry) => entry.webtoon.title)

  const active = await findWebtoonsByForms(client, allForms, emptyFormTitles, 'active')
  const trashed = await findWebtoonsByForms(client, allForms, emptyFormTitles, 'trashed', lock)

  // Titres des webtoons en corbeille susceptibles d'etre restaures : leur
  // restauration est refusee si l'un d'eux appartient a un webtoon actif
  // (meme regle que POST /api/webtoons/:id/restore).
  const trashedIds = [...new Set([...trashed.byForm.values(), ...trashed.byTitle.values()])].map(
    (webtoon) => webtoon.id
  )
  const trashedForms = await titleFormsOf(client, trashedIds)
  const activeForRestore = await findWebtoonsByForms(
    client,
    [...new Set([...trashedForms.values()].flat())],
    [],
    'active'
  )

  // Entrees existantes de l'utilisateur sur les webtoons trouves (une
  // entree d'un webtoon en corbeille compte : elle revient avec lui).
  const candidateIds = [
    ...new Set([
      ...[...active.byForm.values(), ...active.byTitle.values()].map((webtoon) => webtoon.id),
      ...trashedIds,
    ]),
  ]
  const existingByWebtoon = await findExistingEntries(client, userId, candidateIds, lock)

  // --- Plan entree par entree --------------------------------------------------
  const plannedEntries: PlannedEntry[] = []
  const restoreIds = new Set<string>()
  // Cible deja prise par une entree precedente du fichier : cle "w:<id>"
  // pour un webtoon existant, formes normalisees et titres des webtoons
  // crees ou restaures.
  const claimedTargets = new Map<string, number>()
  const claimedForms = new Map<string, number>()

  payload.entries.forEach((entry, index) => {
    const title = entry.webtoon.title
    const forms = formsByEntry[index]
    const warnings: string[] = []
    const fail = (message: string) => report.errors.push({ index, title, message })
    const duplicateOf = (other: number) =>
      fail(`Ce titre apparaît déjà dans le fichier (entrée ${other + 1}).`)

    // 1. Webtoon cible.
    const activeMatch =
      forms.map((form) => active.byForm.get(form)).find(Boolean) ?? active.byTitle.get(title)
    const trashedMatch = activeMatch
      ? undefined
      : (forms.map((form) => trashed.byForm.get(form)).find(Boolean) ?? trashed.byTitle.get(title))
    const target = activeMatch ?? trashedMatch ?? null
    const resolution: WebtoonResolution = activeMatch
      ? 'existing'
      : trashedMatch
        ? 'restore'
        : 'create'

    if (target) {
      const previous = claimedTargets.get(`w:${target.id}`)
      if (previous !== undefined) return duplicateOf(previous)
      claimedTargets.set(`w:${target.id}`, index)
    }

    if (resolution === 'restore' && !importer.canRestore) {
      return fail(RESTORE_REQUIRES_ADMIN_MESSAGE)
    }

    if (resolution === 'restore' && trashedMatch) {
      const taken = (trashedForms.get(trashedMatch.id) ?? []).find((form) =>
        activeForRestore.byForm.has(form)
      )
      if (taken !== undefined) {
        return fail(
          `Le webtoon « ${trashedMatch.title} » est dans la corbeille, mais l'un de ses titres appartient désormais à un autre webtoon : il ne peut pas être restauré.`
        )
      }
    }

    // Formes des webtoons crees ou restaures : deux entrees du fichier ne
    // peuvent pas viser le meme titre.
    if (resolution !== 'existing') {
      const ownForms =
        resolution === 'restore' && trashedMatch ? (trashedForms.get(trashedMatch.id) ?? []) : forms
      const keys = [...ownForms, `title:${title}`]
      const clash = keys.map((key) => claimedForms.get(key)).find((other) => other !== undefined)
      if (clash !== undefined) return duplicateOf(clash)
      for (const key of keys) claimedForms.set(key, index)
    }

    // 2. Donnees du webtoon pour la borne de chapitres.
    const bounds = target ?? {
      chaptersTotal: entry.webtoon.chaptersTotal ?? null,
      publicationStatus: entry.webtoon.publicationStatus ?? 'ongoing',
    }

    const existing = target ? existingByWebtoon.get(target.id) : undefined
    const entryTagKeys = [...new Set((entry.tags ?? []).map(tagKey))]
    const item: ImportItem = { index, title, webtoon: resolution, warnings }

    // Appele une fois l'entree acceptee : une entree en erreur n'ajoute rien.
    const addLinks = () => {
      const count = target ? planLinks(target.id, officialLinks(entry)) : 0
      if (count > 0) {
        warnings.push(
          count > 1
            ? `${count} liens de lecture ajoutés à la fiche.`
            : 'Lien de lecture ajouté à la fiche.'
        )
      }
      return count
    }

    if (!existing) {
      // 3a. Nouvelle entree.
      const exceeded = exceedsTotal(entry.chaptersRead, bounds)
      if (exceeded) return fail(exceeded)

      let newWebtoon: { id: string; genreIds: string[] } | null = null
      if (resolution === 'create') {
        const genreIds: string[] = []
        for (const slug of new Set(entry.webtoon.genres ?? [])) {
          const id = genreIdBySlug.get(slug)
          if (id) genreIds.push(id)
          else warnings.push(`Genre inconnu ignoré : ${slug}.`)
        }
        // Couverture envoyee (roadmap etape 21) : l'image n'est pas dans
        // l'export, le chemin local ne designe aucun fichier de cette
        // instance (ou celui d'un autre webtoon). Il est ignore (null).
        if (isLocalCoverUrl(entry.webtoon.coverUrl)) {
          warnings.push(
            "Couverture envoyée non incluse dans l'export : ignorée, à renvoyer depuis la fiche."
          )
        }
        newWebtoon = { id: randomUUID(), genreIds }
      }
      if (resolution === 'restore' && target) restoreIds.add(target.id)
      addLinks()

      plannedEntries.push({
        kind: 'create',
        index,
        entry,
        newWebtoon,
        webtoonId: newWebtoon?.id ?? target!.id,
        tagKeys: entryTagKeys,
      })
      report.toCreate.push(item)
      return
    }

    // 3b. Entree deja dans la liste : la progression la plus avancee gagne.
    const imported = keepFilledFields(existing, progressOf(entry))
    const importWins = imported.chaptersRead > existing.chaptersRead
    if (!sameProgress(imported, existing)) {
      report.conflicts.push({
        index,
        title,
        kept: importWins ? 'imported' : 'existing',
        existing: snapshot(existing),
        imported: snapshot(imported),
      })
    }

    let progress: Progress = existing
    if (importWins) {
      const exceeded = exceedsTotal(imported.chaptersRead, bounds)
      if (exceeded) return fail(exceeded)
      progress = applyProgressRules(existing, imported, bounds, today)
    }

    const tagKeysToAdd = entryTagKeys.filter((key) => {
      const id = tags.get(key)?.id
      return !id || !existing.tagIds.has(id)
    })
    // Entree d'un webtoon en corbeille : elle redevient visible avec lui.
    // C'est un changement (toUpdate, webtoon "restore"), jamais un
    // "unchanged" silencieux, meme si la progression ne bouge pas.
    const restored = resolution === 'restore'
    if (restored && target) restoreIds.add(target.id)
    const linksAdded = addLinks()

    const newLink = existing.personalLink ? null : personalLinkOf(entry)

    if (importWins || tagKeysToAdd.length > 0 || restored || newLink) {
      plannedEntries.push({
        kind: 'update',
        index,
        existing,
        progress,
        progressChanged: importWins,
        personalLink: newLink,
        tagKeysToAdd,
      })
      report.toUpdate.push(item)
    } else if (linksAdded > 0) {
      // Seule la fiche change : l'entree et sa date de progression non.
      report.toUpdate.push(item)
    } else {
      report.unchanged.push(item)
    }
  })

  report.summary = {
    toCreate: report.toCreate.length,
    toUpdate: report.toUpdate.length,
    unchanged: report.unchanged.length,
    conflicts: report.conflicts.length,
    errors: report.errors.length,
    webtoonsToCreate: report.toCreate.filter((item) => item.webtoon === 'create').length,
    webtoonsToRestore: restoreIds.size,
    tagsToCreate: report.tagsToCreate.length,
  }
  return {
    report,
    entries: plannedEntries,
    tags: [...tags.values()],
    restoreIds: [...restoreIds],
    linkRows,
  }
}

/** Apercu : aucun verrou, aucune ecriture. */
export async function previewImport(importer: Importer, payload: ImportPayload) {
  const { report } = await planImport(db.connection(), importer, payload, 'preview')
  return report
}

/**
 * Application : une seule transaction. Le plan est recalcule sous verrou
 * (la base a pu changer depuis l'apercu) ; s'il contient la moindre
 * erreur, ImportRejectedError annule tout.
 */
export async function applyImport(importer: Importer, payload: ImportPayload) {
  const userId = importer.id
  return db.transaction(async (trx) => {
    // Verrou sur l'utilisateur : deux imports (ou un import et une creation
    // de tag) passent l'un apres l'autre, comme TagsController#store.
    await trx.from('users').where('id', userId).forUpdate().first()

    const plan = await planImport(trx, importer, payload, 'apply', true)
    if (plan.report.errors.length > 0) throw new ImportRejectedError(plan.report)

    await executePlan(trx, userId, plan)
    plan.report.applied = true
    return plan.report
  })
}

async function executePlan(trx: TransactionClientContract, userId: string, plan: Plan) {
  const now = new Date()

  // Tags a creer.
  const tagIdByKey = new Map<string, string>()
  const tagRows = []
  for (const tag of plan.tags) {
    const id = tag.id ?? randomUUID()
    tagIdByKey.set(tag.key, id)
    if (!tag.id) {
      tagRows.push({
        id,
        user_id: userId,
        name: tag.name,
        color: tag.color,
        created_at: now,
        updated_at: now,
      })
    }
  }
  await insertChunked(trx, 'tags', tagRows)

  // Webtoons restaures (meme UPDATE cible que WebtoonsController#restore).
  for (const ids of chunk(plan.restoreIds)) {
    await trx
      .from('webtoons')
      .whereIn('id', ids)
      .whereNotNull('deleted_at')
      .update({ deleted_at: null })
  }

  const webtoonRows = []
  const genreRows = []
  const titleRows = []
  const linkRows = [...plan.linkRows]
  const entryRows = []
  const logRows = []
  const entryTagRows = []

  for (const planned of plan.entries) {
    if (planned.kind !== 'create') continue
    const { entry } = planned
    if (planned.newWebtoon) {
      const { webtoon } = entry
      const legacy = splitDescription(webtoon.description)
      webtoonRows.push({
        id: planned.newWebtoon.id,
        title: webtoon.title,
        normalized_title: normalizeTitle(webtoon.title),
        author: webtoon.author,
        description_fr: webtoon.descriptionFr ?? legacy.descriptionFr,
        description_en: webtoon.descriptionEn ?? legacy.descriptionEn,
        mangaupdates_id: webtoon.mangaupdatesId ?? legacy.mangaupdatesId,
        mangadex_id: webtoon.mangadexId ?? legacy.mangadexId,
        // Chemin local ignore (voir planImport) : seule une URL externe est gardee.
        cover_url: isLocalCoverUrl(webtoon.coverUrl) ? null : (webtoon.coverUrl ?? null),
        chapters_total: webtoon.chaptersTotal ?? null,
        artist: webtoon.artist ?? null,
        origin_country: webtoon.originCountry ?? null,
        release_start: webtoon.releaseStart ?? null,
        release_end: webtoon.releaseEnd ?? null,
        latest_chapter_fr: webtoon.latestChapterFr ?? null,
        latest_chapter_en: webtoon.latestChapterEn ?? null,
        publication_status: webtoon.publicationStatus ?? 'ongoing',
        release_day: webtoon.releaseDay ?? null,
        release_frequency: webtoon.releaseFrequency ?? null,
        // Auteur de la fiche (roadmap etape 25), comme POST /api/webtoons.
        created_by: userId,
        created_at: now,
        updated_at: now,
      })
      for (const genreId of planned.newWebtoon.genreIds) {
        genreRows.push({ webtoon_id: planned.newWebtoon.id, genre_id: genreId })
      }
      officialLinks(entry).forEach((link, position) =>
        linkRows.push({
          id: randomUUID(),
          webtoon_id: planned.newWebtoon!.id,
          url: link.url,
          language: link.language,
          position,
        })
      )
      // Memes regles que dedupeAlternativeTitles (WebtoonsController) : un
      // titre egal au principal ou deja retenu est ignore.
      const seen = new Set([normalizeTitle(webtoon.title)])
      for (const alternative of webtoon.alternativeTitles ?? []) {
        const normalized = normalizeTitle(alternative.title)
        if (seen.has(normalized)) continue
        seen.add(normalized)
        titleRows.push({
          id: randomUUID(),
          webtoon_id: planned.newWebtoon.id,
          title: alternative.title,
          language: alternative.language,
          normalized_title: normalized,
          created_at: now,
          updated_at: now,
        })
      }
    }

    const entryId = randomUUID()
    const progress = progressOf(entry)
    entryRows.push({
      id: entryId,
      user_id: userId,
      webtoon_id: planned.webtoonId,
      status: progress.status,
      chapters_read: progress.chaptersRead,
      rating: progress.rating,
      comment: progress.comment,
      personal_link: personalLinkOf(entry),
      started_at: progress.startedAt,
      finished_at: progress.finishedAt,
      created_at: now,
      updated_at: now,
    })
    for (const line of entry.history ?? []) {
      logRows.push({
        id: randomUUID(),
        user_webtoon_id: entryId,
        chapters_before: line.before,
        chapters_after: line.after,
        created_at: DateTime.fromISO(line.createdAt, { setZone: true }).toJSDate(),
      })
    }
    for (const key of planned.tagKeys) {
      entryTagRows.push({ user_webtoon_id: entryId, tag_id: tagIdByKey.get(key)! })
    }
  }

  // Mises a jour des entrees existantes (rares : une requete par entree).
  for (const planned of plan.entries) {
    if (planned.kind !== 'update') continue
    const { existing, progress } = planned
    await trx
      .from('user_webtoons')
      .where('id', existing.id)
      .update({
        ...(planned.progressChanged && {
          status: progress.status,
          chapters_read: progress.chaptersRead,
          rating: progress.rating,
          comment: progress.comment,
          started_at: progress.startedAt,
          finished_at: progress.finishedAt,
        }),
        ...(planned.personalLink && { personal_link: planned.personalLink }),
        // Un lien note n'est pas une lecture : la date ne bouge pas pour lui seul.
        ...((planned.progressChanged ||
          planned.tagKeysToAdd.length > 0 ||
          !planned.personalLink) && { updated_at: now }),
      })
    if (planned.progressChanged) {
      logRows.push({
        id: randomUUID(),
        user_webtoon_id: existing.id,
        chapters_before: existing.chaptersRead,
        chapters_after: progress.chaptersRead,
        created_at: now,
      })
    }
    for (const key of planned.tagKeysToAdd) {
      entryTagRows.push({ user_webtoon_id: existing.id, tag_id: tagIdByKey.get(key)! })
    }
  }

  // Ordre impose par les cles etrangeres.
  await insertChunked(trx, 'webtoons', webtoonRows)
  await insertChunked(trx, 'webtoon_genres', genreRows)
  await insertChunked(trx, 'webtoon_titles', titleRows)
  await insertChunked(trx, 'webtoon_links', linkRows)
  await insertChunked(trx, 'user_webtoons', entryRows)
  await insertChunked(trx, 'reading_logs', logRows)
  await insertChunked(trx, 'user_webtoon_tags', entryTagRows)
}

// --- Fonctions utilitaires ------------------------------------------------------

function emptyReport(mode: ImportMode): ImportReport {
  return {
    mode,
    applied: false,
    summary: {
      toCreate: 0,
      toUpdate: 0,
      unchanged: 0,
      conflicts: 0,
      errors: 0,
      webtoonsToCreate: 0,
      webtoonsToRestore: 0,
      tagsToCreate: 0,
    },
    toCreate: [],
    toUpdate: [],
    unchanged: [],
    conflicts: [],
    errors: [],
    tagsToCreate: [],
  }
}

/** Cle d'un tag : nom sans casse, comme l'index tags_user_id_lower_name_unique. */
function tagKey(name: string) {
  return name.toLowerCase()
}

function toTagColor(color: string | null): TagColor {
  return (TAG_COLORS as readonly string[]).includes(color ?? '') ? (color as TagColor) : 'primary'
}

/** Formes normalisees non vides du titre principal puis des titres alternatifs. */
function titleForms(entry: ImportedEntry): string[] {
  const titles = [
    entry.webtoon.title,
    ...(entry.webtoon.alternativeTitles ?? []).map((t) => t.title),
  ]
  return [...new Set(titles.map(normalizeTitle).filter((form) => form !== ''))]
}

function chunk<T>(values: T[]): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < values.length; i += CHUNK_SIZE) chunks.push(values.slice(i, i + CHUNK_SIZE))
  return chunks
}

async function insertChunked(
  trx: TransactionClientContract,
  table: string,
  rows: Record<string, unknown>[]
) {
  for (const part of chunk(rows)) await trx.table(table).multiInsert(part)
}

interface WebtoonMatches {
  byForm: Map<string, CatalogWebtoon>
  // Titre exact, pour les titres dont la forme normalisee est vide.
  byTitle: Map<string, CatalogWebtoon>
}

/**
 * Webtoons actifs ou en corbeille dont le titre principal ou un titre
 * alternatif a l'une des formes donnees. En corbeille, plusieurs webtoons
 * peuvent partager une forme : le plus recemment supprime gagne.
 */
async function findWebtoonsByForms(
  client: QueryClientContract,
  forms: string[],
  exactTitles: string[],
  state: 'active' | 'trashed',
  lock = false
): Promise<WebtoonMatches> {
  const byForm = new Map<string, CatalogWebtoon>()
  const byTitle = new Map<string, CatalogWebtoon>()
  const columns = [
    'webtoons.id',
    'webtoons.title',
    'webtoons.chapters_total',
    'webtoons.publication_status',
  ]
  const scoped = (query: ReturnType<QueryClientContract['from']>) => {
    if (state === 'active') query.whereNull('webtoons.deleted_at')
    else query.whereNotNull('webtoons.deleted_at').orderBy('webtoons.deleted_at', 'desc')
    if (lock && state === 'trashed') query.forUpdate()
    return query
  }

  type Row = {
    id: string
    title: string
    chapters_total: number | null
    publication_status: PublicationStatus
    form: string
  }
  const keep = (map: Map<string, CatalogWebtoon>, key: string, row: Row) => {
    if (map.has(key)) return
    map.set(key, {
      id: row.id,
      title: row.title,
      chaptersTotal: row.chapters_total,
      publicationStatus: row.publication_status,
    })
  }

  for (const part of chunk(forms)) {
    const main: Row[] = await scoped(
      client
        .from('webtoons')
        .select(...columns, 'webtoons.normalized_title as form')
        .whereIn('webtoons.normalized_title', part)
    )
    // Le titre principal passe avant les titres alternatifs.
    for (const row of main) keep(byForm, row.form, row)
    const alternative: Row[] = await scoped(
      client
        .from('webtoon_titles')
        .join('webtoons', 'webtoons.id', 'webtoon_titles.webtoon_id')
        .select(...columns, 'webtoon_titles.normalized_title as form')
        .whereIn('webtoon_titles.normalized_title', part)
    )
    for (const row of alternative) keep(byForm, row.form, row)
  }
  for (const part of chunk(exactTitles)) {
    const rows: Row[] = await scoped(
      client
        .from('webtoons')
        .select(...columns, 'webtoons.title as form')
        .whereIn('webtoons.title', part)
    )
    for (const row of rows) keep(byTitle, row.form, row)
  }
  return { byForm, byTitle }
}

/** Formes normalisees (principal et alternatifs) de chaque webtoon donne. */
async function titleFormsOf(client: QueryClientContract, webtoonIds: string[]) {
  const forms = new Map<string, string[]>()
  for (const part of chunk(webtoonIds)) {
    const main: { id: string; form: string }[] = await client
      .from('webtoons')
      .whereIn('id', part)
      .select('id', 'normalized_title as form')
    const alternative: { id: string; form: string }[] = await client
      .from('webtoon_titles')
      .whereIn('webtoon_id', part)
      .select('webtoon_id as id', 'normalized_title as form')
    for (const row of [...main, ...alternative]) {
      if (row.form === '') continue
      forms.set(row.id, [...(forms.get(row.id) ?? []), row.form])
    }
  }
  return forms
}

async function findExistingEntries(
  client: QueryClientContract,
  userId: string,
  webtoonIds: string[],
  lock: boolean
) {
  const byWebtoon = new Map<string, ExistingEntry>()
  for (const part of chunk(webtoonIds)) {
    const query = client
      .from('user_webtoons')
      .where('user_id', userId)
      .whereIn('webtoon_id', part)
      .select('id', 'webtoon_id', 'status', 'chapters_read', 'rating', 'comment', 'personal_link')
      .select(
        client.raw(`to_char(started_at, 'YYYY-MM-DD') as started_at`),
        client.raw(`to_char(finished_at, 'YYYY-MM-DD') as finished_at`)
      )
    if (lock) query.forUpdate()
    const rows: {
      id: string
      webtoon_id: string
      status: UserWebtoonStatus
      chapters_read: number
      rating: string | null
      comment: string | null
      personal_link: string | null
      started_at: string | null
      finished_at: string | null
    }[] = await query
    for (const row of rows) {
      byWebtoon.set(row.webtoon_id, {
        id: row.id,
        webtoonId: row.webtoon_id,
        status: row.status,
        chaptersRead: row.chapters_read,
        // DECIMAL renvoye en string par le driver pg (voir models/user_webtoon.ts).
        rating: row.rating === null ? null : Number(row.rating),
        comment: row.comment,
        personalLink: row.personal_link,
        startedAt: row.started_at,
        finishedAt: row.finished_at,
        tagIds: new Set(),
      })
    }
  }

  const entryIds = [...byWebtoon.values()].map((entry) => entry.id)
  const byId = new Map([...byWebtoon.values()].map((entry) => [entry.id, entry]))
  for (const part of chunk(entryIds)) {
    const rows: { user_webtoon_id: string; tag_id: string }[] = await client
      .from('user_webtoon_tags')
      .whereIn('user_webtoon_id', part)
      .select('user_webtoon_id', 'tag_id')
    for (const row of rows) byId.get(row.user_webtoon_id)?.tagIds.add(row.tag_id)
  }
  return byWebtoon
}

/** Liens du fichier, ancien format compris (avant la 0.4.0 : un seul, sans langue). */
function linksOf({ webtoon }: ImportedEntry): { url: string; language: LinkLanguage }[] {
  return webtoon.links ?? (webtoon.link ? [{ url: webtoon.link, language: 'other' }] : [])
}

const officialLinks = (entry: ImportedEntry) =>
  linksOf(entry).filter(({ url }) => isOfficialLink(url))

function personalLinkOf(entry: ImportedEntry): string | null {
  return entry.personalLink ?? linksOf(entry).find(({ url }) => !isOfficialLink(url))?.url ?? null
}

function progressOf(entry: ImportedEntry): Progress {
  return {
    status: entry.status,
    chaptersRead: entry.chaptersRead,
    rating: entry.rating ?? null,
    comment: entry.comment ?? null,
    startedAt: entry.startedAt ?? null,
    finishedAt: entry.finishedAt ?? null,
  }
}

/**
 * Note, commentaire ou date vide dans le fichier : la valeur en place est
 * gardee, un import n'efface rien sans le dire (issue #122). La date de fin
 * n'est gardee que si l'entree importee est toujours terminee.
 */
function keepFilledFields(existing: Progress, imported: Progress): Progress {
  return {
    ...imported,
    rating: imported.rating ?? existing.rating,
    comment: imported.comment ?? existing.comment,
    startedAt: imported.startedAt ?? existing.startedAt,
    finishedAt:
      imported.finishedAt ?? (imported.status === 'completed' ? existing.finishedAt : null),
  }
}

function snapshot(progress: Progress): ProgressSnapshot {
  return { status: progress.status, chaptersRead: progress.chaptersRead, rating: progress.rating }
}

function sameProgress(a: Progress, b: Progress) {
  return (
    a.status === b.status &&
    a.chaptersRead === b.chaptersRead &&
    a.rating === b.rating &&
    a.comment === b.comment &&
    a.startedAt === b.startedAt &&
    a.finishedAt === b.finishedAt
  )
}

/** Message d'erreur si chaptersRead depasse le total d'une serie terminee. */
function exceedsTotal(
  chaptersRead: number,
  webtoon: Pick<CatalogWebtoon, 'chaptersTotal' | 'publicationStatus'>
) {
  if (
    webtoon.publicationStatus === 'finished' &&
    webtoon.chaptersTotal !== null &&
    chaptersRead > webtoon.chaptersTotal
  ) {
    return `${chaptersRead} chapitres lus dépassent le total de ${webtoon.chaptersTotal} chapitres de cette série terminée.`
  }
  return null
}

/**
 * Progression importee appliquee a une entree existante : memes regles que
 * le hook UserWebtoon.applyProgressRules, qui ne s'execute pas ici
 * (ecriture par le query builder). chaptersRead change toujours dans ce cas.
 */
function applyProgressRules(
  existing: Progress,
  imported: Progress,
  webtoon: Pick<CatalogWebtoon, 'chaptersTotal' | 'publicationStatus'>,
  today: string
): Progress {
  const progress = { ...imported }
  if (
    webtoon.publicationStatus === 'finished' &&
    webtoon.chaptersTotal !== null &&
    progress.chaptersRead >= webtoon.chaptersTotal
  ) {
    progress.status = 'completed'
  }
  if (progress.status !== existing.status) {
    if (progress.status === 'reading' && !progress.startedAt) progress.startedAt = today
    if (progress.status === 'completed' && !progress.finishedAt) progress.finishedAt = today
  }
  return progress
}
