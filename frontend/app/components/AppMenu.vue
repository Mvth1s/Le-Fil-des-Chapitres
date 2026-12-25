<script setup lang="ts">
// Bouton qui ouvre un petit panneau (compte, langue, theme). Motif
// "disclosure" et non role="menu" : le panneau contient des liens, des
// boutons et des boutons radio, parcourus avec Tab dans l'ordre du DOM.
// Se ferme par Echap (focus rendu au bouton), par un clic ou un focus
// ailleurs, au clic sur un lien et au changement de page.
defineProps<{
  // Nom lu du bouton : son contenu est une abreviation ou un pictogramme.
  label: string
}>()

const open = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const buttonRef = ref<HTMLButtonElement | null>(null)
const panelId = useId()
const route = useRoute()

function close(returnFocus = false) {
  if (!open.value) return
  open.value = false
  if (returnFocus) buttonRef.value?.focus()
}

function onEscape(event: KeyboardEvent) {
  if (!open.value) return
  // Le menu du telephone, autour, reste ouvert : un Echap par niveau.
  event.stopPropagation()
  close(true)
}

// relatedTarget nul : clic sur un element non focalisable, laisse a onPointerDown.
function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && !rootRef.value?.contains(next)) close()
}

function onPanelClick(event: MouseEvent) {
  if ((event.target as Element).closest('a')) close()
}

function onPointerDown(event: PointerEvent) {
  if (!rootRef.value?.contains(event.target as Node)) close()
}

onMounted(() => { document.addEventListener('pointerdown', onPointerDown); })
onBeforeUnmount(() => { document.removeEventListener('pointerdown', onPointerDown); })
watch(
  () => route.fullPath,
  () => { close(); }
)
</script>

<template>
  <div ref="rootRef" class="app-menu" @keydown.esc="onEscape" @focusout="onFocusOut">
    <button
      ref="buttonRef"
      type="button"
      class="app-menu__button"
      :aria-label="label"
      :aria-expanded="open"
      :aria-controls="open ? panelId : undefined"
      @click="open = !open"
    >
      <slot name="button" />
    </button>
    <div v-if="open" :id="panelId" class="app-menu__panel" @click="onPanelClick">
      <slot :close="close" />
    </div>
  </div>
</template>

<style scoped>
.app-menu {
  position: relative;
  flex-shrink: 0;
}

.app-menu__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 44px;
  height: 44px;
  padding: 0;
  font-family: var(--font-body);
  font-size: 16px;
  color: var(--color-text);
  background: none;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  cursor: pointer;
}

.app-menu__button:hover {
  background-color: var(--color-bg-sunken);
}

.app-menu__panel {
  position: absolute;
  top: calc(100% + var(--space-2));
  right: 0;
  z-index: 20;
  width: max-content;
  min-width: 200px;
  max-width: calc(100vw - 2 * var(--space-4));
  padding: var(--space-2);
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lift);
}

/* Lignes du panneau : liens et boutons de meme apparence, 44px de haut. */
.app-menu__panel :slotted(.menu-item) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  width: 100%;
  min-height: 44px;
  padding: 0 var(--space-3);
  font-family: var(--font-body);
  font-size: 16px;
  text-align: left;
  color: var(--color-text);
  text-decoration: none;
  background: none;
  border: 0;
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.app-menu__panel :slotted(.menu-item:hover) {
  background-color: var(--color-bg-sunken);
}

.app-menu__panel :slotted(.menu-item[aria-pressed='true']) {
  font-weight: 700;
}
</style>
