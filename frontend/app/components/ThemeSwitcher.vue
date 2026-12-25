<script setup lang="ts">
/*
 * Selecteur de theme (roadmap etape 22) : groupe de boutons radio natifs.
 * Le navigateur gere le clavier (Tab entre dans le groupe, fleches pour
 * changer de choix) et les lecteurs d'ecran annoncent "Thème, groupe" puis
 * "Clair, bouton radio, coche, 1 sur 3". Les pictogrammes sont decoratifs :
 * le libelle texte reste toujours present (visible en mobile, masque
 * visuellement mais lu ailleurs, avec un title au survol).
 */
import type { ThemeChoice } from '~/utils/theme'

const { choice, ready, setChoice } = useTheme()
const name = useId()

const options: { value: ThemeChoice; label: string }[] = THEME_CHOICES.map((value) => ({
  value,
  label: t(THEME_LABELS[value]),
}))
</script>

<template>
  <!-- Masque (place gardee, pas de decalage) jusqu'a la relecture du choix
       memorise : evite d'afficher "Clair" coche en theme sombre. -->
  <fieldset class="theme-switcher" :class="{ 'is-pending': !ready }">
    <legend class="sr-only">{{ t('Thème') }}</legend>
    <label
      v-for="option in options"
      :key="option.value"
      class="theme-switcher__option"
      :title="t('Thème {0}', [option.label.toLowerCase()])"
    >
      <input
        type="radio"
        class="theme-switcher__input"
        :name="name"
        :value="option.value"
        :checked="choice === option.value"
        @change="setChoice(option.value)"
      >
      <svg
        v-if="option.value === 'light'"
        width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.75" stroke-linecap="round" aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      <svg
        v-else-if="option.value === 'dark'"
        width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
      >
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
      </svg>
      <svg
        v-else
        width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
      >
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </svg>
      <span class="theme-switcher__label">{{ option.label }}</span>
    </label>
  </fieldset>
</template>

<style scoped>
/* Commande segmentee : pilule bordee (--color-field-border, 3:1 dans les
   deux themes), option cochee sur fond dore (--color-on-accent dessus). */
.theme-switcher {
  display: inline-flex;
  gap: 2px;
  margin: 0;
  padding: 2px;
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-pill);
  background-color: var(--color-surface);
}

.theme-switcher__option {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 44px;
  min-height: 44px;
  padding: 0 8px;
  border-radius: var(--radius-pill);
  font-family: var(--font-body);
  font-size: var(--fs-small);
  color: var(--color-text);
  cursor: pointer;
}

.theme-switcher__option:hover {
  background-color: var(--color-bg-sunken);
}

.theme-switcher__option:has(.theme-switcher__input:checked) {
  background-color: var(--color-accent);
  color: var(--color-on-accent);
}

.theme-switcher.is-pending {
  visibility: hidden;
}

/* Le radio natif reste focalisable (clavier) mais invisible : le focus est
   reporte sur la pastille entiere. */
.theme-switcher__input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.theme-switcher__option:has(.theme-switcher__input:focus-visible) {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

/* Desktop et tablette : pictogrammes seuls, libelle pour les lecteurs
   d'ecran (meme technique que .sr-only). */
.theme-switcher__label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

/* Contrastes forces (Windows) : les fonds sont remplaces par les couleurs
   systeme, l'option cochee ne se distinguerait plus. Bordure systeme
   (Highlight) sur l'option cochee, transparente sur les autres. */
@media (forced-colors: active) {
  .theme-switcher__option {
    border: 2px solid transparent;
  }

  .theme-switcher__option:has(.theme-switcher__input:checked) {
    border-color: Highlight;
  }
}

/* Mobile (menu deroulant) : libelles visibles, cibles de 44px. */
@media (max-width: 639px) {
  .theme-switcher {
    flex-wrap: wrap;
    align-self: flex-start;
    max-width: 100%;
    border-radius: var(--radius-lg);
  }

  .theme-switcher__option {
    min-height: 44px;
    padding: 0 var(--space-3);
  }

  .theme-switcher__label {
    position: static;
    width: auto;
    height: auto;
    overflow: visible;
    clip: auto;
  }
}
</style>
