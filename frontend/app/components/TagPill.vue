<script setup lang="ts">
import type { TagColor } from '~/types/tag'

// Pastille d'un tag personnel (etape 18) : point de la couleur choisie
// (decoratif) et nom en --color-text sur la teinte claire de cette couleur.
// Le nom porte l'information, la couleur n'est jamais seule.
const props = defineProps<{
  name: string
  color: TagColor
}>()

const vars = computed(() => tagColorVars(props.color))
</script>

<template>
  <span class="tag-pill" :style="{ backgroundColor: vars.bg }">
    <span class="tag-pill__dot" :style="{ backgroundColor: vars.dot }" aria-hidden="true" />
    {{ name }}
  </span>
</template>

<style scoped>
/* Meme gabarit qu'AppGenreTag (14px), sans italique pour distinguer un tag
   personnel d'un genre du catalogue. */
.tag-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  padding: 3px 11px;
  border-radius: var(--radius-pill);
  font-family: var(--font-body);
  font-size: var(--fs-tag);
  line-height: 1.3;
  color: var(--color-text);
  overflow-wrap: anywhere;
}

.tag-pill__dot {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
</style>
