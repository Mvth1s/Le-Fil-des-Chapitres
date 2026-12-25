<script setup lang="ts">
// Gabarit commun des pages legales : en-tete date, texte de largeur lisible.
defineProps<{ title: string; intro: string }>()
const updated = partialDateLabel(LEGAL_UPDATED)
</script>

<template>
  <main class="page legal">
    <AppPageHeader
      :eyebrow="t('Le site')"
      :title="title"
      :subtitle="`${intro} ${t('Mis à jour le {0}.', [updated])}`"
    />
    <slot />
  </main>
</template>

<style scoped>
.legal :deep(section) {
  max-width: 760px;
  margin-bottom: var(--space-6);
}

.legal :deep(section h2) {
  margin: 0 0 var(--space-3);
  font-size: var(--fs-h3);
}

.legal :deep(section h3) {
  margin: 0 0 var(--space-1);
  font-size: var(--fs-body);
}

.legal :deep(section p) {
  margin: 0 0 var(--space-3);
  line-height: var(--lh-body);
}

.legal :deep(section li) {
  margin-bottom: var(--space-2);
  line-height: var(--lh-body);
}

.legal :deep(section a:not(.app-button)) {
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
  overflow-wrap: anywhere;
}

.legal :deep(.legal__items) {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
  gap: var(--space-4);
  margin: 0 0 var(--space-4);
  padding: 0;
  list-style: none;
}

.legal :deep(.legal__items li) {
  margin: 0;
  padding: var(--space-4);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.legal :deep(.legal__items p) {
  margin: 0 0 var(--space-1);
  font-size: var(--fs-small);
}
</style>
