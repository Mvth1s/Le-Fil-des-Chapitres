<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    label?: string
    type?: string
    placeholder?: string
    error?: string
    // Aide affichee sous le champ et liee a lui (aria-describedby).
    hint?: string
    disabled?: boolean
    // Bornes natives des champs numeriques/date (indication navigateur, la
    // validation reste faite par l'appelant et par le serveur).
    min?: number | string
    max?: number | string
    step?: number | string
    // Formulaires de compte (roadmap etape 24) : remplissage automatique et
    // gestionnaires de mots de passe (username, current-password,
    // new-password, email).
    autocomplete?: string
    name?: string
  }>(),
  {
    label: '',
    type: 'text',
    placeholder: '',
    error: '',
    hint: '',
    disabled: false,
    min: undefined,
    max: undefined,
    step: undefined,
    autocomplete: undefined,
    name: undefined,
  }
)

// string | number : pour un <input type="number">, Vue caste automatiquement
// la valeur du v-model en Number des que le prop "type" resolu vaut "number"
// (comportement du runtime, independant du modificateur .number), meme si
// "type" est ici une simple prop string. Le consommateur doit donc gerer
// les deux cas s'il utilise type="number".
const model = defineModel<string | number>()

// id stable pour lier <label for> et <input id> sans que l'appelant ait a
// le fournir lui-meme.
const inputId = useId()

// Mot de passe : bouton pour l'afficher pendant la saisie. Masque de nouveau a
// l'envoi du formulaire, pour que le navigateur le reconnaisse comme un mot de
// passe a enregistrer.
const isPassword = computed(() => props.type === 'password')
const revealed = ref(false)
const inputRef = ref<HTMLInputElement | null>(null)
const hide = () => {
  revealed.value = false
}
let form: HTMLFormElement | null = null
onMounted(() => {
  if (!isPassword.value) return
  form = inputRef.value?.form ?? null
  form?.addEventListener('submit', hide)
})
onBeforeUnmount(() => form?.removeEventListener('submit', hide))
</script>

<template>
  <div class="app-input">
    <label v-if="label" :for="inputId" class="app-input__label">{{ label }}</label>
    <div class="app-input__control">
      <input
        :id="inputId"
        ref="inputRef"
        v-model="model"
        :type="isPassword && revealed ? 'text' : type"
        :placeholder="placeholder"
        :disabled="disabled"
        :min="min"
        :max="max"
        :step="step"
        :autocomplete="autocomplete"
        :name="name"
        class="app-input__field"
        :spellcheck="isPassword ? false : undefined"
        :autocapitalize="isPassword ? 'none' : undefined"
        :aria-invalid="!!error"
        :aria-describedby="
          [hint && `${inputId}-hint`, error && `${inputId}-error`].filter(Boolean).join(' ') ||
            undefined
        "
      >
      <button
        v-if="isPassword"
        type="button"
        class="app-input__reveal"
        :aria-label="t('Afficher le mot de passe')"
        :aria-pressed="revealed"
        :aria-controls="inputId"
        :disabled="disabled"
        @click="revealed = !revealed"
      >
        <svg
          width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
        >
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          <path v-if="revealed" d="m4 4 16 16" />
        </svg>
      </button>
    </div>
    <p v-if="hint" :id="`${inputId}-hint`" class="app-input__hint">{{ hint }}</p>
    <p v-if="error" :id="`${inputId}-error`" class="app-input__error">{{ error }}</p>
  </div>
</template>

<style scoped>
.app-input {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
}

.app-input__label {
  font-family: var(--font-body);
  font-size: var(--fs-small);
  font-weight: 600;
}

.app-input__control {
  position: relative;
  display: flex;
}

.app-input__reveal {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  display: grid;
  place-items: center;
  width: 44px;
  padding: 0;
  color: var(--color-text);
  background: none;
  border: 0;
  border-radius: var(--radius-md);
  cursor: pointer;
}

.app-input__field:has(+ .app-input__reveal) {
  padding-right: 48px;
}

/* Edge ajoute son propre oeil. */
.app-input__field::-ms-reveal {
  display: none;
}

.app-input__field {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  font-family: var(--font-body);
  font-size: 16px;
  padding: var(--spacing-sm) var(--spacing-md);
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-md);
  background-color: var(--color-surface);
  color: var(--color-text);
}

.app-input__field:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 1px;
}

.app-input__field[aria-invalid='true'] {
  border-color: var(--color-rose);
}

.app-input__hint {
  margin: 0;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.app-input__error {
  margin: 0;
  font-size: var(--fs-small);
  font-weight: 600;
  /* --color-rose n'a pas assez de contraste pour du texte (voir resume de
     l'etape 5) : on garde --color-text et on compte sur le gras + la
     bordure rose du champ pour signaler l'erreur visuellement. */
  color: var(--color-text);
}
</style>
