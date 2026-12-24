<script setup lang="ts">
import type { UserWebtoon } from '~/types/user-webtoon'
import type { Webtoon } from '~/types/webtoon'

// Fiches proches par genres (GET /api/webtoons/:id/similar), en bas de la
// fiche. Chargees apres l'affichage de la page : un complement, qui ne doit ni
// la ralentir ni afficher d'erreur.
const props = defineProps<{
  webtoonId: string
  // Liste de lecture : une fiche deja suivie montre son statut.
  entries?: UserWebtoon[]
}>()

const apiBase = useApiBase()
const { data } = useFetch<Webtoon[]>(`${apiBase}/webtoons/${props.webtoonId}/similar`, {
  key: `similar-${props.webtoonId}`,
  server: false,
  lazy: true,
})
const items = computed(() =>
  (data.value ?? []).map(
    (webtoon) => props.entries?.find((entry) => entry.webtoonId === webtoon.id) ?? webtoon
  )
)
</script>

<template>
  <section v-if="items.length > 0" class="similar" aria-labelledby="similar-title">
    <h2 id="similar-title" class="similar__title">{{ t('Webtoons similaires') }}</h2>
    <div class="wt-grid">
      <WebtoonCard v-for="item in items" :key="item.id" :item="item" :increment-statuses="[]" />
    </div>
  </section>
</template>

<style scoped>
.similar {
  margin-top: var(--space-7);
}

.similar__title {
  margin: 0 0 var(--space-4);
  font-size: var(--fs-h3);
}
</style>
