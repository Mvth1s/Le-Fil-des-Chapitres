<script setup lang="ts">
// Choix de la langue (utils/i18n.ts). Le nom de chaque langue reste dans sa
// langue : il se retrouve quelle que soit la page. Des boutons plutot qu'une
// liste <select> : choisir recharge la page, ce que les fleches du clavier
// declencheraient sans le vouloir.
const active = currentLocale()
const options = [
  { value: 'fr', name: 'Français', flag: 'FR' },
  { value: 'en', name: 'English', flag: 'GB' },
] as const
const current = options.find((option) => option.value === active) ?? options[0]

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
  <AppMenu :label="t('Langue du site : {0}', [current.name])">
    <template #button>
      <span class="language-switcher__code">
        <AppFlag :country="current.flag" label="" />
        <svg
          width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </span>
    </template>
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="menu-item"
      :lang="option.value"
      :aria-pressed="option.value === active"
      @click="choose(option.value)"
    >
      <span class="language-switcher__name">
        <AppFlag :country="option.flag" label="" />
        {{ option.name }}
      </span>
      <svg
        v-if="option.value === active"
        width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
      >
        <path d="m5 12 5 5 9-10" />
      </svg>
    </button>
  </AppMenu>
</template>

<style scoped>
.language-switcher__code {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
}

.language-switcher__name {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
</style>
