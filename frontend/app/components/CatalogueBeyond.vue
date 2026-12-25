<script setup lang="ts">
// Sous les resultats du catalogue : la meme recherche chez MangaUpdates et
// MangaDex, pour un compte connecte.
const props = defineProps<{ query: string }>()
const { results, searching, status, failure, search, reset } = useCatalogueLookup()
watch(() => props.query, reset)
</script>

<template>
  <section class="beyond" aria-labelledby="beyond-title">
    <h2 id="beyond-title">{{ t('Pas trouvé ici ?') }}</h2>
    <p>{{ t('Cherche au-delà du catalogue, puis ajoute le titre en quelques clics.') }}</p>
    <AppButton variant="outline" size="sm" class="beyond__button" :disabled="searching" @click="search(query)">
      {{ searching ? t('Recherche...') : t('Chercher « {0} » ailleurs', [query]) }}
    </AppButton>
    <p class="beyond__status" role="status">{{ status }}</p>
    <p v-if="failure" role="alert">{{ failure }}</p>
    <template v-if="results?.length">
      <LookupResults :results="results" />
      <LookupCredit />
    </template>
  </section>
</template>

<style scoped>
.beyond {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  margin-top: var(--space-6);
  padding: var(--space-5);
  text-align: center;
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.beyond h2,
.beyond p {
  margin: 0;
}

.beyond h2 {
  font-size: var(--fs-h3);
}

.beyond__button {
  max-width: 100%;
  overflow-wrap: anywhere;
}

.beyond__status:empty {
  display: none;
}

.beyond ul {
  width: 100%;
  text-align: left;
}
</style>
