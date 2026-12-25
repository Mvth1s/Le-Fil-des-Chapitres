<script setup lang="ts">
import type { TagWithCount } from '~/types/tag'
import type { UserWebtoon, UserWebtoonStatus } from '~/types/user-webtoon'
import {
  filterAndSortReadingList,
  parseStatusQuery,
  STATUS_QUERY_KEY,
} from '~/utils/reading-list'

const apiBase = useApiBase()
// Requetes en parallele. Cles stables, independantes de l'URL (voir
// catalogue/index.vue) : partagees entre le SSR et l'hydratation, et avec
// pages/liste/tags.vue. Un echec du chargement des tags ne bloque pas la
// liste : le filtre par tag est simplement masque.
const [{ data: entries, pending, error, refresh }, { data: userTags }] = await Promise.all([
  useFetch<UserWebtoon[]>(`${apiBase}/user/list`, { key: 'user-list' }),
  useFetch<TagWithCount[]>(`${apiBase}/user/tags`, { key: 'user-tags' }),
])

// Onglets de statut (decision V7), dans l'ordre du UI kit. '' = tous.
const tabs: Array<{ value: UserWebtoonStatus | ''; label: string; empty: string }> = [
  { value: '', label: t('Tous'), empty: '' },
  { value: 'reading', label: t('En cours'), empty: t('Aucune lecture en cours') },
  { value: 'completed', label: t('Terminés'), empty: t('Aucun titre terminé') },
  { value: 'on_hold', label: t('En pause'), empty: t('Aucun titre en pause') },
  { value: 'plan_to_read', label: t('À lire'), empty: t('Aucun titre à lire') },
  { value: 'dropped', label: t('Abandonnés'), empty: t('Aucun titre abandonné') },
]
// Onglet actif synchronise avec ?statut= (raccourci "Reprendre ma lecture"
// de l'application installee, roadmap etape 23) : lu au chargement et a
// chaque changement d'URL, recopie dans l'URL par replace au clic (pas
// d'entree d'historique par onglet).
const route = useRoute()
const router = useRouter()
const statusFilter = ref<UserWebtoonStatus | ''>(parseStatusQuery(route.query[STATUS_QUERY_KEY]))
watch(
  () => route.query[STATUS_QUERY_KEY],
  (value) => {
    statusFilter.value = parseStatusQuery(value)
  }
)
function selectTab(value: UserWebtoonStatus | '') {
  statusFilter.value = value
  if (parseStatusQuery(route.query[STATUS_QUERY_KEY]) === value) return
  void router.replace({ query: { ...route.query, [STATUS_QUERY_KEY]: value || undefined } })
}
const activeTab = computed(() => tabs.find((tab) => tab.value === statusFilter.value) ?? tabs[0]!)

// Compteurs sur la liste complete, avant recherche et autres filtres.
const tabCounts = computed(() => {
  const counts: Record<string, number> = { '': entries.value?.length ?? 0 }
  for (const entry of entries.value ?? []) counts[entry.status] = (counts[entry.status] ?? 0) + 1
  return counts
})

// Filtrage et tri cote client (liste personnelle, petite) : logique dans
// utils/reading-list.ts, fonction pure testable.
const filters = useState(LIST_FILTERS_KEY, emptyListFilters)
const { search, genreFilter, tagFilter, minRatingFilter, sort } = toRefs(filters.value)
const debouncedSearch = useDebouncedRef(search, 300)

const minRatingOptions = [
  { value: '', label: t('Toutes les notes') },
  ...[5, 6, 7, 8, 9].map((n) => ({ value: String(n), label: t('{0} et plus', [n]) })),
]

const sortOptions = [
  { value: 'title', label: t('Titre (A-Z)') },
  { value: 'title-desc', label: t('Titre (Z-A)') },
  { value: 'recent', label: t("Date d'ajout (plus récent d'abord)") },
  { value: 'oldest', label: t("Date d'ajout (plus ancien d'abord)") },
  { value: 'rating', label: t('Note (décroissante)') },
  { value: 'rating-asc', label: t('Note (croissante)') },
  { value: 'progress', label: t('Progression (%)') },
  { value: 'unread', label: t('Chapitres à lire') },
]

// Les genres proposes au filtre sont ceux presents dans la liste de
// l'utilisateur, pas le referentiel complet : inutile de proposer un genre
// qui ne donnerait jamais aucun resultat.
const genreFilterOptions = computed(() => {
  const seen = new Map<string, string>()
  for (const entry of entries.value ?? []) {
    for (const genre of entry.webtoon.genres) {
      seen.set(genre.id, t(genre.name))
    }
  }
  return [
    { value: '', label: t('Tous') },
    ...[...seen.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'fr'))
      .map(([value, label]) => ({ value, label })),
  ]
})

// Tous les tags de l'utilisateur, meme sans entree : un tag tout juste cree
// doit pouvoir etre choisi (la vue vide propose alors de reinitialiser).
const tagFilterOptions = computed(() => [
  { value: '', label: t('Tous les tags') },
  ...(userTags.value ?? []).map((tag) => ({ value: tag.id, label: tag.name })),
])

// Tags proposes dans la modale d'edition. Repli sur les tags de l'entree si
// la liste n'a pas pu etre chargee : ils restent coches et donc conserves.
const formTags = computed(() => userTags.value ?? editTarget.value?.tags ?? [])

const filteredEntries = computed(() =>
  filterAndSortReadingList(entries.value ?? [], {
    search: debouncedSearch.value,
    status: statusFilter.value,
    genreId: genreFilter.value,
    tagId: tagFilter.value,
    minRating: minRatingFilter.value === '' ? null : Number(minRatingFilter.value),
    sort: sort.value,
  })
)

// L'onglet n'est pas un filtre a reinitialiser : c'est la vue choisie.
const hasActiveFilters = computed(
  () =>
    !!(
      search.value ||
      genreFilter.value ||
      tagFilter.value ||
      minRatingFilter.value ||
      sort.value !== 'title'
    )
)

function resetFilters() {
  Object.assign(filters.value, emptyListFilters())
}

// "+1 chapitre" partage avec l'accueil et le catalogue. pendingIds sert aussi
// a l'edition : une seule requete a la fois par entree.
const { increment, pendingIds } = useChapterIncrement(entries)

const pageRef = ref<HTMLElement | null>(null)
const announcement = ref('')

function indexInView(id: string) {
  return filteredEntries.value.findIndex((entry) => entry.id === id)
}

// Le bouton qui avait le focus a disparu (carte sortie de la vue apres
// edition, +1 ou retrait ; ou +1 masque a la fin de la lecture) : focus sur le
// lien titre de la carte a cet index (ou la precedente), sinon sur l'onglet
// actif, sinon sur l'action de l'etat vide.
async function focusCardAt(index: number, message: string) {
  announcement.value = message
  await nextTick()
  const root = pageRef.value
  const cards = root?.querySelectorAll<HTMLElement>('.wt-card__open') ?? []
  const target =
    cards[index] ??
    cards[index - 1] ??
    root?.querySelector<HTMLElement>('.tab[aria-pressed="true"], .empty a, .empty button')
  target?.focus()
}

async function handleIncrement(entry: UserWebtoon) {
  const index = indexInView(entry.id)
  const updated = await increment(entry)
  // Toujours "reading" : le bouton +1 est encore la, le focus aussi.
  if (!updated || updated.status === 'reading') return
  const newIndex = indexInView(entry.id)
  await focusCardAt(
    newIndex === -1 ? index : newIndex,
    newIndex === -1
      ? t("{0} : {1}, retiré de l'onglet {2}.", [entry.webtoon.title, t(STATUS_LABELS[updated.status]).toLowerCase(), activeTab.value.label])
      : t('{0} : {1}.', [entry.webtoon.title, t(STATUS_LABELS[updated.status]).toLowerCase()])
  )
}

// Edition d'une entree (US-07) : modale ouverte par le crayon de la
// carte. Memes champs que le bloc "Ma liste" de la fiche.
const editOpen = ref(false)
const editTarget = ref<UserWebtoon | null>(null)
const { errors: editErrors, globalError: editGlobalError, saving, removing, resetErrors, save, remove } =
  useReadingEntryEdit(entries, pendingIds)

function openEdit(entry: UserWebtoon) {
  editTarget.value = entry
  resetErrors()
  editOpen.value = true
}

async function handleEditSubmit(payload: ReadingEntryPayload) {
  if (!editTarget.value) return
  const { id, webtoon } = editTarget.value
  const index = indexInView(id)
  if (!(await save(editTarget.value, payload))) return
  editOpen.value = false
  if (indexInView(id) === -1) {
    await focusCardAt(index, t('{0} ne figure plus dans cette vue.', [webtoon.title]))
  }
}

// Retrait de la liste (US-08), demande depuis la modale d'edition.
const removeOpen = ref(false)

// Une modale a la fois (le piege a focus de chacune ecoute document) : on
// ferme l'edition, qui rend le focus a la carte, avant d'ouvrir la
// confirmation, qui le rendra a son tour a la carte en cas d'annulation.
async function askRemove() {
  editOpen.value = false
  await nextTick()
  removeOpen.value = true
}

async function handleRemove() {
  if (!editTarget.value) return
  const index = indexInView(editTarget.value.id)
  if (!(await remove(editTarget.value))) return
  removeOpen.value = false
  await focusCardAt(index, '')
}
</script>

<template>
  <main ref="pageRef" class="page">
    <AppPageHeader
      :eyebrow="t('Ton fil')"
      :title="t('Ma liste')"
      :subtitle="t('Ta progression, tes statuts, tes notes. Le bouton +1 chapitre met à jour ton avancée en un clic ; le crayon modifie le reste.')"
    >
      <template #actions>
        <AppButton to="/liste/tags" variant="outline" size="sm">{{ t('Gérer mes tags') }}</AppButton>
        <AppButton to="/liste/donnees" variant="outline" size="sm">{{ t('Mes données') }}</AppButton>
        <AppButton to="/liste/sites" variant="outline" size="sm">{{ t('Mes sites de lecture') }}</AppButton>
      </template>
    </AppPageHeader>

    <p v-if="pending" class="text-secondary">{{ t('Chargement de la liste...') }}</p>

    <div v-else-if="error" class="error-box">
      <p>{{ t('Impossible de charger la liste pour le moment.') }}</p>
      <AppButton variant="outline" size="sm" @click="refresh()">{{ t('Réessayer') }}</AppButton>
    </div>

    <div v-else-if="entries?.length === 0" class="empty">
      <h2>{{ t('Ta liste est vide') }}</h2>
      <p>{{ t('Ajoute des webtoons depuis le catalogue pour suivre ta progression.') }}</p>
      <AppButton to="/catalogue" variant="outline" size="sm">{{ t('Parcourir le catalogue') }}</AppButton>
    </div>

    <template v-else>
      <!-- Groupe de boutons aria-pressed, comme les puces du catalogue : un
           filtre de la grille, pas des panneaux distincts (pas de tablist). -->
      <div class="tabs" role="group" :aria-label="t('Statut')">
        <button
          v-for="tab in tabs"
          :key="tab.value"
          type="button"
          class="tab"
          :aria-pressed="statusFilter === tab.value"
          @click="selectTab(tab.value)"
        >
          {{ tab.label }}
          <span class="tab__count">{{ tabCounts[tab.value] ?? 0 }}</span>
        </button>
      </div>

      <section
        class="filters"
        :class="{ 'filters--tags': userTags?.length }"
        :aria-label="t('Recherche, filtres et tri')"
      >
        <div class="search">
          <label for="list-search" class="sr-only">{{ t('Rechercher par titre ou auteur') }}</label>
          <svg
            class="search__icon"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            id="list-search"
            v-model="search"
            class="search__field"
            type="search"
            :placeholder="t('Titre ou auteur...')"
          >
        </div>
        <AppSelect v-model="genreFilter" :label="t('Genre ou thème')" :options="genreFilterOptions" />
        <AppSelect
          v-if="userTags?.length"
          v-model="tagFilter"
          :label="t('Tag')"
          :options="tagFilterOptions"
        />
        <AppSelect v-model="minRatingFilter" :label="t('Note minimale')" :options="minRatingOptions" />
        <AppSelect v-model="sort" :label="t('Trier par')" :options="sortOptions" />
      </section>

      <div class="toolbar">
        <p class="toolbar__count" aria-live="polite">
          {{ countLabel(filteredEntries.length, 'titre', 'titres') }}
        </p>
        <AppButton v-if="hasActiveFilters" variant="ghost" size="sm" @click="resetFilters">
          {{ t('Réinitialiser') }}
        </AppButton>
      </div>
      <p class="sr-only" aria-live="polite">{{ announcement }}</p>

      <h2 v-if="filteredEntries.length" class="sr-only">{{ t('Titres') }}</h2>
      <div v-if="!tabCounts[statusFilter]" class="empty">
        <h2>{{ activeTab.empty }}</h2>
        <p>{{ t("Aucun webtoon de ta liste n'a ce statut pour le moment.") }}</p>
      </div>

      <div v-else-if="filteredEntries.length === 0" class="empty">
        <h2>{{ t('Aucun résultat') }}</h2>
        <p>{{ t('Aucun titre ne correspond à ces critères. Essaie un autre terme ou un autre filtre.') }}</p>
        <AppButton variant="outline" size="sm" @click="resetFilters">
          {{ t('Réinitialiser les filtres') }}
        </AppButton>
      </div>

      <div v-else class="wt-grid">
        <WebtoonCard
          v-for="entry in filteredEntries"
          :key="entry.id"
          :item="entry"
          editable
          :busy="pendingIds.has(entry.id)"
          @edit="openEdit(entry)"
          @increment="handleIncrement(entry)"
        />
      </div>
    </template>

    <AppModal v-model:open="editOpen" :persistent="saving">
      <template #title>{{ t('Modifier ma lecture') }}</template>
      <template v-if="editTarget">
        <p class="text-secondary modal-subtitle">{{ editTarget.webtoon.title }}</p>
        <ReadingEntryForm
          :key="editTarget.id"
          :entry="editTarget"
          :tags="formTags"
          :errors="editErrors"
          :global-error="editGlobalError"
          :submitting="saving"
          @submit="handleEditSubmit"
          @cancel="editOpen = false"
        />
        <div class="modal-extra">
          <AppButton variant="ghost" size="sm" :aria-disabled="saving" @click="!saving && askRemove()">
            {{ t('Retirer de ma liste') }}
          </AppButton>
        </div>
      </template>
    </AppModal>

    <RemoveFromListModal
      v-model:open="removeOpen"
      :title="editTarget?.webtoon.title"
      :removing="removing"
      @confirm="handleRemove"
    />
  </main>
</template>

<style scoped>
/* .tabs du UI kit : onglets soulignes. Compteur en 14px (V5, 12px dans le kit). */
.tabs {
  display: flex;
  flex-wrap: wrap;
  margin-bottom: var(--space-5);
  border-bottom: 1px solid var(--color-line);
}

.tab {
  margin-bottom: -1px;
  padding: var(--space-3) 18px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  font-family: var(--font-body);
  font-size: var(--fs-small);
  color: var(--color-text-soft);
  cursor: pointer;
  transition: color 120ms ease;
}

.tab:hover {
  color: var(--color-text);
}

.tab:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: -2px;
}

/* Actif : souligne dore et texte encre en gras, pas la seule couleur. */
.tab[aria-pressed='true'] {
  border-bottom-color: var(--color-accent);
  color: var(--color-text);
  font-weight: 700;
}

.tab__count {
  margin-left: 6px;
  font-style: italic;
  font-weight: 400;
  color: var(--color-text-soft);
}

.filters {
  display: grid;
  grid-template-columns: minmax(240px, 2fr) repeat(3, minmax(160px, 1fr));
  align-items: end;
  gap: var(--space-3) var(--space-4);
}

/* Champ de recherche en pilule, comme le catalogue. */
.search {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-pill);
  background-color: var(--color-surface);
  color: var(--color-text-soft);
}

.search:focus-within {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.search__icon {
  flex-shrink: 0;
}

/* 16px : evite le zoom automatique de Safari iOS au focus. */
.search__field {
  flex: 1;
  align-self: stretch;
  min-height: 42px;
  min-width: 0;
  border: 0;
  background: none;
  font-family: var(--font-body);
  font-size: 1rem;
  color: var(--color-text);
}

.search__field:focus-visible {
  outline: none;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin: var(--space-5) 0;
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-line);
}

.toolbar__count {
  margin: 0;
  font-size: var(--fs-small);
  font-style: italic;
  color: var(--color-text-soft);
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-6);
  text-align: center;
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.empty h2 {
  margin: 0;
  font-size: var(--fs-h3);
}

.empty p {
  max-width: 380px;
  margin: 0 0 var(--space-2);
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.error-box {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
}

.modal-subtitle {
  margin: 0 0 var(--space-4);
}

.modal-extra {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  margin-top: var(--space-5);
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-line);
}

.filters--tags {
  grid-template-columns: minmax(220px, 2fr) repeat(4, minmax(140px, 1fr));
}

@media (max-width: 1023px) {
  .filters,
  .filters--tags {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .search {
    grid-column: 1 / -1;
  }
}

@media (max-width: 639px) {
  .filters {
    grid-template-columns: 1fr;
  }

  .tab {
    padding: var(--space-2) var(--space-3);
  }
}
</style>
