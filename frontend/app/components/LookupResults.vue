<script setup lang="ts">
import type { LookupResult } from '~/types/webtoon'

// Titres trouves hors du catalogue. "Ajouter" ouvre la page d'ajout avec la
// fiche chargee ; un titre deja present mene a sa fiche.
defineProps<{ results: LookupResult[] }>()
</script>

<template>
  <ul class="results">
    <li v-for="result in results" :key="result.sourceId">
      <AppCover :src="result.coverUrl" title="" :webtoon-id="result.sourceId" class="results__cover" />
      <div class="results__text">
        <strong>{{ result.title }}</strong>
        <span>{{ [result.type, result.year].filter(Boolean).join(', ') }}</span>
      </div>
      <AppButton
        v-if="result.webtoonId"
        :to="`/catalogue/${result.webtoonId}`"
        variant="ghost"
        size="sm"
        :aria-label="t('Voir la fiche de {0}, déjà au catalogue', [result.title])"
      >
        {{ t('Voir la fiche') }}
      </AppButton>
      <AppButton
        v-else
        :to="{ path: '/catalogue/new', query: { source: result.sourceId } }"
        variant="outline"
        size="sm"
        :aria-label="t('Ajouter {0}', [result.title])"
      >
        {{ t('Ajouter') }}
      </AppButton>
    </li>
  </ul>
</template>

<style scoped>
.results {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(340px, 100%), 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.results li {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-md);
}

/* Deux classes : passe devant la largeur d'AppCover quel que soit l'ordre
   de chargement des styles. */
.results .results__cover {
  flex-shrink: 0;
  width: 54px;
}

.results__text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.results__text span {
  display: block;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.results li > :last-child {
  flex-shrink: 0;
}
</style>
