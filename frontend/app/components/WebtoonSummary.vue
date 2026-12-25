<script setup lang="ts">
import type { Webtoon } from '~/types/webtoon'

// Resume de la fiche : francais d'abord, anglais au choix quand les deux
// existent, et mention claire quand seul l'anglais existe.
const props = defineProps<{
  webtoon: Pick<Webtoon, 'descriptionFr' | 'descriptionFrBySite' | 'descriptionEn' | 'mangaupdatesId' | 'mangadexId' | 'coverUrl'>
}>()

type Language = 'fr' | 'en'
const texts = computed(() => ({
  fr: props.webtoon.descriptionFr,
  en: props.webtoon.descriptionEn,
}))
const both = computed(() => !!texts.value.fr && !!texts.value.en)
const chosen = ref<Language>(currentLocale())
const language = computed<Language>(() =>
  texts.value[chosen.value] ? chosen.value : texts.value.fr ? 'fr' : 'en'
)
const text = computed(() => texts.value[language.value])

const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'fr', label: t('Français') },
  { value: 'en', label: t('Anglais') },
]
const sources = computed(() =>
  [
    {
      name: 'MangaUpdates',
      url: sourceUrl('mangaupdates', props.webtoon.mangaupdatesId),
    },
    { name: 'MangaDex', url: sourceUrl('mangadex', props.webtoon.mangadexId) },
  ].filter((source) => source.url)
)
const cover = computed(() => coverSource(props.webtoon.coverUrl))
</script>

<template>
  <section v-if="text || sources.length || cover" class="summary" aria-labelledby="summary-title">
    <div class="summary__head">
      <h2 id="summary-title">{{ text ? t('Résumé') : t('Sources') }}</h2>
      <div v-if="both" class="summary__languages" role="group" :aria-label="t('Langue du résumé')">
        <button
          v-for="option in LANGUAGES"
          :key="option.value"
          type="button"
          :aria-pressed="language === option.value"
          @click="chosen = option.value"
        >
          {{ option.label }}
        </button>
      </div>
      <span v-else-if="text && language === 'en'" class="summary__note">
        {{ t("En anglais seulement pour l'instant") }}
      </span>
    </div>
    <p v-if="text" :lang="language" class="summary__text">{{ text }}</p>
    <p v-if="text && language === 'fr' && webtoon.descriptionFrBySite" class="summary__note">
      {{ t("Résumé rédigé pour ce site d'après le texte anglais, faute de version française publiée.") }}
    </p>
    <p v-if="sources.length" class="summary__note">
      {{ t('Fiche suivie sur') }}
      <template v-for="(source, index) in sources" :key="source.name">
        <template v-if="index > 0">{{ ` ${t('et')} ` }}</template>
        <a :href="source.url!" target="_blank" rel="noopener noreferrer">{{ source.name }}</a>
      </template>
    </p>
    <p v-if="cover" class="summary__note">
      {{ t('Couverture : {0}. Elle appartient à ses auteurs et éditeurs.', [cover]) }}
    </p>
  </section>
</template>

<style scoped>
.summary {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  max-width: 75ch;
}

.summary__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-4);
}

.summary h2 {
  margin: 0;
  font-size: var(--fs-h3);
}

.summary__languages {
  display: flex;
  overflow: hidden;
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-pill);
}

.summary__languages button {
  min-height: 44px;
  padding: 0 var(--space-4);
  font-family: var(--font-body);
  font-size: var(--fs-small);
  color: var(--color-text);
  background: none;
  border: 0;
  cursor: pointer;
}

.summary__languages button[aria-pressed='true'] {
  font-weight: 700;
  background-color: var(--color-line);
}

.summary__languages button:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: -2px;
}

.summary__text {
  margin: 0;
  font-size: var(--fs-body);
  line-height: var(--lh-body);
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.summary__note {
  margin: 0;
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.summary__note a {
  color: var(--color-text);
  text-decoration-color: var(--color-accent);
  text-underline-offset: var(--space-1);
}
</style>
