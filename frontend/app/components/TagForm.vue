<script setup lang="ts">
import type { Tag } from '~/types/tag'

// Creation ou modification d'un tag (etape 18), affiche dans une AppModal
// par pages/liste/tags.vue. Valide cote client avant d'emettre `submit` ;
// les erreurs serveur (422) sont fournies par le parent.
const props = withDefaults(
  defineProps<{
    // Absent : creation.
    tag?: Tag | null
    // Noms des autres tags de l'utilisateur (doublon sans casse).
    existingNames?: string[]
    errors?: Record<string, string>
    globalError?: string
    submitting?: boolean
  }>(),
  {
    tag: null,
    existingNames: () => [],
    errors: () => ({}),
    globalError: '',
    submitting: false,
  }
)

const emit = defineEmits<{
  submit: [payload: TagFormValues]
  cancel: []
}>()

const values = reactive<TagFormValues>({
  name: props.tag?.name ?? '',
  color: props.tag?.color ?? 'primary',
})

const clientErrors = ref<Record<string, string>>({})
const shownErrors = computed(() => ({ ...props.errors, ...clientErrors.value }))

const legendId = useId()
const radioName = useId()
const formRef = ref<HTMLFormElement | null>(null)

async function handleSubmit() {
  if (props.submitting) return
  clientErrors.value = validateTag(values, props.existingNames)
  if (Object.keys(clientErrors.value).length > 0) {
    await nextTick()
    formRef.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  emit('submit', { name: values.name.trim(), color: values.color })
}
</script>

<template>
  <form ref="formRef" class="tag-form" novalidate @submit.prevent="handleSubmit">
    <p v-if="globalError" class="tag-form__global-error" role="alert">{{ globalError }}</p>

    <AppInput
      v-model="values.name"
      :label="t('Nom du tag')"
      :placeholder="t('Relecture, coup de cœur...')"
      :hint="t('{0} caractères au maximum.', [TAG_NAME_MAX_LENGTH])"
      :error="shownErrors.name"
    />

    <!-- Boutons radio natifs : fleches du clavier, etat annonce, libelle
         texte visible a cote de chaque couleur. -->
    <fieldset class="tag-form__colors" :aria-describedby="shownErrors.color ? `${legendId}-error` : undefined">
      <legend :id="legendId" class="tag-form__legend">{{ t('Couleur') }}</legend>
      <label v-for="option in TAG_COLOR_OPTIONS" :key="option.value" class="tag-form__color">
        <input
          v-model="values.color"
          type="radio"
          :name="radioName"
          :value="option.value"
          class="tag-form__radio"
        >
        <span
          class="tag-form__swatch"
          :style="{ backgroundColor: tagColorVars(option.value).dot }"
          aria-hidden="true"
        />
        {{ t(option.label) }}
      </label>
      <p v-if="shownErrors.color" :id="`${legendId}-error`" class="tag-form__error">
        {{ shownErrors.color }}
      </p>
    </fieldset>

    <div class="tag-form__preview">
      <span class="tag-form__preview-label">{{ t('Aperçu') }}</span>
      <TagPill :name="values.name.trim() || t('Nom du tag')" :color="values.color" />
    </div>

    <div class="tag-form__actions">
      <AppButton
        variant="outline"
        size="sm"
        :aria-disabled="submitting"
        @click="!submitting && emit('cancel')"
      >
        {{ t('Annuler') }}
      </AppButton>
      <AppButton type="submit" variant="secondary" size="sm" :aria-disabled="submitting">
        {{ submitting ? t('Enregistrement...') : tag ? t('Enregistrer') : t('Créer le tag') }}
      </AppButton>
    </div>
  </form>
</template>

<style scoped>
.tag-form {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
}

.tag-form__colors {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm) var(--spacing-md);
  margin: 0;
  padding: 0;
  border: 0;
}

.tag-form__legend {
  width: 100%;
  margin-bottom: var(--spacing-xs);
  padding: 0;
  font-family: var(--font-body);
  font-size: var(--fs-small);
  font-weight: 600;
}

.tag-form__color {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-xs);
  font-family: var(--font-body);
  font-size: var(--fs-small);
  cursor: pointer;
}

.tag-form__radio {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--color-focus);
}

.tag-form__radio:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.tag-form__swatch {
  width: 14px;
  height: 14px;
  border-radius: 50%;
}

.tag-form__preview {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.tag-form__preview-label {
  font-size: var(--fs-small);
  font-style: italic;
  color: var(--color-text-soft);
}

.tag-form__error,
.tag-form__global-error {
  width: 100%;
  margin: 0;
  font-size: var(--fs-small);
  font-weight: 600;
  color: var(--color-text);
}

/* Meme traitement que ReadingEntryForm : bordure rose decorative, texte fonce. */
.tag-form__global-error {
  padding: var(--spacing-sm) var(--spacing-md);
  border-left: 4px solid var(--color-rose);
  background-color: var(--color-surface);
}

.tag-form__actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}
</style>
