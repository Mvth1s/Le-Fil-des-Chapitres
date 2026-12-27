<script setup lang="ts">
import { USER_WEBTOON_STATUSES } from '~/types/user-webtoon'
import type { GenreKind } from '~/types/webtoon'
import { STATUS_LABELS } from '~/utils/status-labels'
import {
  CATALOGUE_INCREMENT_STATUSES,
  canIncrementEntry,
  chapterProgressLabel,
} from '~/utils/chapter-increment'
import {
  NOT_IN_LIST,
  catalogueEntries,
  catalogueQuery,
  cataloguePageKey,
  queryValue,
  type CatalogueParam,
  type CataloguePage,
} from '~/utils/catalogue'

const apiBase = useApiBase()
const route = useRoute()
const router = useRouter()
// Visiteur sans session : catalogue en lecture seule, ni liste ni ajout.
const { user, isAdmin } = useAuth()
const signedOut = computed(() => user.value === null)

// Une page de fiches, filtree par le serveur. La requete suit l'adresse.
// Une cle par recherche : avec une cle fixe, Nuxt garderait la requete de la
// premiere page ouverte. Au retour rapide depuis une fiche, l'ancienne page
// peut encore exister, et la nouvelle ne suivrait plus ses propres filtres.
const apiQuery = computed(() => catalogueQuery(route.query))
const catalogueKey = computed(() => cataloguePageKey(apiQuery.value))
const { data: catalogue, status: loadStatus, error, refresh } = await useFetch<CataloguePage>(
  `${apiBase}/catalogue`,
  { key: catalogueKey, query: apiQuery }
)
const loading = computed(() => loadStatus.value === 'pending')
const results = computed(() => catalogue.value?.data ?? [])
const total = computed(() => catalogue.value?.meta.total ?? 0)

// Entrees de liste des fiches affichees : chip de statut, progression et +1
// (sur "a lire" et "en cours", issue #76).
const entries = computed({
  get: () => catalogueEntries(catalogue.value),
  set: (next) => {
    if (catalogue.value) catalogue.value = { ...catalogue.value, entries: next }
  },
})
const entryByWebtoonId = computed(
  () => new Map(entries.value.map((entry) => [entry.webtoonId, entry]))
)
// Lignes de la vue liste : l'entree est lue une seule fois par titre.
const tableRows = computed(() =>
  results.value.map((webtoon) => ({ webtoon, entry: entryByWebtoonId.value.get(webtoon.id) }))
)
const { increment, pendingIds } = useChapterIncrement(entries)
function handleIncrement(webtoonId: string) {
  const entry = entryByWebtoonId.value.get(webtoonId)
  if (entry) void increment(entry)
}

// Derniere adresse demandee : deux changements rapproches s'ajoutent, meme si
// la premiere navigation n'a pas encore abouti. Remplacee, pas empilee dans
// l'historique ; seul un changement de page y ajoute une etape (AppPagination).
let wanted = { ...route.query }
watch(
  () => route.query,
  (query) => {
    wanted = { ...query }
  }
)
function setParams(changes: Partial<Record<CatalogueParam | 'vue', string>>, keepPage = false) {
  wanted = { ...wanted }
  if (!keepPage) delete wanted.page
  for (const [name, value] of Object.entries(changes)) {
    if (value) wanted[name] = value
    else Reflect.deleteProperty(wanted, name)
  }
  void router.replace({ query: wanted })
}

// Champ de texte lie a l'adresse (?q= vient aussi de la recherche du header).
// La saisie est recopiee apres 300 ms. Le retour de notre propre navigation
// porte la derniere valeur ecrite : il est ignore, sinon il ecraserait la
// saisie en cours.
function textParam(name: 'q' | 'auteur') {
  const text = ref(queryValue(route.query, name))
  let last = text.value
  watch(
    () => queryValue(route.query, name),
    (value) => {
      if (value === last) return
      last = value
      text.value = value
    }
  )
  watch(useDebouncedRef(text, 300), (value) => {
    if (value === last) return
    last = value
    setParams({ [name]: value })
  })
  return text
}
const search = textParam('q')
const currentSearch = computed(() => queryValue(route.query, 'q').trim())
const author = textParam('auteur')

function choiceParam(name: CatalogueParam) {
  return computed({
    get: () => queryValue(route.query, name),
    set: (value) => {
      setParams({ [name]: value })
    },
  })
}
const genre = choiceParam('genre')
const theme = choiceParam('theme')
const audience = choiceParam('public')
const country = choiceParam('pays')
const status = choiceParam('statut')
const sort = choiceParam('tri')

// Seuls les genres, themes, publics et pays presents dans le catalogue.
function optionsOfKind(kind: GenreKind) {
  const options = (catalogue.value?.options.genres ?? [])
    .filter((option) => option.kind === kind)
    .map((option) => ({ value: option.slug, label: t(option.name) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'))
  return [{ value: '', label: t('Tous') }, ...options]
}
const genreOptions = computed(() => optionsOfKind('genre'))
const themeOptions = computed(() => optionsOfKind('theme'))
const audienceOptions = computed(() => optionsOfKind('public'))
const countryOptions = computed(() => [
  { value: '', label: t('Tous') },
  ...(catalogue.value?.options.countries ?? []).map((code) => ({
    value: code,
    label: t(COUNTRY_LABELS[code]),
  })),
])

const statusOptions = [
  { value: '', label: t('Tous les statuts') },
  ...USER_WEBTOON_STATUSES.map((value) => ({ value, label: t(STATUS_LABELS[value]) })),
  { value: NOT_IN_LIST, label: t('Pas dans ma liste') },
]

const sortOptions = [
  { value: '', label: t('Titre (A-Z)') },
  { value: 'recent', label: t("Date d'ajout (plus récent)") },
  { value: 'chapters', label: t('Nombre de chapitres') },
]

// Filtres replies sur telephone : leur nombre s'affiche sur le bouton.
const activeFilters = computed(
  () =>
    [author, theme, audience, country, status, sort].filter((param) => param.value !== '').length
)
const filtersOpen = ref(activeFilters.value > 0)
const hasActiveFilters = computed(
  () => search.value !== '' || genre.value !== '' || activeFilters.value > 0
)

function resetFilters() {
  search.value = ''
  author.value = ''
  setParams({ q: '', auteur: '', genre: '', theme: '', public: '', pays: '', statut: '', tri: '' })
}

// Vue grille / liste memorisee dans l'URL (?vue=liste) : survit au
// rechargement et au partage du lien, sans souci d'hydratation SSR.
const view = computed(() => (route.query.vue === 'liste' ? 'list' : 'grid'))
function setView(next: 'grid' | 'list') {
  setParams({ vue: next === 'list' ? 'liste' : '' }, true)
}

// Changement de page : retour en haut des resultats, clavier compris.
const resultsTitle = ref<HTMLElement | null>(null)
watch(
  () => catalogue.value?.meta.page,
  async (page, previous) => {
    if (page === undefined || previous === undefined) return
    await nextTick()
    resultsTitle.value?.focus({ preventScroll: true })
    resultsTitle.value?.scrollIntoView({ block: 'start' })
  }
)
</script>

<template>
  <main class="page">
    <AppPageHeader
      :eyebrow="t('La bibliothèque')"
      :title="t('Catalogue global')"
      :subtitle="
        signedOut
          ? t('Tous les webtoons référencés. Cherche par titre ou auteur, filtre par genre.')
          : t('Tous les webtoons référencés, qu\'ils soient dans ta liste ou non. Cherche par titre ou auteur, filtre par genre ou par statut.')
      "
    >
      <template v-if="!signedOut" #actions>
        <!-- Corbeille (roadmap etape 19) : webtoons supprimes, restaurables 30 jours.
             Reservee a l'administrateur (etape 25). -->
        <AppButton v-if="isAdmin" to="/catalogue/corbeille" variant="ghost" size="sm">
          {{ t('Corbeille') }}
        </AppButton>
        <AppButton to="/catalogue/new" class="cta">{{ t('Ajouter un webtoon') }}</AppButton>
      </template>
    </AppPageHeader>

    <p v-if="loading && !catalogue" class="text-secondary">{{ t('Chargement du catalogue...') }}</p>

    <div v-else-if="error" class="error-box">
      <p>{{ t('Impossible de charger le catalogue pour le moment.') }}</p>
      <AppButton variant="outline" size="sm" @click="refresh()">{{ t('Réessayer') }}</AppButton>
    </div>

    <div v-else-if="total === 0 && !hasActiveFilters" class="empty">
      <h2>{{ t('Le catalogue est vide') }}</h2>
      <template v-if="!signedOut">
        <p>{{ t('Ajoute un premier webtoon pour commencer à construire ta bibliothèque.') }}</p>
        <AppButton to="/catalogue/new" variant="outline" size="sm">{{ t('Ajouter un webtoon') }}</AppButton>
      </template>
    </div>

    <template v-else>
      <section class="filters" :aria-label="t('Recherche et filtres')">
        <div class="filters__rail">
          <div class="search">
            <label for="catalogue-search" class="sr-only">{{ t('Rechercher par titre, titre alternatif, auteur ou artiste') }}</label>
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
              id="catalogue-search"
              v-model="search"
              class="search__field"
              type="search"
              :placeholder="t('Titre ou auteur...')"
            >
          </div>
          <div class="chips chips--genres" role="group" :aria-label="t('Genre')">
            <button
              v-for="option in genreOptions"
              :key="option.value"
              type="button"
              class="chip"
              :aria-pressed="genre === option.value"
              @click="genre = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <button
          type="button"
          class="filters__toggle"
          :aria-expanded="filtersOpen"
          aria-controls="catalogue-filters"
          @click="filtersOpen = !filtersOpen"
        >
          {{ activeFilters > 0 ? t('Filtres et tri ({0})', [activeFilters]) : t('Filtres et tri') }}
        </button>
        <div id="catalogue-filters" class="filters__selects" :class="{ 'is-open': filtersOpen }">
          <AppSelect
            v-if="!signedOut"
            v-model="status"
            :label="t('Statut dans ma liste')"
            :options="statusOptions"
          />
          <AppSelect v-model="theme" :label="t('Thème')" :options="themeOptions" />
          <AppSelect v-model="audience" :label="t('Public')" :options="audienceOptions" />
          <AppSelect v-model="country" :label="t('Pays')" :options="countryOptions" />
          <AppInput
            v-model="author"
            :label="t('Auteur')"
            type="search"
            autocomplete="off"
            :placeholder="t('Tous les auteurs')"
          />
          <AppSelect v-model="sort" :label="t('Trier par')" :options="sortOptions" />
        </div>
      </section>
      <div class="toolbar">
        <p class="toolbar__count" aria-live="polite">
          {{ countLabel(total, 'titre', 'titres') }}
        </p>
        <div class="toolbar__actions">
          <AppButton v-if="hasActiveFilters" variant="ghost" size="sm" @click="resetFilters">
            {{ t('Réinitialiser') }}
          </AppButton>
          <div class="chips" role="group" :aria-label="t('Affichage')">
            <button
              type="button"
              class="chip"
              :aria-pressed="view === 'grid'"
              @click="setView('grid')"
            >
              {{ t('Grille') }}
            </button>
            <button
              type="button"
              class="chip"
              :aria-pressed="view === 'list'"
              @click="setView('list')"
            >
              {{ t('Liste') }}
            </button>
          </div>
        </div>
      </div>

      <h2 v-if="results.length" ref="resultsTitle" class="sr-only" tabindex="-1">{{ t('Titres') }}</h2>
      <p v-if="catalogue?.meta.approximate" class="approximate">
        {{ t('Aucun titre exact pour « {0} ». Voici les plus proches.', [currentSearch]) }}
      </p>
      <div v-if="results.length === 0" class="empty">
        <h2>{{ t('Aucun résultat') }}</h2>
        <p>{{ t('Aucun titre ne correspond à ces critères. Essaie un autre terme ou un autre filtre.') }}</p>
        <AppButton variant="outline" size="sm" @click="resetFilters">
          {{ t('Réinitialiser les filtres') }}
        </AppButton>
      </div>

      <div v-else-if="view === 'grid'" class="wt-grid" :aria-busy="loading">
        <WebtoonCard
          v-for="webtoon in results"
          :key="webtoon.id"
          :item="entryByWebtoonId.get(webtoon.id) ?? webtoon"
          :busy="pendingIds.has(entryByWebtoonId.get(webtoon.id)?.id ?? '')"
          :increment-statuses="CATALOGUE_INCREMENT_STATUSES"
          @increment="handleIncrement(webtoon.id)"
        />
      </div>

      <div
        v-else
        class="table-wrapper"
        tabindex="0"
        role="region"
        :aria-label="t('Liste des webtoons')"
      >
        <table class="table">
          <thead>
            <tr>
              <th scope="col"><span class="sr-only">{{ t('Couverture') }}</span></th>
              <th scope="col">{{ t('Titre') }}</th>
              <th scope="col">{{ t('Auteur') }}</th>
              <th scope="col">{{ t('Chapitres') }}</th>
              <th scope="col">{{ t('Genres') }}</th>
              <th v-if="!signedOut" scope="col">{{ t('Statut') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="{ webtoon, entry } in tableRows" :key="webtoon.id">
              <td class="table__cover">
                <AppCover :src="webtoon.coverUrl" :title="webtoon.title" :webtoon-id="webtoon.id" />
              </td>
              <td>
                <NuxtLink :to="`/catalogue/${webtoon.id}`" class="table__title">
                  {{ webtoon.title }}
                </NuxtLink>
              </td>
              <td class="table__author">{{ webtoon.author }}</td>
              <td>
                <span class="table__chapters">
                  <template v-if="entry">
                    <!-- Progression lue : "X / Y", "X" si le total est inconnu,
                         "X (Y parus)" au-dela des chapitres parus connus. -->
                    <span aria-live="polite">
                      {{ chapterProgressLabel(entry.chaptersRead, webtoon.chaptersTotal) }}
                    </span>
                    <ChapterIncrementButton
                      v-if="canIncrementEntry(entry, webtoon, CATALOGUE_INCREMENT_STATUSES)"
                      :title="webtoon.title"
                      :busy="pendingIds.has(entry.id)"
                      @increment="handleIncrement(webtoon.id)"
                    />
                  </template>
                  <template v-else>{{ webtoon.chaptersTotal ?? '-' }}</template>
                </span>
              </td>
              <td>
                <span class="table__tags">
                  <AppGenreTag
                    v-for="tag in webtoon.genres.slice(0, 4)"
                    :key="tag.id"
                    :name="tag.name"
                  />
                </span>
              </td>
              <td v-if="!signedOut">
                <AppStatusChip v-if="entry" :status="entry.status" />
                <span v-else class="table__none">{{ t('Pas dans ma liste') }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <AppPagination
        v-if="catalogue"
        :page="catalogue.meta.page"
        :last-page="catalogue.meta.lastPage"
      />
    </template>

    <CatalogueBeyond v-if="!signedOut && currentSearch.length > 1" :query="currentSearch" />
  </main>
</template>

<style scoped>
.approximate {
  margin: 0 0 var(--space-4);
}

/* Bouton dore, texte encre (V5) : 5.03:1, comme le hero de l'accueil. */
.page .cta {
  background-color: var(--color-accent);
  color: var(--color-on-accent);
}

.filters {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

/* .filter-rail du UI kit : recherche, puces de genre ; retour a la
   ligne. Sur mobile, une seule rangee qui defile : une vingtaine de genres
   repousseraient les resultats hors de l'ecran. */
.filters__rail {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.search {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex: 0 1 300px;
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

/* 16px : evite le zoom automatique de Safari iOS au focus. Le contour de
   focus est porte par .search (focus-within). */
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

/* Telephone seulement : les filtres repousseraient les resultats hors de l'ecran. */
.filters__toggle {
  display: none;
  align-items: center;
  align-self: flex-start;
  min-height: 44px;
  padding: 0 var(--space-4);
  font-family: var(--font-body);
  font-size: var(--fs-small);
  font-weight: 600;
  color: var(--color-text);
  background-color: var(--color-surface);
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-md);
  cursor: pointer;
}


.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

/* .filter-chip du UI kit en 14px (V5). Actif : dore + texte encre (5.03:1)
   et gras, pour ne pas distinguer l'etat par la seule couleur. */
.chip {
  min-height: 44px;
  padding: 0 var(--space-4);
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-pill);
  background-color: var(--color-surface);
  font-family: var(--font-body);
  font-size: var(--fs-small);
  color: var(--color-text);
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease;
}

.chip:hover {
  border-color: var(--color-accent-shade);
}

.chip[aria-pressed='true'] {
  background-color: var(--color-accent);
  border-color: var(--color-accent-shade);
  color: var(--color-on-accent);
  font-weight: 700;
}

.filters__selects {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: var(--space-3) var(--space-4);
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

.toolbar__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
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

.table-wrapper {
  overflow-x: auto;
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

/* Zone defilable au clavier (tabindex) : contour de focus explicite. */
.table-wrapper:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--fs-small);
}

.table th,
.table td {
  text-align: left;
  vertical-align: middle;
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-line-soft);
}

.table th {
  font-weight: 400;
  font-style: italic;
  letter-spacing: var(--letter-tag);
  text-transform: uppercase;
  color: var(--color-text-soft);
  white-space: nowrap;
}

.table tbody tr:last-child td {
  border-bottom: 0;
}

.table__cover {
  width: 64px;
}

.table__cover :deep(.app-cover) {
  width: 40px;
  border-radius: var(--radius-xs);
}

.table__title {
  font-weight: 600;
  color: var(--color-text);
}

.table__author,
.table__none {
  font-style: italic;
  color: var(--color-text-soft);
}

.table__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

.table__chapters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

@media (max-width: 639px) {

  .search {
    flex-basis: 100%;
  }

  .filters__toggle {
    display: inline-flex;
  }

  .filters__selects:not(.is-open) {
    display: none;
  }

  /* Deux colonnes : six listes empilees cacheraient les resultats. */
  .filters__selects {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .chips--genres {
    flex-wrap: nowrap;
    width: 100%;
    /* Place pour le contour de focus, coupe sinon par overflow. */
    padding: 4px;
    overflow-x: auto;
  }

  .chips--genres .chip {
    flex-shrink: 0;
  }
}
</style>
