<script setup lang="ts">
import type { Tag } from '~/types/tag'
import { USER_WEBTOON_STATUSES, type UserWebtoon } from '~/types/user-webtoon'

// Formulaire d'edition d'une entree de la liste de lecture (US-07) : dans une
// AppModal sur la liste (crayon des cartes), ou dans la fiche (`inline` :
// l'essentiel sur une ligne, le reste replie, pas d'annulation). Il valide cote
// client avant d'emettre `submit` ; les erreurs serveur (422) sont fournies
// par le parent.
const props = withDefaults(
  defineProps<{
    entry: UserWebtoon
    // Tags de l'utilisateur proposes a l'assignation (etape 18).
    tags?: Tag[]
    errors?: Record<string, string>
    globalError?: string
    submitting?: boolean
    inline?: boolean
  }>(),
  {
    tags: () => [],
    errors: () => ({}),
    globalError: '',
    submitting: false,
    inline: false,
  }
)

const emit = defineEmits<{
  submit: [payload: ReadingEntryPayload]
  cancel: []
}>()

const statusOptions = USER_WEBTOON_STATUSES.map((value) => ({
  value,
  label: t(STATUS_LABELS[value]),
}))

const values = reactive(readingEntryValues(props.entry))
// Entree changee ailleurs (+1 de la fiche, valeurs ajustees par le serveur) :
// seuls les champs non modifies suivent, une saisie en cours est gardee.
watch(
  () => props.entry,
  (entry, previous) => Object.assign(values, changedValues(previous, entry, values))
)

const clientErrors = ref<Record<string, string>>({})
const shownErrors = computed(() => ({ ...props.errors, ...clientErrors.value }))

const commentId = useId()
const tagsLegendId = useId()
const chaptersTotal = props.entry.webtoon.chaptersTotal
// Borne seulement pour une serie terminee (etape 17) : sinon le total est
// le nombre de chapitres parus connus, que le lecteur peut depasser.
const chaptersMax = chaptersLimit(props.entry.webtoon)
// Une entree deja au-dela de la borne (serie passee a "finished" apres
// coup) reste modifiable : la borne ne s'applique qu'a une valeur changee,
// comme cote backend. Pas d'attribut max dans ce cas.
const alreadyOverMax = chaptersMax !== null && props.entry.chaptersRead > chaptersMax
const inputMax = alreadyOverMax ? undefined : (chaptersMax ?? undefined)
const chaptersLabel =
  chaptersTotal === null
    ? t('Chapitres lus')
    : chaptersMax === null
      ? t('Chapitres lus ({0} parus)', [chaptersTotal])
      : t('Chapitres lus (sur {0})', [chaptersTotal])

// Champs replies dans la fiche ; ouverts d'office s'il y a un commentaire ou
// une erreur a montrer.
const moreOpen = ref(!!props.entry.comment)
watch(shownErrors, (errors) => {
  if (errors.comment || errors.startedAt || errors.finishedAt || errors.tagIds) moreOpen.value = true
})

const formRef = ref<HTMLFormElement | null>(null)

async function handleSubmit() {
  // Garde contre le double envoi : les boutons utilisent aria-disabled
  // (et non disabled) pour garder le focus pendant la requete.
  if (props.submitting) return
  const unchanged = String(values.chaptersRead).trim() === String(props.entry.chaptersRead)
  clientErrors.value = validateReadingEntry(values, unchanged ? null : chaptersMax)
  if (Object.keys(clientErrors.value).length > 0) {
    // Premier champ en erreur dans l'ordre du formulaire (aria-invalid est
    // pose par AppInput et la textarea).
    await nextTick()
    formRef.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  emit('submit', toReadingEntryPayload(values))
}
</script>

<template>
  <form ref="formRef" class="reading-entry-form" novalidate @submit.prevent="handleSubmit">
    <p v-if="globalError" class="reading-entry-form__global-error" role="alert">
      {{ globalError }}
    </p>

    <div class="reading-entry-form__main" :class="{ 'is-inline': inline }">
      <AppSelect v-model="values.status" :label="t('Statut')" :options="statusOptions" />

      <AppInput
        v-model="values.chaptersRead"
        :label="chaptersLabel"
        type="number"
        :min="0"
        :max="inputMax"
        :step="1"
        :error="shownErrors.chaptersRead"
      />

      <AppInput
        v-model="values.rating"
        :label="t('Note (0 à 10, facultative)')"
        type="number"
        :min="0"
        :max="10"
        :step="0.5"
        :error="shownErrors.rating"
      />
    </div>

    <!-- Dans la fiche, le lien a sa propre place (PersonalLink.vue). -->
    <AppInput
      v-if="!inline"
      v-model="values.personalLink"
      :label="t('Mon lien de lecture (facultatif)')"
      type="url"
      autocomplete="off"
      :hint="t('Visible de toi seul, jamais dans le catalogue.')"
      :error="shownErrors.personalLink"
    />

    <component
      :is="inline ? 'details' : 'div'"
      :open="inline ? moreOpen : undefined"
      @toggle="moreOpen = ($event.target as HTMLDetailsElement).open"
    >
      <summary v-if="inline" class="reading-entry-form__summary">
        {{ t('Commentaire, dates et tags') }}
      </summary>
      <div class="reading-entry-form__more">
        <div class="reading-entry-form__field">
          <label :for="commentId" class="reading-entry-form__label">{{ t('Commentaire (facultatif)') }}</label>
          <textarea
            :id="commentId"
            v-model="values.comment"
            rows="4"
            class="reading-entry-form__textarea"
            :aria-invalid="!!shownErrors.comment"
            :aria-describedby="shownErrors.comment ? `${commentId}-error` : undefined"
          />
          <p v-if="shownErrors.comment" :id="`${commentId}-error`" class="reading-entry-form__error">
            {{ shownErrors.comment }}
          </p>
      </div>

      <div class="reading-entry-form__dates">
        <AppInput
          v-model="values.startedAt"
          :label="t('Date de début')"
          type="date"
          :error="shownErrors.startedAt"
        />
        <AppInput
          v-model="values.finishedAt"
          :label="t('Date de fin')"
          type="date"
          :error="shownErrors.finishedAt"
        />
    </div>

    <!-- Cases a cocher natives dans un fieldset : selection multiple
         accessible au clavier, chaque tag annonce par son nom. -->
    <fieldset
      class="reading-entry-form__tags"
      :aria-describedby="shownErrors.tagIds ? `${tagsLegendId}-error` : undefined"
    >
      <legend :id="tagsLegendId" class="reading-entry-form__label">{{ t('Tags') }}</legend>
      <p v-if="tags.length === 0" class="reading-entry-form__hint">
        {{ t('Aucun tag pour le moment.') }}
        <NuxtLink to="/liste/tags" class="reading-entry-form__link">{{ t('Créer un tag') }}</NuxtLink>
      </p>
      <label v-for="tag in tags" :key="tag.id" class="reading-entry-form__tag">
        <input
          v-model="values.tagIds"
          type="checkbox"
          :value="tag.id"
          class="reading-entry-form__checkbox"
        >
        <TagPill :name="tag.name" :color="tag.color" />
      </label>
      <p v-if="shownErrors.tagIds" :id="`${tagsLegendId}-error`" class="reading-entry-form__error">
        {{ shownErrors.tagIds }}
      </p>
    </fieldset>
    </div>
    </component>

    <div class="reading-entry-form__actions">
      <slot name="actions" />
      <AppButton
        v-if="!inline"
        variant="outline"
        size="sm"
        :aria-disabled="submitting"
        @click="!submitting && emit('cancel')"
      >
        {{ t('Annuler') }}
      </AppButton>
      <AppButton type="submit" variant="secondary" size="sm" :aria-disabled="submitting">
        {{ submitting ? t('Enregistrement...') : t('Enregistrer') }}
      </AppButton>
    </div>
  </form>
</template>

<style scoped>
.reading-entry-form,
.reading-entry-form__main,
.reading-entry-form__more {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
}

/* Fiche : statut, chapitres et note cote a cote si la place le permet. */
.reading-entry-form__main.is-inline {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  align-items: start;
}

.reading-entry-form__summary {
  width: fit-content;
  font-size: var(--fs-small);
  font-weight: 600;
  cursor: pointer;
}

.reading-entry-form__summary:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

details[open] > .reading-entry-form__more {
  margin-top: var(--spacing-md);
}

/* Meme style que les champs d'AppInput (voir WebtoonForm.vue pour la
   meme duplication sur la textarea, les classes d'AppInput etant scopees). */
.reading-entry-form__field {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
}

.reading-entry-form__label {
  font-family: var(--font-body);
  font-size: var(--fs-small);
  font-weight: 600;
}

.reading-entry-form__textarea {
  font-family: var(--font-body);
  font-size: 1rem;
  padding: var(--spacing-sm) var(--spacing-md);
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-md);
  background-color: var(--color-surface);
  color: var(--color-text);
  resize: vertical;
}

.reading-entry-form__textarea:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 1px;
}

.reading-entry-form__textarea[aria-invalid='true'] {
  border-color: var(--color-rose);
}

.reading-entry-form__error,
.reading-entry-form__global-error {
  margin: 0;
  font-size: var(--fs-small);
  font-weight: 600;
  color: var(--color-text);
}

/* Erreur globale : bordure rose (decorative) et texte fonce, comme les
   erreurs de champ (--color-rose manque de contraste pour du texte). */
.reading-entry-form__global-error {
  padding: var(--spacing-sm) var(--spacing-md);
  border-left: 4px solid var(--color-rose);
  background-color: var(--color-surface);
}

.reading-entry-form__dates {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-md);
}

.reading-entry-form__dates > * {
  flex: 1;
  min-width: 160px;
}

.reading-entry-form__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  margin: 0;
  padding: 0;
  border: 0;
}

.reading-entry-form__tags > legend {
  width: 100%;
  margin-bottom: var(--spacing-xs);
  padding: 0;
}

.reading-entry-form__tag {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-xs);
  cursor: pointer;
}

.reading-entry-form__checkbox {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--color-focus);
}

.reading-entry-form__checkbox:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.reading-entry-form__hint {
  margin: 0;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.reading-entry-form__link {
  color: var(--color-text);
  text-decoration: underline;
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--spacing-xs);
}

.reading-entry-form__actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}
</style>
