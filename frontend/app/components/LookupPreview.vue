<script setup lang="ts">
import type { LookupDetails } from '~/types/webtoon'

// Deuxieme etape de l'ajout : la fiche trouvee, a ajouter telle quelle ou a
// corriger d'abord.
const props = defineProps<{ details: LookupDetails; submitting?: boolean; linkError?: string }>()
const emit = defineEmits<{ add: []; edit: [] }>()
const choice = defineModel<ListChoiceValue>({ required: true })
const facts = computed(() =>
  [
    props.details.originCountry && t(COUNTRY_LABELS[props.details.originCountry]),
    props.details.releaseStart,
    t(PUBLICATION_STATUS_LABELS[props.details.publicationStatus]),
  ]
    .filter(Boolean)
    .join(', ')
)
const summary = computed(() => {
  const { descriptionFr, descriptionEn } = props.details
  return descriptionFr
    ? { text: descriptionFr, lang: 'fr' }
    : descriptionEn
      ? { text: descriptionEn, lang: 'en' }
      : null
})
</script>

<template>
  <article class="preview" aria-labelledby="preview-title">
    <AppCover :src="details.coverUrl" title="" webtoon-id="preview" class="preview__cover" />
    <div class="preview__main">
      <div>
        <h2 id="preview-title" tabindex="-1">{{ details.title }}</h2>
        <p>{{ details.author ?? t('Auteur inconnu') }}</p>
        <p class="preview__facts">{{ facts }}</p>
      </div>
      <div v-if="details.genres.length" class="preview__genres">
        <AppGenreTag v-for="genre in details.genres" :key="genre.id" :name="genre.name" />
      </div>
      <p v-if="summary" :lang="summary.lang" class="preview__summary">{{ summary.text }}</p>

      <div v-if="details.duplicates.length" class="preview__warning" role="alert">
        <strong>{{ t('Ce webtoon existe peut-être déjà :') }}</strong>
        <ul>
          <li v-for="item in details.duplicates" :key="item.id">
            <NuxtLink :to="`/catalogue/${item.id}`">{{ item.title }}</NuxtLink>
          </li>
        </ul>
      </div>
      <p v-if="!details.author" class="preview__warning">
        {{ t("Ces sites ne donnent pas l'auteur : complète la fiche avant de l'ajouter.") }}
      </p>

      <ListChoice v-model="choice" :link-error="linkError" />

      <div class="preview__actions">
        <AppButton v-if="details.author" :disabled="submitting" @click="emit('add')">
          {{ submitting ? t('Ajout...') : t('Ajouter au catalogue') }}
        </AppButton>
        <AppButton variant="outline" :disabled="submitting" @click="emit('edit')">
          {{ t("Corriger la fiche d'abord") }}
        </AppButton>
      </div>
      <LookupCredit />
    </div>
  </article>
</template>

<style scoped>
.preview {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  align-items: start;
  gap: var(--space-6);
  padding: var(--space-6);
  background-color: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}

.preview__main {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
}

.preview h2 {
  margin: 0 0 var(--space-1);
  overflow-wrap: anywhere;
}

.preview p {
  margin: 0;
}

.preview__facts {
  font-size: var(--fs-small);
  color: var(--color-text-soft);
}

.preview__genres,
.preview__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.preview__actions {
  gap: var(--space-3);
}

/* Extrait : la fiche affichera le resume entier. */
.preview__summary {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 6;
  line-clamp: 6;
}

.preview__warning {
  padding: var(--space-3) var(--space-4);
  background-color: var(--color-accent-tint);
  border-radius: var(--radius-md);
}

.preview__warning ul {
  margin: var(--space-1) 0 0;
  padding-left: var(--space-5);
}

.preview__warning a {
  color: var(--color-text);
}

@media (max-width: 767px) {
  .preview {
    grid-template-columns: minmax(0, 1fr);
    padding: var(--space-5);
  }

  .preview .preview__cover {
    width: 160px;
  }
}
</style>
