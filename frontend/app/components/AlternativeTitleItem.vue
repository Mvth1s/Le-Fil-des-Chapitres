<script setup lang="ts">
import type { AlternativeTitle } from '~/types/webtoon'

defineProps<{ alternative: AlternativeTitle }>()
</script>

<template>
  <li>
    <!-- lang : prononciation correcte par les lecteurs d'ecran. -->
    <span :lang="alternative.language === 'other' ? undefined : alternative.language">{{
      alternative.title
    }}</span>
    <span v-if="alternative.language !== 'other'" class="text-secondary">
      ({{ t(TITLE_LANGUAGE_LABELS[alternative.language]) }})</span>
  </li>
</template>
