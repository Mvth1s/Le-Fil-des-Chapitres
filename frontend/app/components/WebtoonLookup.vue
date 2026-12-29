<script setup lang="ts">
// Premiere etape de l'ajout : chercher le titre. Rien n'est enregistre ici.
// ?titre= : titre absent du catalogue, venu de la recherche du header.
const wanted = queryValue(useRoute().query, 'titre')
const query = ref(wanted)
const { results, searching, status, failure, search } = useCatalogueLookup()
onMounted(() => {
  if (wanted) void search(wanted)
})
</script>

<template>
  <section class="lookup" aria-labelledby="lookup-title">
    <h2 id="lookup-title">{{ t('Quel webtoon veux-tu ajouter ?') }}</h2>
    <form class="lookup__form" role="search" aria-labelledby="lookup-title" @submit.prevent="search(query)">
      <AppInput v-model="query" :label="t('Titre à chercher')" type="search" autocomplete="off" />
      <AppButton type="submit" :disabled="searching">
        {{ searching ? t('Recherche...') : t('Chercher') }}
      </AppButton>
    </form>
    <p class="lookup__status" role="status">{{ status }}</p>
    <p v-if="failure" class="lookup__failure" role="alert">{{ failure }}</p>
    <LookupResults v-if="results?.length" :results="results" />
    <p class="lookup__manual">
      {{ t('Introuvable ?') }}
      <NuxtLink :to="{ path: '/catalogue/new', query: { manuel: '1' } }">{{ t('Remplir la fiche à la main') }}</NuxtLink>
    </p>
    <LookupCredit />
  </section>
</template>

<style scoped>
.lookup {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.lookup h2 {
  margin: 0;
  font-size: var(--fs-h3);
}

.lookup p {
  margin: 0;
}

.lookup__form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-3);
}

.lookup__form > :first-child {
  flex: 1 1 240px;
}

.lookup__status:empty {
  display: none;
}

.lookup__failure {
  padding: var(--space-2) var(--space-3);
  background-color: var(--color-bg);
  border-left: 4px solid var(--color-rose);
}

.lookup__manual a {
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}
</style>
