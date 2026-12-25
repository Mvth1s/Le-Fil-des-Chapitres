<script setup lang="ts">
import type { OriginCountry } from '~/types/webtoon'

// Drapeau de la fiche. Le nom du pays apparait a cote au survol, au focus
// (clavier) ou au toucher : l'infobulle du navigateur ne sert qu'a la souris.
const props = defineProps<{ country: OriginCountry }>()
const name = computed(() => t(COUNTRY_LABELS[props.country]))
</script>

<template>
  <span class="country" role="img" tabindex="0" :aria-label="name">
    <AppFlag :country="country" label="" class="country__flag" />
    <span class="country__name" aria-hidden="true">{{ name }}</span>
  </span>
</template>

<style scoped>
.country {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 24px;
  border-radius: var(--radius-xs);
}

.country .country__flag {
  width: 32px;
  height: 24px;
}

.country__name {
  visibility: hidden;
}

.country:hover .country__name,
.country:focus .country__name {
  visibility: visible;
}
</style>
