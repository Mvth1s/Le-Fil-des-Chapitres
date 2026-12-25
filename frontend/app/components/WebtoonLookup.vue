<script setup lang="ts">
import type { LookupDetails, LookupResult, Webtoon } from '~/types/webtoon'

// Recherche au moment d'ajouter un titre : le backend interroge MangaUpdates
// et MangaDex, le resultat choisi preremplit le formulaire. Rien n'est
// enregistre avant la relecture.
const emit = defineEmits<{ pick: [value: Partial<Webtoon>] }>()

const apiBase = useApiBase()
const query = ref('')
const results = ref<LookupResult[] | null>(null)
const failure = ref('')
const status = ref('')
const searching = ref(false)
const loadingId = ref<string | null>(null)

function readFailure(error: unknown) {
  const message = (error as { data?: { message?: string } } | undefined)?.data?.message
  const known = [429, 502].includes(httpStatus(error) ?? 0)
  return message && known ? translateMessage(message) : t('La recherche a échoué. Tu peux remplir la fiche à la main.')
}

async function search() {
  const title = query.value.trim()
  if (title.length < 2 || searching.value) return
  searching.value = true
  failure.value = ''
  results.value = null
  status.value = t('Recherche...')
  try {
    results.value = await $fetch<LookupResult[]>(`${apiBase}/catalogue-lookup`, {
      query: { title },
    })
    status.value =
      results.value.length === 0
        ? t('Aucun résultat. Essaie le titre anglais, ou remplis la fiche à la main.')
        : `${countLabel(results.value.length, 'résultat', 'résultats')}.`
  } catch (error) {
    status.value = ''
    failure.value = readFailure(error)
  } finally {
    searching.value = false
  }
}

async function pick(result: LookupResult) {
  if (loadingId.value) return
  loadingId.value = result.sourceId
  failure.value = ''
  try {
    const { duplicates: _duplicates, author, ...details } = await $fetch<LookupDetails>(
      `${apiBase}/catalogue-lookup/${result.sourceId}`
    )
    emit('pick', { ...details, author: author ?? '' })
    results.value = null
    status.value = t('« {0} » est chargé. Relis la fiche, puis enregistre-la.', [details.title])
  } catch (error) {
    failure.value = readFailure(error)
  } finally {
    loadingId.value = null
  }
}
</script>

<template>
  <section class="lookup" aria-labelledby="lookup-title">
    <h2 id="lookup-title">{{ t('Remplir automatiquement') }}</h2>
    <p>{{ t('Cherche un titre : la fiche se remplit toute seule, et ses chapitres seront suivis.') }}</p>
    <form class="lookup__form" role="search" aria-labelledby="lookup-title" @submit.prevent="search">
      <AppInput v-model="query" :label="t('Titre à chercher')" type="search" autocomplete="off" />
      <AppButton type="submit" variant="outline" size="sm" :disabled="searching">
        {{ searching ? t('Recherche...') : t('Chercher') }}
      </AppButton>
    </form>
    <p class="lookup__status" role="status">{{ status }}</p>
    <p v-if="failure" class="lookup__failure" role="alert">{{ failure }}</p>
    <ul v-if="results?.length" class="lookup__results">
      <li v-for="result in results" :key="result.sourceId">
        <span>
          <strong>{{ result.title }}</strong>
          <span class="lookup__type">
            {{ [result.type, result.year].filter(Boolean).join(', ') }}
          </span>
        </span>
        <NuxtLink v-if="result.webtoonId" :to="`/catalogue/${result.webtoonId}`">
          {{ t('Déjà au catalogue') }}
        </NuxtLink>
        <AppButton
          v-else
          variant="outline"
          size="sm"
          :disabled="loadingId !== null"
          :aria-label="t('Utiliser {0}', [result.title])"
          @click="pick(result)"
        >
          {{ loadingId === result.sourceId ? t('Chargement...') : t('Utiliser') }}
        </AppButton>
      </li>
    </ul>
    <p class="lookup__credit">
      {{ t('Données de') }}
      <a href="https://www.mangaupdates.com" target="_blank" rel="noopener noreferrer">MangaUpdates</a>
      {{ t('et') }}
      <a href="https://mangadex.org" target="_blank" rel="noopener noreferrer">MangaDex</a>.
    </p>
  </section>
</template>

<style scoped>
.lookup {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  max-width: 720px;
  margin-bottom: var(--space-6);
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

.lookup__results {
  margin: 0;
  padding: 0;
  list-style: none;
}

.lookup__results li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-2) 0;
  overflow-wrap: anywhere;
}

.lookup__results li + li {
  border-top: 1px solid var(--color-line);
}

.lookup__type {
  display: block;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.lookup__results li > :last-child {
  flex-shrink: 0;
}

.lookup a {
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}

.lookup__credit {
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}
</style>
