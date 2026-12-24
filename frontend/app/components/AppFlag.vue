<script setup lang="ts">
import type { OriginCountry } from '~/types/webtoon'

// Drapeau en image et non en emoji : Windows affiche "KR" a la place des
// emojis. Le nom du pays est lu et s'affiche au survol ; label vide quand un
// texte voisin le donne deja.
const props = defineProps<{ country: OriginCountry; label?: string }>()
const name = computed(() => props.label ?? t(COUNTRY_LABELS[props.country]))
</script>

<template>
  <img
    class="app-flag"
    :src="`/flags/${country.toLowerCase()}.svg`"
    :alt="name"
    :title="name || undefined"
    width="20"
    height="15"
  >
</template>

<style scoped>
/* Filet : sans lui, le blanc du drapeau japonais se perd dans la carte. */
.app-flag {
  flex-shrink: 0;
  border-radius: 2px;
  outline: 1px solid var(--color-border);
}
</style>
