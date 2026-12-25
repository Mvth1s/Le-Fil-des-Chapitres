<script setup lang="ts">
import type { Webtoon } from '~/types/webtoon'
import type { UserWebtoon, UserWebtoonStatus } from '~/types/user-webtoon'
import {
  DEFAULT_INCREMENT_STATUSES,
  canIncrementEntry,
  chapterProgressLabel,
  progressPercent,
} from '~/utils/chapter-increment'

/*
 * Carte webtoon du UI kit (webtoon-card.jsx). `item` est soit un webtoon du
 * catalogue (pas dans la liste : ni chip ni progression), soit une entree de
 * la liste de lecture (chip de statut, progression, "+1 chapitre" pour les
 * statuts de `incrementStatuses`, en cours par defaut).
 */
const props = withDefaults(
  defineProps<{
    item: Webtoon | UserWebtoon
    // Crayon qui emet `edit` (liste de lecture).
    editable?: boolean
    // Requete en cours pour cette entree : le +1 reste focusable mais inactif.
    busy?: boolean
    // Statuts qui affichent le +1 (le catalogue y ajoute "a lire").
    incrementStatuses?: readonly UserWebtoonStatus[]
  }>(),
  { editable: false, busy: false, incrementStatuses: () => DEFAULT_INCREMENT_STATUSES }
)

const emit = defineEmits<{
  edit: []
  increment: []
}>()

const entry = computed(() => ('webtoon' in props.item ? props.item : null))
const webtoon = computed(() => ('webtoon' in props.item ? props.item.webtoon : props.item))

// Absent sans session : le backend ne renvoie alors aucun lien.
const link = computed(() => readingLink(webtoon.value, entry.value?.personalLink))

const total = computed(() => webtoon.value.chaptersTotal)
// Un compte exact, quand il est connu, remplace "nouveau chapitre probable".
const remaining = computed(() =>
  entry.value ? remainingChaptersLabel(entry.value, webtoon.value) : null
)
const newChapterLikely = computed(() => !remaining.value && !!entry.value?.newChapterLikely)
const isHiatus = computed(() => webtoon.value.publicationStatus === 'hiatus')
// Tags personnels de l'entree (etape 18), absents pour un webtoon du catalogue.
const tags = computed(() => entry.value?.tags ?? [])
const progress = computed(() =>
  entry.value ? progressPercent(entry.value.chaptersRead, total.value) : null
)
const canIncrement = computed(
  () => !!entry.value && canIncrementEntry(entry.value, webtoon.value, props.incrementStatuses)
)
</script>

<template>
  <article class="wt-card">
    <div class="wt-card__media">
      <AppCover
        :src="webtoon.coverUrl"
        :title="webtoon.title"
        :webtoon-id="webtoon.id"
        class="wt-card__cover"
      />
      <AppStatusChip v-if="entry" :status="entry.status" class="wt-card__chip" />
      <button
        v-if="editable"
        type="button"
        class="wt-card__edit"
        :aria-label="t('Modifier ma lecture, {0}', [webtoon.title])"
        :title="t('Modifier ma lecture')"
        @click="emit('edit')"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 20h4L19 9l-4-4L4 16z" />
          <path d="m13 7 4 4" />
        </svg>
      </button>
    </div>

    <div class="wt-card__body">
      <h3 class="wt-card__title">
        <!-- Lien etire sur toute la carte via ::after : la carte entiere est
             cliquable sans imbriquer les boutons dans un lien. -->
        <NuxtLink :to="`/catalogue/${webtoon.id}`" class="wt-card__open">
          {{ webtoon.title }}
        </NuxtLink>
      </h3>
      <p class="wt-card__author">
        <AppFlag v-if="webtoon.originCountry" :country="webtoon.originCountry" />
        {{ webtoon.author }}
      </p>

      <!-- Rythme de parution (roadmap etape 17). "Serie en pause" plutot que
           "En pause", deja pris par le statut de lecture on_hold. -->
      <div v-if="remaining || newChapterLikely || isHiatus" class="wt-card__flags">
        <AppBadge v-if="remaining" variant="new_chapter">{{ remaining }}</AppBadge>
        <AppBadge v-if="newChapterLikely" variant="new_chapter">{{ t('Nouveau chapitre probable') }}</AppBadge>
        <AppBadge v-if="isHiatus" variant="hiatus">{{ t('Série en pause') }}</AppBadge>
      </div>

      <div v-if="webtoon.genres.length > 0" class="wt-card__genres">
        <AppGenreTag v-for="genre in webtoon.genres.slice(0, 2)" :key="genre.id" :name="genre.name" />
      </div>

      <ul v-if="tags.length > 0" class="wt-card__tags" :aria-label="t('Tags')">
        <li v-for="tag in tags" :key="tag.id">
          <TagPill :name="tag.name" :color="tag.color" />
        </li>
      </ul>

      <div v-if="progress !== null" class="wt-card__progress" aria-hidden="true">
        <div class="wt-card__progress-bar" :style="{ width: `${progress}%` }" />
      </div>

      <div class="wt-card__foot">
        <span v-if="entry" class="wt-card__chapters" aria-live="polite">
          {{ t('Ch. {0}', [chapterProgressLabel(entry.chaptersRead, total)]) }}
        </span>
        <span v-else-if="total" class="wt-card__chapters">{{ t('{0} chapitres', [total]) }}</span>
        <div v-if="link || canIncrement" class="wt-card__buttons">
          <a
            v-if="link"
            :href="link.url"
            target="_blank"
            rel="noopener noreferrer"
            class="wt-card__read"
            :aria-label="t('Lire {0} sur {1}', [webtoon.title, linkSite(link.url)])"
            :title="
              link.language
                ? `${linkSite(link.url)} (${t(LINK_LANGUAGE_LABELS[link.language])})`
                : t('{0} (ton lien)', [linkSite(link.url)])
            "
          >
            {{ t('Lire') }}
          </a>
          <ChapterIncrementButton
            v-if="canIncrement"
            :title="webtoon.title"
            :busy="busy"
            @increment="emit('increment')"
          />
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
.wt-card {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  background-color: var(--color-surface);
  border: 1px solid transparent;
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
  overflow: hidden;
  transition:
    box-shadow 160ms ease,
    border-color 160ms ease;
}

.wt-card:hover {
  box-shadow: var(--shadow-lift);
  border-color: var(--color-accent);
}

/* Le focus du lien etire est reporte sur la carte entiere. */
.wt-card:has(.wt-card__open:focus-visible) {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.wt-card__media {
  position: relative;
}

/* Bord superieur arrondi par la carte (overflow: hidden). */
.wt-card__cover {
  border-radius: 0;
}

.wt-card__chip {
  position: absolute;
  top: 10px;
  left: 10px;
}

.wt-card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px 16px;
}

.wt-card__title {
  margin: 0;
  font-family: var(--font-body);
  font-weight: 600;
  font-size: 1.0625rem;
  line-height: var(--lh-snug);
  overflow-wrap: anywhere;
}

.wt-card__flags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

.wt-card__open {
  color: var(--color-text);
  text-decoration: none;
}

.wt-card__open::after {
  content: '';
  position: absolute;
  inset: 0;
}

.wt-card__open:focus-visible {
  outline: none;
}

/* --color-text-soft sur blanc : 6.9:1 (le gris du UI kit, 3.5:1, echoue). */
.wt-card__author,
.wt-card__chapters {
  margin: 0;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.wt-card__author {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-style: italic;
}

.wt-card__genres {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.wt-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.wt-card__progress {
  height: 4px;
  margin-top: 10px;
  border-radius: 4px;
  background-color: var(--color-bg-sunken);
  overflow: hidden;
}

.wt-card__progress-bar {
  height: 100%;
  background-color: var(--color-accent);
  transition: width 240ms ease;
}

/* margin-top: auto : le pied reste en bas quand les cartes d'une ligne
   n'ont pas le meme contenu. */
.wt-card__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding-top: 8px;
}

.wt-card__buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

/* Au-dessus du ::after du lien etire, comme ChapterIncrementButton. */
.wt-card__read,
.wt-card__edit {
  position: relative;
  z-index: 1;
  color: var(--color-text);
  background-color: var(--color-surface);
  border: 1px solid var(--color-field-border);
  transition: background-color 120ms ease;
}

.wt-card__read {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 14px;
  border-radius: var(--radius-pill);
  font-size: var(--fs-small);
  text-decoration: none;
  white-space: nowrap;
}

/* 44px : cible confortable au doigt, sur la couverture. */
.wt-card__edit {
  position: absolute;
  top: 6px;
  right: 6px;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 50%;
  cursor: pointer;
}

.wt-card__read:hover,
.wt-card__edit:hover {
  background-color: var(--color-accent-tint);
}
</style>
