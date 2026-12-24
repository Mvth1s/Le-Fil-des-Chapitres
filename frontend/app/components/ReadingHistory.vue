<script setup lang="ts">
import type { ReadingLog, ReadingLogPage } from '~/types/reading-log'

/*
 * Historique de lecture d'une entree de liste (roadmap etape 14) : frise des
 * dernieres progressions, du plus recent au plus ancien. Charge cote client
 * uniquement (onMounted) : la date affichee ne peut pas differer entre le
 * rendu serveur et l'hydratation. Recharge la premiere page quand
 * chaptersRead change (ex. "+1 chapitre" sur la meme fiche).
 */
const props = defineProps<{
  entryId: string
  chaptersRead: number
}>()

const apiBase = useApiBase()
const logs = ref<ReadingLog[]>([])
const currentPage = ref(0)
const lastPage = ref(0)
const loading = ref(false)
const failed = ref(false)
const itemRefs = ref<HTMLElement[]>([])
// Numero de la derniere requete lancee : une reponse plus ancienne est
// ignoree. Cas vise : "Voir plus" encore en vol quand un rechargement de la
// page 1 part (chaptersRead a change) ; sans ce garde, la page 2 obsolete
// serait ajoutee a la nouvelle page 1.
let latestRequest = 0

const hasMore = computed(() => currentPage.value < lastPage.value)

async function load(page: number) {
  const requestId = ++latestRequest
  loading.value = true
  failed.value = false
  try {
    const result = await $fetch<ReadingLogPage>(`${apiBase}/user/list/${props.entryId}/history`, {
      query: { page, limit: READING_HISTORY_PAGE_SIZE },
    })
    if (requestId !== latestRequest) return 0
    logs.value = page === 1 ? result.data : [...logs.value, ...result.data]
    currentPage.value = result.meta.currentPage
    lastPage.value = result.meta.lastPage
    return result.data.length
  } catch {
    if (requestId === latestRequest) failed.value = true
    return 0
  } finally {
    if (requestId === latestRequest) loading.value = false
  }
}

// "Voir plus" : le focus passe sur la premiere ligne ajoutee, sinon il
// serait perdu si le bouton disparait (derniere page atteinte).
async function loadMore() {
  if (loading.value) return
  const firstNewIndex = logs.value.length
  const added = await load(currentPage.value + 1)
  if (added > 0) {
    await nextTick()
    itemRefs.value[firstNewIndex]?.focus()
  }
}

onMounted(() => load(1))
watch(
  () => [props.entryId, props.chaptersRead],
  () => load(1)
)
</script>

<template>
  <section class="history" aria-labelledby="history-title">
    <h2 id="history-title" class="history__title">{{ t('Historique de lecture') }}</h2>

    <p v-if="loading && logs.length === 0" class="history__muted" role="status">{{ t('Chargement...') }}</p>
    <div v-else-if="failed && logs.length === 0" class="history__error" role="alert">
      <p>{{ t("Impossible de charger l'historique pour le moment.") }}</p>
      <AppButton variant="outline" size="sm" @click="load(1)">{{ t('Réessayer') }}</AppButton>
    </div>
    <p v-else-if="logs.length === 0" class="history__muted">
      {{ t("Aucune progression enregistrée pour l'instant.") }}
    </p>

    <template v-else>
      <ol class="history__list">
        <li v-for="log in logs" :key="log.id" ref="itemRefs" class="history__item" tabindex="-1">
          <time class="history__date" :datetime="log.createdAt">
            {{ formatReadingLogDate(log.createdAt) }}
          </time>
          <span class="history__change">
            {{ t('Ch. {0}', [log.chaptersBefore]) }} <span aria-hidden="true">&rarr;</span
            ><span class="sr-only">{{ t('à') }}</span>
            {{ log.chaptersAfter }}
          </span>
        </li>
      </ol>
      <p v-if="failed" class="history__muted" role="alert">
        {{ t('Le chargement de la suite a échoué. Réessaie dans un instant.') }}
      </p>
      <AppButton
        v-if="hasMore"
        variant="outline"
        size="sm"
        class="history__more"
        :aria-disabled="loading"
        @click="loadMore"
      >
        {{ loading ? t('Chargement...') : t('Voir plus') }}
      </AppButton>
    </template>
  </section>
</template>

<style scoped>
.history {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  max-width: 560px;
  padding: var(--space-5);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.history__title {
  margin: 0;
  font-size: var(--fs-h3);
}

/* --color-text-soft sur blanc : 6.9:1. */
.history__muted,
.history__date {
  margin: 0;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

/* Frise : le "fil dore" (--color-accent) relie les progressions. */
.history__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0 0 0 var(--space-5);
  list-style: none;
  border-left: 2px solid var(--color-accent);
}

.history__item {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-1) var(--space-3);
  border-radius: var(--radius-md);
}

/* Point de la frise, centre sur le fil. */
.history__item::before {
  content: '';
  position: absolute;
  top: 0.45em;
  left: calc(-1 * var(--space-5) - 6px);
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background-color: var(--color-surface);
  border: 2px solid var(--color-accent);
}

.history__change {
  font-size: var(--fs-body);
  color: var(--color-text);
}

.history__more {
  align-self: flex-start;
}

.history__error {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
}

.history__error p {
  margin: 0;
}
</style>
