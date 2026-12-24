<script setup lang="ts">
import type { ActivityDay } from '~/types/stats'
import {
  ACTIVITY_LEVELS,
  activitySummary,
  buildActivityCalendar,
  recentActivityLabels,
} from '~/utils/activity-calendar'

/*
 * Calendrier "heatmap" de la page Statistiques (roadmap etape 15) : une
 * colonne par semaine, une ligne par jour (lundi en haut), 5 niveaux en
 * degrade de --color-primary. Affichage pur a partir des props : pas de date
 * locale calculee ici, donc rendu serveur et hydratation identiques.
 *
 * Accessibilite : la grille est decorative (aria-hidden) ; parcourir 366
 * cases au lecteur d'ecran n'apporte rien. L'information accessible est le
 * resume textuel visible sous le titre, complete par une liste masquee
 * (sr-only) des 10 derniers jours lus. Chaque case garde une infobulle
 * (title) pour la souris : "3 chapitres le 12/12/2026".
 */
const props = defineProps<{
  from: string
  to: string
  days: ActivityDay[]
}>()

const titleId = useId()
const summaryId = useId()

const grid = computed(() => buildActivityCalendar(props.from, props.to, props.days))
const summary = computed(() => activitySummary(props.from, props.to, grid.value))
const recent = computed(() => recentActivityLabels(props.days))

// Libelles des lignes : un sur deux, comme les calendriers usuels ; les cases
// portent deja la date complete pour les lecteurs d'ecran.
const WEEKDAY_LABELS = [t('Lun'), '', t('Mer'), '', t('Ven'), '', '']

// Mobile : la grille defile horizontalement dans son conteneur ; on affiche
// d'emblee la fin (semaine en cours), la plus utile.
const scroller = ref<HTMLElement | null>(null)
onMounted(() => {
  if (scroller.value) scroller.value.scrollLeft = scroller.value.scrollWidth
})
</script>

<template>
  <figure class="calendar" :aria-describedby="summaryId">
    <figcaption class="calendar__caption">
      <h3 :id="titleId" class="calendar__title">{{ t('Calendrier de lecture') }}</h3>
      <p :id="summaryId" class="calendar__summary">{{ summary }}</p>
    </figcaption>

    <ul v-if="recent.length > 0" class="sr-only" :aria-label="t('Derniers jours de lecture')">
      <li v-for="label in recent" :key="label">{{ label }}</li>
    </ul>

    <div class="calendar__body">
      <div class="calendar__weekdays" aria-hidden="true">
        <span v-for="(label, index) in WEEKDAY_LABELS" :key="index">{{ label }}</span>
      </div>

      <!-- tabindex : un conteneur qui defile doit etre atteignable au clavier
           (defilement aux fleches). Son contenu est decoratif. -->
      <div
        ref="scroller"
        class="calendar__scroller"
        tabindex="0"
        role="group"
        :aria-labelledby="titleId"
      >
        <div
          class="calendar__months"
          aria-hidden="true"
          :style="{ gridTemplateColumns: `repeat(${grid.weeks.length}, var(--cell))` }"
        >
          <span
            v-for="month in grid.months"
            :key="month.column"
            class="calendar__month"
            :style="{ gridColumnStart: month.column + 1 }"
            >{{ month.label }}</span
          >
        </div>

        <div class="calendar__grid" aria-hidden="true">
          <template v-for="week in grid.weeks" :key="week.key">
            <template v-for="(cell, index) in week.cells" :key="`${week.key}-${index}`">
              <span
                v-if="cell"
                class="calendar__cell"
                :class="`calendar__cell--${cell.level}`"
                :title="cell.label"
                :data-date="cell.date"
              />
              <span v-else class="calendar__cell calendar__cell--outside" />
            </template>
          </template>
        </div>
      </div>
    </div>

    <div class="calendar__legend" aria-hidden="true">
      <span>{{ t('Moins') }}</span>
      <span
        v-for="level in ACTIVITY_LEVELS"
        :key="level"
        class="calendar__cell"
        :class="`calendar__cell--${level}`"
      />
      <span>{{ t('Plus') }}</span>
    </div>
  </figure>
</template>

<style scoped>
.calendar {
  --cell: 14px;
  --gap: 3px;

  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: var(--space-4) var(--space-5);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.calendar__title {
  margin: 0;
  font-size: var(--fs-h3);
}

/* --color-text-soft : AA a 14px (voir .bar__value de la page). */
.calendar__summary {
  margin: var(--space-1) 0 0;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.calendar__body {
  display: flex;
  gap: var(--space-2);
}

/* Meme pas vertical que la grille, decale de la hauteur des mois. */
.calendar__weekdays {
  display: grid;
  flex-shrink: 0;
  grid-template-rows: repeat(7, var(--cell));
  row-gap: var(--gap);
  padding-top: calc(var(--cell) + var(--space-2));
  font-size: var(--fs-small);
  line-height: var(--cell);
  color: var(--color-text-soft);
}

.calendar__scroller {
  min-width: 0;
  padding-bottom: var(--space-2);
  overflow-x: auto;
}

.calendar__months {
  display: grid;
  column-gap: var(--gap);
  height: var(--cell);
  margin-bottom: var(--space-2);
  font-size: var(--fs-small);
  line-height: var(--cell);
  color: var(--color-text-soft);
}

.calendar__month {
  grid-row: 1;
  white-space: nowrap;
}

/* Remplissage colonne par colonne : 7 cases (lundi..dimanche) par semaine. */
.calendar__grid {
  display: grid;
  grid-auto-flow: column;
  grid-template-rows: repeat(7, var(--cell));
  grid-auto-columns: var(--cell);
  gap: var(--gap);
  width: max-content;
}

.calendar__cell {
  display: inline-block;
  width: var(--cell);
  height: var(--cell);
  border-radius: 3px;
}

/* Degrade de --color-primary (tint -> primary -> shade). La case vide garde
   un contour discret pour rester distincte du fond de la carte. Les cases
   lues ont un contour --color-primary-shade : 3.75:1 sur la carte blanche,
   contraste non textuel AA (3:1) atteint meme pour le niveau 1 (tint seul :
   1.24:1). */
.calendar__cell--0 {
  background-color: var(--color-bg-sunken);
  box-shadow: inset 0 0 0 1px var(--color-line);
}

.calendar__cell--1,
.calendar__cell--2,
.calendar__cell--3,
.calendar__cell--4 {
  box-shadow: inset 0 0 0 1px var(--color-primary-shade);
}

.calendar__cell--1 {
  background-color: var(--color-primary-tint);
}

.calendar__cell--2 {
  background-color: color-mix(in srgb, var(--color-primary) 55%, var(--color-primary-tint));
}

.calendar__cell--3 {
  background-color: var(--color-primary);
}

.calendar__cell--4 {
  background-color: var(--color-primary-shade);
}

.calendar__cell--outside {
  visibility: hidden;
}

.calendar__legend {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--gap);
  font-size: var(--fs-small);
  font-style: italic;
  color: var(--color-text-soft);
}

.calendar__legend > span:first-child {
  margin-right: var(--space-1);
}

.calendar__legend > span:last-child {
  margin-left: var(--space-1);
}

@media (max-width: 639px) {
  .calendar {
    padding: var(--space-3) var(--space-4);
  }
}
</style>
