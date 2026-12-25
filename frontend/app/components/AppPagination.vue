<script setup lang="ts">
// aria-current est pose a la main : NuxtLink ignore ?page= et marquerait tous
// les liens comme page courante.
// Pages en vrais liens : utilisables sans JavaScript et partageables. Le reste
// de l'adresse (recherche, filtres) est conserve.
const props = defineProps<{ page: number; lastPage: number }>()
const route = useRoute()

// 1 ... 4 [5] 6 ... 12 ; null = trou.
const pages = computed(() => {
  const near = new Set([1, props.page - 1, props.page, props.page + 1, props.lastPage])
  const shown = [...near].filter((n) => n >= 1 && n <= props.lastPage).sort((a, b) => a - b)
  return shown.flatMap((n, index) => {
    const previous = shown[index - 1]
    return previous !== undefined && n - previous > 1 ? [null, n] : [n]
  })
})

function target(page: number) {
  return { query: { ...route.query, page: page > 1 ? String(page) : undefined } }
}
</script>

<template>
  <nav v-if="lastPage > 1" class="pagination" :aria-label="t('Pages')">
    <NuxtLink v-if="page > 1" :to="target(page - 1)" rel="prev" :aria-current="undefined" class="pagination__link">
      {{ t('Précédente') }}
    </NuxtLink>
    <ul>
      <li v-for="(number, index) in pages" :key="number ?? `gap-${index}`">
        <span v-if="number === null" aria-hidden="true">...</span>
        <NuxtLink
          v-else
          :to="target(number)"
          class="pagination__link"
          :aria-label="t('Page {0}', [number])"
          :aria-current="number === page ? 'page' : undefined"
        >
          {{ number }}
        </NuxtLink>
      </li>
    </ul>
    <NuxtLink v-if="page < lastPage" :to="target(page + 1)" rel="next" :aria-current="undefined" class="pagination__link">
      {{ t('Suivante') }}
    </NuxtLink>
  </nav>
</template>

<style scoped>
.pagination,
.pagination ul {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
}

.pagination {
  margin-top: var(--space-6);
}

.pagination ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.pagination__link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  height: 44px;
  padding: 0 var(--space-3);
  color: var(--color-text);
  text-decoration: none;
  background-color: var(--color-surface);
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-md);
}

.pagination__link:hover {
  border-color: var(--color-accent-shade);
}

.pagination__link[aria-current='page'] {
  font-weight: 700;
  color: var(--color-on-accent);
  background-color: var(--color-accent);
  border-color: var(--color-accent);
}

/* Telephone : precedente et suivante encadrent les numeros sur une ligne a part. */
@media (max-width: 639px) {
  .pagination ul {
    order: 1;
    width: 100%;
  }
}
</style>
