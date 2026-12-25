<script setup lang="ts">
// Formulaire des pages d'authentification (roadmap etape 24) : message
// global (role="alert", lu des son apparition), champs en slot, bouton
// d'envoi. Apres un envoi en erreur, le focus va au premier champ en
// erreur (aria-invalid), sinon au premier champ.
const props = defineProps<{
  submitLabel: string
  submitting: boolean
  globalError?: string
}>()
const emit = defineEmits<{ submit: [] }>()

const formRef = ref<HTMLFormElement | null>(null)

async function focusFirstError() {
  await nextTick()
  const form = formRef.value
  const target =
    form?.querySelector<HTMLInputElement>('[aria-invalid="true"]') ??
    form?.querySelector<HTMLInputElement>('input')
  target?.focus()
}

defineExpose({ focusFirstError })

function onSubmit() {
  if (!props.submitting) emit('submit')
}
</script>

<template>
  <form ref="formRef" class="auth-form" novalidate @submit.prevent="onSubmit">
    <p v-if="globalError" class="auth-form__global-error" role="alert">{{ globalError }}</p>
    <slot />
    <AppButton type="submit" :disabled="submitting">{{ submitLabel }}</AppButton>
  </form>
</template>

<style scoped>
.auth-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

/* Meme traitement que TagForm : bordure rose decorative, texte fonce. */
.auth-form__global-error {
  margin: 0;
  padding: var(--spacing-sm) var(--spacing-md);
  font-size: var(--fs-small);
  font-weight: 600;
  color: var(--color-text);
  background-color: var(--color-bg);
  border-left: 4px solid var(--color-rose);
}
</style>
