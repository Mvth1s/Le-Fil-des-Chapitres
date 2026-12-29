<script setup lang="ts">
// Fiches a completer (administrateur) : ce que ni l'ajout ni le releve de
// nuit n'ont pu trouver.
definePageMeta({ middleware: 'admin' })

type Issue = 'source' | 'cover' | 'summary' | 'author'
interface IncompleteWebtoon {
  id: string
  title: string
  issues: Issue[]
}
const LABELS: Record<Issue, string> = {
  source: 'Sans source',
  cover: 'Sans couverture',
  summary: 'Sans résumé français',
  author: 'Auteur inconnu',
}

const apiBase = useApiBase()
const { user, isAdmin } = useAuth()
const {
  data: webtoons,
  error,
  refresh,
} = await useFetch<IncompleteWebtoon[]>(`${apiBase}/catalogue-issues`, { key: 'catalogue-issues' })
</script>

<template>
  <main class="page page--narrow">
    <AppPageHeader
      :eyebrow="t('Le site')"
      :title="t('Fiches à vérifier')"
      :subtitle="t('Ce que le relevé de nuit n\'a pas pu compléter seul, et les chapitres lus au-delà de ceux qu\'il connaît.')"
    />
    <ChapterReports />
    <h2>{{ t('Fiches à compléter') }}</h2>
    <div v-if="error" class="error-box" role="alert">
      <p>{{ t('Impossible de charger les fiches pour le moment.') }}</p>
      <AppButton variant="outline" size="sm" @click="refresh()">{{ t('Réessayer') }}</AppButton>
    </div>
    <p v-else-if="webtoons?.length === 0">{{ t('Toutes les fiches sont complètes.') }}</p>
    <template v-else-if="user && isAdmin && webtoons">
      <p>{{ countLabel(webtoons.length, 'fiche', 'fiches') }}</p>
      <ul class="incomplete">
        <li v-for="webtoon in webtoons" :key="webtoon.id">
          <div class="incomplete__what">
            <NuxtLink :to="`/catalogue/${webtoon.id}`">{{ webtoon.title }}</NuxtLink>
            <span class="incomplete__issues">{{
              webtoon.issues.map((issue) => t(LABELS[issue])).join(', ')
            }}</span>
          </div>
          <AppButton
            :to="`/catalogue/${webtoon.id}/edit`"
            variant="outline"
            size="sm"
            :aria-label="t('Compléter {0}', [webtoon.title])"
          >
            {{ t('Compléter') }}
          </AppButton>
        </li>
      </ul>
    </template>
  </main>
</template>

<style scoped>
.incomplete {
  margin: 0;
  padding: 0 var(--space-4);
  list-style: none;
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.incomplete li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) 0;
}

.incomplete li + li {
  border-top: 1px solid var(--color-line);
}

.incomplete__what {
  flex: 1 1 200px;
  overflow-wrap: anywhere;
}

.incomplete__what a {
  color: var(--color-text);
  font-weight: 600;
}

.incomplete__issues {
  display: block;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}
</style>
