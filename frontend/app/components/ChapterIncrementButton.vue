<script setup lang="ts">
/*
 * Bouton "+1 chapitre" partage par WebtoonCard (grille) et la vue liste du
 * catalogue : meme apparence partout (issue #76). Le nom accessible contient
 * le titre pour distinguer les boutons d'une meme page.
 */
const props = withDefaults(
  defineProps<{
    title: string
    // Requete en cours : le bouton reste focusable mais n'emet rien.
    busy?: boolean
  }>(),
  { busy: false }
)

const emit = defineEmits<{ increment: [] }>()

function onClick() {
  if (!props.busy) emit('increment')
}
</script>

<template>
  <button
    type="button"
    class="chapter-plus"
    :aria-label="t('+1 chapitre, {0}', [title])"
    :aria-disabled="busy"
    @click="onClick"
  >
    {{ t('+1 chapitre') }}
  </button>
</template>

<style scoped>
/* Au-dessus du ::after du lien etire des cartes pour recevoir son propre
   clic. Texte en --color-on-accent (V5) : 5.03:1 sur --color-accent. Le
   survol passe sur la teinte claire, la nuance foncee (--color-accent-shade)
   tombant a ~4:1. */
.chapter-plus {
  position: relative;
  z-index: 1;
  min-height: 44px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--radius-pill);
  font-family: var(--font-body);
  font-size: var(--fs-small);
  color: var(--color-on-accent);
  background-color: var(--color-accent);
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 120ms ease;
}

.chapter-plus:hover {
  background-color: var(--color-accent-tint);
}

.chapter-plus[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>
