<script setup lang="ts">
import { ORIGIN_COUNTRIES, type GenreKind, type OriginCountry, type Webtoon } from '~/types/webtoon'
import { USER_WEBTOON_STATUSES, type UserWebtoon } from '~/types/user-webtoon'
import { STATUS_LABELS } from '~/utils/status-labels'
import {
  CATALOGUE_INCREMENT_STATUSES,
  canIncrementEntry,
  chapterProgressLabel,
} from '~/utils/chapter-increment'
import {
  NOT_IN_LIST,
  filterAndSortWebtoons,
  type CatalogueCriteria,
  type CatalogueSort,
} from '~/utils/catalogue'

const apiBase = useApiBase()
// Visiteur sans session : catalogue en lecture seule, ni liste ni ajout.
const { user, isAdmin } = useAuth()
const signedOut = computed(() => user.value === null)
// Les deux appels sont lances en parallele (Promise.all) plutot qu'en serie.
const [
  { data: webtoons, pending, error, refresh },
  // Statut de lecture par webtoon, pour le filtre "statut". Un echec de cet
  // appel ne bloque pas le catalogue : seul le filtre de statut est desactive.
  { data: entries, error: listError },
] = await Promise.all([
  useFetch<Webtoon[]>(`${apiBase}/webtoons`, {
    // Cle explicite : par defaut useFetch derive sa cle de l'URL. L'URL est
    // aujourd'hui identique en SSR et dans le navigateur ("/api", voir
    // useApiBase()), mais une cle stable garantit que le client retrouve
    // toujours les donnees transferees par le SSR (sinon "Hydration node
    // mismatch").
    key: 'webtoons-list',
  }),
  useFetch<UserWebtoon[]>(`${apiBase}/user/list`, {
    key: 'user-list',
    immediate: !signedOut.value,
  }),
])
const statusByWebtoonId = computed(
  () => new Map((entries.value ?? []).map((entry) => [entry.webtoonId, entry.status]))
)
// Entree de liste par webtoon : carte de la vue grille (chip de statut,
// progression, +1) et colonne "Chapitres" de la vue liste. Le +1 est propose
// sur les titres "a lire" et "en cours" (issue #76), sans appel backend
// supplementaire : catalogue et liste sont croises ici via webtoonId.
const entryByWebtoonId = computed(
  () => new Map((entries.value ?? []).map((entry) => [entry.webtoonId, entry]))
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

// Filtrage cote client : le catalogue est petit (usage personnel), un
// filtrage serveur n'apporterait rien.
const route = useRoute()
const router = useRouter()

// Recherche lue dans ?q= (recherche globale du header, decision V8) au
// chargement et a chaque changement d'URL ; en retour, la saisie (debouncee)
// est recopiee dans l'URL par replace, sans empiler d'historique.
function queryText(): string {
  return typeof route.query.q === 'string' ? route.query.q : ''
}
const search = ref(queryText())
const debouncedSearch = useDebouncedRef(search, 300)
// Derniere valeur de q ecrite (ou recue) par la page. Le retour de notre
// propre replace porte cette valeur : on l'ignore, sans ecraser la saisie en
// cours. Comparer a queryText() ne suffit pas : tant que replace n'a pas
// abouti, l'URL porte encore l'ancienne valeur (ex. "abc" tape puis efface
// avant la fin de la navigation : l'effacement etait perdu). Un replace
// interrompu par le suivant est annule par vue-router : pas de retour perime.
let lastQ = queryText()
watch(
  () => route.query.q,
  () => {
    const q = queryText()
    if (q === lastQ) return
    lastQ = q
    search.value = q
  }
)
watch(debouncedSearch, (value) => {
  if (value === lastQ) return
  lastQ = value
  void router.replace({ query: { ...route.query, q: value || undefined } })
})
const genreId = ref('')
const themeId = ref('')
const audienceId = ref('')
const country = ref<OriginCountry | ''>('')
const status = ref<CatalogueCriteria['status']>('')
const author = ref('')
const sort = ref<CatalogueSort>('title')

// Seuls les genres, themes, publics et pays presents dans le catalogue.
function optionsOfKind(kind: GenreKind) {
  const genres = new Map<string, string>()
  for (const webtoon of webtoons.value ?? []) {
    for (const genre of webtoon.genres) {
      if (genre.kind === kind) genres.set(genre.id, t(genre.name))
    }
  }
  const options = [...genres]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'))
  return [{ value: '', label: t('Tous') }, ...options]
}
const genreOptions = computed(() => optionsOfKind('genre'))
const themeOptions = computed(() => optionsOfKind('theme'))
const audienceOptions = computed(() => optionsOfKind('public'))
const countryOptions = computed(() => [
  { value: '', label: t('Tous') },
  ...ORIGIN_COUNTRIES.filter((code) =>
    webtoons.value?.some((webtoon) => webtoon.originCountry === code)
  ).map((code) => ({ value: code, label: t(COUNTRY_LABELS[code]) })),
])

const authorOptions = computed(() => {
  const authors = [...new Set((webtoons.value ?? []).map((webtoon) => webtoon.author))]
  authors.sort((a, b) => a.localeCompare(b, 'fr'))
  return [
    { value: '', label: t('Tous les auteurs') },
    ...authors.map((name) => ({ value: name, label: name })),
  ]
})

const statusOptions = [
  { value: '', label: t('Tous les statuts') },
  ...USER_WEBTOON_STATUSES.map((value) => ({ value, label: t(STATUS_LABELS[value]) })),
  { value: NOT_IN_LIST, label: t('Pas dans ma liste') },
]

const sortOptions = [
  { value: 'title', label: t('Titre (A-Z)') },
  { value: 'recent', label: t("Date d'ajout (plus récent)") },
  { value: 'chapters', label: t('Nombre de chapitres') },
]

const results = computed(() =>
  filterAndSortWebtoons(
    webtoons.value ?? [],
    {
      search: debouncedSearch.value,
      genreId: genreId.value,
      themeId: themeId.value,
      audienceId: audienceId.value,
      country: country.value,
      status: status.value,
      author: author.value,
      sort: sort.value,
    },
    statusByWebtoonId.value
  )
)

const hasActiveFilters = computed(
  () =>
    !!(
      search.value ||
      genreId.value ||
      themeId.value ||
      audienceId.value ||
      country.value ||
      status.value ||
      author.value ||
      sort.value !== 'title'
    )
)

function resetFilters() {
  search.value = ''
  genreId.value = ''
  themeId.value = ''
  audienceId.value = ''
  country.value = ''
  status.value = ''
  author.value = ''
  sort.value = 'title'
}

// Vue grille / liste memorisee dans l'URL (?vue=liste) : survit au
// rechargement et au partage du lien, sans souci d'hydratation SSR.
const view = computed(() => (route.query.vue === 'liste' ? 'list' : 'grid'))
function setView(next: 'grid' | 'list') {
  // q depuis lastQ : un replace de recherche encore en cours n'est pas perdu.
  void router.replace({
    query: { ...route.query, q: lastQ || undefined, vue: next === 'list' ? 'liste' : undefined },
  })
}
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
        <AppButton v-if="isAdmin" to="/catalogue/sites" variant="ghost" size="sm">
          {{ t('Sites de lecture') }}
        </AppButton>
        <AppButton to="/catalogue/new" class="cta">{{ t('Ajouter un webtoon') }}</AppButton>
      </template>
    </AppPageHeader>

    <p v-if="pending" class="text-secondary">{{ t('Chargement du catalogue...') }}</p>

    <div v-else-if="error" class="error-box">
      <p>{{ t('Impossible de charger le catalogue pour le moment.') }}</p>
      <AppButton variant="outline" size="sm" @click="refresh()">{{ t('Réessayer') }}</AppButton>
    </div>

    <div v-else-if="webtoons?.length === 0" class="empty">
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
          <span class="filters__divider" aria-hidden="true" />
          <div class="chips chips--genres" role="group" :aria-label="t('Genre')">
            <button
              v-for="option in genreOptions"
              :key="option.value"
              type="button"
              class="chip"
              :aria-pressed="genreId === option.value"
              @click="genreId = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <div class="filters__selects">
          <AppSelect
            v-if="!signedOut"
            v-model="status"
            :label="t('Statut dans ma liste')"
            :options="statusOptions"
            :disabled="!!listError"
          />
          <AppSelect v-model="themeId" :label="t('Thème')" :options="themeOptions" />
          <AppSelect v-model="audienceId" :label="t('Public')" :options="audienceOptions" />
          <AppSelect v-model="country" :label="t('Pays')" :options="countryOptions" />
          <AppSelect v-model="author" :label="t('Auteur')" :options="authorOptions" />
          <AppSelect v-model="sort" :label="t('Trier par')" :options="sortOptions" />
        </div>
      </section>
      <p v-if="listError" class="text-secondary" role="status">
        {{ t('Liste de lecture indisponible : le filtre par statut est désactivé.') }}
      </p>

      <div class="toolbar">
        <p class="toolbar__count" aria-live="polite">
          {{ countLabel(results.length, 'titre', 'titres') }}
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

      <h2 v-if="results.length" class="sr-only">{{ t('Titres') }}</h2>
      <div v-if="results.length === 0" class="empty">
        <h2>{{ t('Aucun résultat') }}</h2>
        <p>{{ t('Aucun titre ne correspond à ces critères. Essaie un autre terme ou un autre filtre.') }}</p>
        <AppButton variant="outline" size="sm" @click="resetFilters">
          {{ t('Réinitialiser les filtres') }}
        </AppButton>
      </div>

      <div v-else-if="view === 'grid'" class="wt-grid">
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
                    v-for="genre in webtoon.genres.slice(0, 4)"
                    :key="genre.id"
                    :name="genre.name"
                  />
                </span>
              </td>
              <td v-if="!signedOut">
                <AppStatusChip
                  v-if="statusByWebtoonId.get(webtoon.id)"
                  :status="statusByWebtoonId.get(webtoon.id)!"
                />
                <!-- Liste non chargee : statut inconnu, pas "hors liste". -->
                <span v-else-if="listError" class="table__none">-</span>
                <span v-else class="table__none">{{ t('Pas dans ma liste') }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </main>
</template>

<style scoped>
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

/* .filter-rail du UI kit : recherche, filet, puces de genre ; retour a la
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
  font-size: 16px;
  color: var(--color-text);
}

.search__field:focus-visible {
  outline: none;
}

.filters__divider {
  width: 1px;
  height: 22px;
  margin: 0 6px;
  background-color: var(--color-line);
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
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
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
  .filters__divider {
    display: none;
  }

  .search {
    flex-basis: 100%;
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
