<script setup lang="ts">
import { USER_WEBTOON_STATUSES } from '~/types/user-webtoon'

// Page d'ajout : mettre aussi le titre dans sa liste, avec son lien de lecture.
defineProps<{ linkError?: string }>()
const choice = defineModel<ListChoiceValue>({ required: true })
const statusOptions = USER_WEBTOON_STATUSES.map((value) => ({
  value,
  label: t(STATUS_LABELS[value]),
}))
</script>

<template>
  <fieldset class="choice">
    <legend>{{ t('Dans ma liste') }}</legend>
    <label class="choice__toggle">
      <input v-model="choice.add" type="checkbox">
      {{ t('Ajouter aussi à ma liste') }}
    </label>
    <div v-if="choice.add" class="choice__fields">
      <AppSelect v-model="choice.status" :label="t('Statut de lecture')" :options="statusOptions" />
      <AppInput
        v-model="choice.link"
        :label="t('Mon lien de lecture (facultatif)')"
        type="url"
        autocomplete="off"
        placeholder="https://..."
        :hint="t('Visible de toi seul, jamais dans le catalogue.')"
        :error="linkError"
      />
    </div>
  </fieldset>
</template>

<style scoped>
.choice {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
  margin: 0;
  padding: var(--space-4) var(--space-5) var(--space-5);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-lg);
}

.choice legend {
  padding: 0 var(--space-2);
  font-weight: 700;
}

.choice__toggle {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 44px;
  cursor: pointer;
}

.choice__toggle input {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--color-focus);
}

.choice__toggle input:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.choice__fields {
  display: grid;
  grid-template-columns: minmax(160px, 1fr) minmax(0, 2fr);
  align-items: start;
  gap: var(--space-4);
}

@media (max-width: 639px) {
  .choice__fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
