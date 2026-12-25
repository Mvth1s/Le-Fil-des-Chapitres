import type { UserWebtoon, UserWebtoonStatus } from '~/types/user-webtoon'

// Valeurs brutes du formulaire d'edition : les champs numeriques valent
// string | number (voir AppInput.vue, type="number"), les dates sont au
// format YYYY-MM-DD de <input type="date">, '' quand le champ est vide.
export interface ReadingEntryFormValues {
  status: UserWebtoonStatus
  chaptersRead: string | number
  rating: string | number
  comment: string
  personalLink: string
  startedAt: string
  finishedAt: string
  // Ids des tags coches (etape 18).
  tagIds: string[]
}

// Corps de PUT /api/user/list/:id (backend/app/validators/update_user_webtoon.ts).
// Le formulaire envoie toujours les champs facultatifs : null efface
// la valeur cote serveur (un null deja nul est sans effet, inutile donc de
// comparer avec la valeur initiale de l'entree). tagIds remplace la liste
// complete des tags de l'entree ([] = aucun).
export interface ReadingEntryPayload {
  status: UserWebtoonStatus
  chaptersRead: number
  rating: number | null
  comment: string | null
  personalLink: string | null
  startedAt: string | null
  finishedAt: string | null
  tagIds: string[]
}

export function readingEntryValues(entry: UserWebtoon): ReadingEntryFormValues {
  return {
    status: entry.status,
    chaptersRead: entry.chaptersRead,
    rating: entry.rating ?? '',
    comment: entry.comment ?? '',
    personalLink: entry.personalLink ?? '',
    startedAt: toDateInputValue(entry.startedAt),
    finishedAt: toDateInputValue(entry.finishedAt),
    tagIds: entry.tags.map((tag) => tag.id),
  }
}

// Nouvelles valeurs de l'entree pour les champs que le lecteur n'a pas
// modifies depuis `previous`. String : un champ numerique saisi est une chaine.
export function changedValues(
  previous: UserWebtoon,
  next: UserWebtoon,
  current: ReadingEntryFormValues
): Partial<ReadingEntryFormValues> {
  const before = readingEntryValues(previous)
  const after = readingEntryValues(next)
  const text = (value: string | number | string[]) =>
    Array.isArray(value) ? [...value].sort().join() : String(value)
  return Object.fromEntries(
    Object.entries(after).filter(([key]) => {
      const field = key as keyof ReadingEntryFormValues
      return text(current[field]) === text(before[field])
    })
  )
}

function isBlank(value: string | number) {
  return String(value).trim() === ''
}

// Message d'erreur ('' si valide) pour un nombre de chapitres lus saisi.
// Partage entre la saisie directe de la carte et le formulaire d'edition.
// chaptersTotal : la borne, soit chaptersLimit(webtoon) (null pour une serie
// non terminee, qui peut depasser ses chapitres parus connus).
export function validateChaptersRead(value: string | number, chaptersTotal: number | null): string {
  if (isBlank(value)) return t('Indique le nombre de chapitres lus.')
  const chapters = Number(value)
  if (!Number.isInteger(chapters) || chapters < 0) {
    return t('Le nombre de chapitres doit être un entier positif ou nul.')
  }
  if (chaptersTotal !== null && chapters > chaptersTotal) {
    return t('Ce webtoon compte {0} chapitres au maximum.', [chaptersTotal])
  }
  return ''
}

// Erreurs par champ, avec les memes cles que les erreurs VineJS du serveur
// (voir extractValidationErrors) pour les afficher au meme endroit.
export function validateReadingEntry(
  values: ReadingEntryFormValues,
  chaptersTotal: number | null
): Record<string, string> {
  const errors: Record<string, string> = {}

  const chaptersError = validateChaptersRead(values.chaptersRead, chaptersTotal)
  if (chaptersError) errors.chaptersRead = chaptersError

  if (!isBlank(values.rating)) {
    const rating = Number(values.rating)
    // rating * 2 entier : pas de 0,5 (0, 0.5, 1, ..., 10).
    if (Number.isNaN(rating) || rating < 0 || rating > 10 || !Number.isInteger(rating * 2)) {
      errors.rating = t('La note doit être comprise entre 0 et 10, par pas de 0,5.')
    }
  }

  // Comparaison de chaines valable : format YYYY-MM-DD de <input type="date">.
  if (values.startedAt !== '' && values.finishedAt !== '' && values.finishedAt < values.startedAt) {
    errors.finishedAt = t('La date de fin ne peut pas précéder la date de début.')
  }

  return errors
}

export function toReadingEntryPayload(values: ReadingEntryFormValues): ReadingEntryPayload {
  const comment = values.comment.trim()
  return {
    status: values.status,
    chaptersRead: Number(values.chaptersRead),
    rating: isBlank(values.rating) ? null : Number(values.rating),
    comment: comment === '' ? null : comment,
    personalLink: values.personalLink.trim() || null,
    startedAt: values.startedAt === '' ? null : values.startedAt,
    finishedAt: values.finishedAt === '' ? null : values.finishedAt,
    tagIds: [...values.tagIds],
  }
}

// Erreur metier 422 sans `field` (ex. ChaptersExceedTotalException cote
// backend) : renvoie son message, ou null s'il ne s'agit pas de ce cas.
export function extractBusinessError(error: unknown): string | null {
  const { statusCode, data } = (error ?? {}) as {
    statusCode?: number
    data?: { errors?: Array<{ field?: string; message?: string }> }
  }
  if (statusCode !== 422) return null
  const item = data?.errors?.find((entry) => !entry.field && entry.message)
  return item?.message ? translateMessage(item.message) : null
}

// L'API peut renvoyer une date seule ou un horodatage ISO complet : on ne
// garde que la partie YYYY-MM-DD, attendue par <input type="date">.
export function toDateInputValue(value: string | null): string {
  return value ? value.slice(0, 10) : ''
}

// Affichage JJ/MM/AAAA sans passer par Date : evite le decalage de fuseau
// (une date seule est lue en UTC) et les ecarts entre SSR et navigateur.
export function formatDate(value: string): string {
  return toDateInputValue(value).split('-').reverse().join('/')
}
