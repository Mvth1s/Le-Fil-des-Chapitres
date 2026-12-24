<script setup lang="ts">
// Choix de la langue par drapeau (utils/i18n.ts). Le nom de chaque langue
// reste dans sa langue : il se retrouve quelle que soit la page.
const active = currentLocale()
const options = [
  { value: 'fr', country: 'FR', name: 'Français' },
  { value: 'en', country: 'GB', name: 'English' },
] as const

// Rechargement complet : toute la page est rendue dans la nouvelle langue.
// document.cookie et non useCookie, qui n'ecrirait qu'apres le rechargement.
function choose(locale: Locale) {
  if (locale === active) return
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
  location.reload()
}
</script>

<template>
  <div class="language-switcher" role="group" :aria-label="t('Langue du site')">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="language-switcher__option"
      :lang="option.value"
      :title="option.name"
      :aria-pressed="option.value === active"
      @click="choose(option.value)"
    >
      <AppFlag :country="option.country" label="" />
      <span class="language-switcher__label">{{ option.name }}</span>
    </button>
  </div>
</template>

<style scoped>
/* Meme pilule que ThemeSwitcher. */
.language-switcher {
  display: inline-flex;
  flex-shrink: 0;
  gap: 2px;
  padding: 2px;
  background-color: var(--color-surface);
  border: 1px solid var(--color-field-border);
  border-radius: var(--radius-pill);
}

.language-switcher__option {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 36px;
  min-height: 32px;
  padding: 0 8px;
  font-family: var(--font-body);
  font-size: var(--fs-small);
  color: var(--color-text);
  background: none;
  border: 0;
  border-radius: var(--radius-pill);
  cursor: pointer;
}

.language-switcher__option:hover {
  background-color: var(--color-bg-sunken);
}

.language-switcher__option[aria-pressed='true'] {
  color: var(--color-on-accent);
  background-color: var(--color-accent);
}

.language-switcher__option:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.language-switcher__label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

@media (forced-colors: active) {
  .language-switcher__option[aria-pressed='true'] {
    outline: 2px solid Highlight;
  }
}

/* Menu mobile : noms visibles, cibles de 44px. */
@media (max-width: 639px) {
  .language-switcher {
    align-self: flex-start;
  }

  .language-switcher__option {
    min-height: 44px;
    padding: 0 var(--space-3);
  }

  .language-switcher__label {
    position: static;
    width: auto;
    height: auto;
    overflow: visible;
    clip: auto;
  }
}
</style>
