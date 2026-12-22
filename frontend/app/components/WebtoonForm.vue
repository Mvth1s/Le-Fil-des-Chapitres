<script setup lang="ts">
import {
  PUBLICATION_STATUSES,
  RELEASE_FREQUENCIES,
  TITLE_LANGUAGES,
  type Genre,
  type PublicationStatus,
  type ReleaseFrequency,
  type TitleLanguage,
  type Webtoon,
  type WebtoonCoverChange,
  type WebtoonFormPayload,
} from '~/types/webtoon'

const props = withDefaults(
  defineProps<{
    initialValue?: Webtoon
    genres: Genre[]
    submitLabel: string
    errors?: Record<string, string>
    submitting?: boolean
  }>(),
  {
    initialValue: undefined,
    errors: () => ({}),
    submitting: false,
  }
)

const emit = defineEmits<{
  // cover : fichier a envoyer ou couverture a retirer, traite par la page
  // apres l'enregistrement du webtoon (roadmap etape 21).
  submit: [payload: WebtoonFormPayload, cover: WebtoonCoverChange]
}>()

const title = ref(props.initialValue?.title ?? '')
const author = ref(props.initialValue?.author ?? '')
const description = ref(props.initialValue?.description ?? '')
// Couverture (roadmap etape 21) : URL externe OU fichier envoye. Une
// couverture deja envoyee (chemin local /api/covers/...) n'apparait pas
// dans le champ URL : le formulaire s'ouvre alors en mode fichier.
const initialCoverUrl = props.initialValue?.coverUrl ?? null
const hasLocalCover = isLocalCoverUrl(initialCoverUrl)
const coverUrl = ref(hasLocalCover ? '' : (initialCoverUrl ?? ''))
const coverMode = ref<'url' | 'file'>(hasLocalCover ? 'file' : 'url')
// shallowRef : ref() envelopperait le File dans un proxy reactif, que
// FormData.append refuse (ce n'est plus un Blob) et qui fausse ===.
const coverFile = shallowRef<File | null>(null)
// Apercu du fichier choisi en URL data: (deja autorisee par la CSP img-src).
const coverFilePreview = ref<string | null>(null)
const coverFileMessage = ref('')
const removeLocalCover = ref(false)
const coverFileInput = ref<HTMLInputElement | null>(null)
const coverFieldId = useId()
const coverAccept = COVER_ACCEPT

function resetCoverFile() {
  coverFile.value = null
  coverFilePreview.value = null
  if (coverFileInput.value) coverFileInput.value.value = ''
}

function onCoverFileChange(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0] ?? null
  coverFilePreview.value = null
  if (!file) {
    coverFile.value = null
    coverFileMessage.value = ''
    return
  }
  const message = coverFileError(file)
  if (message) {
    resetCoverFile()
    coverFileMessage.value = message
    return
  }
  coverFileMessage.value = ''
  coverFile.value = file
  removeLocalCover.value = false
  const reader = new FileReader()
  reader.onload = () => {
    // Un autre fichier a pu etre choisi pendant la lecture : on l'ignore.
    if (coverFile.value === file && typeof reader.result === 'string') {
      coverFilePreview.value = reader.result
    }
  }
  reader.readAsDataURL(file)
}

// Retire le fichier choisi : le focus revient sur le selecteur.
function clearCoverFile() {
  resetCoverFile()
  coverFileMessage.value = ''
  coverFileInput.value?.focus()
}

const coverFileErrorText = computed(() => coverFileMessage.value || props.errors.cover || '')

// Changement URL / fichier : le fichier choisi (et son message) est oublie.
// Sinon, revenir en mode fichier enverrait un fichier que le selecteur,
// recree vide par le v-if, n'affiche plus.
watch(coverMode, () => {
  resetCoverFile()
  coverFileMessage.value = ''
})
// string | number : AppInput type="number" renvoie un Number via v-model
// (voir AppInput.vue), meme si le champ demarre vide (string).
const chaptersTotal = ref<string | number>(
  props.initialValue?.chaptersTotal ? String(props.initialValue.chaptersTotal) : ''
)
const link = ref(props.initialValue?.link ?? '')

// Rythme de parution (roadmap etape 17). AppSelect manipule des chaines :
// '' = non renseigne (null cote API), jour "0" a "6" (0 = lundi).
const publicationStatus = ref<PublicationStatus>(
  props.initialValue?.publicationStatus ?? 'ongoing'
)
const releaseDay = ref(
  props.initialValue?.releaseDay == null ? '' : String(props.initialValue.releaseDay)
)
const releaseFrequency = ref<ReleaseFrequency | ''>(props.initialValue?.releaseFrequency ?? '')
const publicationStatusOptions = PUBLICATION_STATUSES.map((value) => ({
  value,
  label: PUBLICATION_STATUS_LABELS[value],
}))
const releaseDayOptions = [
  { value: '', label: 'Non renseigné' },
  ...RELEASE_DAY_LABELS.map((label, index) => ({ value: String(index), label })),
]
const releaseFrequencyOptions = [
  { value: '', label: 'Non renseignée' },
  ...RELEASE_FREQUENCIES.map((value) => ({ value, label: RELEASE_FREQUENCY_LABELS[value] })),
]
const selectedGenreIds = ref<string[]>(props.initialValue?.genres.map((genre) => genre.id) ?? [])

// Titres alternatifs (roadmap etape 16). `key` : identifiant local stable
// d'une ligne, pour le :key du v-for et pour rattacher les erreurs du
// serveur a la bonne ligne meme apres un retrait.
interface AlternativeTitleRow {
  key: number
  title: string
  language: TitleLanguage
}
// Meme plafond que le backend (MAX_ALTERNATIVE_TITLES).
const MAX_ALTERNATIVE_TITLES = 20
let nextRowKey = 0
const alternativeTitles = ref<AlternativeTitleRow[]>(
  props.initialValue?.alternativeTitles?.map(({ title, language }) => ({
    key: nextRowKey++,
    title,
    language,
  })) ?? []
)
const languageOptions = TITLE_LANGUAGES.map((value) => ({
  value,
  label: TITLE_LANGUAGE_LABELS[value],
}))
const alternativeList = ref<HTMLElement | null>(null)
const addAlternativeButton = ref<{ $el: HTMLElement } | null>(null)

// Nouvelle ligne : le focus va sur son champ titre.
async function addAlternativeTitle() {
  if (alternativeTitles.value.length >= MAX_ALTERNATIVE_TITLES) return
  alternativeTitles.value.push({ key: nextRowKey++, title: '', language: 'en' })
  await nextTick()
  const fields = alternativeList.value?.querySelectorAll<HTMLInputElement>('input')
  fields?.[fields.length - 1]?.focus()
}

// Ligne retiree : le focus revient sur le bouton d'ajout, toujours present.
async function removeAlternativeTitle(index: number) {
  alternativeTitles.value.splice(index, 1)
  await nextTick()
  addAlternativeButton.value?.$el.focus()
}

// Cles des lignes envoyees au dernier submit, dans l'ordre du payload : le
// serveur designe une erreur par son index dans ce payload
// (alternativeTitles.<index>.title), les lignes vides n'y figurent pas.
const submittedRowKeys = ref<number[]>([])

function alternativeTitleError(key: number) {
  const index = submittedRowKeys.value.indexOf(key)
  return index === -1 ? '' : (props.errors[`alternativeTitles.${String(index)}.title`] ?? '')
}

// Alerte non bloquante "existe peut-etre deja" (le webtoon modifie est exclu).
const { duplicates } = useDuplicateCheck(title, props.initialValue?.id)

function isGenreSelected(genreId: string) {
  return selectedGenreIds.value.includes(genreId)
}

function toggleGenre(genreId: string) {
  const index = selectedGenreIds.value.indexOf(genreId)
  if (index === -1) {
    selectedGenreIds.value.push(genreId)
  } else {
    selectedGenreIds.value.splice(index, 1)
  }
}

// Apercu de la couverture : URL debouncee (300 ms), envoyee a AppCover
// seulement si c'est une URL https valide. La CSP (img-src) bloque le http :
// on n'essaie pas de le charger, AppCover affiche la couverture generee et un
// avertissement non bloquant s'affiche (le backend accepte quand meme http).
const debouncedCoverUrl = useDebouncedRef(coverUrl, 300)
const previewSrc = computed(() => {
  const currentLocalCover = hasLocalCover && !removeLocalCover.value ? initialCoverUrl : null
  if (coverMode.value === 'file') return coverFilePreview.value ?? currentLocalCover
  const value = debouncedCoverUrl.value.trim()
  // Champ URL vide : rien ne change a l'enregistrement, la couverture
  // envoyee reste affichee.
  if (value === '') return currentLocalCover
  try {
    return new URL(value).protocol === 'https:' ? value : null
  } catch {
    return null
  }
})
const isHttpCover = computed(
  () => coverMode.value === 'url' && /^http:\/\//i.test(debouncedCoverUrl.value.trim())
)

function handleSubmit() {
  const filledRows = alternativeTitles.value.filter((row) => row.title.trim() !== '')
  submittedRowKeys.value = filledRows.map((row) => row.key)
  const urlMode = coverMode.value === 'url'
  const payload: WebtoonFormPayload = {
    title: title.value,
    author: author.value,
    // null efface la valeur, undefined la laisse inchangee.
    description: description.value.trim() || null,
    // Mode fichier : coverUrl absent, la couverture est envoyee a part. Une
    // couverture envoyee n'est pas effacee par un champ URL laisse vide.
    coverUrl: urlMode ? coverUrl.value.trim() || (hasLocalCover ? undefined : null) : undefined,
    chaptersTotal:
      String(chaptersTotal.value).trim() === '' ? null : Number(chaptersTotal.value),
    link: link.value.trim() || null,
    publicationStatus: publicationStatus.value,
    releaseDay: releaseDay.value === '' ? null : Number(releaseDay.value),
    releaseFrequency: releaseFrequency.value === '' ? null : releaseFrequency.value,
    genreIds: selectedGenreIds.value,
    alternativeTitles: filledRows.map((row) => ({
      title: row.title.trim(),
      language: row.language,
    })),
  }
  emit('submit', payload, {
    file: urlMode ? null : coverFile.value,
    remove: !urlMode && !coverFile.value && hasLocalCover && removeLocalCover.value,
  })
}
</script>

<template>
  <div class="webtoon-form">
    <form class="webtoon-form__fields" @submit.prevent="handleSubmit">
      <div class="webtoon-form__field">
        <AppInput v-model="title" label="Titre" :error="errors.title" />
        <!-- Region live toujours presente : l'alerte est annoncee a son apparition. -->
        <div role="status">
          <div v-if="duplicates.length > 0" class="webtoon-form__warning webtoon-form__duplicates">
            <p class="webtoon-form__duplicates-intro">Ce webtoon existe peut-être déjà :</p>
            <ul class="webtoon-form__duplicates-list">
              <li v-for="duplicate in duplicates" :key="duplicate.id">
                <!-- Nouvel onglet : la saisie en cours n'est pas perdue. -->
                <NuxtLink
                  :to="`/catalogue/${duplicate.id}`"
                  target="_blank"
                  rel="noopener"
                >{{ duplicate.title }} (nouvel onglet)</NuxtLink>
                <template v-if="duplicate.matchedTitle !== duplicate.title">
                  (aussi appelé {{ duplicate.matchedTitle }})
                </template>
              </li>
            </ul>
          </div>
        </div>
      </div>
      <AppInput v-model="author" label="Auteur" :error="errors.author" />

      <div class="webtoon-form__field">
        <label for="webtoon-description" class="webtoon-form__label">Description</label>
        <textarea
          id="webtoon-description"
          v-model="description"
          rows="5"
          class="webtoon-form__textarea"
          :aria-invalid="!!errors.description"
          :aria-describedby="errors.description ? 'webtoon-description-error' : undefined"
        />
        <p v-if="errors.description" id="webtoon-description-error" class="webtoon-form__error">
          {{ errors.description }}
        </p>
      </div>

      <fieldset class="webtoon-form__field webtoon-form__fieldset">
        <legend class="webtoon-form__label">Couverture</legend>
        <div class="webtoon-form__choices">
          <label class="webtoon-form__choice">
            <input v-model="coverMode" type="radio" :name="`${coverFieldId}-mode`" value="url">
            Adresse web
          </label>
          <label class="webtoon-form__choice">
            <input v-model="coverMode" type="radio" :name="`${coverFieldId}-mode`" value="file">
            Fichier
          </label>
        </div>
        <AppInput
          v-if="coverMode === 'url'"
          v-model="coverUrl"
          label="URL de la couverture"
          type="url"
          placeholder="https://..."
          hint="Adresse https d'une image (jpg, png, webp). Laisse vide pour une couverture générée."
          :error="errors.coverUrl"
        />
        <div v-else class="webtoon-form__field">
          <label :for="`${coverFieldId}-file`" class="webtoon-form__label">Image de couverture</label>
          <input
            :id="`${coverFieldId}-file`"
            ref="coverFileInput"
            type="file"
            :accept="coverAccept"
            class="webtoon-form__file"
            :aria-invalid="!!coverFileErrorText"
            :aria-describedby="
              coverFileErrorText
                ? `${coverFieldId}-hint ${coverFieldId}-error`
                : `${coverFieldId}-hint`
            "
            @change="onCoverFileChange"
          >
          <p :id="`${coverFieldId}-hint`" class="webtoon-form__hint">
            JPEG, PNG, WebP, GIF ou AVIF, 4 Mo au plus. L'image est convertie en WebP
            (600 px de large) à l'enregistrement.
          </p>
          <p
            v-if="coverFileErrorText"
            :id="`${coverFieldId}-error`"
            class="webtoon-form__error"
            role="alert"
          >
            {{ coverFileErrorText }}
          </p>
          <div v-if="coverFile">
            <AppButton variant="ghost" size="sm" @click="clearCoverFile">
              Retirer le fichier choisi
            </AppButton>
          </div>
          <label v-else-if="hasLocalCover" class="webtoon-form__choice webtoon-form__remove-cover">
            <input v-model="removeLocalCover" type="checkbox">
            Retirer la couverture envoyée
          </label>
        </div>
      </fieldset>
      <AppInput
        v-model="chaptersTotal"
        label="Nombre de chapitres"
        type="number"
        hint="Série en cours : chapitres parus à ce jour, à mettre à jour à chaque sortie."
        :error="errors.chaptersTotal"
      />

      <fieldset class="webtoon-form__field webtoon-form__fieldset">
        <legend class="webtoon-form__label">Parution</legend>
        <p class="webtoon-form__hint">
          Une série terminée passe en Terminé dans ta liste quand tu atteins le dernier
          chapitre. Une série en cours reste En cours : être à jour n'est pas avoir fini.
        </p>
        <div class="webtoon-form__release">
          <AppSelect
            v-model="publicationStatus"
            label="Statut de publication"
            :options="publicationStatusOptions"
          />
          <AppSelect
            v-model="releaseFrequency"
            label="Fréquence de parution"
            :options="releaseFrequencyOptions"
          />
          <AppSelect v-model="releaseDay" label="Jour de parution" :options="releaseDayOptions" />
        </div>
        <!-- Listes fermees : une erreur n'arrive qu'avec un appel API direct. -->
        <p v-if="errors.publicationStatus" class="webtoon-form__error">
          {{ errors.publicationStatus }}
        </p>
        <p v-if="errors.releaseFrequency" class="webtoon-form__error">
          {{ errors.releaseFrequency }}
        </p>
        <p v-if="errors.releaseDay" class="webtoon-form__error">{{ errors.releaseDay }}</p>
      </fieldset>
      <AppInput
        v-model="link"
        label="Lien de lecture"
        type="url"
        placeholder="https://..."
        :error="errors.link"
      />

      <fieldset
        class="webtoon-form__field webtoon-form__fieldset"
        :aria-describedby="
          errors.alternativeTitles ? 'webtoon-alt-hint webtoon-alt-error' : 'webtoon-alt-hint'
        "
      >
        <legend class="webtoon-form__label">Titres alternatifs</legend>
        <p id="webtoon-alt-hint" class="webtoon-form__hint">
          Titre original, traductions : la recherche du catalogue les utilise aussi.
        </p>
        <ul v-if="alternativeTitles.length > 0" ref="alternativeList" class="webtoon-form__alt-list">
          <li v-for="(row, index) in alternativeTitles" :key="row.key" class="webtoon-form__alt-row">
            <AppInput
              v-model="row.title"
              :label="`Titre alternatif ${index + 1}`"
              class="webtoon-form__alt-title"
              :error="alternativeTitleError(row.key)"
            />
            <AppSelect
              v-model="row.language"
              :label="`Langue du titre ${index + 1}`"
              :options="languageOptions"
              class="webtoon-form__alt-language"
            />
            <AppButton
              variant="ghost"
              size="sm"
              class="webtoon-form__alt-remove"
              :aria-label="`Retirer le titre alternatif ${index + 1}`"
              @click="removeAlternativeTitle(index)"
            >
              Retirer
            </AppButton>
          </li>
        </ul>
        <div>
          <AppButton
            ref="addAlternativeButton"
            variant="outline"
            size="sm"
            :disabled="alternativeTitles.length >= MAX_ALTERNATIVE_TITLES"
            @click="addAlternativeTitle"
          >
            Ajouter un titre alternatif
          </AppButton>
        </div>
        <p
          v-if="errors.alternativeTitles"
          id="webtoon-alt-error"
          class="webtoon-form__error"
          role="alert"
        >
          {{ errors.alternativeTitles }}
        </p>
      </fieldset>

      <fieldset
        class="webtoon-form__field webtoon-form__fieldset"
        :aria-describedby="errors.genreIds ? 'webtoon-genres-error' : undefined"
      >
        <legend class="webtoon-form__label">Genres</legend>
        <div class="webtoon-form__genres">
          <label v-for="genre in genres" :key="genre.id" class="webtoon-form__genre">
            <input
              type="checkbox"
              :checked="isGenreSelected(genre.id)"
              @change="toggleGenre(genre.id)"
            >
            {{ genre.name }}
          </label>
        </div>
        <p v-if="errors.genreIds" id="webtoon-genres-error" class="webtoon-form__error">{{ errors.genreIds }}</p>
      </fieldset>

      <div>
        <AppButton type="submit" :disabled="submitting">{{ submitLabel }}</AppButton>
      </div>
    </form>

    <aside class="webtoon-form__preview" aria-labelledby="webtoon-preview-title">
      <h2 id="webtoon-preview-title" class="webtoon-form__preview-title">Aperçu</h2>
      <AppCover
        :src="previewSrc"
        :title="title"
        :webtoon-id="initialValue?.id ?? 'new-webtoon'"
      />
      <p class="webtoon-form__preview-name">{{ title.trim() || 'Sans titre' }}</p>
      <p v-if="author.trim()" class="webtoon-form__preview-author">{{ author }}</p>
      <!-- Region live toujours presente : l'avertissement est annonce a son apparition. -->
      <div role="status">
        <p v-if="isHttpCover" class="webtoon-form__warning">
          Les images http ne s'afficheront pas, utilise https.
        </p>
      </div>
    </aside>
  </div>
</template>

<style scoped>
/* Formulaire + apercu cote a cote, empiles sous 768px. */
.webtoon-form {
  display: grid;
  grid-template-columns: minmax(0, 680px) minmax(200px, 280px);
  align-items: start;
  gap: var(--space-7);
}

.webtoon-form__fields {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  padding: var(--space-6);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

/* Duplique le style de AppInput (app-input / app-input__label /
   app-input__error) pour les champs qui n'utilisent pas ce composant
   (textarea, genres). Les classes .app-input__* d'AppInput sont scopees a
   AppInput.vue : elles ne s'appliquent pas ici, d'ou une classe locale. */
.webtoon-form__field {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
}

.webtoon-form__fieldset {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}

.webtoon-form__label {
  padding: 0;
  margin-bottom: var(--spacing-xs);
  font-family: var(--font-body);
  font-size: 14px;
  font-weight: 600;
}

.webtoon-form__error {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text);
}

.webtoon-form__textarea {
  font-family: var(--font-body);
  font-size: 16px;
  line-height: var(--lh-body);
  padding: var(--spacing-sm) var(--spacing-md);
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-md);
  background-color: var(--color-surface);
  color: var(--color-text);
  resize: vertical;
}

.webtoon-form__textarea:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 1px;
}

.webtoon-form__textarea[aria-invalid='true'] {
  border-color: var(--color-rose);
}

.webtoon-form__hint {
  margin: 0 0 var(--space-2);
  font-size: 14px;
  color: var(--color-text-soft);
}

.webtoon-form__alt-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0 0 var(--space-3);
  padding: 0;
  list-style: none;
}

/* Statut, frequence et jour cote a cote, empiles sous 768px. */
.webtoon-form__release {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-3);
}

/* Titre + langue + retrait sur une ligne, empiles sous 768px. */
.webtoon-form__alt-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(120px, 160px) auto;
  align-items: end;
  gap: var(--space-3);
}

.webtoon-form__duplicates-intro {
  margin: 0;
  font-weight: 600;
}

.webtoon-form__duplicates-list {
  margin: var(--space-1) 0 0;
  padding-left: var(--space-5);
}

.webtoon-form__genres {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

/* Puce de genre (.chip du catalogue) contenant une vraie case a cocher :
   etat coche = fond dore + gras + case cochee (pas la couleur seule). */
.webtoon-form__genre,
.webtoon-form__choice {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 32px;
  padding: 4px 14px 4px 10px;
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-pill);
  background-color: var(--color-surface);
  font-size: var(--fs-small);
  color: var(--color-text);
  cursor: pointer;
  transition:
    border-color 120ms ease,
    background-color 120ms ease;
}

.webtoon-form__genre:hover,
.webtoon-form__choice:hover {
  border-color: var(--color-accent-shade);
}

.webtoon-form__genre:has(input:checked),
.webtoon-form__choice:has(input:checked) {
  background-color: var(--color-accent);
  border-color: var(--color-accent-shade);
  color: var(--color-on-accent);
  font-weight: 700;
}

.webtoon-form__genre input,
.webtoon-form__choice input {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--color-focus);
}

/* Choix URL / fichier : memes puces que les genres (radio natif visible). */
.webtoon-form__choices {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
}

.webtoon-form__remove-cover {
  align-self: flex-start;
}

/* Selecteur de fichier natif (accessible clavier et lecteur d'ecran), bouton
   aux couleurs de la charte. */
.webtoon-form__file {
  font-family: var(--font-body);
  font-size: var(--fs-small);
  color: var(--color-text);
  max-width: 100%;
}

.webtoon-form__file::file-selector-button {
  margin-right: var(--space-3);
  padding: var(--space-2) var(--space-4);
  border: 1px solid var(--color-primary-shade);
  border-radius: var(--radius-pill);
  background-color: var(--color-surface);
  font-family: var(--font-body);
  font-size: var(--fs-small);
  font-weight: 600;
  color: var(--color-text);
  cursor: pointer;
}

.webtoon-form__file::file-selector-button:hover {
  background-color: var(--color-primary-tint);
}

.webtoon-form__file:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
  border-radius: var(--radius-sm);
}

.webtoon-form__file[aria-invalid='true']::file-selector-button {
  border-color: var(--color-rose-shade);
}

.webtoon-form__preview {
  position: sticky;
  top: var(--space-5);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.webtoon-form__preview-title {
  margin: 0 0 var(--space-1);
  font-size: var(--fs-small);
  font-style: italic;
  font-weight: 400;
  letter-spacing: var(--letter-tag);
  text-transform: uppercase;
  color: var(--color-text-soft);
}

.webtoon-form__preview .app-cover {
  box-shadow: var(--shadow-card);
}

.webtoon-form__preview-name {
  margin: var(--space-2) 0 0;
  font-weight: 600;
  font-size: 17px;
  line-height: var(--lh-snug);
  overflow-wrap: anywhere;
}

.webtoon-form__preview-author {
  margin: 0;
  font-size: var(--fs-small);
  font-style: italic;
  color: var(--color-text-soft);
  overflow-wrap: anywhere;
}

.webtoon-form__warning {
  margin: var(--space-2) 0 0;
  padding: var(--space-2) var(--space-3);
  border-left: 3px solid var(--color-accent);
  border-radius: var(--radius-sm);
  background-color: var(--color-accent-tint);
  font-size: var(--fs-small);
  color: var(--color-text);
}

@media (max-width: 767px) {
  .webtoon-form {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-5);
  }

  .webtoon-form__release {
    grid-template-columns: minmax(0, 1fr);
  }

  .webtoon-form__preview {
    position: static;
    width: min(220px, 100%);
  }

  .webtoon-form__fields {
    padding: var(--space-5) var(--space-4);
  }

  .webtoon-form__alt-row {
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
  }
}
</style>
