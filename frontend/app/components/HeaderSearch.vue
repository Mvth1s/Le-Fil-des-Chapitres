<script setup lang="ts">
import type { CataloguePage } from '~/utils/catalogue'
import type { UserWebtoon } from '~/types/user-webtoon'

/*
 * Recherche du header, avec un apercu des la premiere lettre. Entree mene
 * toujours a la page catalogue, qui lit ?q=. Panneau de liens et de boutons
 * parcourus avec Tab ou les fleches, et non une liste de choix ARIA : elle ne
 * peut pas contenir de bouton (+1 chapitre).
 */
type Preview = Pick<CataloguePage, 'data' | 'entries' | 'meta'>

const apiBase = useApiBase()
const route = useRoute()
const nuxtApp = useNuxtApp()
const { user } = useAuth()

const query = ref('')
const text = computed(() => query.value.trim())
const searchId = useId()
const panelId = useId()
const rootRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)

const preview = shallowRef<Preview | null>(null)
const failed = ref(false)
const open = ref(false)
const shown = computed(
  () => open.value && text.value !== '' && (preview.value !== null || failed.value)
)

// Une saisie plus recente annule la requete en cours : une reponse en retard
// ne remplace jamais les bons resultats.
let request: AbortController | undefined
watch(useDebouncedRef(text), async (q) => {
  request?.abort()
  if (!q) {
    preview.value = null
    failed.value = false
    return
  }
  const current = new AbortController()
  request = current
  try {
    const found = await $fetch<Preview>(`${apiBase}/catalogue/preview`, {
      query: { q },
      signal: current.signal,
    })
    if (current.signal.aborted) return
    preview.value = found
    failed.value = false
  } catch {
    if (current.signal.aborted) return
    preview.value = null
    failed.value = true
  }
})
onBeforeUnmount(() => request?.abort())

const entries = computed({
  get: () => catalogueEntries(preview.value),
  set: (next) => {
    if (preview.value) preview.value = { ...preview.value, entries: next }
  },
})
const rows = computed(() => {
  const byWebtoon = new Map(entries.value.map((entry) => [entry.webtoonId, entry]))
  return (preview.value?.data ?? []).map((webtoon) => ({
    webtoon,
    entry: byWebtoon.get(webtoon.id),
  }))
})
const total = computed(() => preview.value?.meta.total ?? 0)
const approximate = computed(() => preview.value?.meta.approximate === true)
const missing = computed(() => preview.value !== null && (total.value === 0 || approximate.value))

const message = computed(() => {
  if (failed.value) return t('La recherche ne répond pas. Réessaie dans un instant.')
  if (total.value === 0) return t('Aucun titre trouvé.')
  if (approximate.value) return t('Aucun titre exact. Les plus proches :')
  return ''
})
const announcement = computed(() => {
  if (!shown.value) return ''
  return message.value || countLabel(total.value, 'titre trouvé', 'titres trouvés')
})

const { increment, pendingIds } = useChapterIncrement(entries)
async function handleIncrement(entry: UserWebtoon) {
  const updated = await increment(entry)
  if (!updated) return
  // Liste et pages du catalogue deja chargees : meme valeur, sans rechargement.
  const apply = <T extends { id: string }>(items: T[]) =>
    items.map((item) => (item.id === updated.id ? { ...item, ...updated, ...webtoonOf(item) } : item))
  void nuxtApp.runWithContext(() => {
    const { data: list } = useNuxtData<UserWebtoon[]>('user-list')
    if (list.value) list.value = apply(list.value)
    for (const key of Object.keys(nuxtApp.payload.data).filter(isCataloguePageKey)) {
      const { data: page } = useNuxtData<CataloguePage>(key)
      if (page.value) page.value = { ...page.value, entries: apply(page.value.entries) }
    }
  })
}
/** La reponse du +1 n'a pas les genres de la fiche : celle en place est gardee. */
function webtoonOf(item: object) {
  return 'webtoon' in item ? { webtoon: item.webtoon } : {}
}

function submitSearch() {
  close()
  void navigateTo({ path: '/catalogue', query: text.value ? { q: text.value } : {} })
}

function close(returnFocus = false) {
  if (returnFocus) inputRef.value?.focus()
  open.value = false
}

function onEscape(event: KeyboardEvent) {
  if (!shown.value) return
  // Un Echap par niveau : le menu du telephone, autour, reste ouvert.
  event.stopPropagation()
  close(true)
}

// Fleches : du champ aux titres, puis d'un titre a l'autre.
function onArrow(event: KeyboardEvent, step: 1 | -1) {
  if (!shown.value) return
  const stops = [
    inputRef.value,
    ...(rootRef.value?.querySelectorAll<HTMLElement>('.search__panel a') ?? []),
  ]
  const next = stops[stops.indexOf(document.activeElement as HTMLElement) + step]
  if (!next || !stops.includes(document.activeElement as HTMLElement)) return
  event.preventDefault()
  next.focus()
}

// Meme fermeture qu'AppMenu : clic ou focus ailleurs, lien suivi, page changee.
function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && !rootRef.value?.contains(next)) close()
}
function onPointerDown(event: PointerEvent) {
  if (!rootRef.value?.contains(event.target as Node)) close()
}
function onPanelClick(event: MouseEvent) {
  if ((event.target as Element).closest('a')) close()
}
onMounted(() => { document.addEventListener('pointerdown', onPointerDown); })
onBeforeUnmount(() => { document.removeEventListener('pointerdown', onPointerDown); })
watch(
  () => route.fullPath,
  () => { close(); }
)
</script>

<template>
  <div
    ref="rootRef"
    class="search"
    @keydown.esc="onEscape"
    @keydown.down="onArrow($event, 1)"
    @keydown.up="onArrow($event, -1)"
    @focusout="onFocusOut"
  >
    <form
      role="search"
      :aria-label="t('Recherche du site')"
      action="/catalogue"
      class="search__field"
      @submit.prevent="submitSearch"
    >
      <label :for="searchId" class="sr-only">{{ t('Rechercher un titre dans le catalogue') }}</label>
      <svg
        width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input
        :id="searchId"
        ref="inputRef"
        v-model="query"
        type="search"
        name="q"
        :placeholder="t('Rechercher...')"
        autocomplete="off"
        :aria-controls="shown ? panelId : undefined"
        @input="open = true"
        @focus="open = true"
      >
    </form>
    <p class="sr-only" role="status">{{ announcement }}</p>

    <div v-if="shown" :id="panelId" class="search__panel" @click="onPanelClick">
      <p v-if="message" class="search__message">{{ message }}</p>
      <ul v-if="rows.length > 0" class="search__results" :aria-label="t('Titres proposés')">
        <li v-for="{ webtoon, entry } in rows" :key="webtoon.id" class="search__row">
          <AppCover
            :src="webtoon.coverUrl"
            :title="webtoon.title"
            :webtoon-id="webtoon.id"
            class="search__cover"
          />
          <div class="search__text">
            <NuxtLink :to="`/catalogue/${webtoon.id}`" class="search__title">{{ webtoon.title }}</NuxtLink>
            <span class="search__author">{{ webtoon.author }}</span>
            <span v-if="entry" class="search__entry" aria-live="polite">
              <AppStatusChip :status="entry.status" />
              {{ t('Ch. {0}', [chapterProgressLabel(entry.chaptersRead, webtoon.chaptersTotal)]) }}
            </span>
          </div>
          <ChapterIncrementButton
            v-if="entry && canIncrementEntry(entry, webtoon, CATALOGUE_INCREMENT_STATUSES)"
            :title="webtoon.title"
            :busy="pendingIds.has(entry.id)"
            @increment="handleIncrement(entry)"
          />
        </li>
      </ul>
      <NuxtLink
        v-if="total > rows.length"
        :to="{ path: '/catalogue', query: { q: text } }"
        class="search__more"
      >
        {{ t('Voir les {0} résultats', [total]) }}
      </NuxtLink>
      <NuxtLink
        v-if="user && missing"
        :to="{ path: '/catalogue/new', query: { titre: text } }"
        class="search__more"
      >
        {{ t('Ajouter « {0} » au catalogue', [text]) }}
      </NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.search {
  position: relative;
  min-width: 0;
}

.search__field {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: 44px;
  padding: 0 14px;
  color: var(--color-text-soft);
  background-color: var(--color-surface);
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-pill);
}

.search__field svg {
  flex-shrink: 0;
}

/* Contour porte par la pilule entiere ; un champ texte affiche de toute
   facon son focus a la souris comme au clavier. */
.search__field:focus-within {
  border-color: var(--color-focus);
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.search__field input {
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

.search__field input:focus-visible {
  outline: none;
}

.search__panel {
  position: absolute;
  top: calc(100% + var(--space-2));
  right: 0;
  z-index: 20;
  width: 26rem;
  max-width: calc(100vw - 2 * var(--space-4));
  max-height: calc(100vh - 100px);
  padding: var(--space-2);
  overflow-y: auto;
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lift);
}

.search__message {
  margin: 0;
  padding: var(--space-2) var(--space-3);
  color: var(--color-text-soft);
}

.search__results {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Lien etire sur la ligne, comme sur les cartes ; le +1 passe au-dessus. */
.search__row {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2);
  border-radius: var(--radius-sm);
}

.search__row:hover,
.search__row:has(.search__title:focus-visible) {
  background-color: var(--color-bg-sunken);
}

.search__row:has(.search__title:focus-visible) {
  outline: 2px solid var(--color-focus);
  outline-offset: -2px;
}

/* Deux classes : passe devant la largeur d'AppCover. */
.search__row .search__cover {
  flex: none;
  width: 48px;
  border-radius: var(--radius-sm);
}

.search__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.search__title {
  font-weight: 600;
  line-height: var(--lh-snug);
  color: var(--color-text);
  text-decoration: none;
}

.search__title:focus-visible {
  outline: none;
}

.search__title::after {
  content: '';
  position: absolute;
  inset: 0;
}

.search__author,
.search__entry {
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.search__entry {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-2);
}

.search__more {
  display: flex;
  align-items: center;
  min-height: 44px;
  margin-top: var(--space-1);
  padding: 0 var(--space-3);
  color: var(--color-text);
  text-decoration: underline;
  text-decoration-color: var(--color-accent);
  text-underline-offset: 4px;
  overflow-wrap: anywhere;
}

/* Menu du telephone : l'apercu pousse la suite au lieu de la recouvrir. */
@media (max-width: 1023px) {
  .search__panel {
    position: static;
    width: auto;
    max-width: none;
    max-height: none;
    margin-top: var(--space-2);
    box-shadow: none;
  }
}
</style>
